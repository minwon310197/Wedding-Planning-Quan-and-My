begin;

-- Both anonymous visitors and new accounts use the viewer role.
update wedding_private.role_pages set pages = '{}'::text[]
where role = 'viewer' and cardinality(pages) <> 0;

alter table wedding_private.role_pages add constraint role_pages_viewer_private
  check (role <> 'viewer' or (pages is not null and cardinality(pages) = 0));

commit;
