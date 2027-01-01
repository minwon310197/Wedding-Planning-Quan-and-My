begin;

create table wedding_private.remote_devices (
  id uuid primary key default gen_random_uuid(),
  secret_hash bytea not null unique,
  name text not null check (char_length(name) between 1 and 100),
  kind text not null check (kind in ('display', 'operator')),
  group_name text not null check (char_length(group_name) <= 100),
  audio boolean not null default false,
  state jsonb not null default '{"rev":0}',
  status jsonb,
  seen timestamptz
);

create table wedding_private.remote_library (
  id boolean primary key default true check (id),
  version bigint not null default 0,
  library jsonb not null default '{"assets":[],"lists":[],"background":null}'
);
insert into wedding_private.remote_library default values;

alter table wedding_private.remote_devices enable row level security;
alter table wedding_private.remote_library enable row level security;
revoke all on wedding_private.remote_devices, wedding_private.remote_library
  from public, anon, authenticated, service_role;

-- Realtime exposes only a counter. Device state stays behind the RPC.
create table public.wedding_remote_signal (
  id smallint primary key default 1 check (id = 1),
  version bigint not null default 0
);
insert into public.wedding_remote_signal default values;
alter table public.wedding_remote_signal enable row level security;
revoke all on public.wedding_remote_signal from public, anon, authenticated, service_role;
grant select on public.wedding_remote_signal to anon, authenticated;
create policy wedding_remote_signal_read on public.wedding_remote_signal
  for select to anon, authenticated using (true);

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime' and not puballtables) then
    alter publication supabase_realtime add table public.wedding_remote_signal;
  end if;
end;
$$;

create function wedding_private.remote_secret_hash(secret text) returns bytea
language sql immutable strict set search_path = ''
as $$
  select case when secret ~ '^[0-9a-f]{64}$'
    then pg_catalog.sha256(pg_catalog.convert_to(secret, 'UTF8'))
  end;
$$;

create function wedding_private.remote_channel_allowed(channel jsonb, assets jsonb, channel_kind text)
returns boolean
language plpgsql immutable set search_path = ''
as $$
begin
  if channel is null or channel = 'null'::jsonb then
    return true;
  end if;
  if jsonb_typeof(channel) <> 'object' or jsonb_typeof(channel -> 'items') is distinct from 'array' then
    return false;
  end if;
  if exists (
    select 1 from jsonb_array_elements(channel -> 'items') as item
    where not exists (
      select 1 from jsonb_array_elements(assets) as approved
      where item ->> 'id' = approved ->> 'id'
        and item ->> 'type' = approved ->> 'type'
        and coalesce(item ->> 'path','') = coalesce(approved ->> 'path','')
        and coalesce(item ->> 'url','') = coalesce(approved ->> 'url','')
        and (channel_kind = 'music') = (approved ->> 'type' = 'music')
    )
  ) then
    return false;
  end if;
  if jsonb_typeof(channel -> 'fallback') = 'object'
    and nullif(channel -> 'fallback' -> 'fallback', 'null'::jsonb) is not null then
    return false;
  end if;
  return wedding_private.remote_channel_allowed(channel -> 'fallback', assets, channel_kind);
end;
$$;

revoke all on function wedding_private.remote_secret_hash(text),
  wedding_private.remote_channel_allowed(jsonb,jsonb,text)
  from public, anon, authenticated, service_role;

