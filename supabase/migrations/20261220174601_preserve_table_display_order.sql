-- Preserve submitted table order; IDs and existing access checks remain unchanged.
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
          order by submitted.position
        ), '[]'::jsonb) into merged_items
        from pg_catalog.jsonb_array_elements(submitted_items) with ordinality as submitted(item, position)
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
