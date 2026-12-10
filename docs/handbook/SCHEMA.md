# Phụ lục: Từ điển dữ liệu (sinh tự động)

> Sinh từ `Base.metadata` ([backend/app/models/](../../backend/app/models/)). 37 bảng.
> Ý nghĩa nghiệp vụ và sơ đồ quan hệ: [DATABASE.md](DATABASE.md). Không sửa tay file này khi đổi model; hãy sinh lại (xem [DEVELOPMENT.md](DEVELOPMENT.md)).

Ký hiệu cột **Khóa**: PK = khóa chính, FK = khóa ngoại (kèm `ondelete`), U = unique, I = có index.

## Người dùng & cài đặt

### `staff_users`

| Cột | Kiểu | Null | Khóa | Mặc định |
|---|---|---|---|---|
| `id` | INTEGER |  | PK |  |
| `email` | VARCHAR(255) |  | U, I |  |
| `password_hash` | VARCHAR(255) |  |  |  |
| `full_name` | VARCHAR(120) |  |  |  |
| `role` | VARCHAR(20) (staff, owner) |  |  | app: `staff` |
| `is_active` | BOOLEAN |  |  | DB: `true` |
| `created_at` | TIMESTAMP WITH TIME ZONE |  |  | DB: `now()` |
| `updated_at` | TIMESTAMP WITH TIME ZONE |  |  | DB: `now()` |

### `shop_settings`

| Cột | Kiểu | Null | Khóa | Mặc định |
|---|---|---|---|---|
| `key` | VARCHAR(50) |  | PK |  |
| `value` | JSONB |  |  |  |
| `updated_by_id` | INTEGER | ✓ | FK → `staff_users.id` (SET NULL) |  |
| `updated_at` | TIMESTAMP WITH TIME ZONE |  |  | DB: `now()` |

## Danh mục bán lẻ

### `flower_types`

| Cột | Kiểu | Null | Khóa | Mặc định |
|---|---|---|---|---|
| `id` | INTEGER |  | PK |  |
| `name` | VARCHAR(120) |  | U |  |
| `color` | VARCHAR(40) |  |  |  |
| `reference_cost` | BIGINT |  |  | app: `0` |
| `vase_life_days` | INTEGER |  |  |  |
| `image_url` | VARCHAR(500) | ✓ |  |  |
| `is_active` | BOOLEAN |  |  | DB: `true` |
| `created_at` | TIMESTAMP WITH TIME ZONE |  |  | DB: `now()` |
| `updated_at` | TIMESTAMP WITH TIME ZONE |  |  | DB: `now()` |

- CHECK `ck_flower_types_reference_cost_non_negative`: `reference_cost >= 0`
- CHECK `ck_flower_types_vase_life_positive`: `vase_life_days > 0`

### `suppliers`

| Cột | Kiểu | Null | Khóa | Mặc định |
|---|---|---|---|---|
| `id` | INTEGER |  | PK |  |
| `name` | VARCHAR(120) |  | U |  |
| `phone` | VARCHAR(20) | ✓ |  |  |
| `note` | TEXT | ✓ |  |  |
| `is_active` | BOOLEAN |  |  | DB: `true` |
| `created_at` | TIMESTAMP WITH TIME ZONE |  |  | DB: `now()` |
| `updated_at` | TIMESTAMP WITH TIME ZONE |  |  | DB: `now()` |

### `bouquet_templates`

| Cột | Kiểu | Null | Khóa | Mặc định |
|---|---|---|---|---|
| `id` | INTEGER |  | PK |  |
| `name` | VARCHAR(120) |  |  |  |
| `slug` | VARCHAR(140) |  | U |  |
| `description` | TEXT |  |  | app: `` |
| `image_url` | VARCHAR(500) | ✓ |  |  |
| `price` | BIGINT |  |  |  |
| `discount_locked` | BOOLEAN |  |  | DB: `false` |
| `is_active` | BOOLEAN |  |  | DB: `true` |
| `updated_by_id` | INTEGER | ✓ | FK → `staff_users.id` (SET NULL) |  |
| `created_at` | TIMESTAMP WITH TIME ZONE |  |  | DB: `now()` |
| `updated_at` | TIMESTAMP WITH TIME ZONE |  |  | DB: `now()` |

- CHECK `ck_bouquet_templates_price_positive`: `price > 0`

### `template_items`

| Cột | Kiểu | Null | Khóa | Mặc định |
|---|---|---|---|---|
| `template_id` | INTEGER |  | PK, FK → `bouquet_templates.id` (CASCADE) |  |
| `flower_type_id` | INTEGER |  | PK, FK → `flower_types.id` (RESTRICT), I |  |
| `quantity` | INTEGER |  |  |  |

- CHECK `ck_template_items_quantity_positive`: `quantity > 0`

### `template_price_history`

| Cột | Kiểu | Null | Khóa | Mặc định |
|---|---|---|---|---|
| `id` | INTEGER |  | PK |  |
| `template_id` | INTEGER |  | FK → `bouquet_templates.id` (CASCADE), I |  |
| `old_price` | BIGINT |  |  |  |
| `new_price` | BIGINT |  |  |  |
| `changed_by_id` | INTEGER | ✓ | FK → `staff_users.id` (SET NULL) |  |
| `changed_at` | TIMESTAMP WITH TIME ZONE |  |  | DB: `now()` |

