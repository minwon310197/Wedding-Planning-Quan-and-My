begin;

create table public.wedding_plan_history (
  owner_id uuid not null references public.wedding_plans (owner_id) on delete cascade,
  version integer not null check (version > 0),
  payload jsonb not null,
  updated_at timestamptz not null,
  archived_at timestamptz not null default pg_catalog.statement_timestamp(),
  primary key (owner_id, version)
);

alter table public.wedding_plan_history enable row level security;

revoke all on table public.wedding_plan_history from public, anon, authenticated, service_role;
grant select on table public.wedding_plan_history to authenticated;

create policy wedding_plan_history_read_own on public.wedding_plan_history
  for select to authenticated
  using (
    owner_id = (select auth.uid())
    and (select auth.jwt() -> 'is_anonymous') = 'false'::jsonb
  );

create function wedding_private.archive_wedding_plan()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $function$
begin
  insert into public.wedding_plan_history (owner_id, version, payload, updated_at)
  values (old.owner_id, old.version, old.payload, old.updated_at);
  return null;
end;
$function$;

revoke all on function wedding_private.archive_wedding_plan()
  from public, anon, authenticated, service_role;

-- The save function updates under its owner's privileges, so the trigger can
-- archive the old row without a history write grant for authenticated callers.
create trigger wedding_plans_archive_previous_version
  after update of version on public.wedding_plans
  for each row
  when (old.version is distinct from new.version)
  execute function wedding_private.archive_wedding_plan();

commit;
