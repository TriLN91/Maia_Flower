# Phụ lục: Giới hạn dữ liệu đầu vào (sinh tự động)

> Từ schema OpenAPI của các request body. Chỉ gồm ràng buộc khai báo được; luật kiểm trong code (vd. chuẩn hóa SĐT, so hai trường) xem [backend/app/schemas/](../../backend/app/schemas/) và [BUSINESS.md](BUSINESS.md).

## AdjustIn

| Trường | Bắt buộc | Kiểu | Giới hạn | Ghi chú |
|---|---|---|---|---|
| `counted_quantity` | ✓ | integer | ≥ 0.0 | Số cành đếm được thực tế |
| `reason` | ✓ | string | dài ≥ 1; dài ≤ 500 |  |

## AssignIn

| Trường | Bắt buộc | Kiểu | Giới hạn | Ghi chú |
|---|---|---|---|---|
| `staff_id` | ✓ | integer |  |  |

## AssignmentIn

| Trường | Bắt buộc | Kiểu | Giới hạn | Ghi chú |
|---|---|---|---|---|
| `staff_id` | ✓ | integer |  |  |
| `role` | ✓ | string | dài ≥ 1; dài ≤ 60 |  |
| `starts_at` | ✓ | string | định dạng date-time |  |
| `ends_at` | ✓ | string | định dạng date-time |  |
| `note` |  | string | dài ≤ 300 |  |

## BatchCreate

| Trường | Bắt buộc | Kiểu | Giới hạn | Ghi chú |
|---|---|---|---|---|
| `flower_type_id` | ✓ | integer |  |  |
| `supplier_id` | ✓ | integer |  |  |
| `quantity` | ✓ | integer | ≥ 1.0; ≤ 100000.0 | Số cành nhận |
| `cost_per_stem` | ✓ | integer | ≥ 0.0; ≤ 1000000000.0 | Số tiền (VNĐ) |
| `received_at` |  | string | định dạng date-time | Mặc định là bây giờ. Không được ở tương lai. |
| `expected_expiry_at` |  | string | định dạng date-time | Mặc định = received_at + số ngày tươi của loại hoa |
| `note` |  | string | dài ≤ 500 |  |

## BatchUpdate

| Trường | Bắt buộc | Kiểu | Giới hạn | Ghi chú |
|---|---|---|---|---|
| `freshness_override` |  | number | ≥ 0.0; ≤ 1.0 |  |
| `expected_expiry_at` |  | string | định dạng date-time |  |
| `cost_per_stem` |  | integer | ≥ 0.0; ≤ 1000000000.0 |  |
| `note` |  | string | dài ≤ 500 |  |

## CartLineIn

| Trường | Bắt buộc | Kiểu | Giới hạn | Ghi chú |
|---|---|---|---|---|
| `template_id` | ✓ | integer |  |  |
| `quantity` | ✓ | integer | ≥ 1.0; ≤ 20.0 |  |

## CartQuoteIn

| Trường | Bắt buộc | Kiểu | Giới hạn | Ghi chú |
|---|---|---|---|---|
| `items` | ✓ | CartLineIn[] | số phần tử ≥ 1; số phần tử ≤ 10 |  |
| `delivery_quote_token` |  | string |  | Token từ /shop/delivery/quote — có thì tính luôn phí ship |
| `delivery_date` |  | string | định dạng date | Để tính phụ phí ngày lễ |

## CategoryCreate

| Trường | Bắt buộc | Kiểu | Giới hạn | Ghi chú |
|---|---|---|---|---|
| `name` | ✓ | string | dài ≥ 1; dài ≤ 120 |  |
| `slug` |  | string | dài ≥ 1; dài ≤ 140; mẫu ^[a-z0-9]+(?:-[a-z0-9]+)*$ |  |
| `description` |  | string | dài ≤ 2000 |  |
| `display_order` |  | integer | ≥ 0.0; ≤ 10000.0 |  |
| `is_active` |  | boolean |  |  |

## CategoryUpdate

| Trường | Bắt buộc | Kiểu | Giới hạn | Ghi chú |
|---|---|---|---|---|
| `name` |  | string | dài ≥ 1; dài ≤ 120 |  |
| `slug` |  | string | dài ≥ 1; dài ≤ 140; mẫu ^[a-z0-9]+(?:-[a-z0-9]+)*$ |  |
| `description` |  | string | dài ≤ 2000 |  |
| `display_order` |  | integer | ≥ 0.0; ≤ 10000.0 |  |
| `is_active` |  | boolean |  |  |

## ChangePasswordIn

| Trường | Bắt buộc | Kiểu | Giới hạn | Ghi chú |
|---|---|---|---|---|
| `current_password` | ✓ | string |  |  |
| `new_password` | ✓ | string | dài ≥ 8; dài ≤ 128 |  |

## ConvertIn

