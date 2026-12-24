begin;

create or replace function wedding_private.invitation_media(payload jsonb)
returns setof text
language sql immutable strict
set search_path = ''
as $$
  select payload ->> field
  from pg_catalog.unnest(array['cover','groomPhoto','bridePhoto','venuePhoto','endPhoto','groomQR','brideQR']) as field
  union
  select item ->> 'image'
  from pg_catalog.jsonb_array_elements(coalesce(payload -> 'story', '[]')) as item
  where item ->> 'image' !~ '^site:(pre|eng)-[0-9]{2}$'
  union
  select item
  from pg_catalog.jsonb_array_elements_text(coalesce(payload -> 'album', '[]')) as item
  where item !~ '^site:(pre|eng)-[0-9]{2}$';
$$;

create or replace function wedding_private.invitation_validate(payload jsonb, publishing boolean)
returns void
language plpgsql
set search_path = ''
as $$
declare
  field text;
  item jsonb;
  previous_time text;
  layout jsonb := payload -> 'website';
  visible_count integer := 0;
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
    if field in ('sample', 'hidden', 'story', 'album', 'timeline', 'websiteFields', 'albumSettings', 'website') then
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

  if layout is not null then
    if pg_catalog.jsonb_typeof(layout) is distinct from 'array' then
      raise exception 'Invalid invitation section layout' using errcode = '22023';
    end if;
    if pg_catalog.jsonb_array_length(layout) <> 12 or (
      select count(distinct section ->> 'id') from pg_catalog.jsonb_array_elements(layout) as section
    ) <> 12 then
      raise exception 'Invitation layout must contain every section once' using errcode = '22023';
    end if;
    for item in select value from pg_catalog.jsonb_array_elements(layout) loop
      if pg_catalog.jsonb_typeof(item) is distinct from 'object'
        or item - array['id','title','visible','fields'] <> '{}'::jsonb
        or coalesce(item ->> 'id', '') not in (
          'cover','greeting','couple','date','event','rsvp','gift','wishes','story','film','album','thanks'
        )
        or pg_catalog.jsonb_typeof(item -> 'visible') is distinct from 'boolean'
        or pg_catalog.jsonb_typeof(item -> 'title') is distinct from 'string'
        or pg_catalog.char_length(item ->> 'title') > 160
        or pg_catalog.jsonb_typeof(item -> 'fields') is distinct from 'object' then
        raise exception 'Invalid invitation section' using errcode = '22023';
      end if;
      if exists (
        select from pg_catalog.jsonb_each(item -> 'fields') as entry
        where pg_catalog.jsonb_typeof(entry.value) <> 'string'
          or pg_catalog.char_length(entry.value #>> '{}') > 1700
          or entry.key not in (
            'eyebrow','countdown','startTime','endTime','lunar','venueName','floor','agendaTitle','dressTitle','dressNote',
            'dressColors','mapEmbed','intro','pending','groomAccount','groomHolder','brideAccount','brideHolder',
            'empty','name','url','caption','photosTitle','envelopeTitle','envelopeLine','envelopeHint',
            'showCalendar','showCountdown','showVenue','showTimeline'
          )
          or (entry.key in ('showCalendar','showCountdown','showVenue','showTimeline') and
            entry.value #>> '{}' not in ('yes','no'))
      ) then
        raise exception 'Invalid invitation section content' using errcode = '22023';
      end if;
      if item -> 'visible' = 'true'::jsonb then visible_count := visible_count + 1; end if;
    end loop;
    if publishing and (visible_count = 0 or payload -> 'sample' is distinct from 'false'::jsonb) then
      raise exception 'The official layout requires at least one visible section' using errcode = '22023';
    end if;
  end if;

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
      or (album_entry #>> '{}' ~ '^site:' and album_entry #>> '{}' !~ '^site:(pre|eng)-[0-9]{2}$')
  ) or exists (
    select from wedding_private.invitation_media(payload) as path
    where path <> '' and path !~ '^sample:[0-8]$' and not wedding_private.invitation_object_name(path)
  ) then
    raise exception 'Invalid invitation image reference' using errcode = '22023';
  end if;

  if payload ? 'albumSettings' then
    item := payload -> 'albumSettings';
    if pg_catalog.jsonb_typeof(item) is distinct from 'object'
      or item - array['publish','layout','frames'] <> '{}'::jsonb
      or pg_catalog.jsonb_typeof(item -> 'publish') is distinct from 'boolean'
      or coalesce(item ->> 'layout', '') not in ('grid', 'strip')
      or pg_catalog.jsonb_typeof(item -> 'frames') is distinct from 'array' then
      raise exception 'Invalid invitation album settings' using errcode = '22023';
    end if;
    if pg_catalog.jsonb_array_length(item -> 'frames')
      <> pg_catalog.jsonb_array_length(coalesce(payload -> 'album', '[]')) then
      raise exception 'Album frame count must match the album' using errcode = '22023';
    end if;
    for item in select value from pg_catalog.jsonb_array_elements(item -> 'frames') loop
      if pg_catalog.jsonb_typeof(item) is distinct from 'object'
        or item - array['x','y','caption'] <> '{}'::jsonb
        or pg_catalog.jsonb_typeof(item -> 'caption') is distinct from 'string'
        or pg_catalog.char_length(item ->> 'caption') > 160
        or pg_catalog.jsonb_typeof(item -> 'x') is distinct from 'number'
        or pg_catalog.jsonb_typeof(item -> 'y') is distinct from 'number'
        or coalesce(item ->> 'x', '') !~ '^(100|[0-9]{1,2})$'
        or coalesce(item ->> 'y', '') !~ '^(100|[0-9]{1,2})$' then
        raise exception 'Invalid invitation album frame' using errcode = '22023';
      end if;
    end loop;
    if publishing and payload #> '{albumSettings,publish}' = 'true'::jsonb
      and (layout is null or exists (
        select from pg_catalog.jsonb_array_elements(layout) as section
        where section ->> 'id' = 'album' and section -> 'visible' = 'true'::jsonb
      )) and (
      payload -> 'sample' is distinct from 'false'::jsonb
      or (layout is null and coalesce(payload -> 'hidden', '[]') ? 'album')
      or pg_catalog.jsonb_array_length(coalesce(payload -> 'album', '[]')) = 0
      or exists (
        select from pg_catalog.jsonb_array_elements_text(payload -> 'album') as id
        where id = '' or id ~ '^sample:'
      )
    ) then
      raise exception 'The public album requires visible official photos' using errcode = '22023';
    end if;
  end if;

  for item in select value from pg_catalog.jsonb_array_elements(coalesce(payload -> 'timeline', '[]')) loop
    if pg_catalog.jsonb_typeof(item) <> 'object' then
      raise exception 'Invalid invitation schedule' using errcode = '22023';
    end if;
    if item - array['time','title','desc'] <> '{}'::jsonb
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

create or replace function wedding_private.invitation_public_payload(payload jsonb)
returns jsonb
language plpgsql immutable strict
set search_path = ''
as $$
declare
  hidden jsonb := coalesce(payload -> 'hidden', '[]');
  sections jsonb;
begin
  if payload = '{"schemaVersion":1,"mode":"sample","sample":"default"}'::jsonb then
    return payload;
  end if;

  if payload ? 'website' then
    select coalesce(pg_catalog.jsonb_agg(case value ->> 'id'
      when 'event' then 'venue' else value ->> 'id' end), '[]'::jsonb)
    into hidden
    from pg_catalog.jsonb_array_elements(payload -> 'website')
    where value -> 'visible' = 'false'::jsonb;

    if exists (
      select from pg_catalog.jsonb_array_elements(payload -> 'website')
      where value ->> 'id' = 'event' and value #>> '{fields,showVenue}' = 'no'
    ) then hidden := hidden || '"venue"'::jsonb; end if;

    select pg_catalog.jsonb_agg(
      case when value ->> 'id' = 'event' and value -> 'visible' = 'true'::jsonb and hidden ? 'venue'
        then value || pg_catalog.jsonb_build_object('fields', (value -> 'fields') - array['venueName','floor','mapEmbed'])
        when value -> 'visible' = 'true'::jsonb or value ->> 'id' = 'date'
        then value
        when value ->> 'id' = 'cover' then value || pg_catalog.jsonb_build_object(
          'title','', 'fields',pg_catalog.jsonb_strip_nulls(pg_catalog.jsonb_build_object(
            'envelopeTitle',value #> '{fields,envelopeTitle}', 'envelopeLine',value #> '{fields,envelopeLine}',
            'envelopeHint',value #> '{fields,envelopeHint}'
          )))
        else value || '{"title":"","fields":{}}'::jsonb end order by ordinal
    ) into sections
    from pg_catalog.jsonb_array_elements(payload -> 'website') with ordinality as section(value, ordinal);
    payload := pg_catalog.jsonb_set(payload, '{website}', sections);
  end if;

  -- A hidden section cannot disclose an image through the snapshot or its ACL.
  if hidden ? 'cover' then payload := payload || '{"cover":""}'; end if;
  if hidden ? 'greeting' then payload := payload || '{"greeting":"","groomFamily":"","brideFamily":""}'; end if;
  if hidden ? 'couple' then payload := payload || '{"groomBio":"","brideBio":"","groomPhoto":"","bridePhoto":""}'; end if;
  if hidden ? 'story' then payload := payload || '{"story":[]}'; end if;
  if hidden ? 'album' or (payload ? 'albumSettings' and
      payload #> '{albumSettings,publish}' is distinct from 'true'::jsonb) then
    payload := (payload - 'albumSettings') || '{"album":[]}';
  end if;
  if hidden ? 'venue' then payload := payload || '{"venue":"","address":"","map":"","venuePhoto":""}'; end if;
  if hidden ? 'thanks' then payload := payload || '{"thanks":"","endPhoto":""}'; end if;
  if hidden ? 'gift' or payload -> 'sample' = 'true'::jsonb then
    payload := payload || '{"groomQR":"","brideQR":"","groomBank":"","brideBank":""}';
  end if;
  -- Keep schedule and date shared across the calendar/countdown and event shortcuts.
  return payload;
end;
$$;

commit;
