'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const { randomUUID } = require('node:crypto')
const { PGlite } = require(process.env.WEDDING_PGLITE || '@electric-sql/pglite')
const db = new PGlite()
const owner = randomUUID()
const viewer = randomUUID()
const memberAdmin = randomUUID()
const workspace = vm.createContext({ window: {} })
for (const source of ['js/wedding-data.js', 'js/remote-library.js']) {
  vm.runInContext(fs.readFileSync(source, 'utf8'), workspace)
}
const seed = JSON.parse(JSON.stringify(workspace.window.remoteSeedLibrary()))
const rpc = async (op, args = {}) =>
  (await db.query('select public.wedding_remote($1, $2::jsonb) as response', [op, JSON.stringify(args)])).rows[0].response
const drive = async (operation, path = null, secret = null) =>
  (await db.query('select public.wedding_remote_drive_access($1,$2,$3) as allowed', [operation,path,secret])).rows[0].allowed
async function actor(role, id = '', anonymous = false) {
  await db.exec('reset role')
  await db.query("select set_config('request.jwt.claim.sub', $1, false), set_config('request.jwt.claims', $2, false)", [
    id, JSON.stringify({role, is_anonymous: anonymous})
  ])
  await db.exec('set role ' + role)
}
async function storage(operation, secret = '') {
  await db.query("select set_config('storage.operation', $1, false), set_config('request.headers', $2, false)",
    [operation, JSON.stringify({'x-remote-secret':secret})])
  return (await db.query("select name from storage.objects where bucket_id = 'wedding-remote'")).rows.map(row => row.name)
}
async function main() {
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role;
    create schema auth;
    create table auth.users (
      id uuid primary key, email text, email_confirmed_at timestamptz,
      is_anonymous boolean, deleted_at timestamptz, banned_until timestamptz
    );
    create table auth.identities (provider_id text, user_id uuid references auth.users, provider text, identity_data jsonb);
    create function auth.uid() returns uuid language sql stable
      as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create function auth.jwt() returns jsonb language sql stable
      as $$ select nullif(current_setting('request.jwt.claims', true), '')::jsonb $$;
    grant usage on schema auth to anon, authenticated, service_role;
    create schema storage;
    create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects (id uuid, bucket_id text, name text);
    alter table storage.objects enable row level security;
    grant usage on schema storage to anon, authenticated;
    grant select, insert, delete on storage.objects to anon, authenticated;
    create function storage.allow_only_operation(text) returns boolean language sql stable
      as $$ select $1 = current_setting('storage.operation', true) $$;
    create publication supabase_realtime;
  `)
  for (const file of fs.readdirSync('supabase/migrations').filter(name => name.endsWith('.sql')).sort()) {
    if (file.includes('role_permissions')) {
      await db.query("insert into auth.users select id, id || '@example.invalid', now(), false, null, null from unnest($1::uuid[]) as id", [[owner, viewer, memberAdmin]])
      await db.query('insert into wedding_private.settings (owner_id) values ($1)', [owner])
    }
    await db.exec(fs.readFileSync('supabase/migrations/' + file, 'utf8'))
  }
  await db.query("insert into wedding_private.members (user_id,role,active) values ($1,'viewer',true),($2,'admin',true)", [viewer,memberAdmin])
  assert.equal((await db.query("select count(*)::int as count from pg_publication_tables where pubname='supabase_realtime' and tablename='wedding_remote_signal'")).rows[0].count, 1)
  assert.equal((await db.query("select public from storage.buckets where id = 'wedding-remote'")).rows[0].public, false)
  await db.exec("insert into storage.objects (bucket_id,name) values ('wedding-remote','private.webp'),('prewedding-reviews','unrelated.webp')")
  await actor('anon')
  await assert.rejects(rpc('list'), {code:'PT403'})
  assert.equal(await drive('browse'),false)
  await assert.rejects(rpc('provision', {kind:'display', name:'Blocked'}), {code:'PT403'})
  await assert.rejects(db.query('select * from wedding_private.remote_devices'), {code:'42501'})
  assert.deepEqual(await storage('object.get_authenticated'), [])
  await actor('authenticated', viewer)
  await assert.rejects(rpc('list'), {code:'PT403'})
  await assert.rejects(db.exec("insert into storage.objects (bucket_id,name) values ('wedding-remote','blocked')"), {code:'42501'})
  await actor('authenticated', memberAdmin)
  assert.deepEqual(await storage('object.get_authenticated'), ['private.webp'])
  await db.exec("insert into storage.objects (bucket_id,name) values ('wedding-remote','admin-write'); delete from storage.objects where name='admin-write'")
  await actor('authenticated', owner)
  assert.equal(await drive('browse'),true)
  assert.equal((await rpc('list')).version, 0)
  const first = await rpc('provision', {name:'Display 1',kind:'display',group:'Room'})
  const second = await rpc('provision', {name:'Display 2',kind:'display',audio:true})
  const operator = await rpc('provision', {name:'Operator',kind:'operator'})
  assert.match(first.secret, /^[0-9a-f]{64}$/)
  assert.ok(seed.assets.length > 0)
  const uploaded = {id:'upload', name:'Music', path:randomUUID()+'.mp3', url:'', type:'music', duration:30}
  const external = {id:'drive', name:'Drive video', path:randomUUID()+'.drive', url:'', type:'video', duration:30}
  const image = seed.assets[0]
  assert.equal(await drive('play',external.path),false)
  assert.deepEqual(await rpc('save',{version:0, library:{...seed,assets:[...seed.assets,uploaded,external]}}),{version:1})
  assert.equal(await drive('play',external.path),true)
  await assert.rejects(rpc('save',{version:0,library:seed}), {code:'PT409'})
  const invalidLibrary = structuredClone(seed)
  invalidLibrary.assets[0].url='./assets/../other.webp'
  await assert.rejects(rpc('save',{version:1,library:invalidLibrary}),{code:'22023'})
  await rpc('edit',{id:first.id,group:'Updated'})
  await actor('anon')
  assert.equal(await drive('play',external.path),false)
  assert.equal(await drive('browse',null,first.secret),false)
  assert.equal(await drive('play',external.path,first.secret),true)
  assert.equal(await drive('play','../'+external.path,first.secret),false)
  let screen = await rpc('poll',{secret:first.secret,status:{ready:true}})
  assert.equal(screen.audio,false)
  assert.equal(screen.state.rev,0)
  assert.equal((await rpc('poll',{secret:first.secret,rev:0})).state,null)
  const incremental = await rpc('list',{secret:operator.secret,known:{[first.id]:0}})
  assert.equal(incremental.devices.find(d=>d.id===first.id).state,null)
  assert.ok(screen.now > 1e12)
  await assert.rejects(rpc('list',{secret:first.secret}), {code:'PT403'})
  await assert.rejects(rpc('poll',{secret:operator.secret}), {code:'PT403'})
  await assert.rejects(rpc('edit',{secret:operator.secret,id:first.id,group:'Abuse'}), {code:'PT403'})
  const list = await rpc('list',{secret:operator.secret})
  assert.equal(list.devices.length,2)
  assert.deepEqual(list.devices[0].status,{ready:true})
  assert.equal(list.devices[0].group,'Updated')
  assert.ok(list.devices[0].seen > 1e12)
  assert.equal(list.library.assets.length,seed.assets.length+2)
  assert.equal(Object.hasOwn(await rpc('list',{secret:operator.secret,version:1}),'library'),false)
  assert.deepEqual(await storage('object.get_authenticated', first.secret), ['private.webp'])
  assert.deepEqual(await storage('object.get_authenticated_info', operator.secret), ['private.webp'])
  assert.deepEqual(await storage('object.list', first.secret), [])
  assert.deepEqual(await storage('object.sign', first.secret), [])
  await assert.rejects(db.exec("insert into storage.objects (bucket_id,name) values ('wedding-remote','blocked')"), {code:'42501'})
  const visual = {type:'image',items:[image],fallback:{type:'image',items:[image],fallback:null}}
  const music = {type:'music',items:[uploaded]}
  const send = (patch, revisions) => rpc('send',{secret:operator.secret,ids:[first.id,second.id],patch,revisions})
  await assert.rejects(send({visual:{items:[{...image,url:'https://other.invalid/photo.webp'}]}},
    {[first.id]:0,[second.id]:0}),{code:'22023'})
  await assert.rejects(send({visual:{items:[uploaded]}},{[first.id]:0,[second.id]:0}),{code:'22023'})
  await assert.rejects(send({visual},{[first.id]:0,[second.id]:1}),{code:'PT409'})
  assert.equal((await rpc('poll',{secret:first.secret})).state.rev,0)
  await send({visual,music},{[first.id]:0,[second.id]:0})
  await actor('authenticated',owner)
  await assert.rejects(rpc('save',{version:1,library:seed}),{code:'PT422'})
  await actor('anon')
  await send({music:null},{[first.id]:1,[second.id]:1})
  await send({}, {[first.id]:2,[second.id]:2})
  screen = await rpc('poll',{secret:first.secret})
  assert.deepEqual(screen.state,{rev:3,visual,music:null})
  await rpc('prepare',{secret:operator.secret,ids:[first.id]})
  screen = await rpc('poll',{secret:first.secret})
  assert.equal(screen.state.rev,4)
  assert.ok(screen.state.prepare > 1e12)
  assert.equal(screen.assets.length,seed.assets.length+2)
  assert.equal(Object.hasOwn(await rpc('poll',{secret:first.secret,prepare:screen.state.prepare}),'assets'),false)
  assert.equal((await db.query('select version from public.wedding_remote_signal where id=1')).rows[0].version,4)
  const reissue = async () => (await db.query('select public.wedding_remote_reissue($1) as result',[first.id])).rows[0].result
  const checkLink = async secret => (await db.query('select public.wedding_remote_check_link($1,$2) as valid',[first.id,secret])).rows[0].valid
  await assert.rejects(checkLink(first.secret),{code:'42501'})
  await assert.rejects(reissue(),{code:'42501'})
  await actor('authenticated',viewer)
  assert.equal(await checkLink(first.secret),false)
  await assert.rejects(reissue(),{code:'PT403'})
  await actor('authenticated',memberAdmin)
  assert.equal(await checkLink(first.secret),true)
  const replacement = await reissue()
  assert.equal(await checkLink(first.secret),false)
  assert.equal(await checkLink(replacement.secret),true)
  assert.equal(replacement.id,first.id)
  assert.match(replacement.secret,/^[0-9a-f]{64}$/)
  assert.ok(!JSON.stringify(await rpc('list')).includes(replacement.secret))
  await actor('anon')
  await assert.rejects(rpc('poll',{secret:first.secret}),{code:'PT403'})
  assert.deepEqual((await rpc('poll',{secret:replacement.secret})).state,screen.state)
  await actor('authenticated', owner)
  await rpc('revoke',{id:first.id})
  await assert.rejects(reissue(),{code:'PT409'})
  await actor('anon')
  await assert.rejects(rpc('poll',{secret:replacement.secret}),{code:'PT403'})
  assert.equal(await drive('play',external.path,first.secret),false)
  await assert.rejects(rpc('poll',{secret:first.secret}),{code:'PT403'})
  assert.deepEqual(await storage('object.get_authenticated',first.secret),[])
  await actor('authenticated',owner)
  await rpc('revoke',{id:operator.id})
  await actor('anon')
  await assert.rejects(rpc('list',{secret:operator.secret}),{code:'PT403'})
  console.log('Wedding Remote PostgreSQL contract passed with',seed.assets.length,'real seeded assets')
}
main().catch(error => { console.error(error); process.exitCode=1 }).finally(() => db.close())
