import { useEffect, useState, useCallback } from 'react';
import {
  LifeBuoy, Mail, Phone, CheckCircle2, Trash2, X, ExternalLink, MessageSquare, Image, RefreshCw, Check,
} from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import { PageHeader } from '@/components/Layout';
import { KPICard } from '@/components/KPICard';
import { ErrorState, EmptyState } from '@/components/EmptyState';
import { date, timeAgo } from '@/lib/format';
import { useLocale } from '@/context/LocaleContext';
import { useRole } from '@/context/RoleContext';
import { useConfirm } from '@/components/ConfirmActionModal';
import { useToast } from '@/context/ToastContext';

interface SupportTicketMessage {
  id: string;
  sender: 'user' | 'admin';
  name: string;
  message: string;
  created_at: string;
}

interface SupportTicket {
  id: number;
  user_id?: number | null;
  app: 'dawaty' | 'digital_menu';
  name: string;
  email: string;
  phone?: string;
  subject?: string;
  message: string;
  admin_reply?: string | null;
  replied_at?: string | null;
  messages?: SupportTicketMessage[];
  thread?: SupportTicketMessage[];
  screenshot_path?: string;
  status: 'open' | 'in_progress' | 'resolved';
  created_at: string;
}

const getTicketThread = (t: SupportTicket): SupportTicketMessage[] => {
  if (t.messages && Array.isArray(t.messages) && t.messages.length > 0) return t.messages;
  if (t.thread && Array.isArray(t.thread) && t.thread.length > 0) return t.thread;
  const list: SupportTicketMessage[] = [];
  if (t.message) {
    list.push({
      id: `msg_user_${t.id}`,
      sender: 'user',
      name: t.name || 'العميل',
      message: t.message,
      created_at: t.created_at,
    });
  }
  if (t.admin_reply) {
    list.push({
      id: `msg_admin_${t.id}`,
      sender: 'admin',
      name: 'الدعم الفني',
      message: t.admin_reply,
      created_at: t.replied_at || t.created_at,
    });
  }
  return list;
};


interface DeletionRequest {
  id: number;
  app: 'dawaty' | 'digital_menu';
  email: string;
  phone?: string;
  store_name?: string;
  reason?: string;
  status: 'pending' | 'completed' | 'dismissed';
  created_at: string;
}

