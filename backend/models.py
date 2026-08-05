from datetime import datetime
from enum import StrEnum

from pydantic import BaseModel, ConfigDict, Field, field_validator


class TicketStatus(StrEnum):
    OPEN = "open"
    IN_PROGRESS = "in_progress"
    RESOLVED = "resolved"


class TicketPriority(StrEnum):
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    URGENT = "urgent"


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class TicketCreate(StrictModel):
    title: str = Field(min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=5000)
    priority: TicketPriority = TicketPriority.MEDIUM
    category: str | None = Field(default=None, max_length=50)
    created_by: str = Field(min_length=1, max_length=100)

    @field_validator("description", "category")
    @classmethod
    def empty_optional_strings_become_none(cls, value: str | None) -> str | None:
        return value or None


class TicketStatusUpdate(StrictModel):
    status: TicketStatus


class MessageCreate(StrictModel):
    message_text: str = Field(min_length=1, max_length=10000)
    author: str = Field(min_length=1, max_length=100)


class TicketMessage(BaseModel):
    message_id: int
    ticket_id: int
    message_text: str
    author: str
    created_at: datetime


class TicketSummary(BaseModel):
    ticket_id: int
    title: str
    description: str | None
    status: TicketStatus
    priority: TicketPriority
    category: str | None
    created_by: str
    created_at: datetime
    updated_at: datetime
    message_count: int = 0


class TicketDetail(TicketSummary):
    messages: list[TicketMessage]


class TicketStatistics(BaseModel):
    total: int
    open: int
    in_progress: int
    resolved: int
