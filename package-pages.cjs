'use strict';

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const projectRoot = path.resolve(__dirname);
const photoExtensions = /\.(?:webp|jpg|jpeg|png)$/i;
const allowlist = [
  'index.html',
  'remote.html',
  'remote-sw.js',
  'remote.css',
  'remote-controls.css',
  'remote-library.css',
  'js/remote.js',
  'js/remote-direct.js',
  'js/remote-offline.js',
  'js/remote-player.js',
  'js/remote-controls.js',
  'js/remote-library.js',
  'js/boot.js',
  'css/app-tokens.css',
  'css/app-components.css',
  'css/seating.css',
  'css/seating-print.css',
  'css/app-experience.css',
  'js/view-kit.js',
  'js/sync-queue.js',
  'js/workspace.js',
  'assets/app-art/dashboard-banner.webp',
  'assets/app-art/startup-envelope.webp',
  'assets/app-art/guest-invitation-envelope.webp',
  'assets/app-art/stage-floral-arch.png',
  'assets/app-art/empty-state-pastel.png',
  'assets/app-art/milestone-confetti-sheet.png',
  'update.js',
  'drafts.js',
  'thiep-cuoi.html',
  'invitation/api.js',
  'invitation/model.js',
  'invitation/render.js',
  'invitation/editor.js',
  'invitation/editor.css',
  'invitation/responses.js',
  'invitation/responses.css',
  'invitation/theme.css',
  'invitation/fonts.css',
  'css/tokens.css',
  'css/envelope.css',
  'css/invitation.css',
  'css/love-story.css',
  'js/wedding-data.js',
  'js/invitation.js',
  'js/music.js',
  'js/image-worker.js',
  'js/petals-canvas.js',
  'js/silk.js',
  'js/motion-choice.js',
  'js/scenes.js',
  'js/photo-viewer.js',
  'js/love-story.js',
  'js/effects.js',
  'js/gate.js',
  'js/space.js',
  'js/closing.js',
  'js/rings.js',
  'js/landscape.js',
  'js/page-turn.js',
  'js/envelope-space.js',
  'js/invitation-motion.js',
  'assets/audio/nothings-gonna-change-my-love-lofi.mp3',
  'assets/audio/sfx-opening.mp3',
  'assets/audio/sfx-veil.mp3',
  'assets/audio/sfx-gold.mp3',
  'assets/audio/sfx-petal.mp3',
  'assets/audio/sfx-lights.mp3',
  'assets/audio/sfx-shimmer.mp3',
  'assets/audio/sfx-chime.mp3',
  'assets/audio/sfx-rings.mp3',
  'assets/audio/sfx-book.mp3',
  'assets/audio/sfx-leaf.mp3',
  'assets/audio/bed-morning.mp3',
  'assets/audio/bed-water.mp3',
  'assets/audio/bed-evening.mp3',
  'assets/videos/dinh-hon.mp4',
  'assets/videos/pre-clip-vuon.mp4',
  'assets/videos/pre-clip-vuon-xem.mp4',
  'assets/fonts/pinyon-script-latin-400-normal.woff2',
  'assets/fonts/pinyon-script-vietnamese-400-normal.woff2',
  'assets/fonts/pinyon-script-OFL.txt',
  'assets/fonts/be-vietnam-pro-latin-300-normal.woff2',
  'assets/fonts/be-vietnam-pro-latin-500-normal.woff2',
  'assets/fonts/be-vietnam-pro-vietnamese-300-normal.woff2',
  'assets/fonts/be-vietnam-pro-vietnamese-500-normal.woff2',
  'assets/fonts/cormorant-garamond-latin-wght-italic.woff2',
  'assets/fonts/cormorant-garamond-vietnamese-wght-italic.woff2',
  'assets/generated/hero-desktop.webp',
  'assets/generated/hero-mobile.webp',
  'assets/generated/footer-bg.webp',
  'assets/generated/wax-seal-qm.png',
  'assets/generated/wax-seal.webp',
  'assets/generated/wax-seal-kia.webp',
  'assets/generated/paper-grain.webp',
  'assets/generated/scene-petals.webp',
  'assets/generated/scene-veil.webp',
  'assets/generated/scene-satin.webp',
  'assets/generated/scene-ribbon.webp',
  'assets/generated/scene-letter-top.webp',
  'assets/generated/scene-letter-mid.webp',
  'assets/generated/scene-letter-end.webp',
  'assets/generated/garden-dusk-wide.webp',
  'assets/generated/garden-dusk-tall.webp',
  'assets/generated/garden-dusk-wide-unlit.webp',
  'assets/generated/garden-dusk-tall-unlit.webp',
  'assets/generated/garden-dusk-wide-ban-do.webp',
  'assets/generated/garden-dusk-tall-ban-do.webp',
  'assets/generated/canh-bien-may-wide.webp',
  'assets/generated/canh-bien-may-wide-ban-do.webp',
  'assets/generated/canh-bien-may-tall.webp',
  'assets/generated/canh-bien-may-tall-ban-do.webp',
  'assets/generated/canh-ho-sang-wide.webp',
  'assets/generated/canh-ho-sang-wide-ban-do.webp',
  'assets/generated/canh-ho-sang-tall.webp',
  'assets/generated/canh-ho-sang-tall-ban-do.webp',
  'assets/generated/canh-nha-kinh-wide.webp',
  'assets/generated/canh-nha-kinh-wide-ban-do.webp',
  'assets/generated/canh-nha-kinh-tall.webp',
  'assets/generated/canh-nha-kinh-tall-ban-do.webp',
  'assets/generated/canh-ho-nen-wide.webp',
  'assets/generated/canh-ho-nen-wide-ban-do.webp',
  'assets/generated/canh-ho-nen-tall.webp',
  'assets/generated/canh-ho-nen-tall-ban-do.webp',
  'assets/generated/canh-hien-voan-wide.webp',
  'assets/generated/canh-hien-voan-wide-ban-do.webp',
  'assets/generated/canh-hien-voan-tall.webp',
  'assets/generated/canh-hien-voan-tall-ban-do.webp',
  'assets/generated/canh-doi-co-wide.webp',
  'assets/generated/canh-doi-co-wide-ban-do.webp',
  'assets/generated/canh-doi-co-tall.webp',
  'assets/generated/canh-doi-co-tall-ban-do.webp',
  'assets/generated/guestbook-cloth.webp',
  'assets/generated/guestbook-paper.webp',
  'assets/generated/gold-thread.svg',
  'assets/generated/gift-box.webp',
  'assets/generated/vinyl.webp',
  'assets/generated/scene-tear-cream.webp',
  'assets/generated/scene-cafe.webp',
  'assets/generated/scene-trip.webp',
  'assets/generated/scene-ring.webp',
  'assets/generated/envelope-back.webp',
  'assets/generated/envelope-pocket.webp',
  'assets/generated/envelope-flap.webp',
  'assets/generated/envelope-flap-kia.webp',
  'assets/generated/envelope-flapback.webp',
  'assets/generated/envelope-flapshade.webp',
  'assets/generated/envelope-foilmask.webp',
  'assets/generated/envelope-loop.webp',
  'assets/generated/envelope-ribbon.webp',
  'assets/generated/envelope-sealback.webp',
  'assets/generated/envelope-tail.webp',
  'assets/generated/envelope-sprig.webp',
  'assets/generated/envelope-card.webp',
  'assets/generated/envelope-silk-wide.webp',
  'assets/generated/envelope-silk-tall.webp',
  'assets/generated/envelope-room-tall.webp',
  'assets/generated/envelope-drape-far-tall.webp',
  'assets/generated/envelope-drape-near-tall.webp',
  'assets/generated/envelope-room-wide.webp',
  'assets/generated/envelope-drape-far-wide.webp',
  'assets/generated/envelope-drape-near-wide.webp',
  'assets/generated/envelope-room-tall-sau.webp',
  'assets/generated/envelope-room-wide-sau.webp',
  'assets/generated/envelope-bouquet-top-sau.webp',
  'assets/generated/envelope-bouquet-bottom-sau.webp',
  'assets/generated/envelope-bouquet-top.webp',
  'assets/generated/envelope-bouquet-bottom.webp',
  'assets/generated/groom-portrait.webp',
  'assets/generated/bride-portrait.webp',
  'assets/generated/story-01.webp',
  'assets/generated/story-02.webp',
  'assets/generated/story-03.webp',
  'assets/generated/album-01.webp',
  'assets/generated/album-02.webp',
  'assets/generated/album-03.webp',
  'assets/generated/album-04.webp',
  'assets/generated/album-05.webp',
  'assets/generated/album-06.webp',
  'assets/generated/venue-pavillon.webp',
  'assets/generated/og-cover.jpg',
  'invitation/fonts/be-vietnam-pro-latin-400-normal.woff2',
  'invitation/fonts/be-vietnam-pro-latin-600-normal.woff2',
  'invitation/fonts/be-vietnam-pro-vietnamese-400-normal.woff2',
  'invitation/fonts/be-vietnam-pro-vietnamese-600-normal.woff2',
  'invitation/fonts/be-vietnam-pro.txt',
  'invitation/fonts/cormorant-garamond-latin-wght-normal.woff2',
  'invitation/fonts/cormorant-garamond-vietnamese-wght-normal.woff2',
  'invitation/fonts/cormorant-garamond.txt',
  'invitation/fonts/dancing-script-latin-wght-normal.woff2',
  'invitation/fonts/dancing-script-vietnamese-wght-normal.woff2',
  'invitation/fonts/dancing-script.txt',
  'art/invitation/roses.webp',
  'art/invitation/0.webp',
  'art/invitation/1.webp',
  'art/invitation/2.webp',
  'art/invitation/3.webp',
  'art/invitation/4.webp',
  'art/invitation/5.webp',
  'art/invitation/6.webp',
  'art/invitation/7.webp',
  'art/invitation/8.webp',
  'style.css',
  'model.js',
  'csv.js',
  'room.js',
  'js/seating-print.js',
  'supabase-config.js',
  'sync.js',
  'oauth.js',
  'stages.js',
  'home-dates.js',
  'admin-home.js',
  'admin-home.css',
  'prewedding.js',
  'prewedding.css',
  'app.js',
  'dashboard.js',
  'dashboard.css',
  'reference-costs.js',
  'costs.js',
  'tasks.js',
  'tasks.css',
  'timeline.js',
  'timeline.css',
  'batch.js',
  'workbook.js',
  'workbook.css',
  'expenses.js',
  'expenses.css',
  'expense-form.js',
  'expense-form.css',
  'art/dining.webp',
  'art/chair.webp',
  'art/stage.webp',
  'art/arch.webp',
  'art/account.webp',
  'art/admin.webp',
  'art/banquet.webp',
  'art/data.webp',
  'art/garden.webp',
  'art/hall.webp',
  'art/welcome.webp',
  'art/guests.webp',
  'art/hero.webp',
  'art/invitation.webp',
  'art/overview.webp',
  'art/rsvp.webp',
  'art/seating.webp',
  'art/tables.webp',
  'migration.js',
  'samples/khach-moi.csv',
  'samples/ban-tiec.csv',
];

