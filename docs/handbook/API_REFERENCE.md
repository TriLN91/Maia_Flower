# Phụ lục: Danh sách API (sinh tự động)

> Sinh từ OpenAPI của app: **141 endpoint** (cấu hình dev, có `/mock-gateway`). Chi tiết trường: Swagger `/docs`.
> Cột **Quyền**: `công khai` / `staff` (thợ + chủ shop) / `owner` (chỉ chủ shop); vài quy tắc được kiểm thêm trong service, xem [API.md](API.md). `*` = tham số bắt buộc. Không sửa tay file này; hãy sinh lại.

## health

| Method | Path | Quyền | Query / header | Body | Response |
|---|---|---|---|---|---|
| GET | `/api/v1/health` | công khai |  |  | 200 object |

## auth

| Method | Path | Quyền | Query / header | Body | Response |
|---|---|---|---|---|---|
| POST | `/api/v1/auth/login` | công khai |  | Body_login_api_v1_auth_login_post | 200 TokenOut |
| GET | `/api/v1/auth/me` | staff |  |  | 200 StaffOut |
| POST | `/api/v1/auth/change-password` | staff |  | ChangePasswordIn | 204  |

## staff

| Method | Path | Quyền | Query / header | Body | Response |
|---|---|---|---|---|---|
| GET | `/api/v1/staff` | owner |  |  | 200 StaffOut[] |
| POST | `/api/v1/staff` | owner |  | StaffCreate | 201 StaffOut |
| GET | `/api/v1/staff/{user_id}` | owner |  |  | 200 StaffOut |
| PATCH | `/api/v1/staff/{user_id}` | owner |  | StaffUpdate | 200 StaffOut |

## admin: flower types

| Method | Path | Quyền | Query / header | Body | Response |
|---|---|---|---|---|---|
| GET | `/api/v1/admin/flower-types` | staff | q, is_active |  | 200 FlowerTypeOut[] |
| POST | `/api/v1/admin/flower-types` | owner |  | FlowerTypeCreate | 201 FlowerTypeOut |
| GET | `/api/v1/admin/flower-types/{flower_type_id}` | staff |  |  | 200 FlowerTypeOut |
| DELETE | `/api/v1/admin/flower-types/{flower_type_id}` | owner |  |  | 204  |
| PATCH | `/api/v1/admin/flower-types/{flower_type_id}` | owner |  | FlowerTypeUpdate | 200 FlowerTypeOut |

## admin: suppliers

| Method | Path | Quyền | Query / header | Body | Response |
|---|---|---|---|---|---|
| GET | `/api/v1/admin/suppliers` | staff | q, is_active |  | 200 SupplierOut[] |
| POST | `/api/v1/admin/suppliers` | owner |  | SupplierCreate | 201 SupplierOut |
| GET | `/api/v1/admin/suppliers/{supplier_id}` | staff |  |  | 200 SupplierOut |
| DELETE | `/api/v1/admin/suppliers/{supplier_id}` | owner |  |  | 204  |
| PATCH | `/api/v1/admin/suppliers/{supplier_id}` | owner |  | SupplierUpdate | 200 SupplierOut |

## admin: templates

| Method | Path | Quyền | Query / header | Body | Response |
|---|---|---|---|---|---|
| GET | `/api/v1/admin/templates` | staff | q, is_active |  | 200 TemplateAdminOut[] |
| POST | `/api/v1/admin/templates` | owner |  | TemplateCreate | 201 TemplateAdminOut |
| GET | `/api/v1/admin/templates/{template_id}` | staff |  |  | 200 TemplateAdminOut |
| PATCH | `/api/v1/admin/templates/{template_id}` | owner |  | TemplateUpdate | 200 TemplateAdminOut |
| DELETE | `/api/v1/admin/templates/{template_id}` | owner |  |  | 204  |
| PUT | `/api/v1/admin/templates/{template_id}/items` | owner |  | RecipeReplace | 200 TemplateAdminOut |
| GET | `/api/v1/admin/templates/{template_id}/price-history` | owner |  |  | 200 PriceHistoryOut[] |
| GET | `/api/v1/admin/templates/{template_id}/cost` | owner |  |  | 200 TemplateCostOut |