| Trường | Bắt buộc | Kiểu | Giới hạn | Ghi chú |
|---|---|---|---|---|
| `title` |  | string | dài ≥ 1; dài ≤ 200 |  |
| `contact_person` |  | string | dài ≤ 120 |  |
| `contact_phone` |  | string | mẫu ^\+?[0-9 .-]{8,20}$ |  |
| `teardown_required` |  | boolean |  |  |

## DecisionIn

| Trường | Bắt buộc | Kiểu | Giới hạn | Ghi chú |
|---|---|---|---|---|
| `note` |  | string | dài ≤ 500 |  |

## DeliveryQuoteIn

| Trường | Bắt buộc | Kiểu | Giới hạn | Ghi chú |
|---|---|---|---|---|
| `lat` | ✓ | number | ≥ -90.0; ≤ 90.0 |  |
| `lng` | ✓ | number | ≥ -180.0; ≤ 180.0 |  |
| `delivery_date` |  | string | định dạng date | Để tính phụ phí ngày lễ |
| `items` |  | CartLineIn[] | số phần tử ≤ 10 | Giỏ hàng (tùy chọn) để xét miễn phí ship |

## DeliverySettings

| Trường | Bắt buộc | Kiểu | Giới hạn | Ghi chú |
|---|---|---|---|---|
| `shop_address` |  | string | dài ≤ 300 |  |
| `shop_lat` |  | number | ≥ -90.0; ≤ 90.0 |  |
| `shop_lng` |  | number | ≥ -180.0; ≤ 180.0 |  |
| `base_km` |  | number | ≥ 0.0; ≤ 50.0 |  |
| `base_fee` |  | integer | ≥ 0.0; ≤ 1000000000.0 | Số tiền (VNĐ) |
| `tiers` |  | FeeTier[] | số phần tử ≥ 1; số phần tử ≤ 10 |  |
| `max_km` |  | number | ≤ 100.0; > 0.0 |  |
| `holiday_surcharge_pct` |  | integer | ≥ 0.0; ≤ 200.0 |  |
| `holidays` |  | string[] |  |  |
| `free_ship_min_subtotal` |  | integer | ≥ 0.0; ≤ 1000000000.0 |  |
| `free_ship_max_km` |  | number | ≥ 0.0; ≤ 100.0 |  |

## DiscardIn

| Trường | Bắt buộc | Kiểu | Giới hạn | Ghi chú |
|---|---|---|---|---|
| `reason` | ✓ | string | dài ≥ 1; dài ≤ 500 |  |

## DiscountTier

| Trường | Bắt buộc | Kiểu | Giới hạn | Ghi chú |
|---|---|---|---|---|
| `days_left_max` | ✓ | number | ≤ 14.0; > 0.0 |  |
| `pct` | ✓ | integer | ≥ 0.0; ≤ 90.0 |  |

## FeeTier

| Trường | Bắt buộc | Kiểu | Giới hạn | Ghi chú |
|---|---|---|---|---|
| `to_km` | ✓ | number | ≤ 100.0; > 0.0 |  |
| `per_km` | ✓ | integer | ≥ 0.0; ≤ 1000000000.0 | Số tiền (VNĐ) |

## FlowerTypeCreate

| Trường | Bắt buộc | Kiểu | Giới hạn | Ghi chú |
|---|---|---|---|---|
| `name` | ✓ | string | dài ≥ 1; dài ≤ 120 |  |
| `color` | ✓ | string | dài ≥ 1; dài ≤ 40 |  |
| `reference_cost` |  | integer | ≥ 0.0; ≤ 1000000000.0 | Số tiền (VNĐ) |
| `vase_life_days` | ✓ | integer | ≥ 1.0; ≤ 60.0 |  |
| `image_url` |  | string | dài ≥ 1; dài ≤ 2083; định dạng uri |  |

## FlowerTypeUpdate

| Trường | Bắt buộc | Kiểu | Giới hạn | Ghi chú |
|---|---|---|---|---|
| `name` |  | string | dài ≥ 1; dài ≤ 120 |  |
| `color` |  | string | dài ≥ 1; dài ≤ 40 |  |
| `reference_cost` |  | integer | ≥ 0.0; ≤ 1000000000.0 |  |
| `vase_life_days` |  | integer | ≥ 1.0; ≤ 60.0 |  |
| `image_url` |  | string | dài ≥ 1; dài ≤ 2083; định dạng uri |  |
| `is_active` |  | boolean |  |  |

## HolidayIn

| Trường | Bắt buộc | Kiểu | Giới hạn | Ghi chú |
|---|---|---|---|---|
| `name` | ✓ | string | dài ≥ 1; dài ≤ 120 |  |
| `multiplier` | ✓ | number | ≤ 50.0; > 0.0 |  |
| `month_day` |  | string |  | Lặp hằng năm, vd. 02-14 |
| `start_date` |  | string | định dạng date |  |
| `end_date` |  | string | định dạng date |  |
| `flower_type_id` |  | integer |  | Trống = mọi loại hoa |

## InquiryAdminCreate

