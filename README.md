# Wedding Planning - Quân & My

Ứng dụng 2D dùng Supabase làm nguồn dữ liệu. Khách chưa đăng nhập và tài khoản Google có vai trò **Khách mời** dùng chung cấu hình quyền. Mở **Tài khoản** hoặc **Cài đặt** để đăng nhập Google, xem quyền hoặc đăng xuất. Trong **Quản trị quyền truy cập → Phân quyền**, hai vai trò Khách mời và Người chỉnh sửa có cùng danh sách quyền, với **Chọn tất cả** và **Bỏ chọn tất cả** cho từng vai trò. Quyền Khách mời có hiệu lực công khai, kể cả quyền xem thông tin thật, sửa dữ liệu và quản lý tài khoản nếu được bật. Các quyền mở rộng cần migration `20261221150000_role_permissions.sql` trên Supabase. Mỗi lần lưu đều cần xác nhận thành công từ máy chủ.

Đọc [hướng dẫn chuyển dữ liệu và phát hành](./supabase/README.md). Chỉ phát hành thư mục do node package-pages.cjs tạo ra. Không phục vụ thư mục gốc.

Xem [kế hoạch phát hành, xác minh UID và xử lý sự cố](./supabase/RELEASE.md). Gói mặc định khóa kết nối và chỉ dùng để kiểm tra. Không phát hành nguyên thư mục repo.

## Trang chủ và quản trị

Trang chủ chỉ hiện các chức năng đã cấp quyền. Thiệp công khai xuất hiện khi được mở. Xem [ma trận quyền và bootstrap](./supabase/ACCESS.md).

## Sử dụng

- **Sơ đồ bàn tiệc** có sân khấu phía trên, lối đi ở giữa và lối vào phía dưới. Mỗi bàn là một vòng ghế. Ghế xanh là khách nhà trai, ghế hồng là khách nhà gái, viền cam là khách cần lưu ý. Màn hình rộng hiện đúng vị trí đã lưu. Điện thoại dọc xếp các bàn sát lại theo từng phía lối đi. Khách mời chỉ xem vị trí bàn và tình trạng ghế.
- Quản trị viên chọn **Đổi vị trí bàn**, kéo bàn đến chỗ mới hoặc dùng các nút mũi tên. Thả lên một bàn khác để hai bàn đổi chỗ cho nhau. Số bàn và khách giữ nguyên. Chọn **Lưu bố trí** để lưu, **Hủy** để bỏ.
- Chạm một bàn để mở chi tiết với từng ghế. Chạm ghế trống để chọn khách. Trong thẻ **Chưa xếp**, nút **Xếp bàn …** đưa khách vào ghế trống của bàn đang chọn.
- **Tùy chỉnh** đổi cách xếp trên màn hình, cỡ bàn, màu ghế (theo phía, phản hồi hoặc nhóm) và phần tên nhóm. Nút **Danh sách** hiện tên trên từng ghế. Lựa chọn được giữ riêng trên từng trình duyệt.
- **Việc cần làm** và **Danh sách chi phí** gom theo hạn, giai đoạn, nhóm, người phụ trách hoặc tình trạng. Chạm tiêu đề nhóm để mở hoặc thu gọn. Chọn **Thứ tự tự sắp xếp** khi muốn kéo thả.
- Giai đoạn đám cưới tách thành **Đám cưới - Nhà gái**, **Đám cưới - Nhà trai** và **Đám cưới - Chung**. Chọn **＋ Thêm giai đoạn…** khi thêm hoặc sửa một mục, hoặc mở **Tùy chọn khác → Quản lý giai đoạn** để thêm, đổi tên và xóa giai đoạn riêng.
- Bấm **Chọn nhiều** để đánh dấu nhiều khoản chi hoặc công việc, rồi **Sửa hàng loạt** giai đoạn, nhóm, người phụ trách, hạn, số tiền, trạng thái hoặc ghi chú. Có thể hoàn tác trong 5 giây.
- Ô số tiền nhận cách ghi ngắn như `12tr`, `1,5tr` hoặc `500k`. **Trả đủ** ghi số đã trả bằng giá thực tế.
- Các ô phân loại có danh sách chọn sẵn. Chọn **＋ Nhập mục khác…** để ghi nội dung riêng.
- Chọn **Chưa xếp** và dùng nút chuyển ghế cạnh tên để chọn bàn, ghế. Dùng **Chuyển nhóm** để tìm theo tên, số bàn hoặc mã nhóm, đánh dấu nhiều khách và chọn bàn đến. Ứng dụng kiểm tra đủ chỗ trước khi lưu và giữ nguyên ghế của người đã ở bàn đến.
- **Khách mời** — chọn tên để sửa hoặc xóa. Mỗi người có mã riêng, kể cả trẻ em hoặc người đi cùng. Dùng chung mã nhóm để tìm cả nhóm. Cuộn ngang để xem mọi cột.
- **Bàn tiệc** — chọn số bàn để mở sơ đồ. Kiểm tra khu vực, số ghế còn lại và ghi chú hỗ trợ.
- **Tổng quan** — xem số liệu chung và từng nhãn phía, nhóm, thiệp, RSVP. Các nhãn chuẩn là Đã mời / Chưa mời và Tham dự / Chờ phản hồi / Từ chối. Nhãn riêng được giữ nguyên và đếm riêng trong bảng phân loại. Các chỉ số tóm tắt chỉ nhận diện nhãn chuẩn và một số cách viết phổ biến. Một khách vẫn chiếm ghế nếu có số bàn, kể cả khi từ chối. Bỏ xếp để trả ghế.