function assertNoSymlinkSegments(absolutePath) {
  const normalized = path.resolve(absolutePath);
  const { root } = path.parse(normalized);
  const segments = normalized.slice(root.length).split(path.sep).filter(Boolean);
  let current = root;

  for (const segment of segments) {
    current = path.join(current, segment);
    let stats;
    try {
      stats = fs.lstatSync(current);
    } catch (error) {
      if (error.code === 'ENOENT') {
        throw new Error(`Required path is missing: ${path.relative(projectRoot, current) || '.'}`);
      }
      throw error;
    }
    if (stats.isSymbolicLink()) {
      throw new Error(`Symlinks are not allowed: ${path.relative(projectRoot, current) || '.'}`);
    }
  }
}

function assertInsideProject(absolutePath) {
  const relative = path.relative(projectRoot, absolutePath);
  if (relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    throw new Error(`Path escapes the project directory: ${absolutePath}`);
  }
}

function inspectSource(relativePath) {
  const sourcePath = path.resolve(projectRoot, relativePath);
  assertInsideProject(sourcePath);
  assertNoSymlinkSegments(sourcePath);

  const stats = fs.lstatSync(sourcePath);
  if (!stats.isFile() || stats.isSymbolicLink()) {
    throw new Error(`Allowlisted source must be a regular file: ${relativePath}`);
  }
  return sourcePath;
}

