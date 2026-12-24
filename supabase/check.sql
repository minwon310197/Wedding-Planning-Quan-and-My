-- Run after both migrations in a disposable Supabase database as its admin.
-- The fixtures are synthetic and the final rollback removes every change.
begin;

insert into auth.users (id, is_anonymous)
values ('c0bb1807-1479-45a0-9d63-14479f70862d', false),
       ('fb352dad-9c20-4245-81f6-e509a8f044e6', false),
       ('1ed2e14b-7985-4d23-8403-3f5f9e90b9f4', true);

insert into public.wedding_plans (owner_id, version, payload)
values ('1ed2e14b-7985-4d23-8403-3f5f9e90b9f4', 2, '{"guests":[],"tables":[],"demo":false}');

insert into public.wedding_plan_history (owner_id, version, payload, updated_at)
values ('1ed2e14b-7985-4d23-8403-3f5f9e90b9f4', 1, '{"guests":[],"tables":[],"demo":true}', now());

set local role authenticated;
set local request.jwt.claim.sub = 'c0bb1807-1479-45a0-9d63-14479f70862d';
set local request.jwt.claims = '{"sub":"c0bb1807-1479-45a0-9d63-14479f70862d","role":"authenticated","is_anonymous":false}';

do $check$
declare
  initial_payload constant jsonb := '{"guests":[],"tables":[],"demo":false}';
  edited_payload constant jsonb := '{"guests":[],"tables":[],"demo":true}';
begin
  if has_table_privilege(current_user, 'public.wedding_plans', 'INSERT, UPDATE, DELETE, TRUNCATE') then
    raise exception 'Authenticated role can write the table directly';
  end if;
  if has_table_privilege(current_user, 'public.wedding_plan_history', 'INSERT, UPDATE, DELETE, TRUNCATE') then
    raise exception 'Authenticated role can write the history table directly';
  end if;

  if public.save_wedding_plan(1, initial_payload) is distinct from 0 then
    raise exception 'A positive version created a missing plan';
  end if;
  if public.save_wedding_plan(0, initial_payload) is distinct from 1 then
    raise exception 'First save did not return version 1';
  end if;
  if public.save_wedding_plan(0, edited_payload) is distinct from 0 then
    raise exception 'Repeated first save did not return a conflict';
  end if;
  if public.save_wedding_plan(1, edited_payload) is distinct from 2 then
    raise exception 'Matching version did not advance to version 2';
  end if;
  if public.save_wedding_plan(1, initial_payload) is distinct from 0 then
    raise exception 'Stale save did not return a conflict';
  end if;

  begin
    perform public.save_wedding_plan(2, '{"guests":[],"tables":[],"demo":"invalid"}');
    raise exception 'Malformed payload was accepted';
  exception when check_violation then
    null;
  end;

  if not exists (
    select 1 from public.wedding_plans
    where owner_id = 'c0bb1807-1479-45a0-9d63-14479f70862d'
      and version = 2 and payload = edited_payload
  ) then
    raise exception 'Owner could not read version 2 with its saved payload';
  end if;

  if public.save_wedding_plan(2, initial_payload) is distinct from 3 then
    raise exception 'Second matching update did not advance to version 3';
  end if;
  if (select count(*) from public.wedding_plan_history) <> 2 or not exists (
    select 1 from public.wedding_plan_history
    where owner_id = 'c0bb1807-1479-45a0-9d63-14479f70862d'
      and version = 1 and payload = initial_payload
  ) or not exists (
    select 1 from public.wedding_plan_history
    where owner_id = 'c0bb1807-1479-45a0-9d63-14479f70862d'
      and version = 2 and payload = edited_payload
  ) then
    raise exception 'The owner did not see both original versions with their saved payloads';
  end if;

  begin
    if public.save_wedding_plan(3, edited_payload) is distinct from 4 then
      raise exception 'Save inside the rollback check did not advance to version 4';
    end if;
    if not exists (select 1 from public.wedding_plan_history where version = 3) then
      raise exception 'A save did not archive its previous version within the same transaction';
    end if;
    raise exception 'Roll back the save and its archive' using errcode = 'P1001';
  exception when sqlstate 'P1001' then
    null;
  end;

  if exists (select 1 from public.wedding_plan_history where version = 3) or not exists (
    select 1 from public.wedding_plans where version = 3 and payload = initial_payload
  ) then
    raise exception 'Rolling back the save did not also roll back its archive';
  end if;
