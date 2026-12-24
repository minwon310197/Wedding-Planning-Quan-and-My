begin;

create or replace function wedding_private.invitation_validate(payload jsonb, publishing boolean)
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
    if field in ('sample', 'hidden', 'story', 'album', 'timeline', 'websiteFields') then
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

  -- A publication only overrides selected text fields on the existing website.
  -- Legacy payloads omit websiteFields and keep the bundled content in place.
  if payload ? 'websiteFields' then
    if pg_catalog.jsonb_typeof(payload -> 'websiteFields') is distinct from 'array' then
      raise exception 'Invalid website field selection' using errcode = '22023';
    end if;
    if exists (
      select from pg_catalog.jsonb_array_elements(payload -> 'websiteFields') as selected(value)
      where value not in ('"greeting"', '"thanks"', '"groomBio"', '"brideBio"')
    ) or exists (
      select from pg_catalog.jsonb_array_elements(payload -> 'websiteFields') as selected(value)
      group by value having count(*) > 1
    ) then
      raise exception 'Invalid website field selection' using errcode = '22023';
    end if;
    if publishing and exists (
      select from pg_catalog.jsonb_array_elements_text(payload -> 'websiteFields') as selected(key)
      where payload -> 'sample' is distinct from 'false'::jsonb
        or coalesce(payload ->> key, '') !~ '[^[:space:]]'
        or coalesce(payload -> 'hidden', '[]'::jsonb) ?
          (case when key in ('groomBio', 'brideBio') then 'couple' else key end)
    ) then
      raise exception 'Website overrides require visible text in an official publication' using errcode = '22023';
    end if;
  end if;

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

commit;
