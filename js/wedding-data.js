/*
 * CẤU HÌNH THIỆP CƯỚI · QUÂN & MY
 * ------------------------------------------------------------------
 * Đây là file duy nhất chủ thiệp cần sửa để thay nội dung trang thiệp.
 * - Mọi đường dẫn ảnh/nhạc phải là đường dẫn tương đối, bắt đầu bằng "./".
 * - Ảnh album nằm trong ./assets/photos/thiep-cuoi/bo-anh/, phim nằm trong ./assets/videos/. Cả hai khai báo ngay dưới đây rồi xếp vào story.
 * - Nội dung trong <meta property="og:..."> ở đầu thiep-cuoi.html dành cho
 *   Zalo/Facebook và cần sửa tay nếu đổi tên hoặc ngày cưới.
 */
// extra.ratio: bề ngang chia bề cao của ảnh, để ô ảnh giữ đúng chỗ từ lúc ảnh chưa tải. Không ghi thì là ảnh đứng 2:3; wide: ảnh ngang 3:2.
const mediaPhoto = (file, caption, extra) => {
  const path = './assets/photos/thiep-cuoi/bo-anh/' + file
  return { src: path + '.webp', thumb: path + '-thumb.webp', caption, ratio: extra?.wide ? 3 / 2 : 2 / 3, ...extra }
}
// Đoạn phim ngắn không tiếng: <tên>.mp4 để xem lớn, <tên>-xem.mp4 nhẹ hơn, tự chạy trong ô ảnh.
const mediaClip = (file, caption, extra) => {
  const path = './assets/videos/' + file
  return { ...mediaPhoto(file, caption, { ratio: 9 / 16, ...extra }), video: path + '.mp4', loop: path + '-xem.mp4' }
}
const decorPhoto = (file, caption) => {
  const src = './assets/photos/thiep-cuoi/bo-anh/trang-tri-' + file + '.webp'
  return { src, thumb: src, caption, ratio: 2 / 3 }
}

// Xếp theo thời gian các chuyến đi, trừ ảnh bìa đứng đầu.
const meetingPhotos = [
  mediaPhoto('quen-01', 'Buổi hẹn bên cối xay gió', { ratio: 3 / 4 }),
  mediaPhoto('quen-18', 'Dưới tán dương xỉ Đà Lạt', { ratio: 3 / 4 }),
  mediaPhoto('quen-33', 'Quán gỗ buổi chiều ở Đà Lạt', { ratio: 3 / 4 }),
  mediaPhoto('quen-02', 'Cạnh vườn hoa', { ratio: 3 / 4 }),
  mediaPhoto('quen-04', 'Ngắm đồi thông buổi chiều', { ratio: 4 / 3 }),
  mediaPhoto('quen-03', 'Cùng chiếc máy ảnh hồng', { ratio: 3 / 4 }),
  mediaPhoto('quen-07', 'Chung một chiếc ô', { ratio: 3 / 4 }),
  mediaPhoto('quen-09', 'Dạo phố buổi tối', { ratio: 4 / 3 }),
  mediaPhoto('quen-35', 'Nghỉ chân ở Singapore', { ratio: 3 / 4 }),
  mediaPhoto('quen-21', 'Singapore lên đèn', { ratio: 4 / 3 }),
  mediaPhoto('quen-36', 'Buổi tô gốm cuối tuần', { ratio: 3 / 4 }),
  mediaPhoto('quen-11', 'Bên bến cảng', { ratio: 3 / 4 }),
  mediaPhoto('quen-12', 'Trên bãi biển', { ratio: 4 / 3 }),
  mediaPhoto('quen-14', 'Trước bể cá lớn', { ratio: 4 / 3 }),
  mediaPhoto('quen-37', 'Chùa Wat Arun ở Bangkok', { ratio: 3 / 4 }),
  mediaPhoto('quen-25', 'Mùa hoa ở Bắc Kinh', { ratio: 3 / 4 }),
  mediaPhoto('quen-28', 'Dưới cây mộc lan', { ratio: 3 / 4 }),
  mediaPhoto('quen-29', 'Bên cầu đá ở Tô Châu', { ratio: 3 / 4 }),
  mediaPhoto('quen-40', 'Áo cổ trang ở Ô Trấn', { ratio: 3 / 4 }),
  mediaPhoto('quen-30', 'Dạo cổ trấn Ô Trấn', { ratio: 844 / 1500 }),
  mediaPhoto('quen-31', 'Bến Thượng Hải', { ratio: 3 / 4 })
]

