begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

-- Local recovery plan:
-- 1. Pause this write endpoint by revoking execute from anon/authenticated
--    on public.wedding_invitation_submit_rsvp(uuid, uuid, integer, jsonb).
--    Keep invitation reads, wishes and moderation available.
-- 2. Retain public.wedding_rsvps and both private tables together, including
--    tombstones. Restore from the same snapshot if data recovery is necessary.
-- 3. Grant execute back to anon/authenticated after fixing the client or SQL,
--    then reload the PostgREST schema. Existing receipts can still retry.
-- If reverting to an older build, coordinate the client and DB permission
-- change. Keep the invitation closed until that build suppresses unsupported
-- edits and routes changes to the organizers. Only then restore the original
-- column INSERT grant below for its legacy endpoint, if needed.

-- The UUIDs for the RSVP and its edit capability are independent. The browser
-- stores both before sending so a lost reply can be retried after a reload.
create table wedding_private.rsvp_receipts (
  response_id uuid primary key,
  secret_digest bytea not null,
  revision integer not null check (revision > 0)
);

-- No cascade from the public row. An old request must never recreate an RSVP
-- removed by a moderator, and prior submissions remain available for review.
create table wedding_private.rsvp_revisions (
  response_id uuid not null references wedding_private.rsvp_receipts,
  revision integer not null check (revision > 0),
  submission jsonb not null,
  recorded_at timestamptz not null default pg_catalog.statement_timestamp(),
  primary key (response_id, revision)
);

alter table wedding_private.rsvp_receipts enable row level security;
alter table wedding_private.rsvp_revisions enable row level security;
revoke all on wedding_private.rsvp_receipts, wedding_private.rsvp_revisions
  from public, anon, authenticated, service_role;

-- Project only the linked guest's RSVP fields. Share the original link RPC's
-- response-then-plan lock order and preserve all seating/identity fields.
create function wedding_private.apply_linked_rsvp_update(
  linked_id text, old_attending boolean, old_count integer, attending boolean, guest_count integer
)
returns void
language plpgsql
set search_path = ''
as $function$
declare
  plan_owner uuid;
  plan_payload jsonb;
  guest jsonb;
  guest_position integer;
  companion_pattern constant text := E'^RSVP thiệp · Đi cùng: [^\\r\\n]*';
  old_companion_line text := 'RSVP thiệp · Đi cùng: ' || greatest(0, old_count - 1);
  companion_line text := 'RSVP thiệp · Đi cùng: ' || greatest(0, guest_count - 1);
  next_payload jsonb;
begin
  select settings.owner_id into plan_owner from wedding_private.settings as settings;
  select plan.payload into plan_payload
    from public.wedding_plans as plan where plan.owner_id = plan_owner for update;
  select item, (position - 1)::integer into guest, guest_position
    from pg_catalog.jsonb_array_elements(plan_payload -> 'guests') with ordinality as entries(item, position)
    where item ->> 'id' = linked_id;

  -- A moderator may have independently reconciled the planner since linking.
  -- Update the projection while its two RSVP fields still match the old link.
  if not found or guest ->> 'rsvp' is distinct from (case when old_attending then 'Tham dự' else 'Từ chối' end)
    or (pg_catalog.regexp_match(guest ->> 'notes', companion_pattern, 'n'))[1] is distinct from old_companion_line then
    return;
  end if;

  next_payload := pg_catalog.jsonb_set(plan_payload, array['guests', guest_position::text],
    guest || pg_catalog.jsonb_build_object(
      'rsvp', case when attending then 'Tham dự' else 'Từ chối' end,
      'notes', pg_catalog.regexp_replace(guest ->> 'notes', companion_pattern, companion_line, 'n')
    ));
  if next_payload is distinct from plan_payload then
    update public.wedding_plans as plan
    set payload = next_payload, version = plan.version + 1, updated_at = pg_catalog.statement_timestamp()
    where plan.owner_id = plan_owner;
  end if;
end;
$function$;

revoke all on function wedding_private.apply_linked_rsvp_update(text, boolean, integer, boolean, integer)
  from public, anon, authenticated, service_role;