## Nhập dữ liệu lên Supabase

1. Vào **Dữ liệu → Tải bản sao JSON** trước khi thay danh sách. Cất bản sao ngoài thư mục dự án.
2. Trong Google Sheets, mở trang **Khách mời** và chọn **Tệp → Tải xuống → Giá trị được phân tách bằng dấu phẩy (.csv)**. Lặp lại cho **Bàn tiệc**. Giữ hai tệp UTF-8 ở thư mục riêng ngoài Git. Không đưa tệp thực vào dự án.
3. Trong **Dữ liệu**, chọn tệp ở đúng ô. Có thể chọn cả hai cùng lúc, đặc biệt khi số chỗ thay đổi. Nếu bỏ trống một ô, ứng dụng giữ phần tương ứng hiện tại, kể cả dữ liệu mẫu. Để nhập lại bản sao JSON, chỉ chọn ô JSON.
4. Chọn **Xem trước**. So sánh tổng khách, khách đã xếp, khách chưa xếp, các dòng và danh sách bàn. Mã khách trống hoặc trùng, thiếu tên, bảng sai cấu trúc, mã bàn chưa tồn tại hoặc vượt sức chứa sẽ chặn nhập. Tệp bàn phải có đủ bàn 01–25; các bàn bổ sung không có trong CSV được giữ lại. Sửa file nguồn, xuất lại và chọn lại.
5. Ba cột số ghế đã xếp, ghế còn trống và tình trạng được đối chiếu với các dòng khách. Chênh lệch hiện thành cảnh báo theo bàn. Nếu tiếp tục, số liệu tính từ khách sẽ được dùng. Loại bàn, khu vực và ghi chú lấy từ tệp bàn; sức chứa phải là 10. Chọn **Thay dữ liệu** và xác nhận để lưu. Đóng cửa sổ trước khi xác nhận sẽ giữ nguyên bản hiện tại.

### Cấu trúc

Giữ nguyên tên cột ở hàng đầu. Có thể đổi thứ tự cột. Dùng số bàn dạng số nguyên 1–25, để trống nếu khách chưa xếp. Mỗi bàn cần một dòng và sức chứa cố định 10 ghế. Tệp CSV hoặc bản sao JSON có sức chứa khác 10 phải được chỉnh lại trước khi nhập; nếu có hơn 10 khách ở một bàn hoặc khách ở ghế ngoài 1–10, hãy sắp xếp lại trước để không mất vị trí. Các ô có dấu phẩy, dấu ngoặc kép hoặc xuống dòng dùng định dạng CSV tiêu chuẩn.

**Khách mời**

```csv
Mã khách,Họ và tên,Phía,Nhóm / Quan hệ,Độ tuổi,Mã nhóm (Party Key),Trạng thái thiệp,Trạng thái RSVP,Bàn số,Nhu cầu đặc biệt,Ghi chú
```

**Bàn tiệc**

```csv
Bàn số,Loại bàn,Khu vực / Phía,Sức chứa,Số ghế đã xếp,Ghế còn trống,Tình trạng sức chứa,Gần lối đi / Hỗ trợ đặc biệt
```

## Lưu trữ và kiểm tra

Ứng dụng chỉ giữ dữ liệu kế hoạch trong bộ nhớ tab. Chỉnh sửa ghi trực tiếp lên Supabase. Tệp JSON tải về không được mã hóa.

Chạy **node test.cjs** với Node có sẵn hoặc dùng hai tệp giả lập [Khách mời](./samples/khach-moi.csv) và [Bàn tiệc](./samples/ban-tiec.csv) trong màn hình xem trước. Kết quả mong đợi là 4 khách, 2 người cùng mã GĐ-01 ở bàn 1, 1 khách bàn 2, 1 khách chưa xếp, đủ 25 bàn 10 ghế và không có chênh lệch. Kiểm thử còn kiểm tra lỗi định dạng, mã trùng, bàn lạ, quá chỗ và cả ba cảnh báo đối chiếu.