function discoverPhotoAssets() {
  const photosDir = path.join(projectRoot, 'assets', 'photos');
  let stats;
  try {
    stats = fs.lstatSync(photosDir);
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
  assertInsideProject(photosDir);
  assertNoSymlinkSegments(photosDir);
  if (stats.isSymbolicLink() || !stats.isDirectory()) {
    throw new Error('assets/photos must be a real directory, not a symlink or file.');
  }
  const found = [];
  function walk(directory, relativeDirectory) {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const relativePath = `${relativeDirectory}/${entry.name}`;
      const absolutePath = path.join(directory, entry.name);
      if (entry.isSymbolicLink()) {
        throw new Error(`Symlinks are not allowed: ${relativePath}`);
      }
      if (entry.isDirectory()) {
        walk(absolutePath, relativePath);
      } else if (entry.isFile()) {
        if (photoExtensions.test(entry.name)) found.push(relativePath);
      } else {
        throw new Error(`Unexpected filesystem entry in assets/photos: ${relativePath}`);
      }
    }
  }
  walk(photosDir, 'assets/photos');
  return found.sort();
}

function inspectOutput(outputDirectory, files=allowlist) {
  const expected = new Set(files.map((item) => item.split(path.sep).join('/')));
  const actual = [];

  function walk(directory, relativeDirectory = '') {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const relativePath = relativeDirectory ? `${relativeDirectory}/${entry.name}` : entry.name;
      const absolutePath = path.join(directory, entry.name);
      if (entry.isSymbolicLink()) {
        throw new Error(`Output contains a symlink: ${relativePath}`);
      }
      if (entry.isDirectory()) {
        walk(absolutePath, relativePath);
      } else if (entry.isFile()) {
        actual.push(relativePath);
      } else {
        throw new Error(`Output contains an unexpected filesystem entry: ${relativePath}`);
      }
    }
  }

  walk(outputDirectory);
  actual.sort();
  const expectedSorted = [...expected].sort();
  if (actual.length !== expectedSorted.length || actual.some((item, index) => item !== expectedSorted[index])) {
    const actualSet = new Set(actual);
    const missing = expectedSorted.filter((item) => !actualSet.has(item));
    const unexpected = actual.filter((item) => !expected.has(item));
    throw new Error(`Packaged file list does not match the allowlist. Missing: ${missing.join(', ') || 'none'}; unexpected: ${unexpected.join(', ') || 'none'}`);
  }
}