## admin: inventory

| Method | Path | Quyền | Query / header | Body | Response |
|---|---|---|---|---|---|
| POST | `/api/v1/admin/batches` | staff |  | BatchCreate | 201 BatchOut |
| GET | `/api/v1/admin/batches` | staff | flower_type_id, status |  | 200 BatchOut[] |
| GET | `/api/v1/admin/batches/{batch_id}` | staff |  |  | 200 BatchOut |
| PATCH | `/api/v1/admin/batches/{batch_id}` | staff |  | BatchUpdate | 200 BatchOut |
| POST | `/api/v1/admin/batches/{batch_id}/waste` | staff |  | WasteIn | 200 BatchOut |
| POST | `/api/v1/admin/batches/{batch_id}/discard` | owner |  | DiscardIn | 200 BatchOut |
| POST | `/api/v1/admin/batches/{batch_id}/adjust` | owner |  | AdjustIn | 200 BatchOut |
| GET | `/api/v1/admin/batches/{batch_id}/movements` | staff |  |  | 200 MovementOut[] |
| GET | `/api/v1/admin/inventory` | staff |  |  | 200 FlowerStock[] |
| GET | `/api/v1/admin/inventory/audit` | owner |  |  | 200 LedgerAuditOut |

## shop

| Method | Path | Quyền | Query / header | Body | Response |
|---|---|---|---|---|---|
| GET | `/api/v1/shop/templates` | công khai | limit, offset, min_price, max_price, sort |  | 200 Page_TemplatePublicOut_ |
| GET | `/api/v1/shop/templates/fresh-today` | công khai | limit |  | 200 TemplatePublicOut[] |
| GET | `/api/v1/shop/templates/{slug}` | công khai |  |  | 200 TemplatePublicOut |

## shop: checkout

| Method | Path | Quyền | Query / header | Body | Response |
|---|---|---|---|---|---|
| POST | `/api/v1/shop/cart/quote` | công khai |  | CartQuoteIn | 200 CartQuoteOut |
| GET | `/api/v1/shop/delivery-slots` | công khai | date* |  | 200 SlotAvailabilityOut[] |
| POST | `/api/v1/shop/orders` | công khai | Idempotency-Key* | OrderCreate | 201 OrderCreatedOut |
| GET | `/api/v1/shop/orders/track/{token}` | công khai |  |  | 200 OrderPublicOut |

## admin: orders

| Method | Path | Quyền | Query / header | Body | Response |
|---|---|---|---|---|---|
| GET | `/api/v1/admin/orders` | staff | status, delivery_date, q, limit, offset |  | 200 Page_OrderSummaryOut_ |
| GET | `/api/v1/admin/orders/{order_id}` | staff |  |  | 200 OrderAdminOut |
| POST | `/api/v1/admin/orders/{order_id}/transition` | staff |  | TransitionIn | 200 OrderAdminOut |

## shop: delivery

| Method | Path | Quyền | Query / header | Body | Response |
|---|---|---|---|---|---|
| GET | `/api/v1/shop/info` | công khai |  |  | 200 ShopInfoOut |
| GET | `/api/v1/shop/address/autocomplete` | công khai | q* |  | 200 SuggestionOut[] |
| GET | `/api/v1/shop/address/place/{place_id}` | công khai |  |  | 200 PlaceOut |
| POST | `/api/v1/shop/delivery/quote` | công khai |  | DeliveryQuoteIn | 200 DeliveryQuoteOut |

## admin: delivery

| Method | Path | Quyền | Query / header | Body | Response |
|---|---|---|---|---|---|
| GET | `/api/v1/admin/delivery-slots` | staff |  |  | 200 SlotOut[] |
| POST | `/api/v1/admin/delivery-slots` | owner |  | SlotIn | 201 SlotOut |
| PATCH | `/api/v1/admin/delivery-slots/{slot_id}` | owner |  | SlotUpdate | 200 SlotOut |
| DELETE | `/api/v1/admin/delivery-slots/{slot_id}` | owner |  |  | 204  |
| GET | `/api/v1/admin/delivery-slot-days` | staff | date* |  | 200 SlotDayOut[] |
| PUT | `/api/v1/admin/delivery-slots/{slot_id}/days/{day}` | owner |  | SlotDayIn | 200 SlotDayOut |