create function public.wedding_remote(op text, args jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  device wedding_private.remote_devices%rowtype;
  saved wedding_private.remote_library%rowtype;
  is_admin boolean := coalesce(wedding_private.prewedding_reader(), false);
  caller_secret text := args ->> 'secret';
  current_ms bigint;
  device_name text := pg_catalog.btrim(args ->> 'name');
  device_kind text := args ->> 'kind';
  device_group text := pg_catalog.btrim(coalesce(args ->> 'group',''));
  device_audio boolean;
  target_ids uuid[];
  target_count integer := 0;
  patch jsonb := args -> 'patch';
  result jsonb;
begin
  if jsonb_typeof(args) is distinct from 'object' then
    raise exception using errcode = '22023', message = 'Invalid remote arguments';
  end if;
  current_ms := (extract(epoch from clock_timestamp()) * 1000)::bigint;

  if op = 'poll' then
    if args ? 'status' and (
      jsonb_typeof(args -> 'status') not in ('object','null')
      or octet_length((args -> 'status')::text) > 8192
    ) then
      raise exception using errcode = '22023', message = 'Invalid remote device status';
    end if;
    update wedding_private.remote_devices as d
    set seen = clock_timestamp(),
        status = case when args ? 'status' then nullif(args -> 'status', 'null'::jsonb) else d.status end
    where d.kind = 'display' and d.secret_hash = wedding_private.remote_secret_hash(caller_secret)
    returning * into device;
    if not found then
      raise exception using errcode = 'PT403', message = 'Remote display access denied';
    end if;
    result := jsonb_build_object('state', case when device.state -> 'rev' is distinct from args -> 'rev'
      then device.state end, 'now', current_ms, 'audio', device.audio,
      'name', device.name, 'id', device.id);
    if device.state ? 'prepare' and device.state -> 'prepare' is distinct from args -> 'prepare' then
      select * into strict saved from wedding_private.remote_library where id;
      result := result || jsonb_build_object('assets', saved.library -> 'assets');
    end if;
    return result;
  end if;

  if not is_admin then
    if op in ('list','send','prepare') then
      select d.* into device from wedding_private.remote_devices as d
      where d.kind = 'operator' and d.secret_hash = wedding_private.remote_secret_hash(caller_secret)
      for key share;
    end if;
    if device.id is null then
      raise exception using errcode = 'PT403', message = 'Remote control access denied';
    end if;
  end if;

  if op = 'list' then
    select * into strict saved from wedding_private.remote_library where id;
    select jsonb_build_object(
      'devices', coalesce(jsonb_agg(jsonb_build_object(
        'id', d.id, 'name', d.name, 'kind', d.kind, 'group', d.group_name,
        'audio', d.audio, 'state', case when d.state -> 'rev' is distinct from args -> 'known' -> (d.id::text)
          then d.state end, 'status', d.status,
        'seen', (extract(epoch from d.seen) * 1000)::bigint
      ) order by d.name, d.id), '[]'::jsonb),
      'version', saved.version, 'now', current_ms
    ) into result
    from wedding_private.remote_devices as d
    where is_admin or d.kind = 'display';
    if to_jsonb(saved.version) is distinct from args -> 'version' then
      result := result || jsonb_build_object('library', saved.library);
    end if;
    return result;
  end if;

  if op in ('provision','edit') then
    if args ? 'audio' and jsonb_typeof(args -> 'audio') <> 'boolean' then
      raise exception using errcode = '22023', message = 'Invalid remote audio setting';
    end if;
    device_audio := (args ->> 'audio')::boolean;
    if length(device_group) > 100 or (args ? 'name' and
      (device_name is null or length(device_name) not between 1 and 100)) then
      raise exception using errcode = '22023', message = 'Invalid remote device details';
    end if;
    if op = 'provision' then
      if device_name is null or device_kind is null or device_kind not in ('display','operator') then
        raise exception using errcode = '22023', message = 'Invalid remote device details';
      end if;
      caller_secret := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
      insert into wedding_private.remote_devices (name, kind, group_name, audio, secret_hash)
      values (device_name, device_kind, device_group, coalesce(device_audio, false),
        wedding_private.remote_secret_hash(caller_secret))
      returning * into device;
      return jsonb_build_object('id', device.id, 'secret', caller_secret);
    end if;
    update wedding_private.remote_devices as d
    set name = coalesce(device_name, d.name),
        group_name = case when args ? 'group' then device_group else d.group_name end,
        audio = coalesce(device_audio, d.audio)
    where d.id = (args ->> 'id')::uuid;
    if not found then
      raise exception using errcode = 'PT404', message = 'Remote device not found';
    end if;
    return '{"ok":true}'::jsonb;
  end if;

  if op = 'revoke' then
    delete from wedding_private.remote_devices where id = (args ->> 'id')::uuid;
    if not found then
      raise exception using errcode = 'PT404', message = 'Remote device not found';
    end if;
    return '{"ok":true}'::jsonb;
  end if;

  if op = 'save' then
    if jsonb_typeof(args -> 'library') is distinct from 'object'
      or jsonb_typeof(args -> 'library' -> 'assets') is distinct from 'array'
      or jsonb_typeof(args -> 'library' -> 'lists') is distinct from 'array'
      or octet_length((args -> 'library')::text) > 1048576 then
      raise exception using errcode = '22023', message = 'Invalid remote library';
    end if;
    if exists (
      select 1 from jsonb_array_elements(args -> 'library' -> 'assets') as a
      where coalesce(a ->> 'id','') = ''
        or coalesce(a ->> 'type','') not in ('image','music','video')
        or not coalesce(
          (coalesce(a ->> 'path','') ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}[.][a-z0-9]{1,10}$'
              and coalesce(a ->> 'url','') = '')
          or (coalesce(a ->> 'path','') = '' and a ->> 'url' like './assets/%'
              and a ->> 'url' !~ '(^|/)[.][.](/|$)|[[:cntrl:]?#%\\]'), false)
    ) or exists (
      select 1 from jsonb_array_elements(args -> 'library' -> 'assets') as a
      group by a ->> 'id' having count(*) > 1
    ) then
      raise exception using errcode = '22023', message = 'Invalid remote library asset';
    end if;
    update wedding_private.remote_library as l
    set library = args -> 'library', version = l.version + 1
    where l.id and to_jsonb(l.version) = args -> 'version'
    returning l.* into saved;
    if not found then
      raise exception using errcode = 'PT409', message = 'Remote library revision changed';
    end if;
    -- A saved playlist must remain playable after a receiver reconnects.
    if exists (
      select 1 from wedding_private.remote_devices d where d.kind = 'display' and (
        not wedding_private.remote_channel_allowed(d.state -> 'visual', saved.library -> 'assets', 'visual')
        or not wedding_private.remote_channel_allowed(d.state -> 'music', saved.library -> 'assets', 'music')
      )
    ) then
      raise exception using errcode = 'PT422', message = 'Remote asset still in use';
    end if;
    return jsonb_build_object('version', saved.version);
  end if;

  if op in ('send','prepare') then
    if jsonb_typeof(args -> 'ids') is distinct from 'array' then
      raise exception using errcode = '22023', message = 'Invalid remote target list';
    end if;
    select array_agg(distinct value::uuid) into target_ids
    from jsonb_array_elements_text(args -> 'ids') as targets(value);
    if coalesce(cardinality(target_ids),0) not between 1 and 100 or array_position(target_ids,null) is not null then
      raise exception using errcode = '22023', message = 'Invalid remote target list';
    end if;
    if op = 'send' then
      if jsonb_typeof(args -> 'revisions') is distinct from 'object'
        or jsonb_typeof(patch) is distinct from 'object'
        or octet_length(patch::text) > 262144 then
        raise exception using errcode = '22023', message = 'Invalid remote command';
      end if;
      if (patch - 'visual' - 'music') <> '{}'::jsonb then
        raise exception using errcode = '22023', message = 'Invalid remote channel';
      end if;
      select * into strict saved from wedding_private.remote_library where id for share;
      if not wedding_private.remote_channel_allowed(patch -> 'visual', saved.library -> 'assets', 'visual')
        or not wedding_private.remote_channel_allowed(patch -> 'music', saved.library -> 'assets', 'music') then
        raise exception using errcode = '22023', message = 'Remote command contains an unapproved asset';
      end if;
    end if;

    -- Lock targets in order and validate every revision before updating any target.
    for device in
      select d.* from wedding_private.remote_devices as d
      where d.id = any(target_ids) and d.kind = 'display'
      order by d.id for update
    loop
      target_count := target_count + 1;
      if op = 'send' and args -> 'revisions' -> (device.id::text) is distinct from device.state -> 'rev' then
        raise exception using errcode = 'PT409', message = 'Remote display revision changed';
      end if;
    end loop;
    if target_count <> cardinality(target_ids) then
      raise exception using errcode = 'PT404', message = 'Remote display not found';
    end if;
    update wedding_private.remote_devices as d
    set state = d.state ||
      case when op = 'prepare' then jsonb_build_object(
        'prepare', greatest(current_ms, coalesce((d.state ->> 'prepare')::bigint + 1, current_ms))
      ) else patch end ||
      jsonb_build_object('rev', (d.state ->> 'rev')::bigint + 1)
    where d.id = any(target_ids);
    update public.wedding_remote_signal set version = version + 1 where id = 1;
    return '{"ok":true}'::jsonb;
  end if;

  raise exception using errcode = '22023', message = 'Unknown remote operation';
