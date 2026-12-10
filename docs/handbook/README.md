# Sổ tay dự án Maia_Flower

Tài liệu bàn giao cho người hoặc AI mới tham gia.

**Dự án là gì:** website cho một tiệm hoa ở TP.HCM. Khách đặt bó hoa theo mẫu không cần đăng nhập, hoặc gửi yêu cầu trang trí sự kiện. Backend xoay quanh việc **hoa mau hỏng**: tồn theo lô, xuất hoa sắp hết hạn trước, tự giảm giá hoa dư, dự báo ngày lễ.

**Công nghệ:** FastAPI · SQLAlchemy 2 async · PostgreSQL 17 · Redis · Celery · React 19 · TypeScript · Vite · Tailwind 4 · Docker · Render.

## Đọc theo thứ tự

| # | File | Trả lời câu hỏi |
|---|---|---|
| 1 | [BUSINESS.md](BUSINESS.md) | Hệ thống phải làm gì, luật nào, trạng thái nào |
| 2 | [DATABASE.md](DATABASE.md) | Dữ liệu tổ chức ra sao, bất biến, khóa, migration |
| 3 | [API.md](API.md) | Xác thực, lỗi, giới hạn, luồng đặt hàng |
| 4 | [STATUS.md](STATUS.md) | Đã xong gì, còn gì, vấn đề đã biết |
| 5 | [ARCHITECTURE.md](ARCHITECTURE.md) | Các tiến trình, môi trường, cấu hình, bảo mật |
| 6 | [FRONTEND.md](FRONTEND.md) | Màn hình nào, ở file nào |
| 7 | [DEVELOPMENT.md](DEVELOPMENT.md) | Chạy, kiểm tra, thêm tính năng |

**Chủ shop và thợ bó** chỉ cần đọc [USER_GUIDE.md](USER_GUIDE.md).

Tra cứu (sinh tự động): [SCHEMA.md](SCHEMA.md) (37 bảng) · [API_REFERENCE.md](API_REFERENCE.md) (141 endpoint) · [INPUT_RULES.md](INPUT_RULES.md) (giới hạn đầu vào) · [TESTS.md](TESTS.md) (danh mục test).

## Tài liệu khác

| File | Nội dung |
|---|---|
| [AIAgent.md](../../AIAgent.md), [backend](../../backend/AIAgent.md), [frontend](../../frontend/AIAgent.md) | Bản đồ code: thư mục, file, quy ước |
| [DESIGN.md](../DESIGN.md) | Thiết kế gốc và lý do các quyết định |
| [EVENTS.md](../EVENTS.md) | Thiết kế mảng sự kiện |
| [DEPLOY.md](../DEPLOY.md) | Triển khai Render |
| [ROADMAP.md](../ROADMAP.md) | Kế hoạch 14 ngày |
| [WORKLOG.md](../WORKLOG.md) | Nhật ký làm việc, mới nhất ở đầu |
| [PROJECT_OVERVIEW.md](../PROJECT_OVERVIEW.md) | Bản giới thiệu ngắn (portfolio) |

## Khi tài liệu mâu thuẫn
Code → handbook → `AIAgent.md` → tài liệu thiết kế cũ.
