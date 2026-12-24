begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

-- Refuse to install the stricter rule if a live plan needs manual seat reconciliation.
lock table public.wedding_plans in share row exclusive mode;
do $preflight$
declare plan record;
begin
  for plan in select payload from public.wedding_plans loop
    perform wedding_private.validate_plan(plan.payload);
    if exists (
      select 1 from pg_catalog.jsonb_array_elements(plan.payload -> 'tables') as layout(item)
      where not wedding_private.integer_in_range(item -> 'capacity', 10, 10)
    ) then
      raise exception 'Every existing table must have exactly 10 seats before this migration' using errcode = '22023';
    end if;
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

  if pg_catalog.jsonb_array_length(document -> 'tables') <> 25 or exists (
    select 1 from pg_catalog.jsonb_array_elements(document -> 'tables') as layout(item)
    where pg_catalog.jsonb_typeof(item) is distinct from 'object'
      or not wedding_private.integer_in_range(item -> 'id', 1, 25)
      or not wedding_private.integer_in_range(item -> 'capacity', 10, 10)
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

commit;