const plannerScripts = [
  'js/boot.js',
  'model.js',
  'csv.js',
  'room.js',
  'js/seating-print.js',
  'supabase-config.js',
  'migration.js',
  'oauth.js',
  'sync.js',
  'invitation/api.js',
  'js/wedding-data.js',
  'invitation/model.js',
  'invitation/editor.js',
  'invitation/responses.js',
  'dashboard.js',
  'js/view-kit.js',
  'reference-costs.js',
  'costs.js',
  'expense-form.js',
  'expenses.js',
  'tasks.js',
  'timeline.js',
  'batch.js',
  'workbook.js',
  'stages.js',
  'home-dates.js',
  'admin-home.js',
  'prewedding.js',
  'drafts.js',
  'js/sync-queue.js',
  'js/workspace.js',
  'app.js',
  'update.js',
];

function validatePageScripts(html, planner, version) {
  const markup=html.replace(/<!--[\s\S]*?-->/g,'');
  const scripts=[...markup.matchAll(/<script\b([^>]*)>/gi)].map(([,attrs])=>{
    const match=attrs.trim().match(/^src="\.\/((?:invitation\/|js\/)?[a-z-]+\.js)(?:\?v=(\d+))?"(?: (async|defer))?$/);
    if(!match || !allowlist.includes(match[1]) || match[2]!==version || (!planner&&match[3]!=='defer')){
      throw Error('Unexpected script in website');
    }
    return {file:match[1],timing:match[3]};
  });
  if(planner && (scripts.length!==plannerScripts.length || scripts.some((script,index)=>
    script.file!==plannerScripts[index] || script.timing!==(index===0?'async':'defer')))){
    throw Error('Planner startup scripts are missing, out of order or parser-blocking');
  }
}

/*
 * Chú thích trong mã của thiệp chiếm một phần tư dung lượng khách phải tải, nên bản đăng bỏ các dòng chỉ có chú thích.
 * Chỉ đụng tới dòng trọn vẹn là chú thích, và để lại dòng trống nên số dòng khi báo lỗi vẫn khớp với mã trong repo.
 */
function withoutComments(source, relativePath) {
  const blank=text=>text.replace(/[^\n]+/g,'')
  let trimmed=source.replace(/\r\n/g,'\n').replace(/^[ \t]*\/\*(?:(?!\*\/)[^])*\*\/[ \t]*$/gm,blank)
  if(relativePath.endsWith('.js')){
    trimmed=trimmed.replace(/^[ \t]*\/\/.*$/gm,'')
    new vm.Script(trimmed,{filename:relativePath})
  }
  return trimmed
}

