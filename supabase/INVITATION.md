# Phát hành thiệp Quân & My

Thực hiện sau khi các bước thiết lập hiện có trong RELEASE.md đã hoàn tất. Kiểm tra trước trên một dự án thử. Bản mẫu dùng ngày 14/02/2027, ảnh ImageGen và địa điểm minh họa. Hình minh họa nằm trong gói tĩnh và có thể được truy cập độc lập. Chỉ tải ảnh thật, QR và thông tin chính thức qua trình chỉnh sửa Admin.

1. Sao lưu dữ liệu, xác nhận migrations 001–005, chủ sở hữu và chính sách Storage hiện hành. Kiểm tra hàm `storage.allow_only_operation(text)` có trên hệ thống. Chạy một lần `migrations/202612190006_invitation.sql`. Migration tạo kho riêng wedding-invitation và bản mẫu công khai. Không chạy lại để cập nhật nội dung.
2. Chạy các kiểm tra trong workflow Pages. Phát hành đúng gói release với hai biến công khai của dự án hiện tại. Không đưa thư mục gốc hoặc khóa dịch vụ lên Pages.
3. Xem ô Thiệp cưới online và link tương đối thiep-cuoi.html trong cửa sổ riêng tư. Kiểm tra Quản trị quyền truy cập → Thiệp cưới online. Tắt rồi thử lại đường dẫn cũ, bật lại để phục hồi. Tệp đã lưu trước đó không thể thu hồi.
4. Trong Chỉnh sửa thiệp cưới, thử tải ảnh JPEG, PNG hoặc WebP dưới 6 MiB. Trước khi xuất bản, kiểm tra URL ảnh nháp không trả ảnh cho khách. Sau khi xuất bản, kiểm tra tải ảnh với người dùng chưa đăng nhập và từ chối khi tắt quyền. Kiểm tra lại chính sách Storage trên dịch vụ thật nếu bước này lỗi.
5. Thay tên, ảnh, thông tin hai họ, ngày âm và dương, các mốc giờ Việt Nam, địa điểm và đường dẫn Maps. Đổi hoặc ẩn phần mừng cưới. Bỏ chọn Dùng dữ liệu minh họa, kiểm tra lần cuối ở Xem trước, lưu nháp rồi xuất bản. Chỉ cần gửi lại đường dẫn cũ. Hãy coi mọi nội dung đang công bố là công khai.
6. Nếu có lỗi, đóng quyền xem và khôi phục gói Pages trước. Giữ các bản ghi và tệp để đối chiếu. Dữ liệu cũ không tự dọn. Khi cần thay thế bản công khai, chỉnh nháp rồi xuất bản phiên bản mới.
