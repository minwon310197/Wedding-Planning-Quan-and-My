// Only the short-lived Auth access token can survive reload in this tab.
function createWeddingSync(config, validatePlan, request = fetch, authStore = null) {
  const {url, publishableKey} = config
  const configured = /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) &&
    /^sb_publishable_[a-zA-Z0-9_-]+$/.test(publishableKey)
  let session = null
  let remote = null
  let access=null
  const pageKeys=['overview','guests','seating','tables']
  const roleLabels={viewer:'Khách mời',maintainer:'Người chỉnh sửa',admin:'Quản trị viên'}
  function allowed(key,write=false){
    if(!access?.active||!access.configured)return false
    if(key==='prewedding')return !write&&!!session&&access.role==='admin'&&allowed('admin')
    if(['admin','full','workbook','invitation-editor','invitation-responses'].includes(key)){
      return access.capabilities?.includes(key)??(!!session&&access.role==='admin')
    }
    return pageKeys.includes(key)&&access.pages.includes(key)&&
      (!write||key!=='overview'&&
        (access.capabilities?.includes('edit-'+key)??(!!session&&access.role!=='viewer')))
  }
  function rpc(name,body={}){
    return call('/rest/v1/rpc/'+name,body,session?.token)
  }
  async function refreshAccess(){
    access=remote=null
    const policy=await rpc('wedding_access')
    if(!policy||!Object.hasOwn(roleLabels,policy.role)||!Array.isArray(policy.pages)||
      !session&&policy.role!=='viewer'||
      typeof policy.active!=='boolean'||typeof policy.configured!=='boolean'||
      (policy.capabilities!==undefined&&!Array.isArray(policy.capabilities)))throw Error('Không xác minh được quyền.')
    access={...policy,id:session?.id,pages:policy.pages.filter(p=>pageKeys.includes(p))}
    return access
  }
  let pending = false
  let message = configured?'Đang kiểm tra quyền xem':'Chưa cấu hình Cloud'
  const tokenKey='wedding-auth:'+url
  function remember(token){
    try{
      if(!token||authStore?.getItem(tokenKey)!==token)authStore?.removeItem('remote:'+url+':issued')
      if(token)authStore?.setItem(tokenKey,token)
      else authStore?.removeItem(tokenKey)
    }catch{ /* Private browsing may require another Google sign-in after reload. */ }
  }
  function forget(){access=session=remote=null;remember(null)}
  function accept(token,user){
    if(typeof token!=='string'||!token||typeof user?.id!=='string'||!user.id||
      typeof user.email!=='string'||!user.email||user.is_anonymous){
      forget()
      throw Error('Phiên không hợp lệ.')
    }
    session={token,id:user.id,email:user.email}
    access=remote=null
    remember(token)
  }
  const status = () => ({
    configured, pending, access, scope:remote?.scope, email: session?.email, owner: session?.id, message,
    version: remote?.version, payload: remote?.payload
  })

  async function call(path, body, token) {
    const headers = {apikey:publishableKey}
    if(token)headers.Authorization='Bearer '+token
    if(body)headers['Content-Type']='application/json'
    const controller=new AbortController()
    const timeout=setTimeout(()=>controller.abort(),15000)
    try {
      const response=await request(url+path,{
        method:body?'POST':'GET',headers,body:body?JSON.stringify(body):undefined,
        redirect:'error',credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',signal:controller.signal
      })
      if(!response.ok){
        if(response.status===401&&token){
          forget()
          throw Error('Phiên đã hết hạn. Hãy đăng nhập lại.')
        }
        if(response.status===429)throw Error('Quá nhiều yêu cầu. Hãy đợi rồi thử lại.')
        if(response.status===403){access=remote=null;throw Error('Quyền truy cập đã thay đổi. Hãy tải lại quyền.')}
        if(path.startsWith('/auth/'))throw Error('Không xác thực được tài khoản Google.')
        throw Error('Cloud trả về lỗi '+response.status+'. Kiểm tra cấu hình và quyền truy cập.')
      }
      return response.status===204?null:await response.json()
    }catch(error){
      if(error.name==='AbortError'||error instanceof TypeError)throw Error('Mất kết nối hoặc hết thời gian chờ.')
      if(error instanceof SyntaxError)throw Error('Phản hồi không hợp lệ.')
      throw error
    }finally{clearTimeout(timeout)}
  }

  async function readSnapshot(scope) {
    if(!allowed(scope))throw Error('Trang chưa được cấp quyền.')
    const row=await rpc('wedding_read',{page_key:scope})
    if(!row||!Number.isSafeInteger(row.version)||row.version<0||
      (row.version===0?row.payload!==null:!row.payload))throw Error('Phản hồi không hợp lệ.')
    return {scope,version:row.version,payload:row.payload?validatePlan(row.payload,scope):null}
  }

  async function writeSnapshot(scope, expected, input) {
    if(!allowed(scope,true)||!expected&&scope!=='full')throw Error('Không có quyền sửa trang này.')
    const payload=validatePlan(input,scope)
    let patch=payload
    if(scope==='seating')patch={guests:payload.guests.map(({id,table,seat})=>({id,table,seat}))}
    if(scope==='guests')patch={guests:payload.guests.map(({table,seat,...contact})=>contact)}
    if(scope==='tables')patch={tables:payload.tables.map(({id,type,side,note,capacity})=>({id,type,side,note,capacity}))}
    const version=await rpc('wedding_write',{page_key:scope,expected_version:expected,new_payload:patch})
    if(version===0)throw Error('Xung đột phiên bản. Thiết bị khác đã lưu trước.')
    if(version!==expected+1)throw Error('Phiên bản trả về không hợp lệ.')
    if(remote?.scope===scope && remote.version<=version)remote={scope,version,payload}
    return version
  }

  async function readWorkbook(){
    if(!allowed('workbook'))throw Error('Bạn chưa được cấp quyền mở sổ kế hoạch.')
    const result=await rpc('wedding_workbook_editable')
    if(!Number.isSafeInteger(result?.version)||result.version<0||
      !Array.isArray(result.sheets)||!result.sheets.every(sheet=>
      typeof sheet?.title==='string'&&Array.isArray(sheet.rows)&&
      (sheet.rowNumbers===undefined||Array.isArray(sheet.rowNumbers)&&
        sheet.rowNumbers.length===sheet.rows.length&&sheet.rowNumbers.every(n=>Number.isSafeInteger(n)&&n>0))&&
      sheet.rows.every(row=>
        Array.isArray(row)&&row.every(cell=>typeof cell?.v==='string'&&
          (cell.n===undefined||typeof cell.n==='string')&&
          (cell.h===undefined||typeof cell.h==='string')))))throw Error('Phản hồi không hợp lệ.')
    return result
  }

  async function background(action, input) {
    if(action==='workbook-save'){
      if(!allowed('workbook'))throw Error('Bạn chưa được cấp quyền sửa sổ kế hoạch.')
      const version=await rpc('wedding_workbook_save',{expected_version:input.version,new_sheets:input.sheets})
      if(version===null)throw Error('Xung đột phiên bản. Sổ kế hoạch có bản mới.')
      if(version!==input.version+1)throw Error('Không xác nhận được phiên bản đã lưu.')
      return version
    }
    if(!allowed('admin'))throw Error('Bạn chưa được cấp quyền quản trị truy cập.')
    if(action==='member')return rpc('wedding_set_member',input)
    if(action==='pages')return rpc('wedding_set_pages',input)
    throw Error('Thao tác lưu không hợp lệ.')
  }

  async function run(action, input) {
    if(!configured||pending)throw Error('Chưa cấu hình hoặc đang xử lý.')
    pending=true
    message='Đang xử lý…'
    try{
      if(action==='google'&&!session){
        const target=await googlePKCE(url,authStore).begin(input)
        remember(null)
        message='Đang chuyển đến Google…'
        input.assign(target)
      }else if(action==='callback'&&!session){
        const body=googlePKCE(url,authStore).consume(input)
        const result=await call('/auth/v1/token?grant_type=pkce',body)
        const token=result?.access_token
        if(!token)throw Error('Không nhận được phiên Cloud.')
        const user=await call('/auth/v1/user',null,token)
        if(user.id!==result.user?.id)throw Error('Không xác minh được chủ tài khoản.')
        accept(token,user)
        message='Đã đăng nhập Google'
      }else if(action==='resume'&&!session){
        let token
        try{token=authStore?.getItem(tokenKey)}catch{}
        if(!token){message='Chế độ khách mời';return}
        accept(token,await call('/auth/v1/user',null,token))
        message='Đã xác thực'
      }else if(action==='logout'){
        const token=session?.token
        forget()
        if(token)await call('/auth/v1/logout?scope=local',{},token)
        message='Đã đăng xuất · Chế độ khách mời'
      }else if(action==='access'){
        const policy=await refreshAccess()
        message=!policy.configured?'Chưa cấu hình quyền truy cập':
          session?(policy.active?'Đã đăng nhập · '+roleLabels[policy.role]:'Tài khoản đã bị tạm khóa'):'Chế độ khách mời'
        return access
      }else if(['admin','member','pages'].includes(action)){
        if(!allowed('admin'))throw Error('Bạn chưa được cấp quyền quản trị truy cập.')
        remote=null
        if(action==='member')await rpc('wedding_set_member',input)
        if(action==='pages'){
          await rpc('wedding_set_pages',input)
          if(access.capabilities&&input.target_role===access.role)await refreshAccess()
        }
        if(!allowed('admin')){
          message='Đã cập nhật quyền'
          return null
        }
        const users=await rpc('wedding_admin')
        message=action==='admin'?'Quản trị':'Đã cập nhật quyền'
        return users
      }else if(action==='workbook'){
        if(!allowed('workbook'))throw Error('Bạn chưa được cấp quyền mở sổ kế hoạch.')
        const result=await readWorkbook()
        message='Đã tải sổ kế hoạch'
        return result
      }else if(action==='workbook-save'){
        if(!allowed('workbook'))throw Error('Bạn chưa được cấp quyền sửa sổ kế hoạch.')
        const {version,sheets}=input
        const saved=await rpc('wedding_workbook_save',{expected_version:version,new_sheets:sheets})
        if(saved===null){
          message='Sổ kế hoạch có bản mới.'
          return null
        }
        if(!Number.isSafeInteger(saved)||saved!==version+1)throw Error('Không xác nhận được phiên bản đã lưu.')
        message='Đã lưu sổ kế hoạch'
        return saved
      }else if(action==='read'){
        remote=null
        const scope=input||'full'
        if(![...pageKeys,'full'].includes(scope))throw Error('Trang chưa được cấp quyền.')
        const row=remote=await readSnapshot(scope)
        message=row.version?'Đã tải · v'+row.version:'Chưa có kế hoạch'
      }else if(action==='upload'&&remote){
        const {version:expected,scope}=remote
        if(!allowed(scope,true)||!expected&&scope!=='full')throw Error('Không có quyền sửa trang này.')
        const payload=validatePlan(input,scope)
        remote=null
        const version=await writeSnapshot(scope,expected,payload)
        remote={scope,version,payload}
        message='Đã lưu · v'+version
      }else throw Error('Hãy kiểm tra Cloud trước.')
    }catch(error){
      message=error.message
      if(action==='upload'&&!message.includes('Xung đột'))message+=' Chưa xác nhận được kết quả ghi. Kiểm tra Cloud trước khi thử lại.'
      if(action==='logout')message='Đã xóa phiên trên máy. Không xác nhận được đăng xuất từ xa.'
      throw Error(message)
    }finally{pending=false}
  }
  async function readPrewedding(round,code){
    if(!allowed('prewedding'))throw Error('Cần quyền quản trị để xem album.')
    const user=session
    let file='manifest.json'
    if(round!==undefined||code!==undefined){
      if(!Number.isSafeInteger(round)||round<1||typeof code!=='string'||!/^[A-Za-z0-9_-]+$/.test(code))throw Error('Mã ảnh không hợp lệ.')
      file=round+'/'+code+'.json'
    }
    const data=await call('/storage/v1/object/authenticated/prewedding-reviews/'+file,null,user.token)
    if(user!==session||!allowed('prewedding'))throw Error('Quyền xem album đã thay đổi.')
    return data
  }
  return {status,run,allowed,readSnapshot,readWorkbook,writeSnapshot,background,readPrewedding}
}
