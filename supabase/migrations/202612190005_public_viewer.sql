begin;

-- Provide a limited default for new installations. Existing plans keep
-- the viewer page choices that their administrators already configured.
update wedding_private.role_pages
set pages = array['overview']
where role = 'viewer' and pages = '{}'::text[]
  and not exists (select 1 from wedding_private.settings);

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
      allowed_pages := array['overview', 'guests', 'seating', 'tables']::text[];
    else
      select grants.pages into strict allowed_pages
      from wedding_private.role_pages as grants where grants.role = caller_role;
    end if;
  end if;

  return next;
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
    or (page_key = 'full' and access.caller_role <> 'admin')
    or (page_key <> 'full' and not (page_key = any (access.allowed_pages))) then
    raise exception 'This wedding operation is not permitted' using errcode = '42501';
  end if;
  viewer := access.caller_role = 'viewer';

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

grant usage on schema wedding_private to anon;
grant execute on function public.wedding_access(), public.wedding_read(text),
  wedding_private.wedding_access(), wedding_private.read_page(text) to anon;

notify pgrst, 'reload schema';
commit;
