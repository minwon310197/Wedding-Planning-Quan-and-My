# Một kế hoạch chung và quyền theo trang

## Quyền hiện hành sau migration 20261224000100

Khách chưa đăng nhập và tài khoản viewer không có quyền mở kế hoạch. Ràng buộc role_pages_viewer_private buộc danh sách quyền này luôn rỗng, kể cả khi dùng giao diện cũ. Thiệp đã công bố, lời chúc đã duyệt và chức năng gửi phản hồi có cơ chế riêng. Chỉ cấp vai trò Người chỉnh sửa hoặc Quản trị viên cho tài khoản tin cậy.

## Lịch sử quyền ở migration 20261221150000

**Phân quyền** dùng cùng danh sách quyền cho Khách mời và Người chỉnh sửa. Quyền của Khách mời áp dụng cho cả phiên chưa đăng nhập và tài khoản Google có vai trò Khách mời. Tài khoản đã đăng nhập bị khóa vẫn bị từ chối. Vai trò Quản trị viên có toàn bộ quyền và tài khoản chủ gốc được bảo vệ khỏi các thay đổi thành viên.

Bốn quyền trang điều khiển các mục Tổng quan, Danh sách khách mời, Sơ đồ bàn tiệc và Danh sách bàn tiệc. Quyền sửa từng mục cần quyền mở trang tương ứng. Quyền xem thông tin gốc mở tên và ghi chú trong những trang được cấp. Quyền toàn bộ kế hoạch cho phép đọc, ghi, nhập và sao lưu toàn bộ kế hoạch. Sổ kế hoạch, quản lý thiệp, quản lý phản hồi và quản trị quyền truy cập có các quyền riêng.

Migration giữ lựa chọn trang đã lưu và chuyển thao tác sửa hiện có của Người chỉnh sửa sang các quyền tương ứng. Khi bật quyền quản trị cho Khách mời, mỗi người truy cập có thể xem danh sách tài khoản và thay đổi vai trò của tài khoản khác, kể cả cấp vai trò Quản trị viên. Tắt quyền theo vai trò chỉ thu hồi quyền được cấp qua vai trò đó.

## Phạm vi trước migration 20261221150000

Từ migration 007, **Kế hoạch → Sổ kế hoạch cưới** chỉ hiển thị cho admin. RPC `wedding_workbook()` kiểm tra quyền `full` trước khi đọc bảng riêng `wedding_private.workbook`. Sổ không nằm trong dữ liệu khách, bản sao lưu khách, thiệp công khai hay danh sách trang có thể cấp quyền.

Từ migration 009, ngày đính hôn ở B1 của Bảng chi tiêu và ngày dương lịch ở các dòng 5, 6, 7 của Lịch cưới là các mốc tính hạn. Dòng 7 tự lùi ba tháng lịch từ lễ nhà gái. Nhập ngày chụp cụ thể để cố định, xóa ngày và lưu để tính lại. Ngày âm lịch do admin đối chiếu riêng.

Supabase cập nhật hạn trong cùng giao dịch ghi sổ. Các việc chung theo lễ sớm hơn, sau cưới theo lễ muộn hơn. Đổi trực tiếp hạn của việc có quy tắc sẽ chuyển hạn sang thủ công. Admin có thể chọn tính lại khi sửa việc. Với việc chưa có quy tắc, chọn giai đoạn, nhập hạn đầy đủ DD/MM/YYYY và bật tính tự động để giữ khoảng cách theo số ngày. Sau thay đổi lịch, các phiên cũ cần tải lại sổ trước khi tiếp tục ghi.

Từ migration 008, admin dùng wedding_workbook_editable để đọc dữ liệu kèm phiên bản và wedding_workbook_save để thêm, sửa, xóa dòng cùng ghi chú. Nếu phiên bản đã thay đổi, máy chủ từ chối ghi đè. Sổ độc lập với tệp Excel sau lần nhập đầu tiên. Bốn bảng đầu là kế hoạch chính, các bảng sau là tài liệu tham khảo. Số dòng giữ theo Excel để tra cứu ghi chú. Khi lưu, website tính lại chi phí, số còn lại và các tổng liên quan trong cùng phiên bản của sổ. Dòng chi mới có mã lớn hơn dòng cuối của Excel, giai đoạn lưu ở ô đầu tiên. Để trống số đã trả khi chưa rõ. Nếu cả thực tế và đã trả đều là số thì số còn lại bằng phần chênh lệch dương hoặc 0. Các hạn thanh toán và ghi chú riêng vẫn được giữ nguyên. Khi nhập lại, hãy lưu tệp sau khi tính toán, dùng `python supabase/export_workbook.py "đường dẫn tệp.xlsx"` với openpyxl và chuyển hướng đầu ra vào tệp riêng trong `.private/`. Kiểm tra thứ tự bảng, ghi chú và số tổng trước khi nhập lại bằng wedding_workbook_save với phiên bản đã đối chiếu. Không đưa JSON vào migration hoặc gói Pages.

