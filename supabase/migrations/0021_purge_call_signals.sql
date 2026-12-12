-- B5 privacy: signaling SDP and ICE candidates are ephemeral; retain call history only.
create or replace function public.purge_terminal_call_signals()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status in ('declined', 'missed', 'ended', 'failed')
     and old.status in ('ringing', 'accepted') then
    delete from public.call_signals where call_id = new.id;
  end if;
  return new;
end $$;

create trigger purge_call_signals_after_terminal
  after update of status on public.call_sessions
  for each row execute function public.purge_terminal_call_signals();
