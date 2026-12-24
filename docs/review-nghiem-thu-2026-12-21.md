# Nghiệm thu review Wedding Planning Quân & My

Bản review ngày 21/12/2026, gồm review chính, phần bổ sung Sơ đồ và Sổ kế hoạch, và phần Thiệp công khai. Chi nhánh `codex/wedding-review-ux` dựa trên `378eca2` từ `origin/main`. Cả trang kế hoạch lẫn thiệp GitHub Pages trả HTTP 200 khi đọc đối chiếu. Các bước ghi, xóa, chuyển ghế, khôi phục, phân quyền, gửi RSVP/lời chúc và xuất bản trong báo cáo chạy với dữ liệu giả. Website và cơ sở dữ liệu sản xuất chưa nhận bản cập nhật này.

## Ma trận phát hiện và kết quả

| Mục | Đối chiếu trước khi sửa | Xử lý và kết quả trên bản thử |
|---|---|---|
| S01 · Nhu cầu đặc biệt | Tái hiện viền cho chuỗi “Không”. Kiểm cũ dựa vào chuỗi có nội dung. | Trống và “Không” không đánh dấu. Nhu cầu thực có dấu nhận diện, chú giải và mô tả nhất quán. Đã thử cả ba giá trị. |
| S02 · Hai tooltip | Tái hiện tooltip riêng cùng `title` gốc. | Một thông tin ghế dùng chung cho chuột, focus và chạm. Đã thử tên dài và vị trí hiển thị cạnh sơ đồ ghế. |
| S03 · Ẩn/hiện chi tiết | Tái hiện vùng sơ đồ giữ nguyên khoảng 872 px sau khi đóng panel tại 1440 px. | Sơ đồ nhận phần chiều rộng được giải phóng. Các bàn vẫn truy cập được khi bật phóng và cuộn trong vùng sơ đồ. |
| S04 · Mobile | Tái hiện bàn rộng khoảng 26 px và chi tiết bàn 02 bắt đầu dưới mép màn hình 393×852. | Mặc định dùng thẻ bàn, có lối mở và phóng bản đồ. Chọn bàn đưa chi tiết vào vùng nhìn. Đã thử tại 393×852. |
| S05 · Xem và chỉnh | Chế độ xem, bố trí và tùy chọn chi tiết dùng chung hàng nút. Nút tên khách khó đánh giá ở ảnh thu nhỏ. | Sơ đồ và thẻ bàn dùng cùng lựa chọn. Nút chỉnh riêng, điều khiển lưu/hủy/hoàn tác xuất hiện khi chỉnh. Tên và ghế đọc qua chi tiết bàn. |
| S06 · Di chuyển tự do | Tái hiện thao tác cũ đổi thứ tự hai bàn. | Kéo qua hai phía lối đi, nhận diện sân khấu, ngăn chạm bàn/lấn lối đi, hỗ trợ bàn phím và nút mũi tên chạm. Đã thử hủy, hoàn tác, lưu, tải lại, giữ số hiển thị, ID bàn và khách/ghế. |
| S07 · Phạm vi lọc | Tái hiện kết quả toàn sảnh dưới tiêu đề bàn đang chọn, và tab chưa xếp vẫn giữ tiêu đề bàn. | Chia kết quả toàn sảnh và số khách khớp trong bàn. Nhấn một kết quả mở đúng bàn. Tab chưa xếp có thông báo riêng và lý do khi hết khách. Đã thử nhóm Bạn bè, chuỗi không khớp và tìm không dấu. |
| G01 · Trạng thái thiệp | Tái hiện “Chưa mời” ở danh sách và “Chưa gửi” trong form. | Cùng dùng “Chưa mời”. Nút sửa trạng thái mở form chọn rõ ràng, có lưu và hủy. |
| G02 · Danh sách/form khách | Thẻ và nhóm trường làm danh sách dài trên màn hình hẹp. | Thẻ gọn, trường thiết yếu trước, chi tiết nâng cao thu gọn. Kiểm Hủy, lưu trạng thái, dữ liệu thiếu và tên dài. |
| G03 · Chuyển nhóm | Hộp thoại cũ chỉ làm mờ nút khi điều kiện không đạt. | Hiện số ghế trống và lý do chưa thể chuyển. Đã thử chưa chọn khách, bàn đích trùng, bàn đầy và bàn đủ chỗ. |
| G04 · Danh sách bàn | Hành động xóa bàn có khách bị vô hiệu trong bản cũ. | Giữ điều kiện đó và hiển thị lý do. Kiểm hủy xác nhận, xóa bàn trống, hoàn tác và giữ khách đang xếp trên fixture. |
| P01 · Kho tham khảo | Các tên gần giống nhau và danh sách một cột dài. | Nhóm theo chủ đề, tên mô tả, tìm kiếm, dễ xem hàng có nội dung. Bảng gốc giữ nguyên ô và số dòng, có chế độ xem nguyên bảng. |
| P02 · Chiều cao checklist | Tại 1024×428, hàng đầu của bản cũ kết thúc ở khoảng y783. | Hàng việc gọn có trạng thái, hạn và phụ trách. Chi tiết bung theo nhu cầu. Hàng đầu bản mới kết thúc ở khoảng y291 trên cùng dữ liệu thử. |
| P03 · Thứ tự checklist | Nút lên/xuống và tay nắm thiếu nổi bật. | Đã thử kéo, mũi tên, chạm, hoàn tác, lưu, tải lại và giữ ID dòng. |
| P04 · Nhóm và mốc | Tiến độ trộn nhóm chủ đề với mốc thời gian. | Tìm nhóm và lọc trạng thái làm việc cùng bộ lọc mốc. Kiểm giao rỗng và xóa lọc. Các nhóm nguồn được giữ. |
| P05 · Form công việc | Trường nhập và dropdown trùng vai trò. Gợi ý ngày sát ô ngày thực. | Một điều khiển nhập/chọn cho mỗi trường. Ngày DD/MM/YYYY có gợi ý tách riêng. Kiểm ngày sai, xem trước, lưu và Hủy. |
| P06 · Dòng nguồn/tiến độ | Review quan sát 64 dòng nguồn so với 59 việc và ghi chú “Chưa đánh dấu…”. Chưa có xác minh ghi chú còn hiệu lực. | Ghi rõ số dòng nguồn, số việc và ghi chú theo nguồn. Không sửa ghi chú hoặc các trạng thái thật. Phép đếm đã thử trên fixture có dòng mô tả xen dữ liệu. |
| C01 · Phạm vi tổng chi phí | Các thẻ tổng giữ nguyên khi lọc về 0. Không có bằng chứng phép tính sai. | Ghi rõ tổng toàn sổ và kết quả theo bộ lọc. Đã kiểm giao của bộ lọc giai đoạn/trạng thái thanh toán, khoản còn lại và tổng mẫu. |
| C02 · Form chi phí | Nhóm chi xuất hiện ở hai điều khiển. | Một ô chọn/tìm/nhập nhóm, giữ dự kiến/thực tế/đã trả và cách tính còn lại. Kiểm nhập số sai, nhóm mới, lưu và Hủy. |
| L01 · Lịch cưới 2027 và pre-wedding 2026 | Tiêu đề hẹp hơn nội dung thực tế. | Đổi nhãn thành Lịch cưới & Pre-wedding. Năm lấy từ từng ngày đang có. |
| L02 · Định dạng DD/MM | Tái hiện hai ô biểu diễn cùng ngày, một ô theo locale của picker. Chưa tái hiện lưu lệch ngày. | Một ô DD/MM/YYYY, một trường giờ và một trường tình trạng. Kiểm round-trip 11/07/2027 00:00 trên SQL cách ly. |
| L03 · Hạn theo ngày lễ | Lời cảnh báo cũ thiếu danh sách tác động. | Hiện hạn cũ/mới của các việc liên kết trước khi xác nhận. Kiểm Hủy, hoàn tác, hạn thủ công giữ nguyên, trigger thực đổi đúng hạn liên kết và tải lại. |
| L04 · Bay 16/11 và tên lễ 17/11 | Ngày bay có chứng cứ trong trường ngày. Ý nghĩa 17/11 trong tiêu đề chưa được xác nhận. | Hiện ngày bay riêng, giữ tiêu đề như nhãn từ nguồn. Gộp sửa theo chuyến. Đã thử sửa mã chuyến và giữ ngày/ghi chú. |
| A01 · Sao chép lời mời | Mã cũ cập nhật “Đã gửi” sau khi sao chép. | Tìm theo tên/mã, lọc trạng thái, bỏ lọc và hiện số khớp. Đã xác minh clipboard có link/lời nhắn và trạng thái gửi không đổi. |
| A02 · Nháp và xuất bản | Bản minh họa có thể đi qua thao tác xuất bản. Bản website chỉ đọc cờ mở/đóng từ Cloud. | Preview phân biệt bản khách và nháp minh họa. Lưu nháp không cập nhật trang khách. Bản chính thức đã xuất bản có thể cập nhật bốn trường văn bản được chọn. Bỏ chọn rồi xuất bản để quay về nội dung website. Đã kiểm thao tác Hủy và vòng từ Cloud đến trang khách bằng dữ liệu giả. |
| A03 · RSVP và duyệt lời chúc | Review ban đầu chỉ nhìn trạng thái rỗng. | Fixture có RSVP để thử liên kết khách, lời chúc chờ duyệt và phê duyệt. Public fixture kiểm có dữ liệu, không có dữ liệu và lỗi tải. |
| A04 · Quyền | Ma trận ghi khách ẩn danh và đăng nhập dùng cùng quyền. | RPC và RLS chạy thật trên PGlite cách ly với người dùng giả: chủ, admin, chỉnh sửa, khách đăng nhập, khách ẩn danh, vô hiệu và chưa xác minh. Đã kiểm trường ẩn, truy cập theo scope, từ chối sau thu hồi quyền, và lời chúc đã duyệt. |
| A05 · Tài khoản và sao lưu | Cloud v88 ở bản review là chỉ báo UI. | Đã thử mở/đóng tài khoản, xuất JSON, xem trước CSV, hủy thay dữ liệu, áp dụng bản sao, khôi phục và so sánh chính xác JSON trên fixture. Chưa xác minh đồng bộ đa thiết bị với dữ liệu thật. |
| T01 · Giờ/địa điểm | Khối thông tin hẹp, CTA map đổi nhãn khi map vẫn dưới vùng nhìn. | Khối rộng và dễ đọc hơn, CTA mở map cuộn/chuyển focus, có loading, lỗi và trả focus khi đóng. Đã thử desktop/mobile. |
| T02 · Pin Pavillon | Có nhiều điểm trên bản đồ và nhãn địa điểm khó nhận ra. | Nhúng thẻ địa danh chính thức, Pavillon – Sảnh Topaz, tầng 3, giữ link chỉ đường. Kiểm pin bản địa khi zoom/pan trên hai cỡ khung. Địa chỉ đối chiếu trang Pavillon. |
| T03 · RSVP khách | Mặc định có mặt, Nhà Trai và một người. | Khách chọn tình trạng, phía và số người có chủ đích. Tên từ link được ghi rõ. Kiểm từ chối, xác nhận, quay lại sửa và gửi qua API giả. |
| T04 · QR và lời chúc mẫu | Thiệp thật hiện placeholder QR và nội dung mẫu. | Mừng cưới chỉ hiện phần đã thiết lập. Thiệp thật hiện lời chúc được duyệt hoặc trạng thái rỗng. Bản minh họa riêng có mẫu. Kiểm phân trang và trạng thái tải. |
| T05 · Thanh đáy và chân dung mobile | Thanh đáy có thể che CTA gửi, chân dung kéo dài trước phần địa điểm. | Bổ sung safe-area và khoảng đệm cuộn, giảm chiều cao layout ảnh, giữ đường tắt. Kiểm vùng bấm trong mobile giả lập; thiết bị thật chưa kiểm. |
| T06 · Typography và chuyển động | Tiêu đề nổi bật hơn thông tin tác vụ. | Token chữ và khoảng cách phân vai, tương phản rõ hơn, giữ phong bì và giảm chờ, có reduced-motion. Đã thử hai chế độ chuyển động và bố cục 512 CSS px, tương đương vùng nội dung khi zoom 200% ở cửa sổ 1024 px. |
| T07 · Phim/album/ảnh trễ | Video và album chưa tách rõ. Review thấy ảnh cũ lóe khi caption đã đổi. | Tách video và album, làm rõ ảnh trang trí. Lightbox hiện loading đúng ảnh, kiểm mạng chậm, chuyển nhanh, vuốt, phím mũi tên, Esc và trả focus. |
| T08 · Tải lịch | Nút “Thêm vào lịch” thực tế tải file. | Đổi thành “Tải file lịch (.ics)”. Đã kiểm tệp chứa ngày 11/07/2027, 18:00–22:00 `Asia/Ho_Chi_Minh`, địa chỉ và Sảnh Topaz tầng 3. Chưa nhập vào ứng dụng lịch thiết bị thật. |
| T09 · Crop ảnh cô dâu | Review đề nghị xem thử trước khi chủ thiệp duyệt. | Có bản so sánh crop 112% cùng ảnh gốc trên desktop/mobile. Bản chính tiếp tục dùng khung hiện tại. |
| T10 · Họa tiết P3 | Đề xuất thử tài sản ImageGen. | Bản thử cành hoa hồng bụi/xanh phấn, nền trong suốt, 640×213, 59.900 byte WebP. Họa tiết nằm trong bằng chứng và chưa được gắn lên thiệp. |

