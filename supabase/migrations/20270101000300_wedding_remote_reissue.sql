begin;

-- Keep the display identity and playback state. Only the new bearer can poll.
create function public.wedding_remote_reissue(device_id uuid) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if not coalesce(wedding_private.prewedding_reader(), false) then
    raise exception using errcode = 'PT403', message = 'Admin required';
  end if;
  update wedding_private.remote_devices
    set secret_hash = wedding_private.remote_secret_hash(token), seen = null, status = null
    where id = device_id;
  if not found then
    raise exception using errcode = 'PT409', message = 'Device removed';
  end if;
  return jsonb_build_object('id', device_id, 'secret', token);
end
$$;
revoke all on function public.wedding_remote_reissue(uuid) from public, anon, authenticated, service_role;
grant execute on function public.wedding_remote_reissue(uuid) to authenticated;
-- Validate the current tab's saved link without returning a device credential.
create function public.wedding_remote_check_link(device_id uuid, candidate text) returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(wedding_private.prewedding_reader(), false) and exists (
    select 1 from wedding_private.remote_devices d
    where d.id = device_id and d.secret_hash = wedding_private.remote_secret_hash(candidate)
  )
$$;
revoke all on function public.wedding_remote_check_link(uuid,text) from public, anon, authenticated, service_role;
grant execute on function public.wedding_remote_check_link(uuid,text) to authenticated;
commit;
