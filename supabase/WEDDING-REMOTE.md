# Trình chiếu đám cưới

## Dùng thư mục Google Drive riêng

1. Trong Google Cloud, bật Google Drive API, tạo tài khoản dịch vụ không có vai trò IAM dự án và tạo khóa JSON cho tài khoản đó.
2. Trong Google Drive, tạo thư mục `Wedding Remote` rồi chia sẻ riêng thư mục cho địa chỉ `client_email` trong JSON với quyền **Người xem**. Đặt ảnh JPEG/PNG/WebP/GIF/HEIC/HEIF và video MP4/WebM trong thư mục này hoặc thư mục con. Với HEIC/HEIF, màn chiếu dùng bản xem trước do Drive tạo với cạnh dài yêu cầu 2.560 px. Nếu ảnh mới tải lên chưa có bản xem trước, chờ Drive xử lý rồi bấm **Làm mới**.
3. Cấu hình Supabase Edge Function Secrets `WEDDING_DRIVE_FOLDER_ID` (phần sau `/folders/` trong URL), `WEDDING_DRIVE_SERVICE_ACCOUNT` (JSON khóa) và `WEDDING_DRIVE_TICKET_SECRET` (chuỗi ngẫu nhiên ít nhất 32 ký tự). Giữ khóa bên ngoài Git và không dán vào chat.
4. Áp dụng migration `20270101000200_wedding_remote_drive.sql`, triển khai Edge Function `wedding-remote-drive` rồi phát hành Pages. Hàm Edge kiểm tra quyền qua RPC vì màn hình nhà hàng dùng liên kết cấp quyền riêng.
5. Trong Wedding Remote, mở **Thư viện → Chọn từ Google Drive**, chọn tệp và thêm vào thư viện. Sau đó chọn màn hình và phát như với tệp tải trực tiếp. Gỡ mục khỏi Wedding Remote không xóa tệp gốc.

Hàm Edge chuyển tiếp nội dung Drive theo khoảng byte để trình duyệt có thể tua. URL xem có hiệu lực 15 phút cộng hai lần thời lượng video. Ảnh nhỏ trong thư viện lấy từ hình xem trước của Google. Khi sửa hàm Edge cần triển khai lại; với bản hàm cũ, trang vẫn chạy nhưng phải đọc cả tệp để tạo ảnh nhỏ và video Drive không có hình đại diện. Hãy dùng **Tải trước** và kiểm tra trạng thái trên thiết bị thật trước các cảnh cần phát đúng giờ. Tệp Drive tải trước được giữ trong tab (tối đa 600 MiB mỗi màn hình). Video lớn cần được kiểm tra với mạng và giới hạn thực tế của Edge Function trước ngày sử dụng.

## Chuẩn bị phát hành

1. Sao lưu cơ sở dữ liệu theo quy trình của dự án. Áp dụng các migration theo thứ tự, bao gồm `20270101000100_wedding_remote.sql` và `20270101000300_wedding_remote_reissue.sql` (kiểm tra và cấp lại link). Migration phụ thuộc hàm kiểm tra quản trị của album prewedding. Kiểm tra bảng `public.wedding_remote_signal` thuộc publication `supabase_realtime`.
2. Kiểm tra bucket riêng tư `wedding-remote`. Giới hạn mỗi tệp là 50 MiB hoặc mức thấp hơn nếu cấu hình dự án giới hạn. Dùng video và âm thanh tương thích trình duyệt máy chiếu.
3. Đóng gói website bằng quy trình Pages của repo. Trang `remote.html` dùng chung cấu hình Supabase và phiên quản trị trong tab đang đăng nhập. Bản local có cấu hình trống sẽ không kết nối.
4. Chạy kiểm thử SQL từ thư mục gốc với `node supabase/wedding-remote.check.cjs`. Cần gói `@electric-sql/pglite`, có thể đặt WEDDING_PGLITE trỏ vào đường dẫn tuyệt đối của gói. Kiểm thử dựng cơ sở dữ liệu trong bộ nhớ.

## Tổng duyệt

1. Đăng nhập quản trị, chọn **Cài đặt và quản lý → Điều khiển trình chiếu** trong cùng tab. Lần đầu, thư viện được tạo từ các album trong thiệp. Các lần sửa thiệp sau đó không tự ghi đè thư viện.
2. Trong **Thư viện**, chuẩn bị album, nhạc, video và đánh dấu ảnh chờ. Đổi nội dung đang phát trước khi xóa tệp đang được dùng, kể cả tệp nằm trong danh sách hoặc cảnh quay lại.
3. Trong **Link màn chiếu**, tạo một liên kết cho mỗi đầu ra hình ảnh độc lập. Máy đầu tiên được chọn phát âm thanh mặc định. Dùng **Lưu** sau khi đổi tên, nhóm hoặc quyền âm thanh. Nếu các LED dùng bộ chia HDMI, chỉ cần một liên kết cho máy xuất hình chung.
4. Mở liên kết riêng trên máy trình chiếu. Chọn **Bắt đầu trình chiếu**. Kiểm tra fullscreen, loa và đường tiếng tới mixer. Nếu tải lại trang, nhấn bắt đầu lại để cấp quyền trình duyệt. Khi có cảnh báo chặn phát, nhấn vào màn hình.
5. Trong **Điều khiển**, chọn máy hoặc nhóm. Khu vực xem trước lấy trạng thái máy đầu tiên đã chọn. Lệnh thay đổi một kênh sẽ áp dụng nội dung kênh đó cho mọi máy đã chọn. Các máy ngoài lựa chọn giữ nguyên. Với nhiều playlist khác nhau, hãy chọn từng máy để tua hoặc chỉnh âm lượng riêng.
6. Trong **Điều khiển**, chọn màn hình rồi mở **Tùy chọn → Tải trước**. Tiến độ và lỗi hiện ngay trên thẻ của từng máy. Giữ tab mở vì tệp tải trước được giữ trong phiên của trang. Thực hiện lại sau khi thêm media. Đảm bảo máy đủ bộ nhớ, tắt chế độ ngủ và thông báo hệ thống.
7. Chạy thử slide cùng nhạc, giảm nhạc cho MC, chọn ảnh tĩnh, phát video có tiếng rồi kiểm tra nhạc tự tiếp tục. Thử màn đen và dừng tất cả. Thử rút mạng rồi kết nối lại. Chạy đủ thời lượng tiệc trên cấu hình thực tế.