## Kho

### `batches`

| Cột | Kiểu | Null | Khóa | Mặc định |
|---|---|---|---|---|
| `id` | INTEGER |  | PK |  |
| `flower_type_id` | INTEGER |  | FK → `flower_types.id` (RESTRICT) |  |
| `supplier_id` | INTEGER |  | FK → `suppliers.id` (RESTRICT), I |  |
| `quantity_received` | INTEGER |  |  |  |
| `quantity_available` | INTEGER |  |  |  |
| `cost_per_stem` | BIGINT |  |  |  |
| `received_at` | TIMESTAMP WITH TIME ZONE |  |  |  |
| `expected_expiry_at` | TIMESTAMP WITH TIME ZONE |  |  |  |
| `freshness_override` | FLOAT | ✓ |  |  |
| `status` | VARCHAR(20) (active, needs_review, depleted, discarded) |  |  | app: `active` |
| `note` | VARCHAR(500) | ✓ |  |  |
| `created_by_id` | INTEGER | ✓ | FK → `staff_users.id` (SET NULL) |  |
| `created_at` | TIMESTAMP WITH TIME ZONE |  |  | DB: `now()` |
| `updated_at` | TIMESTAMP WITH TIME ZONE |  |  | DB: `now()` |

- CHECK `ck_batches_available_non_negative`: `quantity_available >= 0`
- CHECK `ck_batches_cost_non_negative`: `cost_per_stem >= 0`
- CHECK `ck_batches_expiry_after_received`: `expected_expiry_at > received_at`
- CHECK `ck_batches_freshness_override_range`: `freshness_override IS NULL OR (freshness_override >= 0 AND freshness_override <= 1)`
- CHECK `ck_batches_received_positive`: `quantity_received > 0`
- INDEX `ix_batches_fefo` (flower_type_id, status, expected_expiry_at)

### `inventory_movements`

| Cột | Kiểu | Null | Khóa | Mặc định |
|---|---|---|---|---|
| `id` | BIGINT |  | PK |  |
| `batch_id` | INTEGER |  | FK → `batches.id` (RESTRICT), I |  |
| `order_id` | BIGINT | ✓ | FK → `orders.id` (RESTRICT), I |  |
| `event_project_id` | BIGINT | ✓ | FK → `event_projects.id` (RESTRICT), I |  |
| `type` | VARCHAR(20) (import, reserve, release, waste, adjust) |  |  |  |
| `quantity` | INTEGER |  |  |  |
| `reason` | VARCHAR(500) | ✓ |  |  |
| `created_by_id` | INTEGER | ✓ | FK → `staff_users.id` (SET NULL) |  |
| `created_at` | TIMESTAMP WITH TIME ZONE |  |  | DB: `now()` |

- CHECK `ck_inventory_movements_quantity_non_zero`: `quantity <> 0`
- CHECK `ck_inventory_movements_single_consumer`: `order_id IS NULL OR event_project_id IS NULL`

## Giao hàng

### `delivery_slots`

| Cột | Kiểu | Null | Khóa | Mặc định |
|---|---|---|---|---|
| `id` | INTEGER |  | PK |  |
| `start_time` | TIME WITHOUT TIME ZONE |  |  |  |
| `end_time` | TIME WITHOUT TIME ZONE |  |  |  |
| `default_capacity` | INTEGER |  |  |  |
| `is_active` | BOOLEAN |  |  | DB: `true` |

- CHECK `ck_delivery_slots_capacity_non_negative`: `default_capacity >= 0`
- CHECK `ck_delivery_slots_end_after_start`: `end_time > start_time`
- UNIQUE (start_time, end_time)

### `delivery_slot_days`

| Cột | Kiểu | Null | Khóa | Mặc định |
|---|---|---|---|---|
| `id` | INTEGER |  | PK |  |
| `slot_id` | INTEGER |  | FK → `delivery_slots.id` (RESTRICT) |  |
| `date` | DATE |  |  |  |
| `capacity` | INTEGER |  |  |  |
| `reserved_count` | INTEGER |  |  | DB: `0` |
| `is_closed` | BOOLEAN |  |  | DB: `false` |

- CHECK `ck_delivery_slot_days_capacity_non_negative`: `capacity >= 0`
- CHECK `ck_delivery_slot_days_reserved_non_negative`: `reserved_count >= 0`
- UNIQUE (slot_id, date)

## Đơn hàng & thanh toán

### `orders`

