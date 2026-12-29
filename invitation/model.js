'use strict';
window.InvitationModel = (() => {
  const sections = Object.freeze({
    cover:'Ảnh bìa', greeting:'Lời mời', couple:'Cô dâu và chú rể', story:'Chuyện tình yêu',
    album:'Album', calendar:'Lịch cưới', countdown:'Đếm ngược', timeline:'Lịch trình',
    venue:'Địa điểm', gift:'Mừng cưới', thanks:'Lời cảm ơn'
  })
  const websiteFields = Object.freeze({
    greeting: { label:'Lời mời', section:'greeting' },
    thanks: { label:'Lời cảm ơn', section:'thanks' },
    groomBio: { label:'Giới thiệu chú rể', section:'couple' },
    brideBio: { label:'Giới thiệu cô dâu', section:'couple' }
  })
  function validWebsiteFields(fields) {
    return fields===undefined || Array.isArray(fields) && new Set(fields).size===fields.length &&
      fields.every(key => typeof key==='string' && Object.hasOwn(websiteFields,key))
  }
  const albumLayouts = Object.freeze({ grid: 'Lưới ảnh', strip: 'Dải ảnh ngang' })
  const defaultFrame = Object.freeze({ x:50, y:50, caption:'' })
  const sitePhotos = new Map((window.WEDDING_DATA?.collections ?? []).flatMap(collection =>
    collection.photos.map(photo => ['site:'+photo.src.split('/').pop().replace(/\.webp$/, ''), photo])))
  function validAlbumSettings(d) {
    const settings = d.albumSettings
    return settings === undefined || settings && typeof settings.publish === 'boolean' &&
      Object.hasOwn(albumLayouts, settings.layout) && Array.isArray(settings.frames) &&
      settings.frames.length === d.album.length && settings.frames.every(frame =>
        frame && [frame.x, frame.y].every(value => Number.isInteger(value) && value >= 0 && value <= 100) &&
        typeof frame.caption === 'string' && frame.caption.length <= 160)
  }
  function albumFrame(d, index) {
    return d.albumSettings?.frames[index] ?? defaultFrame
  }
  function albumPosition(frame) {
    return frame.x+'% '+frame.y+'%'
  }
  const sitePhoto = id => sitePhotos.get(id)
  /*
   * Mỗi mục: tên trong trình soạn, tiêu đề mặc định, các ô [nhãn, giá trị mặc định, loại].
   * Loại 'unused' là ô thiệp không còn hiện: trình soạn bỏ qua, nhưng khóa vẫn hợp lệ để đọc được bản đã đăng.
   */
  const siteSections = Object.freeze({
    cover: ['Ảnh bìa', '', { eyebrow:['Dòng trên tên hai bạn',''],
      envelopeTitle:['Dòng tiêu đề phong bì','Wedding Invitation'], envelopeLine:['Dòng trên tấm thiệp bên trong','Lễ Tân hôn'],
      envelopeHint:['Lời nhắn trên phong bì','Bật loa để nghe nhạc nhé ♪'] }],
    greeting: ['Lời mời', 'Trân trọng kính mời', { eyebrow:['Dòng trên tiêu đề',''] }],
    couple: ['Cô dâu và chú rể', 'Cô dâu & Chú rể'],
    date: ['Ngày cưới', 'Ngày cưới', { eyebrow:['Dòng trên tiêu đề',''],
      countdown:['Nhãn đếm ngược','Đếm ngược'], startTime:['Giờ bắt đầu',''], endTime:['Giờ kết thúc','','unused'], lunar:['Ngày âm',''],
      showCalendar:['Hiện lịch tháng','yes','toggle'], showCountdown:['Hiện đếm ngược','yes','toggle'] }],
    event: ['Lịch trình và địa điểm', 'Thời gian & Địa điểm', {
      venueName:['Tên địa điểm',''], floor:['Tầng / khu vực','Tầng 3'], agendaTitle:['Tiêu đề lịch trình','Chương trình'],
      dressTitle:['Tiêu đề trang phục','Dress code'], dressNote:['Gợi ý trang phục',''],
      dressColors:['Màu trang phục, mỗi dòng dạng #MÃMÀU Tên màu',''], mapEmbed:['Liên kết nhúng Google Maps',''],
      showVenue:['Hiện địa điểm','yes','toggle'], showTimeline:['Hiện lịch trình, photobooth và trang phục','yes','toggle'] }],
    rsvp: ['Xác nhận tham dự', 'Xác nhận tham dự', { eyebrow:['Dòng trên tiêu đề',''],
      intro:['Lời dẫn','Bạn xác nhận sớm giúp chúng mình để tiện xếp chỗ nhé.'] }],
    gift: ['Mừng cưới', 'Mừng cưới', { pending:['Lời nhắn khi chưa có thông tin','Thông tin sẽ được cập nhật sau.'],
      groomAccount:['Số tài khoản chú rể',''], groomHolder:['Chủ tài khoản chú rể',''],
      brideAccount:['Số tài khoản cô dâu',''], brideHolder:['Chủ tài khoản cô dâu',''] }],
    wishes: ['Sổ lời chúc', 'Sổ lời chúc', { empty:['Lời nhắn khi chưa có lời chúc','Chưa có lời chúc nào. Bạn viết lời đầu tiên nhé!'] }],
    story: ['Bốn chương Love story', 'Love story', { eyebrow:['Dòng trên tiêu đề',''] }],
    film: ['Video lễ đính hôn', 'Video lễ đính hôn', { name:['Tên video','Lễ đính hôn'], url:['Liên kết HTTPS tới video',''],
      caption:['Chú thích ảnh trang trí','','unused'] }],
    album: ['Album ảnh', 'Album', { photosTitle:['Tiêu đề bộ ảnh','','unused'] }],
    thanks: ['Lời cảm ơn', '', { eyebrow:['Dòng chữ lớn','Thank you'] }]
  })
  /*
   * Câu mẫu cũ của website, khóa title là tiêu đề mục. Bản đã đăng hay bản nháp còn giữ y nguyên câu mẫu
   * thì refresh() thay bằng câu mới; câu nào đã được sửa tay thì giữ nguyên. Chỉ ghi vào đây câu mà chủ thiệp
   * sẽ không tự gõ lại, vì gõ đúng câu cũ thì thiệp vẫn đổi sang câu mới.
   */
  const formerSections = {
    cover:{eyebrow:['Chúng mình sắp cưới','We’re getting married'],envelopeHint:'Bật âm thanh để nghe nhạc nền nhé ♪'},
    greeting:{eyebrow:'Lời mời'},
    couple:{title:'Chúng mình'},
    date:{title:'Ngày chung đôi',eyebrow:['Lưu ngày','Save the date'],countdown:'Đếm ngược đến ngày vui'},
    event:{title:'Lịch trình & Địa điểm',agendaTitle:'Lịch trình buổi tiệc',dressTitle:'Gợi ý trang phục'},
    rsvp:{title:'Bạn sẽ đến chứ?',eyebrow:['Xác nhận tham dự','RSVP'],intro:'Phản hồi giúp chúng mình chuẩn bị chỗ ngồi và món ăn chu đáo hơn.'},
    gift:{pending:'Thông tin mừng cưới đang được cập nhật.'},
    wishes:{empty:'Hãy viết lời chúc đầu tiên cho Quân và My.'},
    story:{title:'Chuyện chúng mình',eyebrow:['Hành trình','Love story']},
    film:{caption:'Chi tiết trang trí lễ đính hôn'},
    album:{title:'Thước phim & Ảnh',photosTitle:'Album ảnh'},
    thanks:{eyebrow:'Chân thành cảm ơn'}
  }
  const formerDressNotes = ['dưới đây','trên đây'].map(place=>
    'Bạn có thể chọn một trong những tông màu '+place+' và mặc trang phục mình thấy thoải mái.')
  // Trước đây Love story là năm mốc, nay là bốn chương. Mỗi dòng: số thứ tự của chương trong WEDDING_DATA.story, tên mốc cũ, lời kể cũ.
  const formerStory = [
    [0,'Lần đầu gặp nhau','rồi hẹn thêm nhiều lần nữa.'],
    [0,'Hẹn một lần','Hẹn một lần, rồi hẹn thêm nhiều lần nữa.'],
    [0,'Ngày đầu gặp nhau','Một cuộc hẹn giản dị, rồi những câu chuyện cứ nối dài lúc nào không hay.'],
    [0,'Lần đầu hẹn hò','Hẹn một lần, rồi hẹn thêm nhiều lần nữa.'],
    [0,'Những chuyến đi cùng nhau','Cùng lên đường, thử những món mới và mang về nhiều câu chuyện để nhắc lại.'],
    [0,'Những chuyến đi','Đi nhiều nơi, ăn nhiều món, chụp rất nhiều ảnh.'],
    [1,'Lời cầu hôn','Một câu hỏi được chuẩn bị từ lâu và một lời đồng ý mở ra chặng đường mới.'],
    [2,'Lễ Đính hôn','Một ngày ấm cúng bên hai gia đình.'],
    [2,'Lễ đính hôn','Cùng gia đình hai bên.'],
    [3,'Buổi chụp ảnh cưới','Những khoảnh khắc của Quân và My trong vườn và ở studio.'],
    [3,'Chụp ảnh cưới','Ở studio và ngoài vườn.']
  ]
  const formerStoryImages = ['site:eng-13','site:pre-01']
  /*
   * Gộp các mốc cũ vào bốn chương. Hai mốc cùng một chương thì chập làm một. Lời kể hay ảnh do chủ thiệp tự đặt được giữ lại;
   * mốc chủ thiệp tự thêm hoặc đã đổi tên thì vẫn là một chương riêng. Bản đã theo bốn chương thì trả về y nguyên.
   */
  function foldStory(story, chapters) {
    if (!story.some(item => formerStory.some(([,title]) => title === item.title))) return story
    const folded = []
    for (const item of story) {
      const index = formerStory.find(([,title]) => title === item.title)?.[0] ?? chapters.findIndex(chapter => chapter.title === item.title)
      const chapter = chapters[index]
      const text = formerStory.some(([,,words]) => words === item.text) ? '' : item.text
      const image = formerStoryImages.includes(item.image) ? '' : item.image
      if (!chapter) { folded.push(item); continue }
      const same = folded.find(entry => entry.title === chapter.title)
      if (!same) folded.push({ ...item, title:chapter.title, text:text || chapter.text, image })
      else {
        if (text && same.text === chapter.text) same.text = text
        same.image ||= image
      }
    }
    return folded
  }
  const formerTimeline = [
    'Chụp ảnh lưu niệm và nhận những cái ôm thật chặt.',
    'Khoảnh khắc chúng mình chính thức về chung một nhà.',
    'Cùng nâng ly, thưởng thức bữa tối và chung vui đến cuối buổi.'
  ]
  function refresh(source) {
    const site = window.WEDDING_DATA
    if (!site || source?.sample !== false || !validWebsite(source.website)) return source
    const data = structuredClone(source)
    const example = sample()
    for (const key of ['greeting','thanks']) if (data[key] === example[key]) data[key] = site[key]
    // "Gia đình chú rể", "Gia đình cô dâu" là chữ mẫu, chưa phải tên bố mẹ nên thiệp không hiện.
    for (const key of ['groomFamily','brideFamily']) if (data[key] === example[key]) data[key] = ''
    for (const part of data.website ?? []) {
      for (const [key,former] of Object.entries(formerSections[part.id] ?? {})) {
        const matches = current => Array.isArray(former) ? former.includes(current) : current === former
        if (key === 'title') {
          if (matches(part.title)) part.title = siteSections[part.id][1]
        } else if (matches(part.fields[key])) part.fields[key] = siteSections[part.id][2][key][1]
      }
      if (part.id === 'event') {
        if (formerDressNotes.includes(part.fields.dressNote)) part.fields.dressNote = site.dressCode.note
        // Retire only the former defaults, preserving custom swatches.
        if (part.fields.dressColors) part.fields.dressColors = part.fields.dressColors.split('\n')
          .filter(line => !/^#(?:EFE6DD\s+Be sữa|FADCE6\s+Hồng phấn|D8EEFA\s+Xanh da trời)$/iu.test(line.trim())).join('\n')
      }
    }
    if (data.story) {
      const folded = foldStory(data.story, site.story)
      const part = data.website?.find(item => item.id === 'story')
      // Bản theo năm mốc cũ để trống tiêu đề vì Love story nằm chung mục Album. Nay cả mục mang tên Love story.
      if (folded !== data.story && part && !part.title.trim()) part.title = siteSections.story[1]
      data.story = folded
    }
    for (const item of data.timeline ?? []) {
      const i = formerTimeline.indexOf(item.desc)
      if (i >= 0) item.desc = site.event.timeline[i].desc
    }
    return data
  }
  // Mốc chưa có ảnh riêng thì lấy ảnh có sẵn của mốc cùng tên. Mốc đổi tên vẫn giữ ảnh của vị trí đó.
  function storyDefault(story, index) {
    const items = window.WEDDING_DATA?.story ?? []
    const spare = items[index]
    return items.find(item => item.title === story[index].title) ??
      (spare && !story.some(item => item.title === spare.title) ? spare : undefined)
  }
  const siteOrder = ['cover','greeting','couple','date','event','rsvp','gift','wishes','story','album','film','thanks']
  const siteLegacyKey = {cover:'cover',greeting:'greeting',couple:'couple',story:'story',gift:'gift',album:'album',thanks:'thanks'}
  function validWebsite(parts) {
    return parts === undefined || Array.isArray(parts) && parts.length === siteOrder.length &&
      new Set(parts.map(part=>part?.id)).size === siteOrder.length && parts.every(part =>
        part && Object.hasOwn(siteSections, part.id) && typeof part.visible === 'boolean' &&
        typeof part.title === 'string' && part.title.length <= 160 && part.fields &&
        typeof part.fields === 'object' && !Array.isArray(part.fields) &&
        Object.entries(part.fields).every(([key,value]) => {
          const field = siteSections[part.id][2]?.[key]
          return Array.isArray(field) && typeof value === 'string' && value.length <= 1700 &&
            (field[2] !== 'toggle' || value === 'yes' || value === 'no')
        }))
  }
  function websiteFieldsFor(data, id) {
    return data.website?.find(part=>part.id===id)?.fields ?? {}
  }
  function useWebsite(draft) {
    const site = window.WEDDING_DATA
    const data = sample()
    Object.assign(data, {
      sample:false, groom:site.couple.groom, bride:site.couple.bride,
      groomBio:site.couple.groomBio ?? '', brideBio:site.couple.brideBio ?? '', groomFamily:'', brideFamily:'',
      greeting:site.greeting, thanks:site.thanks, date:site.event.dateISO.slice(0,10), lunar:site.event.lunarDate,
      venue:site.venue.hall, address:site.venue.address, map:site.venue.mapsUrl,
      cover:'', groomPhoto:'', bridePhoto:'', venuePhoto:'', endPhoto:'', album:[],
      story:site.story.map(({title,text,image})=>({title,text,image:[...sitePhotos].find(([,photo])=>photo.src===image)?.[0] ?? ''})),
      timeline:site.event.timeline.map(({time,title,desc})=>({time,title,desc}))
    })
    if (!draft.sample) {
      const example = sample()
      for (const key of Object.keys(data)) {
        if (['sample','hidden','album'].includes(key) || draft[key] === undefined ||
            JSON.stringify(draft[key]) === JSON.stringify(example[key])) continue
        data[key] = structuredClone(draft[key])
      }
      for (const key of draft.websiteFields ?? []) if (Object.hasOwn(websiteFields,key)) data[key] = draft[key]
    }
    if (draft.albumSettings || draft.album.some(id=>id && !id.startsWith('sample:'))) {
      const indices = draft.album.map((id,index)=>({id,index})).filter(({id})=>id && !id.startsWith('sample:'))
      data.album = indices.map(({id})=>id)
      if (draft.albumSettings) data.albumSettings = { ...draft.albumSettings,
        frames:indices.map(({index})=>albumFrame(draft,index)) }
    }
    data.website = siteOrder.map(id=>({
      id, title:siteSections[id][1],
      visible:draft.sample ? id !== 'gift' || site.gifts.visible !== false : !draft.hidden.includes(siteLegacyKey[id]),
      fields:Object.fromEntries(Object.entries(siteSections[id][2] ?? {}).map(([key,[,value]])=>[key,value]))
    }))
    Object.assign(websiteFieldsFor(data,'date'), {
      startTime:data.timeline[0]?.time || site.event.dateISO.slice(11,16), lunar:data.lunar
    })
    Object.assign(websiteFieldsFor(data,'event'), {
      venueName:site.venue.name, dressNote:site.dressCode.note, mapEmbed:site.venue.embedUrl,
      dressColors:site.dressCode.colors.map(({hex,name})=>hex+' '+name).join('\n')
    })
    if (!draft.sample) {
      for (const [section,parts] of Object.entries({date:{showCalendar:'calendar',showCountdown:'countdown'},
        event:{showVenue:'venue',showTimeline:'timeline'}})) {
        for (const [key,id] of Object.entries(parts)) {
          if (draft.hidden.includes(id)) websiteFieldsFor(data,section)[key] = 'no'
        }
      }
    }
    return data
  }
  function sample() {
    return {
      sample:true, hidden:[], groom:'Quân', bride:'My',
      groomBio:'Thích những chuyến đi xa, nhưng luôn mong đến lúc được cùng My về nhà.',
      brideBio:'Thích cắm hoa vào sáng Chủ nhật và để dành cho Quân miếng bánh cuối cùng.',
      groomFamily:'Gia đình chú rể', brideFamily:'Gia đình cô dâu',
      greeting:'Trân trọng kính mời Quý khách đến chung vui cùng hai gia đình trong ngày tân hôn của chúng mình.',
      thanks:'Cảm ơn bạn đã dành một ngày thật đẹp để cùng chúng mình bắt đầu những tháng năm sau này.',
      date:'2027-02-14', lunar:'Mùng 9 tháng Giêng năm Đinh Mùi',
      venue:'Sảnh Vườn Hồng', address:'Khu vườn bên biển · Địa điểm minh họa', map:'',
      cover:'sample:0', groomPhoto:'sample:1', bridePhoto:'sample:2', venuePhoto:'sample:7',endPhoto:'sample:8',
      story:[
        {title:'Hẹn nhau bên hiên quán',text:'Hai ly cà phê đã tan hết đá. Chúng mình vẫn ngồi đó, kể thêm một chuyện nữa rồi mới chịu về.',image:'sample:3'},
        {title:'Một chiều bên biển',text:'Giữa tiếng sóng và gió, Quân mở chiếc hộp nhỏ. My gật đầu trước cả khi anh kịp hỏi.',image:'sample:4'},
        {title:'Từ hôm nay, có đôi',text:'Chúng mình chọn đôi nhẫn giản dị, vừa vặn cho cả những ngày bình thường nhất.',image:'sample:5'}
      ],
      album:[6,3,4,5,0,8].map(i=>'sample:'+i),
      timeline:[{time:'17:30',title:'Đón khách'},{time:'18:00',title:'Lễ Tân hôn'},{time:'18:30',title:'Khai tiệc'}],
      groomQR:'',brideQR:'',groomBank:'',brideBank:''
    }
  }
  function validMap(value) {
    return /^https:\/\/(?:(?:www\.)?google\.com(?:\.vn)?\/maps(?:[/?#]|$)|maps\.google\.com(?:\.vn)?\/|maps\.app\.goo\.gl\/|goo\.gl\/maps\/)/.test(value)
  }
  function validate(d) {
    const errors=[]
    const visible=k=>!siteHidden(d).includes(k)
    if (!d.groom.trim() || !d.bride.trim()) errors.push('Nhập tên chú rể và cô dâu.')
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date) || !Number.isFinite(Date.parse(d.date)) ||
        new Date(d.date).toISOString().slice(0,10)!==d.date) errors.push('Kiểm tra ngày cưới.')
    if (visible('timeline') || (!d.website && visible('countdown'))) {
      if (!d.timeline.length || d.timeline.some(({time,title},i)=>!/^([01]\d|2[0-3]):[0-5]\d$/.test(time) ||
        !title.trim() || (i>0 && time<=d.timeline[i-1].time))) errors.push('Điền lịch trình theo thứ tự giờ tăng dần.')
    }
    if (d.map && !validMap(d.map)) errors.push('Dùng liên kết Google Maps HTTPS hợp lệ.')
    if (visible('venue') && (!d.venue.trim() || !d.address.trim())) errors.push('Nhập tên và địa chỉ nơi tổ chức.')
    if (!d.website && visible('album') && !d.album.length) errors.push('Thêm ảnh hoặc ẩn album.')
    if (!validAlbumSettings(d)) errors.push('Kiểm tra bố cục và khung ảnh album.')
    else if (d.albumSettings?.publish && (!d.website || visible('album')) && (d.sample || !visible('album') || !d.album.length ||
      d.album.some(id => !id || id.startsWith('sample:') || id.startsWith('site:') && !sitePhoto(id)))) {
      errors.push('Album công khai cần được bật hiển thị và chỉ dùng ảnh cưới có sẵn trên website hoặc ảnh đã tải lên.')
    }
    if (!d.website && !d.sample && visible('gift') && !d.groomQR && !d.brideQR && !d.groomBank && !d.brideBank)
      errors.push('Thêm thông tin mừng cưới hoặc ẩn mục này.')
    if(!validWebsiteFields(d.websiteFields)) errors.push('Chọn mục hợp lệ để cập nhật website.')
    else for(const key of d.websiteFields ?? []){
      const field=websiteFields[key]
      if(d.sample || !visible(field.section) || !d[key]?.trim())errors.push(field.label+' cần có nội dung chính thức và được bật hiển thị trên website.')
    }
    if (!validWebsite(d.website) || d.website?.every(part=>!part.visible)) errors.push('Kiểm tra các mục trên thiệp và bật ít nhất một mục.')
    if (d.website) {
      const {startTime} = websiteFieldsFor(d,'date')
      const validTime = value => /^([01]\d|2[0-3]):[0-5]\d$/.test(value)
      if (!validTime(startTime)) errors.push('Kiểm tra giờ bắt đầu ngày cưới.')
      const {mapEmbed} = websiteFieldsFor(d,'event')
      if (mapEmbed && !/^https:\/\/(?:www\.google\.com|maps\.google\.com)\/maps(?:\/embed\?|\?)/.test(mapEmbed))
        errors.push('Dùng liên kết nhúng Google Maps HTTPS hợp lệ.')
      const {url} = websiteFieldsFor(d,'film')
      if (url && !/^https:\/\/[^\s/]+(?:\/[^\s]*)?$/i.test(url)) errors.push('Dùng liên kết video HTTPS hợp lệ.')
    }
    return errors
  }
  function siteHidden(d) {
    if (!d.website) return d.hidden
    const hidden = d.website.filter(part=>!part.visible).flatMap(({id})=>
      id==='event' ? ['venue','timeline'] : id==='date' ? ['calendar','countdown'] : [siteLegacyKey[id] ?? id])
    const date = websiteFieldsFor(d,'date')
    const event = websiteFieldsFor(d,'event')
    for (const [id,shown] of Object.entries({calendar:date.showCalendar,countdown:date.showCountdown,
      venue:event.showVenue,timeline:event.showTimeline})) {
      if (shown === 'no') hidden.push(id)
    }
    return hidden
  }
  async function image(id,preview=false) {
    if (!id) return ''
    if (/^sample:[0-8]$/.test(id)) return './art/invitation/'+id.slice(-1)+'.webp'
    if (id.startsWith('site:')) return sitePhoto(id)?.src ?? ''
    return window.InvitationAPI.media(id,preview)
  }
  return Object.freeze({sections,websiteFields,validWebsiteFields,sample,validate,image,validMap,
    albumLayouts,defaultFrame,validAlbumSettings,albumFrame,albumPosition,sitePhoto,
    siteSections,validWebsite,useWebsite,refresh,storyDefault,websiteFieldsFor,siteHidden})
})()
