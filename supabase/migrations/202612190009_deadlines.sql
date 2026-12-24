-- Rules live on the first cell of an admin-only task. Stable source numbers
-- identify the calendar rows even after reordering or inserting other events.
create function wedding_private.plan_date(raw text) returns date
language plpgsql immutable set search_path='' as $$
declare parts text[];
begin
  parts := regexp_match(btrim(raw), '^([0-9]{1,2})/([0-9]{1,2})/([0-9]{4})( 00:00(:00)?)?$');
  if parts is null then
    raise exception 'Expected a calendar date DD/MM/YYYY' using errcode='22007';
  end if;
  return make_date(parts[3]::int,parts[2]::int,parts[1]::int);
end $$;

create function wedding_private.apply_plan_dates() returns trigger
language plpgsql set search_path='' as $$
declare
  calendar jsonb := new.sheets->3;
  tasks jsonb := new.sheets->2;
  previous jsonb;
  anchor_dates date[];
  item jsonb;
  prior jsonb;
  rule jsonb;
  stage text;
  base date;
  due date;
  auto_shoot boolean;
  manual boolean;
  requested text;
  old_date text;
  stamp text;
  prior_stamp text;
  idx int;

  source int;
  weekdays text[] := array['Thứ Hai','Thứ Ba','Thứ Tư','Thứ Năm','Thứ Sáu','Thứ Bảy','Chủ nhật'];
