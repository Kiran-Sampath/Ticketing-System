import type { MessageCreateInput, TicketCreateInput, TicketDetail, TicketMessage, TicketStatistics, TicketStatus, TicketSummary } from "./types";

export class ApiError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message);
  }
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...options,
    headers: {
      Accept: "application/json",
      ...(options?.body ? { "Content-Type": "application/json" } : {}),
      ...options?.headers,
    },
  });

  if (!response.ok) {
    let message = "The request could not be completed.";
    try {
      const body = (await response.json()) as { detail?: string | Array<{ msg?: string }> };
      if (typeof body.detail === "string") message = body.detail;
      if (Array.isArray(body.detail)) {
        message = body.detail.map((item) => item.msg).filter(Boolean).join(" ") || message;
      }
    } catch {
      // Preserve the safe fallback when the server response is not JSON.
    }
    throw new ApiError(message, response.status);
  }

  return response.json() as Promise<T>;
}

export function fetchTickets(): Promise<TicketSummary[]> {
  return request<TicketSummary[]>("/api/tickets");
}

export function fetchStatistics(): Promise<TicketStatistics> {
  return request<TicketStatistics>("/api/tickets/statistics");
}

export function fetchTicket(ticketId: number): Promise<TicketDetail> {
  return request<TicketDetail>(`/api/tickets/${ticketId}`);
}

export function createTicket(ticket: TicketCreateInput): Promise<TicketDetail> {
  return request<TicketDetail>("/api/tickets", {
    method: "POST",
    body: JSON.stringify(ticket),
  });
}

export function addTicketMessage(ticketId: number, message: MessageCreateInput): Promise<TicketMessage> {
  return request<TicketMessage>(`/api/tickets/${ticketId}/messages`, {
    method: "POST",
    body: JSON.stringify(message),
  });
}

export function updateTicketStatus(ticketId: number, status: TicketStatus): Promise<TicketDetail> {
  return request<TicketDetail>(`/api/tickets/${ticketId}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
}
