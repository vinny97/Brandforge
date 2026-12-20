-- Harden weekly review transitions: serialize replacement creation on a
-- channel, recover saved drafts from in-flight-but-unready replacements, and
-- clear stale failure metadata on approval/restore.

create or replace function public.review_weekly_slot(
  p_workspace uuid, p_actor uuid, p_slot uuid, p_version uuid, p_updated timestamptz,
  p_shown timestamptz, p_time timestamptz, p_action text, p_text text default ''
) returns void language plpgsql set search_path = public as $$
declare
  s campaign_execution_slots%rowtype;
  p social_posts%rowtype;
  replacement campaign_execution_slots%rowtype;
begin
  if not exists(select 1 from workspace_members where workspace_id=p_workspace and user_id=p_actor
    and role in ('OWNER','ADMIN','EDITOR') and status='ACTIVE') then raise exception 'Editor access required'; end if;
  select * into strict s from campaign_execution_slots where id=p_slot and workspace_id=p_workspace
    and effective_publishing_mode='APPROVAL' for update;
  select * into strict p from social_posts where id=s.social_post_id and workspace_id=p_workspace for update;
  if p.version_id is distinct from p_version or p.updated_at is distinct from p_updated or s.scheduled_for is distinct from p_shown then
    raise exception 'This post changed. Refresh the review.'; end if;
  if p_action='restore' then
    if s.skip_reason is distinct from 'Saved in weekly review' or p.status<>'DRAFT' then raise exception 'Draft changed'; end if;
    select * into replacement from campaign_execution_slots where metadata->>'weekly_original'=s.id::text
      and status not in ('CANCELLED','SKIPPED') order by slot_revision desc limit 1 for update;
    if found then
      if replacement.status in ('PROPOSED','MATERIALIZED','FAILED','BLOCKED') then
        update campaign_execution_slots
        set status='CANCELLED',cancelled_at=now(),user_modified_at=now(),
          skip_reason='REPLACED_BY_RESTORED_DRAFT'
        where id=replacement.id;
      elsif replacement.status not in ('FAILED','BLOCKED') then
        raise exception 'This slot has a replacement. Open the saved project to choose another date.';
      end if;
    end if;
    update social_posts set status='NEEDS_APPROVAL' where id=p.id;
    update campaign_execution_slots set status='NEEDS_APPROVAL',skip_reason=null,skipped_at=null,
      blocked_reason=null,failure_code=null where id=s.id;
  elsif p_action='undo' then
    if p.status<>'SCHEDULED' or s.status<>'SCHEDULED' or s.scheduled_for<=now() then raise exception 'Publishing has already started'; end if;
    update social_posts set status='NEEDS_APPROVAL',approved_at=null,approved_by_user_id=null,scheduled_for=null where id=p.id;
    update campaign_execution_slots set status='NEEDS_APPROVAL' where id=s.id;
  else
    if p.status<>'NEEDS_APPROVAL' or s.status<>'NEEDS_APPROVAL' then raise exception 'This post has already been reviewed'; end if;
    if p_action='approve' then
      if p_time is null or p_time<=now() or (s.scheduled_for>now() and s.scheduled_for<>p_time) then raise exception 'Choose a future publishing time'; end if;
      if exists(select 1 from campaign_execution_slots where id<>s.id and campaign_channel_id=s.campaign_channel_id and scheduled_for=p_time and status not in ('CANCELLED','SKIPPED','FAILED','BLOCKED')) then raise exception 'This publishing time is occupied'; end if;
      update social_posts set status='SCHEDULED', scheduled_for=p_time,approved_at=now(),approved_by_user_id=p_actor,failure_reason=null where id=p.id;
      update campaign_execution_slots set status='SCHEDULED',scheduled_for=p_time,user_modified_at=now(),
        blocked_reason=null,failure_code=null where id=s.id;
    elsif p_action='edit' then
      if length(trim(p_text)) not between 1 and 2200 then raise exception 'Enter a caption of 1 to 2,200 characters'; end if;
      update social_posts set caption=trim(p_text) where id=p.id;
    elsif p_action in ('save','swap','use_saved') then
      update social_posts set status='DRAFT',scheduled_for=null where id=p.id;
      update campaign_execution_slots set status='SKIPPED',skip_reason='Saved in weekly review',skipped_at=now(),user_modified_at=now() where id=s.id;
      if p_action='use_saved' then
        select * into strict replacement from campaign_execution_slots where id=p_text::uuid
          and id<>s.id and workspace_id=s.workspace_id and campaign_channel_id=s.campaign_channel_id
          and format=s.format and status='SKIPPED' and skip_reason='Saved in weekly review' for update;
        update social_posts set status='NEEDS_APPROVAL' where id=replacement.social_post_id and status='DRAFT';
        if not found then raise exception 'The saved draft changed'; end if;
        update campaign_execution_slots set status='NEEDS_APPROVAL',scheduled_for=s.scheduled_for,
          skip_reason=null,skipped_at=null,blocked_reason=null,failure_code=null,user_modified_at=now(),
          metadata=metadata||jsonb_build_object('weekly_original',s.id)
          where id=replacement.id;
      elsif p_action='swap' then
        -- Serialize replacement creation per channel so concurrent swaps cannot
        -- collide on the next slot_revision.
        perform 1 from campaign_channels where id=s.campaign_channel_id for update;
        insert into campaign_execution_slots(workspace_id,brand_id,campaign_id,campaign_channel_id,scheduled_for,local_schedule_key,
          slot_revision,idempotency_key,format,effective_publishing_mode,metadata)
        values(s.workspace_id,s.brand_id,s.campaign_id,s.campaign_channel_id,s.scheduled_for,s.local_schedule_key,
          (select max(slot_revision)+1 from campaign_execution_slots where campaign_channel_id=s.campaign_channel_id and local_schedule_key=s.local_schedule_key),
          'weekly-swap:'||gen_random_uuid(),s.format,'APPROVAL',s.metadata||jsonb_build_object('weekly_original',s.id,'hook',
          'Create a different angle for this slot. Owner feedback: '||left(p_text,200)||'. Previous caption: '||left(p.caption,500)));
      end if;
    else raise exception 'Unknown review action';
    end if;
  end if;
  insert into campaign_activity_events(workspace_id,brand_id,campaign_id,event_type,message,metadata,created_by_user_id)
    values(s.workspace_id,s.brand_id,s.campaign_id,'WEEKLY_REVIEW_'||upper(p_action),'Weekly review: '||p_action,
      jsonb_build_object('socialPostId',p.id,'versionId',p.version_id,'slotId',s.id,'feedback',case when p_action='swap' then left(p_text,200) end),p_actor);
end $$;
revoke all on function public.review_weekly_slot(uuid,uuid,uuid,uuid,timestamptz,timestamptz,timestamptz,text,text) from public, anon, authenticated;
grant execute on function public.review_weekly_slot(uuid,uuid,uuid,uuid,timestamptz,timestamptz,timestamptz,text,text) to service_role;
