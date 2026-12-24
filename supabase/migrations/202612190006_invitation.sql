begin;

create table wedding_private.invitation_publications (
  version integer primary key check (version > 0),
  payload jsonb not null,
  media text[] not null default '{}',
  published_at timestamptz not null default pg_catalog.now()
);

create table wedding_private.invitation_state (
  singleton boolean primary key default true check (singleton),
  enabled boolean not null default true,
  version integer not null check (version > 0),
  draft jsonb not null,
  published_version integer not null references wedding_private.invitation_publications (version),
  check (published_version <= version)
);

alter table wedding_private.invitation_publications enable row level security;
alter table wedding_private.invitation_state enable row level security;
revoke all on wedding_private.invitation_publications, wedding_private.invitation_state
  from public, anon, authenticated, service_role;

-- The bundled illustration resolves this explicit default in the web release.
-- No invitation setup is tied to any of the four planning page grants.
insert into wedding_private.invitation_publications (version, payload)
values (1, '{"schemaVersion":1,"mode":"sample","sample":"default"}');
insert into wedding_private.invitation_state (version, draft, published_version)
select version, payload, version from wedding_private.invitation_publications where version = 1;

create function wedding_private.invitation_object_name(path text)
returns boolean
language sql immutable strict
set search_path = ''
as $$
  select path ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$';
$$;

create function wedding_private.invitation_media(payload jsonb)
returns setof text
language sql immutable strict
set search_path = ''
as $$
  select payload ->> field
  from pg_catalog.unnest(array['cover','groomPhoto','bridePhoto','venuePhoto','endPhoto','groomQR','brideQR']) as field
  union
  select item ->> 'image'
  from pg_catalog.jsonb_array_elements(coalesce(payload -> 'story', '[]')) as item
  union
  select item
  from pg_catalog.jsonb_array_elements_text(coalesce(payload -> 'album', '[]')) as item;
$$;

create function wedding_private.invitation_validate(payload jsonb, publishing boolean)
returns void
language plpgsql
set search_path = ''
as $$
declare
  field text;
  item jsonb;
  previous_time text;
