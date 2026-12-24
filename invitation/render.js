'use strict';
window.InvitationRender = (() => {
  function el(tag, cls, ...children) {
    const n = document.createElement(tag)
    if (cls) n.className = 'wi-' + cls
    n.append(...children.filter(c=>c!=null))
    return n
  }
  const box=(cls,...args)=>el('div',cls,...args)
  const label=t=>el('p','label',t)
  const prose=t=>el('p','prose',t)
  function button(text,action,cls='button',name) {
    const b=el('button',cls,text)
    b.type='button'
    b.onclick=action
    if(name) b.setAttribute('aria-label',name)
    return b
  }
  function mount(host,d,preview=false,opened=false) {
    const root=box()
    root.className='wedding-inv'
    host.replaceChildren(root)
    let dead=false, timer, opening, dialog
    const sources=new Map()
    const lazy=new IntersectionObserver(entries=>{
      for(const e of entries) if(e.isIntersecting){
        lazy.unobserve(e.target)
        e.target.loadPhoto()
      }
    },{rootMargin:'360px'})
    function photo(id,alt,immediate=false) {
      const frame=box('photo')
      if(!id) return frame
      const img=el('img')
      img.alt=alt
      frame.append(img)
      img.loadPhoto=async()=>{
        if(!sources.has(id)) sources.set(id,InvitationModel.image(id,preview))
        try {
          const url=await sources.get(id)
          if(!dead) img.src=url
        } catch {img.alt='Chưa tải được ảnh · '+alt}
      }
      if(immediate) img.loadPhoto()
      else lazy.observe(img)
      return frame
    }
    const names=d.groom+' & '+d.bride
    const [year,month,day]=d.date.split('-').map(Number)
    const date=d.date.split('-').reverse().join(' · ')
    const mark=()=>d.sample?box('sample','Thiệp mẫu · Thông tin minh họa'):null
    const entry=box('entry',label('Trân trọng kính mời'),el('h1',null,d.groom,el('span',null,' & '),d.bride),label(date))
    const seal=button((d.groom.trim()[0]||'')+' & '+(d.bride.trim()[0]||''),open,'envelope-seal','Mở phong bì')
    const envelope=box('envelope',box('envelope-paper',names),box('envelope-pocket'),box('envelope-flap'),seal)
    envelope.onclick=open
    entry.append(envelope,box('entry-actions',button('Mở thiệp cưới',open)))
    if(d.sample) entry.append(mark())
    const pages=box('revealing')
    pages.hidden=true
    root.append(entry,pages)
    if(preview && opened){entry.hidden=true;pages.hidden=false}
    function open() {
      if(opening) return
      entry.classList.add('wi-opening')
      opening=setTimeout(()=>{
        entry.hidden=true
        pages.hidden=false
        pages.tabIndex=-1
        pages.focus({preventScroll:true})
        if(!preview) window.scrollTo(0,0)
      },matchMedia('(prefers-reduced-motion: reduce)').matches?0:900)
    }
    const visible=k=>!d.hidden.includes(k)
    function section(cls,title,...content) {
      const s=el('section',cls,box('wrap',title?box('heading',el('h2',null,title)):null,...content))
      s.classList.add('wi-section')
      pages.append(s)
      return s
    }
    let schedule,venue
    if(visible('cover')){
      const quick=visible('timeline')||visible('venue')?button('Giờ & địa điểm ↓',()=> (schedule||venue)?.scrollIntoView({block:'start'})):null
      pages.append(box('cover',photo(d.cover,names,true),box('cover-content',mark(),el('h2',null,names),box('cover-date',date),box(null,quick))))
    }
    if(visible('greeting')) section('invite','Lời mời',prose(d.greeting),
      box('families',box(null,label('Nhà trai'),d.groomFamily),box(null,label('Nhà gái'),d.brideFamily)))
    if(visible('couple')) section('portraits','Chúng mình',box('portraits-grid',
      ...['groom','bride'].map(k=>box('portrait',photo(d[k+'Photo'],d[k]),label(k==='groom'?'Chú rể':'Cô dâu'),el('h3',null,d[k]),prose(d[k+'Bio'])))))
    if(visible('story')&&d.story.length) section('story','Chuyện chúng mình',el('ol','timeline',
      ...d.story.map((s,i)=>el('li',s.image?null:'text-only',s.image?photo(s.image,s.title):null,box(null,label(String(i+1).padStart(2,'0')),el('h3',null,s.title),prose(s.text))))))
    if(visible('album')&&d.album.length){
      let index=0
      const count=box(), stage=box()
      function show(i){
        index=(i+d.album.length)%d.album.length
        stage.replaceChildren(photo(d.album[index],names,true))
        count.textContent=(index+1)+' / '+d.album.length
        if(!dialog.open) dialog.showModal()
      }
      const arrows=move=>box('album-controls',button('←',()=>move(-1),'round','Ảnh trước'),button('→',()=>move(1),'round','Ảnh sau'))
      dialog=el('dialog','lightbox',box('dialog-top',count,button('×',()=>dialog.close(),'round','Đóng ảnh')),stage,arrows(step=>show(index+step)))
      dialog.setAttribute('aria-label','Album cưới')
      dialog.onkeydown=e=>{
        if(e.key==='ArrowLeft') show(index-1)
        if(e.key==='ArrowRight') show(index+1)
      }
      let start
      dialog.ontouchstart=e=>{start=e.touches[0].clientX}
      dialog.ontouchend=e=>{
        const dx=e.changedTouches[0].clientX-start
        if(Math.abs(dx)>50) show(index-Math.sign(dx))
      }
      const strip=box('strip',...d.album.map((id,i)=>button(photo(id,'Ảnh cưới '+(i+1)),()=>show(i),null)))
      section('album','Khoảnh khắc của đôi mình',strip,arrows(step=>strip.scrollBy({left:step*strip.firstChild.offsetWidth,behavior:'smooth'})),dialog)
    }
    if(visible('calendar')&&day){
      const table=el('table',null,el('thead',null,el('tr',null,...['T2','T3','T4','T5','T6','T7','CN'].map(t=>el('th',null,t)))))
      const offset=(new Date(year,month-1,1).getDay()+6)%7
      const last=new Date(year,month,0).getDate()
      const body=el('tbody')
      for(let j=1-offset;j<=last;j+=7){
        const row=el('tr')
        for(let i=j;i<j+7;i++) row.append(el('td',null,i===day?el('span','day',i):i>0&&i<=last?i:''))
        body.append(row)
      }
      table.append(body)
      section('calendar-section','Ngày chung đôi',box('calendar',mark(),el('h3',null,'Tháng '+month+' · '+year),table,box('lunar',d.lunar)))
    }
    const target=Date.parse(d.date+'T'+d.timeline[0]?.time+':00+07:00')
    if(visible('countdown')&&Number.isFinite(target)){
      const counter=box('counter')
      section('countdown',null,label('Đếm ngược đến ngày vui'),counter)
      function tick(){
        const n=Math.ceil((target-Date.now())/1000)
        if(n<=0){clearInterval(timer);counter.replaceChildren(date+' · '+d.timeline[0].time);return}
        counter.replaceChildren(...[Math.floor(n/86400),Math.floor(n/3600)%24,Math.floor(n/60)%60,n%60].map((x,i)=>box(null,el('strong',null,String(x).padStart(2,'0')),el('span',null,['Ngày','Giờ','Phút','Giây'][i]))))
      }
      timer=setInterval(tick,1000)
      tick()
    }
    if(visible('timeline')) schedule=section('schedule','Lịch trình',mark(),label(date),el('ol',null,...d.timeline.map(t=>el('li',null,el('time',null,t.time),t.title))))
    if(visible('venue')){
      const info=box(null,mark(),el('h3',null,d.venue),prose(d.address))
      if(!d.sample&&InvitationModel.validMap(d.map)){
        const link=el('a','button','Mở Google Maps ↗')
        link.href=d.map
        link.rel='noopener noreferrer'
        link.target='_blank'
        info.append(link)
      }
      venue=section('venue','Nơi gặp nhau',box('venue-grid',d.venuePhoto?photo(d.venuePhoto,d.venue):null,info))
    }
    if(visible('gift')){
      const cards=box('gift-cards')
      for(const k of ['groom','bride']){
        if(!d.sample&&!d[k+'Bank']&&!d[k+'QR']) continue
        cards.append(el('details','gift-card',el('summary',null,'Gửi đến '+d[k]),d.sample?box('qr-sample','Minh họa · Không thanh toán'):box(null,d[k+'QR']?photo(d[k+'QR'],'QR '+d[k]):null,prose(d[k+'Bank']))))
      }
      cards.hidden=true
      const toggle=button('Mở hộp quà',()=>{
        cards.hidden=!cards.hidden
        toggle.setAttribute('aria-expanded',String(!cards.hidden))
        toggle.textContent=cards.hidden?'Mở hộp quà':'Đóng hộp quà'
      },'button wi-gift-toggle')
      toggle.setAttribute('aria-expanded','false')
      section('gifts','Mừng cưới',box('gift-icon'),toggle,cards)
    }
    if(visible('thanks')) pages.append(box('finale',photo(d.endPhoto,names),box('wrap',label('Chân thành cảm ơn'),prose(d.thanks),box('signature',names),button('Về đầu thiệp ↑',()=>pages.scrollIntoView()))))
    return ()=>{
      dead=true
      clearTimeout(opening)
      clearInterval(timer)
      lazy.disconnect()
      dialog?.close()
      for(const promise of sources.values()) promise.then(url=>{if(url.startsWith('blob:')) URL.revokeObjectURL(url)},()=>{})
      root.remove()
    }
  }
  return {mount}
})()
