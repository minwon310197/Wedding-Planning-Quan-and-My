# Vận hành Wedding Planning trên Supabase

**Quy trình production hiện hành** nằm trong [RELEASE.md](./RELEASE.md). Hướng dẫn project thử bên dưới chỉ áp dụng cho môi trường riêng. Gói mặc định không chứa cấu hình kết nối.

## Bàn bổ sung

[Migration 20261221153000](./migrations/20261221153000_additional_tables.sql) cập nhật hợp đồng RPC để thêm bàn từ mã 26 trở lên, giữ đủ các bàn 01–25 và sức chứa 10 ghế mỗi bàn. Xóa bàn bổ sung cần quyền sửa bàn và bàn phải trống. Hãy chuyển khách sang bàn khác trước nếu bàn còn khách. Thứ tự bàn có thể thay đổi độc lập với mã bàn và số ghế đã xếp.

Phát hành frontend hỗ trợ hợp đồng mới trước khi áp dụng migration. Frontend chỉ hiện nút thêm/xóa khi `wedding_access` trả `additional_tables: true`. Migration thay thân hàm trong một giao dịch và kiểm tra các kế hoạch sẵn có trước khi áp dụng. So sánh phiên bản và nội dung các kế hoạch trước/sau trên cơ sở dữ liệu đích.

[Migration 20261221163000](./migrations/20261221163000_flexible_tables.sql) cho phép xóa mọi bàn trống, kể cả bàn 01–25, và hỗ trợ sơ đồ trống. Quyền sửa bàn, giới hạn 10 ghế và bảo vệ bàn đang có khách vẫn áp dụng. Phát hành frontend nhận `flexible_tables: true` trước khi bật hợp đồng này trong Supabase.

## Phạm vi và quyền

- Phiên bản 003–005 dùng một kế hoạch chung, chọn bằng UID chủ đã xác minh. Xem [quyền, bootstrap và quy trình chuyển đổi](./ACCESS.md) trước khi áp dụng.
- Không cấp SELECT hoặc quyền ghi trực tiếp cho client. RPC đọc và ghi kiểm tra vai trò trên máy chủ. Quản trị viên database vẫn có quyền quản trị.
- Trong lúc chuyển hướng Google, mã kiểm chứng PKCE chỉ dùng một lần được giữ tạm trong tab. Sau đăng nhập, chỉ access token ngắn hạn được giữ trong sessionStorage, theo URL dự án, để tải lại cùng tab. Không giữ refresh token. Nếu không hỗ trợ sessionStorage, phải đăng nhập lại khi tải lại. Dùng origin riêng và trình duyệt riêng vì script cùng origin có thể tiếp cận phiên. Đăng xuất trước khi rời thiết bị dùng chung.
- Trang không ghi kế hoạch vào storage, không có chế độ sửa ngoại tuyến. JSON do người dùng tải xuống không mã hóa. Phiên hết hạn cần đăng nhập lại. Tải lại tab có phiên hợp lệ tự xác minh tài khoản rồi đọc kế hoạch. Không có cập nhật Realtime. Tải lại từ Supabase để xem thay đổi từ thiết bị khác.
- Các bản trước được lưu trong wedding_plan_history, gồm cả dữ liệu khách đã xóa khỏi bản hiện tại. Khóa ngoại chặn xóa chủ đã bootstrap. Các tài khoản cũ khác vẫn có khóa ngoại xóa liên đới. Xác định thời hạn lưu và chính sách sao lưu riêng trước khi vận hành.

## Trước khi chuyển dữ liệu

1. Kho cũ từng công khai guests.js. RLS không thể bảo vệ file tĩnh, lịch sử Git hay bản đã sao chép. Cần xử lý quyền truy cập kho, bản phát hành cũ, cache và lịch sử Git theo quyết định riêng của chủ dữ liệu. Không phục vụ thư mục gốc, không đưa file thật vào commit. Chuyển sang gói Pages riêng không làm biến mất bản cũ trong Git.
2. Trước khi thay website cũ, ngừng sửa tạm thời. Xuất JSON từ từng trình duyệt, từng thiết bị và URL cũ. Giữ các bản gốc độc lập ngoài Git, đánh dấu nguồn và thời gian. Giữ cả guests.js ban đầu để đối chiếu. Đổi origin có thể khiến bản mới không đọc được khóa cũ. Không xóa storage hay tệp nguồn.
3. Xác định tài khoản chủ và bản gốc chung của từng nhánh thay đổi. Không trộn bản thử nghiệm với bản thật. Kiểm tra danh sách và số ghế từng bàn trước, sau khi chuyển.

