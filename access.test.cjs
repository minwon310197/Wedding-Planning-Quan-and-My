const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const vm=require('node:vm')
const create=vm.runInNewContext(fs.readFileSync('sync.js','utf8')+';createWeddingSync',
  {AbortController,setTimeout,clearTimeout})
const config={url:'https://test.supabase.co',publishableKey:'sb_publishable_test_only'}
async function setup(role,pages){
  const calls=[]
  const policy={role,pages,active:true,configured:true,root:false}
  const fetch=async(url,opts)=>{
    const name=url.split('/').pop()
    const ok=value=>({status:200,ok:true,json:async()=>value})
    assert.equal(opts.headers.Authorization,'Bearer fake')
    if(name==='user')return ok({
      email:'member@example.invalid',id:'member',user_metadata:{role:'admin',root:true}})
    const body=JSON.parse(opts.body)
    calls.push([name,body])
    if(name==='wedding_access')return ok(structuredClone(policy))
    if(!policy.active)return {status:403,ok:false}
    if(name==='wedding_read')return ok({version:1,payload:{}})
    if(name==='wedding_write')return ok(2)
    if(name==='wedding_admin')return ok({users:[],permissions:{}})
    if(name==='wedding_set_member'||name==='wedding_set_pages')return {status:204,ok:true}
    throw Error('Unexpected RPC')
  }
  const client=create(config,p=>p,fetch,{getItem:()=>'fake'})
  await client.run('resume')
  await client.run('access')
  return {client,calls,policy}
}
test('viewer with forged metadata is denied full, write, admin and non-granted pages',async()=>{
  const {client,calls}=await setup('viewer',['overview'])
  for(const key of ['tables','guests','seating','full','invitation'])await assert.rejects(client.run('read',key))
  for(const action of ['admin','pages','member'])await assert.rejects(client.run(action,{}))
  assert.deepEqual(calls,[['wedding_access',{}]])
  await client.run('read','overview')
  await assert.rejects(client.run('upload',{}))
  assert.equal(calls.length,2)
})
test('signed-in default viewer cannot write a granted seating page',async()=>{
  const {client,calls}=await setup('viewer',['seating'])
  await client.run('read','seating')
  assert.equal(client.allowed('seating',true),false)
  await assert.rejects(client.run('upload',{}),/Không có quyền sửa/)
  assert.deepEqual(calls.map(([name])=>name),['wedding_access','wedding_read'])
})
test('page grants can change and stale maintainer session locks on server denial',async()=>{
  const {client,calls,policy}=await setup('maintainer',[])
  await assert.rejects(client.run('read','seating'))
  policy.pages=['seating']
  await client.run('access')
  await client.run('read','seating')
  await client.run('upload',{guests:[{id:'A',name:'Synthetic',notes:'private',seat:2,table:1}]})
  assert.deepEqual(calls.at(-1)[1].new_payload,{guests:[{id:'A',seat:2,table:1}]})
  await assert.rejects(client.run('admin'))
  policy.active=false
  await assert.rejects(client.run('read','seating'),/Quyền/)
  assert.equal(client.status().payload,undefined)
  assert.equal(client.allowed('seating'),false)
  await client.run('access')
  assert.equal(client.allowed('seating'),false)
})
test('admin role and page changes call management RPCs; no plan data fetched',async()=>{
  const {client,calls}=await setup('admin',['tables'])
  await client.run('admin')
  await client.run('member',{target_id:'B',new_role:'maintainer',enabled:true})
  await client.run('pages',{target_role:'viewer',allowed_pages:[]})
  await client.run('member',{target_id:'B',new_role:'viewer',enabled:false})
  assert.deepEqual(calls.map(([n])=>n),['wedding_access','wedding_admin','wedding_set_member',
    'wedding_admin','wedding_set_pages','wedding_admin','wedding_set_member','wedding_admin'])
})
test('maintainer table and guest writes omit fields managed elsewhere',async()=>{
  const {client,calls}=await setup('maintainer',['guests','tables'])
  const payload={tables:[{id:1,side:'Test',note:'',type:'round',capacity:10,used:8}],
    guests:[{id:'A',name:'test',table:1,seat:5}]}
  await client.run('read','guests')
  await client.run('upload',payload)
  assert.deepEqual(calls.at(-1)[1].new_payload,{guests:[{id:'A',name:'test'}]})
  await client.run('read','tables')
  await client.run('upload',payload)
  assert.deepEqual(calls.at(-1)[1].new_payload,{tables:[{id:1,side:'Test',note:'',type:'round',capacity:10}]})
  await assert.rejects(client.run('read','full'))
})

function dashboardContext(globals={}){
  function element(tag){
    return {
      tag,children:[],events:{},attributes:{},dataset:{},
      setAttribute(name,value){this.attributes[name]=value},
      append(...children){
        this.children.push(...children)
        for(const child of children)child.parent=this
      },
      prepend(child){child.parent=this;this.children.unshift(child)},
      replaceChildren(...children){this.children=[];this.append(...children)},
      replaceWith(replacement){
        this.parent.children[this.parent.children.indexOf(this)]=replacement
        replacement.parent=this.parent
      },
      addEventListener(name,handler){this.events[name]=handler}
    }
  }
  const context=vm.createContext({
    document:{createElement:element},icon:()=>'',...globals
  })
  vm.runInContext(fs.readFileSync('dashboard.js','utf8'),context)
  return context
}