Trang chủ dùng wedding_access, không tải kế hoạch hoặc danh sách người dùng. Bốn trang thật là overview, guests, seating và tables. Một mục bị khóa chỉ hiện tên. Sau migration 006, Thiệp cưới online dùng quyền độc lập mặc định bật. Xem [quy trình phát hành thiệp](INVITATION.md). Lối tắt trạng thái thiệp và RSVP mở bộ lọc trong Khách mời. Tài khoản mở hộp thoại kết nối. Chỉ admin có thể mở Quản trị hoặc Nhập và sao lưu.

| Trang | Dữ liệu viewer được phép xem | Dữ liệu và thao tác bổ sung của maintainer |
| --- | --- | --- |
| Tổng quan | Tổng số và thống kê theo nhóm nhãn định trước, nhãn khác gộp vào Khác | Chỉ xem vì đây là số liệu tính toán |
| Khách mời | Mã và tên thay thế theo thứ tự, các nhóm và trạng thái chuẩn, vị trí ngồi | Xem thông tin gốc, thêm khách chưa xếp, sửa thông tin, xóa khách chưa xếp |
| Sơ đồ bàn tiệc | Mã và tên thay thế theo thứ tự, bàn, ghế và thông tin bố cục | Xem chi tiết được chiếu cho sơ đồ, thay số bàn và ghế của khách hiện có |
| Bàn tiệc | Số bàn, sức chứa, số ghế đã dùng, loại bàn và bên gia đình theo nhãn chuẩn | Xem ghi chú và chi tiết bàn, sửa thông tin bàn; mỗi bàn cố định 10 ghế |

Khách chưa đăng nhập dùng cùng bộ quyền xem theo trang với viewer. Sau khi xác minh tài khoản và mở app, người mới được ghi nhận là viewer hoạt động để admin có thể chỉnh vai trò. Cài mới mặc định mở Tổng quan cho viewer sau khi bootstrap và để quyền maintainer trống. Khi áp dụng 005 cho hệ thống đã bootstrap, cấu hình quyền trang hiện có được giữ lại. Bỏ tất cả các trang của viewer để dừng lượt đọc dành cho khách và viewer. Viewer chỉ nhận dữ liệu đã lược thông tin nhận dạng. Tên, mã, tuổi, nhu cầu, nội dung ghi chú và nhãn do người dùng nhập được thay thế hoặc lược bỏ.

Ứng dụng đăng nhập bằng Google và xét quyền theo UID. Khách chưa đăng nhập gọi được hai RPC đọc wedding_access và wedding_read bằng khóa công khai. Người đang đăng nhập vẫn chịu trạng thái khóa thành viên và điều kiện tài khoản đã xác minh. Quyền ghi và quyền quản trị vẫn yêu cầu phiên đăng nhập đủ điều kiện.

Admin được đọc và thay toàn bộ kế hoạch, cấp trang cho hai vai trò, chỉnh vai trò và khóa/mở thành viên thông thường. Dashboard chỉ cung cấp UID, email, vai trò, trạng thái và dấu chủ gốc của thành viên đã mở ứng dụng. Mọi admin đang hoạt động đều có thể cấp, hạ quyền, khóa hoặc mở lại admin khác trừ chủ gốc. Admin là vai trò cao nhất. Cờ chủ gốc bảo vệ UID chủ kế hoạch, không phải một vai trò thứ tư. Chỉ chủ gốc mở được luồng đọc khóa local cũ. Không thể tự sửa quyền hay sửa chủ gốc. Không có quyền cá nhân theo từng trang. Khóa tài khoản trong ứng dụng không xóa tài khoản Auth.

## Quy trình chuyển đổi sau khi được phép

