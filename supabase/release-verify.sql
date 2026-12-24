-- Run in the production SQL Editor as the role that owns the migration objects.
-- Run after migrations 003 through 005. An unconfigured owner is reported separately.
-- Read-only SQL. Results contain booleans and counts. Stop on an error or a failed required flag.
-- Confirm separately that the Data API exposes public and excludes wedding_private.
begin transaction isolation level repeatable read, read only;

with
expected_relations(schema_name, relation_name) as (
  values
    ('public', 'wedding_plans'),
    ('public', 'wedding_plan_history'),
    ('wedding_private', 'settings'),
    ('wedding_private', 'members'),
    ('wedding_private', 'role_pages')
),
relations as (
  select expected.*, relation.oid, relation.relowner, relation.relacl,
    relation.relkind, relation.relrowsecurity, relation.relforcerowsecurity
  from expected_relations as expected
  left join pg_namespace as namespace on namespace.nspname = expected.schema_name
  left join pg_class as relation
    on relation.relnamespace = namespace.oid and relation.relname = expected.relation_name
),
expected_routines(signature, return_type, is_definer, authenticated_execute, arg_names) as (
  values
    ('public.save_wedding_plan(integer,jsonb)', 'integer', false, false, 'expected_version,new_payload'),
    ('wedding_private.save_wedding_plan(integer,jsonb)', 'integer', true, false, 'expected_version,new_payload'),
    ('wedding_private.archive_wedding_plan()', 'trigger', false, false, ''),
    ('public.wedding_access()', 'jsonb', false, true, ''),
    ('public.wedding_admin()', 'jsonb', false, true, ''),
    ('public.wedding_set_member(uuid,text,boolean)', 'void', false, true, 'target_id,new_role,enabled'),
    ('public.wedding_set_pages(text,text[])', 'void', false, true, 'target_role,allowed_pages'),
    ('wedding_private.reject_owner_change()', 'trigger', false, false, ''),
    ('wedding_private.bootstrap_owner(uuid)', 'void', false, false, 'target_id'),
    ('wedding_private.access_context()', 'record', true, false, 'owner_id,caller_id,caller_role,is_active,allowed_pages'),
    ('wedding_private.require_page(text,boolean)', 'uuid', true, false, 'page_key,writing'),
    ('wedding_private.wedding_access()', 'jsonb', true, true, ''),
    ('wedding_private.wedding_admin()', 'jsonb', true, true, ''),
    ('wedding_private.wedding_set_member(uuid,text,boolean)', 'void', true, true, 'target_id,new_role,enabled'),
    ('wedding_private.wedding_set_pages(text,text[])', 'void', true, true, 'target_role,allowed_pages'),
    ('wedding_private.pick_fields(jsonb,text[])', 'jsonb', false, false, 'document,field_names'),
    ('wedding_private.category_counts(jsonb,text,text[])', 'jsonb', false, false, 'guests,field_name,allowed'),
    ('wedding_private.read_page(text)', 'jsonb', true, true, 'page_key'),
    ('wedding_private.integer_in_range(jsonb,numeric,numeric)', 'boolean', false, false, 'value,lower_bound,upper_bound'),
    ('wedding_private.validate_plan(jsonb)', 'void', false, false, 'document'),
    ('wedding_private.write_page(text,integer,jsonb)', 'integer', true, true, 'page_key,expected_version,new_payload'),
    ('public.wedding_read(text)', 'jsonb', false, true, 'page_key'),
    ('public.wedding_write(text,integer,jsonb)', 'integer', false, true, 'page_key,expected_version,new_payload')
),
routines as (
  select expected.*, expected.signature in (
    'public.wedding_access()', 'public.wedding_read(text)',
    'wedding_private.wedding_access()', 'wedding_private.read_page(text)'
  ) as anon_execute, routine.oid, routine.proowner, routine.proacl, routine.prorettype,
    routine.prosecdef, routine.proconfig, routine.proargnames, routine.prokind, routine.pronargdefaults,
    routine.provariadic
  from expected_routines as expected
  left join pg_proc as routine on routine.oid = to_regprocedure(expected.signature)
),
client_roles as (
  select oid, rolname, rolsuper, rolbypassrls, rolcreaterole, rolreplication
  from pg_roles
  where rolname in ('anon', 'authenticated', 'service_role')
),
private_schema as (
  select oid, nspowner, nspacl from pg_namespace where nspname = 'wedding_private'
),

