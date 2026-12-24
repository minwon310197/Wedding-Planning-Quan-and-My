# Phát hành có kiểm soát từ trạng thái 001–002

Tài liệu thao tác sau khi chủ dự án duyệt. Không thực thi khi đọc tài liệu. Không dùng check.sql hoặc access-check.sql trên production. Không chạy lại 001/002. Không sao chép khóa quản trị, mật khẩu, mã OTP, URL callback có mã, log Auth hoặc dữ liệu người thật vào Git, chat, log Actions hay ảnh chụp màn hình.

## Lộ trình Pages trực tiếp, không cần localhost

Ưu tiên lộ trình này nếu URL Pages bên dưới đã được phép và các ứng dụng cùng origin đều đáng tin cậy. Phần 2 về localhost chỉ là dự phòng. Không dùng nguyên trang cũ hay bản release đầy đủ để xác minh UID độc lập.

1. Thực hiện các biện pháp ở mục 1 trước khi phát hành. Nếu có thể tạm ngưng site cũ và bảo đảm không còn file khách, có thể bỏ lượt maintenance. Tạo hai repository variables công khai tại Settings → Secrets and variables → Actions → Variables. WEDDING_PUBLIC_URL phải là https://PROJECT_REF.supabase.co không có dấu / cuối. WEDDING_PUBLIC_KEY bắt đầu bằng sb_publishable_. Không truyền bất kỳ biến khác vào cấu hình client. Không commit .env. Cả hai giá trị này đều có thể đọc được trên trình duyệt. Phải bảo vệ dữ liệu bằng quyền DB.
2. Kiểm tra Google provider và URL Configuration trong Supabase. Dùng chính xác https://minwon310197.github.io/Wedding-Planning-Quan-and-My/ hoặc https://minwon310197.github.io/Wedding-Planning-Quan-and-My/index.html tùy URL đã cho phép. Google OAuth client phải có callback Supabase chính xác. Site URL dự phòng cũng phải an toàn. Không tự động thêm redirect.
3. Khi được duyệt, phát hành workflow thủ công từ main, mode auth-only. Bốn file duy nhất là index.html, uid-config.js, uid-oauth.js và uid-verify.js. Kiểm tra lại HEAD guests.js, cache CDN, source trang và Network trong profile tạm sạch trước khi bấm nút. Nếu thấy app.js, guests.js, service worker cũ hoặc trang khác thì dừng. Không đăng nhập nếu còn bản cũ hoặc không tin cậy các ứng dụng cùng origin. Trang chỉ dùng Auth, khóa PKCE tách biệt, không có UI nhập khóa, token trong RAM. Giữ tab đến khi quay về, đối chiếu UID trên Authentication → Users và đăng xuất. Không đổi bản phát hành khi callback còn chờ.
4. Khi đã duyệt chạy DB, áp dụng mục 3 và 4 bên dưới trong lúc Pages vẫn ở auth-only. Cần có backup trước giao dịch. Không chạy chức năng kế hoạch trong giai đoạn chuyển đổi. Chỉ phát hành lại cùng SHA ở mode release khi kiểm tra sau bootstrap đạt. Không áp dụng đồng thời cả hai script rời và file kết hợp.
5. Không kiểm tra được danh sách redirect từ mã nguồn. Nếu không trùng URL thực, cần điều chỉnh cấu hình sau phê duyệt. Hai mode công khai bị chặn khi guests.js còn được Git theo dõi. Kho, lịch sử và bản sao công khai cũ phải được xử lý riêng.

Kiểm tra build offline nếu cần với Node hỗ trợ --env-file. Chỉ đặt hai biến công khai nói trên trong .env.pages.local đã ignore. Chạy node --env-file=.env.pages.local package-pages.cjs --auth-only hoặc thay --auth-only bằng --release. GitHub Actions dùng repository variables, không tự đọc file local này.

## 1. Kiểm soát công khai và bảo toàn dữ liệu