| Cột | Kiểu | Null | Khóa | Mặc định |
|---|---|---|---|---|
| `id` | BIGINT |  | PK |  |
| `code` | VARCHAR(20) |  | U |  |
| `tracking_token` | VARCHAR(64) |  | U |  |
| `idempotency_key` | VARCHAR(100) |  | U |  |
| `request_fingerprint` | VARCHAR(64) |  |  |  |
| `status` | VARCHAR(20) (pending_payment, paid, preparing, delivering, completed, cancelled, expired, needs_refund) |  |  | app: `pending_payment` |
| `customer_name` | VARCHAR(120) |  |  |  |
| `customer_phone` | VARCHAR(15) |  | I |  |
| `recipient_name` | VARCHAR(120) | ✓ |  |  |
| `recipient_phone` | VARCHAR(15) | ✓ |  |  |
| `delivery_address` | VARCHAR(500) |  |  |  |
| `delivery_lat` | FLOAT | ✓ |  |  |
| `delivery_lng` | FLOAT | ✓ |  |  |
| `delivery_distance_km` | FLOAT | ✓ |  |  |
| `delivery_slot_day_id` | INTEGER |  | FK → `delivery_slot_days.id` (RESTRICT), I |  |
| `delivery_starts_at` | TIMESTAMP WITH TIME ZONE |  |  |  |
| `delivery_ends_at` | TIMESTAMP WITH TIME ZONE |  |  |  |
| `card_message` | VARCHAR(300) | ✓ |  |  |
| `note` | TEXT | ✓ |  |  |
| `subtotal` | BIGINT |  |  |  |
| `discount_total` | BIGINT |  |  | app: `0` |
| `delivery_fee` | BIGINT |  |  |  |
| `total` | BIGINT |  |  |  |
| `hold_expires_at` | TIMESTAMP WITH TIME ZONE | ✓ |  |  |
| `created_at` | TIMESTAMP WITH TIME ZONE |  |  | DB: `now()` |
| `updated_at` | TIMESTAMP WITH TIME ZONE |  |  | DB: `now()` |

- CHECK `ck_orders_money`: `subtotal >= 0 AND discount_total >= 0 AND delivery_fee >= 0`
- CHECK `ck_orders_total_matches`: `total = subtotal - discount_total + delivery_fee`
- INDEX `ix_orders_status_hold` (status, hold_expires_at)

### `order_items`

| Cột | Kiểu | Null | Khóa | Mặc định |
|---|---|---|---|---|
| `id` | BIGINT |  | PK |  |
| `order_id` | BIGINT |  | FK → `orders.id` (CASCADE), I |  |
| `template_id` | INTEGER |  | FK → `bouquet_templates.id` (RESTRICT) |  |
| `template_name` | VARCHAR(120) |  |  |  |
| `quantity` | INTEGER |  |  |  |
| `unit_price` | BIGINT |  |  |  |
| `discount_pct` | INTEGER |  |  | app: `0` |
| `line_total` | BIGINT |  |  |  |

- CHECK `ck_order_items_discount_range`: `discount_pct >= 0 AND discount_pct <= 100`
- CHECK `ck_order_items_quantity_positive`: `quantity > 0`

### `order_allocations`

| Cột | Kiểu | Null | Khóa | Mặc định |
|---|---|---|---|---|
| `id` | BIGINT |  | PK |  |
| `order_item_id` | BIGINT |  | FK → `order_items.id` (CASCADE), I |  |
| `batch_id` | INTEGER |  | FK → `batches.id` (RESTRICT), I |  |
| `flower_type_id` | INTEGER |  | FK → `flower_types.id` (RESTRICT) |  |
| `quantity` | INTEGER |  |  |  |

- CHECK `ck_order_allocations_quantity_positive`: `quantity > 0`

### `order_events`

| Cột | Kiểu | Null | Khóa | Mặc định |
|---|---|---|---|---|
| `id` | BIGINT |  | PK |  |
| `order_id` | BIGINT |  | FK → `orders.id` (CASCADE), I |  |
| `from_status` | VARCHAR(20) (pending_payment, paid, preparing, delivering, completed, cancelled, expired, needs_refund) | ✓ |  |  |
| `to_status` | VARCHAR(20) (pending_payment, paid, preparing, delivering, completed, cancelled, expired, needs_refund) |  |  |  |
| `actor` | VARCHAR(20) |  |  |  |
| `actor_id` | INTEGER | ✓ | FK → `staff_users.id` (SET NULL) |  |
| `note` | VARCHAR(500) | ✓ |  |  |
| `created_at` | TIMESTAMP WITH TIME ZONE |  |  | DB: `now()` |

### `payments`

| Cột | Kiểu | Null | Khóa | Mặc định |
|---|---|---|---|---|
| `id` | BIGINT |  | PK |  |
| `order_id` | BIGINT |  | FK → `orders.id` (RESTRICT), I |  |
| `provider` | VARCHAR(20) |  |  |  |
| `txn_ref` | VARCHAR(40) |  | U |  |
| `amount` | BIGINT |  |  |  |
| `status` | VARCHAR(20) (pending, succeeded, failed, cancelled) |  |  | app: `pending` |
| `gateway_txn_no` | VARCHAR(40) | ✓ |  |  |
| `response_code` | VARCHAR(10) | ✓ |  |  |
| `needs_refund` | BOOLEAN |  |  | DB: `false` |
| `raw_callback` | JSONB | ✓ |  |  |
| `paid_at` | TIMESTAMP WITH TIME ZONE | ✓ |  |  |
| `created_at` | TIMESTAMP WITH TIME ZONE |  |  | DB: `now()` |
| `updated_at` | TIMESTAMP WITH TIME ZONE |  |  | DB: `now()` |

- CHECK `ck_payments_amount_positive`: `amount > 0`

## Giá động

### `urgency_scores`