| Trường | Bắt buộc | Kiểu | Giới hạn | Ghi chú |
|---|---|---|---|---|
| `customer_email` |  | string | dài ≤ 255 |  |
| `business_name` |  | string | dài ≤ 200 |  |
| `contact_preference` |  | phone / zalo / email |  |  |
| `category_id` |  | integer |  |  |
| `event_type_label` |  | string | dài ≤ 120 |  |
| `event_date` |  | string | định dạng date |  |
| `event_time` |  | string | định dạng time |  |
| `venue_name` |  | string | dài ≤ 200 |  |
| `venue_address` |  | string | dài ≤ 500 |  |
| `venue_lat` |  | number | ≥ -90.0; ≤ 90.0 |  |
| `venue_lng` |  | number | ≥ -180.0; ≤ 180.0 |  |
| `guest_count` |  | integer | ≥ 0.0; ≤ 100000.0 |  |
| `table_count` |  | integer | ≥ 0.0; ≤ 10000.0 |  |
| `zone_count` |  | integer | ≥ 0.0; ≤ 1000.0 |  |
| `preferred_flowers` |  | string | dài ≤ 500 |  |
| `preferred_colors` |  | string | dài ≤ 300 |  |
| `requirements` |  | string | dài ≤ 5000 |  |
| `requested_service_ids` |  | integer[] | số phần tử ≤ 30 |  |
| `package_id` |  | integer |  |  |
| `budget_min` |  | integer | ≥ 0.0; ≤ 1000000000.0 |  |
| `budget_max` |  | integer | ≥ 0.0; ≤ 1000000000.0 |  |
| `notes` |  | string | dài ≤ 5000 |  |
| `reference_image_urls` |  | string[] | số phần tử ≤ 10; mỗi phần tử: dài ≥ 1; mỗi phần tử: dài ≤ 2083; mỗi phần tử: định dạng uri |  |
| `customer_name` | ✓ | string | dài ≥ 1; dài ≤ 120 |  |
| `customer_phone` | ✓ | string | mẫu ^\+?[0-9 .-]{8,20}$ |  |
| `source` |  | phone / zalo / email / walk_in / admin |  |  |

## InquiryCreate

| Trường | Bắt buộc | Kiểu | Giới hạn | Ghi chú |
|---|---|---|---|---|
| `customer_email` |  | string | dài ≤ 255 |  |
| `business_name` |  | string | dài ≤ 200 |  |
| `contact_preference` |  | phone / zalo / email |  |  |
| `category_id` |  | integer |  |  |
| `event_type_label` |  | string | dài ≤ 120 |  |
| `event_date` |  | string | định dạng date |  |
| `event_time` |  | string | định dạng time |  |
| `venue_name` |  | string | dài ≤ 200 |  |
| `venue_address` |  | string | dài ≤ 500 |  |
| `venue_lat` |  | number | ≥ -90.0; ≤ 90.0 |  |
| `venue_lng` |  | number | ≥ -180.0; ≤ 180.0 |  |
| `guest_count` |  | integer | ≥ 0.0; ≤ 100000.0 |  |
| `table_count` |  | integer | ≥ 0.0; ≤ 10000.0 |  |
| `zone_count` |  | integer | ≥ 0.0; ≤ 1000.0 |  |
| `preferred_flowers` |  | string | dài ≤ 500 |  |
| `preferred_colors` |  | string | dài ≤ 300 |  |
| `requirements` |  | string | dài ≤ 5000 |  |
| `requested_service_ids` |  | integer[] | số phần tử ≤ 30 |  |
| `package_id` |  | integer |  |  |
| `budget_min` |  | integer | ≥ 0.0; ≤ 1000000000.0 |  |
| `budget_max` |  | integer | ≥ 0.0; ≤ 1000000000.0 |  |
| `notes` |  | string | dài ≤ 5000 |  |
| `reference_image_urls` |  | string[] | số phần tử ≤ 10; mỗi phần tử: dài ≥ 1; mỗi phần tử: dài ≤ 2083; mỗi phần tử: định dạng uri |  |
| `customer_name` | ✓ | string | dài ≥ 1; dài ≤ 120 |  |
| `customer_phone` | ✓ | string | mẫu ^\+?[0-9 .-]{8,20}$ |  |
| `website` |  | string | dài ≤ 200 |  |

## InquiryStatusIn

| Trường | Bắt buộc | Kiểu | Giới hạn | Ghi chú |
|---|---|---|---|---|
| `to_status` | ✓ | new / contacted / consultation / quotation_sent / negotiation / confirmed / completed / rejected / cancelled / archived |  |  |
| `note` |  | string | dài ≤ 500 |  |

## InquiryUpdate

