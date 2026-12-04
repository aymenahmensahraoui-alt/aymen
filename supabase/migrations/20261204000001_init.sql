-- ============================================================================
-- RestaurantVoice AI — initial schema (SPEC.md §4)
-- Multi-tenant: every tenant table has restaurant_id + RLS.
-- Browser = anon key + user JWT (RLS applies).
-- Webhooks/cron = service_role (bypasses RLS) -> MUST filter by restaurant_id in code.
-- ============================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- helpers
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- users (profile row for every auth.users row)
-- ---------------------------------------------------------------------------
create table public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  role text not null default 'owner' check (role in ('owner','admin')),
  locale text not null default 'de',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger users_updated before update on public.users for each row execute function public.set_updated_at();

-- create profile automatically after signup
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.users (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', ''));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- restaurants
-- ---------------------------------------------------------------------------
create table public.restaurants (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.users(id) on delete cascade,
  name text not null check (length(name) between 1 and 120),
  slug text unique,
  address_street text,
  address_zip text,
  address_city text,
  country text not null default 'DE',
  timezone text not null default 'Europe/Berlin',
  contact_email text,
  human_phone text,             -- E.164, transfer target
  whatsapp_notify_phone text,   -- E.164, where new orders are pushed
  status text not null default 'onboarding'
    check (status in ('onboarding','active','suspended','deleting')),
  onboarding_step int not null default 0 check (onboarding_step between 0 and 5),
  ghl_contact_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index restaurants_owner_idx on public.restaurants(owner_id);
create trigger restaurants_updated before update on public.restaurants for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- voices (global catalog, not tenant data)
-- ---------------------------------------------------------------------------
create table public.voices (
  id uuid primary key default gen_random_uuid(),
  provider text not null default '11labs',
  provider_voice_id text not null,
  display_name text not null,
  gender text not null check (gender in ('female','male')),
  model text not null,
  supported_languages text[] not null default '{de,en,fr,ar,tr}',
  sample_urls jsonb not null default '{}',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (provider, provider_voice_id)
);

-- ---------------------------------------------------------------------------
-- restaurant_settings (1:1)
-- ---------------------------------------------------------------------------
create table public.restaurant_settings (
  restaurant_id uuid primary key references public.restaurants(id) on delete cascade,
  agent_name text not null default 'Lena',
  voice_id uuid references public.voices(id),
  primary_language text not null default 'de' check (primary_language in ('de','en','fr','ar','tr')),
  enabled_languages text[] not null default '{de,en,fr,ar,tr}',
  greeting_template text,
  -- {"mon":[["11:30","14:30"],["17:30","22:00"]], ...}; missing/empty day = closed
  opening_hours jsonb not null default '{}',
  -- [{"date":"2026-12-24","note":"Heiligabend"}]
  special_closures jsonb not null default '[]',
  orders_enabled boolean not null default true,
  pickup_enabled boolean not null default true,
  delivery_enabled boolean not null default false,
  delivery_zips text[] not null default '{}',
  delivery_min_order_cents int not null default 0 check (delivery_min_order_cents >= 0),
  delivery_fee_cents int not null default 0 check (delivery_fee_cents >= 0),
  pickup_lead_minutes int not null default 20 check (pickup_lead_minutes between 0 and 240),
  reservations_enabled boolean not null default true,
  reservation_capacity_per_slot int not null default 20 check (reservation_capacity_per_slot >= 0),
  reservation_duration_min int not null default 90 check (reservation_duration_min between 15 and 600),
  recording_enabled boolean not null default false,          -- GDPR: off by default
  transcript_retention_days int not null default 90 check (transcript_retention_days between 1 and 730),
  recording_retention_days int not null default 30 check (recording_retention_days between 1 and 365),
  data_retention_days int not null default 365 check (data_retention_days between 30 and 3650), -- orders/reservations
  vapi_assistant_id text,
  updated_at timestamptz not null default now()
);
create trigger settings_updated before update on public.restaurant_settings for each row execute function public.set_updated_at();

create or replace function public.create_restaurant_defaults() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.restaurant_settings (restaurant_id, voice_id)
  values (new.id, (select id from public.voices where is_active order by created_at limit 1));
  return new;
end $$;
create trigger restaurant_defaults after insert on public.restaurants
  for each row execute function public.create_restaurant_defaults();

-- ---------------------------------------------------------------------------
-- phone_numbers
-- ---------------------------------------------------------------------------
create table public.phone_numbers (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  e164 text not null unique,
  type text not null check (type in ('purchased','forwarding_target','ported')),
  twilio_sid text,
  twilio_bundle_sid text,
  vapi_phone_number_id text unique,   -- how we identify the restaurant on a call
  status text not null default 'pending_regulatory'
    check (status in ('pending_regulatory','active','released','failed')),
  monthly_cost_cents int,
  released_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index phone_numbers_restaurant_idx on public.phone_numbers(restaurant_id);
create trigger phone_numbers_updated before update on public.phone_numbers for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- calls + transcripts
-- ---------------------------------------------------------------------------
create table public.calls (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  vapi_call_id text not null unique,          -- idempotency key
  phone_number_id uuid references public.phone_numbers(id) on delete set null,
  caller_phone text,
  direction text not null default 'inbound' check (direction in ('inbound','outbound','web')),
  is_test boolean not null default false,
  status text not null default 'in_progress' check (status in ('ringing','in_progress','ended')),
  started_at timestamptz,
  ended_at timestamptz,
  duration_sec int,
  detected_languages text[] not null default '{}',
  outcome text check (outcome in ('order','reservation','info','transfer','abandoned','failed')),
  ended_reason text,
  summary text,
  recording_path text,
  cost_cents int,
  delete_after timestamptz,
  created_at timestamptz not null default now()
);
create index calls_restaurant_started_idx on public.calls(restaurant_id, started_at desc);
create index calls_restaurant_caller_idx on public.calls(restaurant_id, caller_phone);
create index calls_delete_after_idx on public.calls(delete_after);

create table public.call_transcripts (
  id uuid primary key default gen_random_uuid(),
  call_id uuid not null unique references public.calls(id) on delete cascade,
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  messages jsonb not null default '[]',   -- [{role, text, t}]
  delete_after timestamptz,
  created_at timestamptz not null default now()
);
create index call_transcripts_restaurant_idx on public.call_transcripts(restaurant_id);
create index call_transcripts_delete_after_idx on public.call_transcripts(delete_after);

-- ---------------------------------------------------------------------------
-- menus (one row per dish; DECISION 4 = single table + options jsonb)
-- ---------------------------------------------------------------------------
create table public.menus (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  category text not null default 'Allgemein',
  name text not null check (length(name) between 1 and 120),
  description text,
  price_cents int not null check (price_cents >= 0),
  -- [{"name":"Größe","choices":[{"name":"groß","price_delta_cents":200}]}]
  options jsonb not null default '[]',
  tags text[] not null default '{}',        -- halal, vegan, vegetarian, spicy
  allergens text[] not null default '{}',   -- LMIV codes A..N
  is_available boolean not null default true,
  sort_order int not null default 0,
  name_i18n jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index menus_restaurant_idx on public.menus(restaurant_id, category, sort_order);
create trigger menus_updated before update on public.menus for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- faqs
-- ---------------------------------------------------------------------------
create table public.faqs (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  question text not null,
  answer text not null,
  is_sensitive boolean not null default false,  -- e.g. toilet door code: told on the phone, hidden in logs
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index faqs_restaurant_idx on public.faqs(restaurant_id);
create trigger faqs_updated before update on public.faqs for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- orders
-- ---------------------------------------------------------------------------
create table public.orders (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  order_number text not null,
  call_id uuid references public.calls(id) on delete set null,
  channel text not null default 'phone' check (channel in ('phone','whatsapp','web')),
  customer_name text not null,
  customer_phone text,
  type text not null check (type in ('pickup','delivery')),
  delivery_address jsonb,
  items jsonb not null,           -- server-side price snapshot
  subtotal_cents int not null check (subtotal_cents >= 0),
  delivery_fee_cents int not null default 0,
  total_cents int not null check (total_cents >= 0),
  notes text,
  language text,
  marketing_consent boolean not null default false,
  pickup_eta timestamptz,
  status text not null default 'new' check (status in ('new','accepted','ready','completed','cancelled')),
  status_updated_at timestamptz not null default now(),
  delete_after timestamptz,
  created_at timestamptz not null default now(),
  unique (restaurant_id, order_number)
);
create index orders_restaurant_created_idx on public.orders(restaurant_id, created_at desc);
create index orders_restaurant_phone_idx on public.orders(restaurant_id, customer_phone);
create index orders_delete_after_idx on public.orders(delete_after);

-- ---------------------------------------------------------------------------
-- reservations
-- ---------------------------------------------------------------------------
create table public.reservations (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  call_id uuid references public.calls(id) on delete set null,
  customer_name text not null,
  customer_phone text,
  party_size int not null check (party_size > 0 and party_size <= 100),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  notes text,
  language text,
  marketing_consent boolean not null default false,
  status text not null default 'confirmed' check (status in ('confirmed','cancelled','no_show','seated')),
  delete_after timestamptz,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);
create index reservations_restaurant_start_idx on public.reservations(restaurant_id, starts_at);
create index reservations_delete_after_idx on public.reservations(delete_after);

-- ---------------------------------------------------------------------------
-- subscriptions (written only by Stripe webhook)
-- ---------------------------------------------------------------------------
create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null unique references public.restaurants(id) on delete cascade,
  stripe_customer_id text unique,
  stripe_subscription_id text unique,
  plan text check (plan in ('starter','pro','business')),
  status text not null default 'incomplete',
  trial_ends_at timestamptz,
  current_period_start timestamptz,
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  included_minutes int not null default 0,
  used_minutes_period numeric(10,2) not null default 0,
  updated_at timestamptz not null default now()
);
create trigger subscriptions_updated before update on public.subscriptions for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- audit_logs (no personal data in meta!)
-- ---------------------------------------------------------------------------
create table public.audit_logs (
  id bigint generated always as identity primary key,
  restaurant_id uuid,     -- no FK on purpose: survives account deletion
  actor text not null,
  action text not null,
  meta jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index audit_logs_restaurant_idx on public.audit_logs(restaurant_id, created_at desc);

-- ---------------------------------------------------------------------------
-- technical tables (DECISION 7)
-- ---------------------------------------------------------------------------
create table public.outbox_events (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid references public.restaurants(id) on delete cascade,
  type text not null,              -- order.created, reservation.created, order.ready, ...
  payload jsonb not null,
  status text not null default 'pending' check (status in ('pending','sent','failed')),
  attempts int not null default 0,
  last_error text,
  next_attempt_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index outbox_pending_idx on public.outbox_events(status, next_attempt_at);

create table public.webhook_events (
  provider text not null,
  event_id text not null,
  received_at timestamptz not null default now(),
  primary key (provider, event_id)
);

-- ============================================================================
-- functions used by triggers / API
-- ============================================================================

-- retention: compute delete_after from the restaurant's settings
create or replace function public.set_delete_after() returns trigger
language plpgsql security definer set search_path = public as $$
declare s public.restaurant_settings;
begin
  if new.delete_after is not null then return new; end if;
  select * into s from public.restaurant_settings where restaurant_id = new.restaurant_id;
  if tg_table_name = 'call_transcripts' or tg_table_name = 'calls' then
    new.delete_after := now() + make_interval(days => coalesce(s.transcript_retention_days, 90));
  else
    new.delete_after := now() + make_interval(days => coalesce(s.data_retention_days, 365));
  end if;
  return new;
end $$;
create trigger calls_delete_after before insert on public.calls for each row execute function public.set_delete_after();
create trigger transcripts_delete_after before insert on public.call_transcripts for each row execute function public.set_delete_after();
create trigger orders_delete_after before insert on public.orders for each row execute function public.set_delete_after();
create trigger reservations_delete_after before insert on public.reservations for each row execute function public.set_delete_after();

-- short, speakable order number per restaurant per day: A-101, A-102 ... (letter = weekday)
create or replace function public.next_order_number(rid uuid, tz text default 'Europe/Berlin') returns text
language plpgsql security definer set search_path = public as $$
declare
  local_day date := (now() at time zone tz)::date;
  n int;
  letter text := chr(65 + extract(isodow from local_day)::int - 1); -- Mon=A ... Sun=G
begin
  perform pg_advisory_xact_lock(hashtext(rid::text || local_day::text));
  select count(*) + 101 into n from public.orders
   where restaurant_id = rid and (created_at at time zone tz)::date = local_day;
  return letter || '-' || n;
end $$;
revoke all on function public.next_order_number(uuid, text) from public, anon, authenticated;

-- order status change: timestamp + outbox event for "ready" notification
create or replace function public.on_order_status_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status is distinct from old.status then
    new.status_updated_at := now();
    if new.status = 'ready' and new.customer_phone is not null then
      insert into public.outbox_events (restaurant_id, type, payload)
      values (new.restaurant_id, 'order.ready',
              jsonb_build_object('order_id', new.id, 'order_number', new.order_number,
                                 'customer_phone', new.customer_phone, 'language', new.language));
    end if;
  end if;
  return new;
end $$;
create trigger orders_status_change before update on public.orders
  for each row execute function public.on_order_status_change();

-- usage counter: add minutes of finished, non-test calls to the current period
create or replace function public.on_call_ended() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'ended' and (old is null or old.status <> 'ended')
     and not new.is_test and coalesce(new.duration_sec, 0) > 0 then
    update public.subscriptions
       set used_minutes_period = used_minutes_period + round(new.duration_sec / 60.0, 2)
     where restaurant_id = new.restaurant_id;
  end if;
  return new;
end $$;
create trigger calls_usage after insert or update of status on public.calls
  for each row execute function public.on_call_ended();

-- ============================================================================
-- RLS
-- ============================================================================
create or replace function public.owns_restaurant(rid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.restaurants where id = rid and owner_id = auth.uid())
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.users where id = auth.uid() and role = 'admin')
$$;

alter table public.users enable row level security;
alter table public.restaurants enable row level security;
alter table public.voices enable row level security;
alter table public.restaurant_settings enable row level security;
alter table public.phone_numbers enable row level security;
alter table public.calls enable row level security;
alter table public.call_transcripts enable row level security;
alter table public.menus enable row level security;
alter table public.faqs enable row level security;
alter table public.orders enable row level security;
alter table public.reservations enable row level security;
alter table public.subscriptions enable row level security;
alter table public.audit_logs enable row level security;
alter table public.outbox_events enable row level security;
alter table public.webhook_events enable row level security;

-- users: read/update own row; role column is not updatable by clients
create policy users_select on public.users for select to authenticated using (id = auth.uid() or public.is_admin());
create policy users_update on public.users for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
revoke update on public.users from authenticated;
grant update (full_name, locale) on public.users to authenticated;

-- restaurants: owner only; status / onboarding managed by server
create policy restaurants_select on public.restaurants for select to authenticated using (owner_id = auth.uid() or public.is_admin());
create policy restaurants_insert on public.restaurants for insert to authenticated with check (owner_id = auth.uid());
create policy restaurants_update on public.restaurants for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
revoke update on public.restaurants from authenticated;
grant update (name, address_street, address_zip, address_city, contact_email, human_phone, whatsapp_notify_phone, onboarding_step)
  on public.restaurants to authenticated;
revoke insert on public.restaurants from authenticated;
grant insert (owner_id, name, address_street, address_zip, address_city, contact_email, human_phone, whatsapp_notify_phone)
  on public.restaurants to authenticated;
-- one restaurant per owner in V1
create unique index restaurants_one_per_owner on public.restaurants(owner_id);

-- voices: readable catalog
create policy voices_select on public.voices for select to authenticated using (is_active or public.is_admin());

-- settings / menus / faqs: full CRUD for owner (settings: no insert/delete, created by trigger)
create policy settings_select on public.restaurant_settings for select to authenticated using (public.owns_restaurant(restaurant_id) or public.is_admin());
create policy settings_update on public.restaurant_settings for update to authenticated using (public.owns_restaurant(restaurant_id)) with check (public.owns_restaurant(restaurant_id));
revoke update on public.restaurant_settings from authenticated;
grant update (agent_name, voice_id, primary_language, enabled_languages, greeting_template, opening_hours, special_closures,
  orders_enabled, pickup_enabled, delivery_enabled, delivery_zips, delivery_min_order_cents, delivery_fee_cents, pickup_lead_minutes,
  reservations_enabled, reservation_capacity_per_slot, reservation_duration_min, recording_enabled,
  transcript_retention_days, recording_retention_days, data_retention_days)
  on public.restaurant_settings to authenticated;

create policy menus_all on public.menus for all to authenticated
  using (public.owns_restaurant(restaurant_id)) with check (public.owns_restaurant(restaurant_id));
create policy faqs_all on public.faqs for all to authenticated
  using (public.owns_restaurant(restaurant_id)) with check (public.owns_restaurant(restaurant_id));

-- server-written tables: owner can read (and delete calls/orders/reservations for GDPR)
create policy phone_numbers_select on public.phone_numbers for select to authenticated using (public.owns_restaurant(restaurant_id) or public.is_admin());
create policy calls_select on public.calls for select to authenticated using (public.owns_restaurant(restaurant_id) or public.is_admin());
create policy calls_delete on public.calls for delete to authenticated using (public.owns_restaurant(restaurant_id));
create policy transcripts_select on public.call_transcripts for select to authenticated using (public.owns_restaurant(restaurant_id));
create policy transcripts_delete on public.call_transcripts for delete to authenticated using (public.owns_restaurant(restaurant_id));

create policy orders_select on public.orders for select to authenticated using (public.owns_restaurant(restaurant_id) or public.is_admin());
create policy orders_update on public.orders for update to authenticated using (public.owns_restaurant(restaurant_id)) with check (public.owns_restaurant(restaurant_id));
create policy orders_delete on public.orders for delete to authenticated using (public.owns_restaurant(restaurant_id));
revoke insert, update on public.orders from authenticated;
grant update (status, notes) on public.orders to authenticated;

create policy reservations_select on public.reservations for select to authenticated using (public.owns_restaurant(restaurant_id) or public.is_admin());
create policy reservations_update on public.reservations for update to authenticated using (public.owns_restaurant(restaurant_id)) with check (public.owns_restaurant(restaurant_id));
create policy reservations_delete on public.reservations for delete to authenticated using (public.owns_restaurant(restaurant_id));
revoke insert, update on public.reservations from authenticated;
grant update (status, notes) on public.reservations to authenticated;

create policy subscriptions_select on public.subscriptions for select to authenticated using (public.owns_restaurant(restaurant_id) or public.is_admin());
create policy audit_select on public.audit_logs for select to authenticated using (public.is_admin());
-- outbox_events / webhook_events: no policies => no client access at all

-- defense in depth: server-only tables/operations are not even granted
revoke all on public.outbox_events, public.webhook_events from authenticated;
revoke insert, update, delete on public.audit_logs, public.subscriptions, public.phone_numbers from authenticated;
revoke insert, update on public.calls, public.call_transcripts from authenticated;
revoke insert, delete on public.restaurant_settings from authenticated;
revoke insert, update, delete on public.voices from authenticated;

-- anon gets nothing from any table
revoke all on all tables in schema public from anon;

-- realtime (Supabase creates this publication; guarded for plain Postgres)
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.orders, public.reservations, public.calls;
  end if;
end $$;
