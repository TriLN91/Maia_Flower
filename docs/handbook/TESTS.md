# Phụ lục: Danh mục test (sinh tự động)

> 24 file, 226 hàm test trong [backend/tests/](../../backend/tests/). Số test pytest chạy lớn hơn vì có hàm được tham số hóa. Tên hàm mô tả hành vi được bảo vệ: **đổi luật thì tìm ở đây trước**.

## [test_admin_crud.py](../../backend/tests/test_admin_crud.py) (6)

CRUD quản trị bổ sung cho entity có sẵn: chi tiết, lọc/tìm, xóa an toàn (đã dùng -> 409).

- `flower_type_detail_filter_and_safe_delete`
- `supplier_detail_and_safe_delete`
- `template_safe_delete_and_filter`
- `staff_detail`
- `delivery_slot_delete`
- `order_search`

## [test_auth.py](../../backend/tests/test_auth.py) (8)

- `login_returns_token_and_me_works`
- `login_email_is_case_insensitive`
- `wrong_password_and_unknown_email_get_same_error`
- `me_requires_token`
- `tampered_and_expired_tokens_are_rejected`
- `deactivated_user_cannot_login_and_old_token_stops_working`
- `change_password`
- `token_carries_role`

## [test_catalog.py](../../backend/tests/test_catalog.py) (16)

- `owner_creates_flower_type_and_staff_can_view`
- `staff_cannot_modify_catalog`
- `anonymous_cannot_access_admin`
- `duplicate_flower_name_returns_conflict_code`
- `flower_type_validation`
- `patch_rejects_null_for_required_field`
- `cannot_deactivate_flower_used_by_active_template`
- `supplier_crud`
- `create_template_with_recipe_and_auto_slug`
- `duplicate_names_get_unique_slugs`
- `explicit_duplicate_slug_conflicts`
- `invalid_recipes`
- `recipe_cannot_use_inactive_flower`
- `price_change_is_recorded_in_history`
- `replace_recipe`
- `unknown_template_returns_404`

## [test_checkout.py](../../backend/tests/test_checkout.py) (24)

- `cart_quote`
- `cart_quote_flags_shortage_across_lines`
- `create_order_reserves_stock_and_slot`
- `fefo_takes_oldest_batch_first`
- `batch_expiring_before_delivery_is_skipped`
- `all_or_nothing_when_one_flower_is_missing`
- `demand_is_aggregated_across_cart_lines`
- `inactive_template_cannot_be_ordered`
- `same_idempotency_key_returns_same_order`
- `refreshed_quote_token_is_still_the_same_order`
- `same_key_with_different_body_is_rejected`
- `concurrent_requests_with_same_key_create_one_order`
- `idempotency_key_header_is_required`
- `slot_capacity_is_enforced`
- `slot_outside_booking_window`
- `slot_availability_listing`
- `phone_is_normalized_and_validated`
- `track_order_by_token`
- `50_concurrent_orders_never_oversell`
- `concurrent_orders_respect_slot_capacity`
- `cart_quote_with_delivery_token`
- `order_stores_distance_and_fee`
- `free_shipping_applies_to_order`
- `bad_delivery_quote_rejects_order_without_holding_anything`

## [test_delivery.py](../../backend/tests/test_delivery.py) (16)

- `haversine_known_distance`
- `quote_without_goong_uses_haversine`
- `out_of_range_address`
- `quote_uses_goong_road_distance`
- `distance_is_cached`
- `goong_failure_falls_back_to_haversine`
- `goong_timeout_falls_back`
- `autocomplete_and_place_detail`
- `autocomplete_without_goong_returns_503`
- `quote_token_rejected_as_login_token`
- `owner_updates_delivery_settings`
- `delivery_settings_owner_only`
- `slot_admin_crud_and_overlap`
- `override_slot_day`
- `public_shop_info`
- `payment_return_url_can_point_to_frontend`

## [test_delivery_fee.py](../../backend/tests/test_delivery_fee.py) (6)

- `fee_table_examples`
- `billable_km_rounds_up_to_100m_without_float_noise`
- `beyond_max_distance_is_rejected`
- `holiday_surcharge_rounded_up_to_thousand`
- `free_shipping_rule`
- `settings_validation`

## [test_event_catalog.py](../../backend/tests/test_event_catalog.py) (3)

