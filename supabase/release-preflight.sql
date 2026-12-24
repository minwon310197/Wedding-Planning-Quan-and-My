-- Run in the production SQL Editor as the role that owns the migration objects.
-- Run before migrations 003 and 004. Expect migrations 001 and 002 only.
-- Read-only SQL. Results contain booleans and counts. Stop on an error or a failed required flag.
-- Confirm separately that the Data API exposes public and excludes wedding_private.
begin transaction isolation level repeatable read, read only;

with
expected_relations(schema_name, relation_name) as (
  values
    ('public', 'wedding_plans'),
    ('public', 'wedding_plan_history')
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
    ('public.save_wedding_plan(integer,jsonb)', 'integer', false, true, 'expected_version,new_payload'),
    ('wedding_private.save_wedding_plan(integer,jsonb)', 'integer', true, true, 'expected_version,new_payload'),
    ('wedding_private.archive_wedding_plan()', 'trigger', false, false, '')
),
routines as (
  select expected.*, routine.oid, routine.proowner, routine.proacl, routine.prorettype,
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
          and (acl.grantee <> (select oid from client_roles where rolname = 'authenticated')
            or acl.privilege_type <> 'USAGE' or acl.is_grantable)
      )
      and (select bool_and(
        has_schema_privilege(client.oid, private_schema.oid, 'USAGE') = (client.rolname = 'authenticated')
        and not has_schema_privilege(client.oid, private_schema.oid, 'CREATE')
      ) from client_roles as client)
    from private_schema), false) as private_schema_acl_expected,

    (select bool_and(coalesce(
      relation.relkind = 'r' and relation.relowner = current_user::regrole
      and relation.relrowsecurity and not relation.relforcerowsecurity
      and not exists (
        select 1 from aclexplode(coalesce(relation.relacl, acldefault('r', relation.relowner))) as acl
        where acl.grantee <> relation.relowner
          and (acl.grantee <> (select oid from client_roles where rolname = 'authenticated')
            or acl.privilege_type <> 'SELECT' or acl.is_grantable)
      )
      and not exists (
        select 1
        from pg_attribute as attribute
        cross join lateral aclexplode(attribute.attacl) as acl
        where attribute.attrelid = relation.oid and acl.grantee <> relation.relowner
      )
      and (select bool_and(
        has_table_privilege(client.oid, relation.oid, 'SELECT') = (client.rolname = 'authenticated')
        and has_any_column_privilege(client.oid, relation.oid, 'SELECT') = (client.rolname = 'authenticated')
        and not has_table_privilege(client.oid, relation.oid, 'SELECT WITH GRANT OPTION')
        and not has_table_privilege(client.oid, relation.oid, 'INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
        and not has_any_column_privilege(client.oid, relation.oid, 'INSERT, UPDATE, REFERENCES')
      ) from client_roles as client),
    false)) from relations as relation) as table_acl_and_rls_expected,

    (select bool_and(coalesce(
      (select count(*) = 1 and coalesce(bool_and(
        policy.polname = relation.relation_name || '_read_own'
        and policy.polcmd = 'r' and policy.polpermissive
        and policy.polroles = array[(select oid from client_roles where rolname = 'authenticated')]
        and policy.polqual is not null and policy.polwithcheck is null
      ), false) from pg_policy as policy where policy.polrelid = relation.oid),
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
          and (not routine.authenticated_execute
            or acl.grantee <> (select oid from client_roles where rolname = 'authenticated')
            or acl.privilege_type <> 'EXECUTE' or acl.is_grantable)
      )
      and (select bool_and(
        has_function_privilege(client.oid, routine.oid, 'EXECUTE') =
          (routine.authenticated_execute and client.rolname = 'authenticated')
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

    (select count(*) = 1 and coalesce(bool_and(
      trigger.tgenabled = 'O' and (trigger.tgqual is not null) = (relation.relation_name = 'wedding_plans')
      and (
        (relation.relation_name = 'wedding_plans'
          and trigger.tgname = 'wedding_plans_archive_previous_version'
          and trigger.tgfoid = to_regprocedure('wedding_private.archive_wedding_plan()')
          and trigger.tgtype = 17
          and trigger.tgattr::text = (
            select attnum::text from pg_attribute where attrelid = relation.oid and attname = 'version'
          ))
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
  (select count(*) from public.wedding_plan_history) as legacy_history_count
from summary;

rollback;