const proposalPhotos = [
  mediaPhoto('hon-01', 'Quân và My trong buổi tối cầu hôn', { ratio: 3 / 4 }),
  mediaPhoto('hon-02', 'Hoa hồng và tấm bảng nhỏ trên bàn', { ratio: 3 / 4 }),
  mediaPhoto('hon-08', 'Chiếc nhẫn trên bó hoa', { ratio: 3 / 4 }),
  mediaPhoto('hon-07', 'My ôm bó hoa', { ratio: 844 / 1500 }),
  mediaPhoto('hon-04', 'Cùng ăn tối bên sông', { ratio: 3 / 4 }),
  mediaPhoto('hon-09', 'My dưới dàn đèn', { ratio: 844 / 1500 }),
  mediaPhoto('hon-10', 'My đội khăn voan', { ratio: 3 / 4 })
]

const engagementPhotos = [
  mediaPhoto('eng-01', 'Quân và My trong lễ đính hôn'),
  mediaPhoto('eng-02', 'My bên bàn lễ'),
  mediaPhoto('eng-03', 'Khoảnh khắc làm lễ'),
  mediaPhoto('eng-04', 'Quân và My trước cổng hoa'),
  mediaPhoto('eng-05', 'My bên người thân'),
  mediaPhoto('eng-06', 'Quân và My trong ngày lễ'),
  mediaPhoto('eng-10', 'Chân dung My trong áo dài'),
  mediaPhoto('eng-13', 'Quân và My bên bàn lễ', { wide: true }),
  mediaPhoto('eng-14', 'My bên hoa và lễ vật'),
  mediaPhoto('eng-16', 'Ảnh kỷ niệm bên bàn lễ'),
  mediaPhoto('eng-18', 'Nhà trai đến dự lễ', { wide: true }),
  mediaPhoto('eng-19', 'Hai gia đình trong buổi lễ'),
  mediaPhoto('eng-20', 'Buổi lễ nhìn từ trên cao'),
  mediaPhoto('eng-21', 'Khoảnh khắc chụp ảnh cùng gia đình', { wide: true }),
  mediaPhoto('eng-22', 'My và các bạn bên bàn lễ', { wide: true }),
  mediaPhoto('eng-23', 'My trong không gian lễ đính hôn'),
  mediaPhoto('eng-24', 'Cả nhà chụp ảnh trước cổng hoa', { wide: true }),
  mediaPhoto('eng-25', 'Quân và My chụp ảnh cùng người thân', { wide: true }),
  mediaPhoto('eng-98', 'Cùng chụp ảnh dưới cổng hoa'),
  mediaPhoto('eng-99', 'Ảnh kỷ niệm cùng gia đình', { ratio: 3 / 4 }),
  decorPhoto('doi-nhan', 'Đôi nhẫn đính hôn'),
  decorPhoto('ban-le', 'Bàn lễ'),
  decorPhoto('no-hong', 'Chiếc nơ hồng'),
  decorPhoto('ly-ruou', 'Ly rượu trên bàn tiệc')
]