create function public.wedding_invitation_submit_rsvp(
  response_id uuid, edit_secret uuid, expected_revision integer, submission jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  receipt wedding_private.rsvp_receipts%rowtype;
  response public.wedding_rsvps%rowtype;
  digest bytea;
  submitted_name text := pg_catalog.btrim(submission ->> 'guest_name');
  submitted_attending boolean := (submission ->> 'attending')::boolean;
  submitted_count integer := (submission ->> 'guest_count')::integer;
  submitted_side text := submission ->> 'side';
  submitted_note text := coalesce(submission ->> 'note', '');
  submitted_invited_as text := coalesce(submission ->> 'invited_as', '');
  payload jsonb;
  previous_submission jsonb;
  is_conflict boolean := false;
begin
  if response_id is null or edit_secret is null or response_id = edit_secret
    or expected_revision is null or expected_revision < 0 or expected_revision = 2147483647
    or pg_catalog.jsonb_typeof(submission) is distinct from 'object'
    or pg_catalog.jsonb_typeof(submission -> 'attending') is distinct from 'boolean'
    or pg_catalog.jsonb_typeof(submission -> 'guest_count') is distinct from 'number'
    or pg_catalog.char_length(submitted_name) not between 1 and 80 or submitted_name is null
    or (submitted_attending and submitted_count not between 1 and 10)
    or (not submitted_attending and submitted_count <> 0)
    or submitted_side is null or submitted_side not in ('groom', 'bride')
    or pg_catalog.char_length(submitted_note) > 300
    or pg_catalog.char_length(submitted_invited_as) > 60 then
    raise exception 'Invalid RSVP submission' using errcode = '22023';
  end if;
  digest := pg_catalog.sha256(pg_catalog.convert_to(edit_secret::text, 'UTF8'));
  payload := pg_catalog.jsonb_build_object(
    'guest_name', submitted_name, 'attending', submitted_attending, 'guest_count', submitted_count,
    'side', submitted_side, 'note', submitted_note, 'invited_as', submitted_invited_as
  );

  -- Serialize both registration of a fresh ID and subsequent revisions.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(response_id::text, 90713));
  select * into receipt from wedding_private.rsvp_receipts as stored where stored.response_id = $1;
  if found then
    if receipt.secret_digest is distinct from digest then
      raise exception 'RSVP edit is not authorized' using errcode = '42501';
    end if;
    select * into response from public.wedding_rsvps where id = $1 for update;
    if not found then
      raise exception 'RSVP no longer exists' using errcode = 'PT404';
    end if;
    -- The invitation display name is captured at creation and is not identity.
    payload := pg_catalog.jsonb_set(payload, array['invited_as'], pg_catalog.to_jsonb(response.invited_as));
    if expected_revision = receipt.revision then
      if not wedding_private.invitation_accepting_submissions() then
        raise exception 'Invitation is closed' using errcode = '42501';
      end if;
      if response.linked_guest_id is not null and (
        response.attending is distinct from submitted_attending or response.guest_count is distinct from submitted_count
      ) then
        perform wedding_private.apply_linked_rsvp_update(
          response.linked_guest_id, response.attending, response.guest_count, submitted_attending, submitted_count
        );
      end if;
      update public.wedding_rsvps set guest_name = submitted_name, attending = submitted_attending,
        guest_count = submitted_count, side = submitted_side, note = submitted_note where id = $1
      returning * into response;
      update wedding_private.rsvp_receipts as stored set revision = expected_revision + 1
        where stored.response_id = $1 returning * into receipt;
      insert into wedding_private.rsvp_revisions values ($1, receipt.revision, payload);
    else
      select stored.submission into previous_submission from wedding_private.rsvp_revisions as stored
        where stored.response_id = $1 and stored.revision = expected_revision + 1;
      is_conflict := previous_submission is distinct from payload;
    end if;
  else
    if expected_revision <> 0 or not wedding_private.invitation_accepting_submissions()
      or exists (select 1 from public.wedding_rsvps where id = $1) then
      raise exception 'RSVP edit is not authorized' using errcode = '42501';
    end if;
    insert into public.wedding_rsvps (id, guest_name, attending, guest_count, side, note, invited_as)
      values ($1, submitted_name, submitted_attending, submitted_count, submitted_side, submitted_note, submitted_invited_as)
      returning * into response;
    insert into wedding_private.rsvp_receipts values ($1, digest, 1) returning * into receipt;
    insert into wedding_private.rsvp_revisions values ($1, 1, payload);
  end if;

  return pg_catalog.jsonb_build_object('revision', receipt.revision, 'conflict', is_conflict, 'record',
    pg_catalog.jsonb_build_object('guest_name', response.guest_name, 'attending', response.attending,
      'guest_count', response.guest_count, 'side', response.side, 'note', response.note, 'invited_as', response.invited_as));
end;
$function$;

revoke all on function public.wedding_invitation_submit_rsvp(uuid, uuid, integer, jsonb)
  from public, anon, authenticated, service_role;
grant execute on function public.wedding_invitation_submit_rsvp(uuid, uuid, integer, jsonb) to anon, authenticated;

revoke insert (guest_name, attending, guest_count, side, note, invited_as) on public.wedding_rsvps
  from anon, authenticated;

notify pgrst, 'reload schema';
commit;