| Cột | Kiểu | Null | Khóa | Mặc định |
|---|---|---|---|---|
| `flower_type_id` | INTEGER |  | PK, FK → `flower_types.id` (CASCADE) |  |
| `expiring_qty` | INTEGER |  |  |  |
| `expected_demand` | FLOAT |  |  |  |
| `surplus` | INTEGER |  |  |  |
| `min_days_left` | FLOAT | ✓ |  |  |
| `avg_freshness` | FLOAT | ✓ |  |  |
| `score` | FLOAT |  |  |  |
| `discount_pct` | INTEGER |  |  |  |
| `computed_at` | TIMESTAMP WITH TIME ZONE |  |  |  |

### `template_discounts`

| Cột | Kiểu | Null | Khóa | Mặc định |
|---|---|---|---|---|
| `template_id` | INTEGER |  | PK, FK → `bouquet_templates.id` (CASCADE) |  |
| `current_pct` | INTEGER |  |  |  |
| `updated_at` | TIMESTAMP WITH TIME ZONE |  |  |  |

- CHECK `ck_template_discounts_pct_range`: `current_pct BETWEEN 0 AND 90`

### `template_discount_log`

| Cột | Kiểu | Null | Khóa | Mặc định |
|---|---|---|---|---|
| `id` | BIGINT |  | PK |  |
| `template_id` | INTEGER |  | FK → `bouquet_templates.id` (CASCADE), I |  |
| `old_pct` | INTEGER |  |  |  |
| `new_pct` | INTEGER |  |  |  |
| `reason` | JSONB |  |  |  |
| `created_at` | TIMESTAMP WITH TIME ZONE |  |  | DB: `now()` |

## Dự báo

### `holiday_factors`

| Cột | Kiểu | Null | Khóa | Mặc định |
|---|---|---|---|---|
| `id` | INTEGER |  | PK |  |
| `name` | VARCHAR(120) |  |  |  |
| `month_day` | VARCHAR(5) | ✓ |  |  |
| `start_date` | DATE | ✓ |  |  |
| `end_date` | DATE | ✓ |  |  |
| `flower_type_id` | INTEGER | ✓ | FK → `flower_types.id` (CASCADE), I |  |
| `multiplier` | FLOAT |  |  |  |

- CHECK `ck_holiday_factors_multiplier_positive`: `multiplier > 0`
- CHECK `ck_holiday_factors_recurring_xor_range`: `(month_day IS NOT NULL AND start_date IS NULL AND end_date IS NULL) OR (month_day IS NULL AND start_date IS NOT NULL AND end_date IS NOT NULL AND end_date >= start_date)`

### `demand_forecasts`

| Cột | Kiểu | Null | Khóa | Mặc định |
|---|---|---|---|---|
| `flower_type_id` | INTEGER |  | PK, FK → `flower_types.id` (CASCADE) |  |
| `target_date` | DATE |  | PK |  |
| `predicted_qty` | FLOAT |  |  |  |
| `base_qty` | FLOAT |  |  |  |
| `multiplier` | FLOAT |  |  |  |
| `holiday` | VARCHAR(120) | ✓ |  |  |
| `history_days` | INTEGER |  |  |  |
| `model_version` | VARCHAR(40) |  |  |  |
| `created_at` | TIMESTAMP WITH TIME ZONE |  |  | DB: `now()` |

## Ảnh

### `media_assets`

| Cột | Kiểu | Null | Khóa | Mặc định |
|---|---|---|---|---|
| `id` | INTEGER |  | PK |  |
| `content_type` | VARCHAR(40) |  |  |  |
| `data` | BYTEA |  |  |  |
| `size_bytes` | INTEGER |  |  |  |
| `width` | INTEGER | ✓ |  |  |
| `height` | INTEGER | ✓ |  |  |
| `sha256` | VARCHAR(64) |  | U |  |
| `original_name` | VARCHAR(255) | ✓ |  |  |
| `alt` | VARCHAR(300) |  |  | DB: `` |
| `created_by_id` | INTEGER | ✓ | FK → `staff_users.id` (SET NULL) |  |
| `created_at` | TIMESTAMP WITH TIME ZONE |  |  | DB: `now()` |

- CHECK `ck_media_assets_image_type`: `content_type IN ('image/jpeg', 'image/png', 'image/webp')`
- CHECK `ck_media_assets_size_positive`: `size_bytes > 0`

## Sự kiện: catalog

### `event_categories`

| Cột | Kiểu | Null | Khóa | Mặc định |
|---|---|---|---|---|
| `id` | INTEGER |  | PK |  |
| `name` | VARCHAR(120) |  | U |  |
| `slug` | VARCHAR(140) |  | U |  |
| `description` | TEXT |  |  | DB: `` |
| `display_order` | INTEGER |  |  | DB: `0` |
| `is_active` | BOOLEAN |  |  | DB: `true` |
| `created_at` | TIMESTAMP WITH TIME ZONE |  |  | DB: `now()` |
| `updated_at` | TIMESTAMP WITH TIME ZONE |  |  | DB: `now()` |

### `event_services`