| Trường | Bắt buộc | Kiểu | Giới hạn | Ghi chú |
|---|---|---|---|---|
| `customer_email` |  | string | dài ≤ 255 |  |
| `business_name` |  | string | dài ≤ 200 |  |
| `contact_preference` |  | phone / zalo / email |  |  |
| `category_id` |  | integer |  |  |
| `event_type_label` |  | string | dài ≤ 120 |  |
| `event_date` |  | string | định dạng date |  |
| `event_time` |  | string | định dạng time |  |
| `venue_name` |  | string | dài ≤ 200 |  |
| `venue_address` |  | string | dài ≤ 500 |  |
| `venue_lat` |  | number | ≥ -90.0; ≤ 90.0 |  |
| `venue_lng` |  | number | ≥ -180.0; ≤ 180.0 |  |
| `guest_count` |  | integer | ≥ 0.0; ≤ 100000.0 |  |
| `table_count` |  | integer | ≥ 0.0; ≤ 10000.0 |  |
| `zone_count` |  | integer | ≥ 0.0; ≤ 1000.0 |  |
| `preferred_flowers` |  | string | dài ≤ 500 |  |
| `preferred_colors` |  | string | dài ≤ 300 |  |
| `requirements` |  | string | dài ≤ 5000 |  |
| `requested_service_ids` |  | integer[] | số phần tử ≤ 30 |  |
| `package_id` |  | integer |  |  |
| `budget_min` |  | integer | ≥ 0.0; ≤ 1000000000.0 |  |
| `budget_max` |  | integer | ≥ 0.0; ≤ 1000000000.0 |  |
| `notes` |  | string | dài ≤ 5000 |  |
| `reference_image_urls` |  | string[] | số phần tử ≤ 10; mỗi phần tử: dài ≥ 1; mỗi phần tử: dài ≤ 2083; mỗi phần tử: định dạng uri |  |
| `customer_name` |  | string | dài ≥ 1; dài ≤ 120 |  |
| `customer_phone` |  | string | mẫu ^\+?[0-9 .-]{8,20}$ |  |

## LineFlowerIn

| Trường | Bắt buộc | Kiểu | Giới hạn | Ghi chú |
|---|---|---|---|---|
| `flower_type_id` | ✓ | integer |  |  |
| `stems_per_unit` | ✓ | integer | ≥ 1.0; ≤ 10000.0 |  |

## LineIn

| Trường | Bắt buộc | Kiểu | Giới hạn | Ghi chú |
|---|---|---|---|---|
| `kind` | ✓ | arrangement / service / labor / transport / setup / teardown / fee / other |  |  |
| `description` | ✓ | string | dài ≥ 1; dài ≤ 300 |  |
| `area` |  | string | dài ≤ 120 |  |
| `service_id` |  | integer |  |  |
| `template_id` |  | integer |  |  |
| `quantity` | ✓ | integer | ≥ 1.0; ≤ 100000.0 |  |
| `unit_label` |  | string | dài ≥ 1; dài ≤ 40 |  |
| `unit_price` | ✓ | integer | ≥ 0.0; ≤ 1000000000.0 | Số tiền (VNĐ) |
| `note` |  | string | dài ≤ 500 |  |
| `flowers` |  | LineFlowerIn[] | số phần tử ≤ 30 |  |

## LinePatch

| Trường | Bắt buộc | Kiểu | Giới hạn | Ghi chú |
|---|---|---|---|---|
| `kind` |  | arrangement / service / labor / transport / setup / teardown / fee / other |  |  |
| `description` |  | string | dài ≥ 1; dài ≤ 300 |  |
| `area` |  | string | dài ≤ 120 |  |
| `quantity` |  | integer | ≥ 1.0; ≤ 100000.0 |  |
| `unit_label` |  | string | dài ≥ 1; dài ≤ 40 |  |
| `unit_price` |  | integer | ≥ 0.0; ≤ 1000000000.0 |  |
| `note` |  | string | dài ≤ 500 |  |
| `flowers` |  | LineFlowerIn[] | số phần tử ≤ 30 |  |

## LinesReplace

| Trường | Bắt buộc | Kiểu | Giới hạn | Ghi chú |
|---|---|---|---|---|
| `lines` | ✓ | LineIn[] | số phần tử ≤ 200 |  |

## MediaUpdate

| Trường | Bắt buộc | Kiểu | Giới hạn | Ghi chú |
|---|---|---|---|---|
| `alt` | ✓ | string | dài ≤ 300 |  |

## NoteIn

| Trường | Bắt buộc | Kiểu | Giới hạn | Ghi chú |
|---|---|---|---|---|
| `note` | ✓ | string | dài ≥ 1; dài ≤ 5000 |  |

## OrderCreate