## Bảng kiểm thao tác

File `controls-inventory.json` trong thư mục bằng chứng ghi các điều khiển nhìn thấy trên desktop/mobile, nhãn, điều kiện vô hiệu/đang chọn, số lần lặp và vai trò đang thử. Việc xuất hiện trong inventory xác nhận hiển thị. Các bước thực hiện và kết quả cụ thể nằm dưới đây và trong bảng kiểm chuyên đề.

| Màn hình | Điều kiện → bước | Kỳ vọng và quan sát |
|---|---|---|
| Trang chủ, Tổng quan | Admin/khách theo fixture → mở thẻ hoặc điều hướng → quay lại. | Đúng tuyến, đúng phạm vi, rail giữ hoạt động. Đã thử ở desktop và mobile. Các con số 18 bàn, 94 khách, 86 ghế trống đến từ review và không dùng làm khẳng định về dữ liệu thật hiện tại. |
| Khách mời | Có dữ liệu → tìm, lọc, bỏ lọc, chọn khách, đổi trạng thái, Hủy/Lưu. | Bộ lọc giữ ý nghĩa, Hủy không ghi, Lưu cập nhật đúng khách. Đã thử thêm điều kiện form lỗi và mất mạng rồi thử lưu lại. |
| Sơ đồ | Có bàn trống/đầy → đổi thẻ/sơ đồ, phóng, ẩn/hiện, lọc, xem ghế và chỉnh. | Bố cục giãn, chi tiết đúng bàn, nhãn nhu cầu khớp. Chạm/chuột/phím và Hủy/Hoàn tác/Lưu có bằng chứng. |
| Bàn tiệc | Có bàn đầy/trống → tìm và mở form, thêm, sắp xếp, thử xóa, Hủy/Hoàn tác. | Bàn có khách bị khóa xóa. Bàn trống được xác nhận trước khi xóa. ID và ghế còn đúng sau lưu. |
| Checklist và Kho tham khảo | Nhiều dòng → tìm nhóm, lọc kết hợp, xóa lọc, bung ghi chú, xem bảng gốc, kéo/nút, nhập ngày sai/đúng, Hủy/Lưu. | Kết quả và quy tắc ngày rõ, bản gốc đọc được, đúng thứ tự sau tải lại. Đã mở đủ 15 bảng từ bản sao workbook hiện có ở 1024×428 và 393×852, mỗi bảng có nhãn riêng và hiện hàng đọc được. Kiểm tra đọc không ghi hoặc xuất ảnh của workbook. |
| Chi phí | Nhiều khoản có trạng thái khác nhau → chuyển Thực tế/Dự kiến, lọc, sửa nhóm/số, hủy và lưu. | Phạm vi tổng được ghi rõ. Đã đối chiếu phép tính trên khoản giả. Từng khoản thật chưa được kiểm. |
| Lịch cưới và chuyến bay | Có mốc nối hạn → sửa 11/07, thử sai ngày, xem trước, Hủy/Hoàn tác/Lưu; mở form chuyến. | SQL giữ giờ/ngày đúng và tính lại mốc liên kết. Chuyến bay giữ nguyên dữ liệu khi Hủy, lưu đúng trường thay đổi. |
| Trung tâm Thiệp | Đang mở → preview desktop/mobile, tìm/lọc, sao chép, sửa bản mẫu/chính thức, nháp và xuất bản. | Clipboard giữ trạng thái gửi. Nháp không lộ. Bản xuất bản chỉ chiếu trường chọn. Xác nhận hủy giữ bản cũ. Mở/đóng thật chưa thực hiện. |
| RSVP & Lời chúc, Quản trị | Người có quyền → chuyển tab, lọc, mở modal khớp, duyệt/hủy/xóa thử. Khách → thử mở tuyến giới hạn. | Danh sách và phản hồi khớp fixture, vai trò bị chặn theo RPC/RLS. Chưa dùng tài khoản Google thử trên hệ thống Supabase thật. |
| Tài khoản và Dữ liệu & Sao lưu | Admin → mở modal, xuất, xem trước, hủy, xác nhận khôi phục. | Đúng dữ liệu và tuyến. Quyền đầy đủ được kiểm bằng fixture. Hủy xác nhận đã được thử. Chặn phiên bản cũ được đối chiếu trong mã, chưa kích hoạt xung đột ở lượt trình duyệt này. |
| Thiệp khách | Mở phong bì, anchor, map, lịch, RSVP, guestbook, phim, album, lightbox, bàn phím/chạm. | Kiểm cụ thể trong `public-invitation-evidence/README.md`. Nút nhạc/phim chạy đủ thời lượng, bàn phím ảo và ứng dụng lịch trên điện thoại thật chưa kiểm. |