| Cột | Kiểu | Null | Khóa | Mặc định |
|---|---|---|---|---|
| `id` | INTEGER |  | PK |  |
| `category_id` | INTEGER |  | FK → `event_categories.id` (RESTRICT), I |  |
| `name` | VARCHAR(120) |  |  |  |
| `slug` | VARCHAR(140) |  | U |  |
| `description` | TEXT |  |  | DB: `` |
| `scope` | TEXT | ✓ |  |  |
| `image_urls` | JSONB |  |  | DB: `[]` |
| `event_type_slugs` | JSONB |  |  | DB: `[]` |
| `pricing_model` | VARCHAR(20) (fixed, per_unit, per_table, per_area, recurring, quote) |  |  | app: `quote` |
| `starting_price` | BIGINT | ✓ |  |  |
| `unit_label` | VARCHAR(40) | ✓ |  |  |
| `prep_days` | INTEGER | ✓ |  |  |
| `attributes` | JSONB |  |  | DB: `{}` |
| `is_available` | BOOLEAN |  |  | DB: `true` |
| `is_active` | BOOLEAN |  |  | DB: `true` |
| `display_order` | INTEGER |  |  | DB: `0` |
| `notes` | TEXT | ✓ |  |  |
| `created_at` | TIMESTAMP WITH TIME ZONE |  |  | DB: `now()` |
| `updated_at` | TIMESTAMP WITH TIME ZONE |  |  | DB: `now()` |

- CHECK `ck_event_services_prep_days_non_negative`: `prep_days IS NULL OR prep_days >= 0`
- CHECK `ck_event_services_price_non_negative`: `starting_price IS NULL OR starting_price >= 0`
- INDEX `ix_event_services_listing` (is_active, category_id, display_order)

### `event_packages`

| Cột | Kiểu | Null | Khóa | Mặc định |
|---|---|---|---|---|
| `id` | INTEGER |  | PK |  |
| `category_id` | INTEGER |  | FK → `event_categories.id` (RESTRICT), I |  |
| `name` | VARCHAR(120) |  |  |  |
| `slug` | VARCHAR(140) |  | U |  |
| `description` | TEXT |  |  | DB: `` |
| `package_type` | VARCHAR(20) (one_time, recurring) |  |  | app: `one_time` |
| `recurrence` | VARCHAR(20) | ✓ |  |  |
| `price_from` | BIGINT | ✓ |  |  |
| `price_to` | BIGINT | ✓ |  |  |
| `pricing_notes` | TEXT | ✓ |  |  |
| `min_order_amount` | BIGINT | ✓ |  |  |
| `duration_hours` | FLOAT | ✓ |  |  |
| `decoration_areas` | JSONB |  |  | DB: `[]` |
| `image_urls` | JSONB |  |  | DB: `[]` |
| `is_customizable` | BOOLEAN |  |  | DB: `true` |
| `is_active` | BOOLEAN |  |  | DB: `true` |
| `display_order` | INTEGER |  |  | DB: `0` |
| `created_at` | TIMESTAMP WITH TIME ZONE |  |  | DB: `now()` |
| `updated_at` | TIMESTAMP WITH TIME ZONE |  |  | DB: `now()` |

- CHECK `ck_event_packages_min_order_non_negative`: `min_order_amount IS NULL OR min_order_amount >= 0`
- CHECK `ck_event_packages_price_from_non_negative`: `price_from IS NULL OR price_from >= 0`
- CHECK `ck_event_packages_price_range`: `price_to IS NULL OR price_from IS NULL OR price_to >= price_from`
- CHECK `ck_event_packages_recurrence_matches`: `(package_type = 'recurring') = (recurrence IS NOT NULL)`

### `event_package_items`

| Cột | Kiểu | Null | Khóa | Mặc định |
|---|---|---|---|---|
| `id` | INTEGER |  | PK |  |
| `package_id` | INTEGER |  | FK → `event_packages.id` (CASCADE), I |  |
| `position` | INTEGER |  |  | app: `0` |
| `service_id` | INTEGER | ✓ | FK → `event_services.id` (RESTRICT), I |  |
| `template_id` | INTEGER | ✓ | FK → `bouquet_templates.id` (RESTRICT) |  |
| `description` | VARCHAR(300) |  |  |  |
| `area` | VARCHAR(120) | ✓ |  |  |
| `quantity` | INTEGER |  |  | app: `1` |
| `unit_label` | VARCHAR(40) | ✓ |  |  |
| `is_optional` | BOOLEAN |  |  | DB: `false` |

- CHECK `ck_event_package_items_quantity_positive`: `quantity > 0`

## Sự kiện: yêu cầu & báo giá

### `event_inquiries`

