from typing import Any

from psycopg import sql

from backend.database import get_connection_pool
from backend.models import MessageCreate, TicketCreate, TicketStatus


SCHEMA = sql.Identifier("support_app")
TICKETS = sql.Identifier("tickets")
MESSAGES = sql.Identifier("ticket_messages")


class TicketNotFoundError(LookupError):
    """Raised when a requested ticket does not exist."""


def list_tickets(status: TicketStatus | None = None) -> list[dict[str, Any]]:
    statement = sql.SQL(
        """
        SELECT t.ticket_id, t.title, t.description, t.status, t.priority,
               t.category, t.created_by, t.created_at, t.updated_at,
               COUNT(m.message_id)::int AS message_count
        FROM {}.{} AS t
        LEFT JOIN {}.{} AS m ON m.ticket_id = t.ticket_id
        """
    ).format(SCHEMA, TICKETS, SCHEMA, MESSAGES)
    parameters: tuple[Any, ...] = ()
    if status is not None:
        statement += sql.SQL(" WHERE t.status = %s")
        parameters = (status.value,)
    statement += sql.SQL(
        """
        GROUP BY t.ticket_id, t.title, t.description, t.status, t.priority,
                 t.category, t.created_by, t.created_at, t.updated_at
        ORDER BY t.updated_at DESC, t.ticket_id DESC
        """
    )

    with get_connection_pool().connection() as connection:
        with connection.cursor() as cursor:
            cursor.execute(statement, parameters)
            return list(cursor.fetchall())


def get_ticket(ticket_id: int) -> dict[str, Any]:
    ticket_statement = sql.SQL(
        """
        SELECT t.ticket_id, t.title, t.description, t.status, t.priority,
               t.category, t.created_by, t.created_at, t.updated_at,
               COUNT(m.message_id)::int AS message_count
        FROM {}.{} AS t
        LEFT JOIN {}.{} AS m ON m.ticket_id = t.ticket_id
        WHERE t.ticket_id = %s
        GROUP BY t.ticket_id, t.title, t.description, t.status, t.priority,
                 t.category, t.created_by, t.created_at, t.updated_at
        """
    ).format(SCHEMA, TICKETS, SCHEMA, MESSAGES)
    messages_statement = sql.SQL(
        """
        SELECT message_id, ticket_id, message_text, author, created_at
        FROM {}.{}
        WHERE ticket_id = %s
        ORDER BY created_at ASC, message_id ASC
        """
    ).format(SCHEMA, MESSAGES)

    with get_connection_pool().connection() as connection:
        with connection.cursor() as cursor:
            cursor.execute(ticket_statement, (ticket_id,))
            ticket = cursor.fetchone()
            if ticket is None:
                raise TicketNotFoundError(f"Ticket {ticket_id} was not found.")
            cursor.execute(messages_statement, (ticket_id,))
            ticket["messages"] = list(cursor.fetchall())
            return ticket


def create_ticket(ticket: TicketCreate) -> dict[str, Any]:
    statement = sql.SQL(
        """
        INSERT INTO {}.{} (title, description, priority, category, created_by)
        VALUES (%s, %s, %s, %s, %s)
        RETURNING ticket_id
        """
    ).format(SCHEMA, TICKETS)

    with get_connection_pool().connection() as connection:
        with connection.cursor() as cursor:
            cursor.execute(
                statement,
                (
                    ticket.title,
                    ticket.description,
                    ticket.priority.value,
                    ticket.category,
                    ticket.created_by,
                ),
            )
            created = cursor.fetchone()
    return get_ticket(created["ticket_id"])


def add_message(ticket_id: int, message: MessageCreate) -> dict[str, Any]:
    ticket_check = sql.SQL("SELECT 1 FROM {}.{} WHERE ticket_id = %s").format(
        SCHEMA, TICKETS
    )
    insert_statement = sql.SQL(
        """
        INSERT INTO {}.{} (ticket_id, message_text, author)
        VALUES (%s, %s, %s)
        RETURNING message_id, ticket_id, message_text, author, created_at
        """
    ).format(SCHEMA, MESSAGES)
    touch_statement = sql.SQL(
        "UPDATE {}.{} SET updated_at = CURRENT_TIMESTAMP WHERE ticket_id = %s"
    ).format(SCHEMA, TICKETS)

    with get_connection_pool().connection() as connection:
        with connection.cursor() as cursor:
            cursor.execute(ticket_check, (ticket_id,))
            if cursor.fetchone() is None:
                raise TicketNotFoundError(f"Ticket {ticket_id} was not found.")
            cursor.execute(
                insert_statement,
                (ticket_id, message.message_text, message.author),
            )
            created = cursor.fetchone()
            cursor.execute(touch_statement, (ticket_id,))
            return created


def update_ticket_status(ticket_id: int, status: TicketStatus) -> dict[str, Any]:
    statement = sql.SQL(
        """
        UPDATE {}.{}
        SET status = %s, updated_at = CURRENT_TIMESTAMP
        WHERE ticket_id = %s
        RETURNING ticket_id
        """
    ).format(SCHEMA, TICKETS)

    with get_connection_pool().connection() as connection:
        with connection.cursor() as cursor:
            cursor.execute(statement, (status.value, ticket_id))
            updated = cursor.fetchone()
            if updated is None:
                raise TicketNotFoundError(f"Ticket {ticket_id} was not found.")
    return get_ticket(ticket_id)


def get_statistics() -> dict[str, int]:
    statement = sql.SQL(
        """
        SELECT COUNT(*)::int AS total,
               COUNT(*) FILTER (WHERE status = 'open')::int AS open,
               COUNT(*) FILTER (WHERE status = 'in_progress')::int AS in_progress,
               COUNT(*) FILTER (WHERE status = 'resolved')::int AS resolved
        FROM {}.{}
        """
    ).format(SCHEMA, TICKETS)

    with get_connection_pool().connection() as connection:
        with connection.cursor() as cursor:
            cursor.execute(statement)
            return cursor.fetchone()
