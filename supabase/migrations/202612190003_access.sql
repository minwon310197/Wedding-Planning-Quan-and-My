begin;

-- Keep wedding_private outside the Data API's exposed schemas.
drop policy wedding_plans_read_own on public.wedding_plans;
drop policy wedding_plan_history_read_own on public.wedding_plan_history;
revoke all on table public.wedding_plans, public.wedding_plan_history
  from public, anon, authenticated, service_role;
revoke all on function public.save_wedding_plan(integer, jsonb),
  wedding_private.save_wedding_plan(integer, jsonb), wedding_private.archive_wedding_plan()
  from public, anon, authenticated, service_role;

create table wedding_private.settings (
  singleton boolean primary key default true check (singleton),
  owner_id uuid not null references auth.users (id) on delete restrict
);

create table wedding_private.members (
  user_id uuid primary key references auth.users (id) on delete cascade,
  role text not null default 'viewer' check (role in ('viewer', 'maintainer', 'admin')),
  active boolean not null default true
);

create table wedding_private.role_pages (
  role text primary key check (role in ('viewer', 'maintainer')),
  pages text[] not null default '{}' check (
    pg_catalog.array_position(pages, null) is null
    and pages <@ array['overview', 'guests', 'seating', 'tables']::text[]
  )
);

alter table wedding_private.settings enable row level security;
alter table wedding_private.members enable row level security;
alter table wedding_private.role_pages enable row level security;
revoke all on table wedding_private.settings, wedding_private.members, wedding_private.role_pages
  from public, anon, authenticated, service_role;

insert into wedding_private.role_pages (role) values ('viewer'), ('maintainer');

create function wedding_private.reject_owner_change()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  raise exception 'The wedding owner is permanent' using errcode = '42501';
end;
$function$;

create trigger wedding_owner_immutable
before update or delete on wedding_private.settings
for each row execute function wedding_private.reject_owner_change();

-- Run only as the migration owner in the SQL Editor. The trusted database
-- identity identifies the original plan to use. No plan rows are copied.
create function wedding_private.bootstrap_owner(target_id uuid)
returns void
language plpgsql
set search_path = ''
as $function$
begin
  if not exists (
    select 1
    from auth.users as candidate
    join auth.identities as identity on identity.user_id = candidate.id
    where candidate.id = target_id
      and candidate.is_anonymous is false
      and candidate.email_confirmed_at is not null
      and pg_catalog.btrim(candidate.email) <> ''
      and candidate.deleted_at is null
      and (candidate.banned_until is null or candidate.banned_until <= pg_catalog.statement_timestamp())
      and identity.provider = 'google'
      and identity.identity_data ->> 'email_verified' = 'true'
      and pg_catalog.lower(identity.identity_data ->> 'email') = pg_catalog.lower(candidate.email)
  ) then
    raise exception 'The wedding owner must have a verified Google identity' using errcode = '42501';
  end if;

  insert into wedding_private.settings (owner_id) values (target_id)
  on conflict (singleton) do nothing;

  if not exists (select 1 from wedding_private.settings as settings where settings.owner_id = target_id) then
    raise exception 'The wedding owner is already configured' using errcode = '42501';
  end if;
end;
$function$;

create function wedding_private.access_context()
returns table (owner_id uuid, caller_id uuid, caller_role text, is_active boolean, allowed_pages text[])
language plpgsql
security definer
set search_path = ''
as $function$
begin
  caller_id := auth.uid();
  if (auth.jwt() -> 'is_anonymous') is distinct from 'false'::jsonb or not exists (
    select 1 from auth.users as caller
    where caller.id = caller_id
      and caller.is_anonymous is false
      and caller.email_confirmed_at is not null
      and pg_catalog.btrim(caller.email) <> ''
      and caller.deleted_at is null
      and (caller.banned_until is null or caller.banned_until <= pg_catalog.statement_timestamp())
  ) then
    raise exception 'A verified permanent account is required' using errcode = '42501';
  end if;

  -- Every operation that relies on these permissions holds a shared lock.
  -- Admin mutations take the same lock exclusively before authorizing.
  select settings.owner_id into owner_id from wedding_private.settings as settings for share;
  caller_role := 'viewer';
  is_active := false;
  allowed_pages := '{}'::text[];
  if owner_id is null then
    return next;
    return;
  end if;

  if owner_id = caller_id then
    caller_role := 'admin';
    is_active := true;
  else
    if not exists (select 1 from wedding_private.members as member where member.user_id = caller_id) then
      insert into wedding_private.members (user_id) values (caller_id)
      on conflict (user_id) do nothing;
    end if;
    select member.role, member.active into strict caller_role, is_active
    from wedding_private.members as member where member.user_id = caller_id;
  end if;

  if is_active then
    if caller_role = 'admin' then
      allowed_pages := array['overview', 'guests', 'seating', 'tables']::text[];
    else
      select grants.pages into strict allowed_pages
      from wedding_private.role_pages as grants where grants.role = caller_role;
    end if;
  end if;

  return next;
end;
$function$;

create function wedding_private.require_page(page_key text, writing boolean)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  access record;
begin
  select * into strict access from wedding_private.access_context();
  if access.owner_id is null or not access.is_active or writing is null or page_key is null
    or (page_key = 'full' and access.caller_role <> 'admin')
    or (page_key <> 'full' and not (page_key = any (access.allowed_pages)))
    or (writing and (page_key = 'overview' or access.caller_role = 'viewer')) then
    raise exception 'This wedding operation is not permitted' using errcode = '42501';
  end if;

  return access.owner_id;
end;
$function$;

