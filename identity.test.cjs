const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const http=require('node:http')
const vm=require('node:vm')
const {webcrypto}=require('node:crypto')
const createServer=require('./uid-check/server.cjs')
const source=['oauth.js','uid-check/verify.js'].map(f=>fs.readFileSync(f,'utf8')).join('\n')
const {startIdentityCheck,googlePKCE}=vm.runInNewContext(source+';({startIdentityCheck,googlePKCE})',
  {URL,URLSearchParams,crypto:webcrypto,btoa,TextEncoder,AbortSignal})
test('loopback serves only Auth resources and rejects other hosts',async t=>{
  const server=createServer()
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  t.after(()=>server.close())
  function get(path,host='127.0.0.1:4187'){
    return new Promise((resolve,reject)=>http.get({host:'127.0.0.1',port:server.address().port,path,headers:{host}},r=>{
      r.resume();resolve(r)
    }).on('error',reject))
  }
  for(const p of ['/','/verify.js','/config.js','/oauth.js']){
    const r=await get(p)
    assert.equal(r.statusCode,200)
    assert.equal(r.headers['cache-control'],'no-store')
    assert.match(r.headers['content-security-policy'],/connect-src https:\/\/\*\.supabase\.co\/auth\/v1\/$/)
  }
  for(const p of ['/app.js','/guests.js','/sync.js','/../index.html','/.private/','/rest/v1/'])assert.equal((await get(p)).statusCode,404)
  assert.equal((await get('/','invalid.example')).statusCode,404)
})
const url='https://fake.supabase.co'
const uid='abc00000-1234-4000-8000-123456789012'
const email='fake@example.invalid'
async function exercise(reason,origin='http://127.0.0.1:4187/'){
  const fields={message:{},login:{},logout:{},uid:{}}
  const store=new Map()
  const win={location:new URL(origin),history:{replaceState(){}},addEventListener(){},
    get localStorage(){throw Error('Unexpected storage access')},
    weddingConfig:{url,publishableKey:'sb_publishable_test_only'},
    sessionStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)}}
  const authorize=await googlePKCE(url,win.sessionStorage,'uid-check').begin(win.location)
  assert.equal(new URL(authorize).searchParams.get('redirect_to'),origin)
  assert.deepEqual([...store.keys()],['uid-check-pkce:'+url])
  win.location.search=reason==='cancel'?'?error=access_denied':'?code=fake'
  const paths=[]
  const user={id:uid,is_anonymous:false,email_confirmed_at:'test',email,identities:[
    {provider:'google',user_id:uid,identity_data:{email_verified:reason!=='unverified',email}}]}
  await startIdentityCheck(win,{getElementById:id=>fields[id]},async (address,options)=>{
    assert(address.startsWith(url+'/auth/v1/'))
    const path=address.slice((url+'/auth/v1/').length)
    paths.push(path)
    if(path!=='token?grant_type=pkce')assert.equal(options.headers.Authorization,'Bearer fake')
    return {ok:true,status:200,json:async()=>path==='user'?user:
      {access_token:'fake',user:{id:reason==='wrong'?'x':uid}}}
  })
  assert.equal(store.size,0)
  if(reason==='success')assert.equal(fields.uid.textContent,uid)
  else assert.equal(fields.uid.textContent,'')
  if(reason!=='cancel')await fields.logout.onclick()
  assert.equal(fields.uid.textContent,'')
  assert.deepEqual(paths,reason==='cancel'?[]:['token?grant_type=pkce','user','logout?scope=local'])
}
for(const mode of ['success','wrong','unverified','cancel'])test('Auth only: '+mode,()=>exercise(mode))
test('setup stores only public configuration in this tab, never starts login',async()=>{
  const fields={message:{},login:{},logout:{},uid:{},setup:{},project:{value:url+'/'},publicKey:{value:'invalid'}}
  const store=new Map()
  let reloads=0,calls=0
  const win={location:{origin:'http://127.0.0.1:4187',href:'http://127.0.0.1:4187/',pathname:'/',reload(){reloads++}},addEventListener(){},
    sessionStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)}}
  await startIdentityCheck(win,{getElementById:id=>fields[id]},()=>{calls++})
  fields.setup.onsubmit({preventDefault(){}})
  assert.equal(store.size,0)
  fields.publicKey.value='sb_publishable_fixture'
  fields.setup.onsubmit({preventDefault(){}})
  assert.equal(store.size,1)
  assert.equal(reloads,1)
  await startIdentityCheck(win,{getElementById:id=>fields[id]},()=>{calls++})
  assert.equal(fields.login.disabled,false)
  assert.equal(calls,0)
})
const pages='https://minwon310197.github.io/Wedding-Planning-Quan-and-My/'
test('Pages production root and index.html use only Auth; no plan session',async()=>{
  await exercise('success',pages)
  await exercise('success',pages+'index.html')
  await exercise('cancel',pages)
})
test('Pages fails closed on wrong site or missing build config',async()=>{
  for(const origin of [pages,'https://minwon310197.github.io/other/','https://example.invalid/']){
    const fields={message:{},login:{disabled:true},logout:{},uid:{}}
    const win={location:new URL(origin),addEventListener(){},weddingConfig:origin===pages?{}:{url,publishableKey:'sb_publishable_mock'}}
    await startIdentityCheck(win,{getElementById:id=>fields[id]},()=>assert.fail('unexpected network'))
    assert.equal(fields.login.disabled,true)
    assert.equal(fields.login.onclick,undefined)
    assert.match(fields.message.textContent,/Thiếu cấu hình|không được phép/)
  }
})
