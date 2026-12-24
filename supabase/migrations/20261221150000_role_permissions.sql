begin;

create function wedding_private.permission_keys() returns text[]
language sql immutable set search_path = ''
as $$ select array['overview','guests','seating','tables','details','edit-guests','edit-seating','edit-tables',
    'full','workbook','invitation-editor','invitation-responses','admin']::text[]; $$;

alter table wedding_private.role_pages drop constraint role_pages_pages_check;
alter table wedding_private.role_pages add constraint role_pages_pages_check check (
  pg_catalog.array_position(pages, null) is null and pages <@ wedding_private.permission_keys()
);

-- Preserve previously available maintainer operations after the migration.
update wedding_private.role_pages
set pages = pages || array['details'] || array(
  select 'edit-' || page from pg_catalog.unnest(pages) as p(page) where page <> 'overview'
)
where role = 'maintainer' and cardinality(pages) > 0;

revoke all on function wedding_private.permission_keys() from public, anon, authenticated, service_role;


create or replace function wedding_private.access_context()
returns table (owner_id uuid, caller_id uuid, caller_role text, is_active boolean, allowed_pages text[])
language plpgsql
security definer
set search_path = ''
as $function$
begin
  caller_id := auth.uid();
  if pg_catalog.current_setting('role', true) = 'anon' and caller_id is null then
    -- A visitor has no membership to create, update, or impersonate.
    select settings.owner_id into owner_id from wedding_private.settings as settings for share;
    caller_role := 'viewer';
    is_active := owner_id is not null;
    allowed_pages := '{}'::text[];
    if is_active then
      select grants.pages into strict allowed_pages
      from wedding_private.role_pages as grants where grants.role = 'viewer';
    end if;
    return next;
    return;
  end if;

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
      allowed_pages := wedding_private.permission_keys();
    else
      select grants.pages into strict allowed_pages
      from wedding_private.role_pages as grants where grants.role = caller_role;
    end if;
  end if;

  return next;
end;
$function$;

