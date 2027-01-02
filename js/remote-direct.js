'use strict'
// The popup returns only a PKCE code. The Drive credential stays in this tab's memory.
function createDirectDrive(project, apiKey, report, changed) {
  let credential='', pending, disposed=false
  const scope='https://www.googleapis.com/auth/drive.readonly'
  const redirect=new URL('./',location.href)
  function disconnect(message='Chưa kết nối Google Drive.') {
    credential=''
    report(message)
    changed()
  }
  async function connect() {
    if(pending||disposed)return
    if(!confirm('Chọn tài khoản Google có quyền xem thư mục trình chiếu. Google sẽ hỏi quyền đọc mọi tệp Drive mà tài khoản này truy cập được. Trên máy nhà hàng, hãy dùng tài khoản riêng chỉ được chia sẻ thư mục cần phát.'))return
    const popup=window.open('about:blank','_blank','popup,width=500,height=690')
    if(!popup)throw Error('Hãy cho phép cửa sổ đăng nhập Google.')
    const channelName='drive-'+crypto.randomUUID()
    const channel=new BroadcastChannel(channelName)
    const flow=googlePKCE(project,sessionStorage,'remote-drive')
    let timer
    try{
      popup.opener=null
      // This blank popup inherits a copy of the opener's storage. Remove app credentials before navigation.
      for(const name of Object.keys(popup.sessionStorage)){
        if(name.startsWith('remote:')||name.startsWith('wedding-auth:'))popup.sessionStorage.removeItem(name)
      }
      popup.sessionStorage.setItem('remote-drive-return',channelName)
      report('Đang kết nối Google Drive…')
      const result=new Promise((resolve,reject)=>{
        channel.onmessage=event=>resolve(event.data)
        const until=Date.now()+600000
        pending=()=>reject(Error('Đã hủy kết nối Google Drive.'))
        timer=setInterval(()=>{if(Date.now()>until||popup.closed)pending?.()},1200)
      })
      result.catch(()=>{})
      const target=new URL(await flow.begin(redirect))
      target.searchParams.set('scopes',scope)
      if(disposed)return
      popup.location.replace(target.href)
      const callback=await result
      const response=await fetch(project+'/auth/v1/token?grant_type=pkce',{
        method:'POST',headers:{apikey:apiKey,'Content-Type':'application/json'},
        body:JSON.stringify(flow.consume(callback)),signal:AbortSignal.timeout(20000)
      })
      const session=await response.json()
      if(!response.ok||!session.provider_token)throw Error('Không nhận được quyền Drive. Kiểm tra tài khoản và quyền đọc.')
      if(disposed)return
      credential=session.provider_token
      report('Đã kết nối Drive trực tiếp trên máy này.')
      changed()
    }catch(error){
      report(error.message)
      throw error
    }finally{
      clearInterval(timer)
      pending=null
      channel.close()
      if(!popup.closed)popup.close()
      sessionStorage.removeItem('remote-drive-pkce:'+project)
    }
  }
  function request(asset,media={}){
    if(disposed||(!credential&&!media.browserKey))throw Error('Cần kết nối Google Drive trên máy này để phát video.')
    if(!/^[a-zA-Z0-9_-]{8,160}$/.test(asset.driveId))throw Error('Mã tệp Drive không hợp lệ.')
    const headers=credential?{Authorization:'Bearer '+credential}:{'X-Goog-Api-Key':media.browserKey}
    if(media.resourceKey&&/^[a-zA-Z0-9_-]+$/.test(media.resourceKey))
      headers['X-Goog-Drive-Resource-Keys']=asset.driveId+'/'+media.resourceKey
    return {src:'https://www.googleapis.com/drive/v3/files/'+asset.driveId+'?alt=media',headers}
  }
  async function download(asset,signal,media){
    const {src,headers}=request(asset,media)
    const response=await fetch(src,{headers,signal,referrerPolicy:headers.Authorization?'no-referrer':'origin',redirect:'error',credentials:'omit',cache:'no-store'})
    if(response.status===401&&headers.Authorization==='Bearer '+credential)disconnect('Phiên Drive hết hạn. Hãy kết nối lại.')
    if(!response.ok&&!headers.Authorization)throw Error('Không tải được video công khai. Kiểm tra chia sẻ Drive hoặc kết nối tài khoản có quyền xem.')
    if(!response.ok)throw Error('Không đọc được video. Kiểm tra quyền xem tệp trên Drive ('+response.status+').')
    return response
  }
  return {connect,disconnect,download,request,get connected(){return Boolean(credential)},
    destroy(){disposed=true;credential='';pending?.()}}
}
