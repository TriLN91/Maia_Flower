# Hướng dẫn phát triển

> Cấu trúc code chi tiết: [backend/AIAgent.md](../../backend/AIAgent.md), [frontend/AIAgent.md](../../frontend/AIAgent.md). Deploy: [../DEPLOY.md](../DEPLOY.md).

## 1. Chạy lần đầu
Cần Docker Desktop và Node 22 (bản CI dùng). Python chạy **trong Docker**: Smart App Control trên Windows chặn thư viện biên dịch sẵn.

```powershell
Copy-Item .env.example .env
```
Mở `.env`, đặt `JWT_SECRET` (≥32 ký tự) và `DEMO_ACCOUNT_PASSWORD`. Không commit `.env`.

```powershell
docker compose up -d --build
```
```powershell
docker compose exec api python -m app.cli seed-demo --reset --demo-accounts
```
⚠️ `--reset` **xóa toàn bộ dữ liệu kinh doanh** (giữ tài khoản, khung giờ, cài đặt). Chỉ dùng cho máy dev.

```powershell
npm --prefix frontend install
```
```powershell
npm --prefix frontend run dev
```

| Địa chỉ | Là gì |
|---|---|
| `http://localhost:5173/` | Trang giới thiệu tĩnh (`frontend/index.html`) |
| `http://localhost:5173/mau-hoa` | App React cho khách |
| `http://localhost:5173/admin` | Quản trị: `owner@maiaflower.vn`, `tho@maiaflower.vn` |
| `http://localhost:8000/docs` | Swagger |

Tạo chủ shop thật: `python -m app.cli create-owner --email … --name …` (trong container).

**Lỗi `Bind for 0.0.0.0:5432 failed`:** máy đang có Postgres khác chiếm cổng. Tắt nó, hoặc đổi cổng bên trái trong `docker-compose.yml` (container nói chuyện với nhau qua mạng nội bộ nên không phụ thuộc cổng này).

## 2. Kiểm tra trước khi coi là xong
Trùng với CI ([ci.yml](../../.github/workflows/ci.yml)):

```powershell
docker compose exec api ruff format --check .
```
```powershell
docker compose exec api ruff check .
```
```powershell
docker compose exec api alembic check
```
```powershell
docker compose exec api pytest -q
```
```powershell
npm --prefix frontend run build
```

Test dùng DB riêng (`TEST_DATABASE_URL`, bị xóa sạch), Redis DB 15, tắt rate limit và Goong. `conftest.py` chạy migration thật từ gốc. Frontend **chưa có test tự động**: phải thử tay trên trình duyệt.

## 3. Quy ước
- **Phân tầng:** `api/v1` (HTTP, quyền) → `services` (nghiệp vụ, transaction) → `models`. Router không chứa luật.
- **Lỗi:** ném `AppError / NotFoundError / ConflictError` kèm `code` viết hoa ([errors.py](../../backend/app/core/errors.py)).
- **Thời gian:** service nhận `now` làm tham số ở các luồng phụ thuộc giờ để test được.
- **Tồn kho:** không bao giờ gán `quantity_available` trực tiếp; dùng `apply_movement` sau khi khóa dòng lô.
- **Khóa:** giữ đúng thứ tự ở [DATABASE.md §5](DATABASE.md#5-giao-dịch--khóa).
- **Tiền:** số nguyên.
- **Ngôn ngữ:** comment và UI tiếng Việt; message lỗi API tiếng Anh; commit message tiếng Anh.
- **Ruff** là chuẩn format.

## 4. Công thức làm việc thường gặp

### 4.1 Thêm endpoint
1. Schema ở `backend/app/schemas/`.
2. Logic ở `backend/app/services/`.
3. Route ở `backend/app/api/v1/`, dùng `SessionDep` + `CurrentStaff`/`CurrentOwner`; endpoint công khai thì cân nhắc `limit_by_ip`.
4. Router mới → thêm vào `router.py`.
5. Test ở `backend/tests/` (đủ cả trường hợp bị từ chối quyền).
6. Gọi từ web: `frontend/src/api/` (khách) hoặc `frontend/src/admin/api.ts`, `eventsApi.ts` (quản trị).
7. Mã lỗi mới → thêm bản dịch ở `frontend/src/lib/errors.ts`.

### 4.2 Thêm / đổi bảng
1. Sửa model, import ở `models/__init__.py`.
2. `docker compose exec api alembic revision --autogenerate -m "mo ta"`.
3. Đọc file migration; autogenerate không tự lo dữ liệu mặc định, và đổi giá trị enum cần kiểm CHECK.
4. `alembic upgrade head`, `alembic check`, chạy test.
5. Nếu là dữ liệu giao dịch: cập nhật phần `--reset` trong `app/seed/demo.py`.
6. Sinh lại phụ lục (mục 5), cập nhật [DATABASE.md](DATABASE.md).

### 4.3 Thêm trang web
- Khách: trang ở `frontend/src/pages/`, khai route trong `frontend/src/main.tsx`.
- Quản trị: trang ở `frontend/src/admin/pages/`, khai trong `admin/AdminApp.tsx`; ẩn nút theo quyền nhưng quyền thật do API quyết định.
- Dev và production đều phải đưa đường dẫn React về `app.html` (đã có plugin trong `vite.config.ts`).

### 4.4 Thêm cổng thanh toán thật (VNPay)
1. Cài lớp mới theo interface ở `backend/app/services/payments/` (xem `MockProvider`).
2. Mở rộng `payment_provider` trong [config.py](../../backend/app/core/config.py), thêm secret qua biến môi trường.
3. Khai route IPN/return, giữ nguyên logic `handle_ipn` (idempotent theo `txn_ref`).
4. Đặt `MOCK_GATEWAY_ENABLED=false` ở production.

### 4.5 Thêm job nền
Khai task và lịch trong `backend/app/workers/`; production chỉ được chạy **một** beat.

## 5. Sinh lại phụ lục (schema, API, giới hạn đầu vào, test)
```powershell
docker compose run --rm --no-deps -v "${PWD}/docs/handbook:/gen" -e PYTHONPATH=/app api python /gen/gen_appendix.py
```
Script dừng với lỗi nếu có bảng mới chưa được xếp nhóm trong `GROUPS` ([gen_appendix.py](gen_appendix.py)).

## 6. Cho AI tiếp quản
1. Đọc [README.md](README.md) theo thứ tự đề xuất, rồi [STATUS.md](STATUS.md).
2. Chạy `git status` trước khi sửa: có thể còn việc chưa commit.
3. Xác nhận bằng code trước khi tin tài liệu.
4. Không commit/push khi chưa được yêu cầu; push lên `main` sẽ **tự deploy** lên Render.
5. Không chạy `seed-demo --reset` nếu chưa được đồng ý.
6. Làm xong thì thêm một mục ở **đầu** [../WORKLOG.md](../WORKLOG.md) và cập nhật tài liệu liên quan.