Chạy thêm node sync.test.cjs, node migration.test.cjs và node cloud.test.cjs và node oauth.test.cjs để kiểm tra luồng Supabase giả lập.

## Xếp từng ghế

Trên máy tính, kéo tên khách từ danh sách bên cạnh sơ đồ và thả lên ghế trống. Trên điện thoại, kéo từ hình tròn có chữ viết tắt. Ghế có màu đã có người. Có thể dùng biểu mẫu sửa khách để chọn bàn và số ghế bằng bàn phím. JSON giữ vị trí từng ghế. CSV chỉ có số bàn nên khi nhập khách, ứng dụng xếp ghế theo thứ tự dòng trong từng bàn.

Chạm vào ghế có khách để chọn bàn và ghế mới. Chọn ghế đã có người để đổi chỗ và xem người sẽ chuyển về ghế cũ. Nếu nhiều người có cùng mã nhóm, có thể chọn nhanh cả nhóm từ đây. Khách chưa xếp chỉ có thể vào ghế trống.

## Tiếp tục nhập trên cùng thiết bị

Sau khi đăng nhập, chọn **Bản nháp trên thiết bị → Tiếp tục** ở trang chủ. Ứng dụng giữ nội dung biểu mẫu khách, bàn, chuyển chỗ, sổ kế hoạch và thiệp cưới ngay khi nhập. Chọn **Xóa nháp** để bỏ bản trên thiết bị. Việc mở lại nháp không tự lưu lên máy chủ hoặc xuất bản thiệp. Nếu phiên bản máy chủ đã thay đổi, hãy đối chiếu nội dung trước khi nhập lại.

Nháp nằm trong localStorage của hồ sơ trình duyệt, tách theo dự án và UID Supabase đã xác thực. Đăng xuất giữ lại nháp để đăng nhập lại. Người dùng cần có quyền chỉnh sửa tương ứng. Hãy dùng hồ sơ trình duyệt riêng trên máy dùng chung vì người có quyền xem bộ nhớ trình duyệt có thể đọc dữ liệu cục bộ. Xóa dữ liệu trang, dùng chế độ riêng tư, hết dung lượng hoặc mất điện trước khi thiết bị ghi xong có thể làm mất nháp. Ảnh chưa tải lên xong, tệp nhập và thay đổi cấp quyền không được tự lưu. Nháp trên thiết bị không đồng bộ sang thiết bị khác.

## Thiệp cưới online (thiep-cuoi.html)

Khi bật **Mở thiệp cho khách mời**, người chỉ có quyền xem thiệp sẽ được chuyển thẳng từ trang chủ sang thiệp. Để mở màn hình đăng nhập quản trị, mở [trang đăng nhập](./index.html?login=1).

Khách thấy bản thiệp đã **Xuất bản** từ trình soạn thiệp trong Trợ lý: chữ, thứ tự và mục nào hiện đều theo bản đó. Ô nào để trống thì thiệp dùng ảnh, album và video có sẵn trong [js/wedding-data.js](./js/wedding-data.js); khi chưa có bản xuất bản nào, thiệp lấy toàn bộ nội dung từ tệp này. Giao diện nằm trong [css/tokens.css](./css/tokens.css) (màu, chữ), [css/envelope.css](./css/envelope.css) (màn phong bì) và [css/invitation.css](./css/invitation.css) (nội dung); tương tác nằm trong [js/invitation.js](./js/invitation.js), [js/music.js](./js/music.js), [js/petals-canvas.js](./js/petals-canvas.js) (cánh hoa, bụi vàng và sợi tơ sáng), [js/gate.js](./js/gate.js) (ảnh bìa có chiều sâu: hai bạn nổi khối trước khu vườn, voan bay theo gió và theo tay khách vuốt) và [js/invitation-motion.js](./js/invitation-motion.js) (màn mở phong bì), [js/envelope-space.js](./js/envelope-space.js) (không gian ba chiều sau phong bì), [js/scenes.js](./js/scenes.js) (chuyển cảnh: nội dung hiện lên khi cuộn tới, nút xem tiếp, nhảy giữa các mục), [js/effects.js](./js/effects.js) (cảnh riêng của từng phần: ảnh đôi hóa thành hai chiếc nhẫn lồng nhau, ảnh sảnh tiệc có chiều sâu, cuốn sổ mở bìa, lưới ảnh album hiện nhẹ tại chỗ), [js/landscape.js](./js/landscape.js) (khung cảnh chuyển động sau cả trang), [js/rings.js](./js/rings.js) (hai chiếc nhẫn), [js/page-turn.js](./js/page-turn.js) (trang giấy cong của sổ lời chúc), [js/space.js](./js/space.js) (ảnh có chiều sâu: sảnh tiệc và ảnh đầu mỗi phòng ảnh thành không gian ba chiều), [js/motion-choice.js](./js/motion-choice.js) (chế độ tĩnh qua `?calm=1`) và [js/silk.js](./js/silk.js) (nền lụa của phòng ảnh Love story). Ảnh thiệp ở `assets/photos/thiep-cuoi/`, phim chính thức ở `assets/videos/dinh-hon.mp4` và nhạc nền là tệp ghi ở `musicUrl` trong `js/wedding-data.js`. Công tắc **Mở/Đóng thiệp** trên Cloud quyết định khách có xem được thiệp hay không.

