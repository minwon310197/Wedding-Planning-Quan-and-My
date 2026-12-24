begin;

create table public.wedding_plans (
  owner_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  version integer not null default 1 check (version > 0),
  payload jsonb not null,
  updated_at timestamptz not null default pg_catalog.now(),
  constraint wedding_plans_payload_shape check (
    case when pg_catalog.jsonb_typeof(payload) = 'object' then
      coalesce(
        pg_catalog.jsonb_typeof(payload -> 'guests') = 'array'
        and pg_catalog.jsonb_typeof(payload -> 'tables') = 'array'
        and pg_catalog.jsonb_typeof(payload -> 'demo') = 'boolean'
        and (payload - 'guests' - 'tables' - 'demo') = '{}'::jsonb,
        false
      )
    else false end
  )
);

alter table public.wedding_plans enable row level security;

revoke all on table public.wedding_plans from public, anon, authenticated, service_role;
grant select on table public.wedding_plans to authenticated;

create policy wedding_plans_read_own on public.wedding_plans
  for select to authenticated
  using (
    owner_id = (select auth.uid())
    and (select auth.jwt() -> 'is_anonymous') = 'false'::jsonb
  );

-- Keep this schema outside the Data API's exposed schemas.
create schema wedding_private;
revoke all on schema wedding_private from public, anon, authenticated, service_role;
grant usage on schema wedding_private to authenticated;

create function wedding_private.save_wedding_plan(expected_version integer, new_payload jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $function$
declare
  caller_id uuid := auth.uid();
  saved_version integer;
begin
  if caller_id is null or (auth.jwt() -> 'is_anonymous') is distinct from 'false'::jsonb then
    raise exception 'Sign-in with a permanent account is required' using errcode = '42501';
  end if;

  if expected_version is null or expected_version < 0 then
    raise exception 'Expected version must be zero or a positive integer' using errcode = '22023';
  end if;

  if expected_version = 0 then
    insert into public.wedding_plans (owner_id, payload)
    values (caller_id, new_payload)
    on conflict (owner_id) do nothing
    returning version into saved_version;
  else
    update public.wedding_plans as plan
    set version = plan.version + 1,
        payload = new_payload,
        updated_at = pg_catalog.statement_timestamp()
    where plan.owner_id = caller_id and plan.version = expected_version
    returning plan.version into saved_version;
  end if;

  return coalesce(saved_version, 0);
end;
$function$;

revoke all on function wedding_private.save_wedding_plan(integer, jsonb)
  from public, anon, authenticated, service_role;
grant execute on function wedding_private.save_wedding_plan(integer, jsonb) to authenticated;

create function public.save_wedding_plan(expected_version integer, new_payload jsonb)
returns integer
language sql
security invoker
set search_path = ''
as $function$
  select wedding_private.save_wedding_plan(expected_version, new_payload);
$function$;

revoke all on function public.save_wedding_plan(integer, jsonb)
  from public, anon, authenticated, service_role;
grant execute on function public.save_wedding_plan(integer, jsonb) to authenticated;

commit;
