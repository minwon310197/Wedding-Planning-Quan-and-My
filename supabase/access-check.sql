-- Run after migrations 001–005 in a fresh, disposable Supabase database as its SQL administrator.
-- This script creates synthetic accounts and plan rows. Run the whole file in one session.
-- The final ROLLBACK removes every change. If a check fails, roll back the session.
begin;

create function pg_temp.assert_true(check_value boolean, message_text text)
returns void
language plpgsql
as $function$
begin
  if check_value is distinct from true then
    raise exception '%', message_text;
  end if;
end;
$function$;

create function pg_temp.expect_error(sql_command text, expected_state text)
returns void
language plpgsql
as $function$
begin
  begin
    execute sql_command;
  exception when others then
    if sqlstate = expected_state then
      return;
    end if;
    raise;
  end;
  raise exception 'Expected SQLSTATE % for %', expected_state, sql_command;
end;
$function$;

create function pg_temp.as_account(account_id uuid, anonymous boolean default false)
returns void
language plpgsql
as $function$
begin
  perform set_config('request.jwt.claim.sub', account_id::text, true);
  perform set_config(
    'request.jwt.claims',
    jsonb_build_object('sub', account_id, 'role', 'authenticated', 'is_anonymous', anonymous)::text,
    true
  );
end;
$function$;

grant execute on function pg_temp.assert_true(boolean, text), pg_temp.expect_error(text, text),
  pg_temp.as_account(uuid, boolean) to authenticated, anon, service_role;

do $check$
declare
  root_id constant uuid := 'd1111111-0000-4000-8000-000000000001';
  viewer_id constant uuid := 'd1111111-0000-4000-8000-000000000002';
  maintainer_id constant uuid := 'd1111111-0000-4000-8000-000000000003';
  unverified_id constant uuid := 'd1111111-0000-4000-8000-000000000004';
  anonymous_id constant uuid := 'd1111111-0000-4000-8000-000000000005';
  admin_id constant uuid := 'd1111111-0000-4000-8000-000000000006';
  fixture_guest constant jsonb := '{
    "id":"SYNTHETIC-1","name":"Synthetic Guest","side":"Nhà trai","group":"synthetic group",
    "age":40,"party":"synthetic party","invite":"Đã mời","rsvp":"Tham dự","table":1,"seat":1,
    "needs":"synthetic needs","notes":"synthetic guest notes"
  }';
  other_payload constant jsonb := '{
    "guests":[{"id":"OTHER","name":"Synthetic Other Account"}],"tables":[],"demo":false
  }';
  fixture_tables jsonb;
  full_payload jsonb;
  result jsonb;
  page text;
