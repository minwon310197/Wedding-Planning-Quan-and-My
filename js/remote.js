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
  let drift=0, closed=false, timer, socket, heartbeat, player, controls, libraryUI
  let devices=[],library,version,prepared=0,progress='',current,started=false
  const now=()=>Date.now()+drift
  const selected=new Set(), loaded=new Map()
  const targets=()=>devices.filter(d=>d.kind==='display'&&selected.has(d.id))
  const getState=()=>{
    const first=targets()[0]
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
  async function rpc(op,args={}){
    if(closed)throw Error('Phiên đã đóng.')
    const start=Date.now()
    const res=await fetch(url+'/rest/v1/rpc/wedding_remote',{
      method:'POST',headers:{...headers,'Content-Type':'application/json'},
      body:JSON.stringify({op,args:{...args,secret}}),signal:AbortSignal.timeout(12000)
    })
    if(!res.ok){
      if(res.status===422)throw Error('Tệp đang nằm trong nội dung phát. Hãy đổi nội dung hoặc dừng phát trên các màn hình trước khi xóa.')
      if([401,403].includes(res.status)){
        closed=true
        socket?.close()
        player?.destroy()
        controls?.destroy()
        libraryUI?.destroy()
        $('console').hidden=$('join').hidden=$('stage').hidden=true
        $('desk').hidden=false
        $('error').textContent=admin
          ?'Phiên đã hết hạn hoặc tài khoản không còn quyền. Hãy đăng nhập lại bằng tài khoản quản trị.'
          :'Liên kết thiết bị không còn hiệu lực. Hãy xin người quản trị cấp liên kết mới.'
        $('signal').textContent='Mất kết nối'
        $('loginAgain').hidden=!admin
        if(!admin)sessionStorage.removeItem(key)
      }
      throw Error(res.status===409?'Có thay đổi từ máy khác. Kiểm tra lại trước khi gửi.':
        closed?$('error').textContent:res.status===404?'Chưa có dịch vụ trình chiếu. Kiểm tra migration Supabase.':'Không thể thực hiện yêu cầu ('+res.status+').')
    }
    const data=await res.json()
    if(closed)throw Error('Phiên đã đóng.')
    if(data.now&&Date.now()-start<2500)drift=data.now-(Date.now()+start)/2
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
  async function driveMedia(asset){
    const {ticket}=await drive('play',{id:asset.driveId})
    if(typeof ticket!=='string'||!ticket)throw Error('Thiếu quyền phát tệp Drive.')
    return driveEndpoint+'?media='+encodeURIComponent(ticket)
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
  // Only resolve local photos or objects in our private bucket. Never forward access headers to media URLs.
  async function resolveFile(asset){
    if(closed)throw Error('Phiên đã đóng.')
    const path=asset.path
    if(drivePath.test(path))return driveCached.get(path)?.url||driveMedia(asset)
    if(path&&!/^[a-zA-Z0-9_-]+\.[a-zA-Z0-9]+$/.test(path))throw Error('Đường dẫn không hợp lệ.')
    const src=path?url+'/storage/v1/object/authenticated/wedding-remote/'+path:new URL(asset.url,document.baseURI).href
    if(!path&&!src.startsWith(new URL('./assets/',document.baseURI).href))throw Error('Ảnh ngoài thư viện.')
    if(!loaded.has(src)){
      const task=fetch(src,{headers:path?{...headers,...(secret?{'x-remote-secret':secret}:{})}:{},redirect:'error'})
        .then(async r=>{
          if(!r.ok)throw Error('Không tải được '+asset.name+' ('+r.status+')')
          const blob=await r.blob()
          if(!blob.size||closed)throw Error('Không đọc được tệp.')
          return URL.createObjectURL(blob)
        }).catch(e=>{loaded.delete(src);throw e})
      loaded.set(src,task)
    }
    return loaded.get(src)
  }
  async function preload(items,id){
    let count=0,failed=0
    for(const item of items){
      if(prepared!==id||closed)return
      try{
        if(drivePath.test(item.path)&&!driveCached.has(item.path)){
          const MAX=600*1024*1024
          const expected=Number(item.size)
          const used=[...driveCached.values()].reduce((sum,item)=>sum+item.size,0)
          if(!Number.isSafeInteger(expected)||expected<=0||expected+used>MAX)
            throw Error('Tệp vượt giới hạn tải trước.')
          const res=await fetch(await driveMedia(item),{signal:AbortSignal.timeout(120000)})
          if(!res.ok||Number(res.headers.get('Content-Length'))!==expected)
            throw Error('Không xác minh được kích thước tệp Drive.')
          const blob=await res.blob()
          if(blob.size!==expected||prepared!==id||closed)throw Error('Lượt tải tệp đã thay đổi.')
          driveCached.set(item.path,{url:URL.createObjectURL(blob),size:blob.size})
        }else await resolveFile(item)
      }catch{failed++}
      progress='Đã tải '+(++count-failed)+'/'+items.length+(failed?' · '+failed+' lỗi':'')
    }
  }
  function paintTargets(){
    const screens=devices.filter(d=>d.kind==='display')
    const online=d=>now()-d.seen<12000
    $('summary').textContent='Đã chọn '+targets().length+'/'+screens.length+' màn hình · '+screens.filter(online).length+' trực tuyến'
    $('groups').replaceChildren()
    for(const group of ['',...new Set(screens.map(d=>d.group).filter(Boolean))]){
      $('groups').append(node('button',group||'Tất cả',{onclick:()=>{
        selected.clear()
        screens.filter(d=>!group||d.group===group).forEach(d=>selected.add(d.id))
        paintTargets()
        controls.refresh()
      }}))
    }
    const host=$('targets')
    for(const d of screens){
      let row=document.getElementById('d-'+d.id)
      if(!row){
        row=node('label',null,{className:'target',id:'d-'+d.id})
        const input=node('input',null,{type:'checkbox',onchange:()=>{
          if(input.checked)selected.add(d.id)
          else selected.delete(d.id)
          paintTargets()
          controls.refresh()
        }})
        row.append(input,node('strong'),node('small'))
        host.append(row)
      }
      row.firstChild.checked=selected.has(d.id)
      row.children[1].textContent=d.name+(d.audio?' · Loa':'')
      const s=d.status||{}
      const live=s.rev===d.state.rev
      row.lastChild.textContent=[!online(d)?'Ngoại tuyến':!s.started?'Chờ bắt đầu':!live?'Chờ nhận lệnh':s.loading?'Đang tải':'Đã nhận',
        s.error,s.autoplayBlocked&&'Nhấn vào màn hình để cho phép phát',s.progress,
        s.started&&s.visualName,s.started&&s.musicName].filter(Boolean).join(' · ')
    }
    for(const row of [...host.children])if(!screens.some(d=>'d-'+d.id===row.id))row.remove()
    $('selection').textContent=targets().length?'Xem trước theo '+targets()[0].name+'. Lệnh áp dụng cho tất cả máy đã chọn.':
      screens.length?'Chọn màn hình nhận lệnh.':'Chưa có màn hình. Tạo liên kết trong mục Thiết bị.'
  }
  function openPage(id){
    for(const media of $('console').querySelectorAll('audio,video'))media.pause()
    for(const tab of document.querySelectorAll('[data-page]')){
      const active=id===tab.dataset.page
      tab.setAttribute('aria-current',String(active))
      $(tab.dataset.page).hidden=!active
    }
    if(id==='devices')registry()
    else $('hide').click()
    if(id==='library')libraryUI.refresh()
    if(id==='controls')controls.refresh()
  }
  function registry(){
    $('registry').replaceChildren()
    for(const d of devices){
      const row=node('div',null,{className:'row'})
      const name=node('input',null,{value:d.name,maxLength:75})
      const group=node('input',null,{value:d.group||'',placeholder:'Nhóm',maxLength:40})
      name.setAttribute('aria-label','Tên thiết bị')
      group.setAttribute('aria-label','Nhóm')
      const audio=node('input',null,{type:'checkbox',checked:d.audio})
      const label=node('label',' Phát âm thanh')
      label.prepend(audio)
      row.append(node('strong',d.kind==='display'?'LED':'Điều khiển'),name)
      if(d.kind==='display')row.append(group,label)
      row.append(node('button','Lưu',{onclick:action(async()=>{
        await rpc('edit',{id:d.id,name:name.value.trim(),group:group.value.trim(),audio:audio.checked})
        await refresh()
        registry()
        notify('Đã lưu thiết bị.')
      })}),node('button','Thu hồi',{onclick:action(async()=>{
        if(!confirm('Ngắt quyền của '+d.name+'?'))return
        await rpc('revoke',{id:d.id})
        await refresh()
        registry()
        $('hide').click()
      })}))
      $('registry').append(row)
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
    $('signal').textContent='Mất kết nối'
    if(!closed)$('error').textContent=e.message
  }
  function play(){
    if(!started)return
    player.apply(current.state,current.audio&&$('speaker').checked)
  }
  async function read(){
    if(display){
      const status={...player?.status(),started,progress}
      const data=await rpc('poll',{status,prepare:prepared,rev:current?.state.rev})
      data.state??=current.state
      current=data
      player?.setConnected(true)
      $('screenName').textContent=data.name
      $('join').hidden=started
      if(data.assets&&data.state.prepare!==prepared){
        prepared=data.state.prepare
        preload(data.assets,prepared)
      }
      play()
    }else{
      const known=Object.fromEntries(devices.map(d=>[d.id,d.state.rev]))
      const data=await rpc('list',{version,known})
      for(const d of data.devices)d.state??=devices.find(prev=>prev.id===d.id).state
      devices=data.devices||[]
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
      if(first){
        if(admin)libraryUI=createRemoteLibrary($('library'),{getLibrary:()=>library,save,upload,resolveFile,notify,
          listDrive:({page,folder})=>drive('list',{page,folder})})
        controls=createRemoteControls($('board'),{getState,getLibrary:()=>library,send,resolveFile,notify,now})
        const screen=devices.find(d=>d.kind==='display')
        if(screen)selected.add(screen.id)
        openPage(screen||!admin?'controls':'devices')
      }
      paintTargets()
      controls.refresh()
    }
    first=false
    $('error').textContent=''
    $('signal').textContent=display?'Đã kết nối':'Đã cập nhật · '+new Date().toLocaleTimeString('vi-VN')
  }
  async function save(next){
    const retained=new Set(next.assets.map(a=>a.path))
    const removed=library.assets.filter(a=>a.path&&!retained.has(a.path))
    const saved=await rpc('save',{library:next,version})
    library=next
    version=saved.version
    controls.refresh()
    for(const asset of removed){
      if(drivePath.test(asset.path)||!/^[a-f0-9-]{36}\.[a-z0-9]+$/i.test(asset.path))continue
      try{
        const res=await fetch(url+bucket+asset.path,{method:'DELETE',headers})
        if(!res.ok)throw Error()
      }catch{notify('Đã gỡ khỏi thư viện nhưng chưa xóa được tệp trong Storage.')}
    }
  }
  async function send(patch){
    const chosen=targets()
    if(!chosen.length)throw Error('Chọn ít nhất một màn hình.')
    for(const media of $('board').querySelectorAll('audio,video'))media.pause()
    const ids=chosen.map(d=>d.id)
    const revisions=Object.fromEntries(chosen.map(d=>[d.id,d.state.rev]))
    try{await rpc('send',{ids,revisions,patch})}
    finally{await refresh()}
  }
  $('provision').onsubmit=action(async event=>{
    event.preventDefault()
    const form=event.target
    const {device,group,kind}=Object.fromEntries(new FormData(form))
    const audio=kind==='display'&&!devices.some(d=>d.audio)
    const grant=await rpc('provision',{kind,name:device.trim(),group:group.trim(),audio})
    $('link').value=location.origin+location.pathname+'#'+kind+':'+grant.secret
    $('share').hidden=false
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
    notify('Theo dõi tiến độ trong mục Điều khiển.')
  })
  $('resync').onclick=action(async()=>{
    await send({})
    notify('Đã gửi yêu cầu đồng bộ.')
  })
  $('start').onclick=()=>{
    $('start').blur()
    $('desk').hidden=true
    $('stage').hidden=false
    started=true
    player=createRemotePlayer($('stage'),resolveFile,now)
    play()
    if(current.audio&&$('speaker').checked)player.unlockAudio()
    $('stage').requestFullscreen?.().catch(()=>{})
    navigator.wakeLock?.request('screen').catch(()=>{})
    refresh().catch(report)
  }
  $('stage').onclick=()=>{
    if(player?.status().autoplayBlocked)player.unlockAudio()
  }
  for(const tab of document.querySelectorAll('[data-page]')){
    tab.hidden=!admin&&tab.dataset.page!=='controls'
    tab.onclick=()=>openPage(tab.dataset.page)
  }
  // Realtime only wakes the client. Commands and permissions are always read from the RPC.
  function connect(){
    if(closed)return
    const topic='realtime:remote'
    let ref=0
    socket=new WebSocket(url.replace('https:','wss:')+'/realtime/v1/websocket?apikey='+encodeURIComponent(publishableKey)+'&vsn=1.0.0')
    function emit(topic,event,payload){
      if(socket.readyState===1)socket.send(JSON.stringify({topic,event,payload,ref:String(++ref)}))
    }
    socket.onopen=()=>{
      emit(topic,'phx_join',{config:{broadcast:{self:false},presence:{key:''},postgres_changes:[{event:'UPDATE',schema:'public',table:'wedding_remote_signal'}]}})
      heartbeat=setInterval(()=>emit('phoenix','heartbeat',{}),25000)
    }
    socket.onmessage=e=>{
      const {event}=JSON.parse(e.data)
      if(event==='postgres_changes')refresh().catch(report)
    }
    socket.onclose=()=>{
      clearInterval(heartbeat)
      if(!closed)setTimeout(connect,5000)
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
    if(!document.hidden)refresh().catch(report)
  })
})()
