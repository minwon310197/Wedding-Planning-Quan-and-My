'use strict'
const http=require('node:http')
const fs=require('node:fs')
const path=require('node:path')
const host='127.0.0.1'
const port=4187
function createServer({url='',publishableKey=''}={}){
  if((url||publishableKey)&&(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url)||
    !/^sb_publishable_[a-zA-Z0-9_-]+$/.test(publishableKey)))throw Error('Expected project URL and public publishable key only')
  const files=new Map([
    ['/',fs.readFileSync(path.join(__dirname,'index.html'))],
    ['/verify.js',fs.readFileSync(path.join(__dirname,'verify.js'))],
    ['/oauth.js',fs.readFileSync(path.join(__dirname,'../oauth.js'))],
    ['/config.js','window.weddingConfig='+JSON.stringify({url,publishableKey})]
  ])
  return http.createServer((req,res)=>{
    const resource=req.url.split('?')[0]
    if(req.headers.host!==host+':'+port||req.method!=='GET'||!files.has(resource)){
      res.writeHead(404).end()
      return
    }
    res.writeHead(200,{
      'Cache-Control':'no-store',
      'Content-Type':resource==='/'?'text/html; charset=utf-8':'text/javascript; charset=utf-8',
      'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'; connect-src "+(url?url+'/auth/v1/':'https://*.supabase.co/auth/v1/'),
      'Referrer-Policy':'no-referrer',
      'X-Content-Type-Options':'nosniff',
      'Cross-Origin-Opener-Policy':'same-origin'
    })
    res.end(files.get(resource))
  })
}
module.exports=createServer
if(require.main===module){
  createServer({url:process.env.UID_PROJECT_URL,publishableKey:process.env.UID_PUBLISHABLE_KEY})
    .listen(port,host,()=>console.log('http://127.0.0.1:4187/'))
}
