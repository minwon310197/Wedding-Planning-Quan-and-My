'use strict'

// Run against disposable PostgreSQL through PGlite. No production credentials or data are used.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const vm=require('node:vm')
const {PGlite}=require(process.env.WEDDING_PGLITE || '@electric-sql/pglite')

const root=path.join(__dirname,'..')
const migrationDir=path.join(__dirname,'migrations')
const migrations=fs.readdirSync(migrationDir).filter(name=>name.endsWith('.sql')).sort()
const model=vm.runInNewContext(fs.readFileSync(path.join(root,'model.js'),'utf8')+'\nModel')
const owner='00000000-0000-4000-8000-000000000001'
const maintainer='00000000-0000-4000-8000-000000000002'
const original=structuredClone({guests:model.demo().slice(0,94),tables:model.tables,demo:false})
const overflow={id:78,type:'Bàn tròn',side:'Dự phòng',note:'Bàn thử nghiệm',capacity:10}

async function run(){
  const db=new PGlite()
  const scalar=async(sql,args=[])=>Object.values((await db.query(sql,args)).rows[0])[0]
  const actor=async(role,id)=>{
    await db.exec('reset role')
    await scalar("select set_config('request.jwt.claim.sub',$1,false)",[id??''])
    await scalar("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({role,is_anonymous:false})])
    await db.exec('set role '+role)
  }
  const snapshot=()=>scalar("select public.wedding_read('full')")
  const write=(page,version,patch)=>scalar('select public.wedding_write($1,$2,$3::jsonb)',[page,version,JSON.stringify(patch)])
  const apply=async name=>{
    try{await db.exec(fs.readFileSync(path.join(migrationDir,name),'utf8'))}
    catch(error){throw new Error(name+' · '+error.message,{cause:error})}
  }

  try {
    await db.exec(`
      create role anon;
      create role authenticated;
      create role service_role;
      create schema auth;
      create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,is_anonymous boolean,deleted_at timestamptz,banned_until timestamptz);
      create table auth.identities(provider_id text,user_id uuid references auth.users,provider text,identity_data jsonb);
      create function auth.uid() returns uuid language sql stable
        as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
      create function auth.jwt() returns jsonb language sql stable
        as $$select nullif(current_setting('request.jwt.claims',true),'')::jsonb$$;
      grant usage on schema auth to anon, authenticated, service_role;
      create schema storage;
      create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
      create table storage.objects(id uuid,bucket_id text,name text);
      create function storage.allow_only_operation(text) returns boolean language sql as $$ select false $$;
    `)
    const target=migrations.find(name=>name.endsWith('_additional_tables.sql'))
    for(const name of migrations){
      if(name===target)break
      await apply(name)
    }
    await db.query("insert into auth.users (id,email,email_confirmed_at,is_anonymous) values ($1,'owner@example.invalid',now(),false),($2,'maintainer@example.invalid',now(),false)",[owner,maintainer])
    await db.query('insert into wedding_private.settings (owner_id) values ($1)',[owner])
    await db.query('insert into wedding_private.members (user_id,role,active) values ($1,$2,true)',[maintainer,'maintainer'])
    await actor('authenticated',owner)
    assert.equal(await write('full',0,original),1)
    const before=await snapshot()
    await db.exec('reset role')
    const beforeHistory=await scalar('select count(*)::integer from public.wedding_plan_history')
    await apply(target)
    assert.equal(await scalar('select count(*)::integer from public.wedding_plan_history'),beforeHistory)
    await actor('authenticated',owner)
    assert.deepEqual(await snapshot(),before)
    assert.equal((await scalar('select public.wedding_access()')).additional_tables,true)

    assert.equal(await write('tables',1,{tables:[...original.tables,overflow]}),2)
    let plan=await snapshot()
    assert.equal(plan.payload.tables.length,26)
    assert.deepEqual(plan.payload.guests,before.payload.guests)
    assert.equal(await write('tables',1,{tables:original.tables}),0)
    await assert.rejects(write('tables',2,{tables:[...original.tables.slice(1),overflow]}),{code:'22023'})
    await assert.rejects(write('tables',2,{tables:[...original.tables,overflow,overflow]}),{code:'22023'})
    await assert.rejects(write('tables',2,{tables:[...original.tables,{...overflow,capacity:9}]}),{code:'22023'})
    const first=plan.payload.guests[0]
    await assert.rejects(write('seating',2,{guests:[{id:first.id,table:79,seat:1}]}),{code:'22023'})
    assert.equal(await write('seating',2,{guests:[{id:first.id,table:78,seat:2}]}),3)
    plan=await snapshot()
    assert.deepEqual(plan.payload.guests.slice(1),before.payload.guests.slice(1))
    await assert.rejects(write('tables',3,{tables:original.tables}),{code:'22023'})
    await assert.rejects(write('full',3,before.payload),{code:'22023'})
    const order=[overflow,...original.tables]
    assert.equal(await write('tables',3,{tables:order}),4)
    assert.deepEqual((await snapshot()).payload.tables.map(table=>table.id),order.map(table=>table.id))
    await scalar("select public.wedding_set_pages('maintainer',array['tables','edit-tables'])")
    await actor('authenticated',maintainer)
    await assert.rejects(write('seating',4,{guests:[{id:first.id,table:first.table,seat:first.seat}]}),{code:'42501'})
    await assert.rejects(write('tables',4,{tables:original.tables}),{code:'22023'})
    await actor('authenticated',owner)
    assert.equal(await write('seating',4,{guests:[{id:first.id,table:first.table,seat:first.seat}]}),5)
    await actor('authenticated',maintainer)
    assert.equal(await write('tables',5,{tables:original.tables}),6)
    await actor('authenticated',owner)
    assert.deepEqual((await snapshot()).payload,before.payload)
    const swappedTables=[...original.tables]
    swappedTables[0]=original.tables[4]
    swappedTables[4]=original.tables[0]
    assert.equal(await write('full',6,{...original,tables:swappedTables}),7)
    await scalar("select public.wedding_set_pages('viewer',array['seating'])")
    await actor('anon')
    await assert.rejects(write('tables',7,{tables:order}),{code:'42501'})
    const publicPlan=await scalar("select public.wedding_read('seating')")
    assert.equal(publicPlan.version,7)
    assert.deepEqual(publicPlan.payload.tables.map(table=>table.id),swappedTables.map(table=>table.id))
    const {guests}=publicPlan.payload
    const slots=rows=>rows.map(({table,seat,side})=>({table,seat,side}))
    assert.deepEqual(slots(guests),slots(original.guests))
    assert(guests.every((guest,index)=>guest.id==='viewer-'+(index+1)&&guest.name!==original.guests[index].name))

    await db.exec('reset role')
    const flexible=migrations.find(name=>name.endsWith('_flexible_tables.sql'))
    const historyBeforeFlexible=await scalar('select count(*)::integer from public.wedding_plan_history')
    await apply(flexible)
    assert.equal(await scalar('select count(*)::integer from public.wedding_plan_history'),historyBeforeFlexible)
    await actor('authenticated',owner)
    const existing=await snapshot()
    assert.equal(existing.version,7)
    assert.deepEqual(existing.payload.tables,swappedTables)
    assert.equal((await scalar('select public.wedding_access()')).flexible_tables,true)
    await assert.rejects(write('full',7,{
      ...existing.payload,
      guests:existing.payload.guests.map(guest=>({...guest,table:null,seat:null})),
      tables:[]
    }),{code:'22023'})
    const emptyBaseline=swappedTables.find(table=>!existing.payload.guests.some(guest=>guest.table===table.id))
    assert(emptyBaseline)
    const reduced=swappedTables.filter(table=>table.id!==emptyBaseline.id)
    await actor('authenticated',maintainer)
    assert.equal(await write('tables',7,{tables:reduced}),8)
    await assert.rejects(write('tables',8,{tables:[]}),{code:'22023'})
    await actor('authenticated',owner)
    assert.deepEqual((await snapshot()).payload.guests,existing.payload.guests)
    assert.equal(await write('seating',8,{guests:existing.payload.guests.map(({id})=>({id,table:null,seat:null}))}),9)
    assert.equal(await write('tables',9,{tables:[]}),10)
    await actor('anon')
    assert.deepEqual((await scalar("select public.wedding_read('seating')")).payload.tables,[])
    await assert.rejects(write('tables',10,{tables:[overflow]}),{code:'42501'})
    await actor('authenticated',maintainer)
    assert.equal(await write('tables',10,{tables:[overflow]}),11)
    console.log('PostgreSQL: role restrictions, stale writes, occupied table protection, original table removal, empty layouts and adding tables passed.')
  } finally { await db.close() }
}
run().catch(error=>{console.error(error.message);process.exitCode=1})