begin
  insert into auth.users (id, email, email_confirmed_at, is_anonymous)
  values (root_id, 'root-wedding-fixture@example.invalid', now(), false),
         (viewer_id, 'viewer-wedding-fixture@example.invalid', now(), false),
         (maintainer_id, 'maintainer-wedding-fixture@example.invalid', now(), false),
         (unverified_id, 'unverified-wedding-fixture@example.invalid', null, false),
         (anonymous_id, null, null, true),
         (admin_id, 'admin-wedding-fixture@example.invalid', now(), false);

  insert into auth.identities (provider_id, user_id, provider, identity_data)
  select 'test-google-' || id, id, 'google',
    jsonb_build_object('sub', 'test-google-' || id, 'email', email, 'email_verified', id <> unverified_id)
  from auth.users
  where id in (root_id, viewer_id, maintainer_id, unverified_id, admin_id);

  select jsonb_agg(jsonb_build_object(
    'id', table_id, 'type', 'Bàn tròn', 'side', 'Nhà trai', 'note', 'synthetic table note', 'capacity', 10
  ) order by table_id)
  into fixture_tables
  from generate_series(1, 25) as table_id;

  full_payload := jsonb_build_object('guests', jsonb_build_array(fixture_guest), 'tables', fixture_tables, 'demo', false);

  -- Even if a non-root account owns an older private plan, published access resolves only the shared root plan.
  insert into public.wedding_plans (owner_id, version, payload)
  values (viewer_id, 8, other_payload);
  insert into public.wedding_plan_history (owner_id, version, payload, updated_at)
  values (viewer_id, 7, other_payload, now());

  perform pg_temp.expect_error(format('select wedding_private.bootstrap_owner(%L)', unverified_id), '42501');

  set local role authenticated;
  perform pg_temp.as_account(viewer_id);
  perform pg_temp.assert_true(public.wedding_access() =
    '{"role":"viewer","active":false,"root":false,"pages":[],"configured":false}',
    'A verified account obtained access before owner bootstrap');
  perform pg_temp.expect_error('select public.wedding_read(''overview'')', '42501');
  reset role;

  set local role anon;
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform pg_temp.assert_true(public.wedding_access() =
    '{"role":"viewer","active":false,"root":false,"pages":[],"configured":false}',
    'A visitor obtained access before owner bootstrap');
  perform pg_temp.expect_error('select public.wedding_read(''overview'')', '42501');
  reset role;

  perform wedding_private.bootstrap_owner(root_id);
  perform pg_temp.expect_error(format('select wedding_private.bootstrap_owner(%L)', viewer_id), '42501');

  set local role anon;
  perform pg_temp.assert_true(public.wedding_access() =
    '{"role":"viewer","active":true,"root":false,"pages":["overview"],"configured":true}',
    'A visitor did not receive the default viewer page');
  perform pg_temp.assert_true(public.wedding_read('overview') = '{"version":0,"payload":null}',
    'An empty shared plan is not available to the visitor');
  foreach page in array array['guests', 'seating', 'tables', 'full'] loop
    perform pg_temp.expect_error(format('select public.wedding_read(%L)', page), '42501');
  end loop;
  perform pg_temp.expect_error('select public.wedding_write(''guests'', 0, ''{}'')', '42501');
  perform pg_temp.expect_error('select public.wedding_admin()', '42501');
  perform pg_temp.expect_error('select public.wedding_set_pages(''viewer'', array[''guests''])', '42501');
  perform pg_temp.expect_error(format('select public.wedding_set_member(%L, ''admin'', true)', viewer_id), '42501');
  perform pg_temp.expect_error('select payload from public.wedding_plans', '42501');
  perform pg_temp.expect_error('select payload from public.wedding_plan_history', '42501');
  reset role;
  perform pg_temp.assert_true(not exists (select 1 from wedding_private.members),
    'Unauthenticated reads created a membership');

  set local role service_role;
  perform pg_temp.expect_error('select payload from public.wedding_plans', '42501');
  perform pg_temp.expect_error('select payload from public.wedding_plan_history', '42501');
  perform pg_temp.expect_error('select public.save_wedding_plan(0, ''{}'')', '42501');
  reset role;

  set local role authenticated;
  perform pg_temp.expect_error('select public.wedding_access()', '42501');
  perform pg_temp.as_account(anonymous_id, true);
  perform pg_temp.expect_error('select public.wedding_access()', '42501');
  perform pg_temp.expect_error('select public.wedding_read(''overview'')', '42501');
  perform pg_temp.as_account(anonymous_id);
  perform pg_temp.expect_error('select public.wedding_access()', '42501');

  perform pg_temp.as_account(unverified_id);
  perform pg_temp.expect_error('select public.wedding_access()', '42501');
  perform pg_temp.expect_error('select public.wedding_read(''overview'')', '42501');

  perform pg_temp.as_account(root_id);
  result := public.wedding_access();
  perform pg_temp.assert_true(result @> '{"role":"admin","active":true,"root":true,"configured":true}',
    'Bootstrapped owner did not resolve to the active root administrator');
  perform pg_temp.assert_true(public.wedding_read('full') = '{"version":0,"payload":null}',
    'The unrelated legacy plan appeared before the shared plan existed');
  perform pg_temp.assert_true(public.wedding_write('full', 0, full_payload) = 1,
    'Root could not create the shared plan');
  perform pg_temp.assert_true(public.wedding_write('full', 0, full_payload) = 0,
    'A stale initial write did not conflict');

  perform pg_temp.as_account(viewer_id);
  result := public.wedding_access();
  perform pg_temp.assert_true(result @> '{"role":"viewer","active":true,"root":false,"pages":["overview"]}',
    'A newly verified viewer did not receive the default viewer page');
  foreach page in array array['guests', 'seating', 'tables', 'full'] loop
    perform pg_temp.expect_error(format('select public.wedding_read(%L)', page), '42501');
  end loop;
  perform pg_temp.expect_error('select public.wedding_write(''guests'', 1, ''{"guests":[]}'')', '42501');
  perform pg_temp.expect_error('select public.wedding_admin()', '42501');
  perform pg_temp.expect_error('select payload from public.wedding_plans', '42501');
  perform pg_temp.expect_error('select payload from public.wedding_plan_history', '42501');
  perform pg_temp.expect_error('update public.wedding_plans set payload = ''{}''', '42501');
  perform pg_temp.expect_error('select public.save_wedding_plan(0, ''{"guests":[],"tables":[],"demo":false}'')', '42501');
  perform pg_temp.expect_error(
    'select wedding_private.save_wedding_plan(0, ''{"guests":[],"tables":[],"demo":false}'')', '42501');
  perform pg_temp.expect_error(format('select wedding_private.bootstrap_owner(%L)', viewer_id), '42501');
  perform pg_temp.expect_error('select wedding_private.read_page(''full'')', '42501');
  perform pg_temp.expect_error('select wedding_private.write_page(''full'', 1, ''{}'')', '42501');

  perform pg_temp.as_account(maintainer_id);
  perform public.wedding_access();
  perform pg_temp.as_account(admin_id);
  perform public.wedding_access();

  perform pg_temp.as_account(root_id);
  perform pg_temp.assert_true(public.wedding_admin() -> 'users' @> jsonb_build_array(
    jsonb_build_object('id', viewer_id, 'role', 'viewer', 'active', true)),
    'The administrator cannot find the new signed-in viewer to assign a role');
  perform public.wedding_set_member(maintainer_id, 'maintainer', true);
  perform public.wedding_set_pages('maintainer', array['guests']);
  perform public.wedding_set_member(admin_id, 'admin', true);

  perform pg_temp.as_account(viewer_id);
  perform pg_temp.assert_true(public.wedding_access() -> 'pages' = '["overview"]',
    'Viewer did not receive the configured page');
  result := public.wedding_read('overview');
  perform pg_temp.assert_true(result = '{
    "version":1,"payload":{
      "total":1,"assigned":1,"capacity":250,
      "side":{"Nhà trai":1},"group":{"Khác":1},"invite":{"Đã mời":1},"rsvp":{"Tham dự":1}
    }
  }', 'Overview exposed raw fields, read the wrong plan, or miscounted the fixture');
  perform pg_temp.expect_error('select public.wedding_read(''guests'')', '42501');
  perform pg_temp.expect_error('select public.wedding_write(''overview'', 1, ''{}'')', '42501');
  perform pg_temp.expect_error(format('select public.wedding_set_member(%L, ''admin'', true)', viewer_id), '42501');
  perform pg_temp.expect_error('select public.wedding_set_pages(''viewer'', array[''guests''])', '42501');

  perform pg_temp.as_account(maintainer_id);
  perform pg_temp.assert_true(public.wedding_access() @> '{"role":"maintainer","active":true,"pages":["guests"]}',
    'Maintainer did not receive the configured guests page');
  result := public.wedding_read('guests');
  perform pg_temp.assert_true(result -> 'version' = '1' and result #> '{payload,guests}' = jsonb_build_array(fixture_guest),
    'Guest projection omitted fixture guest data or used the wrong version');
  perform pg_temp.assert_true(result #> '{payload,tables,0}' = '{"id":1,"capacity":10,"side":"Nhà trai"}',
    'Guest projection returned extra table data');
  perform pg_temp.expect_error('select public.wedding_read(''full'')', '42501');
  perform pg_temp.expect_error('select public.wedding_read(''seating'')', '42501');
  perform pg_temp.expect_error('select public.wedding_write(''seating'', 1, ''{"guests":[]}'')', '42501');
  perform pg_temp.expect_error('select public.wedding_write(''tables'', 1, ''{"tables":[]}'')', '42501');
  perform pg_temp.expect_error('select public.wedding_write(''full'', 1, ''{}'')', '42501');
  perform pg_temp.expect_error('select public.wedding_write(''guests'', 1, ''{"guests":[]}'')', '22023');
  perform pg_temp.assert_true(
    public.wedding_write('guests', 1, jsonb_build_object(
      'guests', jsonb_build_array(fixture_guest || '{"name":"Synthetic Updated Guest","table":2,"seat":4}')
    )) = 2,
    'Maintainer could not save guest details'
  );
  result := public.wedding_read('guests');
  perform pg_temp.assert_true(result #> '{payload,guests,0}' = fixture_guest || '{"name":"Synthetic Updated Guest"}',
    'Guest write did not preserve the assigned table and seat');
  perform pg_temp.assert_true(
    public.wedding_write('guests', 1, jsonb_build_object('guests', jsonb_build_array(fixture_guest))) = 0,
    'Stale guest write overwrote the current plan'
  );

  perform pg_temp.as_account(admin_id);
  perform pg_temp.assert_true(public.wedding_access() @> '{"role":"admin","active":true,"root":false}',
    'Root could not grant the administrator role');
  perform pg_temp.assert_true(public.wedding_admin() -> 'permissions' @> '{"viewer":["overview"],"maintainer":["guests"]}',
    'Administrator could not read the configured role grants');
  perform pg_temp.expect_error('select payload from public.wedding_plans', '42501');
  perform pg_temp.expect_error('select payload from public.wedding_plan_history', '42501');
  -- An ordinary admin grants admin, disables and re-enables a peer, then demotes them.
  perform public.wedding_set_member(viewer_id, 'admin', true);
  perform pg_temp.as_account(viewer_id);
  perform pg_temp.assert_true(public.wedding_access() @> '{"role":"admin","active":true,"root":false}',
    'Peer promotion did not grant admin');
  perform public.wedding_admin();
  perform pg_temp.as_account(admin_id);
  perform public.wedding_set_member(viewer_id, 'admin', false);
  perform pg_temp.as_account(viewer_id);
  perform pg_temp.assert_true(public.wedding_access() @> '{"active":false,"pages":[]}', 'Admin lock failed');
  perform pg_temp.expect_error('select public.wedding_admin()', '42501');
  perform pg_temp.expect_error(format('select public.wedding_set_member(%L, ''viewer'', false)', admin_id), '42501');
  perform pg_temp.as_account(admin_id);
  perform public.wedding_set_member(viewer_id, 'admin', true);
  perform pg_temp.as_account(viewer_id);
  perform public.wedding_admin();
  perform pg_temp.as_account(admin_id);
  perform public.wedding_set_member(viewer_id, 'viewer', true);
  perform pg_temp.as_account(viewer_id);
  perform pg_temp.expect_error('select public.wedding_admin()', '42501');
  perform pg_temp.assert_true(public.wedding_access() @> '{"role":"viewer","active":true}', 'Admin demotion failed');
  perform pg_temp.as_account(admin_id);
  perform pg_temp.expect_error(format('select public.wedding_set_member(%L, ''viewer'', true)', root_id), '42501');
  perform pg_temp.expect_error(format('select public.wedding_set_member(%L, ''admin'', false)', root_id), '42501');
  perform pg_temp.expect_error(format('select public.wedding_set_member(%L, ''maintainer'', true)', admin_id), '42501');
  perform pg_temp.expect_error(format('select public.wedding_set_member(%L, ''admin'', false)', admin_id), '42501');
  perform pg_temp.expect_error(format('select public.wedding_set_member(%L, ''viewer'', false)', root_id), '42501');
  perform pg_temp.expect_error(format('select public.wedding_set_member(%L, ''viewer'', false)', admin_id), '42501');
  perform pg_temp.expect_error('select public.wedding_write(''overview'', 2, ''{}'')', '42501');

  result := public.wedding_read('seating');
  perform pg_temp.assert_true(result #> '{payload,guests,0}' =
    ((fixture_guest || '{"name":"Synthetic Updated Guest"}') - 'age' - 'invite' - 'notes'),
    'Seating projection returned extra guest data or omitted placement fields');
  perform pg_temp.assert_true(result #> '{payload,tables,0}' = '{"id":1,"capacity":10,"side":"Nhà trai"}',
    'Seating projection returned extra table data');

  result := public.wedding_read('tables');
  perform pg_temp.assert_true(result -> 'version' = '2' and result #> '{payload,tables,0}' =
    ((fixture_tables -> 0) || '{"used":1}') and not (result -> 'payload' ? 'guests'),
    'Tables projection returned guest data or incorrect occupancy');

  result := public.wedding_read('full');
  perform pg_temp.assert_true(result = jsonb_build_object(
    'version', 2, 'payload', jsonb_set(full_payload, '{guests,0,name}', '"Synthetic Updated Guest"')
  ), 'Admin full projection did not match the shared plan');

  -- The same viewer JWT can read a newly granted page and loses access immediately when its grant is removed.
  perform public.wedding_set_pages('viewer', array['guests', 'seating', 'tables']);
  perform pg_temp.as_account(viewer_id);
  result := public.wedding_read('guests');
  perform pg_temp.assert_true(result #> '{payload,guests,0}' @> '{
    "id":"viewer-1","name":"Khách 1","age":null,"party":"","needs":"","notes":""
  }' and result::text !~* 'synthetic',
    'A signed-in viewer received unredacted guest data or an unrelated legacy plan');
  reset role;
  set local role anon;
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform pg_temp.assert_true(public.wedding_read('guests') = result,
    'A visitor received a different guest projection from a signed-in viewer');
  perform pg_temp.assert_true(public.wedding_read('seating') #> '{payload,guests,0}' @>
    '{"id":"viewer-1","name":"Khách 1","table":1,"seat":1}',
    'The seating projection disclosed an identity or changed the seat');
  perform pg_temp.assert_true(public.wedding_read('tables')::text !~* 'synthetic',
    'The tables projection disclosed a free-text note');
  perform pg_temp.expect_error('select public.wedding_read(''full'')', '42501');
  reset role;
  set local role authenticated;
  perform pg_temp.as_account(viewer_id);
  perform pg_temp.expect_error('select public.wedding_write(''guests'', 2, ''{"guests":[]}'')', '42501');
  perform pg_temp.expect_error('select public.wedding_read(''overview'')', '42501');

  perform pg_temp.as_account(admin_id);
  perform public.wedding_set_pages('viewer', '{}'::text[]);
  reset role;
  set local role anon;
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform pg_temp.assert_true(public.wedding_access() -> 'pages' = '[]',
    'A visitor retained a page after the viewer grant was removed');
  perform pg_temp.expect_error('select public.wedding_read(''guests'')', '42501');
  reset role;
  set local role authenticated;
  perform pg_temp.as_account(admin_id);
  perform public.wedding_set_pages('viewer', array['guests', 'seating', 'tables']);
  perform public.wedding_set_member(maintainer_id, 'maintainer', false);
  perform pg_temp.as_account(maintainer_id);
  perform pg_temp.assert_true(public.wedding_access() @> '{"active":false,"pages":[]}',
    'Inactive member retained active access');
  perform pg_temp.expect_error('select public.wedding_read(''guests'')', '42501');
  perform pg_temp.expect_error('select public.wedding_write(''guests'', 2, ''{"guests":[]}'')', '42501');

  perform pg_temp.as_account(admin_id);
  perform public.wedding_set_member(maintainer_id, 'maintainer', true);
  perform public.wedding_set_pages('maintainer', array['seating', 'tables']);

  perform pg_temp.as_account(maintainer_id);
  perform pg_temp.expect_error('select public.wedding_read(''guests'')', '42501');
  perform pg_temp.expect_error(
    'select public.wedding_write(''seating'', 2, ''{"guests":[{"id":"SYNTHETIC-1","table":1,"seat":null}]}'')',
    '22023'
  );
  perform pg_temp.assert_true(
    public.wedding_write('seating', 2, '{"guests":[{"id":"SYNTHETIC-1","table":2,"seat":4,"name":"Synthetic Seat Override"}]}') = 3,
    'Re-enabled maintainer could not save assigned seating'
  );
  perform pg_temp.assert_true(
    public.wedding_write('tables', 3, jsonb_build_object(
      'tables', jsonb_set(fixture_tables, '{1,note}', '"synthetic changed table note"')
    )) = 4,
    'Maintainer could not save permitted table changes'
  );

  perform pg_temp.as_account(root_id);
  result := public.wedding_read('full');
  perform pg_temp.assert_true(result -> 'version' = '4'
    and result #> '{payload,guests,0}' = fixture_guest || '{"name":"Synthetic Updated Guest","table":2,"seat":4}'
    and result #>> '{payload,tables,1,note}' = 'synthetic changed table note',
    'Seating and tables writes did not preserve unrelated guest data');
  perform public.wedding_set_member(admin_id, 'viewer', true);
  perform pg_temp.as_account(admin_id);
  perform pg_temp.assert_true(public.wedding_access() @> '{"role":"viewer","active":true,"root":false}',
    'Role change did not invalidate administrator access for the existing JWT');
  perform pg_temp.expect_error('select public.wedding_admin()', '42501');
  perform pg_temp.expect_error('select public.wedding_read(''full'')', '42501');

  reset role;
  perform pg_temp.assert_true(
    (select version = 8 and payload = other_payload from public.wedding_plans where owner_id = viewer_id)
    and (select count(*) = 1 from public.wedding_plan_history where owner_id = viewer_id)
    and (select version = 7 and payload = other_payload from public.wedding_plan_history where owner_id = viewer_id),
    'Published writes changed another account''s legacy plan or history'
  );
  perform pg_temp.assert_true(
    (select array_agg(version order by version) = array[1, 2, 3]
     from public.wedding_plan_history where owner_id = root_id),
    'Successful shared updates did not archive each prior version exactly once'
  );
end;
$check$;

rollback;