| Trường | Bắt buộc | Kiểu | Giới hạn | Ghi chú |
|---|---|---|---|---|
| `items` | ✓ | CartLineIn[] | số phần tử ≥ 1; số phần tử ≤ 10 |  |
| `customer_name` | ✓ | string | dài ≥ 1; dài ≤ 120 |  |
| `customer_phone` | ✓ | string | dài ≤ 20 |  |
| `recipient_name` |  | string | dài ≥ 1; dài ≤ 120 |  |
| `recipient_phone` |  | string | dài ≤ 20 |  |
| `delivery_address` | ✓ | string | dài ≥ 5; dài ≤ 500 |  |
| `delivery_quote_token` | ✓ | string |  | Token từ /shop/delivery/quote: chứa tọa độ + quãng đường đã được server ký |
| `delivery_date` | ✓ | string | định dạng date |  |
| `slot_id` | ✓ | integer |  |  |
| `card_message` |  | string | dài ≤ 300 |  |
| `note` |  | string | dài ≤ 500 |  |

## PackageCreate

| Trường | Bắt buộc | Kiểu | Giới hạn | Ghi chú |
|---|---|---|---|---|
| `description` |  | string | dài ≤ 5000 |  |
| `recurrence` |  | weekly / monthly |  |  |
| `price_from` |  | integer | ≥ 0.0; ≤ 1000000000.0 |  |
| `price_to` |  | integer | ≥ 0.0; ≤ 1000000000.0 |  |
| `pricing_notes` |  | string | dài ≤ 2000 |  |
| `min_order_amount` |  | integer | ≥ 0.0; ≤ 1000000000.0 |  |
| `duration_hours` |  | number | ≤ 744.0; > 0.0 |  |
| `decoration_areas` |  | string[] | số phần tử ≤ 30; mỗi phần tử: dài ≤ 120 |  |
| `image_urls` |  | string[] | số phần tử ≤ 10; mỗi phần tử: dài ≥ 1; mỗi phần tử: dài ≤ 2083; mỗi phần tử: định dạng uri |  |
| `is_customizable` |  | boolean |  |  |
| `is_active` |  | boolean |  |  |
| `display_order` |  | integer | ≥ 0.0; ≤ 10000.0 |  |
| `category_id` | ✓ | integer |  |  |
| `name` | ✓ | string | dài ≥ 1; dài ≤ 120 |  |
| `slug` |  | string | dài ≥ 1; dài ≤ 140; mẫu ^[a-z0-9]+(?:-[a-z0-9]+)*$ |  |
| `package_type` |  | one_time / recurring |  |  |
| `items` |  | PackageItemIn[] | số phần tử ≤ 50 |  |

## PackageItemIn

| Trường | Bắt buộc | Kiểu | Giới hạn | Ghi chú |
|---|---|---|---|---|
| `service_id` |  | integer |  |  |
| `template_id` |  | integer |  |  |
| `description` | ✓ | string | dài ≥ 1; dài ≤ 300 |  |
| `area` |  | string | dài ≤ 120 |  |
| `quantity` |  | integer | ≥ 1.0; ≤ 10000.0 |  |
| `unit_label` |  | string | dài ≥ 1; dài ≤ 40 |  |
| `is_optional` |  | boolean |  |  |

## PackageItemsReplace

| Trường | Bắt buộc | Kiểu | Giới hạn | Ghi chú |
|---|---|---|---|---|
| `items` | ✓ | PackageItemIn[] | số phần tử ≤ 50 |  |

## PackageUpdate

| Trường | Bắt buộc | Kiểu | Giới hạn | Ghi chú |
|---|---|---|---|---|
| `description` |  | string | dài ≤ 5000 |  |
| `recurrence` |  | weekly / monthly |  |  |
| `price_from` |  | integer | ≥ 0.0; ≤ 1000000000.0 |  |
| `price_to` |  | integer | ≥ 0.0; ≤ 1000000000.0 |  |
| `pricing_notes` |  | string | dài ≤ 2000 |  |
| `min_order_amount` |  | integer | ≥ 0.0; ≤ 1000000000.0 |  |
| `duration_hours` |  | number | ≤ 744.0; > 0.0 |  |
| `decoration_areas` |  | string[] | số phần tử ≤ 30; mỗi phần tử: dài ≤ 120 |  |
| `image_urls` |  | string[] | số phần tử ≤ 10; mỗi phần tử: dài ≥ 1; mỗi phần tử: dài ≤ 2083; mỗi phần tử: định dạng uri |  |
| `is_customizable` |  | boolean |  |  |
| `is_active` |  | boolean |  |  |
| `display_order` |  | integer | ≥ 0.0; ≤ 10000.0 |  |
| `category_id` |  | integer |  |  |
| `name` |  | string | dài ≥ 1; dài ≤ 120 |  |
| `slug` |  | string | dài ≥ 1; dài ≤ 140; mẫu ^[a-z0-9]+(?:-[a-z0-9]+)*$ |  |
| `package_type` |  | one_time / recurring |  |  |

## PaymentIn

| Trường | Bắt buộc | Kiểu | Giới hạn | Ghi chú |
|---|---|---|---|---|
| `kind` | ✓ | deposit / balance / refund |  |  |
| `amount` | ✓ | integer | ≤ 10000000000.0; > 0.0 |  |
| `method` |  | bank_transfer / cash / card / other |  |  |
| `reference` |  | string | dài ≤ 100 |  |
| `received_at` |  | string | định dạng date-time |  |
| `note` |  | string | dài ≤ 500 |  |

