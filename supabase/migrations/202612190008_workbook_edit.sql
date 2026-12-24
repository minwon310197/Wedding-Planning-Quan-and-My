alter table wedding_private.workbook add column version integer not null default 1;

create function wedding_private.editable_workbook() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  root_id uuid := wedding_private.require_page('full', false);
begin
  return (select jsonb_build_object('version', version, 'sheets', sheets)
          from wedding_private.workbook where owner_id = root_id);
end;
$$;

create function wedding_private.save_workbook(expected_version integer, new_sheets jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  root_id uuid := wedding_private.require_page('full', true);
  previous jsonb;
  sheet jsonb;
  idx integer := 0;
  next_version integer;
begin
  select sheets into previous from wedding_private.workbook
    where owner_id = root_id and version = expected_version for update;
  if not found then return null; end if;
  if jsonb_typeof(new_sheets) is distinct from 'array'
     or octet_length(new_sheets::text) > 1048576
     or jsonb_array_length(new_sheets) <> jsonb_array_length(previous) then
    raise exception 'Invalid workbook' using errcode = '22023';
  end if;
  for sheet in select value from jsonb_array_elements(new_sheets) loop
    if sheet->'title' is distinct from previous->idx->'title'
       or jsonb_typeof(sheet->'rows') is distinct from 'array'
       or jsonb_typeof(sheet->'rowNumbers') is distinct from 'array'
       or jsonb_array_length(sheet->'rows') > 2000
       or jsonb_array_length(sheet->'rows') <> jsonb_array_length(sheet->'rowNumbers')
       or exists (select from jsonb_array_elements(sheet->'rowNumbers') n
                  where jsonb_typeof(n) <> 'number' or n::text !~ '^[1-9][0-9]{0,8}$')
       or exists (select from jsonb_array_elements(sheet->'rowNumbers') n group by n having count(*) > 1)
       or exists (select from jsonb_array_elements(sheet->'rows') r
                  where jsonb_typeof(r) <> 'array' or jsonb_array_length(r) not between 1 and 100)
       or exists (select from jsonb_array_elements(sheet->'rows') r, jsonb_array_elements(r) c
                  where jsonb_typeof(c->'v') is distinct from 'string'
                     or jsonb_typeof(c->'n') <> 'string' or jsonb_typeof(c->'h') <> 'string'
                     or jsonb_typeof(c->'header') <> 'boolean' or jsonb_typeof(c->'total') <> 'boolean'
                     or greatest(length(c->>'v'),length(c->>'n'),length(c->>'h')) > 16000
                     or (c->>'h') !~* '^https?://') then
      raise exception 'Invalid sheet %', idx using errcode = '22023';
    end if;
    idx := idx + 1;
  end loop;
  update wedding_private.workbook set sheets = new_sheets, version = version + 1
    where owner_id = root_id returning version into next_version;
  return next_version;
end;
$$;

create function public.wedding_workbook_editable() returns jsonb
language sql security invoker set search_path = '' as $$
  select wedding_private.editable_workbook();
$$;
create function public.wedding_workbook_save(expected_version integer, new_sheets jsonb)
returns integer language sql security invoker set search_path = '' as $$
  select wedding_private.save_workbook(expected_version, new_sheets);
$$;
revoke all on function wedding_private.editable_workbook(), wedding_private.save_workbook(integer,jsonb),
  public.wedding_workbook_editable(), public.wedding_workbook_save(integer,jsonb) from public, anon, authenticated;
grant execute on function wedding_private.editable_workbook(), wedding_private.save_workbook(integer,jsonb),
  public.wedding_workbook_editable(), public.wedding_workbook_save(integer,jsonb) to authenticated;
notify pgrst, 'reload schema';
