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
  ) then
    raise exception 'The plan requires valid tables with unique table IDs' using errcode = '22023';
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
    'additional_tables', true,
    'flexible_tables', true
  )
  from wedding_private.access_context() as access;
$function$;

commit;