**Ảnh bìa là ảnh cổng 60 × 90.** Trang dùng tấm nền không chữ (`anh-cong-1080.webp`, `anh-cong-1440.webp`), quầng màu quanh ảnh (`anh-cong-quang.webp`) bản đồ chỗ nào lay động theo gió (`anh-cong-gio.webp`) và bản đồ gần xa (`anh-cong-sau.webp`), cả năm dựng một lần bằng `python art/gate/build.py <bản in không chữ>.tif <thư mục xuất> <Depth Anything V2 Small>.onnx`. Không đưa tệp mô hình thì bản đồ gần xa cũ được giữ nguyên. Dòng "Save our date", tên hai bạn và dấu Q & M là lớp chữ rời đặt đúng vị trí bản in trong `thiep-cuoi.html`, nên luôn sắc nét và lộ dần được. Bản in khổ lớn không đưa vào repo này. Nếu trình soạn thiệp đặt một ảnh bìa khác thì thiệp tự quay về bố cục bìa thường (bỏ lớp `is-gate`).

Phong bì là ảnh chụp giấy, lụa, sáp và hoa thật. `python art/envelope/build.py` cắt nền, căn khít từng lớp, khắc "Q & M" lên dấu sáp và nén thành `assets/generated/envelope-*.webp`; ảnh gốc tạo theo [art/envelope/prompts.md](./art/envelope/prompts.md) và nằm ở `assets/generated/_raw/envelope/` (không đưa vào Git). `node art/envelope/render.cjs` vẽ lớp bóng nắp (và lớp bóng lá, nay không còn dùng), `node art/envelope/grain.cjs` cho vân giấy. Tên cô dâu chú rể và tiêu đề dùng Cormorant Garamond, phần còn lại dùng Be Vietnam Pro; Pinyon Script chỉ dành cho chữ "Thank you" và nét vẽ "Q & M" của màn chờ (in ra bằng `python art/envelope/fonts.py`, cần `fonttools`). Các bản rút gọn `pinyon-names-*` và `cormorant-ampersand` do script này tạo không còn nằm trong gói phát hành.

Hai nhành ô-liu dập nổi và một nét chỉ vàng trên nắp thư do `build.py` tính từ bản đồ độ cao rồi chiếu sáng, nên có hai bản: nắng từ trái (`envelope-flap`, `wax-seal`) và nắng từ phải (đuôi `-kia`). Trang trộn hai bản theo góc nhìn để nhũ bắt sáng khi phong bì nghiêng. Dựng lại riêng từng nhóm bằng `python art/envelope/build.py paper|seal|bow|lining`.

**Không gian sau phong bì.** Sảnh vòm nhìn ra vườn, rèm xa và rèm gần là ba lớp ảnh có khoảng cách thật, kết xuất bằng Blender, mỗi lớp một bản dọc (`tall`) và một bản ngang (`wide`):

1. `blender -b -P art/envelope/room.py -- <thư mục tạm> tall` rồi chạy lại với `wide`. Thêm `room`, `far`, `near` để chỉ kết xuất một lớp, thêm phần trăm khổ ảnh để xem thử.
2. `python art/envelope/space.py <thư mục tạm> <Depth Anything V2 Small>.onnx` nén thành `envelope-room-*.webp`, `envelope-drape-*.webp`, bản đồ gần xa của phòng và của hai cụm hoa (đuôi `-sau`).

Khoảng cách của rèm, hoa và mức dời của ống kính nằm ở đầu `js/envelope-space.js`; đổi chỗ đứng trong `room.py` thì phải đổi theo ở đó. Máy không có WebGL2 hoặc đang bật tiết kiệm dữ liệu thì các lớp ảnh vẫn dời nhẹ bằng CSS; `?calm=1` thì đứng yên.

