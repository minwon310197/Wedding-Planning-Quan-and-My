const test=require('node:test')
const assert=require('node:assert/strict')
const vm=require('node:vm')
const factory=vm.runInNewContext(require('node:fs').readFileSync('drafts.js','utf8')+'\ncreateWeddingDrafts',{crypto:require('node:crypto'),structuredClone})

function fixture(){
  const map=new Map()
  const storage={
    get length(){return map.size},
    key:i=>[...map.keys()][i],
    setItem:(k,v)=>map.set(k,v),
    removeItem:k=>map.delete(k),
    getItem:k=>map.get(k)??null
  }
  const ctx={uid:'a',project:'site',can:true,warnings:0,storage}
  ctx.open=()=>factory(()=>ctx.uid?{id:ctx.uid,project:ctx.project,can:()=>ctx.can}:null,
    ()=>ctx.warnings++,()=>storage)
  ctx.bind=(app,version=1)=>{
    const entry={value:null}
    entry.binding=app.bind({kind:'guest',key:'add',label:'Guest',meta:{},version,
      read:()=>entry.value,restore:v=>{entry.value=v}})
    entry.type=v=>{entry.value=v;return entry.binding.capture()}
    return entry
  }
  return ctx
}

test('same browser never restores another owner, project or unauthorized page, including late callbacks',()=>{
  const ctx=fixture(), app=ctx.open(), a=ctx.bind(app)
  assert.ok(a.type('private A'))
  const row=app.list()[0]
  for(const uid of [null,'b','a:other']){
    ctx.uid=uid
    assert.equal(app.list().length,0)
    assert.equal(ctx.bind(app).value,null)
    assert.equal(a.type('late'),false)
    assert.equal(app.remove(row),false)
  }
  ctx.uid='a'
  ctx.project='other'
  assert.equal(app.list().length,0)
  ctx.project='site'
  ctx.can=false
  assert.equal(app.list().length,0)
  ctx.can=true
  assert.equal(ctx.bind(ctx.open()).value,'private A')
  assert.equal(ctx.bind(ctx.open(),2).value,null)
})
test('another tab saving or discarding cannot remove a newer draft',()=>{
  const ctx=fixture(),app=ctx.open()
  const a=ctx.bind(app)
  a.type('first')
  const b=ctx.bind(ctx.open())
  a.type('newer')
  assert.equal(b.binding.discard(),false)
  assert.ok(b.type('independent'))
  assert.equal(app.list().length,2)
  a.binding.dispose()
  assert.equal(a.type('late'),false)
  assert.ok(a.binding.discard())
  assert.equal(ctx.bind(app).value,'independent')
})
test('quota failure preserves last complete record and reports failure',()=>{
  const ctx=fixture(),app=ctx.open(),a=ctx.bind(app)
  a.type('saved')
  ctx.storage.setItem=()=>{throw Error('quota')}
  assert.equal(a.type('too large'),false)
  assert.equal(ctx.warnings,1)
  assert.equal(ctx.bind(app).value,'saved')
})
