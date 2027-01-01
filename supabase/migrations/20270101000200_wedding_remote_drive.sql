begin;

create function public.wedding_remote_drive_access(operation text, asset_path text default null, device_secret text default null)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select case
    when operation = 'browse' then coalesce(wedding_private.prewedding_reader(), false)
    when operation = 'play' and asset_path ~
      '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[.]drive$'
    then exists (
      select from wedding_private.remote_library l
      cross join lateral jsonb_array_elements(l.library -> 'assets') a
      where a ->> 'path' = asset_path and a ->> 'type' in ('image','video')
    ) and (
      coalesce(wedding_private.prewedding_reader(), false) or exists (
        select from wedding_private.remote_devices d
        where d.secret_hash = wedding_private.remote_secret_hash(device_secret)
      )
    )
    else false
  end;
$$;
revoke all on function public.wedding_remote_drive_access(text,text,text) from public, anon, authenticated, service_role;
grant execute on function public.wedding_remote_drive_access(text,text,text) to anon, authenticated;

commit;
