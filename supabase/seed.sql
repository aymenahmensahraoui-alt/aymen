-- Voice catalog. These are ElevenLabs premade voices.
-- ⚠️ VERIFY before launch: listen to each voice in de/tr/ar with the chosen model
-- (eleven_flash_v2_5 = low latency, multilingual). Replace IDs if quality is poor.
insert into public.voices (provider, provider_voice_id, display_name, gender, model) values
  ('11labs', 'XB0fDUnXU5powFXDhCwa', 'Charlotte', 'female', 'eleven_flash_v2_5'),
  ('11labs', 'EXAVITQu4vr4xnSDxMaL', 'Sarah',     'female', 'eleven_flash_v2_5'),
  ('11labs', 'XrExE9yKIg1WjnnlVkGX', 'Matilda',   'female', 'eleven_flash_v2_5'),
  ('11labs', 'onwK4e9ZLuTAKqWW03F9', 'Daniel',    'male',   'eleven_flash_v2_5'),
  ('11labs', 'pNInz6obpgDQGcFmaJgB', 'Adam',      'male',   'eleven_flash_v2_5'),
  ('11labs', 'ErXwobaYiN019PkySvjV', 'Antoni',    'male',   'eleven_flash_v2_5')
on conflict do nothing;
