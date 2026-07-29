-- O1: atomic, retry-safe creation of a workspace, owner membership, primary
-- brand, and owner onboarding record.
alter table public.workspaces
  add column if not exists onboarding_request_key text;

create unique index if not exists workspaces_owner_onboarding_request_key_idx
  on public.workspaces(created_by_user_id, onboarding_request_key)
  where onboarding_request_key is not null;

create or replace function public.workspace_onboarding_brand_tenant_check()
returns trigger
language plpgsql
as $$
begin
  if new.brand_id is not null and not exists (
    select 1 from public.brands
    where id = new.brand_id and workspace_id = new.workspace_id
  ) then
    raise exception 'workspace_onboarding_brand_tenant_mismatch';
  end if;
  return new;
end;
$$;

drop trigger if exists workspace_onboarding_brand_tenant_check on public.workspace_onboarding;
create trigger workspace_onboarding_brand_tenant_check
before insert or update on public.workspace_onboarding
for each row execute function public.workspace_onboarding_brand_tenant_check();

create or replace function public.create_post_registration_workspace(
  p_workspace_name text,
  p_workspace_slug text,
  p_business_name text,
  p_website_url text,
  p_business_category text,
  p_owner_user_id uuid,
  p_onboarding_key text,
  p_create_onboarding boolean
)
returns table(workspace_id uuid, brand_id uuid)
language plpgsql
security definer
set search_path = public
as $$
declare
  created_workspace_id uuid;
  created_brand_id uuid;
begin
  if auth.uid() is distinct from p_owner_user_id then
    raise exception 'workspace_creation_access_denied';
  end if;

  select w.id, b.id
  into created_workspace_id, created_brand_id
  from public.workspaces w
  join public.brands b on b.workspace_id = w.id
  where w.created_by_user_id = p_owner_user_id
    and w.onboarding_request_key = p_onboarding_key
  order by b.created_at asc
  limit 1;

  if created_workspace_id is not null then
    return query select created_workspace_id as workspace_id, created_brand_id as brand_id;
    return;
  end if;

  insert into public.workspaces (
    name, slug, created_by_user_id, onboarding_request_key
  ) values (
    p_workspace_name, p_workspace_slug, p_owner_user_id, p_onboarding_key
  ) returning id into created_workspace_id;

  insert into public.workspace_members (workspace_id, user_id, role, status)
  values (created_workspace_id, p_owner_user_id, 'OWNER', 'ACTIVE');

  insert into public.brands (workspace_id, name, website_url, industry)
  values (
    created_workspace_id, p_business_name, p_website_url, p_business_category
  ) returning id into created_brand_id;

  if p_create_onboarding then
    insert into public.workspace_onboarding (
      workspace_id, brand_id, owner_user_id, status
    ) values (
      created_workspace_id, created_brand_id, p_owner_user_id,
      'BASIC_DETAILS_REQUIRED'
    );
  end if;

  return query select created_workspace_id as workspace_id, created_brand_id as brand_id;
end;
$$;

revoke all on function public.create_post_registration_workspace(
  text, text, text, text, text, uuid, text, boolean
) from public;
grant execute on function public.create_post_registration_workspace(
  text, text, text, text, text, uuid, text, boolean
) to authenticated;