function packagePages() {
  assertNoSymlinkSegments(projectRoot);
  assertNoSymlinkSegments(__filename);

  const release=process.argv.includes('--release')
  const maintenance=process.argv.includes('--maintenance')
  const identity=process.argv.includes('--auth-only')
  if(process.argv.length>3||process.argv.length===3&&!release&&!maintenance&&!identity)throw Error('Select one known mode')
  const url=process.env.WEDDING_PUBLIC_URL
  const publishableKey=process.env.WEDDING_PUBLIC_KEY
  if((release||identity)&&(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url)||!/^sb_publishable_[a-zA-Z0-9_-]+$/.test(publishableKey))){
    throw Error('Release requires an HTTPS Supabase project and publishable key')
  }
  const packagedFiles = maintenance||identity?[]:[...new Set([...allowlist, ...discoverPhotoAssets()])];
  const sources = packagedFiles.map((relativePath) => ({
    relativePath,
    absolutePath: inspectSource(relativePath),
  }));

  const guestHtml = maintenance||identity?'':fs.readFileSync(path.join(projectRoot,'thiep-cuoi.html'),'utf8')
  const html = maintenance||identity?'':fs.readFileSync(path.join(projectRoot, 'index.html'), 'utf8')
  if(!maintenance&&!identity){
    validatePageScripts(html,true);
    validatePageScripts(guestHtml,false);
  }
  const invitationCode=new Set([...guestHtml.matchAll(/(?:src|href)="\.\/([^"]+\.(?:js|css))"/g)].map(([,file])=>file))
  const checksDirectory = path.join(projectRoot, '.local-checks');
  try {
    const stats = fs.lstatSync(checksDirectory);
    if (stats.isSymbolicLink() || !stats.isDirectory()) {
      throw new Error('.local-checks must be a real directory, not a symlink or file.');
    }
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    fs.mkdirSync(checksDirectory);
  }
  assertNoSymlinkSegments(checksDirectory);

  const prefix = `pages-${new Date().toISOString().replace(/[:.]/g, '-')}-${process.pid}-`;
  const outputDirectory = fs.mkdtempSync(path.join(checksDirectory, prefix));

  if(identity){
    const csp="default-src 'none'; base-uri 'none'; form-action 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src "+url+"/auth/v1/"
    const page=fs.readFileSync(inspectSource('uid-check/index.html'),'utf8')
      .replace('<head>', '<head><meta http-equiv="Content-Security-Policy" content="'+csp+'">')
      .replace(/<form hidden id="setup"[^]*?<\/form>/,'')
      .replace('src="/config.js"','src="./uid-config.js"')
      .replace('src="/oauth.js"','src="./uid-oauth.js"')
      .replace('src="/verify.js"','src="./uid-verify.js"')
    const files={
      'index.html':page,
      'uid-config.js':'window.weddingConfig=Object.freeze('+JSON.stringify({url,publishableKey})+')',
      'uid-oauth.js':fs.readFileSync(inspectSource('oauth.js')),
      'uid-verify.js':fs.readFileSync(inspectSource('uid-check/verify.js'))
    }
    for(const [file,content] of Object.entries(files)){
      fs.writeFileSync(path.join(outputDirectory,file),content,{flag:'wx'})
    }
    inspectOutput(outputDirectory,Object.keys(files))
  }else if(maintenance){
    fs.writeFileSync(path.join(outputDirectory,'index.html'),'<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Bảo trì</title><h1>Trang đang bảo trì</h1><p>Vui lòng quay lại sau.</p></html>',{flag:'wx'})
  }else try {
    const version = String(Date.now())
    for (const { relativePath, absolutePath } of sources) {
      const outputPath = path.join(outputDirectory, ...relativePath.split('/'));
      fs.mkdirSync(path.dirname(outputPath), { recursive: true });
      if(relativePath==='supabase-config.js'){
        const config=release?{url,publishableKey}:{url:'',publishableKey:''}
        fs.writeFileSync(outputPath,'window.weddingConfig=Object.freeze('+JSON.stringify(config)+')',{flag:'wx'})
      }else if(['index.html','thiep-cuoi.html','remote.html'].includes(relativePath)){
        const documentHtml=relativePath==='remote.html'?fs.readFileSync(absolutePath,'utf8'):relativePath==='index.html'?html:guestHtml
        const connectMatch=documentHtml.match(/connect-src ([^;"]*)/)
        if(!connectMatch||!connectMatch[1].split(/\s+/).includes('https://*.supabase.co'))throw Error('Check connect-src before packaging')
        if(relativePath==='thiep-cuoi.html'){
          const connectSources=connectMatch[1].split(/\s+/).filter(Boolean)
          for(const origin of ['https://script.google.com','https://script.googleusercontent.com']){
            if(!connectSources.includes(origin))throw Error(`Missing ${origin} in thiep-cuoi.html connect-src`)
          }
          const frameMatch=documentHtml.match(/frame-src ([^;"]*)/)
          const frameSources=frameMatch?frameMatch[1].split(/\s+/).filter(Boolean):[]
          for(const origin of ['https://www.google.com','https://maps.google.com']){
            if(!frameSources.includes(origin))throw Error(`Missing ${origin} in thiep-cuoi.html frame-src`)
          }
        }
        // Pin the Cloud project on release; drop the wildcard elsewhere without mixing 'none' into a source list.
        const page = documentHtml
          .replace(/connect-src ([^;"]*)/,(_,sources)=>{
            const rest=sources.split(/\s+/).filter(source=>source&&source!=='https://*.supabase.co'&&!(release&&source==="'self'"))
            const all=[...(release?[url,"'self'"]:[]),...rest]
            if(relativePath==='remote.html'){
              const wildcard=all.indexOf('wss://*.supabase.co')
              if(wildcard>=0)all.splice(wildcard,1)
              if(release)all.push(url.replace('https:', 'wss:'))
            }
            return 'connect-src '+(all.length?all.join(' '):"'none'")
          })
          .replace(/(?:img-src|media-src) [^;"]*/g, sources => relativePath==='remote.html' ?
            sources.replace(/ https:\/\/\*\.supabase\.co\b/g,release?' '+url:'') : sources)
          .replace('<head>', '<head>\n<meta name="wedding-release" content="'+version+'">')
          .replace(/((?:src|href)="\.\/[^"]+\.(?:css|js))"/g, '$1?v='+version+'"')
          .replace(/(<img [^>]*src="\.\/assets\/(?:app-art|generated)\/[^"]+\.webp)"/g, '$1?v='+version+'"')
          .replace(/(<link rel="preload"[^>]* href="\.\/[^"]+\.(?:webp|woff2))"/g, '$1?v='+version+'"')
          .replace(/(<link rel="icon"[^>]* href="\.\/[^"]+\.png)"/g, '$1?v='+version+'"')
        validatePageScripts(page,relativePath==='index.html',version);
        fs.writeFileSync(outputPath,page,{flag:'wx'})
      }else if(relativePath.endsWith('.css') || ['js/workspace.js','js/invitation.js','invitation/model.js'].includes(relativePath)){
        const raw=fs.readFileSync(absolutePath,'utf8')
        const source=invitationCode.has(relativePath)?withoutComments(raw,relativePath):raw
        const versioned=source.replace(/\.(webp|png|woff2)(?=['")])/g,'.$1?v='+version)
        fs.writeFileSync(outputPath,versioned,{flag:'wx'})
      }else if(invitationCode.has(relativePath)&&relativePath.endsWith('.js')){
        fs.writeFileSync(outputPath,withoutComments(fs.readFileSync(absolutePath,'utf8'),relativePath),{flag:'wx'})
      }else fs.copyFileSync(absolutePath, outputPath, fs.constants.COPYFILE_EXCL);
    }
    inspectOutput(outputDirectory, packagedFiles);
  } catch (error) {
    process.stderr.write('Incomplete output, do not deploy: ' + outputDirectory + '\n');
    throw error;
  }

  if(process.env.GITHUB_ACTIONS==='true'&&process.env.GITHUB_OUTPUT){
    fs.appendFileSync(process.env.GITHUB_OUTPUT,'directory='+outputDirectory+'\n')
  }
  process.stdout.write(`GitHub Pages artifact staged at ${path.relative(projectRoot, outputDirectory)}\n`);
}

try {
  packagePages();
} catch (error) {
  process.stderr.write(`GitHub Pages packaging failed: ${error.message}\n`);
  process.exitCode = 1;
}
