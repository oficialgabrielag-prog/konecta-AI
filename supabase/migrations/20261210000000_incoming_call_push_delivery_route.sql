-- Route incoming-call push notifications directly to the messages area.
-- The recipient's call manager will immediately query the pending call on app open.
create or replace function konecta_learning.dispatch_notification_push()
returns trigger
language plpgsql
security definer
set search_path to 'pg_catalog', 'public', 'konecta_learning'
as $function$
declare
  v_worker_secret text;
  v_request_id bigint;
  v_target_url text := '/notifications';
  v_parent_post_id uuid;
  v_target_type text := lower(coalesce(new.target_type, ''));
begin
  if new.user_id is null or coalesce(trim(new.title),'') = '' then return new; end if;
  if new.target_id is not null then
    case v_target_type
      when 'post', 'posts' then v_target_url := '/p/' || new.target_id::text;
      when 'reel', 'reels' then v_target_url := '/r/' || new.target_id::text;
      when 'video', 'videos' then v_target_url := '/v/' || new.target_id::text;
      when 'idea', 'ideas' then v_target_url := '/i/' || new.target_id::text;
      when 'profile', 'user', 'users' then v_target_url := '/u/' || new.target_id::text;
      when 'book', 'author_book', 'author_books' then v_target_url := '/l/' || new.target_id::text;
      when 'community', 'communities' then v_target_url := '/c/' || new.target_id::text;
      when 'project', 'project_application' then v_target_url := '/projects';
      when 'event', 'events' then v_target_url := '/events';
      when 'conversation', 'message', 'call' then v_target_url := '/messages';
      when 'agent_cycle', 'learning_run', 'moderation_action', 'admin_message' then v_target_url := '/admin';
      when 'comment', 'post_comment', 'post_comments' then
        select pc.post_id into v_parent_post_id from public.post_comments pc where pc.id = new.target_id limit 1;
        if v_parent_post_id is not null then v_target_url := '/p/' || v_parent_post_id::text; end if;
      else v_target_url := '/notifications';
    end case;
  end if;

  select setting_value->>'value' into v_worker_secret
  from public.konecta_ai_settings where setting_key = 'worker_secret' limit 1;
  if coalesce(v_worker_secret,'') = '' then
    raise warning 'KONECTA push dispatcher skipped: worker secret unavailable';
    return new;
  end if;

  select net.http_post(
    url := 'https://rrczdshxyuamtomuswmv.supabase.co/functions/v1/send-push',
    headers := jsonb_build_object('Content-Type','application/json','x-konecta-worker-secret',v_worker_secret),
    body := jsonb_build_object(
      'user_id',new.user_id,'title',new.title,'body',coalesce(new.body,''),
      'url',v_target_url,'notification_id',new.id,'notification_type',new.notification_type,
      'target_type',new.target_type,'target_id',new.target_id,
      'tag',case when new.notification_type = 'incoming_call' then 'konecta-call-' || new.target_id::text else new.id::text end
    ),
    timeout_milliseconds := 20000
  ) into v_request_id;
  return new;
exception when others then
  raise warning 'KONECTA push dispatch failed for notification %: %', new.id, sqlerrm;
  return new;
end;
$function$;