begin
  if old.sheets#>>'{2,scheduleRevision}' is null and tasks->>'scheduleRevision' is null then
    return new;
  end if;
  -- A legacy tab can retain a pre-recalculation snapshot even after a successful
  -- save. It must reload instead of writing that snapshot back as manual edits.
  if old.sheets#>>'{2,scheduleRevision}' is not null and
     old.sheets#>>'{2,scheduleRevision}' is distinct from tasks->>'scheduleRevision' then
    raise exception 'Reload the updated wedding calendar' using errcode='40001';
  end if;

  select wedding_private.plan_date(new.sheets#>>array['0','rows',(ord-1)::text,'1','v'])
    into strict base from jsonb_array_elements_text(new.sheets#>'{0,rowNumbers}') with ordinality x(id,ord)
    where id='1';
  anchor_dates[1] := base;
  for source in 5..7 loop
    select ord-1 into strict idx from jsonb_array_elements_text(calendar->'rowNumbers')
      with ordinality x(id,ord) where id=source::text;
    item := calendar->'rows'->idx;
    select old.sheets->3->'rows'->(ord::int-1) into prior
      from jsonb_array_elements_text(old.sheets#>'{3,rowNumbers}') with ordinality x(id,ord)
      where id=source::text;
    requested := btrim(coalesce(item#>>'{2,v}',''));
    old_date := prior#>>'{2,v}';
    if source=7 then
      auto_shoot := requested='' or (coalesce((prior#>>'{0,autoShoot}')::boolean,true)
        and (prior is null or requested=old_date));
      item := jsonb_set(item,'{0,autoShoot}',to_jsonb(auto_shoot));
      if auto_shoot then
        requested := to_char(anchor_dates[5] - interval '3 months','DD/MM/YYYY');
      end if;
      if item#>>'{5,v}' in ('Tạm tính','Đã chọn ngày') then
        item := jsonb_set(item,'{5,v}',to_jsonb((case when auto_shoot then 'Tạm tính' else 'Đã chọn ngày' end)::text));
      end if;
    end if;
    anchor_dates[source] := wedding_private.plan_date(requested);
    if requested is distinct from old_date then
      item := jsonb_set(item,'{2,v}',to_jsonb(to_char(anchor_dates[source],'DD/MM/YYYY')));
      item := jsonb_set(item,'{3,v}',to_jsonb(weekdays[extract(isodow from anchor_dates[source])::int]));
    end if;
    calendar := jsonb_set(calendar,array['rows',idx::text],item);
  end loop;

  select jsonb_object_agg(id,old.sheets->2->'rows'->(ord::int-1)) into previous
    from jsonb_array_elements_text(old.sheets#>'{2,rowNumbers}') with ordinality x(id,ord);
  for idx in 0..jsonb_array_length(tasks->'rows')-1 loop
    item := tasks->'rows'->idx;
    prior := previous->(tasks->'rowNumbers'->>idx);
    rule := prior#>'{0,dueRule}';
    if old.sheets#>>'{2,scheduleRevision}' is null then rule := item#>'{0,dueRule}'; end if;
    if rule is null and item#>>'{0,followDate}' is distinct from 'true' then continue; end if;
    stage := coalesce(item#>>'{0,milestone}',rule->>'anchor');
    base := case stage
      when 'engagement' then anchor_dates[1]
      when 'shoot' then anchor_dates[7]
      when 'shared' then least(anchor_dates[5],anchor_dates[6])
      when 'bride' then anchor_dates[5]
      when 'groom' then anchor_dates[6]
      when 'after' then greatest(anchor_dates[5],anchor_dates[6])
    end;
    requested := coalesce(item#>>'{4,v}','');
    if rule is null then
      if base is null then raise exception 'Choose a task milestone'; end if;
      rule := jsonb_build_object('anchor',stage,'months',0,'days',wedding_private.plan_date(requested)-base,'manual',false);
      item := item #- '{0,followDate}';
      manual := false;
    else
      manual := (rule->>'manual')::boolean;
      if item#>>'{0,dueRule,reset}'='true' then manual := false;
      elsif requested is distinct from coalesce(prior#>>'{4,v}','') then manual := true;
      end if;
    end if;
    if base is not null then
      prior_stamp := rule->>'note';
      if old.sheets#>>'{2,scheduleRevision}' is null or
         (rule->>'base' = base::text and rule->>'anchor'=stage and
          (stage<>'shoot' or rule->>'tentative'=auto_shoot::text)) then
        prior_stamp := null;
      end if;
      rule := rule || jsonb_build_object('anchor',stage,'base',base::text);
      if stage='shoot' then rule := rule || jsonb_build_object('tentative',auto_shoot); end if;
      due := (base + make_interval(months=>(rule->>'months')::int,days=>(rule->>'days')::int))::date;
      if not manual then
        item := jsonb_set(item,'{4,v}',to_jsonb(to_char(due,'DD/MM/YYYY')));
      end if;
      -- Replace only the generated note. Preserve any admin-written text.
      if prior_stamp is not null and item#>>'{6,v}'=prior_stamp then
        stamp := case stage
          when 'shoot' then case when auto_shoot then 'Ngày chụp tạm tính trước lễ nhà gái 3 tháng' else 'Ngày chụp Pre-wedding' end
          when 'bride' then 'Lễ nhà gái' when 'groom' then 'Lễ nhà trai'
          when 'shared' then 'Lễ cưới đầu tiên' when 'after' then 'Lễ cưới cuối cùng'
          else 'Lễ đính hôn' end || ' ngày ' || to_char(base,'DD/MM/YYYY') || '.';
        if stage='after' and rule->>'days'='30' then stamp := stamp || ' Điều chỉnh khi nhận ảnh.'; end if;
        item := jsonb_set(item,'{6,v}',to_jsonb(stamp));
        rule := rule || jsonb_build_object('note',stamp);
      end if;
    end if;
    rule := rule || jsonb_build_object('manual',manual);
    item := jsonb_set(item,'{0,dueRule}',rule);
    tasks := jsonb_set(tasks,array['rows',idx::text],item);
  end loop;
  if tasks is distinct from new.sheets->2 or calendar is distinct from new.sheets->3 then
    tasks := jsonb_set(tasks,'{scheduleRevision}',to_jsonb(new.version));
    new.sheets := jsonb_set(jsonb_set(new.sheets,'{2}',tasks),'{3}',calendar);
  end if;
  return new;
end $$;

revoke all on function wedding_private.plan_date(text), wedding_private.apply_plan_dates() from public,anon,authenticated;
create trigger recalculate_wedding_deadlines before update of sheets on wedding_private.workbook
for each row execute function wedding_private.apply_plan_dates();

-- Bind the six three-task batches only on the verified imported workbook.
-- No personal titles or dates are embedded in the migration.
do $$
declare
  plan wedding_private.workbook%rowtype;
  tasks jsonb;
  calendar jsonb;
  idx integer;
  rule jsonb;
  anchors text[] := array['engagement','shoot','shared','bride','groom','after'];
  mo int[] := array[0,0,0, 0,0,0, -3,-1,0, -1,0,0, -1,0,0, 0,0,0];
  dy int[] := array[-7,0,3, -14,0,7, 0,0,-7, 0,-7,0, 0,-7,0, 1,7,30];
  result jsonb;
begin
  for plan in select * from wedding_private.workbook for update loop
    tasks := plan.sheets->2;
    calendar := plan.sheets->3;
    if tasks ? 'scheduleRevision' or jsonb_array_length(tasks->'rows')<>63
       or calendar->'rowNumbers' <> '[1,2,4,5,6]'::jsonb then
      raise exception 'Review workbook layout before attaching date rules';
    end if;
    for idx in 45..62 loop
      if tasks->'rowNumbers'->>idx is distinct from (idx+1)::text or
         tasks->'rows'->idx->0->>'milestone' is distinct from anchors[1+(idx-45)/3] or
         tasks->'rows'->idx->0->>'v' is distinct from (idx-4)::text then
        raise exception 'Unexpected source task at index %',idx;
      end if;
      rule := jsonb_build_object('anchor',anchors[1+(idx-45)/3],
          'months',mo[idx-44],'days',dy[idx-44],'manual',false,
          'note',tasks->'rows'->idx->6->>'v');
      tasks := jsonb_set(tasks,array['rows',idx::text,'0','dueRule'],rule);
    end loop;
    tasks := jsonb_set(tasks,'{scheduleRevision}',to_jsonb(plan.version+1));
    calendar := jsonb_set(calendar,'{rowNumbers}',(calendar->'rowNumbers')||'[7]'::jsonb);
    calendar := jsonb_set(calendar,'{rows}',(calendar->'rows')||
      '[[{"v":"Chụp ảnh Pre-wedding","milestone":"shoot","autoShoot":true},{"v":""},{"v":""},{"v":""},{"v":""},{"v":"Tạm tính"}]]'::jsonb);
    update wedding_private.workbook set version=plan.version+1,
      sheets=jsonb_set(jsonb_set(plan.sheets,'{2}',tasks),'{3}',calendar)
      where owner_id=plan.owner_id returning sheets into result;
    for idx in 45..62 loop
      if result->2->'rows'->idx->4 is distinct from plan.sheets->2->'rows'->idx->4 then
        raise exception 'Existing deadline differs from expected baseline at index %',idx;
      end if;
    end loop;
  end loop;
end $$;
