"""Thư viện ảnh: ảnh shop tự tải lên (bó hoa, loại hoa, dịch vụ / gói sự kiện).

Lưu thẳng trong PostgreSQL (bytea) vì Render xóa ổ đĩa mỗi lần deploy và dự án không dùng
dịch vụ lưu trữ ngoài. Ảnh được nén WebP ở trình duyệt trước khi gửi (thường < 400 KB) nên
bảng không phình nhanh. Các bảng khác giữ nguyên trường `image_url` / `image_urls` dạng URL:
URL của ảnh tải lên là `{PUBLIC_BASE_URL}/api/v1/media/{id}`.
"""

from datetime import datetime

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    Integer,
    LargeBinary,
    String,
    func,
)
from sqlalchemy.orm import Mapped, deferred, mapped_column

from app.models.base import Base


class MediaAsset(Base):
    __tablename__ = "media_assets"
    __table_args__ = (
        CheckConstraint("size_bytes > 0", name="size_positive"),
        CheckConstraint(
            "content_type IN ('image/jpeg', 'image/png', 'image/webp')", name="image_type"
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    content_type: Mapped[str] = mapped_column(String(40), nullable=False)
    # Không nạp nội dung khi liệt kê thư viện — chỉ nạp khi phục vụ ảnh
    data: Mapped[bytes] = deferred(mapped_column(LargeBinary, nullable=False))
    size_bytes: Mapped[int] = mapped_column(Integer, nullable=False)
    width: Mapped[int | None] = mapped_column(Integer)
    height: Mapped[int | None] = mapped_column(Integer)
    # Trùng nội dung thì dùng lại ảnh cũ thay vì lưu thêm bản sao
    sha256: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    original_name: Mapped[str | None] = mapped_column(String(255))
    alt: Mapped[str] = mapped_column(String(300), nullable=False, default="", server_default="")
    created_by_id: Mapped[int | None] = mapped_column(
        ForeignKey("staff_users.id", ondelete="SET NULL")
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
