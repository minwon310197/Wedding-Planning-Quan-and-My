'use strict'
;(() => {
  const $ = id => document.getElementById(id)
  const {url,publishableKey} = window.weddingConfig
  const key='remote:'+url
  const grant = location.hash.slice(1)
  if (grant) {
    history.replaceState(null,'',location.pathname+'?receiver')
    sessionStorage.setItem(key,grant)
  }
  const [kind,secret] = location.search==='?receiver'
    ? (sessionStorage.getItem(key)||'invalid').split(':') : ['admin']
  const display=kind==='display', admin=kind==='admin'
  const authKey='wedding-auth:'+url
  const token=admin && sessionStorage.getItem(authKey)
  const headers={apikey:publishableKey}
  if(token) headers.Authorization='Bearer '+token
  let drift=0, clock, closed=false, timer, socket, heartbeat, player, controls, libraryUI
  let devices=[],library,version,prepared=0,progress='',loading=null,current,started=false
  const now=()=>Date.now()+drift
  const pickedKey=key+':screens'
  const selected=new Set()
  const targets=()=>devices.filter(d=>d.kind==='display'&&selected.has(d.id))
  const online=d=>now()-d.seen<12000
  const getState=()=>{
    const first=targets().find(online)||targets()[0]
    return {...first?.state,status:first?.status,seen:first?.seen}
  }
  function notify(message){
    $('toast').textContent=message
    $('toast').hidden=false
    clearTimeout(timer)
    timer=setTimeout(()=>$('toast').hidden=true,5000)
  }
  function action(fn){
    return async event=>{
      const button=event.currentTarget
      button.disabled=true
      try{await fn(event)}catch(e){notify(e.message)}
      finally{button.disabled=false}
    }
  }
  function node(tag,text,attrs={}){
    const el=document.createElement(tag)
    if(text!=null)el.textContent=text
    return Object.assign(el,attrs)
  }
  function signal(text,ok){
    $('signal').textContent=text
    $('signal').dataset.ok=ok
  }
  // Keep the sample with the shortest round trip. Following every sample would nudge running videos back and forth.
  function tune(server,start){
    const rtt=Date.now()-start, offset=server-(Date.now()+start)/2
    if(rtt>2500)return
    const stale=!clock||Date.now()-clock.at>60000
    if(rtt<=(clock?.rtt??Infinity)||stale&&Math.abs(offset-drift)>rtt/2+20)drift=offset
    else if(!stale)return
    clock={rtt,at:Date.now()}
  }
  async function rpc(op,args={}){
    const deviceRpc=op==='reissue'||op==='check_link'
    if(closed)throw Error('Phiên đã đóng.')
    const start=Date.now()
    const res=await fetch(url+'/rest/v1/rpc/wedding_remote'+(deviceRpc?'_'+op:''),{
      method:'POST',headers:{...headers,'Content-Type':'application/json'},
      body:JSON.stringify(deviceRpc?{device_id:args.id,candidate:args.candidate}:{op,args:{...args,secret}}),signal:AbortSignal.timeout(12000)
    })
    if(!res.ok){
      if(res.status===422)throw Error('Tệp đang nằm trong nội dung phát. Hãy đổi nội dung hoặc dừng phát trên các màn hình trước khi xóa.')
      if([401,403].includes(res.status)){
        closed=true
        cancelPreload()
        direct.destroy()
        $('driveSettings').hidden=true
        resetDiskUrls()
        links.clear()
        saveLinks()
        $('hide').click()
        socket?.close()
        player?.destroy()
        controls?.destroy()
        libraryUI?.destroy()
        $('console').hidden=$('pages').hidden=$('join').hidden=$('stage').hidden=true
        $('desk').hidden=false
        $('error').textContent=admin
          ?'Phiên đã hết hạn hoặc tài khoản không còn quyền. Hãy đăng nhập lại bằng tài khoản quản trị.'
          :'Liên kết thiết bị không còn hiệu lực. Hãy xin người quản trị cấp liên kết mới.'
        signal('Mất kết nối',false)
        $('loginAgain').hidden=!admin
        if(!admin)sessionStorage.removeItem(key)
      }
      if(deviceRpc&&res.status===404)throw Error('Máy chủ chưa hỗ trợ quản lý link. Hãy sao chép link trên máy chiếu đang mở.')
      throw Error(res.status===409?'Có thay đổi từ máy khác. Kiểm tra lại trước khi gửi.':
        closed?$('error').textContent:res.status===404?'Chưa có dịch vụ trình chiếu. Kiểm tra migration Supabase.':'Không thể thực hiện yêu cầu ('+res.status+').')
    }
    const data=await res.json()
    if(closed)throw Error('Phiên đã đóng.')
    if(data.now)tune(data.now,start)
    return data
  }
  const bucket='/storage/v1/object/wedding-remote/'
  const drivePath=/^[a-f0-9-]{36}\.drive$/
  const driveEndpoint=url+'/functions/v1/wedding-remote-drive'
  const driveCached=new Map()
  async function drive(action,details={}){
    const res=await fetch(driveEndpoint,{
      method:'POST',headers:{...headers,'Content-Type':'application/json'},
      body:JSON.stringify({action,secret,...details}),signal:AbortSignal.timeout(20000)
    })
    const data=await res.json().catch(()=>({}))
    if(!res.ok)throw Error(data.error||(res.status===404?'Google Drive chưa được kết nối.':'Không truy cập được Google Drive.'))
    return data
  }
  let offline, manifest, batch=0, lastProblem='', transfer
  function cancelPreload(){
    batch++
    transfer?.abort()
    loading=null
    progress=''
  }
  const diskUrls=new Map(), directStreams=new Map()
  const direct=createDirectDrive(url,publishableKey,message=>{
    $('driveStatus').textContent=message
    if(started)notify(message)
  },()=>{
    $('driveDisconnect').hidden=!direct.connected
    $('driveConnect').textContent=direct.connected?'Đổi tài khoản Drive':'Kết nối Google Drive'
    directStreams.clear()
    if(direct.connected){
      deniedVideos.clear()
      $('proxyVideo').checked=false
      if(loading?.failed&&manifest)preload(manifest)
    }
  })
  $('driveConnect').onclick=$('hudConnect').onclick=action(()=>direct.connect())
  $('driveDisconnect').onclick=()=>direct.disconnect()
  $('proxyVideo').onchange=()=>{
    directStreams.clear()
    if(loading?.failed&&manifest)preload(manifest)
  }
  const useDirect=item=>item.type==='video'&&drivePath.test(item.path)&&!$('proxyVideo').checked
  const diskKey=item=>JSON.stringify([item.id,item.path,item.url,item.driveId,item.size,item.modifiedTime])
  function resetDiskUrls(){
    for(const src of diskUrls.values())URL.revokeObjectURL(src)
    diskUrls.clear()
  }
  async function showStorage(){
    const mode=offline.mode
    const names={browser:'Trình duyệt',folder:'Thư mục trên máy',none:'Chỉ phiên này'}
    for(const [id,value] of [['storeBrowser','browser'],['storeFolder','folder'],['storeNone','none']])
      $(id).setAttribute('aria-pressed',String(value===mode))
    $('storeClear').hidden=mode==='none'
    $('storeRestore').hidden=mode!=='folder'
    $('storeRetry').disabled=!manifest
    $('storeStatus').textContent=names[mode]
    if(mode==='none')return
    try{
      const {count,bytes}=await offline.stats()
      if(offline.mode===mode)$('storeStatus').textContent=names[mode]+' · '+count+' tệp · '+(bytes/1048576).toFixed(1)+' MiB'
    }catch(e){$('storeStatus').textContent=e.message}
  }
  async function setupOffline(id){
    const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(url+'|'+(id||secret)))
    offline=createRemoteOffline(Array.from(new Uint8Array(hash).slice(0,12),v=>v.toString(16).padStart(2,'0')).join(''))
    $('offlineSettings').hidden=false
    $('storeFolder').hidden=!window.showDirectoryPicker
    $('storeBrowser').hidden=!navigator.storage?.getDirectory
    for(const [button,mode] of [['storeBrowser','browser'],['storeFolder','folder'],['storeNone','none'],['storeRestore','restore']]){
      $(button).onclick=action(async()=>{
        if(mode==='restore')await offline.restore()
        else await offline.select(mode)
        cancelPreload()
        resetDiskUrls()
        showStorage()
        if(manifest&&mode!=='none')await preload(manifest)
      })
    }
    $('storeRetry').onclick=action(()=>preload(manifest))
    $('storeClear').onclick=action(async()=>{
      if(!confirm('Xóa bản ngoại tuyến của màn hình này tại nơi lưu đang chọn? Tệp gốc vẫn được giữ nguyên.'))return
      cancelPreload()
      resetDiskUrls()
      await offline.clear()
      await offline.select('none')
      paintJoin()
      await showStorage()
    })
    showStorage()
  }
  async function diskUrl(item){
    if(!offline||offline.mode==='none')return
    const key=diskKey(item)
    if(!diskUrls.has(key)){
      const file=await offline.get(item)
      if(!file||closed)return
      if(!diskUrls.has(key))diskUrls.set(key,URL.createObjectURL(file))
    }
    return diskUrls.get(key)
  }
  const tickets=new Map(), deniedVideos=new Set()
  async function driveMedia(asset){
    const saved=tickets.get(asset.path)
    if(saved&&Date.now()-saved.at<600000)return saved
    const {ticket,rendered,browserKey,resourceKey}=await drive('play',{id:asset.driveId})
    if(typeof ticket!=='string'||!ticket)throw Error('Thiếu quyền phát tệp Drive.')
    const link=driveEndpoint+'?media='+encodeURIComponent(ticket)
    const media={url:link,browserKey,resourceKey,at:Date.now(),rendered:rendered===true}
    tickets.set(asset.path,media)
    return media
  }
  async function upload(file){
    if(file.size>52428800)throw Error('Mỗi tệp trình chiếu tối đa 50 MiB.')
    const ext=file.name.split('.').pop().toLowerCase()
    if(!/^[a-z0-9]{1,10}$/.test(ext))throw Error('Tên tệp cần có phần mở rộng.')
    const path=crypto.randomUUID()+'.'+ext
    const mime={jpg:'image/jpeg',jpeg:'image/jpeg',m4v:'video/mp4',mov:'video/quicktime',
      oga:'audio/ogg',m4a:'audio/mp4',mp3:'audio/mpeg'}[ext]||
      (/^(mp4|webm)$/.test(ext)?'video/':/^(avif|gif|png|webp)$/.test(ext)?'image/':'audio/')+ext
    const res=await fetch(url+bucket+path,{method:'POST',headers:{...headers,'Content-Type':mime},body:file})
    if(!res.ok)throw Error('Không tải được '+file.name+' ('+res.status+'). Kiểm tra định dạng và giới hạn dung lượng Storage.')
    return path
  }
  // Only read local photos or objects in our private bucket. Never forward access headers to media URLs.
  const loaded=new Map()
  const assetsRoot=new URL('./assets/',document.baseURI).href
  const bucketFile=path=>url+'/storage/v1/object/authenticated/wedding-remote/'+path
  const access=()=>({...headers,...(secret?{'x-remote-secret':secret}:{})})
  const local=link=>{
    const src=new URL(link,document.baseURI).href
    if(!src.startsWith(assetsRoot))throw Error('Ảnh ngoài thư viện.')
    return src
  }
  // Album photos that also have a larger copy for the big screen.
  const crisp=link=>display?link.replace(/bo-anh\/(pre-(?:0[1-9]|10|12|1[6-9]|2[01245]|30)\.webp)$/,'trinh-chieu/$1'):link
  async function fetchBlob(src,name,init={}){
    const res=await fetch(src,{redirect:'error',...init})
    if(!res.ok)throw Error('Không tải được '+(name||'tệp')+' ('+res.status+')')
    const blob=await res.blob()
    if(!blob.size||closed)throw Error('Không đọc được tệp.')
    return blob
  }
  function checkPath(path){
    if(!/^[a-zA-Z0-9_-]+\.[a-zA-Z0-9]+$/.test(path))throw Error('Đường dẫn không hợp lệ.')
  }
  // Keep the whole file in this tab.
  function keep(asset){
    const {path}=asset
    if(path)checkPath(path)
    const src=path?bucketFile(path):local(asset.url)
    if(!loaded.has(src)){
      const entry={url:''}
      const larger=path?src:local(crisp(asset.url))
      entry.task=(path?fetchBlob(src,asset.name,{headers:access()}):
        fetchBlob(larger,asset.name).catch(e=>{if(larger===src)throw e;return fetchBlob(src,asset.name)}))
        .then(blob=>entry.url=URL.createObjectURL(blob)).catch(e=>{loaded.delete(src);throw e})
      loaded.set(src,entry)
    }
    return loaded.get(src).task
  }
  // A video starts while it downloads. If the browser cannot stream it, fall back to the whole file.
  const streaming=new Set(), wholeOnly=new Set()
  async function resolveFile(asset){
    if(closed)throw Error('Phiên đã đóng.')
    const {path}=asset
    const stored=await diskUrl(asset)
    if(stored)return stored
    if(drivePath.test(path)){
      if(driveCached.has(path))return driveCached.get(path).url
      if(!useDirect(asset))return (await driveMedia(asset)).url
      const media=await driveMedia(asset)
      if(!direct.connected&&!media.browserKey){
        deniedVideos.add(path)
        $('driveSettings').open=true
        if(started)notify('Kết nối Drive trên máy chiếu để phát video.')
        throw Error('Chưa kết nối Drive.')
      }
      deniedVideos.delete(path)
      if(asset.size&&navigator.serviceWorker&&!navigator.serviceWorker.controller){
        await Promise.race([navigator.serviceWorker.ready,new Promise(resolve=>setTimeout(resolve,2000))])
      }
      if(asset.size&&navigator.serviceWorker?.controller){
        directStreams.set(path,{asset,media})
        return new URL('./remote-stream/'+path+'?size='+asset.size,document.baseURI).href
      }
      if(offline&&offline.mode!=='none'){
        await saveOffline(asset,()=>!closed,AbortSignal.timeout(1800000))
        const saved=await diskUrl(asset)
        if(saved)return saved
        throw Error('Không mở được bản ngoại tuyến.')
      }
      await keepDrive(asset,()=>!closed)
      return driveCached.get(path).url
    }
    if(path&&asset.type==='video'&&asset.size&&!loaded.get(bucketFile(path))?.url&&!wholeOnly.has(path)&&navigator.serviceWorker?.controller){
      checkPath(path)
      streaming.add(path)
      return new URL('./remote-stream/'+path+'?size='+asset.size,document.baseURI).href
    }
    return keep(asset)
  }
  resolveFile.failed=({path})=>{
    if(directStreams.delete(path)){
      // A failed seek must not silently turn into a whole-file download.
      return false
    }
    if(streaming.delete(path)){
      wholeOnly.add(path)
      return true
    }
    // A long film can outlive its Drive ticket. Ask for a new one straight away.
    const old=tickets.get(path)
    tickets.delete(path)
    return Boolean(old&&Date.now()-old.at>60000)
  }
  if(navigator.serviceWorker){
    navigator.serviceWorker.onmessage=({data,ports:[port],source})=>{
      if(!source||source!==navigator.serviceWorker.controller)return
      if(data?.driveStatus&&data.publicDrive&&directStreams.has(data.path)){
        deniedVideos.add(data.path)
        $('driveSettings').open=true
        $('driveStatus').textContent='Không mở được video công khai. Kiểm tra quyền chia sẻ hoặc kết nối Google Drive.'
        notify($('driveStatus').textContent)
        return
      }
      if(data?.driveStatus===401&&direct.connected)direct.disconnect('Phiên Drive hết hạn. Kết nối lại để tiếp tục.')
      if(data?.driveStatus===403)notify('Tài khoản Drive chưa có quyền đọc video.')
      if(!port||typeof data?.stream!=='string')return
      const item=directStreams.get(data.stream)
      if(item){
        const {asset,media}=item
        port.postMessage(!closed&&(direct.connected||media.browserKey)&&useDirect(asset)?direct.request(asset,media):null)
        return
      }
      port.postMessage(!closed&&streaming.has(data.stream)?{src:bucketFile(data.stream),headers:access()}:null)
    }
    navigator.serviceWorker.register('./remote-sw.js',{scope:'./remote.html'}).catch(()=>{})
  }
  // Small pictures for lists, a few at a time so they never crowd out a command.
  const thumbs=new Map(), line=[]
  let drawing=0
  function inLine(task){
    return new Promise((resolve,reject)=>{
      line.push(()=>task().then(resolve,reject).finally(()=>{drawing--;step()}))
      step()
    })
  }
  function step(){
    while(drawing<4&&line.length){drawing++;line.shift()()}
  }
  async function makeThumb(asset){
    let blob, whole=false
    if(asset.thumbPath){
      checkPath(asset.thumbPath)
      blob=await fetchBlob(bucketFile(asset.thumbPath),asset.name,{headers:access()})
    }else if(drivePath.test(asset.path)){
      const {ticket,thumb}=await drive('play',{id:asset.driveId,size:480})
      if(!thumb&&asset.type!=='image')throw Error('Chưa có hình xem trước.')
      blob=await fetchBlob(driveEndpoint+'?media='+encodeURIComponent(ticket),asset.name)
      whole=!thumb
    }else{
      if(asset.type!=='image')throw Error('Chưa có hình xem trước.')
      checkPath(asset.path)
      blob=await fetchBlob(bucketFile(asset.path),asset.name,{headers:access()})
      whole=true
    }
    return URL.createObjectURL(whole?await remoteShrink(blob,480).catch(()=>blob):blob)
  }
  async function resolveThumb(asset){
    if(!asset.path)return local(asset.thumb||asset.url)
    const id=asset.thumbPath||asset.path
    if(!thumbs.has(id))thumbs.set(id,inLine(()=>makeThumb(asset)).catch(e=>{thumbs.delete(id);throw e}))
    return thumbs.get(id)
  }
  const driveLimit=600*1024*1024
  let driveUsed=0
  async function keepDrive(item,still){
    if(driveCached.has(item.path))return
    const expected=Number(item.size)
    if(!Number.isSafeInteger(expected)||expected<=0||expected+driveUsed>driveLimit)throw Error('Tệp vượt giới hạn tải trước.')
    driveUsed+=expected
    try{
      const media=await driveMedia(item)
      if(!still()||closed)throw Error('Lượt tải đã dừng.')
      const rendered=item.type==='image'&&media.rendered
      const signal=AbortSignal.timeout(Math.max(120000,expected/250))
      const res=useDirect(item)?await direct.download(item,signal,media):await fetch(media.url,{signal})
      if(!res.ok||(!rendered&&Number(res.headers.get('Content-Length'))!==expected))throw Error('Không xác minh được kích thước tệp Drive.')
      const blob=await res.blob()
      // Drive's browser-compatible image has a different size from the HEIC original.
      if(rendered ? !blob.size||!blob.type.startsWith('image/')||driveUsed-expected+blob.size>driveLimit : blob.size!==expected)
        throw Error('Kích thước hoặc định dạng tệp Drive không hợp lệ.')
      if(!still()||closed||driveCached.has(item.path))throw Error('Lượt tải tệp đã thay đổi.')
      driveCached.set(item.path,{url:URL.createObjectURL(blob),size:blob.size})
      driveUsed+=blob.size-expected
    }catch(e){driveUsed-=expected;throw e}
  }
  async function saveOffline(item,still,signal){
    if(await offline.get(item))return
    if(!still())return
    let response,rendered=false
    if(drivePath.test(item.path)){
      const media=await driveMedia(item)
      rendered=media.rendered
      response=useDirect(item)?await direct.download(item,signal,media):await fetch(media.url,{signal})
    }else if(item.path){
      checkPath(item.path)
      response=await fetch(bucketFile(item.path),{headers:access(),redirect:'error',signal})
    }else{
      const src=local(item.url), large=local(crisp(item.url))
      response=await fetch(large,{signal})
      if(!response.ok&&large!==src)response=await fetch(src,{signal})
      if(large!==src)rendered=true
    }
    await offline.put(item,response,still,{rendered})
  }
  async function gather(items,workers,still,done=()=>{},persist=false){
    const queue=[...items]
    await Promise.all(Array.from({length:workers},async()=>{
      while(queue.length&&still()&&!closed){
        const item=queue.shift()
        let ok=true
        try{
          if(persist)await saveOffline(item,still,transfer.signal)
          else if(!await diskUrl(item))await(drivePath.test(item.path)?keepDrive(item,still):keep(item))
        }catch(e){ok=false;if(still())lastProblem=e.message}
        if(still())done(ok)
      }
    }))
  }
  const onAir=state=>[state.visual,state.music,state.visual?.fallback].flatMap(channel=>{
    const items=channel?.items||[], from=channel?.index||0
    return [...items.slice(from),...items.slice(0,from)]
  })
  // What is on air comes first, so the show is safe before the rest of the library arrives.
  async function preload(items){
    cancelPreload()
    const id=batch
    transfer=new AbortController()
    lastProblem=''
    const persist=offline.mode!=='none'
    let count=0,failed=0
    const first=new Set(onAir(current.state).map(item=>item.id))
    const order=[...items].sort((a,b)=>first.has(b.id)-first.has(a.id))
    loading={done:0,total:order.length,failed:0}
    $('storeRetry').disabled=true
    await gather(order,3,()=>batch===id&&!closed,ok=>{
      count++
      if(!ok)failed++
      loading={done:count,total:order.length,failed}
      progress='Đã tải '+(count-failed)+'/'+order.length+(failed?' · '+failed+' lỗi':'')
      paintJoin()
    },persist)
    if(id===batch&&offline)await showStorage()
  }
  // Without being asked, fetch the photos and songs that are about to play.
  let airing=''
  function readAhead(){
    const items=onAir(current.state).filter(item=>item.type!=='video').slice(0,40)
    const id=JSON.stringify(items.map(item=>item.id))
    if(id===airing)return
    airing=id
    setTimeout(()=>gather(items,2,()=>airing===id),1500)
  }
  function pick(edit){
    edit()
    sessionStorage.setItem(pickedKey,JSON.stringify([...selected]))
    paintTargets()
    controls.refresh()
  }
  function condition(d){
    const s=d.status||{}
    if(!online(d))return ['off','Ngoại tuyến']
    if(s.driveRequired)return ['warn','Máy chiếu cần kết nối Google Drive']
    if(!s.started)return ['wait','Chờ bấm Bắt đầu']
    if(s.autoplayBlocked)return ['warn','Cần nhấn vào màn hình để bật tiếng']
    if(s.error)return ['warn','Lỗi: '+s.error]
    if(s.rev!==d.state.rev)return ['wait','Đang nhận lệnh']
    if(s.loading)return ['wait','Đang tải']
    if(s.localPaused)return ['warn','Đang tạm dừng tại máy']
    return ['on',s.type==='black'?'Màn đen':s.visualName||'Sẵn sàng']
  }
  let groupKey=''
  function paintTargets(){
    const screens=devices.filter(d=>d.kind==='display')
    const ready=screens.filter(online).length
    signal(!screens.length?'Chưa có màn hình':ready+'/'+screens.length+' màn hình',ready>0)
    // A group of one, or of everyone, would only repeat another button.
    const size=group=>screens.filter(d=>d.group===group).length
    const groups=screens.length>1?['',...new Set(screens.map(d=>d.group).filter(group=>group&&size(group)>1&&size(group)<screens.length))]:[]
    if(groupKey!==JSON.stringify(groups)){
      groupKey=JSON.stringify(groups)
      $('groups').replaceChildren(...groups.map(group=>node('button',group||'Tất cả',{type:'button',onclick:()=>pick(()=>{
        selected.clear()
        devices.filter(d=>d.kind==='display'&&(!group||d.group===group)).forEach(d=>selected.add(d.id))
      })})))
    }
    $('groups').hidden=!groups.length
    groups.forEach((group,index)=>{
      const members=screens.filter(d=>!group||d.group===group)
      $('groups').children[index].setAttribute('aria-pressed',
        String(members.length===targets().length&&members.every(d=>selected.has(d.id))))
    })
    const host=$('targets')
    for(const d of screens){
      let row=document.getElementById('d-'+d.id)
      if(!row){
        row=node('label',null,{className:'target',id:'d-'+d.id})
        const input=node('input',null,{type:'checkbox',onchange:()=>pick(()=>{
          if(input.checked)selected.add(d.id)
          else selected.delete(d.id)
        })})
        row.append(input,node('strong'),node('small'),node('progress',null,{max:1}))
        host.append(row)
      }
      const [state,text]=condition(d)
      const [input,name,detail,bar]=row.children
      row.dataset.state=state
      input.checked=selected.has(d.id)
      name.textContent=d.name+(d.audio?' ♪':'')
      const load=online(d)&&d.status?.load
      const busy=load&&load.done<load.total
      detail.textContent=busy?'Tải trước '+load.done+'/'+load.total:
        text+(load?.failed?' · '+load.failed+' tệp chưa tải được':'')
      detail.title=detail.textContent
      bar.hidden=!busy
      if(busy)bar.value=load.done/load.total
    }
    for(const row of [...host.children])if(!screens.some(d=>'d-'+d.id===row.id))row.remove()
    $('screenTools').hidden=!screens.length
    $('selection').textContent=!screens.length?(admin?'Chưa có màn hình. Chọn Link màn chiếu để thêm máy.':'Chưa có màn hình nào.'):
      !targets().length?'Chọn màn hình nhận lệnh.':
      targets().length>1?'Điều khiển '+targets().length+' màn hình, xem theo '+(targets().find(online)||targets()[0]).name+'.':''
  }
  function paintJoin(){
    if(!display||started)return
    $('ready').textContent=!loading?'':loading.done<loading.total?'Đang tải trước '+loading.done+'/'+loading.total+'. Có thể bắt đầu ngay.':
      loading.failed?'Còn '+loading.failed+' tệp lỗi. '+lastProblem:'Đã tải trước toàn bộ '+loading.total+' tệp.'
  }
  function openPage(id){
    for(const media of $('console').querySelectorAll('audio,video'))media.pause()
    for(const tab of document.querySelectorAll('[data-page]')){
      const active=id===tab.dataset.page
      tab.hidden=!admin||(tab.dataset.page==='controls'?id==='controls':id!=='controls')
      $(tab.dataset.page).hidden=!active
    }
    scrollTo(0,0)
    if(id==='devices')registry()
    else $('hide').click()
    if(id==='library')libraryUI.refresh()
    if(id==='controls')controls.refresh()
  }
  const linkKey=key+':issued'
  const links=new Map()
  if(admin&&token){
    try{
      for(const [id,value] of JSON.parse(sessionStorage.getItem(linkKey)||'[]')){
        if(typeof id==='string'&&/^[0-9a-f]{64}$/.test(value))links.set(id,value)
      }
    }catch{links.clear()}
  }
  function saveLinks(){
    if(!admin)return
    try{
      if(links.size)sessionStorage.setItem(linkKey,JSON.stringify([...links]))
      else sessionStorage.removeItem(linkKey)
    }catch{notify('Không lưu được link trong tab này. Hãy sao chép ngay.')}
  }
  const deviceUrl=(kind,value)=>location.origin+location.pathname+'#'+kind+':'+value
  function showLink(d){
    if(closed||$('devices').hidden)return
    $('share').dataset.id=d.id
    $('shareName').textContent='Link riêng · '+d.name
    $('link').value=deviceUrl(d.kind,links.get(d.id))
    $('share').hidden=false
    $('share').scrollIntoView({block:'center'})
    $('copy').focus({preventScroll:true})
  }
  $('receiverCopy').onclick=$('hudCopy').onclick=action(async()=>{
    if(!display||!secret||closed)return
    await navigator.clipboard.writeText(deviceUrl(kind,secret))
    notify('Đã sao chép link màn chiếu.')
  })
  function registry(){
    $('registry').replaceChildren()
    for(const d of devices){
      const row=node('div',null,{className:'device'})
      const name=node('input',null,{value:d.name,maxLength:75})
      const group=node('input',null,{value:d.group||'',placeholder:'Nhóm',maxLength:40})
      name.setAttribute('aria-label','Tên thiết bị')
      group.setAttribute('aria-label','Nhóm')
      const audio=node('input',null,{type:'checkbox',checked:d.audio})
      const label=node('label',' Phát âm thanh')
      label.prepend(audio)
      row.append(node('strong',d.kind==='display'?'Màn hình':'Người điều khiển'),name)
      if(d.kind==='display')row.append(group,label)
      row.append(node('button','Lưu',{onclick:action(async()=>{
        await rpc('edit',{id:d.id,name:name.value.trim(),group:group.value.trim(),audio:audio.checked})
        await refresh()
        registry()
        notify('Đã lưu thiết bị.')
      })}),node('button','Thu hồi',{className:'danger',onclick:action(async()=>{
        if(!confirm('Ngắt quyền của '+d.name+'?'))return
        await rpc('revoke',{id:d.id})
        links.delete(d.id)
        saveLinks()
        await refresh()
        registry()
        $('hide').click()
      })}))
      const card=node('div',null,{className:'device-card'})
      const heading=node('div',null,{className:'screen-heading'})
      heading.append(node('strong',d.name))
      if(links.has(d.id))heading.append(node('button','Xem link',{onclick:action(async()=>{
        const candidate=links.get(d.id)
        const valid=await rpc('check_link',{id:d.id,candidate})
        if(links.get(d.id)!==candidate)return
        if(valid)return showLink(d)
        links.delete(d.id)
        saveLinks()
        $('hide').click()
        registry()
        notify('Link đã lưu hết hiệu lực. Hãy sao chép trên máy chiếu hoặc cấp lại.')
      })}))
      heading.append(node('button','Cấp lại link',{onclick:action(async()=>{
        if(!confirm('Cấp lại link cho “'+d.name+'”? Link cũ sẽ hết hiệu lực và máy đang dùng link đó sẽ bị ngắt. Tên và nội dung phát được giữ nguyên.'))return
        const result=await rpc('reissue',{id:d.id})
        links.set(d.id,result.secret)
        saveLinks()
        registry()
        showLink(d)
      })}))
      const settings=node('details')
      settings.append(node('summary',d.kind==='display'?'Tên, nhóm, âm thanh và thu hồi':'Người điều khiển · Cài đặt'),row)
      card.append(heading,settings)
      $('registry').append(card)
    }
  }
  let pending, again=false, first=true
  async function refresh(){
    if(closed)return
    if(pending){
      again=true
      await pending
      if(pending)return pending
      return
    }
    pending=read().finally(()=>{
      pending=null
      if(again&&!closed){
        again=false
        refresh().catch(report)
      }
    })
    return pending
  }
  function report(e){
    player?.setConnected(false)
    signal('Mất kết nối',false)
    if(!closed)$('error').textContent=e.message
  }
  function play(){
    if(!started)return
    player.apply(current.state,current.audio&&$('speaker').checked)
  }
  async function read(){
    if(display){
      const video=current?.state.visual?.type==='video'&&current.state.visual.items?.[current.state.visual.index||0]
      const driveRequired=Boolean(video&&useDirect(video)&&deniedVideos.has(video.path)&&!direct.connected&&!driveCached.has(video.path)&&
        !diskUrls.has(diskKey(video))&&(!offline||offline.mode==='none'||player?.status().error))
      const status={...player?.status(),started,progress,load:loading,driveRequired}
      const data=await rpc('poll',{status,prepare:prepared,rev:current?.state.rev})
      data.state??=current.state
      current=data
      if(!offline)await setupOffline(data.id)
      $('driveSettings').hidden=false
      if(driveRequired&&!started)$('driveSettings').open=true
      player?.setConnected(true)
      $('screenName').textContent=data.name
      $('join').hidden=started
      paintJoin()
      if(data.assets&&data.state.prepare!==prepared){
        prepared=data.state.prepare
        manifest=data.assets
        preload(manifest)
      }
      play()
      readAhead()
      paintHud()
    }else{
      const known=Object.fromEntries(devices.map(d=>[d.id,d.state.rev]))
      const data=await rpc('list',{version,known})
      // A reply that left before our last command must not undo it.
      devices=(data.devices||[]).map(d=>{
        const held=devices.find(prev=>prev.id===d.id)?.state
        return !d.state||held?.rev>d.state.rev?{...d,state:held}:d
      })
      if(admin&&links.size){
        for(const id of links.keys())if(!devices.some(d=>d.id===id)){
          links.delete(id)
          saveLinks()
          if($('share').dataset.id===id)$('hide').click()
        }
      }
      if(version===undefined||version<data.version){
        version=data.version
        library=version?data.library:remoteSeedLibrary()
        if(!version&&admin){
          try{
            const saved=await rpc('save',{library,version})
            version=saved.version
          }catch(e){version=undefined;throw e}
        }
        libraryUI?.refresh()
      }
      $('console').hidden=false
      $('driveSettings').hidden=false
      $('pages').hidden=!admin
      if(first){
        if(admin)libraryUI=createRemoteLibrary($('library'),{getLibrary:()=>library,save,upload,resolveFile,resolveThumb,notify,
          listDrive:({page,folder})=>drive('list',{page,folder}),
          drivePreview:ticket=>driveEndpoint+'?media='+encodeURIComponent(ticket)})
        controls=createRemoteControls($('board'),{getState,getLibrary:()=>library,send,resolveFile,resolveThumb,notify,now})
        const screens=devices.filter(d=>d.kind==='display')
        const picked=JSON.parse(sessionStorage.getItem(pickedKey)||'[]')
        for(const d of screens)if(picked.includes(d.id))selected.add(d.id)
        const screen=screens[0]
        if(screen&&!selected.size)selected.add(screen.id)
        openPage(screen||!admin?'controls':'devices')
      }
      paintTargets()
      controls.refresh()
    }
    first=false
    $('error').textContent=''
    if(display)signal('Đã kết nối',true)
  }
  async function save(next){
    const retained=new Set(next.assets.map(a=>a.path))
    const removed=library.assets.filter(a=>a.path&&!retained.has(a.path))
    const saved=await rpc('save',{library:next,version})
    library=next
    version=saved.version
    controls.refresh()
    for(const path of removed.flatMap(asset=>[asset.path,asset.thumbPath])){
      if(!path||drivePath.test(path)||!/^[a-f0-9-]{36}\.[a-z0-9]+$/i.test(path))continue
      try{
        const res=await fetch(url+bucket+path,{method:'DELETE',headers})
        if(!res.ok)throw Error()
      }catch{notify('Đã gỡ khỏi thư viện nhưng chưa xóa được tệp trong Storage.')}
    }
  }
  async function send(patch){
    const chosen=targets()
    if(!chosen.length)throw Error('Chọn ít nhất một màn hình.')
    const ids=chosen.map(d=>d.id)
    const revisions=Object.fromEntries(chosen.map(d=>[d.id,d.state.rev]))
    try{await rpc('send',{ids,revisions,patch})}
    catch(e){
      await refresh().catch(()=>{})
      throw e
    }
    // The server accepted exactly this change, so show it now and let the next poll confirm it.
    for(const id of ids){
      const d=devices.find(item=>item.id===id)
      if(d&&d.state.rev===revisions[id])d.state={...d.state,...patch,rev:d.state.rev+1}
    }
    paintTargets()
    controls.refresh()
    confirmSoon()
  }
  let checks=[]
  function confirmSoon(){
    checks.forEach(clearTimeout)
    checks=[450,1200].map(delay=>setTimeout(()=>refresh().catch(report),delay))
  }
  $('provision').onsubmit=action(async event=>{
    event.preventDefault()
    const form=event.target
    const {device,group,kind}=Object.fromEntries(new FormData(form))
    const audio=kind==='display'&&!devices.some(d=>d.audio)
    const grant=await rpc('provision',{kind,name:device.trim(),group:group.trim(),audio})
    links.set(grant.id,grant.secret)
    saveLinks()
    showLink({id:grant.id,kind,name:device.trim()})
    if(kind==='display')selected.add(grant.id)
    form.reset()
    await refresh()
    registry()
    const screen=devices.find(d=>d.id===grant.id&&d.kind==='display')
    const asset=library.assets.find(a=>a.id===library.background)
    if(screen&&asset&&!screen.state.visual){
      await rpc('send',{ids:[screen.id],revisions:{[screen.id]:screen.state.rev},
        patch:{visual:{type:'image',items:[asset],index:0,at:now(),fit:'contain'}}})
      await refresh()
    }
  })
  $('hide').onclick=()=>{$('share').hidden=true;$('link').value=''}
  $('copy').onclick=action(async()=>{
    $('link').select()
    await navigator.clipboard.writeText($('link').value)
    notify('Đã sao chép liên kết.')
  })
  $('prepare').onclick=action(async()=>{
    const ids=targets().map(d=>d.id)
    if(!ids.length)throw Error('Chọn màn hình trước.')
    await rpc('prepare',{ids})
    await refresh()
    notify('Các màn hình đã chọn đang tải trước thư viện.')
  })
  $('resync').onclick=action(async()=>{
    await send({})
    notify('Đã gửi yêu cầu đồng bộ.')
  })
  // The receiver reports what changed on screen right away instead of at the next poll.
  let telling
  function tell(){
    paintHud()
    clearTimeout(telling)
    telling=setTimeout(()=>refresh().catch(report),120)
  }
  let lock
  async function stayAwake(){
    if(!started||document.hidden||lock&&!lock.released)return
    lock=await navigator.wakeLock?.request('screen').catch(()=>null)
  }
  $('start').onclick=()=>{
    $('start').blur()
    $('desk').hidden=true
    $('stage').hidden=false
    started=true
    player=createRemotePlayer($('stage'),resolveFile,now,tell)
    play()
    if(current.audio&&$('speaker').checked)player.unlockAudio()
    $('stage').requestFullscreen?.().catch(()=>{})
    stayAwake()
    refresh().catch(report)
  }
  function paintHud(){
    if(!started||!player)return
    const s=player.status()
    $('unblock').hidden=!s.autoplayBlocked
    $('hudName').textContent=current.name
    $('hudState').textContent=[s.online?'Đã kết nối':'Mất mạng, vẫn chiếu tiếp',s.visualName,s.musicName&&'♪ '+s.musicName,s.error&&'Lỗi: '+s.error]
      .filter(Boolean).join(' · ')
    $('hudPause').textContent=s.localPaused?'Chiếu tiếp':'Tạm dừng'
    $('hudMute').textContent=s.localMute?'Bật tiếng':'Tắt tiếng'
    $('hudMute').hidden=!s.audioEnabled
    $('hudFull').textContent=document.fullscreenElement?'Thu nhỏ':'Toàn màn hình'
  }
  let resting
  function wakeHud(){
    paintHud()
    $('hud').hidden=false
    clearTimeout(resting)
    resting=setTimeout(()=>{$('hud').hidden=true},3000)
  }
  let moved=''
  $('stage').onpointermove=event=>{
    // Some browsers send a move without any movement when the picture under the pointer changes.
    const at=event.screenX+','+event.screenY
    if(moved&&moved!==at)wakeHud()
    moved=at
  }
  $('stage').onclick=event=>{
    if(player?.status().autoplayBlocked)player.unlockAudio()
    wakeHud()
    event.target.closest('button')?.blur()
  }
  $('hudPause').onclick=()=>player.togglePause()
  $('hudMute').onclick=()=>player.toggleMute()
  $('hudFull').onclick=()=>player.toggleFullscreen()
  document.addEventListener('fullscreenchange',paintHud)
  $('open').onclick=()=>open($('link').value,'_blank','noopener')
  for(const tab of document.querySelectorAll('[data-page]')){
    tab.onclick=()=>openPage(tab.dataset.page)
  }
  // Realtime only wakes the client. Commands and permissions are always read from the RPC.
  let retry=1000
  function connect(){
    if(closed)return
    const topic='realtime:remote'
    let ref=0
    socket=new WebSocket(url.replace(/^http/,'ws')+'/realtime/v1/websocket?apikey='+encodeURIComponent(publishableKey)+'&vsn=1.0.0')
    function emit(topic,event,payload){
      if(socket.readyState===1)socket.send(JSON.stringify({topic,event,payload,ref:String(++ref)}))
    }
    socket.onopen=()=>{
      retry=1000
      emit(topic,'phx_join',{config:{broadcast:{self:false},presence:{key:''},postgres_changes:[{event:'UPDATE',schema:'public',table:'wedding_remote_signal'}]}})
      heartbeat=setInterval(()=>emit('phoenix','heartbeat',{}),25000)
    }
    socket.onmessage=e=>{
      const {event}=JSON.parse(e.data)
      if(event==='postgres_changes')refresh().catch(report)
    }
    socket.onclose=()=>{
      clearInterval(heartbeat)
      if(!closed)setTimeout(connect,retry)
      retry=Math.min(15000,retry*2)
    }
  }
  $('loginAgain').onclick=()=>{
    if(token && sessionStorage.getItem(authKey)===token)sessionStorage.removeItem(authKey)
  }
  if(!url||!publishableKey||!(admin?token:secret)){
    const configured=url&&publishableKey
    report(Error(!configured?'Chưa cấu hình Supabase.':admin
      ?'Hãy đăng nhập bằng tài khoản quản trị để mở trang trình chiếu.'
      :'Hãy mở liên kết thiết bị do người quản trị cấp.'))
    if(configured&&admin){
      $('loginAgain').textContent='Đăng nhập'
      $('loginAgain').hidden=false
    }
    return
  }
  async function watch(){
    try{await refresh()}catch(e){report(e)}
    if(!closed)setTimeout(watch,display?2400:3000)
  }
  watch()
  connect()
  addEventListener('online',()=>refresh().catch(report))
  document.addEventListener('visibilitychange',()=>{
    stayAwake()
    if(!document.hidden)refresh().catch(report)
  })
})()
