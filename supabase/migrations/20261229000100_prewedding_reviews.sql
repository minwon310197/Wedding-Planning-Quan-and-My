begin;

-- The review archive is separate from published invitation media.
create function wedding_private.prewedding_reader() returns boolean
language sql stable security definer set search_path = ''
as $$
  select wedding_private.has_permission('admin') and (
    exists (select 1 from wedding_private.settings where owner_id = auth.uid())
    or exists (select 1 from wedding_private.members
               where user_id = auth.uid() and active and role = 'admin')
  );
$$;
revoke all on function wedding_private.prewedding_reader() from public, anon, authenticated;
grant execute on function wedding_private.prewedding_reader() to authenticated;

create policy prewedding_download on storage.objects for select to authenticated
using (bucket_id = 'prewedding-reviews'
       and storage.allow_only_operation('object.get_authenticated')
       and (select wedding_private.prewedding_reader()));

commit;
