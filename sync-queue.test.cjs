const assert=require('node:assert/strict')
const test=require('node:test')
const {createSyncQueue}=require('./js/sync-queue.js')

test('undo restores a deleted entity into subsequent snapshots without discarding other edits',async()=>{
  const writes=[]
  const queue=createSyncQueue({namespace:'undo',debounce:1,changed(){},
    async send(row){writes.push(row);return row.expected+1}
  })
  queue.bind('owner')
  const deleted=queue.enqueue('guests',[{id:'B',name:'Old'}],{expected:4,delay:5000,undo:true})
  queue.enqueue('guests',[{id:'B',name:'New'}],{expected:4})
  assert.equal(queue.cancel(deleted,rows=>[{id:'A',name:'Restored'},...rows]),true)
  const limit=Date.now()+1000
  while(!writes.length&&Date.now()<limit)await new Promise(resolve=>setTimeout(resolve,5))
  assert.deepEqual(writes.map(row=>[row.expected,row.payload]),[[4,[{id:'A',name:'Restored'},{id:'B',name:'New'}]]])
  assert.equal(queue.status().count,0)
})

test('writes queued during an in-flight request use its acknowledged version in FIFO order',async()=>{
  const order=[]
  let release, completed
  const begin=new Promise(resolve=>{release=resolve})
  const flushed=new Promise(resolve=>{completed=resolve})
  const queue=createSyncQueue({namespace:'fifo',debounce:1,changed(status){
    if(order.length===3&&!status.count)completed()
  },async send(row){
    order.push([row.key,row.expected,row.payload])
    if(row.payload==='first')await begin
    return row.expected===undefined?undefined:row.expected+1
  }})
  queue.bind('owner')
  queue.enqueue('plan','first',{expected:10})
  while(!order.length)await new Promise(resolve=>setTimeout(resolve,1))
  queue.enqueue('wish','approved')
  queue.enqueue('plan','second',{expected:10})
  queue.enqueue('plan','third',{expected:10})
  release()
  await flushed
  assert.deepEqual(order,[['plan',10,'first'],['wish',undefined,'approved'],['plan',11,'third']])
})