## PricingSettings

| Trường | Bắt buộc | Kiểu | Giới hạn | Ghi chú |
|---|---|---|---|---|
| `enabled` |  | boolean |  |  |
| `horizon_days` |  | number | ≤ 14.0; > 0.0 |  |
| `tiers` |  | DiscountTier[] | số phần tử ≥ 1; số phần tử ≤ 10 |  |
| `max_discount_pct` |  | integer | ≥ 0.0; ≤ 90.0 |  |
| `min_margin_pct` |  | integer | ≥ 0.0; ≤ 500.0 |  |
| `max_step_pct` |  | integer | ≥ 1.0; ≤ 100.0 |  |
| `demand_lookback_days` |  | integer | ≥ 1.0; ≤ 90.0 |  |
| `min_surplus_stems` |  | integer | ≥ 1.0; ≤ 500.0 |  |

## ProjectPatch

| Trường | Bắt buộc | Kiểu | Giới hạn | Ghi chú |
|---|---|---|---|---|
| `title` |  | string | dài ≥ 1; dài ≤ 200 |  |
| `event_starts_at` |  | string | định dạng date-time |  |
| `event_ends_at` |  | string | định dạng date-time |  |
| `venue_name` |  | string | dài ≤ 200 |  |
| `venue_address` |  | string | dài ≤ 500 |  |
| `contact_person` |  | string | dài ≤ 120 |  |
| `contact_phone` |  | string | mẫu ^\+?[0-9 .-]{8,20}$ |  |
| `requirements` |  | string | dài ≤ 5000 |  |
| `delivery_starts_at` |  | string | định dạng date-time |  |
| `delivery_ends_at` |  | string | định dạng date-time |  |
| `setup_starts_at` |  | string | định dạng date-time |  |
| `setup_ends_at` |  | string | định dạng date-time |  |
| `teardown_required` |  | boolean |  |  |
| `teardown_starts_at` |  | string | định dạng date-time |  |
| `teardown_ends_at` |  | string | định dạng date-time |  |
| `transport_notes` |  | string | dài ≤ 5000 |  |
| `internal_notes` |  | string | dài ≤ 5000 |  |
| `customer_notes` |  | string | dài ≤ 5000 |  |

## ProjectStatusIn

| Trường | Bắt buộc | Kiểu | Giới hạn | Ghi chú |
|---|---|---|---|---|
| `to_status` | ✓ | confirmed / planning / preparing / ready / delivering / setup / teardown / completed / cancelled |  |  |
| `note` |  | string | dài ≤ 500 |  |

## QuotationCreate

| Trường | Bắt buộc | Kiểu | Giới hạn | Ghi chú |
|---|---|---|---|---|
| `customer_email` |  | string | dài ≤ 255 |  |
| `business_name` |  | string | dài ≤ 200 |  |
| `event_title` |  | string | dài ≤ 200 |  |
| `category_id` |  | integer |  |  |
| `event_starts_at` |  | string | định dạng date-time |  |
| `event_ends_at` |  | string | định dạng date-time |  |
| `venue_name` |  | string | dài ≤ 200 |  |
| `venue_address` |  | string | dài ≤ 500 |  |
| `discount_amount` |  | integer | ≥ 0.0; ≤ 1000000000.0 |  |
| `tax_pct` |  | integer | ≥ 0.0; ≤ 20.0 |  |
| `deposit_pct` |  | integer | ≥ 0.0; ≤ 100.0 |  |
| `payment_terms` |  | string | dài ≤ 2000 |  |
| `valid_until` |  | string | định dạng date |  |
| `conditions` |  | string | dài ≤ 5000 |  |
| `customer_notes` |  | string | dài ≤ 5000 |  |
| `internal_notes` |  | string | dài ≤ 5000 |  |
| `inquiry_id` |  | integer |  |  |
| `package_id` |  | integer |  |  |
| `customer_name` |  | string | dài ≥ 1; dài ≤ 120 |  |
| `customer_phone` |  | string | mẫu ^\+?[0-9 .-]{8,20}$ |  |
| `lines` |  | LineIn[] | số phần tử ≤ 200 |  |

## RecipeReplace

| Trường | Bắt buộc | Kiểu | Giới hạn | Ghi chú |
|---|---|---|---|---|
| `items` | ✓ | TemplateItemIn[] | số phần tử ≥ 1; số phần tử ≤ 30 |  |

## ReleaseIn

| Trường | Bắt buộc | Kiểu | Giới hạn | Ghi chú |
|---|---|---|---|---|
| `reason` | ✓ | string | dài ≥ 1; dài ≤ 500 |  |

## ReserveIn

| Trường | Bắt buộc | Kiểu | Giới hạn | Ghi chú |
|---|---|---|---|---|
| `override_deposit` |  | boolean |  |  |
| `note` |  | string | dài ≤ 500 |  |

## SendIn

