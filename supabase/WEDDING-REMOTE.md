# Trình chiếu đám cưới

## Dùng thư mục Google Drive riêng

1. Trong Google Cloud, bật Google Drive API, tạo tài khoản dịch vụ không có vai trò IAM dự án và tạo khóa JSON cho tài khoản đó.
2. Trong Google Drive, tạo thư mục `Wedding Remote` rồi chia sẻ riêng thư mục cho địa chỉ `client_email` trong JSON với quyền **Người xem**. Đặt ảnh JPEG/PNG/WebP/GIF/HEIC/HEIF và video MP4/WebM trong thư mục này hoặc thư mục con. Với HEIC/HEIF, màn chiếu dùng bản xem trước do Drive tạo với cạnh dài yêu cầu 2.560 px. Nếu ảnh mới tải lên chưa có bản xem trước, chờ Drive xử lý rồi bấm **Làm mới**.
3. Cấu hình Supabase Edge Function Secrets `WEDDING_DRIVE_FOLDER_ID` (phần sau `/folders/` trong URL), `WEDDING_DRIVE_SERVICE_ACCOUNT` (JSON khóa) và `WEDDING_DRIVE_TICKET_SECRET` (chuỗi ngẫu nhiên ít nhất 32 ký tự). Giữ khóa bên ngoài Git và không dán vào chat.
4. Áp dụng migration `20270101000200_wedding_remote_drive.sql`, triển khai Edge Function `wedding-remote-drive` rồi phát hành Pages. Hàm Edge kiểm tra quyền qua RPC vì màn hình nhà hàng dùng liên kết cấp quyền riêng.
5. Trong Wedding Remote, mở **Thư viện → Chọn từ Google Drive**, chọn tệp và thêm vào thư viện. Sau đó chọn màn hình và phát như với tệp tải trực tiếp. Gỡ mục khỏi Wedding Remote không xóa tệp gốc.

### Phát video trực tiếp từ Google Drive

Với video được chia sẻ cho **Bất kỳ ai có đường liên kết** và cho phép tải, máy nhà hàng chỉ cần mở link màn chiếu và bấm **Bắt đầu trình chiếu**. Không cần đăng nhập Google. Để tải trước, chọn nơi lưu trên máy rồi gửi lệnh **Tải trước** từ bộ điều khiển. Thư mục `Presentation` chỉ nên chứa những tệp có thể chia sẻ ra ngoài. Thu hồi link máy chiếu không thu hồi quyền chia sẻ Drive.

Đặt `WEDDING_DRIVE_BROWSER_KEY` trong cấu hình Supabase Edge Functions. Chỉ sử dụng khóa trình duyệt không gắn tài khoản dịch vụ, giới hạn Google Drive API và HTTP referrer `https://minwon310197.github.io/*`. Trình duyệt gửi nguồn website đến Google khi tải video công khai. Máy khách có thể thấy khóa này. Không dùng khóa không giới hạn, không lưu khóa vào Git, thư viện hay trạng thái trình chiếu. Nếu đổi tên miền, cập nhật giới hạn website trước khi sử dụng. Hàm Edge chỉ trả khóa sau khi kiểm tra quyền phát video trong thư viện. Google kiểm tra quyền thực tế khi máy nhận đọc tệp. Nếu bị từ chối, hãy kiểm tra quyền tải, hạn mức và cài đặt chặn referrer.

Với video riêng tư, mở **Video Drive và lưu ngoại tuyến → Kết nối Google Drive cho tệp riêng tư** trên từng máy cần phát hoặc xem trước. Nếu đã kết nối, tài khoản đó được dùng đến khi ngắt kết nối. Máy chỉ gửi lệnh không cần đăng nhập Drive. Tránh đăng nhập tài khoản cá nhân trên máy nhà hàng.

Đăng nhập dùng Google OAuth qua Supabase Auth và PKCE, với địa chỉ trả về là thư mục gốc của website. Giữ địa chỉ này trong danh sách chuyển hướng của Supabase. Riêng lần kết nối Drive yêu cầu thêm quyền `https://www.googleapis.com/auth/drive.readonly` (đọc mọi tệp Drive mà tài khoản có thể truy cập). Kiểm tra API Drive, màn hình đồng ý, phạm vi và tài khoản thử nghiệm trong Google Cloud của **ứng dụng OAuth**. Người dùng có thể cần được thêm vào danh sách thử nghiệm hoặc ứng dụng phải được Google xác minh. Cho phép cửa sổ bật lên. Mã truy cập Google chỉ giữ trong bộ nhớ tab và cần kết nối lại khi hết hạn hoặc tải lại trang nếu còn cần tải video riêng tư.

Thứ tự phát là bản đã lưu trên máy, sau đó video trực tiếp từ Google qua yêu cầu từng khoảng byte. Khi không dùng được Service Worker, trang có thể phải tải trọn video trước khi phát. Máy chủ vẫn xác minh quyền thư viện và vị trí tệp. Ảnh, HEIC, hình thu nhỏ, dữ liệu điều khiển và tệp tải lên Supabase vẫn theo đường truyền cũ. Chỉ khi chủ động đánh dấu **Dùng Supabase thay cho Drive** thì video Drive mới đi qua máy chủ. Lựa chọn dự phòng chỉ áp dụng trong tab hiện tại.

### Lưu ngoại tuyến trên máy chiếu

1. Mở link máy chiếu và chọn nơi lưu trước khi bấm **Bắt đầu trình chiếu**. **Trình duyệt** sử dụng OPFS theo hạn mức của trang. **Chọn thư mục** tạo thư mục con riêng trên ổ đĩa do bạn chọn (trình duyệt hỗ trợ File System Access, ví dụ Chrome máy tính). **Chỉ phiên này** giữ cách tải tạm trước đây, tối đa 600 MiB cho Drive.
2. Trên máy điều khiển, chọn màn hình và bấm **Tùy chọn → Tải trước**. Kiểm tra số tệp, dung lượng và lỗi tại máy chiếu. Nếu cần, bấm **Cấp lại quyền thư mục** hoặc **Tải phần còn thiếu**. Khi thay đổi thư viện, gửi lại lệnh tải trước. Nếu thay thế nội dung ngay trong cùng một tệp Drive, xóa bản cũ và nhập lại để cập nhật thông tin.
3. Giữ tab hoạt động khi mất mạng. Trang cần mạng lúc mở để tải ứng dụng, xác minh quyền và lấy trạng thái. Sau đó các mục đã lưu có thể phát khi mất mạng. Cần kết nối để gửi lệnh từ xa. Không tải lại trang khi đang mất mạng.
4. Bấm **Xóa bản ngoại tuyến** tại nơi lưu đã chọn để dọn dữ liệu của màn hình đó. Nếu đã dùng nhiều nơi lưu, thực hiện từng nơi. Dọn trước khi thu hồi link. Trình duyệt có thể tự thu hồi dung lượng và việc thu hồi link không xóa các bản sao trên ổ đĩa.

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
6. Trong **Điều khiển**, chọn màn hình rồi mở **Tùy chọn → Tải trước**. Tiến độ và lỗi hiện ngay trên thẻ của từng máy. Giữ tab mở trong suốt buổi tiệc. Thực hiện lại sau khi thêm media. Đảm bảo máy đủ bộ nhớ, tắt chế độ ngủ và thông báo hệ thống.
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