Catalog dịch vụ sự kiện: danh mục, dịch vụ, gói — CRUD, phân quyền, phân trang, công khai.

- `category_crud_and_safe_delete`
- `services_filters_pagination_and_public_view`
- `package_crud_items_and_rules`

## [test_event_inquiries.py](../../backend/tests/test_event_inquiries.py) (4)

Yêu cầu tư vấn sự kiện: gửi công khai, chống spam, quản trị, vòng đời, ghi chú nội bộ.

- `public_inquiry_minimal_and_tracking`
- `public_inquiry_validation`
- `public_inquiry_is_rate_limited`
- `admin_lifecycle_notes_assign_and_history`

## [test_event_projects.py](../../backend/tests/test_event_projects.py) (7)

Dự án sự kiện: chuyển đổi từ báo giá, vòng đời, phân quyền thợ, thanh toán, phân công.

- `convert_accepted_quotation_once`
- `concurrent_conversion_creates_one_project`
- `inquiry_follows_project`
- `lifecycle_rules_and_staff_view`
- `logistics_validation`
- `payments_and_states`
- `staff_scheduling_conflicts`

## [test_event_quotations.py](../../backend/tests/test_event_quotations.py) (6)

Báo giá sự kiện: tính tiền, dòng tùy biến, gửi/khóa, phiên bản, khách xem/chấp nhận, hết hạn.

- `totals_discount_tax_deposit_and_template_recipe`
- `edit_lines_on_draft`
- `from_inquiry_send_lock_view_revise_accept`
- `send_validation_and_expiry`
- `expire_job_and_listing`
- `quotations_are_owner_only`

## [test_event_stock.py](../../backend/tests/test_event_stock.py) (11)

Giữ hoa cho dự án sự kiện: chính sách, FEFO, sổ kho, nhả, đồng thời, xung đột với đơn lẻ.

- `inquiry_and_quotation_never_touch_stock`
- `reserve_policy_deposit_window_and_status`
- `fefo_ledger_and_release_to_same_batches`
- `insufficient_stock_writes_nothing`
- `cancel_releases_stock`
- `cannot_release_after_flowers_left_shop`
- `concurrent_reservations_never_oversell`
- `event_reservation_and_retail_share_stock`
- `concurrent_event_and_retail`
- `restock_suggestions_include_unreserved_events`
- `demo_reset_clears_event_transactions_consistently`

## [test_forecasting.py](../../backend/tests/test_forecasting.py) (10)

- `holiday_factor_precedence`
- `forecast_uses_same_weekday_and_holiday_multiplier`
- `history_is_deseasonalized`
- `new_shop_with_little_history_falls_back_to_recent_mean`
- `restock_quantity`
- `error_metrics`
- `backtest_on_perfect_weekly_pattern`
- `forecast_backtest_and_restock_on_simulated_data`
- `pricing_uses_stored_forecast`
- `holiday_crud_and_validation`

## [test_freshness.py](../../backend/tests/test_freshness.py) (3)

- `freshness_decreases_linearly`
- `override_can_only_lower_freshness`
- `sellable_rules`

## [test_health.py](../../backend/tests/test_health.py) (1)

- `health_reports_all_components_ok`

## [test_inventory.py](../../backend/tests/test_inventory.py) (15)

- `import_batch_defaults_and_ledger`
- `backdated_batch_has_lower_freshness`
- `import_validation`
- `naive_datetime_is_rejected`
- `cannot_import_from_inactive_supplier`
- `record_waste_until_depleted`
- `adjust_to_counted_quantity`
- `discard_closes_batch`
- `ledger_always_matches_stock`
- `concurrent_waste_never_oversells`
- `staff_can_lower_freshness_but_not_change_expiry`
- `list_batches_in_fefo_order`
- `inventory_summary`
- `template_cost_and_margin_warnings`
- `cost_endpoint_is_owner_only`

## [test_media.py](../../backend/tests/test_media.py) (4)

Thư viện ảnh: tải lên, kiểm tra loại file, dùng lại ảnh trùng, phục vụ có cache, xóa an toàn.

- `upload_serve_and_dedupe`
- `rejects_non_images_and_staff`
- `delete_blocked_while_in_use`
- `event_service_images_count_as_usage`

## [test_payments.py](../../backend/tests/test_payments.py) (21)

