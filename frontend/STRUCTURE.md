# Cấu trúc frontend

- `src/App.jsx`: lắp router, xác thực và khung trang.
- `src/routes/AppRoutes.jsx`: ánh xạ URL sang màn hình và bảo vệ route riêng tư.
- `src/components/layout/`: khung giao diện dùng chung như header, vùng nội dung và footer.
- `src/pages/`: mỗi file là một màn hình/route chính.
- `src/components/forms/`: trường nhập liệu dùng lại; các input trong `Field` được render bằng React Bootstrap.
- `src/components/feedback/`: trạng thái tải và lỗi dùng chung.
- `src/components/`: thành phần theo nghiệp vụ như danh sách bài, quyền truy cập, theo dõi và chặn.
- `src/auth/`: trạng thái đăng nhập và phiên người dùng.
- `src/shared/`: hàm tiện ích và quy tắc dùng chung, không phụ thuộc giao diện.
- `src/api.js`: client gọi API backend.
- `src/styles.css`: màu sắc và giao diện riêng của ứng dụng; Bootstrap CSS được nạp trước file này để giữ phần tùy biến ở lớp sau.

CSS Bootstrap được phục vụ cục bộ trong chế độ phát triển và được chép vào `dist/assets/` khi build. Không cần CDN để tải giao diện.
