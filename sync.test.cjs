const assert=require('node:assert/strict')
const vm=require('node:vm')
const fs=require('node:fs')
const {createWeddingSync,Model}=vm.runInNewContext(
  ['model.js','sync.js'].map(name=>fs.readFileSync(name,'utf8')).join('\n')+
  '\n;({createWeddingSync,Model})',{AbortController,setTimeout,clearTimeout})
const config={url:'https://example.supabase.co',publishableKey:'sb_publishable_test_only'}
const plan={tables:Model.tables,guests:Model.demo(),demo:true}
const validate=p=>({guests:Model.validate(p.guests,p.tables),tables:Model.validateTables(p.tables),demo:p.demo})
const stable=p=>JSON.stringify(validate(p))
let calls=0, writes=0, row=null, fault=''
const result=(v,status=200)=>({ok:status<400,status,json:async()=>v})
async function mock(url,opts){
  calls++
  const data=opts.body&&JSON.parse(opts.body)
  if(!opts.headers.Authorization){
    assert.equal(opts.headers.apikey,config.publishableKey)
    if(url.endsWith('/wedding_access'))return result({role:'viewer',pages:['seating'],configured:true,active:true})
    assert(url.endsWith('/wedding_read'))
    assert.deepEqual(data,{page_key:'seating'})
    return result({version:1,payload:{total:3}})
  }
  assert.equal(opts.headers.Authorization,'Bearer fake')
  if(url.endsWith('/user'))return result({id:'owner',email:'fake@example.invalid'})
  if(url.includes('/logout'))return result(null,204)
  if(url.endsWith('/wedding_access'))return result({role:'admin',pages:[],configured:true,active:true})
  if(fault==='expired')return result(null,401)
  if(fault==='forbidden')return result(null,403)
  if(url.endsWith('/wedding_read')){
    if(fault==='other')return result({version:-1})
    if(fault==='bad')return result({...row,payload:{tables:[],guests:{}}})
    return result(row||{version:0,payload:null})
  }
  writes++
  assert(url.endsWith('/rpc/wedding_write'))
  assert.deepEqual(Object.keys(data),['page_key','expected_version','new_payload'])
  if(data.expected_version!==(row?.version||0))return result(0)
  row={owner_id:'owner',version:data.expected_version+1,payload:data.new_payload}
  if(fault==='timeout')throw Object.assign(Error(),{name:'AbortError'})
  return result(row.version)
}
async function signIn(client){
  await client.run('resume')
  await client.run('access')
}
function signedInClient(store=new Map()){
  store.set('wedding-auth:'+config.url,'fake')
  return createWeddingSync(config,validate,mock,{
    getItem:key=>store.get(key),setItem:(key,value)=>store.set(key,value),removeItem:key=>store.delete(key)
  })
}
async function main(){
  const disabled=createWeddingSync({...config,publishableKey:'not-public'},validate,mock)
  await assert.rejects(disabled.run('read'))
  const guest=createWeddingSync(config,p=>p,mock)
  await guest.run('resume')
  await assert.rejects(guest.run('send'))
  await assert.rejects(guest.run('verify'))
  const issuedKey='remote:'+config.url+':issued'
  const tab=new Map([[issuedKey,'saved display link']])
  const a=signedInClient(tab),b=signedInClient()
  await assert.rejects(a.run('read'))
  assert.equal(calls,0)
  await guest.run('access')
  assert.equal(guest.status().owner,undefined)
  assert.equal(guest.allowed('seating'),true)
  assert.equal(guest.allowed('seating',true),false)
  await guest.run('read','seating')
  assert.equal(guest.status().payload.total,3)
  const reads=calls
  for(const action of ['upload','admin','member','pages'])await assert.rejects(guest.run(action,{}))
  for(const key of ['full','admin','guests'])await assert.rejects(guest.run('read',key))
  assert.equal(calls,reads)
  await signIn(a);await signIn(b)
  await assert.rejects(a.run('upload',plan))
  await a.run('read');await b.run('read')
  assert.equal(writes,0)
  const sending=a.run('upload',plan)
  await assert.rejects(a.run('upload',plan))
  await sending
  assert.equal(writes,1)
  assert.equal(stable(row.payload),stable(plan))
  await assert.rejects(b.run('upload',plan),/Xung đột/)
  assert.equal(b.status().version,undefined)
  await b.run('read')
  const edited=structuredClone(plan)
  edited.guests[0].notes='Thử, Δ\nĐổi chỗ'
  edited.guests[0].seat=10
  edited.tables[0].note='Lối đi'
  await a.run('upload',edited)
  await assert.rejects(b.run('upload',plan),/Xung đột/)
  await b.run('read')
  assert.equal(stable(b.status().payload),stable(edited))
  fault='timeout'
  await assert.rejects(b.run('upload',plan),/Chưa xác nhận/)
  await assert.rejects(b.run('upload',plan),/kiểm tra cloud/i)
  fault=''
  await b.run('read')
  assert.equal(b.status().version,3)
  for(fault of ['bad','other','forbidden','expired']){
    if(!b.status().access)await b.run('access')
    await assert.rejects(b.run('read'))
    assert.equal(b.status().version,undefined)
  }
  assert.equal(b.status().email,undefined)
  assert.equal(tab.get(issuedKey),'saved display link')
  await a.run('logout')
  assert.equal(tab.has(issuedKey),false)
  assert.equal(tab.has('wedding-auth:'+config.url),false)
  assert.equal(a.status().payload,undefined)
  await assert.rejects(a.run('read'))
  await a.run('access')
  assert.equal(a.status().access.role,'viewer')
  assert.equal(a.allowed('full'),false)
  console.log('Mock sync OK: guest reads, write and admin denial, session resume, races, timeout, validation, expiry, logout to guest')
}
main().catch(e=>{console.error(e);process.exitCode=1})
