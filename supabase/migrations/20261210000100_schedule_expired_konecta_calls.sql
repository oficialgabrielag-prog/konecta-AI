-- Expire unanswered calls even when both users are offline.
create or replace function public.expire_stale_konecta_calls()
returns integer
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  v_call record;
  v_now timestamptz := now();
  v_count integer := 0;
begin
  for v_call in
    update public.konecta_calls
       set status = 'missed', ended_at = v_now
     where status = 'ringing' and ringing_expires_at <= v_now
    returning id
  loop
    update public.konecta_call_participants
       set status = 'missed', left_at = v_now
     where call_id = v_call.id and status = 'ringing';
    insert into public.konecta_call_events(call_id, actor_id, event_type, payload)
    values (v_call.id, null, 'missed', jsonb_build_object('source', 'expiry_scheduler'));
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;
revoke all on function public.expire_stale_konecta_calls() from public;
grant execute on function public.expire_stale_konecta_calls() to service_role;
do $$
declare v_job_id bigint;
begin
  for v_job_id in select jobid from cron.job where jobname = 'konecta-expire-stale-calls'
  loop perform cron.unschedule(v_job_id); end loop;
  perform cron.schedule('konecta-expire-stale-calls', '* * * * *', 'select public.expire_stale_konecta_calls();');
end;
$$;
