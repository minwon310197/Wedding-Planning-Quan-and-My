const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const test=require('node:test')
const {execFileSync,spawnSync}=require('node:child_process')
const read=file=>fs.readFileSync(path.join(__dirname,file),'utf8')
const env={SystemRoot:process.env.SystemRoot,PATH:process.env.PATH}
function pack(mode,vars={}){
  const out=execFileSync(process.execPath,['package-pages.cjs',mode],{cwd:__dirname,env:{...env,...vars},encoding:'utf8'})
  return out.trim().split(' staged at ')[1]
}
test('release is fail-closed; staging uses synthetic public configuration only',()=>{
  for(const key of ['','not-a-public-key']){
    const result=spawnSync(process.execPath,['package-pages.cjs','--release'],{
      cwd:__dirname,env:{...env,WEDDING_PUBLIC_URL:'https://sample.supabase.co',WEDDING_PUBLIC_KEY:key}})
    assert.equal(result.status,1)
  }
  const folder=pack('--release',{WEDDING_PUBLIC_URL:'https://sample.supabase.co',WEDDING_PUBLIC_KEY:'sb_publishable_fixture_only'})
  const files=fs.readdirSync(path.join(__dirname,folder),{recursive:true}).map(f=>f.replaceAll('\\','/'))
  assert(!files.some(f=>/guests\.js|uid-check|\.private|\.sql$|\.json$|\.xlsx$|\.test\./i.test(f)))
  const html=read(path.join(folder,'index.html'))
  assert(html.includes("connect-src https://sample.supabase.co 'self';"))
  assert(!html.includes('*.supabase.co'))
  const inviteHtml=read(path.join(folder,'thiep-cuoi.html'))
  assert(inviteHtml.includes("connect-src https://sample.supabase.co 'self' https://script.google.com https://script.googleusercontent.com;"))
  assert(!inviteHtml.includes('*.supabase.co'))
  assert(inviteHtml.includes('frame-src https://www.google.com https://maps.google.com;'))
  const version = html.match(/name="wedding-release" content="(\d{13})"/)[1]
  const bootScripts=[...html.matchAll(/<script src="\.\/([^"?]+)\?v=(\d+)" (async|defer)><\/script>/g)]
  assert.deepEqual(bootScripts.map(([,file])=>file),[
    'js/boot.js','model.js','csv.js','room.js','js/seating-print.js','supabase-config.js','migration.js','oauth.js','sync.js',
    'invitation/api.js','js/wedding-data.js','invitation/model.js','invitation/editor.js','invitation/responses.js',
    'dashboard.js','js/view-kit.js','reference-costs.js','costs.js','expense-form.js','expenses.js','tasks.js','timeline.js',
    'batch.js','workbook.js','stages.js','home-dates.js','admin-home.js','prewedding.js','drafts.js','js/sync-queue.js','js/workspace.js','app.js','update.js'
  ])
  assert.equal((html.match(/<script\b/g)||[]).length,bootScripts.length)
  assert(bootScripts.every(([,file,tagVersion,timing],i)=>files.includes(file)&&tagVersion===version&&timing===(i===0?'async':'defer')))
  assert.match(html,/<button id="menuToggle"[^>]*>\s*<svg\b/)
  assert(html.includes('rel="icon" type="image/png" href="./assets/generated/wax-seal-qm.png?v='+version+'"'))
  assert.doesNotMatch(html,/[☰⌕]/)
  for(const doc of [html,inviteHtml]){
    assert(doc.includes('name="wedding-release" content="'+version+'"'))
    assert(doc.includes('./update.js?v='+version))
    for(const [,ref] of doc.matchAll(/(?:src|href)="\.\/([^"]+)"/g)){
      const [file,query]=ref.split('?')
      assert(files.includes(file))
      if(file==='index.html')assert.match(query,/^(retry|login)=1$/)
      else assert.equal(query,'v='+version)
    }
  }
  for(const file of ['invitation/model.js','dashboard.css','invitation/theme.css','invitation/fonts.css','css/app-components.css']){
    assert(read(path.join(folder,file)).includes('?v='+version))
  }
  // Đóng gói thêm ?v= vào mọi đường dẫn ảnh, nhưng tên tệp QR khách tải về không được dính theo.
  const downloads=read(path.join(folder,'js/invitation.js')).split('\n').filter(line=>/\.download = |\[, type = /.test(line))
  assert(downloads.some(line=>line.includes('QR-mung-cuoi-')))
  assert(downloads.every(line=>!line.includes('?v=')),downloads.join('\n'))
  // Số phiên bản chỉ dành cho địa chỉ. Tên tệp trần dùng để so sánh mà dính ?v= thì trên web không bao giờ khớp nữa.
  for(const file of files.filter(f=>/\.js$/.test(f)))assert.doesNotMatch(read(path.join(folder,file)),/(['"`])[\w-]+\.(?:webp|png|woff2)\?v=\d+\1/,file)
  // Và asset() phải nhận địa chỉ có số phiên bản, không thì ảnh lặng lẽ biến mất.
  const invitation=read(path.join(folder,'js/invitation.js'))
  const accepts=new RegExp(invitation.match(/typeof url === 'string' && \/(.+?)\/\.test\(url\)/)[1])
  const versioned=[...invitation.matchAll(/'(\.\/assets\/[^']+\?v=\d+)'/g)].map(match=>match[1])
  assert(versioned.length)
  for(const url of versioned)assert.match(url,accepts)
  assert(read(path.join(folder,'supabase-config.js')).includes('sb_publishable_fixture_only'))
  const closed=pack('--maintenance')
  assert.deepEqual(fs.readdirSync(path.join(__dirname,closed)),['index.html'])
  assert(!/<script|<link|<img/i.test(read(path.join(closed,'index.html'))))
})
test('003 and 004 release script has one transaction and unique SQL declarations',()=>{
  const out=execFileSync(process.execPath,['supabase/prepare-cutover.cjs'],{cwd:__dirname,env,encoding:'utf8'})
  const sql=fs.readFileSync(path.join(out.trim().split('Prepared only: ')[1],'003-004.sql'),'utf8')
  assert.deepEqual(sql.match(/^(?:begin|commit|rollback);/gmi),['begin;','commit;'])
  const names=Array.from(sql.matchAll(/^create function ([^(]+)/gmi),m=>m[1])
  assert.equal(names.length,20)
  assert.equal(new Set(names).size,names.length)
  assert.equal(sql.split('$function$').length,2*names.length+1)
  assert(sql.includes('perform wedding_private.validate_plan(plan_payload)'))
  assert(!/drop table|truncate table|delete from public\./i.test(sql))
  for(const name of ['preflight','verify']){
    const report=read('supabase/release-'+name+'.sql')
    assert.match(report,/^begin transaction .*read only;/m)
    assert.match(report,/rollback;\s*$/)
    for(const fn of names)if(name==='verify')assert(report.includes("'"+fn+"("),fn)
  }
})
test('Pages Auth-only bundle pins Auth endpoint and excludes planner code, storage and data',()=>{
  const mode='--auth-only'
  for(const bad of ['','invalid','sb_secret_fixture']){
    const out=spawnSync(process.execPath,['package-pages.cjs',mode],{cwd:__dirname,
      env:{...env,WEDDING_PUBLIC_URL:'https://sample.supabase.co',WEDDING_PUBLIC_KEY:bad}})
    assert.equal(out.status,1)
  }
  const folder=pack(mode,{WEDDING_PUBLIC_URL:'https://sample.supabase.co',WEDDING_PUBLIC_KEY:'sb_publishable_fixture',OTHER:'never-embed-fixture'})
  const files=fs.readdirSync(path.join(__dirname,folder)).sort()
  assert.deepEqual(files,['index.html','uid-config.js','uid-oauth.js','uid-verify.js'])
  const html=read(path.join(folder,'index.html'))
  assert(html.includes('connect-src https://sample.supabase.co/auth/v1/'))
  assert(!html.includes('<form'))
  assert.deepEqual([...html.matchAll(/src="\.\/([^"]+)"/g)].map(m=>m[1]),files.slice(1))
  for(const file of files)assert.doesNotMatch(read(path.join(folder,file)),/guests\.js|localStorage|\/rest\/|wedding_access|never-embed-fixture|\.private\//)
})

test('new release arriving during an edit waits for a successful save and a live response', async () => {
  const vm=require('node:vm')
  let now=0, dirty=false, offline=false, poll, retry, started, resolveProbe
  const navigations=[]
  const location={origin:'https://example.org',pathname:'/plan/',href:'https://example.org/plan/?lang=vi#home',
    replace:href=>navigations.push(href)}
  const document={querySelector:s=>s.startsWith('meta')?{content:'1800000000000'}:null,addEventListener(){}}
  const window={addEventListener(){},weddingUpdateBlocked:()=>dirty}
  const run=()=>new Promise(resolve=>{started=resolve;poll()})
  vm.runInNewContext(read('update.js'),{
    document,window,location,URL,AbortController,navigator:{onLine:true},
    performance:{now:()=>now},setInterval:f=>{poll=f},clearTimeout(){},
    setTimeout:(f,ms)=>{if(ms===3000)retry=f},
    fetch:async url=>{
      assert.equal(url.searchParams.has('lang'),false)
      if(offline)throw Error('offline')
      if(started){const signal=started;started=null;await new Promise(r=>{resolveProbe=r;signal()})}
      return {ok:true,text:async()=>'<meta name="wedding-release" content="1800000000001">'}
    }
  })
  // Let the initial idle period pass before changing form state mid-request.
  now=6000
  await run()
  dirty=true
  resolveProbe()
  await new Promise(r=>setImmediate(r))
  assert.equal(navigations.length,0)
  await retry()
  assert.equal(navigations.length,0)
  dirty=false
  offline=true
  await retry()
  assert.equal(navigations.length,0)
  offline=false
  await poll()
  assert.deepEqual(navigations,['https://example.org/plan/?lang=vi&release=1800000000001#home'])
})

test('release auto-packages image files in assets/photos and skips non-images',()=>{
  const photosDir=path.join(__dirname,'assets','photos')
  const hadPhotosDir=fs.existsSync(photosDir)
  const tempDir=path.join(photosDir,'__release-test-'+process.pid)
  fs.mkdirSync(tempDir,{recursive:true})
  try{
    for(const name of ['sample.webp','sample.jpg','sample.jpeg','sample.png','notes.txt']){
      fs.writeFileSync(path.join(tempDir,name),'fixture')
    }
    const folder=pack('--release',{WEDDING_PUBLIC_URL:'https://sample.supabase.co',WEDDING_PUBLIC_KEY:'sb_publishable_fixture_only'})
    const files=fs.readdirSync(path.join(__dirname,folder),{recursive:true}).map(f=>f.replaceAll('\\','/'))
    const prefix='assets/photos/__release-test-'+process.pid+'/'
    for(const name of ['sample.webp','sample.jpg','sample.jpeg','sample.png']){
      assert(files.includes(prefix+name), 'missing '+name)
    }
    assert(!files.includes(prefix+'notes.txt'))
  }finally{
    fs.rmSync(tempDir,{recursive:true,force:true})
    if(!hadPhotosDir)fs.rmSync(photosDir,{recursive:true,force:true})
  }
})