## admin: settings

| Method | Path | Quyền | Query / header | Body | Response |
|---|---|---|---|---|---|
| GET | `/api/v1/admin/settings/delivery` | owner |  |  | 200 DeliverySettings |
| PUT | `/api/v1/admin/settings/delivery` | owner |  | DeliverySettings | 200 DeliverySettings |

## payments

| Method | Path | Quyền | Query / header | Body | Response |
|---|---|---|---|---|---|
| POST | `/api/v1/shop/orders/track/{token}/pay` | công khai |  |  | 200 PayOut |
| GET | `/api/v1/payments/mock/ipn` | công khai |  |  | 200 IpnOut |
| GET | `/api/v1/payments/mock/return` | công khai |  |  | 200 ReturnOut |

## admin: pricing

| Method | Path | Quyền | Query / header | Body | Response |
|---|---|---|---|---|---|
| GET | `/api/v1/admin/urgency` | staff |  |  | 200 UrgencyOut[] |
| GET | `/api/v1/admin/templates/{template_id}/discount-log` | staff |  |  | 200 DiscountLogOut[] |
| POST | `/api/v1/admin/pricing/recompute` | owner |  |  | 200 RecomputeOut |
| GET | `/api/v1/admin/settings/pricing` | owner |  |  | 200 PricingSettings |
| PUT | `/api/v1/admin/settings/pricing` | owner |  | PricingSettings | 200 PricingSettings |

## admin: forecast

| Method | Path | Quyền | Query / header | Body | Response |
|---|---|---|---|---|---|
| GET | `/api/v1/admin/forecast` | staff | flower_type_id, days |  | 200 FlowerForecastOut[] |
| POST | `/api/v1/admin/forecast/recompute` | owner |  |  | 200 object |
| GET | `/api/v1/admin/restock-suggestions` | staff | date, cover_days, safety_pct |  | 200 RestockOut[] |
| GET | `/api/v1/admin/forecast/backtest` | owner | days, horizon |  | 200 BacktestOut |
| GET | `/api/v1/admin/holiday-factors` | staff |  |  | 200 HolidayOut[] |
| POST | `/api/v1/admin/holiday-factors` | owner |  | HolidayIn | 201 HolidayOut |
| PUT | `/api/v1/admin/holiday-factors/{holiday_id}` | owner |  | HolidayIn | 200 HolidayOut |
| DELETE | `/api/v1/admin/holiday-factors/{holiday_id}` | owner |  |  | 204  |

## admin: event catalog

| Method | Path | Quyền | Query / header | Body | Response |
|---|---|---|---|---|---|
| GET | `/api/v1/admin/events/categories` | staff |  |  | 200 CategoryOut[] |
| POST | `/api/v1/admin/events/categories` | owner |  | CategoryCreate | 201 CategoryOut |
| GET | `/api/v1/admin/events/categories/{category_id}` | staff |  |  | 200 CategoryOut |
| PATCH | `/api/v1/admin/events/categories/{category_id}` | owner |  | CategoryUpdate | 200 CategoryOut |
| DELETE | `/api/v1/admin/events/categories/{category_id}` | owner |  |  | 204  |
| GET | `/api/v1/admin/events/services` | staff | category_id, event_type, is_active, q, sort, limit, offset |  | 200 Page_ServiceAdminOut_ |
| POST | `/api/v1/admin/events/services` | owner |  | ServiceCreate | 201 ServiceAdminOut |
| GET | `/api/v1/admin/events/services/{service_id}` | staff |  |  | 200 ServiceAdminOut |
| PATCH | `/api/v1/admin/events/services/{service_id}` | owner |  | ServiceUpdate | 200 ServiceAdminOut |
| DELETE | `/api/v1/admin/events/services/{service_id}` | owner |  |  | 204  |
| GET | `/api/v1/admin/events/packages` | staff | category_id, package_type, is_active, q, sort, limit, offset |  | 200 Page_PackageAdminOut_ |
| POST | `/api/v1/admin/events/packages` | owner |  | PackageCreate | 201 PackageAdminOut |
| GET | `/api/v1/admin/events/packages/{package_id}` | staff |  |  | 200 PackageAdminOut |
| PATCH | `/api/v1/admin/events/packages/{package_id}` | owner |  | PackageUpdate | 200 PackageAdminOut |
| DELETE | `/api/v1/admin/events/packages/{package_id}` | owner |  |  | 204  |
| PUT | `/api/v1/admin/events/packages/{package_id}/items` | owner |  | PackageItemsReplace | 200 PackageAdminOut |