**Ảnh có chiều sâu.** Mỗi ảnh trong danh sách `MAPS` của `js/space.js` có một bản đồ gần xa đuôi `-sau.webp` nằm cạnh nó, dựng bằng `python art/space/build.py <Depth Anything V2 Small>.onnx`. Đổi một trong các ảnh này thì dựng lại bản đồ; ảnh do trình soạn thiệp đặt không có bản đồ nên đứng yên như ảnh thường. Mức dời của từng ảnh (`sway`, `rest`, `glide`) nằm trong `layOut()` của `js/effects.js`: đẩy mạnh hơn thì viền người và vật bị kéo vệt. Ảnh sảnh có thêm `roam`: ống kính tự lướt không nghỉ khi khung sảnh đang ở trên màn hình. Máy không có WebGL2 hoặc chạy chậm thì khách thấy tấm ảnh gốc.

**Khung cảnh sau thiệp.** `js/landscape.js` vẽ một khung cảnh đứng yên sau nội dung, mỗi mục một cảnh: biển mây lúc sớm (bìa, lời cảm ơn), mặt hồ (cô dâu chú rể), khu vườn lên đèn (ngày cưới), lối vào nhà kính (thời gian và địa điểm), hồ nến (xác nhận tham dự), hiên voan (sổ lời chúc), đồi cỏ (Love story). Cuộn tới đâu, cảnh trước tan vào cảnh sau tới đó; mọi cảnh có chân trời ở cùng một độ cao nên không thấy đường nối. Cỏ, rèm, mặt nước, mây và ánh đèn tự lay động. Bảng `SECTIONS` trong `js/scenes.js` ghi mục nào đứng ở cảnh nào, kèm mật độ cánh hoa; `PLACES` ghi tiếng nền của từng cảnh; `SCENES` trong `js/landscape.js` ghi mức gió, gợn nước, mây, sương và lớp phủ giấy ngà để chữ dễ đọc.

Mỗi cảnh gồm bốn tệp `canh-<tên>-{wide,tall}.webp` và `canh-<tên>-{wide,tall}-ban-do.webp` (riêng khu vườn là `garden-dusk-*`, thêm bản chưa lên đèn đuôi `-unlit`). Ảnh gốc tạo theo [art/landscape/prompts.md](./art/landscape/prompts.md), dựng bằng `python art/landscape/build.py <Depth Anything V2 Small>.onnx [tên cảnh]`. Giữ độ gợn nước thật nhỏ: đẩy mạnh thì mặt hồ thành sọc và nến bị méo. Máy yếu thì khung cảnh tự vẽ thưa điểm ảnh hơn rồi đứng yên lúc khách đọc; máy không có WebGL2 hoặc `?calm=1` thì hiện chính tấm ảnh ấy.

**Nhịp vẽ.** Mọi canvas hỏi `due()` trong `js/space.js` trước khi vẽ. Hàm này đo nhịp của màn hình và thời gian card đồ họa vẽ mỗi cảnh (`meter()`): cảnh nhẹ thì vẽ đủ mọi khung khi khách cuộn, cảnh nặng hoặc máy đang đuối thì các cảnh thay phiên nhau (`lane`). Cảnh ra khỏi màn hình thì `doze()` trả lại bộ nhớ ảnh. Ảnh lớn được giải nén trong `js/image-worker.js`, máy không có Worker thì giải nén ngay trong trang. Cảnh cuối trang dò chiều sâu ở một tấm nhỏ trước rồi mới vẽ; nền kem dưới chữ do shader vẽ theo bảng `VEILS` và `WASH` trong `js/closing.js`, còn `css/invitation.css` giữ một bản giống hệt cho lúc canvas chưa chạy, nên sửa bên này thì sửa cả bên kia. Thêm canvas mới thì cũng phải hỏi `due()`.

Laptop có hai card đồ họa thường mở Chrome bằng card Intel. Đo trên máy đó phải thêm `--force_low_power_gpu` và mở cửa sổ rộng, vì đo bằng card rời thì cảnh nào cũng thấy mượt.

**Đóng gói.** `package-pages.cjs` bỏ các dòng chú thích trong mã của thiệp và gắn `?v=<phiên bản>` vào mọi tên ảnh có đuôi. Vì vậy đừng so sánh tên tệp có đuôi trong mã; so tên không đuôi. Thử một thay đổi thì mở cả bản đã đóng gói, không chỉ mã nguồn.

