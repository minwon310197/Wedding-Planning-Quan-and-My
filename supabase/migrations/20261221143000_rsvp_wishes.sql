begin;

-- RSVP and Wishes storage for thiep-cuoi.html.
-- Public visitors (anon) can only insert RSVPs, insert unapproved wishes,
-- and read approved wishes. Active Admins (root owner or active admin member)
-- hold full read/update/delete access via RLS policies.

create function wedding_private.is_active_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (auth.jwt() -> 'is_anonymous') is not distinct from 'false'::jsonb
  and exists (
    select 1
    from auth.users as account cross join wedding_private.settings as settings
    where account.id = auth.uid()
      and account.is_anonymous is false
      and account.email_confirmed_at is not null
      and pg_catalog.btrim(account.email) <> ''
      and account.deleted_at is null
      and (account.banned_until is null or account.banned_until <= pg_catalog.statement_timestamp())
      and (account.id = settings.owner_id or exists (
        select 1 from wedding_private.members as member
        where member.user_id = account.id and member.role = 'admin' and member.active
      ))
  );
$$;

create function wedding_private.invitation_accepting_submissions()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select state.enabled
    from wedding_private.invitation_state as state
    where state.singleton
  ), false) or wedding_private.is_active_admin();
$$;

revoke all on function
  wedding_private.is_active_admin(),
  wedding_private.invitation_accepting_submissions()
from public, anon, authenticated, service_role;
grant execute on function
  wedding_private.is_active_admin(),
  wedding_private.invitation_accepting_submissions()
to anon, authenticated;

-- ---------- RSVP ----------
create table public.wedding_rsvps (
  id uuid primary key default gen_random_uuid(),
  guest_name text not null check (pg_catalog.char_length(pg_catalog.btrim(guest_name)) between 1 and 80),
  attending boolean not null,
  guest_count integer not null default 1 check (
    (attending = true and guest_count between 1 and 10)
    or (attending = false and guest_count = 0)
  ),
  side text not null check (side in ('groom', 'bride')),
  note text not null default '' check (pg_catalog.char_length(note) <= 300),
  invited_as text not null default '' check (pg_catalog.char_length(invited_as) <= 60),
  created_at timestamptz not null default pg_catalog.now()
);

create index wedding_rsvps_created_at_idx on public.wedding_rsvps (created_at desc);

alter table public.wedding_rsvps enable row level security;
revoke all on table public.wedding_rsvps from public, anon, authenticated, service_role;
grant insert (guest_name, attending, guest_count, side, note, invited_as) on table public.wedding_rsvps to anon, authenticated;
grant select, update, delete on table public.wedding_rsvps to authenticated;

create policy wedding_rsvps_public_insert on public.wedding_rsvps
  for insert to anon, authenticated
  with check (wedding_private.invitation_accepting_submissions());

create policy wedding_rsvps_admin_select on public.wedding_rsvps
  for select to authenticated
  using (wedding_private.is_active_admin());

create policy wedding_rsvps_admin_update on public.wedding_rsvps
  for update to authenticated
  using (wedding_private.is_active_admin())
  with check (wedding_private.is_active_admin());

create policy wedding_rsvps_admin_delete on public.wedding_rsvps
  for delete to authenticated
  using (wedding_private.is_active_admin());

-- ---------- Wishes (Guestbook) ----------
create table public.wedding_wishes (
  id uuid primary key default gen_random_uuid(),
  sender_name text not null check (pg_catalog.char_length(pg_catalog.btrim(sender_name)) between 1 and 60),
  message text not null check (pg_catalog.char_length(pg_catalog.btrim(message)) between 1 and 500),
  is_approved boolean not null default false,
  approved_at timestamptz,
  created_at timestamptz not null default pg_catalog.now()
);

create index wedding_wishes_approved_created_idx on public.wedding_wishes (is_approved, created_at desc);
create index wedding_wishes_created_at_idx on public.wedding_wishes (created_at desc);

create function wedding_private.sync_wish_approval()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.is_approved is not true then
      new.approved_at := null;
    else
      new.approved_at := coalesce(new.approved_at, pg_catalog.now());
    end if;
  elsif tg_op = 'UPDATE' then
    if new.is_approved = true and old.is_approved is distinct from true then
      new.approved_at := coalesce(new.approved_at, pg_catalog.now());
    elsif new.is_approved = false then
      new.approved_at := null;
    end if;
  end if;
  return new;
end;
$$;

revoke all on function wedding_private.sync_wish_approval()
from public, anon, authenticated, service_role;

create trigger wedding_wishes_sync_approval
before insert or update on public.wedding_wishes
for each row execute function wedding_private.sync_wish_approval();

alter table public.wedding_wishes enable row level security;
revoke all on table public.wedding_wishes from public, anon, authenticated, service_role;
grant select on public.wedding_wishes to anon, authenticated;
grant insert (sender_name, message, is_approved) on public.wedding_wishes to anon, authenticated;
grant update (is_approved, approved_at), delete on public.wedding_wishes to authenticated;

create policy wedding_wishes_public_select on public.wedding_wishes
  for select to anon, authenticated
  using (is_approved = true);

create policy wedding_wishes_admin_select on public.wedding_wishes
  for select to authenticated
  using (wedding_private.is_active_admin());

create policy wedding_wishes_public_insert on public.wedding_wishes
  for insert to anon, authenticated
  with check (
    is_approved = false
    and approved_at is null
    and wedding_private.invitation_accepting_submissions()
  );

create policy wedding_wishes_admin_update on public.wedding_wishes
  for update to authenticated
  using (wedding_private.is_active_admin())
  with check (wedding_private.is_active_admin());

create policy wedding_wishes_admin_delete on public.wedding_wishes
  for delete to authenticated
  using (wedding_private.is_active_admin());

notify pgrst, 'reload schema';
commit;
