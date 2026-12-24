begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

-- Verify previous plans using the installed contract. This migration replaces
-- functions only; it does not rewrite plans, assignments, history or grants.
lock table public.wedding_plans in share row exclusive mode;
do $preflight$
declare plan record;
begin
  for plan in select payload from public.wedding_plans loop
    perform wedding_private.validate_plan(plan.payload);
  end loop;
end;
$preflight$;

create or replace function wedding_private.validate_plan(document jsonb)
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

  if exists (
    select 1 from pg_catalog.jsonb_array_elements(document -> 'tables') as layout(item)
    where pg_catalog.jsonb_typeof(item) is distinct from 'object'
      or not wedding_private.integer_in_range(item -> 'id', 1, 2147483647)
      or not wedding_private.integer_in_range(item -> 'capacity', 10, 10)
      or exists (
        select 1 from pg_catalog.unnest(array['type', 'side', 'note']) as fields(field_name)
        where pg_catalog.jsonb_typeof(item -> field_name) is distinct from 'string'
      )
  ) or exists (
    select 1 from pg_catalog.jsonb_array_elements(document -> 'tables') as layout(item)
    group by item -> 'id' having pg_catalog.count(*) > 1
  ) or exists (
    select 1 from pg_catalog.generate_series(1, 25) as baseline(id)
    where not exists (
      select 1 from pg_catalog.jsonb_array_elements(document -> 'tables') as layout(item)
      where item -> 'id' = pg_catalog.to_jsonb(baseline.id)
    )
  ) then
    raise exception 'The plan requires the original 25 tables and unique table IDs' using errcode = '22023';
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
      or (guest -> 'table' is distinct from 'null'::jsonb and (
        not wedding_private.integer_in_range(guest -> 'table', 1, 2147483647)
        or not exists (
          select 1 from pg_catalog.jsonb_array_elements(document -> 'tables') as layout(item)
          where item -> 'id' = guest -> 'table'
        )
      ))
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

create or replace function wedding_private.write_page(page_key text, expected_version integer, new_payload jsonb)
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
        or case when page_key = 'tables' then not wedding_private.integer_in_range(item -> 'id', 1, 2147483647)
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
          order by submitted.position
        ), '[]'::jsonb) into merged_items
        from pg_catalog.jsonb_array_elements(submitted_items) with ordinality as submitted(item, position)
        left join pg_catalog.jsonb_array_elements(stored_items) as stored(item) on stored.item -> 'id' = submitted.item -> 'id';
    end case;

    next_payload := pg_catalog.jsonb_set(plan_payload, array[collection_name], merged_items);
  end if;

  perform wedding_private.validate_plan(next_payload);

  if page_key in ('full', 'tables') and plan_version is not null and exists (
    select 1 from pg_catalog.jsonb_array_elements(plan_payload -> 'guests') as stored(guest)
    where stored.guest ->> 'table' is not null and not exists (
      select 1 from pg_catalog.jsonb_array_elements(next_payload -> 'tables') as layout(item)
      where item -> 'id' = stored.guest -> 'table'
    )
  ) then
    raise exception 'Move guests before removing an occupied table' using errcode = '22023';
  end if;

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
    'configured', access.owner_id is not null,
    'additional_tables', true
  )
  from wedding_private.access_context() as access;
$function$;

commit;