end;
$check$;

set local request.jwt.claim.sub = 'fb352dad-9c20-4245-81f6-e509a8f044e6';
set local request.jwt.claims = '{"sub":"fb352dad-9c20-4245-81f6-e509a8f044e6","role":"authenticated","is_anonymous":false}';

do $check$
declare
  own_payload constant jsonb := '{"guests":[],"tables":[],"demo":false}';
begin
  if exists (select 1 from public.wedding_plans) or exists (select 1 from public.wedding_plan_history) then
    raise exception 'Second user could read another owner''s plan or plan history';
  end if;
  if public.save_wedding_plan(3, own_payload) is distinct from 0 then
    raise exception 'Second user could save against another owner''s version';
  end if;
  if public.save_wedding_plan(0, own_payload) is distinct from 1 then
    raise exception 'Second user could not create their own plan';
  end if;
  if (select count(*) from public.wedding_plans) <> 1 or not exists (
    select 1 from public.wedding_plans
    where owner_id = 'fb352dad-9c20-4245-81f6-e509a8f044e6' and version = 1
  ) then
    raise exception 'Second user did not see exactly their own plan';
  end if;
  if public.save_wedding_plan(1, '{"guests":[],"tables":[],"demo":true}') is distinct from 2 then
    raise exception 'Second user could not update their own plan';
  end if;
  if (select count(*) from public.wedding_plan_history) <> 1 or not exists (
    select 1 from public.wedding_plan_history
    where owner_id = 'fb352dad-9c20-4245-81f6-e509a8f044e6'
      and version = 1 and payload = own_payload
  ) then
    raise exception 'Second user did not see exactly their own prior version';
  end if;
end;
$check$;

set local request.jwt.claim.sub = 'c0bb1807-1479-45a0-9d63-14479f70862d';
set local request.jwt.claims = '{"sub":"c0bb1807-1479-45a0-9d63-14479f70862d","role":"authenticated","is_anonymous":false}';

do $check$
begin
  if (select count(*) from public.wedding_plans) <> 1 or not exists (
    select 1 from public.wedding_plans
    where owner_id = 'c0bb1807-1479-45a0-9d63-14479f70862d' and version = 3
  ) then
    raise exception 'First user''s plan was changed or user isolation failed';
  end if;
  if (select count(*) from public.wedding_plan_history) <> 2 then
    raise exception 'First user''s plan history was changed or user isolation failed';
  end if;
end;
$check$;

set local request.jwt.claim.sub = '1ed2e14b-7985-4d23-8403-3f5f9e90b9f4';
set local request.jwt.claims = '{"sub":"1ed2e14b-7985-4d23-8403-3f5f9e90b9f4","role":"authenticated","is_anonymous":true}';

do $check$
begin
  if exists (select 1 from public.wedding_plans) or exists (select 1 from public.wedding_plan_history) then
    raise exception 'Anonymous Auth user could read a matching owner plan or history';
  end if;

  begin
    perform public.save_wedding_plan(2, '{"guests":[],"tables":[],"demo":true}');
    raise exception 'Anonymous Auth user could save a plan';
  exception when insufficient_privilege then
    null;
  end;
end;
$check$;

set local request.jwt.claim.sub = '';
set local request.jwt.claims = '{"role":"authenticated","is_anonymous":false}';

do $check$
begin
  begin
    perform public.save_wedding_plan(0, '{"guests":[],"tables":[],"demo":false}');
    raise exception 'Save succeeded without an authenticated user ID';
  exception when insufficient_privilege then
    null;
  end;
end;
$check$;

set local role anon;
set local request.jwt.claims = '{"role":"anon"}';

do $check$
begin
  begin
    perform 1 from public.wedding_plans;
    raise exception 'Anonymous role could select from wedding_plans';
  exception when insufficient_privilege then
    null;
  end;

  if has_function_privilege(current_user, 'public.save_wedding_plan(integer,jsonb)', 'EXECUTE') then
    raise exception 'Anonymous role can execute the save function';
  end if;
  if has_table_privilege(current_user, 'public.wedding_plan_history', 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE') then
    raise exception 'Anonymous role has access to plan history';
  end if;
end;
$check$;

rollback;