| Cột | Kiểu | Null | Khóa | Mặc định |
|---|---|---|---|---|
| `id` | BIGINT |  | PK |  |
| `code` | VARCHAR(20) |  | U |  |
| `tracking_token` | VARCHAR(64) |  | U |  |
| `status` | VARCHAR(20) (new, contacted, consultation, quotation_sent, negotiation, confirmed, completed, rejected, cancelled, archived) |  |  | app: `new` |
| `source` | VARCHAR(20) |  |  | app: `web` |
| `customer_name` | VARCHAR(120) |  |  |  |
| `customer_phone` | VARCHAR(20) |  | I |  |
| `customer_email` | VARCHAR(255) | ✓ |  |  |
| `business_name` | VARCHAR(200) | ✓ |  |  |
| `contact_preference` | VARCHAR(20) (phone, zalo, email) |  |  | app: `phone` |
| `category_id` | INTEGER | ✓ | FK → `event_categories.id` (SET NULL), I |  |
| `event_type_label` | VARCHAR(120) | ✓ |  |  |
| `event_date` | DATE | ✓ | I |  |
| `event_time` | TIME WITHOUT TIME ZONE | ✓ |  |  |
| `venue_name` | VARCHAR(200) | ✓ |  |  |
| `venue_address` | VARCHAR(500) | ✓ |  |  |
| `venue_lat` | FLOAT | ✓ |  |  |
| `venue_lng` | FLOAT | ✓ |  |  |
| `guest_count` | INTEGER | ✓ |  |  |
| `table_count` | INTEGER | ✓ |  |  |
| `zone_count` | INTEGER | ✓ |  |  |
| `preferred_flowers` | VARCHAR(500) | ✓ |  |  |
| `preferred_colors` | VARCHAR(300) | ✓ |  |  |
| `requirements` | TEXT | ✓ |  |  |
| `requested_service_ids` | JSONB |  |  | DB: `[]` |
| `package_id` | INTEGER | ✓ | FK → `event_packages.id` (SET NULL) |  |
| `budget_min` | BIGINT | ✓ |  |  |
| `budget_max` | BIGINT | ✓ |  |  |
| `notes` | TEXT | ✓ |  |  |
| `reference_image_urls` | JSONB |  |  | DB: `[]` |
| `assigned_to_id` | INTEGER | ✓ | FK → `staff_users.id` (SET NULL), I |  |
| `created_at` | TIMESTAMP WITH TIME ZONE |  |  | DB: `now()` |
| `updated_at` | TIMESTAMP WITH TIME ZONE |  |  | DB: `now()` |

- CHECK `ck_event_inquiries_budget_range`: `budget_min IS NULL OR budget_max IS NULL OR budget_max >= budget_min`
- CHECK `ck_event_inquiries_guests_non_negative`: `guest_count IS NULL OR guest_count >= 0`
- CHECK `ck_event_inquiries_tables_non_negative`: `table_count IS NULL OR table_count >= 0`
- INDEX `ix_event_inquiries_status_created` (status, created_at)

### `event_inquiry_activities`

| Cột | Kiểu | Null | Khóa | Mặc định |
|---|---|---|---|---|
| `id` | BIGINT |  | PK |  |
| `inquiry_id` | BIGINT |  | FK → `event_inquiries.id` (CASCADE), I |  |
| `kind` | VARCHAR(20) |  |  |  |
| `from_status` | VARCHAR(20) | ✓ |  |  |
| `to_status` | VARCHAR(20) | ✓ |  |  |
| `note` | TEXT | ✓ |  |  |
| `data` | JSONB | ✓ |  |  |
| `actor_id` | INTEGER | ✓ | FK → `staff_users.id` (SET NULL) |  |
| `created_at` | TIMESTAMP WITH TIME ZONE |  |  | DB: `now()` |

### `event_quotations`

| Cột | Kiểu | Null | Khóa | Mặc định |
|---|---|---|---|---|
| `id` | BIGINT |  | PK |  |
| `number` | VARCHAR(20) |  | U |  |
| `inquiry_id` | BIGINT | ✓ | FK → `event_inquiries.id` (RESTRICT), I |  |
| `status` | VARCHAR(20) (draft, sent, viewed, accepted, rejected, expired, revised) |  |  | app: `draft` |
| `current_version` | INTEGER |  |  | app: `1` |
| `created_by_id` | INTEGER | ✓ | FK → `staff_users.id` (SET NULL) |  |
| `created_at` | TIMESTAMP WITH TIME ZONE |  |  | DB: `now()` |
| `updated_at` | TIMESTAMP WITH TIME ZONE |  |  | DB: `now()` |

### `event_quotation_versions`

| Cột | Kiểu | Null | Khóa | Mặc định |
|---|---|---|---|---|
| `id` | BIGINT |  | PK |  |
| `quotation_id` | BIGINT |  | FK → `event_quotations.id` (CASCADE), I |  |
| `version` | INTEGER |  |  |  |
| `status` | VARCHAR(20) (draft, sent, viewed, accepted, rejected, expired, revised) |  |  | app: `draft` |
| `public_token` | VARCHAR(64) | ✓ | U |  |
| `customer_name` | VARCHAR(120) |  |  |  |
| `customer_phone` | VARCHAR(20) |  |  |  |
| `customer_email` | VARCHAR(255) | ✓ |  |  |
| `business_name` | VARCHAR(200) | ✓ |  |  |
| `event_title` | VARCHAR(200) | ✓ |  |  |
| `category_id` | INTEGER | ✓ | FK → `event_categories.id` (SET NULL) |  |
| `event_starts_at` | TIMESTAMP WITH TIME ZONE | ✓ |  |  |
| `event_ends_at` | TIMESTAMP WITH TIME ZONE | ✓ |  |  |
| `venue_name` | VARCHAR(200) | ✓ |  |  |
| `venue_address` | VARCHAR(500) | ✓ |  |  |
| `subtotal` | BIGINT |  |  | app: `0` |
| `discount_amount` | BIGINT |  |  | app: `0` |
| `tax_pct` | INTEGER |  |  | app: `0` |
| `tax_amount` | BIGINT |  |  | app: `0` |
| `total` | BIGINT |  |  | app: `0` |
| `deposit_pct` | INTEGER |  |  | app: `0` |
| `deposit_amount` | BIGINT |  |  | app: `0` |
| `payment_terms` | TEXT | ✓ |  |  |
| `valid_until` | DATE | ✓ |  |  |
| `conditions` | TEXT | ✓ |  |  |
| `customer_notes` | TEXT | ✓ |  |  |
| `internal_notes` | TEXT | ✓ |  |  |
| `sent_at` | TIMESTAMP WITH TIME ZONE | ✓ |  |  |
| `viewed_at` | TIMESTAMP WITH TIME ZONE | ✓ |  |  |
| `decided_at` | TIMESTAMP WITH TIME ZONE | ✓ |  |  |
| `decision_note` | VARCHAR(500) | ✓ |  |  |
| `created_by_id` | INTEGER | ✓ | FK → `staff_users.id` (SET NULL) |  |
| `created_at` | TIMESTAMP WITH TIME ZONE |  |  | DB: `now()` |
| `updated_at` | TIMESTAMP WITH TIME ZONE |  |  | DB: `now()` |