1. Tạm ngừng chỉnh sửa. Trước khi đổi URL hay thay bản cũ, mỗi chủ thiết bị chủ động tải JSON từ tab cũ, ghi lại nguồn, thời điểm và số khách, giữ ngoài Git trên thiết bị riêng. Giữ nguyên từng bản local, Excel và bản gốc. Không nhập hoặc gộp tự động. Xác nhận đã có bản sao database và cách khôi phục khả dụng trước thay đổi. Không giả định có PITR.
2. Repo cũ công khai và từng phát hành guests.js. Dừng phân phối bản cũ qua Pages hoặc thay bằng trang bảo trì. Tách mã phát hành sạch khỏi dữ liệu trong Git. Chỉ sau khi sao lưu và được duyệt riêng, bỏ theo dõi guests.js ở cây phát hành, thêm quy tắc ignore mà vẫn giữ file ở máy. Không đẩy commit chứa dữ liệu thật. Xử lý riêng quyền truy cập repo, lịch sử, fork, cache và bản sao cũ. Gỡ file ở HEAD không giải quyết lịch sử. Nếu cần giữ kho cũ riêng, dùng kho phát hành sạch không chứa lịch sử nhạy cảm và cập nhật URL tương ứng. Không phục hồi bằng commit chứa danh sách khách.
3. Kiểm tra Settings → Pages, nguồn phát hành thực tế, HTTPS, tên miền, quyền môi trường github-pages. Trước khi đưa code mới lên GitHub phải ngăn tự động phát hành nguyên nhánh. Chọn GitHub Actions, khóa nhánh main và yêu cầu người duyệt nếu gói tài khoản hỗ trợ. Workflow pages.yml chỉ nhận workflow_dispatch trên main. Không dùng lệnh git add toàn bộ. Xem lại danh sách file và diff theo từng đường dẫn an toàn. Không stage .local-checks, .private, dữ liệu thật hoặc cấu hình riêng.
4. Sau phê duyệt push workflow và code đã duyệt, chạy chế độ maintenance trước. Gói chỉ có index.html, không cần thông tin project. Kiểm tra trang chủ và HEAD của guests.js, .private/index.html, các bản sao cũ và đường dẫn không mong muốn. Dừng nếu bất kỳ bản dữ liệu nào vẫn tải được. Kiểm tra lại sau thời gian cache. Không cam kết có thể thu hồi bản sao đã công khai.

## 2. Phương án dự phòng · Xác minh Google Auth độc lập, không mở Wedding Planning

Dùng trình duyệt hoặc profile tạm sạch, không dùng chung profile cũ. Trong Supabase Auth cho phép chính xác http://127.0.0.1:4187/ làm Redirect URL tạm. Trong Google OAuth, callback là URL callback của Supabase. Không thay Site URL chính bằng localhost. Đảm bảo nếu Supabase từ chối redirect thì Site URL dự phòng không trỏ vào trang cũ tải dữ liệu. Kiểm tra trước cấu hình tài khoản, Google provider và quyền tạo tài khoản. Đăng nhập thật có thể tạo bản ghi Auth, liên kết danh tính và phiên.

Chỉ sau khi được phép, trong PowerShell riêng đặt hai biến tiến trình bằng URL dự án và publishable key công khai. Không dùng khóa bí mật. Không ghi các giá trị vào tệp.

```powershell
$env:UID_PROJECT_URL = 'https://PROJECT_REF.supabase.co'
$env:UID_PUBLISHABLE_KEY = 'sb_publishable_...'
node uid-check/server.cjs
```

Mở http://127.0.0.1:4187/ trong cùng tab để hoàn tất đăng nhập. Máy chủ chỉ bind loopback, không log URL, chỉ phục vụ bốn tài nguyên, không phục vụ file kế hoạch. Trình duyệt dùng sessionStorage cho verifier PKCE ngắn hạn, giữ token trong bộ nhớ. Không dùng app.js, sync.js, localStorage, RPC, REST bảng hoặc storage của kế hoạch. Không dùng server khác phục vụ cả workspace.

Đối chiếu UID hiển thị với UID tại Authentication → Users của đúng project và chủ tài khoản Google. Xác minh liên kết Google, email đã xác nhận và tình trạng tài khoản. Không suy ra quyền từ email hiển thị. Nếu khác UID dự kiến, dừng. Bấm Đăng xuất phiên này, dừng Node bằng Ctrl+C và đóng shell riêng. Gỡ redirect thử sau khi hoàn tất. Trang UID không nằm trong bản release đầy đủ. Chỉ mode auth-only phát hành trang UID.