| Trường | Bắt buộc | Kiểu | Giới hạn | Ghi chú |
|---|---|---|---|---|
| `valid_until` |  | string | định dạng date |  |

## ServiceCreate

| Trường | Bắt buộc | Kiểu | Giới hạn | Ghi chú |
|---|---|---|---|---|
| `description` |  | string | dài ≤ 5000 |  |
| `scope` |  | string | dài ≤ 5000 |  |
| `image_urls` |  | string[] | số phần tử ≤ 10; mỗi phần tử: dài ≥ 1; mỗi phần tử: dài ≤ 2083; mỗi phần tử: định dạng uri |  |
| `event_type_slugs` |  | string[] | số phần tử ≤ 20; mỗi phần tử: dài ≥ 1; mỗi phần tử: dài ≤ 140; mỗi phần tử: mẫu ^[a-z0-9]+(?:-[a-z0-9]+)*$ |  |
| `pricing_model` |  | fixed / per_unit / per_table / per_area / recurring / quote |  |  |
| `starting_price` |  | integer | ≥ 0.0; ≤ 1000000000.0 |  |
| `unit_label` |  | string | dài ≥ 1; dài ≤ 40 |  |
| `prep_days` |  | integer | ≥ 0.0; ≤ 365.0 |  |
| `attributes` |  | object |  |  |
| `is_available` |  | boolean |  |  |
| `is_active` |  | boolean |  |  |
| `display_order` |  | integer | ≥ 0.0; ≤ 10000.0 |  |
| `notes` |  | string | dài ≤ 5000 |  |
| `category_id` | ✓ | integer |  |  |
| `name` | ✓ | string | dài ≥ 1; dài ≤ 120 |  |
| `slug` |  | string | dài ≥ 1; dài ≤ 140; mẫu ^[a-z0-9]+(?:-[a-z0-9]+)*$ |  |

## ServiceUpdate

| Trường | Bắt buộc | Kiểu | Giới hạn | Ghi chú |
|---|---|---|---|---|
| `description` |  | string | dài ≤ 5000 |  |
| `scope` |  | string | dài ≤ 5000 |  |
| `image_urls` |  | string[] | số phần tử ≤ 10; mỗi phần tử: dài ≥ 1; mỗi phần tử: dài ≤ 2083; mỗi phần tử: định dạng uri |  |
| `event_type_slugs` |  | string[] | số phần tử ≤ 20; mỗi phần tử: dài ≥ 1; mỗi phần tử: dài ≤ 140; mỗi phần tử: mẫu ^[a-z0-9]+(?:-[a-z0-9]+)*$ |  |
| `pricing_model` |  | fixed / per_unit / per_table / per_area / recurring / quote |  |  |
| `starting_price` |  | integer | ≥ 0.0; ≤ 1000000000.0 |  |
| `unit_label` |  | string | dài ≥ 1; dài ≤ 40 |  |
| `prep_days` |  | integer | ≥ 0.0; ≤ 365.0 |  |
| `attributes` |  | object |  |  |
| `is_available` |  | boolean |  |  |
| `is_active` |  | boolean |  |  |
| `display_order` |  | integer | ≥ 0.0; ≤ 10000.0 |  |
| `notes` |  | string | dài ≤ 5000 |  |
| `category_id` |  | integer |  |  |
| `name` |  | string | dài ≥ 1; dài ≤ 120 |  |
| `slug` |  | string | dài ≥ 1; dài ≤ 140; mẫu ^[a-z0-9]+(?:-[a-z0-9]+)*$ |  |

## SlotDayIn

| Trường | Bắt buộc | Kiểu | Giới hạn | Ghi chú |
|---|---|---|---|---|
| `capacity` |  | integer | ≥ 0.0; ≤ 500.0 |  |
| `is_closed` |  | boolean |  |  |

## SlotIn

| Trường | Bắt buộc | Kiểu | Giới hạn | Ghi chú |
|---|---|---|---|---|
| `start_time` | ✓ | string | định dạng time |  |
| `end_time` | ✓ | string | định dạng time |  |
| `default_capacity` | ✓ | integer | ≥ 0.0; ≤ 500.0 |  |

## SlotUpdate

| Trường | Bắt buộc | Kiểu | Giới hạn | Ghi chú |
|---|---|---|---|---|
| `default_capacity` |  | integer | ≥ 0.0; ≤ 500.0 |  |
| `is_active` |  | boolean |  |  |

## StaffCreate

| Trường | Bắt buộc | Kiểu | Giới hạn | Ghi chú |
|---|---|---|---|---|
| `email` | ✓ | string | định dạng email |  |
| `full_name` | ✓ | string | dài ≥ 1; dài ≤ 120 |  |
| `password` | ✓ | string | dài ≥ 8; dài ≤ 128 |  |
| `role` |  | staff / owner |  |  |

## StaffUpdate