## Chọn nội dung

- **Một ảnh** giữ nguyên ảnh bạn chọn cho tới khi nhận lệnh khác. Bấm **Chiếu ảnh** để bắt đầu.
- **Nhiều ảnh** cần ít nhất hai ảnh. Chạm theo thứ tự muốn chiếu hoặc chọn cả nhóm đang lọc. Mở **Đã chọn** để kiểm tra và bỏ từng mục, kể cả khi đổi album. Mặc định mỗi ảnh hiện 5 giây. Đổi thời gian hoặc xáo trộn trong **Cách chiếu**.
- **Video** phát một tệp hoặc phát lần lượt các tệp đã chọn rồi giữ khung cuối. Với một video, có thể đổi cách kết thúc trong **Cách chiếu**.
- **Nhạc nền** phát danh sách đang xem từ bài được chọn. **Xem trước** chỉ phát thử mục đang chọn tại máy điều khiển.

## Lấy lại link

Trong **Link màn chiếu**, chọn **Xem link** bên cạnh tên thiết bị rồi **Sao chép**. Link đã cấp được giữ trong phiên của tab quản trị, kể cả khi tải lại trang. Đóng tab hoặc đăng xuất sẽ mất bản lưu này. Máy chủ chỉ lưu mã băm và kiểm tra hiệu lực khi xem lại.

Nếu không còn bản lưu, trên máy chiếu đang mở hãy di chuột để hiện **Sao chép link**, hoặc dùng **Sao chép link màn chiếu** trước khi bắt đầu. Nếu mất cả hai, chọn **Cấp lại link** trên đúng thiết bị rồi xác nhận. Máy đang dùng link cũ sẽ bị ngắt khi kết nối lại. Mở link mới và nhấn **Bắt đầu trình chiếu**. Thiết bị giữ nguyên tên, nhóm, quyền âm thanh và trạng thái phát.

## Tốc độ và chất lượng

- Ảnh, nhạc kế tiếp được tải và giải mã sẵn. Ảnh và nhạc trong danh sách đang phát tự tải dần, tối đa 40 mục. Video kế tiếp mở trước khi video hiện tại còn 20 giây.
- Video trong kho riêng phát ngay khi đang tải nhờ `remote-sw.js`, chỉ có phạm vi trang `remote.html`. Nếu trình duyệt không hỗ trợ, trang tự tải cả tệp rồi phát.
- Video và nhạc chờ tệp sẵn sàng rồi mới tính giờ, nên không mất đoạn đầu. Nhiều màn hình có tốc độ mạng khác nhau có thể lệch nhau đúng bằng thời gian chờ đó. Muốn các màn khớp nhau, hãy **Tải trước** trên mọi máy.
- Ảnh JPEG/PNG tải lên lớn hơn 4K hoặc từ 4 MB được thu về tối đa 3840 px. Ảnh album có bản 2160 px trong `assets/photos/thiep-cuoi/trinh-chieu/` dùng riêng cho màn hình lớn.

## Phím tắt của người điều khiển

Phím cách tạm dừng, ← → hoặc PageUp/PageDown chuyển mục, B bật màn đen rồi hiện lại. Chỉ nút chiếu hoặc phát mới gửi các mục vừa chọn lên màn hình. Bút trình chiếu cắm vào máy điều khiển dùng được các phím này.

## Quyền và dự phòng

- Liên kết là thông tin cấp quyền. Chỉ gửi riêng cho người phụ trách. Màn hình nhận lệnh và có thể tải nội dung trình chiếu. Người điều khiển có thể điều khiển các màn hình và xem thư viện. Chỉ quản trị viên quản lý tệp và cấp quyền. Thu hồi từng liên kết sau tiệc. Liên kết có hiệu lực đến lúc bị thu hồi, kể cả sau khi tắt máy.
- Nếu phiên quản trị hết hạn, đăng nhập lại từ trang chủ. Chuẩn bị một liên kết **Người điều khiển** trên điện thoại dự phòng. Khi hai máy gửi lệnh dựa trên cùng phiên bản, máy gửi sau cần kiểm tra trạng thái mới trước khi thử lại.
- Trình chiếu tiếp tục theo đồng hồ thiết bị khi mất mạng. Dùng phím cách để giữ hình, M để tắt tiếng, F để bật hoặc tắt toàn màn hình. Khi ngoại tuyến, dùng ← và → để chuyển mục đã tải. Kết nối lại sẽ đưa máy về trạng thái lưu trên máy chủ. Không tải lại trang khi mất mạng.
- Realtime báo có thay đổi. Trang cũng kiểm tra định kỳ để phục hồi nếu WebSocket gián đoạn. Các màn hình không đồng bộ chính xác từng khung hình. Giữ bản sao media trên máy kỹ thuật để dự phòng nếu trình duyệt phải khởi động lại khi mất mạng.
