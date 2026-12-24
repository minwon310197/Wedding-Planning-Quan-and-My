begin;

create function wedding_private.pick_fields(document jsonb, field_names text[])
returns jsonb
language sql
immutable
security invoker
set search_path = ''
as $function$
  select coalesce(pg_catalog.jsonb_object_agg(field.key, field.value), '{}'::jsonb)
  from pg_catalog.jsonb_each(document) as field
  where field.key = any (field_names);
$function$;

create function wedding_private.category_counts(guests jsonb, field_name text, allowed text[])
returns jsonb
language sql
immutable
security invoker
set search_path = ''
as $function$
  select coalesce(pg_catalog.jsonb_object_agg(category, quantity), '{}'::jsonb)
  from (
    select case when guest ->> field_name = any (allowed)
             then guest ->> field_name else 'Khác' end as category,
           pg_catalog.count(*) as quantity
    from pg_catalog.jsonb_array_elements(guests) as item(guest)
    group by 1
  ) as counts;
$function$;

create function wedding_private.integer_in_range(value jsonb, lower_bound numeric, upper_bound numeric)
returns boolean
language sql
immutable
security invoker
set search_path = ''
as $function$
  select case when pg_catalog.jsonb_typeof(value) = 'number' then
    value::numeric between lower_bound and upper_bound and value::numeric = pg_catalog.trunc(value::numeric)
  else false end;
$function$;