## Chuẩn bị project thử nghiệm

1. Tạo project thử riêng, cấu hình Google theo hướng dẫn bên dưới và tắt đăng nhập ẩn danh trong Auth. Khách dùng khóa công khai để xem mà không tạo phiên Auth.
2. Dùng SQL Editor trên project thử, áp dụng theo thứ tự [001](./migrations/202612190001_wedding.sql), [002](./migrations/202612190002_wedding_history.sql). Tiếp theo áp dụng 003 đến 005 theo ACCESS.md. Không chạy lại migration đã áp dụng. Giữ chủ hàm đặc quyền là vai trò quản trị tin cậy. Data API phải cho phép public, không thêm wedding_private vào exposed schemas. Các quyền thành viên yêu cầu JWT có is_anonymous=false. Khách có thể xem các trang của viewer bằng khóa công khai.
3. Sau 005 chạy access-check.sql duy nhất trên database thử dùng một lần, trước khi bootstrap. check.sql cũ chỉ phù hợp trước 003. Cả hai đều có ghi dữ liệu thử, không chạy trên production.
4. Cấu hình ../supabase-config.js với URL https://PROJECT_REF.supabase.co không có dấu / cuối và publishableKey dạng sb_publishable_… Chỉ dùng khóa công khai. Không nhập mật khẩu, secret hoặc khóa quản trị. Thu hẹp connect-src trong index.html từ https://*.supabase.co về đúng origin trước khi phát hành.
5. Chạy node test.cjs, node sync.test.cjs và node --test migration.test.cjs cloud.test.cjs oauth.test.cjs access.test.cjs. Thử bằng dữ liệu giả qua HTTPS hoặc localhost sau khi cấu hình. Kiểm tra chế độ khách, Google, tải lại tab, đổi ghế, xuất JSON, mất mạng, hai thiết bị ghi cùng phiên bản, lịch sử và đăng xuất. Chỉ sau khi đạt mới áp dụng migration và cấu hình cho project đích.

## Phát hành Pages khi được phép

Chạy node package-pages.cjs --release với các biến công khai theo RELEASE.md để tạo một thư mục mới trong .local-checks. Chỉ phát hành nội dung thư mục pages-* vừa được lệnh in ra qua GitHub Actions Pages artifact. Kiểm tra danh sách tệp trước khi xuất bản. Không dùng chế độ phát hành từ gốc nhánh. Cần quyền quản trị Pages để chuyển nguồn, quyền chạy Actions và phê duyệt môi trường nếu có. Không đưa token quản trị vào mã. Cấu hình trống sẽ khóa giao diện. Sau khi chuyển, kiểm tra URL guests.js cũ không còn trả nội dung danh sách và kiểm tra quyền truy cập kho độc lập.

## Nhập một lần sau khi đăng nhập

1. Trong Dữ liệu, chọn bản sao JSON, tệp guests.js gốc hoặc một khóa cũ ở cùng origin. qm-public-v1 thường là bản Pages, qm-private-v1 là bản riêng, qm-wedding-v1 là bản đời trước có thể chứa dữ liệu giả. Chỉ khi người dùng chọn xem trước hoặc xuất khóa, ứng dụng mới đọc khóa đó. Không thực thi JavaScript của tệp nhập.
2. Với cloud trống, có thể nhập bản gốc làm v1 rồi nhập bản đã sửa. Khi cloud có dữ liệu, để gộp hãy chọn bản đã sửa và thêm bản gốc chung ở ô cuối. Nếu bỏ trống ô gốc, thao tác xác nhận sẽ thay toàn bộ kế hoạch. Kiểm tra đúng tài khoản, số khách, ghi chú, bàn, ghế và các dòng bị xóa. Giữ JSON trước khi xác nhận. Mỗi lần ghi thành công tăng một phiên bản.
3. Với nhiều thiết bị, gộp lần lượt theo đúng tổ tiên chung. So khớp khách bằng mã và bàn bằng số. Đổi mã tương đương xóa và thêm. Nếu hai bên sửa khác trường, giữ cả hai. Nếu cùng sửa trái ngược, xóa đối lập với sửa, đổi vị trí khác nhau hoặc trùng ghế, ứng dụng chặn nhập. Đối chiếu thủ công trên bản sao riêng, không ghi đè nguồn. Không dùng một bản gốc phỏng đoán.
4. Sau khi nhập, tải lại từ Supabase trên hai thiết bị, xuất JSON đối chiếu với nguồn đã duyệt. Bản chỉ có số bàn được cấp ghế trống theo thứ tự. Kiểm tra trước khi xác nhận. Không tự động chuyển bất cứ dữ liệu nào khi đăng nhập.

