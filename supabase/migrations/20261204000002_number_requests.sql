-- A number can be requested before it exists (German numbers need a Twilio Regulatory Bundle,
-- which the admin creates in the Twilio console). Request details live on the row until purchase.
alter table public.phone_numbers alter column e164 drop not null;
alter table public.phone_numbers add column request jsonb;  -- {mode, area_code, address:{...}, operator}

-- storage buckets (Supabase only; skipped on plain Postgres)
do $$ begin
  if exists (select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'buckets') then
    insert into storage.buckets (id, name, public) values ('recordings', 'recordings', false) on conflict do nothing;
    insert into storage.buckets (id, name, public) values ('voice-samples', 'voice-samples', true) on conflict do nothing;
    insert into storage.buckets (id, name, public) values ('exports', 'exports', false) on conflict do nothing;
  end if;
end $$;

-- minutes are reported to Stripe Billing Meters by /api/cron/usage
alter table public.calls add column usage_reported boolean not null default false;
create index calls_usage_unreported_idx on public.calls(usage_reported) where usage_reported = false;