// Ba cột theo 3 concept đồ: 0 = studio (váy trắng + vest xám), 1 = bộ đen, 2 = sân vườn (váy trắng + vest be).
const preweddingPhotos = [
  mediaPhoto('pre-06', 'Sát bên nhau', { concept: 0 }),
  mediaPhoto('pre-21', 'Cùng ngước lên cười', { concept: 0 }),
  mediaPhoto('pre-01', 'Quân và My bên cửa sổ', { concept: 0 }),
  mediaPhoto('pre-20', 'My nâng bó hoa', { concept: 0 }),
  mediaPhoto('pre-05', 'Bên khung cửa kính', { concept: 0 }),
  mediaPhoto('pre-18', 'Cạnh khung cửa trắng', { concept: 0 }),
  mediaPhoto('pre-22', 'Buổi chụp trong studio', { concept: 0 }),
  mediaPhoto('pre-03', 'Cùng tựa vào nhau', { concept: 0 }),
  mediaPhoto('pre-19', 'Quân cúi bên My', { concept: 0 }),
  mediaPhoto('pre-25', 'Quân và My trong nắng qua rèm', { concept: 0 }),
  mediaPhoto('pre-12', 'Chân dung Quân', { concept: 0 }),

  mediaPhoto('pre-02', 'Quân và My trong trang phục đen', { concept: 1 }),
  mediaPhoto('pre-30', 'Dưới mái hiên xanh', { concept: 1 }),
  mediaPhoto('pre-29', 'Nắng trên lan can đá', { concept: 1 }),
  mediaPhoto('pre-07', 'Bên tường cây xanh', { concept: 1 }),
  mediaPhoto('pre-17', 'Nắng qua cửa sổ', { concept: 1 }),
  mediaPhoto('pre-08', 'Dạo bước trong vườn', { concept: 1 }),
  mediaPhoto('pre-04', 'Một góc studio', { concept: 1, wide: true }),
  mediaPhoto('pre-16', 'Quân bên tường lá', { concept: 1 }),

  mediaPhoto('pre-15', 'Bên nhau trên thảm cỏ', { concept: 2 }),
  mediaPhoto('pre-24', 'My trong khăn voan', { concept: 2 }),
  mediaPhoto('pre-10', 'Cùng nâng khăn voan', { concept: 2 }),
  mediaPhoto('pre-09', 'Dưới tán cây', { concept: 2 }),
  mediaPhoto('pre-28', 'Trên bậc thang', { concept: 2 }),
  mediaPhoto('pre-23', 'Cùng đi dưới nắng', { concept: 2 }),
  mediaPhoto('pre-11', 'Trước hiên nhà', { concept: 2 }),
  mediaPhoto('pre-14', 'Bên lối nhỏ trong vườn', { concept: 2 }),
  mediaPhoto('pre-27', 'Dạo bước bên hồ', { concept: 2 }),
  mediaPhoto('pre-26', 'Dưới tán cây lớn', { concept: 2 }),
  mediaPhoto('pre-13', 'My trong khu vườn', { concept: 2 })
]

const engagementFilm = {
  src: './assets/photos/thiep-cuoi/dinh-hon-frame-dau.webp',
  thumb: './assets/photos/thiep-cuoi/dinh-hon-frame-dau-800.webp',
  caption: 'Phim lễ đính hôn',
  ratio: 16 / 9,
  video: './assets/videos/dinh-hon.mp4',
  // Phim có tiếng: có thanh điều khiển và nhạc nền tạm dừng trong lúc xem.
  sound: true,
  duration: 180
}