## admin: event inquiries

| Method | Path | Quyền | Query / header | Body | Response |
|---|---|---|---|---|---|
| GET | `/api/v1/admin/events/inquiries` | owner | status, category_id, assigned_to_id, event_from, event_to, q, sort, limit, offset |  | 200 Page_InquirySummaryOut_ |
| POST | `/api/v1/admin/events/inquiries` | owner |  | InquiryAdminCreate | 201 InquiryAdminOut |
| GET | `/api/v1/admin/events/inquiries/{inquiry_id}` | owner |  |  | 200 InquiryAdminOut |
| PATCH | `/api/v1/admin/events/inquiries/{inquiry_id}` | owner |  | InquiryUpdate | 200 InquiryAdminOut |
| POST | `/api/v1/admin/events/inquiries/{inquiry_id}/status` | owner |  | InquiryStatusIn | 200 InquiryAdminOut |
| POST | `/api/v1/admin/events/inquiries/{inquiry_id}/assign` | owner |  | AssignIn | 200 InquiryAdminOut |
| POST | `/api/v1/admin/events/inquiries/{inquiry_id}/notes` | owner |  | NoteIn | 201 ActivityOut |
| GET | `/api/v1/admin/events/inquiries/{inquiry_id}/history` | owner |  |  | 200 ActivityOut[] |

## admin: event quotations

| Method | Path | Quyền | Query / header | Body | Response |
|---|---|---|---|---|---|
| GET | `/api/v1/admin/events/quotations` | owner | status, inquiry_id, q, sort, limit, offset |  | 200 Page_QuotationSummaryOut_ |
| POST | `/api/v1/admin/events/quotations` | owner |  | QuotationCreate | 201 QuotationOut |
| GET | `/api/v1/admin/events/quotations/{quotation_id}` | owner |  |  | 200 QuotationOut |
| PATCH | `/api/v1/admin/events/quotations/{quotation_id}` | owner |  | VersionPatch | 200 QuotationOut |
| PUT | `/api/v1/admin/events/quotations/{quotation_id}/lines` | owner |  | LinesReplace | 200 QuotationOut |
| POST | `/api/v1/admin/events/quotations/{quotation_id}/lines` | owner |  | LineIn | 201 QuotationOut |
| PATCH | `/api/v1/admin/events/quotations/{quotation_id}/lines/{line_id}` | owner |  | LinePatch | 200 QuotationOut |
| DELETE | `/api/v1/admin/events/quotations/{quotation_id}/lines/{line_id}` | owner |  |  | 200 QuotationOut |
| POST | `/api/v1/admin/events/quotations/{quotation_id}/send` | owner |  | SendIn | 200 QuotationOut |
| POST | `/api/v1/admin/events/quotations/{quotation_id}/revise` | owner |  |  | 201 QuotationOut |
| POST | `/api/v1/admin/events/quotations/{quotation_id}/accept` | owner |  | DecisionIn | 200 QuotationOut |
| POST | `/api/v1/admin/events/quotations/{quotation_id}/reject` | owner |  | DecisionIn | 200 QuotationOut |
| POST | `/api/v1/admin/events/quotations/{quotation_id}/convert` | owner |  | ConvertIn | 201 ProjectAdminOut |

## admin: event projects