begin
  if pg_catalog.jsonb_typeof(payload) is distinct from 'object'
    or pg_catalog.octet_length(payload::text) > 131072 then
    raise exception 'Invalid invitation payload' using errcode = '22023';
  end if;
  if payload = '{"schemaVersion":1,"mode":"sample","sample":"default"}'::jsonb then
    return;
  end if;

  if pg_catalog.jsonb_typeof(payload -> 'sample') is distinct from 'boolean' then
    raise exception 'Invalid invitation mode' using errcode = '22023';
  end if;

  for field, item in select key, value from pg_catalog.jsonb_each(payload) loop
    if field in ('sample', 'hidden', 'story', 'album', 'timeline') then
      continue;
    end if;
    if field not in (
      'groom', 'bride', 'groomBio', 'brideBio', 'groomFamily', 'brideFamily',
      'greeting', 'thanks', 'date', 'lunar', 'venue', 'address', 'map', 'cover',
      'groomPhoto', 'bridePhoto', 'venuePhoto', 'endPhoto',
      'groomQR', 'brideQR', 'groomBank', 'brideBank'
    ) or pg_catalog.jsonb_typeof(item) <> 'string' then
      raise exception 'Invalid invitation field: %', field using errcode = '22023';
    end if;
  end loop;

  foreach field in array array['hidden', 'story', 'album', 'timeline'] loop
    if payload ? field and (pg_catalog.jsonb_typeof(payload -> field) is distinct from 'array') then
      raise exception 'Invalid invitation array: %', field using errcode = '22023';
    end if;
  end loop;

  for item in select value from pg_catalog.jsonb_array_elements(coalesce(payload -> 'hidden', '[]')) loop
    if item not in (
      '"cover"', '"greeting"', '"couple"', '"story"', '"album"', '"calendar"',
      '"countdown"', '"timeline"', '"venue"', '"gift"', '"thanks"'
    ) then
      raise exception 'Invalid hidden invitation section' using errcode = '22023';
    end if;
  end loop;

  for item in select value from pg_catalog.jsonb_array_elements(coalesce(payload -> 'story', '[]')) loop
    if pg_catalog.jsonb_typeof(item) <> 'object' then
      raise exception 'Invalid invitation story' using errcode = '22023';
    end if;
    if item - array['title', 'text', 'image'] <> '{}'::jsonb
      or exists (select from pg_catalog.jsonb_each(item) where pg_catalog.jsonb_typeof(value) <> 'string') then
      raise exception 'Invalid invitation story fields' using errcode = '22023';
    end if;
  end loop;

  if exists (
    select from pg_catalog.jsonb_array_elements(coalesce(payload -> 'album', '[]')) as album_entry
    where pg_catalog.jsonb_typeof(album_entry) <> 'string'
  ) or exists (
    select from wedding_private.invitation_media(payload) as path
    where path <> '' and path !~ '^sample:[0-8]$' and not wedding_private.invitation_object_name(path)
  ) then
    raise exception 'Invalid invitation image reference' using errcode = '22023';
  end if;

  for item in select value from pg_catalog.jsonb_array_elements(coalesce(payload -> 'timeline', '[]')) loop
    if pg_catalog.jsonb_typeof(item) <> 'object' then
      raise exception 'Invalid invitation schedule' using errcode = '22023';
    end if;
    if item - array['time','title'] <> '{}'::jsonb
      or exists (select from pg_catalog.jsonb_each(item) where pg_catalog.jsonb_typeof(value) <> 'string') then
      raise exception 'Invalid invitation schedule fields' using errcode = '22023';
    end if;
    if publishing and (
      coalesce(item ->> 'time', '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
      or pg_catalog.btrim(coalesce(item ->> 'title', '')) = ''
      or item ->> 'time' < previous_time
    ) then
      raise exception 'Invalid invitation schedule time or title' using errcode = '22023';
    end if;
    previous_time := item ->> 'time';
  end loop;

  if publishing then
    if pg_catalog.btrim(coalesce(payload ->> 'groom', '')) = ''
      or pg_catalog.btrim(coalesce(payload ->> 'bride', '')) = ''
      or coalesce(payload ->> 'date', '') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
      raise exception 'Invitation names and wedding date are required' using errcode = '22023';
    end if;
    perform (payload ->> 'date')::date;
    if coalesce(payload ->> 'map', '') <> '' and payload ->> 'map'
      !~ '^https://((www\.)?google\.[a-z.]+/maps([/?#]|$)|maps\.google\.[a-z.]+/|maps\.app\.goo\.gl/|goo\.gl/maps/)' then
      raise exception 'Invalid invitation map link' using errcode = '22023';
    end if;
  end if;
end;
$$;

create function wedding_private.invitation_public_payload(payload jsonb)
returns jsonb
language plpgsql immutable strict
set search_path = ''
as $$
declare
  hidden jsonb := coalesce(payload -> 'hidden', '[]');
begin
  if payload = '{"schemaVersion":1,"mode":"sample","sample":"default"}'::jsonb then
    return payload;
  end if;

  -- A hidden section cannot disclose an image through the snapshot or its ACL.
  if hidden ? 'cover' then payload := payload || '{"cover":""}'; end if;
  if hidden ? 'greeting' then payload := payload || '{"greeting":"","groomFamily":"","brideFamily":""}'; end if;
  if hidden ? 'couple' then payload := payload || '{"groomBio":"","brideBio":"","groomPhoto":"","bridePhoto":""}'; end if;
  if hidden ? 'story' then payload := payload || '{"story":[]}'; end if;
  if hidden ? 'album' then payload := payload || '{"album":[]}'; end if;
  if hidden ? 'venue' then payload := payload || '{"venue":"","address":"","map":"","venuePhoto":""}'; end if;
  if hidden ? 'thanks' then payload := payload || '{"thanks":"","endPhoto":""}'; end if;
  if hidden ? 'gift' or payload -> 'sample' = 'true'::jsonb then
    payload := payload || '{"groomQR":"","brideQR":"","groomBank":"","brideBank":""}';
  end if;
  -- Keep schedule and date shared across the calendar/countdown and event shortcuts.
  return payload;
end;
$$;

create function wedding_private.invitation_require_admin()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  access record;
begin
  select * into strict access from wedding_private.access_context();
  if access.owner_id is null or access.caller_role <> 'admin' or not access.is_active then
    raise exception 'Invitation changes require an active Admin' using errcode = '42501';
  end if;
end;
$$;

create function wedding_private.invitation_draft_result(state wedding_private.invitation_state)
returns jsonb
language sql stable
set search_path = ''
as $$
  select pg_catalog.jsonb_build_object(
    'enabled', state.enabled, 'version', state.version,
    'published_version', state.published_version, 'payload', state.draft
  );
$$;

create function public.wedding_invitation_read()
returns jsonb
language sql stable
security definer
set search_path = ''
as $$
  select pg_catalog.jsonb_build_object(
    'enabled', state.enabled,
    'version', case when state.enabled then publication.version end,
    'payload', case when state.enabled then publication.payload end
  )
  from wedding_private.invitation_state as state
  join wedding_private.invitation_publications as publication on publication.version = state.published_version;
$$;

create function public.wedding_invitation_draft()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform wedding_private.invitation_require_admin();
  return wedding_private.invitation_draft_result(
    (select state from wedding_private.invitation_state as state where singleton)
  );
end;
$$;

create function public.wedding_invitation_save(expected_version integer, payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  state wedding_private.invitation_state;
begin
  perform wedding_private.invitation_require_admin();
  perform wedding_private.invitation_validate(payload, false);
  update wedding_private.invitation_state
  set version = version + 1, draft = payload
  where singleton and version = expected_version
  returning * into state;
  if not found then
    raise exception 'The invitation draft has changed' using errcode = '40001';
  end if;
  return wedding_private.invitation_draft_result(state);
end;
$$;

create function public.wedding_invitation_publish(expected_version integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  state wedding_private.invitation_state;
  snapshot jsonb;
begin
  perform wedding_private.invitation_require_admin();
  select * into strict state from wedding_private.invitation_state where singleton for update;
  if state.version is distinct from expected_version then
    raise exception 'The invitation draft has changed' using errcode = '40001';
  end if;
  if state.published_version = state.version then
    return wedding_private.invitation_draft_result(state);
  end if;

  perform wedding_private.invitation_validate(state.draft, true);
  if exists (
    select from wedding_private.invitation_media(state.draft) as path
    where wedding_private.invitation_object_name(path)
    and not exists (
      select from storage.objects as object
      where object.bucket_id = 'wedding-invitation' and object.name = path
    )
  ) then
    raise exception 'An invitation image is missing from Storage' using errcode = '22023';
  end if;

  snapshot := wedding_private.invitation_public_payload(state.draft);
  insert into wedding_private.invitation_publications (version, payload, media)
  values (state.version, snapshot, array(
    select path from wedding_private.invitation_media(snapshot) as path
    where wedding_private.invitation_object_name(path)
  ));
  update wedding_private.invitation_state
  set published_version = state.version where singleton
  returning * into state;
  return wedding_private.invitation_draft_result(state);
end;
$$;

create function public.wedding_invitation_set_enabled(enabled boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform wedding_private.invitation_require_admin();
  update wedding_private.invitation_state
  set enabled = wedding_invitation_set_enabled.enabled where singleton;
  return enabled;
end;
$$;

revoke all on function
  wedding_private.invitation_object_name(text), wedding_private.invitation_media(jsonb),
  wedding_private.invitation_validate(jsonb, boolean), wedding_private.invitation_public_payload(jsonb),
  wedding_private.invitation_require_admin(),
  wedding_private.invitation_draft_result(wedding_private.invitation_state),
  public.wedding_invitation_read(), public.wedding_invitation_draft(),
  public.wedding_invitation_save(integer, jsonb), public.wedding_invitation_publish(integer),
  public.wedding_invitation_set_enabled(boolean)
from public, anon, authenticated, service_role;
grant execute on function public.wedding_invitation_read() to anon, authenticated;
grant execute on function
  public.wedding_invitation_draft(), public.wedding_invitation_save(integer, jsonb),
  public.wedding_invitation_publish(integer), public.wedding_invitation_set_enabled(boolean)
to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('wedding-invitation', 'wedding-invitation', false, 6291456, array['image/jpeg','image/png','image/webp']);

-- Storage authorization needs a side-effect-free Admin predicate. Keep the
-- account eligibility checks aligned with wedding_private.access_context().
create function wedding_private.invitation_storage_admin()
returns boolean
language sql stable
security definer
set search_path = ''
as $$
  select (auth.jwt() -> 'is_anonymous') is not distinct from 'false'::jsonb
  and exists (
    select
    from auth.users as account cross join wedding_private.settings as settings
    where account.id = auth.uid()
      and account.is_anonymous is false
      and account.email_confirmed_at is not null
      and pg_catalog.btrim(account.email) <> ''
      and account.deleted_at is null
      and (account.banned_until is null or account.banned_until <= pg_catalog.statement_timestamp())
      and (account.id = settings.owner_id or exists (
        select from wedding_private.members as member
        where member.user_id = account.id and member.role = 'admin' and member.active
      ))
  );
$$;

create function wedding_private.invitation_storage_published(path text)
returns boolean
language sql stable
security definer
set search_path = ''
as $$
  select exists (
    select from wedding_private.invitation_state as state
    join wedding_private.invitation_publications as publication on publication.version = state.published_version
    where state.enabled and path = any(publication.media)
  );
$$;

revoke all on function wedding_private.invitation_storage_admin(),
  wedding_private.invitation_storage_published(text) from public, anon, authenticated, service_role;
grant execute on function wedding_private.invitation_storage_admin(),
  wedding_private.invitation_storage_published(text) to anon, authenticated;
grant execute on function wedding_private.invitation_object_name(text) to authenticated;

-- Restrictive guards prevent any general-purpose policy for other buckets
-- from bypassing this bucket's rules. Signed links would outlive the switch.
create policy invitation_read_guard on storage.objects as restrictive for select
to anon, authenticated using (
  bucket_id <> 'wedding-invitation' or (
    storage.allow_only_operation('object.get_authenticated') and (
      wedding_private.invitation_storage_admin() or wedding_private.invitation_storage_published(name)
    )
  )
);
create policy invitation_download on storage.objects for select to anon, authenticated
using (bucket_id = 'wedding-invitation');

create policy invitation_insert_guard on storage.objects as restrictive for insert to authenticated
with check (
  bucket_id <> 'wedding-invitation' or (
    storage.allow_only_operation('object.upload')
    and wedding_private.invitation_storage_admin()
    and wedding_private.invitation_object_name(name)
  )
);
create policy invitation_upload on storage.objects for insert to authenticated
with check (bucket_id = 'wedding-invitation');
create policy invitation_anon_no_upload on storage.objects as restrictive for insert to anon
with check (bucket_id <> 'wedding-invitation');
create policy invitation_no_replace on storage.objects as restrictive for update to anon, authenticated
using (bucket_id <> 'wedding-invitation') with check (bucket_id <> 'wedding-invitation');
create policy invitation_no_delete on storage.objects as restrictive for delete to anon, authenticated
using (bucket_id <> 'wedding-invitation');

-- Keep the bucket private even when a project has a broader bucket policy.
create policy invitation_no_bucket_update on storage.buckets as restrictive for update to anon, authenticated
using (id <> 'wedding-invitation') with check (id <> 'wedding-invitation');
create policy invitation_no_bucket_delete on storage.buckets as restrictive for delete to anon, authenticated
using (id <> 'wedding-invitation');

notify pgrst, 'reload schema';
commit;