## Khi có sự cố

- Khi mất mạng hoặc xung đột, giữ nguyên tab và tải bản nháp cùng bản gốc trước sửa. Nếu hết phiên, cho phép cửa sổ bật lên và đăng nhập lại bằng Google với đúng tài khoản. Bản nháp chỉ nằm trong bộ nhớ của tab ban đầu.
- Tải lại từ Supabase. Nếu server đã lưu đúng bản nháp, ứng dụng xác nhận thành công. Nếu phiên bản chưa đổi, có thể chủ động thử lại. Nếu đã đổi, xuất bản cloud, giữ các bản sao rồi bỏ bản nháp trong bộ nhớ và dùng luồng gộp ba bản. Không có ghi đè tự động.
- Muốn phục hồi phiên bản trước, quản trị viên database cần đối chiếu owner_id và version trong wedding_plan_history. Client không còn được đọc lịch sử trực tiếp. Xuất riêng đối tượng payload thành JSON rồi nhập qua xem trước để tạo phiên bản mới. Chưa có màn hình duyệt lịch sử. SQL và ứng dụng kiểm tra dữ liệu khi ghi.

Tham khảo [khóa công khai](https://supabase.com/docs/guides/api/api-keys), [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security) và [phiên ẩn danh](https://supabase.com/docs/guides/auth/auth-anonymous/access-control).

## Google qua Supabase Auth

Thiết lập sau khi được phê duyệt. Không cần thư viện hoặc thông tin đăng nhập của Japanese Learning. Tạo cấu hình riêng cho Wedding Planning để tránh cấp quyền sang ứng dụng khác.

1. Quản trị Google Cloud chọn project dành cho ứng dụng, cấu hình màn hình đồng ý Google Auth Platform và người dùng thử nếu ứng dụng ở chế độ Testing. Chỉ dùng openid, email và profile. Tạo OAuth client loại Web application. Authorized JavaScript origins nếu cần là https://minwon310197.github.io (không kèm đường dẫn) và origin localhost thử nghiệm. Trong Authorized redirect URIs nhập chính xác Callback URL do Supabase Google provider hiển thị, thường là https://PROJECT_REF.supabase.co/auth/v1/callback.
2. Quản trị Supabase vào Authentication → Providers → Google, bật Google và nhập Client ID cùng Client Secret tại đó. Không đưa hai giá trị này vào mã trang, tệp phát hành hay Git. Giữ xác minh email và kiểm tra bảo mật mặc định. Nếu tắt đăng ký, tạo trước người dùng được phép và kiểm tra Google có gắn đúng UID dự kiến trên project thử. Không mở đăng ký công khai chỉ để xử lý lỗi đăng nhập.
3. Trong Authentication → URL Configuration đặt Site URL và thêm chính xác các URL quay về ứng dụng vào Redirect URLs. Với cấu trúc hiện tại dùng https://minwon310197.github.io/Wedding-Planning-Quan-and-My/ và https://minwon310197.github.io/Wedding-Planning-Quan-and-My/index.html nếu mở trực tiếp. Thêm http://localhost:8181/ hoặc đường dẫn thực tế của máy thử. Không dùng wildcard toàn miền GitHub Pages. Không dùng file:// cho OAuth.
4. Chỉ điền URL dự án Supabase và publishable key trong supabase-config.js. Không dùng khóa đặc quyền. Cấu hình CSP đúng origin như hướng dẫn trên. Không cần thêm Google vào connect-src vì trình duyệt chuyển trang qua Supabase.
5. Đăng nhập bằng Google trong cùng tab. Trang giữ origin và pathname, bỏ query và hash khi tạo URL quay về. Mã PKCE một lần hết hạn cục bộ sau 10 phút. Khi quay về, trang dọn mã khỏi URL, đổi mã với Supabase và kiểm tra /auth/v1/user rồi mới đọc dữ liệu. Hủy hoặc sai tab thì đăng nhập lại. Ứng dụng không lưu token của Google.
6. Thử hai tài khoản trên project thử. Kiểm tra đăng xuất, quay lại, tải lại, sai tab và phiên hết hạn. Xác nhận UID của chủ khớp tài khoản Google trước khi nhập dữ liệu. Không tự gộp theo email.

Tham khảo [Google với Supabase](https://supabase.com/docs/guides/auth/social-login/auth-google), [URL chuyển hướng](https://supabase.com/docs/guides/auth/redirect-urls) và [PKCE](https://supabase.com/docs/guides/auth/sessions/pkce-flow).