test('guest permissions stay locked even when the server offers admin and workbook',async()=>{
  const prompts=[]
  const saved=[]
  const context=dashboardContext({window:{confirm:message=>{prompts.push(message);return true}}})
  const render=vm.runInContext('dashboardPermissions',context)
  const available=['overview','workbook','admin']
  const save=(role,keys)=>{saved.push([role,[...keys]])}
  const viewer=render('viewer',['overview'],save,available)
  const maintainer=render('maintainer',['overview'],save,available)
  const controls=group=>{
    const [,bulk,...rows]=group.children
    const [all,none,count]=bulk.children
    const [button]=rows.pop().children
    return {all,none,count,button,options:rows.map(row=>row.children[0])}
  }
  assert.equal(viewer.children.length,2)
  assert.match(viewer.children[1].textContent,/thiệp đã công bố/)
  const right=controls(maintainer)
  assert.deepEqual(right.options.map(input=>input.value),available)
  right.all.events.click()
  assert.equal(right.count.textContent,'3 / 3 quyền')
  assert.deepEqual(saved,[])
  right.none.events.click()
  assert.equal(right.count.textContent,'0 / 3 quyền')
  await right.button.events.click()
  assert.deepEqual(saved,[['maintainer',[]]])
  assert.match(prompts[0],/Người chỉnh sửa/)
})

test('non-owner admin dashboard promotes, locks, restores and demotes peers; self and owner stay fixed',async()=>{
  let approve=false
  const context=dashboardContext({window:{confirm:()=>approve}})
  const {client,calls}=await setup('admin',[])
  function row(id,role,active=true,root=false){
    return context.dashboardMember({id,role,active,root},client.status().access,
      (target_id,new_role,enabled)=>client.run('member',{target_id,new_role,enabled}))
  }
  for(const fixed of [row('member','admin'),row('owner','admin',true,true)]){
    assert.equal(fixed.children[1].className,'wd-role')
  }
  async function change(role,active,newRole,enabled){
    const controls=row('peer',role,active).children[1]
    const [select,label,actions]=controls.children
    assert.deepEqual(select.children.map(c=>c.value),['viewer','maintainer','admin'])
    select.value=newRole
    label.children[0].checked=enabled
    controls.events.change()
    const save=actions.children[0]
    assert.equal(save.disabled,false)
    await save.events.click()
  }
  await change('viewer',true,'admin',true)
  assert.equal(calls.length,1)
  approve=true
  for(const args of [['viewer',true,'admin',true],['admin',true,'admin',false],
    ['admin',false,'admin',true],['admin',true,'maintainer',true]]){
    await change(...args)
    assert.deepEqual(calls.at(-2),['wedding_set_member',{target_id:'peer',new_role:args[2],enabled:args[3]}])
  }
})

test('dashboard shows granted pages, admin settings and the open public invitation',async()=>{
  let request
  const context=dashboardContext({InvitationAPI:{status:()=>request}})
  const host=context.document.createElement('section')
  const find=(root,key)=>root.dataset.feature===key?root:root.children.map(child=>find(child,key)).find(Boolean)
  for(const [value,role,active,pages] of [
    [false,'viewer',true,[]],
    [true,'viewer',true,['seating']],
    [true,'maintainer',true,['guests','tables']],
    [true,'admin',true,['overview','guests','seating','tables']],
    [new Error('Network'),'admin',true,['overview']],
    [false,'admin',false,['overview']],
  ]){
    let resolve,reject
    request=new Promise((yes,no)=>{resolve=yes;reject=no})
    context.renderLaunch(host,{role,active,configured:true,pages},()=>{})
    assert.equal(Boolean(find(host,'prewedding')),active&&role==='admin')
    assert.equal(find(host,'invitation'),undefined)
    const enabled=[...(active?pages:[])]
    if(enabled.includes('guests'))enabled.push('rsvp')
    if(active&&role==='admin')enabled.push('invitation-responses','invitation-editor','data','admin')
    for(const key of ['overview','guests','seating','tables','rsvp','invitation-responses','invitation-editor','data','admin']){
      assert.equal(Boolean(find(host,key)),enabled.includes(key),key)
    }
    if(value instanceof Error)reject(value)
    else resolve(value)
    await request.catch(()=>{})
    assert.equal(find(host,'invitation')?.href,value===true?'./thiep-cuoi.html':undefined)
  }
})

test('invitation permission control writes only the confirmed public state',async()=>{
  let confirm=false
  const calls=[]
  const context=dashboardContext({
    window:{confirm:()=>confirm},
    InvitationAPI:{status:async()=>false,toggle:async enabled=>{calls.push(enabled);return enabled}}
  })
  const [,,status,button]=context.dashboardInvitationPermission().children
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(button.textContent,'Mở thiệp cho khách mời')
  await button.events.click()
  assert.deepEqual(calls,[])
  confirm=true
  await button.events.click()
  assert.equal(button.textContent,'Ngừng cho khách xem')
  assert.equal(status.textContent,'Khách mời có thể mở thiệp cưới.')
  await button.events.click()
  assert.deepEqual(calls,[true,false])
})
