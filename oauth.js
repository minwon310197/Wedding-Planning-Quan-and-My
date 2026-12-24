// Supabase owns Google's callback. The browser only exchanges the Supabase code.
function googleRedirect(location){
  const page=new URL(location.href)
  if(page.protocol!=='https:'&&!(page.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(page.hostname))){
    throw Error('Đăng nhập Google cần HTTPS hoặc localhost. Không dùng file://.')
  }
  return page.origin+page.pathname
}

function takeGoogleCallback(location,history){
  const page=new URL(location.href)
  const query=page.searchParams
  const fragment=new URLSearchParams(page.hash.slice(1))
  const codes=query.getAll('code')
  const denied=query.has('error')||query.has('error_code')||fragment.has('error')||
    fragment.has('access_token')||fragment.has('refresh_token')
  if(!codes.length&&!denied)return null
  // Never keep the code or provider errors in history, logs or the UI.
  history.replaceState(null,'',page.pathname)
  return {redirect:googleRedirect(location),code:!denied&&codes.length===1?codes[0]:null}
}

function googlePKCE(project,store,purpose='wedding'){
  const key=purpose+'-pkce:'+project
  function encode(bytes){
    return btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')
  }
  async function begin(location){
    const redirect=googleRedirect(location)
    if(!globalThis.crypto?.subtle)throw Error('Trình duyệt không hỗ trợ đăng nhập bảo mật.')
    const verifier=encode(crypto.getRandomValues(new Uint8Array(32)))
    const challenge=encode(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier))))
    try{
      store.setItem(key,JSON.stringify({redirect,verifier,time:Date.now()}))
    }catch{throw Error('Không lưu được phiên Google. Cho phép lưu phiên trong tab.')}
    const target=new URL('/auth/v1/authorize',project)
    target.search=new URLSearchParams({provider:'google',redirect_to:redirect,code_challenge:challenge,code_challenge_method:'s256',prompt:'select_account'})
    return target.href
  }
  function consume(callback){
    let flow
    try{
      const raw=store.getItem(key)
      store.removeItem(key)
      flow=JSON.parse(raw)
    }catch{throw Error('Không đọc được phiên Google. Hãy đăng nhập lại.')}
    if(!callback.code)throw Error('Đăng nhập Google đã bị hủy hoặc không được phép.')
    if(!flow||flow.redirect!==callback.redirect||!Number.isFinite(flow.time)||
      Date.now()-flow.time>600000||flow.time>Date.now()||!/^[\w-]{43}$/.test(flow.verifier)){
      throw Error('Phiên Google đã hết hạn hoặc sai tab. Hãy đăng nhập lại.')
    }
    return {auth_code:callback.code,code_verifier:flow.verifier}
  }
  return {begin,consume}
}