create function wedding_private.wedding_access()
returns jsonb
language sql
security definer
set search_path = ''
as $function$
  select pg_catalog.jsonb_build_object(
    'role', access.caller_role,
    'active', access.is_active,
    'pages', access.allowed_pages,
    'root', coalesce(access.owner_id = access.caller_id, false),
    'configured', access.owner_id is not null
  )
  from wedding_private.access_context() as access;
$function$;

create function wedding_private.wedding_admin()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  root_id uuid := wedding_private.require_page('full', false);
begin
  return pg_catalog.jsonb_build_object(
    'users', (
      select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'id', account.id,
        'email', account.email,
        'role', case when account.id = root_id then 'admin' else member.role end,
        'active', account.id = root_id or member.active,
        'root', account.id = root_id
      ) order by (account.id = root_id) desc, account.email, account.id), '[]'::jsonb)
      from auth.users as account
      left join wedding_private.members as member on member.user_id = account.id
      where (account.id = root_id or member.user_id is not null)
        and account.is_anonymous is false
        and account.email_confirmed_at is not null
        and pg_catalog.btrim(account.email) <> ''
        and account.deleted_at is null
    ),
    'permissions', (
      select pg_catalog.jsonb_object_agg(grants.role, grants.pages)
      from wedding_private.role_pages as grants
    )
  );
end;
$function$;

create function wedding_private.wedding_set_member(target_id uuid, new_role text, enabled boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  root_id uuid;
begin
  -- Reject ineligible callers before lock contention. Recheck after locking below.
  if not exists (
    select 1 from wedding_private.settings as cfg
    where cfg.owner_id = auth.uid() or exists (
      select 1 from wedding_private.members as m
      where m.user_id = auth.uid() and m.role = 'admin' and m.active
    )
  ) then
    raise exception 'Administrator required' using errcode = '42501';
  end if;
  perform 1 from wedding_private.settings for update;
  root_id := wedding_private.require_page('full', true);

  if target_id is null or new_role is null or new_role not in ('viewer', 'maintainer', 'admin')
    or enabled is null then
    raise exception 'A member, valid role and active state are required' using errcode = '22023';
  end if;

  if target_id = root_id or target_id = auth.uid() then
    raise exception 'The root owner and your own membership are protected' using errcode = '42501';
  end if;

  -- Any active admin may manage another non-owner, including another admin.
  update wedding_private.members as member set role = new_role, active = enabled
  where member.user_id = target_id;
  if not found then
    raise exception 'Wedding member not found' using errcode = '22023';
  end if;
end;
$function$;

create function wedding_private.wedding_set_pages(target_role text, allowed_pages text[])
returns void
language plpgsql
security definer
set search_path = ''
as $function$
begin
  -- Reject ineligible callers before lock contention. Recheck after locking below.
  if not exists (
    select 1 from wedding_private.settings as cfg
    where cfg.owner_id = auth.uid() or exists (
      select 1 from wedding_private.members as m
      where m.user_id = auth.uid() and m.role = 'admin' and m.active
    )
  ) then
    raise exception 'Administrator required' using errcode = '42501';
  end if;
  perform 1 from wedding_private.settings for update;
  perform wedding_private.require_page('full', true);

  if target_role is null or target_role not in ('viewer', 'maintainer') or allowed_pages is null
    or coalesce(pg_catalog.array_ndims(allowed_pages), 1) <> 1 then
    raise exception 'A configurable role and a page list are required' using errcode = '22023';
  end if;
  if pg_catalog.array_position(allowed_pages, null) is not null
    or not (allowed_pages <@ array['overview', 'guests', 'seating', 'tables']::text[]) then
    raise exception 'Unknown wedding page' using errcode = '22023';
  end if;

  update wedding_private.role_pages as grants
  set pages = array(
    select available.page
    from pg_catalog.unnest(array['overview', 'guests', 'seating', 'tables']::text[])
      with ordinality as available(page, position)
    where available.page = any(allowed_pages)
    order by available.position
  )
  where grants.role = target_role;
end;
$function$;

create function public.wedding_access()
returns jsonb language sql security invoker set search_path = ''
as $function$ select wedding_private.wedding_access(); $function$;

create function public.wedding_admin()
returns jsonb language sql security invoker set search_path = ''
as $function$ select wedding_private.wedding_admin(); $function$;

create function public.wedding_set_member(target_id uuid, new_role text, enabled boolean)
returns void language sql security invoker set search_path = ''
as $function$ select wedding_private.wedding_set_member(target_id, new_role, enabled); $function$;

create function public.wedding_set_pages(target_role text, allowed_pages text[])
returns void language sql security invoker set search_path = ''
as $function$ select wedding_private.wedding_set_pages(target_role, allowed_pages); $function$;

revoke all on function wedding_private.reject_owner_change(), wedding_private.bootstrap_owner(uuid),
  wedding_private.access_context(), wedding_private.require_page(text, boolean),
  wedding_private.wedding_access(), wedding_private.wedding_admin(),
  wedding_private.wedding_set_member(uuid, text, boolean), wedding_private.wedding_set_pages(text, text[]),
  public.wedding_access(), public.wedding_admin(), public.wedding_set_member(uuid, text, boolean),
  public.wedding_set_pages(text, text[])
  from public, anon, authenticated, service_role;

grant execute on function wedding_private.wedding_access(), wedding_private.wedding_admin(),
  wedding_private.wedding_set_member(uuid, text, boolean), wedding_private.wedding_set_pages(text, text[]),
  public.wedding_access(), public.wedding_admin(), public.wedding_set_member(uuid, text, boolean),
  public.wedding_set_pages(text, text[])
  to authenticated;

commit;
