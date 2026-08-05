"""Add the required demonstration records through the application data layer."""

from backend.database import close_connection_pool
from backend.models import MessageCreate, TicketCreate, TicketPriority, TicketStatus
from backend.repository import (
    add_message,
    create_ticket,
    get_ticket,
    list_tickets,
    update_ticket_status,
)


SAMPLE_TICKETS = [
    {
        "ticket": TicketCreate(
            title="Scheduled report not arriving",
            description="The daily sales report has not arrived for two days.",
            priority=TicketPriority.MEDIUM,
            category="Reporting",
            created_by="jamie.lee",
        ),
        "status": TicketStatus.OPEN,
        "messages": [
            MessageCreate(
                author="jamie.lee",
                message_text="The report normally arrives every weekday at 7:00 AM.",
            ),
            MessageCreate(
                author="support.agent",
                message_text="We are checking the scheduled job and its delivery settings.",
            ),
        ],
    },
    {
        "ticket": TicketCreate(
            title="Incorrect customer totals",
            description="Dashboard totals differ from the exported CSV.",
            priority=TicketPriority.URGENT,
            category="Data Quality",
            created_by="morgan.smith",
        ),
        "status": TicketStatus.RESOLVED,
        "messages": [
            MessageCreate(
                author="morgan.smith",
                message_text="The CSV contains 12 more customers than the dashboard.",
            ),
            MessageCreate(
                author="support.agent",
                message_text="The dashboard cache was refreshed and the totals now match.",
            ),
        ],
    },
]


def seed() -> None:
    tickets_by_title = {ticket["title"]: ticket for ticket in list_tickets()}

    for sample in SAMPLE_TICKETS:
        ticket_input = sample["ticket"]
        summary = tickets_by_title.get(ticket_input.title)
        if summary is None:
            detail = create_ticket(ticket_input)
            ticket_id = detail["ticket_id"]
        else:
            ticket_id = summary["ticket_id"]

        detail = get_ticket(ticket_id)
        existing_text = {message["message_text"] for message in detail["messages"]}
        for message in sample["messages"]:
            if message.message_text not in existing_text:
                add_message(ticket_id, message)

        update_ticket_status(ticket_id, sample["status"])
        final = get_ticket(ticket_id)
        print(
            f"#{ticket_id}: {final['title']} | "
            f"{final['status']} | {len(final['messages'])} messages"
        )


if __name__ == "__main__":
    try:
        seed()
    finally:
        close_connection_pool()