## 3. Kiểm tra trước và chuyển schema

- Xác nhận project, vai trò tạo migration và bản sao khôi phục. Kiểm tra Data API không expose wedding_private. Chạy riêng [release-preflight.sql](./release-preflight.sql) trong SQL Editor bằng đúng chủ DDL 001/002. Chỉ đọc metadata và tổng số bản. Dừng nếu có lỗi, schema_ready khác true, quyền bất thường hoặc số lượng không như dự kiến. Nếu có kế hoạch, đối chiếu riêng UID dự định và khóa nguồn ghi cũ. Không cấp quyền rộng hơn để ép kiểm tra qua.
- Chạy node supabase/prepare-cutover.cjs trong workspace để tạo file 003-004.sql mới trong .local-checks/cutover-*. Xem lại toàn bộ. Chỉ sau phê duyệt chạy đúng một lần, nguyên file trong một phiên SQL Editor. Không chạy thêm hai file 003 và 004 rời. Công cụ này không tự cập nhật sổ migration của Supabase CLI. Ghi lại phiên bản và thời điểm triển khai trong sổ vận hành để không chạy lặp.
- Giao dịch khóa độc quyền hai bảng khi chuyển, chờ khóa tối đa 5 giây và giới hạn từng statement 60 giây. So sánh tập định danh dòng ctid tạm thời trong cùng giao dịch, không in payload. Đây là cảnh báo thay đổi dòng, không thay thế backup. 003 thu hồi API cũ và 004 thêm RPC mới, kiểm tra cấu trúc dữ liệu trước khi trả về. Không chạy bootstrap trong giao dịch này.
- Nếu SQL lỗi, rollback phiên đang mở, không chạy tiếp từng phần. Nếu mất phản hồi khi commit, kiểm tra trạng thái bằng script chỉ đọc trước mọi lần chạy lại. Dừng nếu trạng thái khác dự kiến.
- Sau khi 003 và 004 đã được áp dụng, chạy riêng [005](./migrations/202612190005_public_viewer.sql). Nếu hệ thống đã bootstrap, đối chiếu trước các trang visitor sẽ được xem theo cấu hình viewer đang có.
- Chạy riêng [release-verify.sql](./release-verify.sql). Trước bootstrap, schema_ready, role_pages_valid và awaiting_owner_bootstrap phải true, owner_configured và release_ready phải false. Với cài mới, role_pages_at_fresh_defaults phải true. Trước bootstrap, gọi wedding_access để xác nhận pages rỗng và gọi wedding_read để xác nhận bị từ chối. So sánh hai số lượng với trước chuyển. Kiểm tra schema cache và các RPC trên Data API. Báo cáo không xác minh logic mọi thân hàm, hiệu lực JWT, OAuth hoặc dữ liệu từng bản.
- Trước bootstrap cần đối chiếu UID chủ, số bản và khả năng đọc bản cũ của UID này. Nếu có bản cũ, quản trị viên có thể chạy câu sau trong phiên chỉ đọc sau 004, chỉ thay placeholder tại SQL Editor. Hàm validate_plan không ghi dữ liệu. Không hiển thị payload. Nếu lỗi thì giữ bảo trì và xử lý bản sao riêng.

```sql
begin transaction read only;
select wedding_private.validate_plan(payload)
from public.wedding_plans
where owner_id = '<VERIFIED_UID>'::uuid;
rollback;
```

Không có hàng nghĩa là chưa có kế hoạch theo UID này, không tự chuyển bản của người khác. Một hàng không lỗi cho biết kiểm tra hình dạng thành công. Chưa xác nhận nội dung nghiệp vụ.

## 4. Bootstrap và nghiệm thu có giới hạn

