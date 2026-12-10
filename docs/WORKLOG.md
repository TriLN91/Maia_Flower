# WORKLOG — Nhật ký công việc

> File ghi lại các công việc đã làm trên dự án. Thêm mục mới **ở đầu danh sách**, mỗi mục gồm ngày, việc đã làm, file liên quan, trạng thái.

## 2026-12-10 (đợt 2) — Bổ sung sổ tay

- Thêm `ARCHITECTURE.md`, `FRONTEND.md`, `USER_GUIDE.md` (hướng dẫn cho shop).
- `gen_appendix.py` sinh thêm `INPUT_RULES.md` và `TESTS.md`.
- Sửa thông tin lỗi thời trong `docs/PROJECT_OVERVIEW.md`, `docs/EVENTS.md`, `AIAgent.md`.
- Ghi nhận điểm cần kiểm tra về `X-Forwarded-For` (STATUS mục 5.9).

**Trạng thái:** chưa commit. Tên nút trong hướng dẫn lấy từ code, chưa bấm thử trên giao diện.

---

## 2026-12-10 — Viết sổ tay dự án (docs/handbook/)

**Việc đã làm**
- Viết [docs/handbook/](handbook/README.md): nghiệp vụ, database, API, hiện trạng, hướng dẫn phát triển.
- Thêm `gen_appendix.py` sinh `SCHEMA.md` (37 bảng) và `API_REFERENCE.md` (141 endpoint, kèm quyền) từ chính app.

**Kiểm tra** (gồm cả phần chưa commit): ruff sạch, `pytest` 271 passed (2 cảnh báo Pydantic), `alembic check` không lệch, `npm run build` thành công. Chưa thử tay trên trình duyệt.

**Ghi chú môi trường:** cổng 5432 đang do container của dự án khác giữ, nên Postgres/Redis của Maia được chạy tạm không mở cổng rồi tắt sau khi kiểm tra.

**Trạng thái:** hoàn tất, chưa commit. Vấn đề phát hiện: [handbook/STATUS.md](handbook/STATUS.md) mục 5.

---

## 2026-12-06 — Tạo bộ tài liệu ngữ cảnh (AIAgent.md)

**Việc đã làm**
- Duyệt cấu trúc repo, đọc cấu hình gốc (`docker-compose.yml`, `Dockerfile`, `render.yaml`, CI, `pyproject.toml`, `package.json`, `vite.config.ts`, `tsconfig.json`).
- Đọc entry point, router, config, model, service chính, Celery, CLI, test conftest ở backend; routing, API client, state, admin, styling ở frontend; đối chiếu với `docs/`.
- Tạo 3 file tài liệu "bộ nhớ ngữ cảnh" cho các phiên làm việc sau:

| File | Nội dung |
|---|---|
| [AIAgent.md](../AIAgent.md) | Tổng quan: concept, kiến trúc (mermaid), tech stack, thư mục gốc, luồng dữ liệu, domain, môi trường & deploy, quy ước, gotcha |
| [backend/AIAgent.md](../backend/AIAgent.md) | Stack, kiến trúc layered, service, bảng endpoint + quyền, data model, auth, tích hợp, lỗi/log, quy ước, chạy & test |
| [frontend/AIAgent.md](../frontend/AIAgent.md) | Stack, thư mục, routing, state, gọi API, component, styling, tính năng, quy ước, chạy & build |
| [docs/WORKLOG.md](WORKLOG.md) | File này |

**Phát hiện đã ghi vào mục gotcha**
- `docs/PROJECT_OVERVIEW.md` đã cũ (nói mảng sự kiện chưa có giao diện; số liệu bảng/migration/endpoint lỗi thời).
- Thư viện ảnh (BE + FE) và Lookbook sự kiện chưa commit tại thời điểm viết.
- Frontend không có test/lint, chỉ `tsc` + build.
- Luật rewrite SPA phải giữ khớp ở `vite.config.ts`, `render.yaml`, `backend/app/main.py`.
- Phần Goong Maps chưa kiểm chứng với API thật.

**Trạng thái:** hoàn tất. Chưa chạy test/build, chưa commit.

---

## Mốc đã có trước đó (tóm tắt từ `git log`)

| Commit | Nội dung |
|---|---|
| `4657e6e` | Làm tròn nhu cầu dự kiến trước khi `ceil` khi tính hoa dư |
| `d38e2ab` | Sắp xếp import trong migration sự kiện để lint BE qua |
| `7f1416c` | Thêm frontend dịch vụ sự kiện/B2B, CRUD admin bán lẻ, chỉnh thiết kế |
| `eb4d96c` | Thêm backend dịch vụ hoa sự kiện/B2B, bổ sung CRUD admin |
| `3adfa2a` | Thêm landing tĩnh ở `/`, chuyển catalogue sang `/mau-hoa` |
| `b681e5e`…`976cee1` | Tối ưu storefront/admin, deploy Render, tách Static Site, demo data, giá động, dự báo (ngày 7–13 của lộ trình) |
| `f4d8fc7`…`aab479c` | Kho theo lô + sổ kho, guest checkout + FEFO, phí ship, thanh toán giả lập (ngày 3–6) |

**Chưa commit (đầu 2026-12-06):** thư viện ảnh (`backend/app/{api/v1,models,schemas,services}/media.py`, migration `20261129_6446cdd287a6_media_library.py`, `frontend/src/admin/media.tsx`, `MediaPage.tsx`, `lib/image.ts`), Lookbook sự kiện, và các chỉnh sửa giao diện/admin.
