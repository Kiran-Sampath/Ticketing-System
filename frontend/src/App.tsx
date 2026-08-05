import { type FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CalendarDays,
  Inbox,
  LoaderCircle,
  MessageSquareText,
  Plus,
  RefreshCw,
  Search,
  TicketCheck,
  UserRound,
  X,
} from "lucide-react";

import { addTicketMessage, createTicket, fetchStatistics, fetchTicket, fetchTickets, updateTicketStatus } from "./api";
import type { MessageCreateInput, TicketCreateInput, TicketDetail, TicketPriority, TicketStatistics, TicketStatus, TicketSummary } from "./types";

const emptyStatistics: TicketStatistics = {
  total: 0,
  open: 0,
  in_progress: 0,
  resolved: 0,
};

const statusLabels: Record<TicketStatus, string> = {
  open: "Open",
  in_progress: "In progress",
  resolved: "Resolved",
};

const initialTicketForm: TicketCreateInput = {
  title: "",
  description: null,
  priority: "medium",
  category: null,
  created_by: "",
};

function formatDate(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(value));
}

export default function App() {
  const [tickets, setTickets] = useState<TicketSummary[]>([]);
  const [statistics, setStatistics] = useState(emptyStatistics);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | TicketStatus>("all");
  const [priorityFilter, setPriorityFilter] = useState<"all" | TicketPriority>("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [ticketForm, setTicketForm] = useState<TicketCreateInput>(initialTicketForm);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [selectedTicket, setSelectedTicket] = useState<TicketDetail | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [messageForm, setMessageForm] = useState<MessageCreateInput>({ author: "", message_text: "" });
  const [messageError, setMessageError] = useState<string | null>(null);
  const [sendingMessage, setSendingMessage] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [loadedTickets, loadedStatistics] = await Promise.all([
        fetchTickets(),
        fetchStatistics(),
      ]);
      setTickets(loadedTickets);
      setStatistics(loadedStatistics);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "The support dashboard could not be loaded.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  async function handleCreateTicket(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const title = ticketForm.title.trim();
    const createdBy = ticketForm.created_by.trim();
    if (!title || !createdBy) {
      setFormError("Title and requester are required.");
      return;
    }

    setSaving(true);
    setFormError(null);
    try {
      await createTicket({
        ...ticketForm,
        title,
        created_by: createdBy,
        description: ticketForm.description?.trim() || null,
        category: ticketForm.category?.trim() || null,
      });
      setTicketForm(initialTicketForm);
      setShowCreateDialog(false);
      await loadDashboard();
    } catch (requestError) {
      setFormError(requestError instanceof Error ? requestError.message : "The ticket could not be created.");
    } finally {
      setSaving(false);
    }
  }

  function updateForm<K extends keyof TicketCreateInput>(key: K, value: TicketCreateInput[K]) {
    setTicketForm((current) => ({ ...current, [key]: value }));
  }

  function openCreateDialog() {
    setFormError(null);
    setShowCreateDialog(true);
  }

  function closeCreateDialog() {
    if (!saving) {
      setShowCreateDialog(false);
      setFormError(null);
    }
  }

  async function openTicket(ticketId: number) {
    setDetailOpen(true);
    setDetailLoading(true);
    setDetailError(null);
    setSelectedTicket(null);
    setMessageForm({ author: "", message_text: "" });
    setMessageError(null);
    setStatusError(null);
    try {
      setSelectedTicket(await fetchTicket(ticketId));
    } catch (requestError) {
      setDetailError(requestError instanceof Error ? requestError.message : "The ticket could not be loaded.");
    } finally {
      setDetailLoading(false);
    }
  }

  function closeTicket() {
    setDetailOpen(false);
    setSelectedTicket(null);
    setDetailError(null);
    setMessageError(null);
    setStatusError(null);
  }

  async function handleAddMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedTicket) return;

    const author = messageForm.author.trim();
    const messageText = messageForm.message_text.trim();
    if (!author || !messageText) {
      setMessageError("Author and message are required.");
      return;
    }

    setSendingMessage(true);
    setMessageError(null);
    try {
      await addTicketMessage(selectedTicket.ticket_id, { author, message_text: messageText });
      const refreshedTicket = await fetchTicket(selectedTicket.ticket_id);
      setSelectedTicket(refreshedTicket);
      setMessageForm((current) => ({ ...current, message_text: "" }));
      await loadDashboard();
    } catch (requestError) {
      setMessageError(requestError instanceof Error ? requestError.message : "The message could not be added.");
    } finally {
      setSendingMessage(false);
    }
  }

  async function handleStatusChange(status: TicketStatus) {
    if (!selectedTicket || selectedTicket.status === status) return;
    const previousTicket = selectedTicket;
    setUpdatingStatus(true);
    setStatusError(null);
    setSelectedTicket({ ...selectedTicket, status });
    try {
      const updatedTicket = await updateTicketStatus(selectedTicket.ticket_id, status);
      setSelectedTicket(updatedTicket);
      await loadDashboard();
    } catch (requestError) {
      setSelectedTicket(previousTicket);
      setStatusError(requestError instanceof Error ? requestError.message : "The status could not be updated.");
    } finally {
      setUpdatingStatus(false);
    }
  }

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const visibleTickets = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    return tickets.filter((ticket) => {
      const matchesStatus = statusFilter === "all" || ticket.status === statusFilter;
      const matchesPriority = priorityFilter === "all" || ticket.priority === priorityFilter;
      const matchesQuery = !normalizedQuery ||
        [ticket.title, ticket.description, ticket.category, ticket.created_by]
          .filter(Boolean)
          .some((value) => value!.toLocaleLowerCase().includes(normalizedQuery));
      return matchesStatus && matchesPriority && matchesQuery;
    });
  }, [priorityFilter, query, statusFilter, tickets]);

  const metrics = [
    { label: "All tickets", value: statistics.total },
    { label: "Open", value: statistics.open },
    { label: "In progress", value: statistics.in_progress },
    { label: "Resolved", value: statistics.resolved },
  ];

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#tickets" aria-label="Resolve home">
          <span className="brand-mark"><TicketCheck size={21} /></span>
          <span><strong>Resolve</strong><small>Support workspace</small></span>
        </a>
        <div className="workspace-user">
          <span className="connection-state"><i /> Lakebase connected</span>
          <span className="avatar">KS</span>
          <span className="user-copy"><strong>Support team</strong><small>Internal workspace</small></span>
        </div>
      </header>

      <main>
        <header className="page-header">
          <div>
            <p className="eyebrow">Support operations</p>
            <h1>Tickets</h1>
            <p className="subtitle">Track requests and keep every conversation moving.</p>
          </div>
          <button className="primary-button" type="button" onClick={openCreateDialog}>
            <Plus size={18} /> New ticket
          </button>
        </header>

        <section className="metrics" aria-label="Ticket statistics">
          {metrics.map((metric) => (
            <article className="metric-card" key={metric.label}>
              <span>{metric.label}</span>
              <strong>{loading ? "—" : metric.value}</strong>
            </article>
          ))}
        </section>

        <section className="ticket-panel" id="tickets">
          <div className="toolbar">
            <label className="search-box">
              <Search size={18} />
              <input
                type="search"
                placeholder="Search tickets"
                aria-label="Search tickets"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </label>
            <div className="toolbar-actions">
              <select
                className="status-filter"
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value as "all" | TicketStatus)}
                aria-label="Filter by status"
              >
                <option value="all">All statuses</option>
                <option value="open">Open</option>
                <option value="in_progress">In progress</option>
                <option value="resolved">Resolved</option>
              </select>
              <select
                className="status-filter"
                value={priorityFilter}
                onChange={(event) => setPriorityFilter(event.target.value as "all" | TicketPriority)}
                aria-label="Filter by priority"
              >
                <option value="all">All priorities</option>
                <option value="urgent">Urgent</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
              <button className="icon-button" type="button" onClick={() => void loadDashboard()} aria-label="Refresh tickets">
                <RefreshCw size={17} />
              </button>
            </div>
          </div>

          {loading ? (
            <div className="panel-state" role="status">
              <LoaderCircle className="spin" size={26} />
              <p>Loading tickets from Lakebase…</p>
            </div>
          ) : error ? (
            <div className="panel-state error-state" role="alert">
              <AlertCircle size={28} />
              <h2>Couldn’t load tickets</h2>
              <p>{error}</p>
              <button className="secondary-button" type="button" onClick={() => void loadDashboard()}>Try again</button>
            </div>
          ) : visibleTickets.length ? (
            <div className="ticket-list">
              {visibleTickets.map((ticket) => (
                <button className="ticket-row" type="button" key={ticket.ticket_id} onClick={() => void openTicket(ticket.ticket_id)}>
                  <span className={`priority-marker priority-${ticket.priority}`} aria-label={`${ticket.priority} priority`} />
                  <span className="ticket-copy">
                    <span className="ticket-heading">
                      <strong>{ticket.title}</strong>
                      <span className={`status-badge status-${ticket.status}`}>{statusLabels[ticket.status]}</span>
                    </span>
                    <span className="ticket-description">{ticket.description || "No description provided."}</span>
                    <span className="ticket-meta">
                      <span>#{ticket.ticket_id}</span>
                      {ticket.category && <span>{ticket.category}</span>}
                      <span>Created by {ticket.created_by}</span>
                      <span>{formatDate(ticket.created_at)}</span>
                    </span>
                  </span>
                  <span className="message-count"><MessageSquareText size={16} /> {ticket.message_count}</span>
                </button>
              ))}
            </div>
          ) : (
            <div className="empty-state">
              <span className="empty-icon"><Inbox size={28} /></span>
              <h2>{tickets.length ? "No matching tickets" : "No tickets yet"}</h2>
              <p>{tickets.length ? "Try changing your search, status, or priority filter." : "Create the first support request to start a conversation."}</p>
            </div>
          )}
        </section>
      </main>

      {showCreateDialog && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) closeCreateDialog();
        }}>
          <section className="modal" role="dialog" aria-modal="true" aria-labelledby="new-ticket-title">
            <header className="modal-header">
              <div>
                <p className="eyebrow">New request</p>
                <h2 id="new-ticket-title">Create a support ticket</h2>
              </div>
              <button className="close-button" type="button" onClick={closeCreateDialog} aria-label="Close dialog">
                <X size={20} />
              </button>
            </header>

            <form onSubmit={(event) => void handleCreateTicket(event)}>
              <div className="form-body">
                <label className="field field-wide">
                  <span>Title <b>*</b></span>
                  <input
                    autoFocus
                    required
                    maxLength={200}
                    value={ticketForm.title}
                    onChange={(event) => updateForm("title", event.target.value)}
                    placeholder="Briefly describe the issue"
                  />
                </label>

                <label className="field field-wide">
                  <span>Description</span>
                  <textarea
                    maxLength={5000}
                    rows={4}
                    value={ticketForm.description ?? ""}
                    onChange={(event) => updateForm("description", event.target.value)}
                    placeholder="Add the details someone will need to investigate"
                  />
                </label>

                <label className="field">
                  <span>Requester <b>*</b></span>
                  <input
                    required
                    maxLength={100}
                    value={ticketForm.created_by}
                    onChange={(event) => updateForm("created_by", event.target.value)}
                    placeholder="Name or email"
                  />
                </label>

                <label className="field">
                  <span>Category</span>
                  <input
                    maxLength={50}
                    value={ticketForm.category ?? ""}
                    onChange={(event) => updateForm("category", event.target.value)}
                    placeholder="Access, reporting, billing…"
                  />
                </label>

                <label className="field">
                  <span>Priority</span>
                  <select
                    value={ticketForm.priority}
                    onChange={(event) => updateForm("priority", event.target.value as TicketPriority)}
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </label>
              </div>

              {formError && <p className="form-error" role="alert"><AlertCircle size={16} /> {formError}</p>}

              <footer className="modal-footer">
                <button className="secondary-button" type="button" onClick={closeCreateDialog} disabled={saving}>Cancel</button>
                <button className="primary-button" type="submit" disabled={saving}>
                  {saving ? <LoaderCircle className="spin" size={17} /> : <Plus size={17} />}
                  {saving ? "Creating…" : "Create ticket"}
                </button>
              </footer>
            </form>
          </section>
        </div>
      )}

      {detailOpen && (
        <div className="drawer-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) closeTicket();
        }}>
          <aside className="ticket-drawer" role="dialog" aria-modal="true" aria-labelledby="ticket-detail-title">
            <header className="drawer-header">
              <span className="drawer-kicker">Ticket details</span>
              <button className="close-button" type="button" onClick={closeTicket} aria-label="Close ticket details">
                <X size={20} />
              </button>
            </header>

            {detailLoading ? (
              <div className="panel-state" role="status">
                <LoaderCircle className="spin" size={26} />
                <p>Loading conversation from Lakebase…</p>
              </div>
            ) : detailError ? (
              <div className="panel-state error-state" role="alert">
                <AlertCircle size={28} />
                <h2>Couldn’t load ticket</h2>
                <p>{detailError}</p>
              </div>
            ) : selectedTicket && (
              <div className="drawer-content">
                <section className="ticket-overview">
                  <div className="ticket-id-row">
                    <span>#{selectedTicket.ticket_id}</span>
                    <span className={`priority-label priority-text-${selectedTicket.priority}`}>{selectedTicket.priority} priority</span>
                  </div>
                  <h2 id="ticket-detail-title">{selectedTicket.title}</h2>
                  <p className="detail-description">{selectedTicket.description || "No description provided."}</p>
                  <div className="detail-facts">
                    <span><UserRound size={15} /> {selectedTicket.created_by}</span>
                    <span><CalendarDays size={15} /> {formatDate(selectedTicket.created_at)}</span>
                    {selectedTicket.category && <span className="category-pill">{selectedTicket.category}</span>}
                  </div>
                  <div className="status-control">
                    <label htmlFor="ticket-status">Status</label>
                    <div className="status-select-wrap">
                      {updatingStatus && <LoaderCircle className="spin" size={15} />}
                      <select
                        id="ticket-status"
                        className={`status-select status-select-${selectedTicket.status}`}
                        value={selectedTicket.status}
                        disabled={updatingStatus}
                        onChange={(event) => void handleStatusChange(event.target.value as TicketStatus)}
                      >
                        <option value="open">Open</option>
                        <option value="in_progress">In progress</option>
                        <option value="resolved">Resolved</option>
                      </select>
                    </div>
                    {statusError && <p className="inline-error" role="alert"><AlertCircle size={15} /> {statusError}</p>}
                  </div>
                </section>

                <section className="conversation">
                  <div className="section-heading">
                    <div>
                      <span className="drawer-kicker">Conversation</span>
                      <h3>{selectedTicket.message_count} {selectedTicket.message_count === 1 ? "message" : "messages"}</h3>
                    </div>
                  </div>

                  {selectedTicket.messages.length ? (
                    <div className="message-list">
                      {selectedTicket.messages.map((message) => (
                        <article className="message-card" key={message.message_id}>
                          <span className="message-avatar">{message.author.slice(0, 2).toUpperCase()}</span>
                          <div>
                            <header><strong>{message.author}</strong><time>{formatDate(message.created_at)}</time></header>
                            <p>{message.message_text}</p>
                          </div>
                        </article>
                      ))}
                    </div>
                  ) : (
                    <div className="conversation-empty">
                      <MessageSquareText size={23} />
                      <strong>No messages yet</strong>
                      <span>Add the first update to begin the conversation.</span>
                    </div>
                  )}

                  <form className="message-composer" onSubmit={(event) => void handleAddMessage(event)}>
                    <label className="field">
                      <span>Author <b>*</b></span>
                      <input
                        required
                        maxLength={100}
                        value={messageForm.author}
                        onChange={(event) => setMessageForm((current) => ({ ...current, author: event.target.value }))}
                        placeholder="Your name or email"
                      />
                    </label>
                    <label className="field">
                      <span>New message <b>*</b></span>
                      <textarea
                        required
                        maxLength={10000}
                        rows={3}
                        value={messageForm.message_text}
                        onChange={(event) => setMessageForm((current) => ({ ...current, message_text: event.target.value }))}
                        placeholder="Write an update or reply…"
                      />
                    </label>
                    {messageError && <p className="inline-error" role="alert"><AlertCircle size={15} /> {messageError}</p>}
                    <button className="primary-button composer-submit" type="submit" disabled={sendingMessage}>
                      {sendingMessage ? <LoaderCircle className="spin" size={16} /> : <MessageSquareText size={16} />}
                      {sendingMessage ? "Sending…" : "Add message"}
                    </button>
                  </form>
                </section>
              </div>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