| Method | Path | Quyền | Query / header | Body | Response |
|---|---|---|---|---|---|
| GET | `/api/v1/admin/events/projects` | staff | status, date_from, date_to, mine, q, sort, limit, offset |  | 200 Page_ProjectSummaryOut_ |
| GET | `/api/v1/admin/events/projects/{project_id}` | staff |  |  | 200 ProjectAdminOut \| ProjectOpsOut |
| PATCH | `/api/v1/admin/events/projects/{project_id}` | owner |  | ProjectPatch | 200 ProjectAdminOut |
| POST | `/api/v1/admin/events/projects/{project_id}/status` | staff |  | ProjectStatusIn | 200 ProjectAdminOut \| ProjectOpsOut |
| GET | `/api/v1/admin/events/projects/{project_id}/history` | owner |  |  | 200 ActivityOut[] |
| POST | `/api/v1/admin/events/projects/{project_id}/notes` | owner |  | NoteIn | 201 ActivityOut |
| POST | `/api/v1/admin/events/projects/{project_id}/assignments` | owner |  | AssignmentIn | 201 AssignmentOut |
| DELETE | `/api/v1/admin/events/projects/{project_id}/assignments/{assignment_id}` | owner |  |  | 204  |
| POST | `/api/v1/admin/events/projects/{project_id}/payments` | owner |  | PaymentIn | 201 ProjectAdminOut |
| GET | `/api/v1/admin/events/projects/{project_id}/stock` | staff |  |  | 200 RequirementsOut |
| GET | `/api/v1/admin/events/projects/{project_id}/stock/allocations` | staff |  |  | 200 app__schemas__events__AllocationOut[] |
| POST | `/api/v1/admin/events/projects/{project_id}/stock/reserve` | owner |  | ReserveIn | 200 ProjectAdminOut |
| POST | `/api/v1/admin/events/projects/{project_id}/stock/release` | owner |  | ReleaseIn | 200 ProjectAdminOut |

## shop: events

| Method | Path | Quyền | Query / header | Body | Response |
|---|---|---|---|---|---|
| GET | `/api/v1/shop/events/categories` | công khai |  |  | 200 CategoryOut[] |
| GET | `/api/v1/shop/events/services` | công khai | category, event_type, q, sort, limit, offset |  | 200 Page_ServicePublicOut_ |
| GET | `/api/v1/shop/events/services/{slug}` | công khai |  |  | 200 ServicePublicOut |
| GET | `/api/v1/shop/events/packages` | công khai | category, package_type, sort, limit, offset |  | 200 Page_PackagePublicOut_ |
| GET | `/api/v1/shop/events/packages/{slug}` | công khai |  |  | 200 PackagePublicOut |
| POST | `/api/v1/shop/events/inquiries` | công khai |  | InquiryCreate | 201 InquiryCreatedOut |
| GET | `/api/v1/shop/events/inquiries/track/{token}` | công khai |  |  | 200 InquiryPublicOut |
| GET | `/api/v1/shop/events/quotations/{token}` | công khai |  |  | 200 QuotationPublicOut |
| POST | `/api/v1/shop/events/quotations/{token}/accept` | công khai |  | DecisionIn | 200 QuotationPublicOut |
| POST | `/api/v1/shop/events/quotations/{token}/reject` | công khai |  | DecisionIn | 200 QuotationPublicOut |

## admin: media

| Method | Path | Quyền | Query / header | Body | Response |
|---|---|---|---|---|---|
| GET | `/api/v1/admin/media` | staff | limit, offset |  | 200 Page_MediaOut_ |
| POST | `/api/v1/admin/media` | owner |  | Body_upload_media_api_v1_admin_media_post | 201 MediaOut |
| PATCH | `/api/v1/admin/media/{asset_id}` | owner |  | MediaUpdate | 200 MediaOut |
| DELETE | `/api/v1/admin/media/{asset_id}` | owner |  |  | 204  |

## shop: media

| Method | Path | Quyền | Query / header | Body | Response |
|---|---|---|---|---|---|
| GET | `/api/v1/media/{asset_id}` | công khai | if-none-match |  | 200  |

## mock payment gateway

| Method | Path | Quyền | Query / header | Body | Response |
|---|---|---|---|---|---|
| GET | `/mock-gateway/pay` | công khai |  |  | 200 string |
| POST | `/mock-gateway/pay/complete` | công khai |  | Body_complete_mock_gateway_pay_complete_post | 200  |

