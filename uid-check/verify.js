// Same Auth-only flow on loopback or the explicitly approved Pages project.
async function startIdentityCheck(win,doc,request){
  const message=doc.getElementById('message')
  const output=doc.getElementById('uid')
  const login=doc.getElementById('login')
  const logout=doc.getElementById('logout')
  const configKey='uid-only-public-config'
  let {url,publishableKey}=win.weddingConfig||{}
  const valid=()=>/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url)&&/^sb_publishable_[a-zA-Z0-9_-]+$/.test(publishableKey)
  let token=''
  function clear(){
    token=''
    output.textContent=''
    output.hidden=logout.hidden=true
    login.hidden=false
  }
  async function auth(path,body){
    const headers={apikey:publishableKey}
    if(body)headers['Content-Type']='application/json'
    if(token)headers.Authorization='Bearer '+token
    const response=await request(url+'/auth/v1/'+path,{
      method:body?'POST':'GET',headers,body:body?JSON.stringify(body):undefined,
      cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',
      signal:AbortSignal.timeout(15000)
    })
    if(!response.ok)throw Error()
    return response.status===204?null:response.json()
  }
  clear()
  win.addEventListener('pagehide',clear)
  logout.onclick=async()=>{
    logout.disabled=true
    output.textContent=''
    output.hidden=true
    try{
      await auth('logout?scope=local',{})
      message.textContent='Đã đăng xuất phiên xác minh.'
    }catch{message.textContent='Đã bỏ phiên trong trang, chưa xác nhận được đăng xuất trên máy chủ.'}
    finally{clear();logout.disabled=false;login.disabled=false}
  }
  try{
    const local=win.location.origin==='http://127.0.0.1:4187'&&win.location.pathname==='/'
    const pages=win.location.origin==='https://minwon310197.github.io'&&
      ['/Wedding-Planning-Quan-and-My/','/Wedding-Planning-Quan-and-My/index.html'].includes(win.location.pathname)
    if(!(local||pages)||win.top!==win.self){
      message.textContent='Địa chỉ xác minh không được phép.'
      return
    }
    const callback=takeGoogleCallback(win.location,win.history)
    if(pages&&!valid()){
      message.textContent='Thiếu cấu hình công khai trong bản phát hành.'
      return
    }
    if(local&&!valid()){
      const stored=win.sessionStorage.getItem(configKey)
      if(stored)({url,publishableKey}=JSON.parse(stored))
    }
    if(!valid()){
      const form=doc.getElementById('setup')
      login.hidden=true
      form.hidden=false
      message.textContent='Nhập hai thông tin công khai của Wedding-Planning. Chỉ giữ cấu hình trong tab này.'
      form.onsubmit=e=>{
        e.preventDefault()
        url=doc.getElementById('project').value.trim().replace(/\/$/,'')
        publishableKey=doc.getElementById('publicKey').value.trim()
        if(!valid()){
          message.textContent='Cần URL dự án Cloud hợp lệ và khóa công khai.'
          return
        }
        try{
          win.sessionStorage.setItem(configKey,JSON.stringify({url,publishableKey}))
          win.location.reload()
        }catch{message.textContent='Cần cho phép lưu phiên trong tab này.'}
      }
      return
    }
    if(doc.createElement){
      const policy=doc.createElement('meta')
      policy.httpEquiv='Content-Security-Policy'
      policy.content='connect-src '+url+'/auth/v1/'
      doc.head.append(policy)
    }
    const flow=googlePKCE(url,win.sessionStorage,'uid-check')
    login.onclick=async()=>{
      login.disabled=true
      try{win.location.assign(await flow.begin(win.location))}
      catch{message.textContent='Không thể mở phiên Google. Kiểm tra quyền lưu phiên của tab.';login.disabled=false}
    }
    if(!callback){
      message.textContent='Đối chiếu dự án trước khi tiếp tục · '+url
      login.disabled=false
      return
    }
    const result=await auth('token?grant_type=pkce',flow.consume(callback))
    if(!result?.access_token)throw Error()
    token=result.access_token
    const user=await auth('user')
    const verified=user?.identities?.some(i=>i.provider==='google'&&i.user_id===user.id&&
      i.identity_data?.email_verified===true&&i.identity_data.email?.toLowerCase()===user.email?.toLowerCase())
    if(!verified||user?.id!==result.user?.id||user.is_anonymous!==false||!user.email_confirmed_at||
       !user.email||!(/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(user.id)))throw Error()
    message.textContent='Đã xác minh liên kết Google. Đối chiếu UID bên dưới với Authentication → Users trên '+url+'. Không chia sẻ ảnh màn hình.'
    output.textContent=user.id
    output.hidden=false
    login.hidden=true
    logout.hidden=false
  }catch{
    message.textContent='Không xác minh được danh tính Google. Không dùng UID này để cấp quyền.'
    login.hidden=!!token
    logout.hidden=!token
    login.disabled=!login.onclick
  }
}
if(typeof window!=='undefined')startIdentityCheck(window,document,fetch)