**Cô dâu và chú rể.** Tấm ảnh chung `chan-dung-doi.webp` hiện nguyên khổ, rồi mép ảnh mềm lại, thu về thành hai chiếc nhẫn vàng lồng nhau (`js/rings.js`, độ dài ở `LONG`). Tâm và cỡ hai chiếc nhẫn khai báo ở đầu tệp đó, theo đúng chỗ hai gương mặt trong ảnh; đổi ảnh thì đổi theo và dựng lại bản đồ gần xa. Nếu trình soạn thiệp đặt ảnh riêng cho từng người thì hai chiếc nhẫn đứng yên, mỗi nhẫn một ảnh.

**Sổ lời chúc.** Bìa bọc vải lụa trơn, giấy ngà, vẽ bằng CSS trên hai tấm chất liệu `guestbook-cloth.webp` và `guestbook-paper.webp`. Trang giấy cong do `js/page-turn.js` chia tờ giấy thành nhiều dải dọc; khách vuốt tới đâu, trang lật tới đó. Màn mở bìa là `openBook()` trong `js/effects.js`.

**Khung ảnh.** Ảnh sảnh tiệc nằm trọn bề ngang của thẻ địa điểm, giữ nguyên cỡ từ đầu tới cuối.

**Love story.** Mục Album là bốn chương: Làm quen, Cầu hôn, Đính hôn, PreWedding. Mỗi chương có một ảnh bìa, bốn ảnh bìa ghép thành một tấm bình phong mở ra khi khách cuộn tới. Bấm vào ảnh bìa thì ảnh đó bay lên thành đầu một phòng ảnh chiếm trọn màn hình, bên dưới là mọi ảnh và video của chương; cuối phòng là ảnh bìa của chương kế. Sang chương khác thì chương mới hiện ra sau một dải lụa mép mềm kéo ngang màn hình; bấm khung “Xem tiếp” thì chính tấm ảnh trong khung nở ra thành ảnh đầu chương (hàm `unveil()`). Nút Quay lại của điện thoại đóng lần lượt ảnh đang xem rồi tới phòng ảnh. Mã nằm trong `js/love-story.js`, `js/photo-viewer.js` (xem lớn từng ảnh và video) và `css/love-story.css`.

Nội dung bốn chương nằm trong `story` của `js/wedding-data.js`:

- Thêm ảnh: đặt `ten.webp` (cạnh dài 1500 px) và `ten-thumb.webp` (cạnh dài 640 px) vào `assets/photos/thiep-cuoi/bo-anh/`, rồi thêm một dòng `mediaPhoto` với đúng `ratio` (rộng chia cao) của tệp. Lưới giữ nguyên tỉ lệ từng ảnh và tự chia hàng. Xóa dữ liệu vị trí (EXIF) của ảnh trước khi đưa vào.
- Thêm video ngắn: đặt `ten.mp4` và bản nhẹ `ten-xem.mp4` (tự chạy không tiếng trong ô) vào `assets/videos/`, ảnh chờ của video vào `bo-anh/`, thêm một dòng `mediaClip`, rồi khai báo cả hai tệp video trong `package-pages.cjs`. Video có `sound: true` là phim lễ đính hôn: có nút điều khiển, nhạc nền tạm dừng khi phim phát.
- Đổi ảnh bìa: sửa `image`, đặt `core` vào giữa hai gương mặt (tính theo tỉ lệ của ảnh), thêm ảnh vào `MAPS` của `js/space.js` rồi dựng bản đồ gần xa. Không có bản đồ thì ảnh bìa vẫn hiện, chỉ không nổi khối.
- PreWedding luôn chia ba cột theo ba concept (`layout: 'concepts'`), kể cả trên điện thoại.

Bản thiệp đã xuất bản theo năm mốc cũ được `refresh()` trong `invitation/model.js` gộp vào bốn chương; lời kể và ảnh do chủ thiệp tự đặt vẫn giữ.

**Các cảnh ở lời cảm ơn.** `js/closing.js` đổi cảnh mỗi 5 giây (`HOLD`), đi hết 12 ảnh đôi trong `SCENES` rồi quay lại từ đầu. Mỗi cảnh gồm hai bạn đứng trước phông nền đã vá, có đường máy quay, nắng và các hạt bay riêng. Bốn tệp `canh-NN*.webp` của mỗi cảnh dựng bằng `python art/space/closing.py <mô hình> <ảnh gốc> <xem thử> [số cảnh]`; phần đầu tệp đó ghi rõ cần những mô hình nào. Thêm cảnh thì thêm một mục vào `SCENES` ở cả hai tệp. Cảnh đầu luôn là ảnh `footer`; chủ thiệp đặt ảnh khác cho lời cảm ơn thì chỉ hiện ảnh đó, đứng yên.