| Trường | Bắt buộc | Kiểu | Giới hạn | Ghi chú |
|---|---|---|---|---|
| `full_name` |  | string | dài ≥ 1; dài ≤ 120 |  |
| `role` |  | staff / owner |  |  |
| `is_active` |  | boolean |  |  |
| `password` |  | string | dài ≥ 8; dài ≤ 128 |  |

## SupplierCreate

| Trường | Bắt buộc | Kiểu | Giới hạn | Ghi chú |
|---|---|---|---|---|
| `name` | ✓ | string | dài ≥ 1; dài ≤ 120 |  |
| `phone` |  | string | mẫu ^\+?[0-9 .-]{8,20}$ |  |
| `note` |  | string | dài ≤ 2000 |  |

## SupplierUpdate

| Trường | Bắt buộc | Kiểu | Giới hạn | Ghi chú |
|---|---|---|---|---|
| `name` |  | string | dài ≥ 1; dài ≤ 120 |  |
| `phone` |  | string | mẫu ^\+?[0-9 .-]{8,20}$ |  |
| `note` |  | string | dài ≤ 2000 |  |
| `is_active` |  | boolean |  |  |

## TemplateCreate

| Trường | Bắt buộc | Kiểu | Giới hạn | Ghi chú |
|---|---|---|---|---|
| `name` | ✓ | string | dài ≥ 1; dài ≤ 120 |  |
| `slug` |  | string | dài ≥ 1; dài ≤ 140; mẫu ^[a-z0-9]+(?:-[a-z0-9]+)*$ | Bỏ trống để tự sinh từ tên |
| `description` |  | string | dài ≤ 5000 |  |
| `image_url` |  | string | dài ≥ 1; dài ≤ 2083; định dạng uri |  |
| `price` | ✓ | integer | ≤ 1000000000.0; > 0.0 | Số tiền (VNĐ) |
| `discount_locked` |  | boolean |  |  |
| `items` | ✓ | TemplateItemIn[] | số phần tử ≥ 1; số phần tử ≤ 30 |  |

## TemplateItemIn

| Trường | Bắt buộc | Kiểu | Giới hạn | Ghi chú |
|---|---|---|---|---|
| `flower_type_id` | ✓ | integer |  |  |
| `quantity` | ✓ | integer | ≥ 1.0; ≤ 500.0 |  |

## TemplateUpdate

| Trường | Bắt buộc | Kiểu | Giới hạn | Ghi chú |
|---|---|---|---|---|
| `name` |  | string | dài ≥ 1; dài ≤ 120 |  |
| `slug` |  | string | dài ≥ 1; dài ≤ 140; mẫu ^[a-z0-9]+(?:-[a-z0-9]+)*$ |  |
| `description` |  | string | dài ≤ 5000 |  |
| `image_url` |  | string | dài ≥ 1; dài ≤ 2083; định dạng uri |  |
| `price` |  | integer | ≤ 1000000000.0; > 0.0 |  |
| `discount_locked` |  | boolean |  |  |
| `is_active` |  | boolean |  |  |

## TransitionIn

| Trường | Bắt buộc | Kiểu | Giới hạn | Ghi chú |
|---|---|---|---|---|
| `to_status` | ✓ | pending_payment / paid / preparing / delivering / completed / cancelled / expired / needs_refund |  |  |
| `note` |  | string | dài ≤ 500 |  |

## VersionPatch

| Trường | Bắt buộc | Kiểu | Giới hạn | Ghi chú |
|---|---|---|---|---|
| `customer_email` |  | string | dài ≤ 255 |  |
| `business_name` |  | string | dài ≤ 200 |  |
| `event_title` |  | string | dài ≤ 200 |  |
| `category_id` |  | integer |  |  |
| `event_starts_at` |  | string | định dạng date-time |  |
| `event_ends_at` |  | string | định dạng date-time |  |
| `venue_name` |  | string | dài ≤ 200 |  |
| `venue_address` |  | string | dài ≤ 500 |  |
| `discount_amount` |  | integer | ≥ 0.0; ≤ 1000000000.0 |  |
| `tax_pct` |  | integer | ≥ 0.0; ≤ 20.0 |  |
| `deposit_pct` |  | integer | ≥ 0.0; ≤ 100.0 |  |
| `payment_terms` |  | string | dài ≤ 2000 |  |
| `valid_until` |  | string | định dạng date |  |
| `conditions` |  | string | dài ≤ 5000 |  |
| `customer_notes` |  | string | dài ≤ 5000 |  |
| `internal_notes` |  | string | dài ≤ 5000 |  |
| `customer_name` |  | string | dài ≥ 1; dài ≤ 120 |  |
| `customer_phone` |  | string | mẫu ^\+?[0-9 .-]{8,20}$ |  |

## WasteIn

| Trường | Bắt buộc | Kiểu | Giới hạn | Ghi chú |
|---|---|---|---|---|
| `quantity` | ✓ | integer | ≥ 1.0 |  |
| `reason` | ✓ | string | dài ≥ 1; dài ≤ 500 |  |