window.WEDDING_DATA = Object.freeze({
  // Đặt true để hiện lại nhãn "Thiệp mẫu · Thông tin minh họa" ở đầu trang.
  showDemoBadge: false,

  couple: {
    groom: 'Nguyễn Minh Quân',
    bride: 'Nguyễn Châu Trà My',
    // Tên gọi ngắn dùng trong lời văn, tiêu đề tab và chữ ký.
    groomShort: 'Quân',
    brideShort: 'My',
    monogram: 'Q & M',
    // small: bản nhẹ cho điện thoại (không bắt buộc).
    // zoom: phóng ảnh trong khung (1 = giữ nguyên); zoomOrigin: điểm giữ cố định khi phóng.
    // Hai chân dung là hai phần liền nhau của cùng một tấm (pre-01), cắt theo đúng khe và độ so le trong css.
    groomPhoto: { src: './assets/photos/thiep-cuoi/chan-dung-quan.webp', objectPosition: 'center' },
    bridePhoto: { src: './assets/photos/thiep-cuoi/chan-dung-my.webp', objectPosition: 'center' }
  },

  greeting: 'Rất mong bạn đến chung vui cùng chúng mình và gia đình hai bên.',
  thanks: 'Cảm ơn bạn đã dành thời gian cho chúng mình. Hẹn gặp bạn ở tiệc cưới nhé!',

  event: {
    // Giờ bắt đầu đón khách, có múi giờ Việt Nam (+07:00). Đồng hồ đếm ngược dùng mốc này.
    dateISO: '2027-07-11T18:00:00+07:00',
    displayDate: '11.07.2027',
    weekday: 'Chủ nhật',
    lunarDate: 'Mùng 8 tháng 6 năm Đinh Mùi',
    timeline: [
      { time: '18:00', title: 'Đón khách', desc: 'Check-in & chụp ảnh' },
      { time: '19:00', title: 'Lễ Tân hôn', desc: 'Nghi thức cưới' },
      { time: '19:30', title: 'Khai tiệc', desc: 'Nâng ly & dùng tiệc' }
    ]
  },

  venue: {
    hall: 'SẢNH TOPAZ',
    name: 'Trung Tâm Hội Nghị & Tiệc Cưới Tân Sơn Nhất Pavillon',
    floor: 'Tầng 3',
    address: 'Số 202 Hoàng Văn Thụ, Phường Đức Nhuận, TP. Hồ Chí Minh',
    mapsQuery: 'Tan Son Nhat Pavillon 202 Hoang Van Thu',
    // Nút "Chỉ đường" mở liên kết này trong tab mới.
    mapsUrl: 'https://www.google.com/maps/dir/?api=1&destination=Tan+Son+Nhat+Pavillon+202+Hoang+Van+Thu',
    // Bản đồ địa danh do Pavillon cung cấp tại https://tansonnhatpavillon.com/lien-he
    embedUrl: 'https://www.google.com/maps/embed?pb=!1m14!1m8!1m3!1d15676.538954263278!2d106.670848!3d10.8009909!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x31752928b68fbc3f:0xc58bea5686708420!2zVHJ1bmcgdMOibSBo4buZaSBuZ2jhu4sgLSB0aeG7h2MgY8aw4bubaSBQYXZpbGxvbiBUw6JuIFPGoW4gTmjhuqV0!5e0!3m2!1svi!2s!4v1726199636004!5m2!1svi!2s',
    image: { src: './assets/photos/thiep-cuoi/pavillon-30.jpg', objectPosition: '50% 58%' }
  },

  dressCode: {
    note: 'Bạn cứ chọn một tông màu trên đây, miễn là thấy thoải mái nhé.',
    colors: [
      { hex: '#242329', name: 'Đen' },
      { hex: '#87838B', name: 'Xám' },
      { hex: '#FFF8F3', name: 'Trắng kem' }
    ]
  },

  /*
   * Bốn chương Love story trong mục Album. Mỗi chương là một ảnh bìa (image); bấm vào thì mở cả bộ (items: ảnh và phim).
   * Ảnh bìa đứng đầu bộ ảnh nên không lặp lại trong lưới. layout 'concepts': ba cột theo concept; còn lại các hàng tự xếp khít theo tỉ lệ thật.
   */
  story: [
    {
      title: 'Làm quen',
      text: 'Hẹn một lần, rồi hẹn thêm nhiều lần nữa.',
      image: './assets/photos/thiep-cuoi/bo-anh/quen-01.webp',
      objectPosition: '56% 70%',
      core: [.56, .44],
      tone: 'sky',
      items: meetingPhotos
    },
    {
      title: 'Cầu hôn',
      text: 'Một câu hỏi, một chữ “Có”.',
      image: './assets/photos/thiep-cuoi/bo-anh/hon-01.webp',
      objectPosition: '62% 70%',
      core: [.6, .46],
      tone: 'letter',
      items: proposalPhotos
    },
    {
      title: 'Đính hôn',
      text: 'Cùng gia đình hai bên.',
      image: './assets/photos/thiep-cuoi/bo-anh/eng-01.webp',
      objectPosition: '58% 55%',
      core: [.52, .4],
      tone: 'blush',
      items: [engagementPhotos[0], engagementFilm, ...engagementPhotos.slice(1)]
    },
    {
      title: 'PreWedding',
      text: 'Ở studio và ngoài vườn.',
      image: './assets/photos/thiep-cuoi/bo-anh/pre-25.webp',
      objectPosition: '46% 50%',
      core: [.54, .38],
      tone: 'pearl',
      layout: 'concepts',
      items: [
        ...preweddingPhotos,
        mediaClip('pre-clip-vuon', 'Điệu nhảy dưới tán hoa đỏ', { concept: 2, at: 3 })
      ]
    }
  ],

  // Các bộ ảnh có sẵn mà trình soạn thiệp cho chọn. Mã ảnh trong bản đã đăng là site:<tên tệp>.
  collections: [
    { title: 'Pre-wedding', layout: 'concepts', photos: preweddingPhotos },
    { title: 'Đính hôn', photos: engagementPhotos },
    { title: 'Làm quen', photos: meetingPhotos },
    { title: 'Cầu hôn', photos: proposalPhotos }
  ],

  // visible: false thì mục Mừng cưới ẩn khỏi thiệp. Bản đã đăng từ trình soạn thì theo ô bật/tắt của mục trong đó.
  // Bật lên mà cả hai người chưa có số tài khoản hoặc mã QR thì mục này hiện thông báo đang cập nhật.
  // qrImage: ảnh QR do ngân hàng xuất, ví dụ './assets/photos/qr-chu-re.png'.
  gifts: {
    visible: false,
    groom: { bankName: '', accountNumber: '', accountName: '', qrImage: '' },
    bride: { bankName: '', accountNumber: '', accountName: '', qrImage: '' }
  },

  wishes: {
    // Chỉ hiện lời chúc mẫu khi sổ chưa có lời chúc thật để hiển thị.
    showSamplesWhenEmpty: true,
    samples: [
      { name: 'Minh Anh', message: 'Chúc Quân và My luôn tìm được lý do để cười cùng nhau mỗi ngày.' },
      { name: 'Hoàng Linh', message: 'Chúc tổ ấm nhỏ của hai bạn luôn đầy ắp tiếng cười và những bữa cơm ngon.' },
      { name: 'Ngọc Hà', message: 'Mong cả hai vẫn nắm tay nhau thật chặt, dù là ngày trọng đại hay một ngày rất đỗi bình thường.' },
      { name: 'Gia Hân', message: 'Chúc hai bạn có thật nhiều chuyến đi đẹp và luôn háo hức lúc cùng nhau trở về.' },
      { name: 'Anh Thư', message: 'Mong những buổi sáng bên nhau luôn ấm áp như ngày đầu hẹn hò.' },
      { name: 'Thanh Phong', message: 'Chúc hai bạn lớn lên cùng nhau mà vẫn giữ được nét tinh nghịch khi ở bên nhau.' },
      { name: 'Bảo Ngọc', message: 'Chúc Quân và My luôn dành cho nhau thời gian, sự kiên nhẫn và những cái ôm thật lâu.' },
      { name: 'Hoài An', message: 'Chúc những dự định chung của hai bạn lần lượt thành hiện thực, từ điều nhỏ nhất.' },
      { name: 'Trúc Vy', message: 'Mong mỗi năm nhìn lại, hai bạn đều thấy mình có thêm nhiều chuyện vui để kể.' },
      { name: 'Đức Huy', message: 'Chúc căn nhà của hai bạn luôn có nhạc, có hoa và có người đợi nhau về.' },
      { name: 'Khánh Linh', message: 'Chúc hai bạn có đủ bình yên để tận hưởng những ngày chậm rãi bên nhau.' },
      { name: 'Quang Nam', message: 'Mong ngày vui hôm nay là khởi đầu của thật nhiều ngày vui nho nhỏ về sau.' }
    ]
  },

  integrations: {
    // Khi supabase-config.js đã cấu hình, thiệp ưu tiên ghi RSVP và Lời chúc trực tiếp lên Supabase.
    // Hai trường Google Apps Script bên dưới chỉ dùng làm phương án phụ khi không dùng Supabase.
    rsvpEndpoint: '',
    wishesEndpoint: '',
    // Nhạc nền. Nếu file lỗi hoặc để trống, trang tự phát giai điệu hộp nhạc dự phòng.
    musicUrl: './assets/audio/nothings-gonna-change-my-love-lofi.mp3',
    // Bản lofi giọng Rê trưởng, khoảng 72 nhịp mỗi phút. Mỗi cặp là [giây, độ sáng] theo độ dày của từng đoạn nhạc.
    musicLight: [[0, .34], [12, .5], [24, .6], [40, .72], [60, .86], [80, .62], [88, .82], [140, .92], [168, 1],
      [179, .38], [188, .7], [192, 1], [219, .5], [228, .34], [238, .12]],
    // Hiệu ứng âm thanh, chỉ kêu khi khách đang bật nhạc.
    sounds: {
      opening: './assets/audio/sfx-opening.mp3',
      // Ba tiếng rất khẽ lúc sang chương mới, mỗi dải bay một tiếng (js/effects.js).
      veil: './assets/audio/sfx-veil.mp3',
      gold: './assets/audio/sfx-gold.mp3',
      drift: './assets/audio/sfx-petal.mp3',
      lights: './assets/audio/sfx-lights.mp3',
      shimmer: './assets/audio/sfx-shimmer.mp3',
      // Hai chiếc nhẫn khép lại, bìa sổ lời chúc mở ra, một trang giấy lật qua.
      rings: './assets/audio/sfx-rings.mp3',
      book: './assets/audio/sfx-book.mp3',
      page: './assets/audio/sfx-leaf.mp3',
      chime: './assets/audio/sfx-chime.mp3'
    },
    // Tiếng nền rất khẽ của từng khung cảnh, nằm dưới nhạc và tan vào nhau khi khách sang cảnh khác (js/scenes.js).
    ambience: {
      morning: './assets/audio/bed-morning.mp3',
      water: './assets/audio/bed-water.mp3',
      evening: './assets/audio/bed-evening.mp3'
    },
    // Khi Cloud của Trợ lý đám cưới đã cấu hình, tôn trọng công tắc Mở/Đóng thiệp.
    cloudGate: true
  },

  art: {
    banTiec: './assets/photos/thiep-cuoi/bo-anh/trang-tri-ban-tiec.webp',
    phongLe: './assets/photos/thiep-cuoi/bo-anh/trang-tri-phong-le.webp',
    thiepTrenBan: './assets/photos/thiep-cuoi/bo-anh/trang-tri-thiep-tren-ban.webp',
    hoaTrenBan: './assets/photos/thiep-cuoi/bo-anh/trang-tri-hoa-tren-ban.webp',
    // Ảnh cổng 60 x 90 không chữ, dựng bằng art/gate/build.py. Chữ nằm trong .hero-lettering của thiep-cuoi.html.
    heroDesktop: './assets/photos/thiep-cuoi/anh-cong-1440.webp',
    heroMobile: './assets/photos/thiep-cuoi/anh-cong-1080.webp',
    footer: './assets/photos/thiep-cuoi/closing.webp',
    footerWide: './assets/photos/thiep-cuoi/closing-wide.webp',
    footerMobile: './assets/photos/thiep-cuoi/closing-mobile.webp',
    // Cánh hoa bay, dựng lại bằng art/scenes/build.py.
    petals: './assets/generated/scene-petals.webp'
  }
})
