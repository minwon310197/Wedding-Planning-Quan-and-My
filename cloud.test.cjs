// Exercise the real access, read, CAS and queue controllers with isolated fixtures.
const {readFileSync}=require('node:fs')
const vm=require('node:vm')
const assert=require('node:assert/strict')
const test=require('node:test')
const source=['model.js','migration.js','oauth.js','sync.js','dashboard.js','drafts.js','js/sync-queue.js','js/workspace.js','app.js']
  .map(f=>{const source=readFileSync(f,'utf8');return f==='app.js'?source.slice(0,source.lastIndexOf('async function bootWedding()')):source}).join('\n')
const next=()=>new Promise(resolve=>setImmediate(resolve))
async function until(predicate){
  const deadline=Date.now()+1800
  while(!predicate()){
    if(Date.now()>deadline)throw Error('Queue did not settle.')
    await new Promise(resolve=>setTimeout(resolve,10))
  }
}
function client({signedIn=true,stored}={}){
  const nodes=new Map()
  function element(){
    return {replaceChildren(){},append(){},querySelector(){return null},classList:{remove(){},toggle(){},contains(){return false}},
      dataset:{},setAttribute(){},showModal(){},close(){},animate(){}}
  }
  const events=[]
  const session=stored??new Map(signedIn?[['wedding-auth:https://example.supabase.co','fake']]:[])
  const location={href:'http://localhost/Wedding-Planning-Quan-and-My/index.html',pathname:'/Wedding-Planning-Quan-and-My/index.html',hash:''}
  const c=vm.createContext({
    location,history:{pushState(_state,_title,hash){location.hash=hash},replaceState(_state,_title,hash){location.hash=hash}},
    matchMedia:()=>({matches:true}),structuredClone,crypto,
    window:{location,history:{},weddingConfig:{url:'https://example.supabase.co',publishableKey:'sb_publishable_test_only'},
      sessionStorage:{getItem:k=>session.get(k),setItem:(k,v)=>session.set(k,v),removeItem:k=>session.delete(k)},
      addEventListener(){},scrollTo(){}},
    document:{querySelector:key=>{
      if(key==='.wd-hero')return null
      if(!nodes.has(key))nodes.set(key,element())
      return nodes.get(key)
    },createElement:element,body:element(),querySelectorAll:()=>[],getElementById:()=>null,addEventListener(){}},
    get localStorage(){throw Error('automatic access to legacy data')},
    AbortController,queueMicrotask,setTimeout,clearTimeout,confirm:()=>true,
    fetch:async(url,opts)=>{
      events.push(url.split('/').at(-1).split('?')[0])
      const ok=value=>({ok:true,status:200,json:async()=>value})
      if(!signedIn){
        assert.equal(opts.headers.Authorization,undefined)
        if(url.endsWith('/wedding_access'))return ok({role:'viewer',active:true,configured:true,pages:['seating']})
        assert(url.endsWith('/wedding_read'))
        assert.deepEqual(JSON.parse(opts.body),{page_key:'seating'})
        const {id,table,seat}=row.payload.guests[0]
        return ok({version:row.version,payload:{
          tables:row.payload.tables,
          guests:[{id,table,seat,name:'Khách 1',side:'',group:'',party:'',rsvp:'',needs:''}]
        }})
      }
      if(url.endsWith('/user'))return ok({id:'a',email:'owner@example.invalid'})
      if(url.endsWith('/wedding_access'))return ok({role:'admin',active:true,configured:true,pages:['seating']})
      if(url.endsWith('/wedding_read'))return ok(structuredClone(row))
      const body=JSON.parse(opts.body)
      if(body.expected_version!==row.version)return ok(0)
      row.payload=body.new_payload
      row.version++
      if(timeout)throw Object.assign(Error(),{name:'AbortError'})
      return ok(row.version)
    }
  })
  let timeout=false
  const run=s=>vm.runInContext(s,c)
  run(source+`
    renderShell=()=>{};renderHome=()=>{page=-1};render=()=>cloudStatus();refresh=()=>{};toast=()=>{};cloudMenu=()=>{};
    queue=createSyncQueue({send:sendWorkspaceChange,storage:authStore,namespace:'test',changed:()=>{},debounce:5});
  `)
  const row={owner_id:'a',version:4,payload:run('({guests:Model.demo(),tables:Model.tables,demo:true})')}
  return {run,events,row,session,start:()=>run('startWedding()'),loseResponse:()=>timeout=true}
}
test('guest startup scopes reads and cannot enqueue edits',async()=>{
  const {run,events,row,start}=client({signedIn:false})
  await start()
  await next()
  assert.deepEqual(events,['wedding_access'])
  assert.equal(run('page'),-1)
  assert.equal(run('sync.status().owner'),undefined)
  await run("openPage('guests')")
  assert.deepEqual(events,['wedding_access'])
  await run("openPage('seating')")
  assert.deepEqual(events,['wedding_access','wedding_read'])
  assert.equal(run('state.guests[0]?.name'),'Khách 1')
  assert.equal(run('editable()'),false)
  run("save({...state,guests:[]},'ok')")
  assert.equal(run('queue.status().count'),0)
  assert.equal(row.version,4)
})
test('coalesces edits, preserves optimistic state and rejects an external CAS conflict',async()=>{
  const {run,events,row,session,start}=client()
  await start()
  await run("openPage('seating')")
  assert.deepEqual(events,['user','wedding_access','wedding_read'])
  run("for(let i=0;i<5;i++)save({...state,guests:state.guests.slice(1)},'ok')")
  assert.equal(run('state.guests.length'),186)
  assert.equal(run('queue.status().count'),1)
  assert.equal(row.payload.guests.length,191)
  await until(()=>run('queue.status().count===0'))
  assert.equal(row.payload.guests.length,186)
  assert.equal(run('planVersion'),5)
  row.version++
  run("save({...state,guests:[]},'ok')")
  await until(()=>run('Boolean(queue.status().error)'))
  assert.equal(row.payload.guests.length,186)
  assert.equal(run('state.guests.length'),0)
  assert.equal(run('ready()'),true)
  assert(session.has('test:a'))
  assert.equal(events.filter(x=>x==='wedding_write').length,2)
})
test('retry confirms an applied write whose response was lost without sending it twice',async()=>{
  const {run,events,loseResponse,start}=client()
  await start()
  await run("openPage('seating')")
  loseResponse()
  run("save({...state,guests:state.guests.slice(2)},'ok')")
  await until(()=>run('Boolean(queue.status().error)'))
  assert.equal(run('state.guests.length'),189)
  run('queue.retry()')
  await until(()=>run('queue.status().count===0'))
  assert.equal(run('state.guests.length'),189)
  assert.equal(events.filter(x=>x==='wedding_write').length,1)
})