**Khoảng trống.** Mọi phần dùng chung hai số đo ở đầu `css/invitation.css`: `--pad` là khoảng chừa trên và dưới mỗi phần, `--title-gap` là khoảng từ tiêu đề tới nội dung.

Lụa, voan và cánh hoa của các cảnh là `assets/generated/scene-*.webp`, dựng bằng `python art/scenes/build.py` từ ảnh gốc tạo theo [art/scenes/prompts-luxe.md](./art/scenes/prompts-luxe.md) và [art/scenes/prompts.md](./art/scenes/prompts.md). Âm thanh mở thư và chuyển cảnh ghi ở `sounds` trong `js/wedding-data.js`, tạo theo [art/audio/prompts.md](./art/audio/prompts.md); ba tiếng khẽ lúc cuộn sang chương mới (`veil`, `gold`, `drift`) theo [art/audio/prompts-chapters.md](./art/audio/prompts-chapters.md). Tiếng nhẫn, tiếng mở sổ, tiếng lật giấy và ba tiếng nền rất khẽ (sớm mai, mặt nước, chiều tối; `ambience` trong `js/wedding-data.js`, chỉ vang khi nhạc đang bật) theo [art/audio/prompts-canh.md](./art/audio/prompts-canh.md). Hai sợi sáng và tiếng chỉ có ở lần đầu tới mỗi chương; giữ sợi mảnh và tiếng quanh −42 LUFS, to hơn là khách thấy nặng nề. Mọi sợi sáng đều vẽ bằng `draw()` trong `js/petals-canvas.js`: truyền đường đi, thời lượng và phần tử để bám theo. Đổi nhịp trong `BEAT` của `js/invitation-motion.js` thì phải dựng lại `sfx-opening.mp3` cho khớp. Thêm tệp mới thì khai báo trong `package-pages.cjs`. Trong CSS, khai báo ảnh thẳng bằng `background-image`, không đặt `url()` trong biến, vì Safari tải lại ảnh liên tục khi cuộn.

Mọi thiết bị đều mở **đủ hiệu ứng** ngay từ đầu, kể cả điện thoại. Phần nào cuộn tới thì hiện lên một lần, nền đổi sắc theo mục, rồi mỗi phần có thêm một hiệu ứng riêng trong `js/effects.js`. Chữ, biểu mẫu và nút hiện đủ trong khoảng nửa giây, bắt đầu từ lúc vừa chạm mép dưới màn hình (`read()` trong `js/effects.js`, danh sách `RISING` trong `js/scenes.js`); chỉ cảnh ảnh mới giữ nhịp chậm. Cảnh lớn đợi khách thấy gần trọn khung, hoặc dừng tay khi khung đã lộ quá nửa, rồi mới diễn và chỉ diễn một lần. Cảnh dựng từ chính tấm ảnh thật và ánh sáng trong ảnh; không dán thêm đồ vật trang trí, để thiệp giữ vẻ giản dị và trang trọng. Vật nào chuyển động theo sức nặng của vật ấy, chậm và êm, không nảy, không bung mạnh. Không cảnh nào ghim màn hình hay chạy theo tay cuộn. Muốn một phần mới cũng hiện lên như vậy thì thêm tên lớp vào danh sách `RISING` trong `js/scenes.js`; muốn có hiệu ứng riêng thì thêm một hàm vào `js/effects.js`. Hiệu ứng chỉ dựng khi phần đó sắp vào màn hình, và chủ yếu đổi `transform`, `opacity`, `clip-path` để điện thoại chạy mượt.

Thiệp không có nút giảm chuyển động. Khách nào dễ chóng mặt thì gửi liên kết thêm `?calm=1` (hoặc `&calm=1` nếu liên kết đã có `?`): mọi thứ đứng yên và hiện đủ ngay, CSS nhận biết qua lớp `.is-calm` trên thẻ `html`. Khách vuốt thật nhanh thì nội dung hiện nhanh gấp 4,5 lần. Máy đang bật "giảm chuyển động" thì chữ hiện ngay, không trôi; phong thư, cảnh ảnh và cảnh 3D vẫn diễn.

Biểu mẫu xác nhận tham dự gửi thẳng khi khách chạm **Gửi xác nhận**, số người từ 1 đến 5. Mất mạng giữa chừng thì nội dung còn nguyên và nút đổi thành **Gửi lại**, bấm lại không tạo phản hồi thứ hai. Sổ lời chúc khép bằng một trang cảm ơn có nút **Viết lời chúc**.

