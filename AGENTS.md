# Quy tắc làm việc trong repo này

Áp dụng cho mọi phiên Claude, Codex và công cụ khác.

## Một thư mục, một nhánh

- Chỉ làm việc trong thư mục chính của repo, trên nhánh `main`.
- Không tạo git worktree, bản clone hay nhánh làm việc khác, kể cả trong `.local-checks/` hoặc qua tùy chọn `isolation: worktree`. Nếu thấy thật sự cần, hỏi chủ repo trước.
- `.local-checks/` chỉ chứa ảnh chụp, log và script kiểm tra. Không sửa mã nguồn của ứng dụng ở đó.

## Trước khi sửa

1. Chạy `git fetch origin`, rồi `git status -sb`.
2. Nếu `main` chậm hơn `origin/main` và thư mục sạch, chạy `git pull --ff-only`.
3. Nếu có thay đổi chưa commit mà phiên này không tạo ra, có thể một phiên khác đang làm dở. Dừng lại và hỏi chủ repo. Không ghi đè, stash hay reset.

## Khi đăng lên web

Chỉ commit, push hoặc đăng khi chủ repo yêu cầu.

1. Chạy `node test.cjs`, `node sync.test.cjs` và `node --test *.test.cjs`.
2. Chạy lại `git fetch origin`. Nếu `origin/main` có commit mới, gộp chúng và kiểm tra lại trước khi push. Không force push.
3. Commit trên `main` trong thư mục chính, rồi `git push origin main`.
4. Chạy workflow `pages.yml` với `mode=release`. Push không tự đăng web.
5. Kết thúc khi `git status -sb` không báo `ahead` hoặc `behind`, và web phục vụ đúng commit vừa đăng.

## Dữ liệu riêng

Repo này công khai. Không commit `guests.js`, `.private/`, bảng tính thật, bản sao lưu JSON hoặc khóa bí mật.
