-- 0025: store platform-native FCM/APNs tokens for direct Supabase Edge Function delivery.
alter table public.devices
  add column if not exists native_push_token text,
  add column if not exists native_push_provider text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'devices_native_push_provider_check'
      and conrelid = 'public.devices'::regclass
  ) then
    alter table public.devices
      add constraint devices_native_push_provider_check
      check (native_push_provider is null or native_push_provider in ('fcm', 'apns'));
  end if;
end $$;

create unique index if not exists devices_native_push_token_uq
  on public.devices (native_push_token)
  where native_push_token is not null;

create index if not exists idx_devices_native_push_user
  on public.devices (user_id, native_push_provider)
  where native_push_token is not null;