end;
$$;

revoke all on function public.wedding_remote(text,jsonb) from public, anon, authenticated, service_role;
grant execute on function public.wedding_remote(text,jsonb) to anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('wedding-remote', 'wedding-remote', false, 52428800,
  array['image/jpeg','image/png','image/webp','image/gif','image/avif',
        'audio/mpeg','audio/mp4','audio/m4a','audio/x-m4a','audio/wav','audio/wave','audio/x-wav',
        'audio/ogg','audio/aac','audio/x-aac','audio/webm','audio/flac','audio/x-flac',
        'video/mp4','video/m4v','video/x-m4v','video/webm','video/quicktime']);

create function wedding_private.remote_storage_reader() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from wedding_private.remote_devices as d
    where d.secret_hash = wedding_private.remote_secret_hash(
      nullif(pg_catalog.current_setting('request.headers', true), '')::jsonb ->> 'x-remote-secret'
    )
  );
$$;
revoke all on function wedding_private.remote_storage_reader() from public, anon, authenticated, service_role;
grant execute on function wedding_private.remote_storage_reader() to anon, authenticated;

create policy wedding_remote_admin_read on storage.objects for select to authenticated
using (bucket_id = 'wedding-remote' and (select wedding_private.prewedding_reader()));

create policy wedding_remote_device_download on storage.objects for select to anon, authenticated
using (
  bucket_id = 'wedding-remote'
  and (storage.allow_only_operation('object.get_authenticated_info')
       or storage.allow_only_operation('object.get_authenticated'))
  and (select wedding_private.remote_storage_reader())
);

create policy wedding_remote_admin_upload on storage.objects for insert to authenticated
with check (bucket_id = 'wedding-remote' and (select wedding_private.prewedding_reader()));

create policy wedding_remote_admin_delete on storage.objects for delete to authenticated
using (bucket_id = 'wedding-remote' and (select wedding_private.prewedding_reader()));

commit;