create function wedding_private.validate_plan(document jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $function$
begin
  if pg_catalog.jsonb_typeof(document) is distinct from 'object'
    or pg_catalog.jsonb_typeof(document -> 'guests') is distinct from 'array'
    or pg_catalog.jsonb_typeof(document -> 'tables') is distinct from 'array'
    or pg_catalog.jsonb_typeof(document -> 'demo') is distinct from 'boolean'
    or document - array['guests', 'tables', 'demo'] <> '{}'::jsonb then
    raise exception 'Invalid wedding plan' using errcode = '22023';
  end if;

  if pg_catalog.jsonb_array_length(document -> 'tables') <> 25 or exists (
    select 1 from pg_catalog.jsonb_array_elements(document -> 'tables') as layout(item)
    where pg_catalog.jsonb_typeof(item) is distinct from 'object'
      or not wedding_private.integer_in_range(item -> 'id', 1, 25)
      or not wedding_private.integer_in_range(item -> 'capacity', 1, 9007199254740991)
      or exists (
        select 1 from pg_catalog.unnest(array['type', 'side', 'note']) as fields(field_name)
        where pg_catalog.jsonb_typeof(item -> field_name) is distinct from 'string'
      )
  ) or exists (
    select 1 from pg_catalog.jsonb_array_elements(document -> 'tables') as layout(item)
    group by item -> 'id' having pg_catalog.count(*) > 1
  ) then
    raise exception 'The plan requires 25 valid tables with unique IDs' using errcode = '22023';
  end if;

  if exists (
    select 1 from pg_catalog.jsonb_array_elements(document -> 'guests') as attendees(guest)
    where pg_catalog.jsonb_typeof(guest) is distinct from 'object'
      or exists (
        select 1
        from pg_catalog.unnest(array['id', 'name', 'side', 'group', 'party', 'invite', 'rsvp', 'needs', 'notes']) as fields(field_name)
        where pg_catalog.jsonb_typeof(guest -> field_name) is distinct from 'string'
      )
      or guest ->> 'id' !~ '[^[:space:]]' or guest ->> 'name' !~ '[^[:space:]]'
      or coalesce(pg_catalog.jsonb_typeof(guest -> 'age') not in ('null', 'string', 'number'), true)
      or (guest -> 'table' is distinct from 'null'::jsonb and not wedding_private.integer_in_range(guest -> 'table', 1, 25))
      or (guest ->> 'seat' is not null and (
        guest ->> 'table' is null or not wedding_private.integer_in_range(guest -> 'seat', 1, 9007199254740991)
      ))
  ) or exists (
    select 1 from pg_catalog.jsonb_array_elements(document -> 'guests') as attendees(guest)
    group by pg_catalog.regexp_replace(guest ->> 'id', '^[[:space:]]+|[[:space:]]+$', '', 'g')
    having pg_catalog.count(*) > 1
  ) then
    raise exception 'The plan requires valid guests with unique IDs and assignments' using errcode = '22023';
  end if;

  if exists (
    select 1 from pg_catalog.jsonb_array_elements(document -> 'tables') as layout(item)
    join pg_catalog.jsonb_array_elements(document -> 'guests') as attendees(guest) on guest -> 'table' = item -> 'id'
    group by item
    having pg_catalog.count(*) > (item -> 'capacity')::numeric
      or pg_catalog.max((case when guest ->> 'seat' is not null then guest -> 'seat' end)::numeric) > (item -> 'capacity')::numeric
      or pg_catalog.count(guest ->> 'seat') > pg_catalog.count(distinct case when guest ->> 'seat' is not null then guest -> 'seat' end)
  ) then
    raise exception 'Table capacity or seat availability exceeded' using errcode = '22023';
  end if;
end;
$function$;

create function wedding_private.read_page(page_key text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  plan_owner uuid := wedding_private.require_page(page_key, false);
  plan_version integer;
  plan_payload jsonb;
  result_payload jsonb;
  projected_tables jsonb;
begin
  select plan.version, plan.payload into plan_version, plan_payload
  from public.wedding_plans as plan
  where plan.owner_id = plan_owner;

  if not found then
    return pg_catalog.jsonb_build_object('version', 0, 'payload', null);
  end if;

  -- Reject malformed legacy rows before disclosing nested fields.
  perform wedding_private.validate_plan(plan_payload);
  if page_key in ('guests', 'seating') then
    select coalesce(pg_catalog.jsonb_agg(
      wedding_private.pick_fields(item, array['id', 'capacity', 'side']) order by position
    ), '[]'::jsonb)
    into projected_tables
    from pg_catalog.jsonb_array_elements(plan_payload -> 'tables')
      with ordinality as layout(item, position);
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
          wedding_private.pick_fields(item, array['id', 'type', 'side', 'note', 'capacity']) ||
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

create function wedding_private.write_page(page_key text, expected_version integer, new_payload jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $function$
declare
  plan_owner uuid := wedding_private.require_page(page_key, true);
  plan_version integer;
  plan_payload jsonb;
  next_payload jsonb;
  collection_name text := case when page_key = 'tables' then 'tables' else 'guests' end;
  submitted_items jsonb;
  stored_items jsonb;
  merged_items jsonb;
begin
  if expected_version is null or expected_version < 0 then
    raise exception 'Expected version must be zero or a positive integer' using errcode = '22023';
  end if;

  select plan.version, plan.payload into plan_version, plan_payload
  from public.wedding_plans as plan
  where plan.owner_id = plan_owner
  for update;

  if coalesce(plan_version, 0) <> expected_version then
    return 0;
  end if;

  if page_key = 'full' then
    next_payload := new_payload;
  else
    if plan_version is null then
      raise exception 'An administrator must initialize the plan' using errcode = '22023';
    end if;

    submitted_items := new_payload -> collection_name;
    stored_items := plan_payload -> collection_name;
    if pg_catalog.jsonb_typeof(new_payload) is distinct from 'object'
      or new_payload - collection_name <> '{}'::jsonb
      or pg_catalog.jsonb_typeof(submitted_items) is distinct from 'array' then
      raise exception 'Invalid page payload' using errcode = '22023';
    end if;

    if exists (
      select 1 from pg_catalog.jsonb_array_elements(submitted_items) as submitted(item)
      where pg_catalog.jsonb_typeof(item) is distinct from 'object'
        or case when page_key = 'tables' then not wedding_private.integer_in_range(item -> 'id', 1, 25)
                else pg_catalog.jsonb_typeof(item -> 'id') is distinct from 'string' end
    ) or exists (
      select 1 from pg_catalog.jsonb_array_elements(submitted_items) as submitted(item)
      group by item -> 'id' having pg_catalog.count(*) > 1
    ) then
      raise exception 'Invalid or duplicate page item ID' using errcode = '22023';
    end if;

    case page_key
      when 'guests' then
        if exists (
          select 1 from pg_catalog.jsonb_array_elements(stored_items) as stored(item)
          where stored.item ->> 'table' is not null and not exists (
            select 1 from pg_catalog.jsonb_array_elements(submitted_items) as submitted(item)
            where submitted.item -> 'id' = stored.item -> 'id'
          )
        ) then
          raise exception 'Remove seating assignments before deleting guests' using errcode = '22023';
        end if;

        select coalesce(pg_catalog.jsonb_agg(
          coalesce(stored.item, pg_catalog.jsonb_build_object('table', null, 'seat', null))
          || wedding_private.pick_fields(
            submitted.item, array['id', 'name', 'side', 'group', 'age', 'party', 'invite', 'rsvp', 'needs', 'notes']
          ) order by submitted.position
        ), '[]'::jsonb) into merged_items
        from pg_catalog.jsonb_array_elements(submitted_items) with ordinality as submitted(item, position)
        left join pg_catalog.jsonb_array_elements(stored_items) as stored(item) on stored.item -> 'id' = submitted.item -> 'id';
      when 'seating' then
        if exists (
          select 1 from pg_catalog.jsonb_array_elements(submitted_items) as submitted(item)
          where not (submitted.item ?& array['table', 'seat'])
            or ((submitted.item ->> 'table' is null) <> (submitted.item ->> 'seat' is null))
            or not exists (
            select 1 from pg_catalog.jsonb_array_elements(stored_items) as stored(item)
            where stored.item -> 'id' = submitted.item -> 'id'
          )
        ) then
          raise exception 'A seating update requires a known guest, table and seat' using errcode = '22023';
        end if;

        select coalesce(pg_catalog.jsonb_agg(
          stored.item || coalesce(wedding_private.pick_fields(submitted.item, array['table', 'seat']), '{}'::jsonb)
          order by stored.position
        ), '[]'::jsonb) into merged_items
        from pg_catalog.jsonb_array_elements(stored_items) with ordinality as stored(item, position)
        left join pg_catalog.jsonb_array_elements(submitted_items) as submitted(item) on submitted.item -> 'id' = stored.item -> 'id';
      when 'tables' then
        select coalesce(pg_catalog.jsonb_agg(
          coalesce(stored.item, '{}'::jsonb)
          || wedding_private.pick_fields(submitted.item, array['id', 'type', 'side', 'note', 'capacity'])
          order by submitted.item -> 'id'
        ), '[]'::jsonb) into merged_items
        from pg_catalog.jsonb_array_elements(submitted_items) as submitted(item)
        left join pg_catalog.jsonb_array_elements(stored_items) as stored(item) on stored.item -> 'id' = submitted.item -> 'id';
    end case;

    next_payload := pg_catalog.jsonb_set(plan_payload, array[collection_name], merged_items);
  end if;

  perform wedding_private.validate_plan(next_payload);

  if plan_version is null then
    insert into public.wedding_plans (owner_id, payload)
    values (plan_owner, next_payload)
    on conflict (owner_id) do nothing
    returning version into plan_version;
  else
    update public.wedding_plans as plan
    set version = plan.version + 1,
        payload = next_payload,
        updated_at = pg_catalog.statement_timestamp()
    where plan.owner_id = plan_owner and plan.version = expected_version
    returning plan.version into plan_version;
  end if;

  return coalesce(plan_version, 0);
end;
$function$;

create function public.wedding_read(page_key text)
returns jsonb
language sql
security invoker
set search_path = ''
as $function$
  select wedding_private.read_page(page_key);
$function$;

create function public.wedding_write(page_key text, expected_version integer, new_payload jsonb)
returns integer
language sql
security invoker
set search_path = ''
as $function$
  select wedding_private.write_page(page_key, expected_version, new_payload);
$function$;

revoke all on function wedding_private.pick_fields(jsonb, text[]),
  wedding_private.category_counts(jsonb, text, text[]),
  wedding_private.integer_in_range(jsonb, numeric, numeric),
  wedding_private.validate_plan(jsonb),
  wedding_private.read_page(text), wedding_private.write_page(text, integer, jsonb),
  public.wedding_read(text), public.wedding_write(text, integer, jsonb)
  from public, anon, authenticated, service_role;

grant execute on function wedding_private.read_page(text), wedding_private.write_page(text, integer, jsonb),
  public.wedding_read(text), public.wedding_write(text, integer, jsonb) to authenticated;

notify pgrst, 'reload schema';
commit;