1. Giữ nguyên 001 và 002 đã áp dụng. Trước khi thay đổi, sao lưu riêng cả hai bảng và lịch sử, đối chiếu số bản và version theo UID. Ngừng ghi từ app cũ. Lưu bản JSON trên từng máy và tệp gốc ngoài Git. Không tự đổi owner_id.
2. Trên Supabase thử nghiệm trống, áp dụng 001 → 002 → [003](./migrations/202612190003_access.sql) → [004](./migrations/202612190004_pages.sql) → [005](./migrations/202612190005_public_viewer.sql) bằng cùng vai trò quản trị đáng tin cậy. Chỉ expose public, tuyệt đối không expose wedding_private. [access-check.sql](./access-check.sql) tạo người dùng và dữ liệu giả rồi rollback, chỉ dành cho database thử mới chưa bootstrap. Không dùng check.sql cũ sau 003, không chạy hai check trên production.
3. 003 thu hồi các grant cũ và bỏ hai policy owner-only, giữ RLS bật và không có policy cho client trên bảng. Vai trò API chỉ được gọi RPC kiểm tra UID, trạng thái, quyền theo trang. 004 đọc từng phần và ghép trường được phép bên trong transaction. Version sai trả 0. Trigger lịch sử cũ vẫn hoạt động. Sau 003, app cũ sẽ mất quyền đọc và ghi. Cần cửa sổ bảo trì và bản sao phục hồi trước khi chuyển. Không bật lại RPC cũ để xử lý lỗi.
4. Đăng nhập Google lần đầu sau khi cấu hình Auth. Quản trị viên xác nhận độc lập người sở hữu và UID trong Supabase Auth, đối chiếu danh tính Google cũng như UID của bản kế hoạch trước đó. Sau khi có phê duyệt, dùng SQL Editor dưới vai trò quản trị, thay placeholder trong lệnh dưới. Không điền vào frontend hoặc lưu định danh thật trong Git.

```sql
select wedding_private.bootstrap_owner('<UID_DA_XAC_MINH>'::uuid);
```

Hàm kiểm tra Google identity đã xác minh trùng email Auth đã xác nhận, tài khoản hợp lệ, không bị khóa. Hàm không cấp cho client. Không có quy tắc người đầu tiên làm admin. Chỉ có một UID gốc, không thể đổi bằng UI hoặc gọi lại với UID khác. Kiểm tra thật kỹ trước khi gắn. Thay chủ cần một migration riêng có kiểm soát.

5. Nếu đã có bản của UID chủ thì kế hoạch đó trở thành bản chung. Nếu chưa có, admin nhập qua xem trước để tạo v1. Các bản của UID khác và lịch sử vẫn ở nguyên chỗ nhưng không còn đọc được qua API cũ. Chỉ dùng bản sao được chủ tương ứng cho phép, gộp ba chiều nếu có cùng bản gốc. Không trộn bản tự động. Bản riêng cũ chưa có định danh chủ trong localStorage nên chỉ thao tác trên thiết bị riêng đã xác minh nguồn. Không xóa bản cũ. Đối chiếu số khách, bàn, vị trí và version sau mỗi lần chuyển.
6. Dùng dữ liệu giả, xác nhận khách và viewer mới xem được Tổng quan và các trang đã cấp, kiểm tra dữ liệu lược thông tin nhận dạng, thay quyền theo vai trò, thử gọi RPC ngoài quyền, thu hồi khi phiên còn mở, thử xung đột, xác minh lịch sử và kiểm tra RLS với Data API thật trên môi trường thử. Mỗi RPC kiểm tra quyền tại server. Giao diện làm mới quyền khi về trang chủ hoặc chọn Tải lại quyền. Dữ liệu đã tải về trước khi thu hồi không thể thu hồi ngược từ trình duyệt. Không có thông báo Realtime.
7. Chỉ sau khi các bước thử đạt và được phê duyệt mới áp dụng các migration còn thiếu đến 005 cho project chính và bootstrap UID chính khi cần. Không chạy 001–002 lần nữa. Phát hành bằng thư mục cho phép do node package-pages.cjs tạo. Xử lý riêng guests.js và dữ liệu từng công khai trong Git, Pages và cache. Không phát hành thư mục gốc, script kiểm thử hoặc file SQL.

## Kiểm thử cục bộ

Chạy node test.cjs, node sync.test.cjs và node --test access.test.cjs cloud.test.cjs migration.test.cjs oauth.test.cjs. Các bài giả lập kiểm tra hợp đồng client, không xác minh PostgreSQL. Gói Pages chưa cấu hình phải khóa truy cập. Không đặt service key hay client secret trong bundle.
