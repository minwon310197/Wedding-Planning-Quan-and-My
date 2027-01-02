'use strict'
/*
 * Phát dần video trong kho riêng. Thẻ <video> không gửi được header quyền, nên trang xin ./remote-stream/<tệp>,
 * còn ở đây gọi kho với header do chính trang đó cấp cho từng lần đọc. Không lưu tệp, không lưu quyền.
 */
const file=/\/remote-stream\/([a-f0-9-]{36}\.[a-z0-9]{1,10})$/
self.addEventListener('install',()=>self.skipWaiting())
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()))
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url)
  const match=url.origin===self.location.origin&&file.exec(url.pathname)
  if(match)event.respondWith(read(event,match[1],Number(url.searchParams.get('size'))).catch(()=>Response.error()))
})
function access(client,path){
  return new Promise((resolve,reject)=>{
    const {port1,port2}=new MessageChannel()
    const timer=setTimeout(()=>reject(Error('timeout')),4000)
    port1.onmessage=({data})=>{clearTimeout(timer);data?resolve(data):reject(Error('denied'))}
    client.postMessage({stream:path},[port2])
  })
}
async function read(event,path,size){
  const client=await self.clients.get(event.clientId)
  if(!client||!Number.isSafeInteger(size)||size<1)throw Error('invalid')
  const {src,headers}=await access(client,path)
  const range=/^bytes=(\d+)-(\d*)$/.exec(event.request.headers.get('range')||'bytes=0-')
  if(!range)throw Error('range')
  const from=Number(range[1]), to=Math.min(size-1,range[2]?Number(range[2]):size-1)
  if(from>to)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+size}})
  const publicDrive=Boolean(headers['X-Goog-Api-Key'])
  const res=await fetch(src,{referrerPolicy:publicDrive?'origin':'no-referrer',headers:{...headers,Range:'bytes='+from+'-'+to},redirect:'error',credentials:'omit',cache:'no-store',signal:event.request.signal})
  if(path.endsWith('.drive')&&[401,403,404].includes(res.status))client.postMessage({driveStatus:res.status,publicDrive,path})
  if(res.status!==206&&!(res.status===200&&from===0&&to===size-1))throw Error('status '+res.status)
  const length=res.headers.get('Content-Length')
  if(length!==null&&Number(length)!==to-from+1)throw Error('unexpected range length')
  return new Response(res.body,{status:206,headers:{
    'Content-Type':res.headers.get('Content-Type')||'video/mp4','Accept-Ranges':'bytes','Cache-Control':'no-store',
    'Content-Length':String(to-from+1),'Content-Range':'bytes '+from+'-'+to+'/'+size
  }})
}