Bản review yêu cầu desktop và mobile. Fixture chính chạy ở 1440×900 và 393×852. Checklist và chi phí có thêm 1024×428 và 320×680. Công khai có kiểm giảm chuyển động, tải chậm và zoom với trình duyệt Chromium. Thiết bị vật lý và trình duyệt ngoài Chromium chưa xác nhận.

## Kết quả kiểm thử

- Node đạt 68/68. Ca đối chiếu cache công thức đọc bản workbook có sẵn qua `WEDDING_FORMULA_CACHE`. `git diff --check` đạt.
- Edge fixture đóng gói như Pages chạy 10 tuyến ở desktop 1440×900 và mobile 393×852. Inventory ghi 28 tổ hợp màn hình/trạng thái/viewport. Lượt chạy có tìm/lọc tên, xuất và khôi phục đúng JSON, lưu tọa độ, hủy/hoàn tác, và chọn trường xuất bản từ trình sửa đến thiệp khách.
- PGlite chạy các migration theo thứ tự trên dữ liệu giả. Kiểm phân quyền RPC/RLS, dữ liệu bàn cũ, tọa độ sau lưu, từ chối va chạm, danh sách trường website, bản nháp và bản xuất bản tách biệt, bỏ chọn trường để quay về nội dung website.
- Các bộ kiểm chuyên đề Edge có thêm màn hình thấp, mobile hẹp, chạm giả lập, tải ảnh chậm, ánh xạ Cloud trên thiệp và thời gian ICS. Đã kiểm tra kết nối ADB và không có điện thoại gắn với máy trong phiên này.

