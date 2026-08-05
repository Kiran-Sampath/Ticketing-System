from fastapi import APIRouter, HTTPException, Query, status

from backend import repository
from backend.models import (
    MessageCreate,
    TicketCreate,
    TicketDetail,
    TicketMessage,
    TicketStatistics,
    TicketStatus,
    TicketStatusUpdate,
    TicketSummary,
)


router = APIRouter(prefix="/api", tags=["tickets"])


def _not_found(error: repository.TicketNotFoundError) -> HTTPException:
    return HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(error))


@router.get("/tickets", response_model=list[TicketSummary])
def list_tickets(
    ticket_status: TicketStatus | None = Query(default=None, alias="status"),
):
    return repository.list_tickets(ticket_status)


@router.get("/tickets/statistics", response_model=TicketStatistics)
def ticket_statistics():
    return repository.get_statistics()


@router.get("/tickets/{ticket_id}", response_model=TicketDetail)
def get_ticket(ticket_id: int):
    try:
        return repository.get_ticket(ticket_id)
    except repository.TicketNotFoundError as error:
        raise _not_found(error) from error


@router.post(
    "/tickets",
    response_model=TicketDetail,
    status_code=status.HTTP_201_CREATED,
)
def create_ticket(ticket: TicketCreate):
    return repository.create_ticket(ticket)


@router.post(
    "/tickets/{ticket_id}/messages",
    response_model=TicketMessage,
    status_code=status.HTTP_201_CREATED,
)
def add_message(ticket_id: int, message: MessageCreate):
    try:
        return repository.add_message(ticket_id, message)
    except repository.TicketNotFoundError as error:
        raise _not_found(error) from error


@router.patch("/tickets/{ticket_id}/status", response_model=TicketDetail)
def update_status(ticket_id: int, update: TicketStatusUpdate):
    try:
        return repository.update_ticket_status(ticket_id, update.status)
    except repository.TicketNotFoundError as error:
        raise _not_found(error) from error