export function SupportPage() {
  const { t } = useLocale();
  const { isOwner, assignedApps } = useRole();
  const allowedAppOptions = ([
    { value: 'dawaty', label: t('nav.dawaty') },
    { value: 'digital_menu', label: t('nav.digital_menu') },
    { value: 'cv_maker', label: t('nav.cv_maker') },
    { value: 'qr_me', label: t('nav.qr_me') },
    { value: 'local_store', label: t('nav.local_store') },
  ]).filter(opt => isOwner || assignedApps.includes(opt.value));
  const toast = useToast();
  const { confirm, confirmDialog } = useConfirm();
  const [activeTab, setActiveTab] = useState<'tickets' | 'deletions'>('tickets');
  const [overview, setOverview] = useState({ pending_deletions: 0, open_tickets: 0, total_tickets: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Tickets state
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [ticketStatus, setTicketStatus] = useState('all');
  const [ticketApp, setTicketApp] = useState('all');

  // Reply state
  const [replyingTicketId, setReplyingTicketId] = useState<number | null>(null);
  const [replyText, setReplyText] = useState('');
  const [isSubmittingReply, setIsSubmittingReply] = useState(false);

  // Deletions state
  const [deletions, setDeletions] = useState<DeletionRequest[]>([]);
  const [deletionStatus, setDeletionStatus] = useState('all');
  const [deletionApp, setDeletionApp] = useState('all');

  // Screenshot modal
  const [previewImage, setPreviewImage] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const ovRes = await api.support.overview();
      setOverview(ovRes.data);

      if (activeTab === 'tickets') {
        const tRes = await api.support.tickets({
          status: ticketStatus === 'all' ? undefined : ticketStatus,
          app: ticketApp === 'all' ? undefined : ticketApp,
        });
        setTickets(tRes.data || []);
      } else {
        const dRes = await api.support.deletionRequests({
          status: deletionStatus === 'all' ? undefined : deletionStatus,
          app: deletionApp === 'all' ? undefined : deletionApp,
        });
        setDeletions(dRes.data || []);
      }
    } catch (err) {
      setError(errorMessage(err, t('sys.sup.failed_to_load_support_records')));
    } finally {
      setLoading(false);
    }
  }, [activeTab, ticketStatus, ticketApp, deletionStatus, deletionApp, t]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleUpdateTicketStatus = async (id: number, status: 'open' | 'in_progress' | 'resolved') => {
    try {
      await api.support.updateTicket(id, status);
      setTickets(prev => prev.map(tItem => tItem.id === id ? { ...tItem, status } : tItem));
      if (status === 'resolved') {
        setOverview(prev => ({ ...prev, open_tickets: Math.max(0, prev.open_tickets - 1) }));
      }
      toast.success(t('sys.sup.ticket_status_updated'));
    } catch (err) {
      toast.error(t('sys.sup.failed_to_update_ticket_status'), errorMessage(err, ''));
    }
  };

  const handleSendReply = async (id: number) => {
    if (!replyText.trim()) return;
    setIsSubmittingReply(true);
    try {
      const res = await api.support.updateTicket(id, {
        status: 'resolved',
        admin_reply: replyText.trim(),
      });
      const updatedData = res?.data;
      setTickets(prev =>
        prev.map(tItem => {
          if (tItem.id !== id) return tItem;
          const currentThread = getTicketThread(tItem);
          const newThread = updatedData?.messages || updatedData?.thread || [
            ...currentThread,
            {
              id: 'msg_admin_' + Date.now(),
              sender: 'admin' as const,
              name: 'الدعم الفني',
              message: replyText.trim(),
              created_at: new Date().toISOString(),
            }
          ];
          return {
            ...tItem,
            ...(updatedData || {}),
            status: 'resolved',
            admin_reply: replyText.trim(),
            replied_at: new Date().toISOString(),
            messages: newThread,
            thread: newThread,
          };
        })
      );
      setOverview(prev => ({ ...prev, open_tickets: Math.max(0, prev.open_tickets - 1) }));
      setReplyingTicketId(null);
      setReplyText('');
      toast.success(t('sys.sup.reply_sent_successfully'));
    } catch (err) {
      toast.error(t('sys.sup.failed_to_send_reply'), errorMessage(err, ''));
    } finally {
      setIsSubmittingReply(false);
    }
  };

  const handleExecuteDeletion = async (id: number, email: string) => {
    const ok = await confirm({
      title: t('sys.sup_delete_title'),
      message: t('sys.sup_delete_confirm', { email }),
      confirmLabel: t('common.delete'),
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await api.support.executeDeletion(id);
      setDeletions(prev => prev.map(d => d.id === id ? { ...d, status: 'completed' } : d));
      setOverview(prev => ({ ...prev, pending_deletions: Math.max(0, prev.pending_deletions - 1) }));
      toast.success(t('sys.sup_deleted', { email }));
    } catch (err) {
      toast.error(t('sys.sup.failed_to_execute_account_deletion'), errorMessage(err, ''));
    }
  };

  const handleDismissDeletion = async (id: number) => {
    try {
      await api.support.dismissDeletion(id);
      setDeletions(prev => prev.map(d => d.id === id ? { ...d, status: 'dismissed' } : d));
      setOverview(prev => ({ ...prev, pending_deletions: Math.max(0, prev.pending_deletions - 1) }));
      toast.info(t('sys.sup.deletion_request_dismissed'));
    } catch (err) {
      toast.error(t('sys.sup.failed_to_dismiss_request'), errorMessage(err, ''));
    }
  };

  return (
    <div>
      <PageHeader
        title={t('support.title')}
        description={t('support.description')}
        icon={<LifeBuoy className="w-5 h-5 text-brand-400" />}
      />

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <KPICard
          label={t('support.kpi_deletions')}
          value={overview.pending_deletions}
          format="num"
          icon={<Trash2 className="w-4 h-4" />}
          accent={overview.pending_deletions > 0 ? 'danger' : 'default'}
        />
        <KPICard
          label={t('support.kpi_open')}
          value={overview.open_tickets}
          format="num"
          icon={<MessageSquare className="w-4 h-4" />}
          accent={overview.open_tickets > 0 ? 'warning' : 'success'}
        />
        <KPICard
          label={t('support.kpi_total')}
          value={overview.total_tickets}
          format="num"
          icon={<LifeBuoy className="w-4 h-4" />}
        />
      </div>

      {/* Navigation Tabs (Tactile Segmented Control) */}
      <div className="flex items-center justify-between gap-3 p-1.5 rounded-2xl bg-ink-900/80 border border-ink-800/80 backdrop-blur-md shadow-inner mb-6">
        <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none">
          <button
            onClick={() => setActiveTab('tickets')}
            className={`flex items-center gap-2.5 px-4 min-h-[44px] rounded-xl text-xs sm:text-sm font-semibold transition-all duration-200 ease-out shrink-0 active:scale-[0.97] ${
              activeTab === 'tickets'
                ? 'bg-gradient-to-r from-ink-800 to-ink-850 text-brand-300 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08)] border border-ink-700/60 ring-1 ring-brand-500/20'
                : 'text-ink-400 hover:text-ink-200 hover:bg-ink-800/40 border border-transparent'
            }`}
          >
            <MessageSquare className="w-4 h-4" />
            <span>{t('support.tab_tickets')}</span>
            {overview.open_tickets > 0 && (
              <span className="px-2 py-0.5 rounded-full text-3xs font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30 animate-pulse">
                {overview.open_tickets}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('deletions')}
            className={`flex items-center gap-2.5 px-4 min-h-[44px] rounded-xl text-xs sm:text-sm font-semibold transition-all duration-200 ease-out shrink-0 active:scale-[0.97] ${
              activeTab === 'deletions'
                ? 'bg-gradient-to-r from-ink-800 to-ink-850 text-rose-300 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08)] border border-ink-700/60 ring-1 ring-rose-500/20'
                : 'text-ink-400 hover:text-ink-200 hover:bg-ink-800/40 border border-transparent'
            }`}
          >
            <Trash2 className="w-4 h-4" />
            <span>{t('support.tab_deletions')}</span>
            {overview.pending_deletions > 0 && (
              <span className="px-2 py-0.5 rounded-full text-3xs font-bold bg-rose-500/20 text-rose-300 border border-rose-500/30">
                {overview.pending_deletions}
              </span>
            )}
          </button>
        </div>

        <button
          onClick={loadData}
          className="p-2.5 min-h-[40px] min-w-[40px] rounded-xl text-ink-400 hover:text-white hover:bg-ink-800 transition active:scale-95 cursor-pointer"
          title={t('sys.sup.refresh_data')}
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {error ? (
        <ErrorState message={error} onRetry={loadData} />
      ) : activeTab === 'tickets' ? (
        /* TAB 1: SUPPORT TICKETS */
        <div className="space-y-4">
          {/* Filters */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-ink-900/90 border border-ink-800/80 text-xs shadow-inner">
            <div className="flex items-center gap-3">
              <span className="text-ink-400 font-semibold">{t('finance.th_product')}:</span>
              <select
                value={ticketApp}
                onChange={e => setTicketApp(e.target.value)}
                className="input py-1.5 px-3 bg-ink-950 text-xs rounded-xl border-ink-750 cursor-pointer"
              >
                <option value="all">{t('common.all')}</option>
                {allowedAppOptions.map(opt => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>

              <span className="text-ink-400 font-semibold ms-2">{t('common.status')}:</span>
              <select
                value={ticketStatus}
                onChange={e => setTicketStatus(e.target.value)}
                className="input py-1.5 px-3 bg-ink-950 text-xs rounded-xl border-ink-750 cursor-pointer"
              >
                <option value="all">{t('common.all')}</option>
                <option value="open">{t('support.status_open')}</option>
                <option value="in_progress">{t('support.status_in_progress')}</option>
                <option value="resolved">{t('support.status_resolved')}</option>
              </select>
            </div>

            <span className="text-ink-400 font-mono text-2xs bg-ink-800/80 px-2.5 py-1 rounded-lg">
              {t('support.found_tickets', { count: tickets.length })}
            </span>
          </div>

          {/* Tickets List */}
          {tickets.length === 0 ? (
            <div className="card p-8 rounded-2xl border border-ink-800/80">
              <EmptyState
                icon={<MessageSquare className="w-6 h-6 text-brand-400" />}
                title={t('sys.sup.no_support_tickets')}
                message={t('sys.sup.no_tickets_have_been_submitted_matching')}
              />
            </div>
          ) : (
            <div className="space-y-4">
              {tickets.map(ticket => (
                <div key={ticket.id} className="card p-6 rounded-2xl border border-ink-800/80 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)] hover:border-ink-700/80 transition-all duration-200 space-y-4">
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 pb-3 border-b border-ink-800/60">
                    <div className="flex items-center gap-3">
                      <span className={`px-2.5 py-1 rounded-lg text-2xs font-bold uppercase ${
                        ticket.app === 'dawaty'
                          ? 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                          : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                      }`}>
                        {ticket.app === 'dawaty' ? '💌 Dawaty' : '🍽️ Digital Menu'}
                      </span>
                      <h4 className="font-bold text-sm text-ink-100">{ticket.subject || t('sys.sup.support_request')}</h4>
                    </div>

                    <div className="flex items-center gap-2.5">
                      <span className={`px-3 py-1 rounded-full text-2xs font-bold ${
                        ticket.status === 'open'
                          ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                          : ticket.status === 'in_progress'
                          ? 'bg-blue-500/15 text-blue-300 border border-blue-500/30'
                          : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                      }`}>
                        {ticket.status === 'open' ? t('sys.sup.open') : ticket.status === 'in_progress' ? t('sys.sup.in_progress') : t('sys.sup.resolved')}
                      </span>
                      <span className="text-2xs text-ink-500">{timeAgo(ticket.created_at)}</span>
                    </div>
                  </div>

                  {/* Customer Info */}
                  <div className="flex flex-wrap items-center gap-4 text-xs text-ink-400">
                    <span className="font-medium text-ink-200">{t('sys.sup_from', { name: ticket.name })}</span>
                    {ticket.email && (
                      <a href={`mailto:${ticket.email}`} className="flex items-center gap-1 text-brand-400 hover:underline">
                        <Mail className="w-3 h-3" /> {ticket.email}
                      </a>
                    )}
                    {ticket.phone && (
                      <span className="flex items-center gap-1 text-ink-300">
                        <Phone className="w-3 h-3" /> {ticket.phone}
                      </span>
                    )}
                  </div>

                  {/* Screenshot Preview */}
                  {ticket.screenshot_path && (
                    <div className="pt-1 flex items-center gap-3">
                      <button
                        onClick={() => setPreviewImage(ticket.screenshot_path!)}
                        className="group flex items-center gap-2 p-1.5 pe-3 rounded-lg bg-ink-950 border border-ink-800 hover:border-brand-500/50 transition"
                      >
                        <img
                          src={ticket.screenshot_path}
                          alt="Thumbnail"
                          className="w-10 h-10 rounded object-cover border border-ink-700 group-hover:scale-105 transition"
                        />
                        <div className="text-start">
                          <p className="text-2xs font-semibold text-brand-400 flex items-center gap-1">
                            <Image className="w-3 h-3" /> {t('sys.sup.view_attached_screenshot')}
                          </p>
                          <p className="text-3xs text-ink-500">{t('sys.sup.click_to_enlarge')}</p>
                        </div>
                      </button>
                    </div>
                  )}

                  {/* Conversation Thread */}
                  <div className="space-y-2.5">
                    {getTicketThread(ticket).map(msg => (
                      <div
                        key={msg.id}
                        className={`p-3.5 rounded-xl border text-xs leading-relaxed ${
                          msg.sender === 'admin'
                            ? 'bg-emerald-500/10 border-emerald-500/30'
                            : 'bg-ink-950/60 border-ink-800'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1.5 text-2xs">
                          <span className={`flex items-center gap-1.5 font-bold ${
                            msg.sender === 'admin' ? 'text-emerald-400' : 'text-brand-400'
                          }`}>
                            {msg.sender === 'admin' ? (
                              <>
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                                {t('sys.sup.support_team_reply')}
                              </>
                            ) : (
                              <>
                                <MessageSquare className="w-3.5 h-3.5 text-brand-400" />
                                {msg.name || t('sys.sup.customer_message')}
                              </>
                            )}
                          </span>
                          <span className="text-ink-500 font-normal">{timeAgo(msg.created_at)}</span>
                        </div>
                        <p className={`whitespace-pre-wrap ${
                          msg.sender === 'admin' ? 'text-emerald-100 font-medium' : 'text-ink-200'
                        }`}>
                          {msg.message}
                        </p>
                      </div>
                    ))}
                  </div>

                  {/* Inline Reply Composer */}
                  {replyingTicketId === ticket.id && (
                    <div className="p-3.5 rounded-xl bg-ink-950 border border-brand-500/50 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-semibold text-brand-400 flex items-center gap-1.5">
                          <MessageSquare className="w-3.5 h-3.5" />
                          {t('sys.sup.write_reply_to_send_to_user')}
                        </label>
                        <span className="text-3xs text-ink-500">{ticket.name} ({ticket.email})</span>
                      </div>
                      <textarea
                        rows={3}
                        value={replyText}
                        onChange={e => setReplyText(e.target.value)}
                        placeholder={t('sys.sup.type_your_answer_or_problem_resolution')}
                        className="w-full p-2.5 rounded-lg bg-ink-900 border border-ink-700 text-xs text-ink-100 focus:outline-none focus:border-brand-500 resize-y"
                      />
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => { setReplyingTicketId(null); setReplyText(''); }}
                          className="px-3 py-1.5 rounded-lg text-2xs text-ink-400 hover:text-ink-200 transition"
                        >
                          {t('sys.ai.cancel')}
                        </button>
                        <button
                          type="button"
                          disabled={isSubmittingReply || !replyText.trim()}
                          onClick={() => handleSendReply(ticket.id)}
                          className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-2xs font-semibold bg-brand-500 hover:bg-brand-600 disabled:opacity-50 text-white transition shadow-sm"
                        >
                          {isSubmittingReply ? (
                            <span>{t('sys.sup.sending')}</span>
                          ) : (
                            <>
                              <MessageSquare className="w-3 h-3" />
                              <span>{t('sys.sup.send_reply_to_app')}</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Actions Bar */}
                  <div className="pt-2 flex items-center justify-between border-t border-ink-800/40 text-xs">
                    <span className="text-2xs text-ink-500">{t('sys.sup_ticket_no', { id: ticket.id, date: date(ticket.created_at) })}</span>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => {
                          if (replyingTicketId === ticket.id) {
                            setReplyingTicketId(null);
                            setReplyText('');
                          } else {
                            setReplyingTicketId(ticket.id);
                            setReplyText('');
                          }
                        }}
                        className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-2xs font-semibold bg-brand-500/15 hover:bg-brand-500/25 text-brand-400 border border-brand-500/30 transition"
                      >
                        <MessageSquare className="w-3 h-3" />
                        {ticket.admin_reply ? t('sys.sup_followup') : t('sys.sup_reply')}
                      </button>

                      {ticket.status !== 'resolved' ? (
                        <button
                          onClick={() => handleUpdateTicketStatus(ticket.id, 'resolved')}
                          className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-2xs font-semibold bg-emerald-600/15 hover:bg-emerald-600/25 text-emerald-400 border border-emerald-500/30 transition"
                        >
                          <Check className="w-3 h-3" /> {t('sys.sup.mark_as_resolved')}
                        </button>
                      ) : (
                        <button
                          onClick={() => handleUpdateTicketStatus(ticket.id, 'open')}
                          className="px-3 py-1.5 rounded-lg text-2xs font-semibold bg-ink-800 hover:bg-ink-700 text-ink-300 transition"
                        >
                          {t('sys.sup.reopen_ticket')}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        /* TAB 2: DELETION REQUESTS & FEEDBACK */
        <div className="space-y-4">
          {/* Filters */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-ink-900 border border-ink-800 text-xs">
            <div className="flex items-center gap-3">
              <span className="text-ink-400 font-medium">{t('finance.th_product')}:</span>
              <select
                value={deletionApp}
                onChange={e => setDeletionApp(e.target.value)}
                className="input py-1 px-2.5 bg-ink-950 text-xs"
              >
                <option value="all">{t('common.all')}</option>
                {allowedAppOptions.map(opt => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>

              <span className="text-ink-400 font-medium ms-2">{t('common.status')}:</span>
              <select
                value={deletionStatus}
                onChange={e => setDeletionStatus(e.target.value)}
                className="input py-1 px-2.5 bg-ink-950 text-xs"
              >
                <option value="all">{t('common.all')}</option>
                <option value="pending">{t('sys.sup.pending_review')}</option>
                <option value="completed">{t('sys.sup.completed')}</option>
                <option value="dismissed">{t('sys.sup.dismissed')}</option>
              </select>
            </div>

            <span className="text-ink-500 text-2xs">
              {t('sys.sup_requests_found', { n: deletions.length })}
            </span>
          </div>

          {/* Deletion Requests List */}
          {deletions.length === 0 ? (
            <div className="card p-8">
              <EmptyState
                icon={<Trash2 className="w-6 h-6 text-rose-400" />}
                title={t('sys.sup.no_deletion_requests')}
                message={t('sys.sup.no_account_deletion_requests_found_matching')}
              />
            </div>
          ) : (
            <div className="space-y-3">
              {deletions.map(d => (
                <div key={d.id} className="card p-5 border border-ink-800/80 hover:border-ink-700 transition space-y-3">
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 pb-2.5 border-b border-ink-800/60">
                    <div className="flex items-center gap-2.5">
                      <span className={`px-2 py-0.5 rounded-md text-2xs font-bold uppercase ${
                        d.app === 'dawaty'
                          ? 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                          : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                      }`}>
                        {d.app === 'dawaty' ? '💌 Dawaty' : '🍽️ Digital Menu'}
                      </span>
                      <span className="font-semibold text-sm text-ink-100">{d.email}</span>
                      {d.store_name && <span className="text-xs text-ink-400 font-mono">({d.store_name})</span>}
                    </div>

                    <div className="flex items-center gap-2">
                      <span className={`px-2.5 py-1 rounded-full text-2xs font-bold ${
                        d.status === 'pending'
                          ? 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                          : d.status === 'completed'
                          ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                          : 'bg-ink-800 text-ink-400 border border-ink-700'
                      }`}>
                        {d.status === 'pending'
                          ? t('sys.sup.pending_review')
                          : d.status === 'completed'
                          ? t('sys.sup.deleted_completed')
                          : t('sys.sup.dismissed')}
                      </span>
                      <span className="text-2xs text-ink-500">{timeAgo(d.created_at)}</span>
                    </div>
                  </div>

                  {/* Requester Contact */}
                  <div className="flex items-center gap-4 text-xs text-ink-400">
                    <span>{t('sys.sup.registered_email')} <strong className="text-ink-200">{d.email}</strong></span>
                    {d.phone && <span>{t('sys.sup.phone')} <strong className="text-ink-200">{d.phone}</strong></span>}
                  </div>

                  {/* Feedback / Reason Box */}
                  <div className="p-3.5 rounded-xl bg-amber-500/5 border border-amber-500/20 text-xs space-y-1">
                    <span className="font-bold text-amber-400 block text-2xs uppercase tracking-wider">
                      💡 {t('sys.sup.reason_for_deletion_user_feedback')}
                    </span>
                    <p className="text-ink-200 leading-relaxed italic">
                      {d.reason ? `"${d.reason}"` : <span className="text-ink-500 not-italic">{t('sys.sup.no_feedback_provided_by_the_user')}</span>}
                    </p>
                  </div>

                  {/* Actions */}
                  <div className="pt-2 flex items-center justify-between border-t border-ink-800/40 text-xs">
                    <span className="text-2xs text-ink-500">{t('sys.sup_request_no', { id: d.id, date: date(d.created_at) })}</span>

                    <div className="flex items-center gap-2">
                      {d.status === 'pending' && (
                        <>
                          <button
                            onClick={() => handleDismissDeletion(d.id)}
                            className="px-3 py-1.5 rounded-lg text-2xs font-semibold bg-ink-800 hover:bg-ink-700 text-ink-300 transition"
                          >
                            {t('sys.sup.dismiss')}
                          </button>

                          <button
                            onClick={() => handleExecuteDeletion(d.id, d.email)}
                            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-2xs font-semibold bg-rose-600 hover:bg-rose-500 text-white shadow-sm transition"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            {t('sys.sup.delete_account_now')}
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Screenshot Lightbox Modal */}
      {previewImage && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in">
          <div className="relative max-w-4xl w-full max-h-[90vh] bg-ink-950 border border-ink-800 rounded-2xl overflow-hidden shadow-2xl flex flex-col">
            <div className="flex items-center justify-between px-4 py-3 border-b border-ink-800 bg-ink-900">
              <span className="text-xs font-semibold text-ink-100 flex items-center gap-1.5">
                <Image className="w-4 h-4 text-brand-400" /> Attached Screenshot Preview
              </span>
              <div className="flex items-center gap-2">
                <a
                  href={previewImage}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-1.5 text-ink-400 hover:text-white rounded-lg hover:bg-ink-800 transition"
                  title="Open in new tab"
                >
                  <ExternalLink className="w-4 h-4" />
                </a>
                <button
                  onClick={() => setPreviewImage(null)}
                  className="p-1.5 text-ink-400 hover:text-white rounded-lg hover:bg-ink-800 transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-4 overflow-auto flex items-center justify-center flex-1 bg-black/40">
              <img
                src={previewImage}
                alt="Enlarged Screenshot"
                className="max-h-[75vh] w-auto object-contain rounded-lg border border-ink-800 shadow-md"
              />
            </div>
          </div>
        </div>
      )}
      {confirmDialog}
    </div>
  );
}