- CHECK `ck_event_quotation_versions_deposit_range`: `deposit_amount >= 0 AND deposit_amount <= total`
- CHECK `ck_event_quotation_versions_discount_le_subtotal`: `discount_amount <= subtotal`
- CHECK `ck_event_quotation_versions_money_non_negative`: `subtotal >= 0 AND discount_amount >= 0 AND tax_amount >= 0 AND total >= 0`
- CHECK `ck_event_quotation_versions_tax_range`: `tax_pct >= 0 AND tax_pct <= 20`
- CHECK `ck_event_quotation_versions_total_matches`: `total = subtotal - discount_amount + tax_amount`
- UNIQUE (quotation_id, version)
- UNIQUE INDEX `uq_event_quotation_versions_one_accepted` (quotation_id) WHERE `status = 'accepted'`

### `event_quotation_lines`

| Cột | Kiểu | Null | Khóa | Mặc định |
|---|---|---|---|---|
| `id` | BIGINT |  | PK |  |
| `version_id` | BIGINT |  | FK → `event_quotation_versions.id` (CASCADE), I |  |
| `position` | INTEGER |  |  | app: `0` |
| `kind` | VARCHAR(20) (arrangement, service, labor, transport, setup, teardown, fee, other) |  |  |  |
| `description` | VARCHAR(300) |  |  |  |
| `area` | VARCHAR(120) | ✓ |  |  |
| `service_id` | INTEGER | ✓ | FK → `event_services.id` (RESTRICT) |  |
| `template_id` | INTEGER | ✓ | FK → `bouquet_templates.id` (RESTRICT) |  |
| `quantity` | INTEGER |  |  |  |
| `unit_label` | VARCHAR(40) | ✓ |  |  |
| `unit_price` | BIGINT |  |  |  |
| `line_total` | BIGINT |  |  |  |
| `note` | VARCHAR(500) | ✓ |  |  |

- CHECK `ck_event_quotation_lines_line_total_matches`: `line_total = quantity * unit_price`
- CHECK `ck_event_quotation_lines_quantity_positive`: `quantity > 0`
- CHECK `ck_event_quotation_lines_unit_price_non_negative`: `unit_price >= 0`

### `event_line_flowers`

| Cột | Kiểu | Null | Khóa | Mặc định |
|---|---|---|---|---|
| `line_id` | BIGINT |  | PK, FK → `event_quotation_lines.id` (CASCADE) |  |
| `flower_type_id` | INTEGER |  | PK, FK → `flower_types.id` (RESTRICT) |  |
| `stems_per_unit` | INTEGER |  |  |  |

- CHECK `ck_event_line_flowers_stems_positive`: `stems_per_unit > 0`

## Sự kiện: dự án

### `event_projects`

