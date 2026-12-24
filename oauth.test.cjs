const assert=require('node:assert/strict')
const test=require('node:test')
const vm=require('node:vm')
const fs=require('node:fs')
const {webcrypto,createHash}=require('node:crypto')
const {googlePKCE,googleRedirect,takeGoogleCallback,createWeddingSync}=vm.runInNewContext(
  ['oauth.js','sync.js'].map(f=>fs.readFileSync(f,'utf8')).join('\n')+
  '\n;({googlePKCE,googleRedirect,takeGoogleCallback,createWeddingSync})',
  {crypto:webcrypto,btoa,TextEncoder,URL,URLSearchParams,AbortController,setTimeout,clearTimeout})
const config={url:'https://example.supabase.co',publishableKey:'sb_publishable_test_only'}
const page='https://example.invalid/Wedding-Planning-Quan-and-My/'
function storage(){
  const data=new Map()
  return {getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)}
}
function callback(suffix='?code=synthetic'){
  let path
  const result=takeGoogleCallback({href:page+suffix},{replaceState:(_,__,value)=>path=value})
  assert.equal(path,new URL(page).pathname)
  return result
}
test('Google redirect keeps project path and drops route and query',()=>{
  assert.equal(googleRedirect({href:page+'?tab=2#seat'}),page)
  assert.equal(googleRedirect({href:'http://localhost:8181/'}),'http://localhost:8181/')
  assert.throws(()=>googleRedirect({href:'file:///index.html'}))
  assert.throws(()=>googleRedirect({href:'http://example.invalid/'}))
})
test('Supabase PKCE exchange is single-use, verifies owner before reading, never writes',async()=>{
  const store=storage()
  let target,exchanges=0
  const user={id:'owner-a',email:'a@example.invalid',is_anonymous:false}
  const response=value=>({ok:true,status:200,json:async()=>value})
  const mock=async(url,opts)=>{
    if(url.endsWith('/token?grant_type=pkce')){
      exchanges++
      const body=JSON.parse(opts.body)
      assert.equal(body.auth_code,'synthetic')
      assert.equal(createHash('sha256').update(body.code_verifier).digest('base64url'),target.searchParams.get('code_challenge'))
      assert(!target.href.includes(body.code_verifier))
      return response({user,access_token:'fake',provider_token:'discard',refresh_token:'discard'})
    }
    assert.equal(opts.headers.Authorization,'Bearer fake')
    if(url.endsWith('/user'))return response(user)
    if(url.endsWith('/wedding_access'))return response({active:true,configured:true,role:'viewer',pages:['overview']})
    assert(url.endsWith('/wedding_read'))
    assert.deepEqual(JSON.parse(opts.body),{page_key:'overview'})
    return response({version:3,payload:{total:3}})
  }
  const client=()=>createWeddingSync(config,x=>x,mock,store)
  await client().run('google',{href:page+'?old=1#tab',assign:v=>target=new URL(v)})
  assert.equal(target.origin,config.url)
  assert.equal(target.pathname,'/auth/v1/authorize')
  assert.equal(target.searchParams.get('provider'),'google')
  assert.equal(target.searchParams.get('redirect_to'),page)
  const returned=client()
  await returned.run('callback',callback())
  assert.equal(returned.status().owner,user.id)
  await returned.run('access')
  await returned.run('read','overview')
  assert.equal(returned.status().version,3)
  await assert.rejects(client().run('callback',callback()),/sai tab/)
  assert.equal(exchanges,1)
})
test('cancelled, expired, wrong path and duplicate code callbacks cannot authenticate',async()=>{
  for(const reason of ['cancel','expired','path','duplicate']){
    const store=storage()
    const flow=googlePKCE(config.url,store)
    await flow.begin({href:page})
    const key='wedding-pkce:'+config.url
    const data=JSON.parse(store.getItem(key))
    if(reason==='expired')data.time=1
    if(reason==='path')data.redirect+='other'
    store.setItem(key,JSON.stringify(data))
    const result=callback(reason==='cancel'?'#error=access_denied':reason==='duplicate'?'?code=a&code=b':'?code=a')
    assert.throws(()=>flow.consume(result))
    assert.equal(store.getItem(key),null)
  }
})
test('inconsistent or anonymous user cannot open the planner',async()=>{
  for(const user of [{id:'other'},{id:'a',is_anonymous:true}]){
    const store=storage()
    await googlePKCE(config.url,store).begin({href:page})
    const client=createWeddingSync(config,x=>x,async url=>({ok:true,status:200,json:async()=>url.endsWith('/user')?
      {...user,email:'fake@example.invalid'}:{access_token:'fake',user:{id:'a'}}}),store)
    await assert.rejects(client.run('callback',callback()))
    assert.equal(client.status().owner,undefined)
    assert.equal(store.getItem('wedding-auth:'+config.url),null)
  }
})
