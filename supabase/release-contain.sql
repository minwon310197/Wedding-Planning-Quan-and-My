-- Emergency containment after 003–005 only. DBA review and approval required.
-- Stops new API calls without restoring former grants or deleting any data.
begin;
set local lock_timeout = '5s';
revoke execute on function
  public.wedding_access(), public.wedding_admin(),
  public.wedding_set_member(uuid,text,boolean), public.wedding_set_pages(text,text[]),
  public.wedding_read(text), public.wedding_write(text,integer,jsonb),
  wedding_private.wedding_access(), wedding_private.wedding_admin(),
  wedding_private.wedding_set_member(uuid,text,boolean), wedding_private.wedding_set_pages(text,text[]),
  wedding_private.read_page(text), wedding_private.write_page(text,integer,jsonb)
from public, anon, authenticated, service_role;
revoke usage on schema wedding_private from anon;
notify pgrst, 'reload schema';
commit;
