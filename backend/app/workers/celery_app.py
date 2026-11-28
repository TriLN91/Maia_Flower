"""Celery: job nền + lịch chạy định kỳ.

    celery -A app.workers.celery_app worker --loglevel=info      # worker
    celery -A app.workers.celery_app beat --loglevel=info        # bộ hẹn giờ
(Dev chạy gộp bằng `worker --beat` trong docker-compose; production nên tách 2 tiến trình
và chỉ chạy MỘT beat.)
"""

from celery import Celery
from celery.schedules import crontab

from app.core.config import get_settings

celery_app = Celery("maia_flower", broker=get_settings().redis_url, include=["app.workers.tasks"])
celery_app.conf.update(
    timezone="UTC",
    task_acks_late=True,  # worker chết giữa chừng -> task được chạy lại
    task_reject_on_worker_lost=True,
    worker_prefetch_multiplier=1,
    task_ignore_result=True,
    broker_connection_retry_on_startup=True,
    beat_schedule={
        "expire-unpaid-orders": {
            "task": "app.workers.tasks.expire_unpaid_orders",
            "schedule": 60.0,  # mỗi phút: đơn quá 15' chưa trả tiền sẽ được nhả trong ≤ 1'
        },
        "recompute-forecasts": {
            "task": "app.workers.tasks.recompute_forecasts",
            "schedule": crontab(hour=17, minute=15),  # 00:15 giờ VN — trước job giá phút 5
        },
        "recompute-pricing": {
            "task": "app.workers.tasks.recompute_pricing",
            "schedule": crontab(minute=5),  # mỗi giờ, phút thứ 5
        },
        "demo-auto-restock": {
            "task": "app.workers.tasks.demo_auto_restock",
            "schedule": crontab(hour=23, minute=0),  # 06:00 giờ VN (task tự bỏ qua nếu không demo)
        },
        "expire-event-quotations": {
            "task": "app.workers.tasks.expire_event_quotations",
            "schedule": crontab(hour=17, minute=45),  # 00:45 giờ VN
        },
        "mark-expired-batches": {
            "task": "app.workers.tasks.mark_expired_batches",
            "schedule": crontab(hour=17, minute=30),  # 17:30 UTC = 00:30 giờ Việt Nam
        },
    },
)
