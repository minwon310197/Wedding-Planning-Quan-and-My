begin;

-- Storage checks the object's metadata before serving an authenticated GET.
-- Keep both steps private and leave listing and writes disabled.
alter policy prewedding_download on storage.objects to authenticated
using (
  bucket_id = 'prewedding-reviews'
  and (select wedding_private.prewedding_reader())
  and (
    storage.allow_only_operation('object.get_authenticated_info')
    or storage.allow_only_operation('object.get_authenticated')
  )
);

commit;