create function wedding_private.require_permission(permission_key text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  access record;
begin
  select * into strict access from wedding_private.access_context();
  if access.owner_id is null or not access.is_active
     or permission_key is null or not (permission_key = any (access.allowed_pages)) then
    raise exception 'This wedding operation is not permitted' using errcode = '42501';
  end if;
  return access.owner_id;
end;
$$;

revoke all on function wedding_private.require_permission(text) from public, anon, authenticated, service_role;

-- RLS predicates must only read account and permission state.
create function wedding_private.has_permission(permission_key text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select case when pg_catalog.current_setting('role', true) = 'anon' and auth.uid() is null then
    exists (
      select 1 from wedding_private.settings
      cross join wedding_private.role_pages as grants
      where grants.role = 'viewer' and permission_key = any (grants.pages)
    )
  else (auth.jwt() -> 'is_anonymous') is not distinct from 'false'::jsonb
  and exists (
    select 1
    from auth.users as account cross join wedding_private.settings as settings
    where account.id = auth.uid()
      and account.is_anonymous is false
      and account.email_confirmed_at is not null
      and pg_catalog.btrim(account.email) <> ''
      and account.deleted_at is null
      and (account.banned_until is null or account.banned_until <= pg_catalog.statement_timestamp())
      and (account.id = settings.owner_id or exists (
        select 1 from wedding_private.members as member
        left join wedding_private.role_pages as grants on grants.role = member.role
        where member.user_id = account.id and member.active
          and (member.role = 'admin' or permission_key = any (grants.pages))
      ))
  ) end;
$$;

revoke all on function wedding_private.has_permission(text) from public, anon, authenticated, service_role;


create or replace function wedding_private.require_page(page_key text, writing boolean)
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
    or not (page_key = any (array['overview','guests','seating','tables']::text[] || 'full'::text))
    or not (page_key = any (access.allowed_pages))
    or (writing and (page_key = 'overview'
      or (page_key <> 'full' and not (('edit-' || page_key) = any (access.allowed_pages))))) then
    raise exception 'This wedding operation is not permitted' using errcode = '42501';
  end if;
  return access.owner_id;
end;
$function$;

create or replace function wedding_private.read_page(page_key text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  access record;
  viewer boolean;
  plan_version integer;
  plan_payload jsonb;
  result_payload jsonb;
  projected_tables jsonb;
begin
  select * into strict access from wedding_private.access_context();
  if access.owner_id is null or not access.is_active or page_key is null
    or not (page_key = any (array['overview','guests','seating','tables']::text[] || 'full'::text))
    or not (page_key = any (access.allowed_pages)) then
    raise exception 'This wedding operation is not permitted' using errcode = '42501';
  end if;
  viewer := not ('details' = any (access.allowed_pages) or ('edit-' || page_key) = any (access.allowed_pages));

  select plan.version, plan.payload into plan_version, plan_payload
  from public.wedding_plans as plan
  where plan.owner_id = access.owner_id;

  if not found then
    return pg_catalog.jsonb_build_object('version', 0, 'payload', null);
  end if;

  -- Reject malformed legacy rows before disclosing nested fields.
  perform wedding_private.validate_plan(plan_payload);
  if page_key in ('guests', 'seating') then
    select coalesce(pg_catalog.jsonb_agg(
      wedding_private.pick_fields(item, array['id', 'capacity']) ||
      pg_catalog.jsonb_build_object('side', case
        when not viewer or item ->> 'side' in ('Nhà trai', 'Nhà gái', 'Dự phòng') then item ->> 'side'
        else '' end
      ) order by position
    ), '[]'::jsonb)
    into projected_tables
    from pg_catalog.jsonb_array_elements(plan_payload -> 'tables')
      with ordinality as layout(item, position);
  end if;

  -- Viewer responses use position-based labels and contain no original names,
  -- IDs, free-text labels, ages, requirements, or notes.
  if viewer and page_key in ('guests', 'seating') then
    select pg_catalog.jsonb_build_object('tables', projected_tables, 'guests', coalesce(
      pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'id', 'viewer-' || position,
        'name', 'Khách ' || position,
        'side', case when guest ->> 'side' in ('Nhà trai', 'Nhà gái') then guest ->> 'side' else '' end,
        'group', case when guest ->> 'group' in ('Gia đình', 'Họ hàng', 'Bạn bè', 'Đồng nghiệp', 'Hàng xóm')
          then guest ->> 'group' else 'Khác' end,
        'invite', case when guest ->> 'invite' in ('Đã mời', 'Chưa mời', 'Đã gửi', 'Chưa gửi')
          then guest ->> 'invite' else '' end,
        'rsvp', case when guest ->> 'rsvp' in ('Tham dự', 'Chờ phản hồi', 'Từ chối')
          then guest ->> 'rsvp' else '' end,
        'age', null,
        'party', '',
        'needs', '',
        'notes', '',
        'table', guest -> 'table',
        'seat', guest -> 'seat'
      ) order by position), '[]'::jsonb
    )) into result_payload
    from pg_catalog.jsonb_array_elements(plan_payload -> 'guests') with ordinality as attendees(guest, position);

    return pg_catalog.jsonb_build_object('version', plan_version, 'payload', result_payload);
  end if;

  case page_key
    when 'full' then
      result_payload := plan_payload;
    when 'overview' then
      result_payload := pg_catalog.jsonb_build_object(
        'total', pg_catalog.jsonb_array_length(plan_payload -> 'guests'),
        'assigned', (
          select pg_catalog.count(*) from pg_catalog.jsonb_array_elements(plan_payload -> 'guests') as item(guest)
          where guest ->> 'table' is not null
        ),
        'capacity', (
          select coalesce(pg_catalog.sum((item -> 'capacity')::numeric), 0)
          from pg_catalog.jsonb_array_elements(plan_payload -> 'tables') as layout(item)
        ),
        'side', wedding_private.category_counts(
          plan_payload -> 'guests', 'side', array['Nhà trai', 'Nhà gái', 'Nhà Trai', 'Nhà Gái']
        ),
        'group', wedding_private.category_counts(
          plan_payload -> 'guests', 'group', array['Gia đình', 'Họ hàng', 'Bạn bè', 'Đồng nghiệp', 'Hàng xóm']
        ),
        'invite', wedding_private.category_counts(
          plan_payload -> 'guests', 'invite', array['Đã mời', 'Chưa mời', 'Đã gửi', 'Chưa gửi']
        ),
        'rsvp', wedding_private.category_counts(
          plan_payload -> 'guests', 'rsvp', array['Tham dự', 'Chờ phản hồi', 'Từ chối']
        )
      );
    when 'guests' then
      result_payload := pg_catalog.jsonb_build_object('tables', projected_tables, 'guests', (
        select coalesce(pg_catalog.jsonb_agg(
          wedding_private.pick_fields(guest, array['id','name','side','group','age','party','invite','rsvp','table','seat','needs','notes'])
          order by position
        ), '[]'::jsonb)
        from pg_catalog.jsonb_array_elements(plan_payload -> 'guests') with ordinality as attendees(guest, position)
      ));
    when 'seating' then
      result_payload := pg_catalog.jsonb_build_object('tables', projected_tables, 'guests', (
        select coalesce(pg_catalog.jsonb_agg(
          pg_catalog.jsonb_build_object('seat', null) ||
          wedding_private.pick_fields(guest, array['id', 'name', 'side', 'group', 'party', 'rsvp', 'table', 'seat', 'needs'])
          order by position
        ), '[]'::jsonb)
        from pg_catalog.jsonb_array_elements(plan_payload -> 'guests') with ordinality as attendees(guest, position)
      ));
    when 'tables' then
      result_payload := pg_catalog.jsonb_build_object('tables', (
        select coalesce(pg_catalog.jsonb_agg(
          (case when viewer then
            wedding_private.pick_fields(item, array['id', 'capacity']) ||
            pg_catalog.jsonb_build_object(
              'type', case when item ->> 'type' in ('Bàn tròn', 'Bàn dài', 'Bàn vuông') then item ->> 'type' else '' end,
              'side', case when item ->> 'side' in ('Nhà trai', 'Nhà gái', 'Dự phòng') then item ->> 'side' else '' end,
              'note', ''
            )
          else wedding_private.pick_fields(item, array['id', 'type', 'side', 'note', 'capacity']) end) ||
          pg_catalog.jsonb_build_object('used', (
            select pg_catalog.count(*)
            from pg_catalog.jsonb_array_elements(plan_payload -> 'guests') as attendees(guest)
            where guest -> 'table' = item -> 'id'
          ))
          order by position
        ), '[]'::jsonb)
        from pg_catalog.jsonb_array_elements(plan_payload -> 'tables') with ordinality as layout(item, position)
      ));
  end case;

  return pg_catalog.jsonb_build_object('version', plan_version, 'payload', result_payload);
end;
$function$;

create or replace function wedding_private.wedding_access()
returns jsonb
language sql
security definer
set search_path = ''
as $function$
  select pg_catalog.jsonb_build_object(
    'role', access.caller_role,
    'active', access.is_active,
    'pages', array(select page from pg_catalog.unnest(access.allowed_pages) as p(page) where page = any (array['overview','guests','seating','tables']::text[])),
    'capabilities', access.allowed_pages,
    'root', coalesce(access.owner_id = access.caller_id, false),
    'configured', access.owner_id is not null
  )
  from wedding_private.access_context() as access;
$function$;

create or replace function wedding_private.wedding_admin()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  root_id uuid := wedding_private.require_permission('admin');
begin
  return pg_catalog.jsonb_build_object(
    'available', wedding_private.permission_keys(),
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

create or replace function wedding_private.wedding_set_member(target_id uuid, new_role text, enabled boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  root_id uuid;
begin
  -- Reject ineligible callers before lock contention. Recheck after locking below.
  if not wedding_private.has_permission('admin') then
    raise exception 'Administrator required' using errcode = '42501';
  end if;
  perform 1 from wedding_private.settings for update;
  root_id := wedding_private.require_permission('admin');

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

create or replace function wedding_private.wedding_set_pages(target_role text, allowed_pages text[])
returns void
language plpgsql
security definer
set search_path = ''
as $function$
begin
  -- Reject ineligible callers before lock contention. Recheck after locking below.
  if not wedding_private.has_permission('admin') then
    raise exception 'Administrator required' using errcode = '42501';
  end if;
  perform 1 from wedding_private.settings for update;
  perform wedding_private.require_permission('admin');

  if target_role is null or target_role not in ('viewer', 'maintainer') or allowed_pages is null
    or coalesce(pg_catalog.array_ndims(allowed_pages), 1) <> 1 then
    raise exception 'A configurable role and a page list are required' using errcode = '22023';
  end if;
  if pg_catalog.array_position(allowed_pages, null) is not null
    or not (allowed_pages <@ wedding_private.permission_keys()) then
    raise exception 'Unknown wedding page' using errcode = '22023';
  end if;

  update wedding_private.role_pages as grants
  set pages = array(
    select available.page
    from pg_catalog.unnest(wedding_private.permission_keys())
      with ordinality as available(page, position)
    where available.page = any(allowed_pages)
    order by available.position
  )
  where grants.role = target_role;
end;
$function$;

create or replace function wedding_private.read_workbook() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  root_id uuid := wedding_private.require_permission('workbook');
begin
  return coalesce((select sheets from wedding_private.workbook where owner_id = root_id), '[]'::jsonb);
end;
$$;

create or replace function wedding_private.editable_workbook() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  root_id uuid := wedding_private.require_permission('workbook');
begin
  return (select jsonb_build_object('version', version, 'sheets', sheets)
          from wedding_private.workbook where owner_id = root_id);
end;
$$;

create or replace function wedding_private.save_workbook(expected_version integer, new_sheets jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  root_id uuid := wedding_private.require_permission('workbook');
  previous jsonb;
  sheet jsonb;
  idx integer := 0;
  next_version integer;
begin
  select sheets into previous from wedding_private.workbook
    where owner_id = root_id and version = expected_version for update;
  if not found then return null; end if;
  if jsonb_typeof(new_sheets) is distinct from 'array'
     or octet_length(new_sheets::text) > 1048576
     or jsonb_array_length(new_sheets) <> jsonb_array_length(previous) then
    raise exception 'Invalid workbook' using errcode = '22023';
  end if;
  for sheet in select value from jsonb_array_elements(new_sheets) loop
    if sheet->'title' is distinct from previous->idx->'title'
       or jsonb_typeof(sheet->'rows') is distinct from 'array'
       or jsonb_typeof(sheet->'rowNumbers') is distinct from 'array'
       or jsonb_array_length(sheet->'rows') > 2000
       or jsonb_array_length(sheet->'rows') <> jsonb_array_length(sheet->'rowNumbers')
       or exists (select from jsonb_array_elements(sheet->'rowNumbers') n
                  where jsonb_typeof(n) <> 'number' or n::text !~ '^[1-9][0-9]{0,8}$')
       or exists (select from jsonb_array_elements(sheet->'rowNumbers') n group by n having count(*) > 1)
       or exists (select from jsonb_array_elements(sheet->'rows') r
                  where jsonb_typeof(r) <> 'array' or jsonb_array_length(r) not between 1 and 100)
       or exists (select from jsonb_array_elements(sheet->'rows') r, jsonb_array_elements(r) c
                  where jsonb_typeof(c->'v') is distinct from 'string'
                     or jsonb_typeof(c->'n') <> 'string' or jsonb_typeof(c->'h') <> 'string'
                     or jsonb_typeof(c->'header') <> 'boolean' or jsonb_typeof(c->'total') <> 'boolean'
                     or greatest(length(c->>'v'),length(c->>'n'),length(c->>'h')) > 16000
                     or (c->>'h') !~* '^https?://') then
      raise exception 'Invalid sheet %', idx using errcode = '22023';
    end if;
    idx := idx + 1;
  end loop;
  update wedding_private.workbook set sheets = new_sheets, version = version + 1
    where owner_id = root_id returning version into next_version;
  return next_version;
end;
$$;

create or replace function wedding_private.invitation_storage_admin()
returns boolean
language sql stable
security definer
set search_path = ''
as $$
  select wedding_private.has_permission('invitation-editor');
$$;

create or replace function wedding_private.is_active_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select wedding_private.has_permission('invitation-responses');
$$;

create or replace function wedding_private.invitation_require_admin()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform wedding_private.require_permission('invitation-editor');
end;
$$;

create or replace function wedding_private.invitation_accepting_submissions()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select state.enabled
    from wedding_private.invitation_state as state
    where state.singleton
  ), false) or wedding_private.has_permission('invitation-editor');
$$;

-- Anonymous callers and signed-in viewers share the same configured permissions.
-- Each entry point still checks its operation-specific permission against live settings.
grant execute on function
  public.wedding_write(text, integer, jsonb), wedding_private.write_page(text, integer, jsonb),
  public.wedding_admin(), wedding_private.wedding_admin(),
  public.wedding_set_member(uuid, text, boolean), wedding_private.wedding_set_member(uuid, text, boolean),
  public.wedding_set_pages(text, text[]), wedding_private.wedding_set_pages(text, text[]),
  public.wedding_workbook(), wedding_private.read_workbook(),
  public.wedding_workbook_editable(), wedding_private.editable_workbook(),
  public.wedding_workbook_save(integer, jsonb), wedding_private.save_workbook(integer, jsonb),
  public.wedding_invitation_draft(), public.wedding_invitation_save(integer, jsonb),
  public.wedding_invitation_publish(integer), public.wedding_invitation_set_enabled(boolean),
  wedding_private.invitation_object_name(text)
to anon;

grant select, update, delete on table public.wedding_rsvps to anon;
grant update (is_approved, approved_at), delete on table public.wedding_wishes to anon;
alter policy wedding_rsvps_admin_select on public.wedding_rsvps to anon, authenticated;
alter policy wedding_rsvps_admin_update on public.wedding_rsvps to anon, authenticated;
alter policy wedding_rsvps_admin_delete on public.wedding_rsvps to anon, authenticated;
alter policy wedding_wishes_admin_select on public.wedding_wishes to anon, authenticated;
alter policy wedding_wishes_admin_update on public.wedding_wishes to anon, authenticated;
alter policy wedding_wishes_admin_delete on public.wedding_wishes to anon, authenticated;

-- Route public uploads through the same existing bucket, operation and path checks.
alter policy invitation_insert_guard on storage.objects to anon, authenticated;
alter policy invitation_upload on storage.objects to anon, authenticated;
drop policy invitation_anon_no_upload on storage.objects;

notify pgrst, 'reload schema';
commit;