Trên điện thoại và máy bảng dựng đứng, bìa thiệp luôn vừa một màn hình: `--svh` do `sizeScreen()` trong `js/invitation-motion.js` đo theo phần khách thật sự nhìn thấy, trừ cả thanh của Messenger, Zalo, Facebook. Tên khách, ngày giờ, hai nút và dòng "Kéo xuống để xem thêm" lấy chỗ trước, ảnh bìa nhận phần còn lại.

Cụm từ phải đứng chung một dòng ("Phường Đức Nhuận", "Tân Sơn Nhất Pavillon") khai báo trong danh sách cụm từ của `js/invitation.js`; mỗi phần của địa chỉ, tính theo dấu phẩy, tự nằm trọn một dòng. Mũi tên trên thanh điều hướng của điện thoại đưa khách sang phần kế tiếp.

Màn chờ nằm trọn trong `thiep-cuoi.html` nên hiện ngay cả khi mạng chậm, và chỉ nhường chỗ khi mọi lớp của màn phong bì đã tải và giải mã xong. Thêm lớp tranh mới cho phong bì thì đặt trong `.envelope-scenery` hoặc `.envelope-body`; lớp nào chỉ lộ ra khi mở thư thì gắn `data-late` để không kéo dài thời gian chờ.

Trong bốn chương, ảnh không ghi `ratio` được hiểu là ảnh đứng 2:3; ảnh ngang 3:2 gắn `wide: true` (xem hàm `mediaPhoto` trong `js/wedding-data.js`). Tỉ lệ khác thì phải ghi `ratio`, nếu không ảnh bị cắt trong ô.

Khi đổi câu mẫu của website, thêm câu cũ vào các bảng `former…` trong [invitation/model.js](./invitation/model.js). Bản thiệp đã đăng còn giữ nguyên câu mẫu cũ sẽ tự hiện câu mới; câu chủ thiệp đã tự sửa thì giữ nguyên. Đừng thêm câu mà chủ thiệp có thể tự gõ lại, vì gõ đúng câu đó thì thiệp vẫn đổi sang câu mới.

Ba bước để chủ thiệp hoàn thiện:

1. **Ảnh và phim** — chỉnh bốn chương trong `story` của `js/wedding-data.js`, xem mục **Love story** ở trên. Gói phát hành tự lấy ảnh trong `assets/photos/` và lấy phim từ đường dẫn đã khai báo trong `package-pages.cjs`.
2. **Số tài khoản thật** — điền `bankName`, `accountNumber`, `accountName` và `qrImage` (ảnh QR ngân hàng, ví dụ `./assets/photos/qr-chu-re.png`) trong `gifts`. Khi có số tài khoản, nút **Sao chép STK** và **Tải mã QR** tự hiện. Mục Mừng cưới đang ẩn: bật **Hiện Mừng cưới** trong trình soạn rồi xuất bản, hoặc đặt `gifts.visible: true` nếu chưa dùng bản xuất bản.
3. **RSVP và lời chúc trên Supabase** — chạy file migration [supabase/migrations/20261221143000_rsvp_wishes.sql](./supabase/migrations/20261221143000_rsvp_wishes.sql) một lần trong **Supabase Dashboard → SQL Editor** để tạo bảng `public.wedding_rsvps` và `public.wedding_wishes` kèm RLS. Sau đó khách gửi RSVP / lời chúc từ `thiep-cuoi.html` sẽ lưu thẳng vào Supabase, và Quản trị viên xem RSVP + duyệt lời chúc tại **Trang chủ Trợ lý (`index.html`) → Thiệp và phản hồi → RSVP & Lời chúc từ thiệp**. (Hai trường `integrations.rsvpEndpoint` / `integrations.wishesEndpoint` cùng file [docs/thiep-cuoi-apps-script.gs](./docs/thiep-cuoi-apps-script.gs) chỉ còn là phương án phụ khi không cấu hình Supabase.)

   Sau khi áp dụng [migration liên kết RSVP](./supabase/migrations/20261221160000_rsvp_guest_links.sql), quản trị viên có thể chọn **Khớp khách mời** trên một phản hồi để chọn khách có sẵn hoặc thêm khách mới. Danh sách lưu trạng thái RSVP và số người đi cùng trong ghi chú. Khách mới bắt đầu ở trạng thái chưa xếp bàn.

Thông tin chia sẻ Zalo/Facebook (`og:title`, `og:description`, `og:image`) nằm ở đầu `thiep-cuoi.html` vì trình thu thập của mạng xã hội không chạy JavaScript; nhớ sửa nếu đổi tên, ngày hoặc địa điểm. Gửi link cá nhân hóa bằng tham số `?guest=`, ví dụ `thiep-cuoi.html?guest=Anh+Minh`.