- `signature_roundtrip_and_tamper_detection`
- `hash_data_follows_vnpay_rules`
- `full_payment_flow_through_mock_gateway`
- `gateway_rejects_tampered_payment_request`
- `duplicate_ipn_is_idempotent`
- `ipn_rejects_bad_signature_amount_and_unknown_txn`
- `ipn_endpoint_returns_vnpay_style_codes`
- `failed_payment_can_be_retried`
- `return_url_never_changes_order_state`
- `cannot_pay_expired_or_already_paid_order`
- `cannot_start_payment_after_hold_expired`
- `expiry_job_releases_stock_and_slot`
- `celery_task_runs_expiry`
- `late_payment_re_reserves_stock_when_available`
- `late_payment_without_stock_needs_refund`
- `ipn_racing_expiry_job_stays_consistent`
- `happy_path_workflow`
- `invalid_transition_lists_allowed_steps`
- `owner_cancels_unpaid_order_releases_immediately`
- `cancel_paid_order_then_confirm_refund`
- `admin_lists_orders_by_status_and_date`

## [test_pricing.py](../../backend/tests/test_pricing.py) (18)

- `weighted_by_stems_in_recipe`
- `tier_picks_strictest_matching`
- `max_discount_cap`
- `margin_floor`
- `step_limit_both_directions`
- `kill_switch_and_lock_reset_immediately`
- `settings_validation`
- `surplus_flowers_get_discounted`
- `no_discount_when_demand_will_absorb_stock`
- `order_snapshots_discount_at_order_time`
- `discount_log_explains_why`
- `discount_is_removed_when_surplus_is_gone`
- `fresh_today_lists_discounted_first`
- `pricing_admin_permissions`
- `concurrent_recomputes_are_serialized`
- `admin_template_list_shows_current_discount`
- `tiny_surplus_does_not_trigger_discount`
- `fresh_today_ignores_surplus_below_threshold`

## [test_production.py](../../backend/tests/test_production.py) (8)

- `render_database_url_is_converted_to_asyncpg`
- `production_defaults`
- `same_origin_web_sets_payment_return_url`
- `render_external_url_is_used`
- `spa_serving`
- `spa_serving_with_separate_landing`
- `separate_frontend_url_wires_cors_and_return_url`
- `api_root_redirects_to_separate_frontend`

## [test_rate_limit.py](../../backend/tests/test_rate_limit.py) (9)

- `sliding_window_allows_up_to_limit`
- `window_slides`
- `limit_is_atomic_under_concurrency`
- `fail_open_when_redis_is_down`
- `disabled_flag`
- `login_is_rate_limited_per_ip`
- `login_is_rate_limited_per_email_across_ips`
- `forwarded_header_ignored_without_trusted_proxy`
- `autocomplete_is_rate_limited`

## [test_seed_and_jobs.py](../../backend/tests/test_seed_and_jobs.py) (14)

- `seed_produces_consistent_data`
- `future_deliveries_stay_paid_and_hold_slots`
- `seed_has_valentine_spike`
- `seed_is_deterministic`
- `seed_refuses_to_overwrite_without_reset`
- `api_keeps_working_after_seed`
- `mark_expired_batches`
- `nightly_celery_task_runs`
- `demo_auto_restock_follows_suggestions`
- `demo_restock_task_is_noop_outside_demo_mode`
- `cli_seed_demo_if_empty_and_demo_accounts`
- `cli_refuses_seed_in_production_without_demo_mode`
- `cli_wait_db_succeeds_when_database_is_up`
- `cli_wait_db_explains_unresolvable_host`

## [test_shop.py](../../backend/tests/test_shop.py) (6)

- `public_list_without_login_hides_inactive`
- `public_payload_does_not_leak_internal_fields`
- `filter_sort_and_paginate`
- `invalid_price_range`
- `get_by_slug`
- `inactive_template_is_not_found_by_slug`

## [test_staff.py](../../backend/tests/test_staff.py) (8)

- `staff_role_cannot_manage_staff`
- `owner_creates_and_lists_staff`
- `duplicate_email_is_rejected_case_insensitively`
- `validation_errors`
- `owner_cannot_demote_or_deactivate_self`
- `owner_can_demote_another_owner`
- `owner_resets_staff_password`
- `update_unknown_staff_returns_404`

## [test_text.py](../../backend/tests/test_text.py) (2)

- `slugify_vietnamese`
- `slugify_respects_max_length_without_trailing_dash`