## Triển khai và đường lui

- `20261221173000_table_positions.sql` bổ sung tọa độ tùy chọn theo ID bàn và sửa hàm xác thực/chiếu dữ liệu. Dữ liệu cũ dùng bố trí mặc định theo thứ tự. Bản sao JSON giữ tọa độ. Kiểm được việc đọc của khách theo dạng chiếu đã ẩn danh.
- `20261221174000_invitation_website_fields.sql` cho phép `websiteFields` trên bản nháp và ràng buộc khi xuất bản. Nội dung website được giữ nếu bản Cloud cũ thiếu danh sách. Các trường hỗ trợ gồm lời mời, lời cảm ơn và hai phần giới thiệu. Ngày, giờ, địa điểm, ảnh, bản đồ, phim và album tiếp tục lấy từ cấu hình website để giữ lịch, đường chỉ dẫn và tài sản đồng bộ.
- Hai migration chỉ cập nhật hàm và đã chạy trên PostgreSQL cách ly. Trước khi triển khai thật cần chụp bản sao Cloud dữ liệu sơ đồ và ghi nhận phiên bản thiệp đang xuất bản. Khi quay lại frontend cũ, tải JSON có tọa độ trước vì thao tác lưu toàn bộ từ bản cũ có thể bỏ trường mới. Với nội dung website, bỏ chọn các trường đã chọn rồi xuất bản bản chính thức đã duyệt, hoặc quay lại frontend trước khi có tính năng chiếu trường. Nếu cần hoàn nguyên hàm SQL, dùng migration tiến để khôi phục định nghĩa trước đó và giữ bản sao dữ liệu mới.

## Bằng chứng

- `.local-checks/review-evidence` có log Node, Edge, SQL, inventory điều khiển, các ảnh workspace trước/sau, ảnh quản trị thiệp, kết quả mở đủ 15 bảng tham khảo và mẫu hoa ImageGen.
- `.local-checks/seating-review` có ảnh Sơ đồ và Khách mời trước/sau, ảnh bảng chi tiết khi chạm và ảnh tọa độ đã lưu.
- `.local-checks/review-evidence/planner` có ảnh checklist, chi phí, kho tham khảo và các cỡ màn hình trước/sau.
- `.local-checks/schedule-evidence` có ảnh lịch/chuyến bay và bảng kiểm cách ly với trigger PostgreSQL.
- `.local-checks/public-invitation-evidence` có ảnh desktop/mobile trước/sau, so sánh crop, map thật ở cỡ giả lập, tệp ICS thử và bảng kiểm chi tiết.

Đối chiếu map ở [trang liên hệ Pavillon](https://tansonnhatpavillon.com/lien-he) và [thông tin Sảnh Topaz ở tầng 3](https://tansonnhatpavillon.com/thong-tin-sanh/tang-3). Chưa kiểm thực địa hoặc từng tuyến chỉ đường.
