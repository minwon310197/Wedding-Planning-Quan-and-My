begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

-- Match the family colors used by the planner and emit only fixed public labels.
create function wedding_private.seating_family(side_label text)
returns text
language sql
immutable
set search_path = ''
as $function$
  select case
    when normalized like '%gai%' or normalized like '%dau%' then 'Nhà gái'
    when normalized like '%trai%' or normalized like '%re%' then 'Nhà trai'
    else ''
  end
  from (
    select pg_catalog.lower(pg_catalog.translate(
      pg_catalog.regexp_replace(pg_catalog.normalize(side_label, 'NFD'), U&'[\0300-\036F]', '', 'g'),
      'Đđ', 'dd'
    )) as normalized
  ) as label;
$function$;

revoke all on function wedding_private.seating_family(text) from public, anon, authenticated;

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
        when not viewer then item ->> 'side'
        when page_key = 'seating' and item ->> 'side' <> 'Dự phòng'
          then wedding_private.seating_family(item ->> 'side')
        when item ->> 'side' in ('Nhà trai', 'Nhà gái', 'Dự phòng') then item ->> 'side'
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
        'side', case
          when page_key = 'seating' then wedding_private.seating_family(guest ->> 'side')
          when guest ->> 'side' in ('Nhà trai', 'Nhà gái') then guest ->> 'side'
          else ''
        end,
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

commit;