- Sau khi chủ dự án duyệt riêng, dùng hàm bootstrap_owner đúng một UID theo [ACCESS.md](./ACCESS.md). Không đưa UID vào bundle. Nếu chọn sai, không chỉnh trực tiếp khóa bảo vệ. Dừng và chuẩn bị migration khắc phục được duyệt. Chạy lại release-verify.sql. Yêu cầu release_ready=true, xác nhận shared_plan_initialized theo tình trạng dữ liệu và cả hai danh sách trang vẫn rỗng. Cờ release_ready chỉ có ý nghĩa trong phạm vi các điều kiện SQL được kiểm tra.
- Khai báo hai GitHub Actions repository variables công khai WEDDING_PUBLIC_URL và WEDDING_PUBLIC_KEY. Workflow không cần secret Supabase. Kiểm tra origin GitHub Pages có dùng chung với dự án không tin cậy hay không. Cùng hostname có thể dùng chung sessionStorage trong một tab. Ưu tiên origin riêng, cấu hình lại allowlist OAuth cho origin đó. Không dùng wildcard.
- Chạy thủ công workflow với mode release trên đúng SHA đã duyệt. Kiểm tra gói phát hành chỉ gồm 37 file cho phép, cấu hình đúng project, CSP connect-src chỉ đúng origin Supabase, không có trang UID hay danh sách khách. Xác minh khi chưa đăng nhập chỉ xem được các trang đã bật cho viewer và dữ liệu đã lược thông tin nhận dạng. Trên cài mới chỉ có Tổng quan mặc định. Kiểm tra các lệnh ghi và quyền quản trị bị từ chối khi chưa đăng nhập. Đăng nhập chủ để xác nhận dashboard, kiểm tra client bị từ chối SELECT trực tiếp và RPC cũ. Đăng nhập trang chính có thể đăng ký thành viên viewer. Cần phê duyệt trước mọi thao tác tạo tài khoản hoặc thay quyền.
- Không chạy fixture SQL trên production. Không cấp quyền thử trên dữ liệu thật cho người ngoài. Khi chưa được duyệt ghi, chỉ kiểm tra đọc. Nếu kế hoạch còn trống và cần kiểm thử ghi trên production, phải duyệt riêng vì dữ liệu thử có thể để lại lịch sử. Không thay bản thật bằng mẫu. Đối chiếu danh sách riêng, sau đó mới duyệt chuyển dữ liệu và bật trang theo vai trò. Mọi viewer hiện tại và tương lai đều nhận quyền trang của viewer.

## 5. Ứng phó và rollback

- Trước COMMIT, hủy giao dịch và xác minh lại preflight. Sau COMMIT, không dùng ROLLBACK để kỳ vọng hoàn tác giao dịch đã đóng. Dừng các phiên chỉnh sửa, phát hành maintenance và chặn truy cập ứng dụng nếu cần. Phiên đã tải trang vẫn có thể gọi API.
- Nếu có nguy cơ lộ dữ liệu sau 003–005, DBA xem xét và phê duyệt riêng [release-contain.sql](./release-contain.sql) để thu hồi quyền gọi RPC mới công khai và helper tương ứng. Thao tác này khóa toàn bộ ứng dụng kể cả Admin, không đảo ngược schema, không xóa dữ liệu và không ngăn giao dịch đã bắt đầu. Xác minh lại quyền; release-verify sẽ báo không đạt khi đang bị khóa. Không cấp lại quyền trực tiếp cho bảng.
- Nếu lỗi chỉ ở UI, dùng bản artifact sạch tương thích 003–005 đã kiểm chứng, hoặc tiếp tục bảo trì nếu chưa có bản đó. Không dùng bản public cũ. Với lỗi DB, ưu tiên sửa tiến có kiểm duyệt. Nếu phải khôi phục, phục hồi backup sang môi trường tách biệt khi được phép, đối chiếu các bản ghi sau mốc backup và lịch sử trước khi hợp nhất. Đánh giá khả năng mất ghi mới trước mọi quyết định PITR. Không chạy down migration xóa bảng hoặc tự động mở lại API cũ.
- Giữ bản local/JSON cũ cho đến khi kiểm tra được hai thiết bị. Không xóa storage của người dùng. Thu hồi quyền không thể xóa những bản dữ liệu đã được người dùng tải về trước đó.