| Cột | Kiểu | Null | Khóa | Mặc định |
|---|---|---|---|---|
| `id` | BIGINT |  | PK |  |
| `code` | VARCHAR(20) |  | U |  |
| `quotation_id` | BIGINT |  | FK → `event_quotations.id` (RESTRICT), I |  |
| `quotation_version_id` | BIGINT |  | FK → `event_quotation_versions.id` (RESTRICT), U |  |
| `inquiry_id` | BIGINT | ✓ | FK → `event_inquiries.id` (SET NULL), I |  |
| `status` | VARCHAR(20) (confirmed, planning, preparing, ready, delivering, setup, teardown, completed, cancelled) |  |  | app: `confirmed` |
| `stock_status` | VARCHAR(20) (none, reserved, released) |  |  | app: `none` |
| `customer_name` | VARCHAR(120) |  |  |  |
| `customer_phone` | VARCHAR(20) |  |  |  |
| `customer_email` | VARCHAR(255) | ✓ |  |  |
| `business_name` | VARCHAR(200) | ✓ |  |  |
| `title` | VARCHAR(200) |  |  |  |
| `category_id` | INTEGER | ✓ | FK → `event_categories.id` (SET NULL) |  |
| `event_starts_at` | TIMESTAMP WITH TIME ZONE |  |  |  |
| `event_ends_at` | TIMESTAMP WITH TIME ZONE | ✓ |  |  |
| `venue_name` | VARCHAR(200) | ✓ |  |  |
| `venue_address` | VARCHAR(500) | ✓ |  |  |
| `contact_person` | VARCHAR(120) | ✓ |  |  |
| `contact_phone` | VARCHAR(20) | ✓ |  |  |
| `requirements` | TEXT | ✓ |  |  |
| `delivery_starts_at` | TIMESTAMP WITH TIME ZONE | ✓ |  |  |
| `delivery_ends_at` | TIMESTAMP WITH TIME ZONE | ✓ |  |  |
| `setup_starts_at` | TIMESTAMP WITH TIME ZONE | ✓ |  |  |
| `setup_ends_at` | TIMESTAMP WITH TIME ZONE | ✓ |  |  |
| `teardown_required` | BOOLEAN |  |  | DB: `false` |
| `teardown_starts_at` | TIMESTAMP WITH TIME ZONE | ✓ |  |  |
| `teardown_ends_at` | TIMESTAMP WITH TIME ZONE | ✓ |  |  |
| `transport_notes` | TEXT | ✓ |  |  |
| `total_amount` | BIGINT |  |  |  |
| `deposit_required` | BIGINT |  |  | app: `0` |
| `internal_notes` | TEXT | ✓ |  |  |
| `customer_notes` | TEXT | ✓ |  |  |
| `cancelled_reason` | VARCHAR(500) | ✓ |  |  |
| `created_at` | TIMESTAMP WITH TIME ZONE |  |  | DB: `now()` |
| `updated_at` | TIMESTAMP WITH TIME ZONE |  |  | DB: `now()` |

- CHECK `ck_event_projects_deposit_range`: `deposit_required >= 0 AND deposit_required <= total_amount`
- CHECK `ck_event_projects_event_window`: `event_ends_at IS NULL OR event_ends_at > event_starts_at`
- CHECK `ck_event_projects_total_non_negative`: `total_amount >= 0`
- INDEX `ix_event_projects_status_start` (status, event_starts_at)

### `event_project_activities`

| Cột | Kiểu | Null | Khóa | Mặc định |
|---|---|---|---|---|
| `id` | BIGINT |  | PK |  |
| `project_id` | BIGINT |  | FK → `event_projects.id` (CASCADE), I |  |
| `kind` | VARCHAR(20) |  |  |  |
| `from_status` | VARCHAR(20) | ✓ |  |  |
| `to_status` | VARCHAR(20) | ✓ |  |  |
| `note` | TEXT | ✓ |  |  |
| `data` | JSONB | ✓ |  |  |
| `actor_id` | INTEGER | ✓ | FK → `staff_users.id` (SET NULL) |  |
| `created_at` | TIMESTAMP WITH TIME ZONE |  |  | DB: `now()` |

### `event_staff_assignments`

| Cột | Kiểu | Null | Khóa | Mặc định |
|---|---|---|---|---|
| `id` | BIGINT |  | PK |  |
| `project_id` | BIGINT |  | FK → `event_projects.id` (CASCADE), I |  |
| `staff_id` | INTEGER |  | FK → `staff_users.id` (RESTRICT) |  |
| `role` | VARCHAR(60) |  |  |  |
| `starts_at` | TIMESTAMP WITH TIME ZONE |  |  |  |
| `ends_at` | TIMESTAMP WITH TIME ZONE |  |  |  |
| `note` | VARCHAR(300) | ✓ |  |  |

- CHECK `ck_event_staff_assignments_window_positive`: `ends_at > starts_at`
- INDEX `ix_event_staff_assignments_staff_window` (staff_id, starts_at, ends_at)

### `event_payments`

| Cột | Kiểu | Null | Khóa | Mặc định |
|---|---|---|---|---|
| `id` | BIGINT |  | PK |  |
| `project_id` | BIGINT |  | FK → `event_projects.id` (RESTRICT), I |  |
| `kind` | VARCHAR(20) (deposit, balance, refund) |  |  |  |
| `amount` | BIGINT |  |  |  |
| `method` | VARCHAR(30) |  |  |  |
| `reference` | VARCHAR(100) | ✓ |  |  |
| `received_at` | TIMESTAMP WITH TIME ZONE |  |  |  |
| `note` | VARCHAR(500) | ✓ |  |  |
| `recorded_by_id` | INTEGER | ✓ | FK → `staff_users.id` (SET NULL) |  |
| `created_at` | TIMESTAMP WITH TIME ZONE |  |  | DB: `now()` |

- CHECK `ck_event_payments_amount_positive`: `amount > 0`

### `event_allocations`

| Cột | Kiểu | Null | Khóa | Mặc định |
|---|---|---|---|---|
| `id` | BIGINT |  | PK |  |
| `project_id` | BIGINT |  | FK → `event_projects.id` (RESTRICT), I |  |
| `batch_id` | INTEGER |  | FK → `batches.id` (RESTRICT), I |  |
| `flower_type_id` | INTEGER |  | FK → `flower_types.id` (RESTRICT) |  |
| `quantity` | INTEGER |  |  |  |
| `created_at` | TIMESTAMP WITH TIME ZONE |  |  | DB: `now()` |

- CHECK `ck_event_allocations_quantity_positive`: `quantity > 0`