owner_state as (
  select count(*) = 1 as owner_configured,
    coalesce(bool_and(settings.singleton and exists (
      select 1
      from auth.users as account
      join auth.identities as identity on identity.user_id = account.id
      where account.id = settings.owner_id
        and account.is_anonymous is false
        and account.email_confirmed_at is not null
        and btrim(account.email) <> ''
        and account.deleted_at is null
        and (account.banned_until is null or account.banned_until <= statement_timestamp())
        and identity.provider = 'google'
        and identity.identity_data ->> 'email_verified' = 'true'
        and lower(identity.identity_data ->> 'email') = lower(account.email)
    )), false) as owner_eligible,
    count(plan.owner_id) = 1 as shared_plan_initialized
  from wedding_private.settings as settings
  left join public.wedding_plans as plan using (owner_id)
),
grant_state as (
  select count(*) = 2
    and count(*) filter (where role = 'viewer') = 1
    and count(*) filter (where role = 'maintainer') = 1
    and coalesce(bool_and(
      array_position(pages, null) is null
      and pages <@ array['overview','guests','seating','tables','details','edit-guests','edit-seating','edit-tables',
        'full','workbook','invitation-editor','invitation-responses','admin']::text[]
    ), false) as role_pages_valid,
    coalesce(bool_and(pages = '{}'::text[]), false) as role_pages_empty,
    coalesce(bool_and(pages = case when role = 'viewer' then array['overview'] else '{}'::text[] end), false)
      as role_pages_at_fresh_defaults
  from wedding_private.role_pages
),
checks as (
  select
    (select count(*) = 3 and bool_and(
      not rolsuper and not rolcreaterole and not rolreplication
      and (rolname = 'service_role' or not rolbypassrls)
      and not pg_has_role(oid, current_user::regrole, 'MEMBER')
      and not has_schema_privilege(oid, 'public', 'CREATE')
    ) from client_roles) as client_roles_safe,

    coalesce((select nspowner = current_user::regrole
      and not exists (
        select 1 from aclexplode(coalesce(nspacl, acldefault('n', nspowner))) as acl
        where acl.grantee <> nspowner
          and (acl.grantee not in (select oid from client_roles where rolname in ('anon', 'authenticated'))
            or acl.privilege_type <> 'USAGE' or acl.is_grantable)
      )
      and (select bool_and(
        has_schema_privilege(client.oid, private_schema.oid, 'USAGE') = (client.rolname in ('anon', 'authenticated'))
        and not has_schema_privilege(client.oid, private_schema.oid, 'CREATE')
      ) from client_roles as client)
    from private_schema), false) as private_schema_acl_expected,

    (select bool_and(coalesce(
      relation.relkind = 'r' and relation.relowner = current_user::regrole
      and relation.relrowsecurity and not relation.relforcerowsecurity
      and not exists (
        select 1 from aclexplode(coalesce(relation.relacl, acldefault('r', relation.relowner))) as acl
        where acl.grantee <> relation.relowner
      )
      and not exists (
        select 1
        from pg_attribute as attribute
        cross join lateral aclexplode(attribute.attacl) as acl
        where attribute.attrelid = relation.oid and acl.grantee <> relation.relowner
      )
      and (select bool_and(
        has_table_privilege(client.oid, relation.oid, 'SELECT') = false
        and has_any_column_privilege(client.oid, relation.oid, 'SELECT') = false
        and not has_table_privilege(client.oid, relation.oid, 'SELECT WITH GRANT OPTION')
        and not has_table_privilege(client.oid, relation.oid, 'INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
        and not has_any_column_privilege(client.oid, relation.oid, 'INSERT, UPDATE, REFERENCES')
      ) from client_roles as client),
    false)) from relations as relation) as table_acl_and_rls_expected,

    (select bool_and(coalesce(
      not exists (select 1 from pg_policy as policy where policy.polrelid = relation.oid),
    false)) from relations as relation) as policies_expected,

    (select bool_and(coalesce(
      routine.prokind = 'f' and routine.proowner = current_user::regrole
      and routine.prorettype = to_regtype(routine.return_type)
      and routine.prosecdef = routine.is_definer
      and routine.proconfig = array['search_path=""']
      and routine.pronargdefaults = 0 and routine.provariadic = 0
      and coalesce(array_to_string(routine.proargnames, ','), '') = routine.arg_names
      and not exists (
        select 1 from aclexplode(coalesce(routine.proacl, acldefault('f', routine.proowner))) as acl
        where acl.grantee <> routine.proowner
          and (
            acl.grantee not in (
              select oid from client_roles where
                (rolname = 'authenticated' and routine.authenticated_execute)
                or (rolname = 'anon' and routine.anon_execute)
            )
            or acl.privilege_type <> 'EXECUTE' or acl.is_grantable
          )
      )
      and (select bool_and(
        has_function_privilege(client.oid, routine.oid, 'EXECUTE') =
          ((routine.authenticated_execute and client.rolname = 'authenticated')
            or (routine.anon_execute and client.rolname = 'anon'))
        and not has_function_privilege(client.oid, routine.oid, 'EXECUTE WITH GRANT OPTION')
      ) from client_roles as client),
    false)) from routines as routine) as routine_acl_and_security_expected,

    not exists (
      select 1 from pg_proc as routine
      join pg_namespace as namespace on namespace.oid = routine.pronamespace
      where (namespace.nspname = 'wedding_private'
        or (namespace.nspname = 'public' and routine.proname in ('save_wedding_plan', 'wedding_access', 'wedding_admin', 'wedding_set_member', 'wedding_set_pages', 'wedding_read', 'wedding_write')))
        and not exists (select 1 from routines as expected where expected.oid = routine.oid)
    ) as no_unexpected_routines_or_overloads,

    not exists (
      select 1 from pg_class as relation
      join pg_namespace as namespace on namespace.oid = relation.relnamespace
      where namespace.nspname = 'wedding_private' and relation.relkind in ('r', 'p', 'v', 'm', 'f', 'S')
        and not exists (select 1 from relations as expected where expected.oid = relation.oid)
    ) as no_unexpected_private_relations,

    (select count(*) = 2 and coalesce(bool_and(
      trigger.tgenabled = 'O' and (trigger.tgqual is not null) = (relation.relation_name = 'wedding_plans')
      and (
        (relation.relation_name = 'wedding_plans'
          and trigger.tgname = 'wedding_plans_archive_previous_version'
          and trigger.tgfoid = to_regprocedure('wedding_private.archive_wedding_plan()')
          and trigger.tgtype = 17
          and trigger.tgattr::text = (
            select attnum::text from pg_attribute where attrelid = relation.oid and attname = 'version'
          ))
        or (relation.relation_name = 'settings'
          and trigger.tgname = 'wedding_owner_immutable'
          and trigger.tgfoid = to_regprocedure('wedding_private.reject_owner_change()')
          and trigger.tgtype = 27 and trigger.tgattr::text = '')
      )
    ), false)
    from pg_trigger as trigger
    join relations as relation on relation.oid = trigger.tgrelid
    where not trigger.tgisinternal) as triggers_expected,

    not exists (
      select 1 from pg_publication_tables as published
      join relations as relation
        on relation.schema_name = published.schemaname and relation.relation_name = published.tablename
    ) as no_plan_publications,

    not exists (
      select 1 from pg_depend as dependency
      join relations as relation on relation.oid = dependency.refobjid
      join pg_rewrite as rewrite on rewrite.oid = dependency.objid
      join pg_class as dependent_relation on dependent_relation.oid = rewrite.ev_class
      where dependency.classid = 'pg_rewrite'::regclass
        and dependency.refclassid = 'pg_class'::regclass
        and dependent_relation.relkind in ('v', 'm')
    ) as no_dependent_views
),
summary as (
  select checks.*, (client_roles_safe
      and private_schema_acl_expected
      and table_acl_and_rls_expected
      and policies_expected
      and routine_acl_and_security_expected
      and no_unexpected_routines_or_overloads
      and no_unexpected_private_relations
      and triggers_expected
      and no_plan_publications
      and no_dependent_views) is true as schema_ready
  from checks
)
select summary.*,
  (select count(*) from public.wedding_plans) as legacy_plan_count,
  (select count(*) from public.wedding_plan_history) as legacy_history_count,
  owner_state.owner_configured, owner_state.owner_eligible, owner_state.shared_plan_initialized,
  grant_state.role_pages_valid, grant_state.role_pages_empty,
  grant_state.role_pages_at_fresh_defaults,
  not owner_state.owner_configured as awaiting_owner_bootstrap,
  summary.schema_ready and owner_state.owner_configured and owner_state.owner_eligible
    and grant_state.role_pages_valid as release_ready
from summary cross join owner_state cross join grant_state;

rollback;
