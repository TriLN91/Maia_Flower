from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field

UsageKind = Literal["template", "flower_type", "event_service", "event_package"]


class MediaUsage(BaseModel):
    kind: UsageKind
    id: int
    name: str


class MediaOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    url: str
    content_type: str
    size_bytes: int
    width: int | None
    height: int | None
    original_name: str | None
    alt: str
    created_at: datetime
    used_by: list[MediaUsage] = []


class MediaUpdate(BaseModel):
    alt: Annotated[str, Field(max_length=300)]
