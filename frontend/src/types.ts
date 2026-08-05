export type TicketStatus = "open" | "in_progress" | "resolved";
export type TicketPriority = "low" | "medium" | "high" | "urgent";

export interface TicketSummary {
  ticket_id: number;
  title: string;
  description: string | null;
  status: TicketStatus;
  priority: TicketPriority;
  category: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
  message_count: number;
}

export interface TicketMessage {
  message_id: number;
  ticket_id: number;
  message_text: string;
  author: string;
  created_at: string;
}

export interface TicketDetail extends TicketSummary {
  messages: TicketMessage[];
}

export interface TicketCreateInput {
  title: string;
  description: string | null;
  priority: TicketPriority;
  category: string | null;
  created_by: string;
}

export interface MessageCreateInput {
  message_text: string;
  author: string;
}

export interface TicketStatistics {
  total: number;
  open: number;
  in_progress: number;
  resolved: number;
}
