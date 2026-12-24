begin;

alter table public.wedding_rsvps
  add column linked_guest_id text,
  add column linked_guest_name text;

-- Keep the public insert grants and RSVP moderation policies. Only the
-- reconciliation RPC can change a link, together with its guest-list update.
revoke update on table public.wedding_rsvps from anon, authenticated;

create function public.wedding_invitation_link_rsvp(
  response_id uuid,
  expected_version integer,
  target_guest_id text,
  new_guest_name text,
  new_guest_side text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  plan_owner uuid := wedding_private.require_permission('admin');
  response public.wedding_rsvps%rowtype;
  plan_version integer;
  plan_payload jsonb;
  guest jsonb;
  guest_position integer;
  guest_id text := target_guest_id;
  matched_name text;
  next_id integer;
  attendance text;
  notes text;
  companion_line text;
  companion_pattern constant text := E'^RSVP thiệp · Đi cùng: [^\\r\\n]*';
begin
  perform wedding_private.require_permission('invitation-responses');
  select * into response from public.wedding_rsvps where id = response_id for update;
  if not found then
    raise exception 'RSVP no longer exists' using errcode = 'PT404';
  end if;

  -- A repeated request can arrive after a successful commit whose reply was lost.
  if response.linked_guest_id is not null then
    return pg_catalog.jsonb_build_object(
      'linked_guest_id', response.linked_guest_id, 'linked_guest_name', response.linked_guest_name
    );
  end if;

  select version, payload into plan_version, plan_payload
  from public.wedding_plans where owner_id = plan_owner for update;
  if plan_version is null or plan_version is distinct from expected_version then
    raise exception 'The guest list has changed' using errcode = '40001';
  end if;

  attendance := case when response.attending then 'Tham dự' else 'Từ chối' end;
  companion_line := 'RSVP thiệp · Đi cùng: ' || greatest(0, response.guest_count - 1);
  if guest_id is null then
    matched_name := pg_catalog.btrim(new_guest_name);
    if matched_name is null or matched_name !~ '[^[:space:]]'
      or pg_catalog.char_length(matched_name) > 80
      or new_guest_side is null or new_guest_side not in ('Nhà trai', 'Nhà gái') then
      raise exception 'Invalid new guest' using errcode = '22023';
    end if;

    next_id := pg_catalog.jsonb_array_length(plan_payload -> 'guests') + 1;
    loop
      guest_id := 'K' || pg_catalog.lpad(next_id::text, greatest(3, pg_catalog.length(next_id::text)), '0');
      exit when not exists (
        select 1 from pg_catalog.jsonb_array_elements(plan_payload -> 'guests') as entries(item)
        where pg_catalog.btrim(item ->> 'id') = guest_id
      );
      next_id := next_id + 1;
    end loop;

    notes := case when response.note = '' then companion_line
      else 'Ghi chú từ thiệp · ' || response.note || E'\n' || companion_line end;
    guest := pg_catalog.jsonb_build_object(
      'id', guest_id, 'name', matched_name, 'side', new_guest_side, 'group', '',
      'age', null, 'party', '', 'invite', 'Đã mời', 'rsvp', attendance,
      'table', null, 'seat', null, 'needs', '', 'notes', notes
    );
    plan_payload := pg_catalog.jsonb_set(plan_payload, array['guests'], (plan_payload -> 'guests') || guest);
  else
    select item, (position - 1)::integer into guest, guest_position
    from pg_catalog.jsonb_array_elements(plan_payload -> 'guests') with ordinality as entries(item, position)
    where item ->> 'id' = guest_id;
    if not found then
      raise exception 'Guest no longer exists' using errcode = '40001';
    end if;
    matched_name := guest ->> 'name';
    notes := guest ->> 'notes';
    notes := case
      when notes = '' then companion_line
      when pg_catalog.regexp_match(notes, companion_pattern, 'n') is not null
        then pg_catalog.regexp_replace(notes, companion_pattern, companion_line, 'n')
      else notes || E'\n' || companion_line end;
    guest := guest || pg_catalog.jsonb_build_object('rsvp', attendance, 'notes', notes);
    plan_payload := pg_catalog.jsonb_set(plan_payload, array['guests', guest_position::text], guest);
  end if;

  if wedding_private.write_page('full', expected_version, plan_payload) = 0 then
    raise exception 'The guest list has changed' using errcode = '40001';
  end if;

  update public.wedding_rsvps set linked_guest_id = guest_id, linked_guest_name = matched_name
  where id = response_id;
  return pg_catalog.jsonb_build_object('linked_guest_id', guest_id, 'linked_guest_name', matched_name);
end;
$function$;

revoke all on function public.wedding_invitation_link_rsvp(uuid, integer, text, text, text)
  from public, anon, authenticated, service_role;
grant execute on function public.wedding_invitation_link_rsvp(uuid, integer, text, text, text) to authenticated;

commit;
