create table wedding_private.workbook (
  owner_id uuid primary key references auth.users(id) on delete restrict,
  sheets jsonb not null check (jsonb_typeof(sheets) = 'array')
);
alter table wedding_private.workbook enable row level security;
revoke all on wedding_private.workbook from public, anon, authenticated;

create function wedding_private.read_workbook() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  root_id uuid := wedding_private.require_page('full', false);
begin
  return coalesce((select sheets from wedding_private.workbook where owner_id = root_id), '[]'::jsonb);
end;
$$;

create function public.wedding_workbook() returns jsonb
language sql security invoker set search_path = '' as $$
  select wedding_private.read_workbook();
$$;
revoke all on function wedding_private.read_workbook(), public.wedding_workbook() from public, anon, authenticated;
grant execute on function wedding_private.read_workbook(), public.wedding_workbook() to authenticated;
notify pgrst, 'reload schema';
