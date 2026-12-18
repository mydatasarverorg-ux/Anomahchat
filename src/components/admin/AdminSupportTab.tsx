import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  LifeBuoy,
  Loader2,
  Mail,
  Search,
  Send,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  deleteSupportTicketByAdmin,
  updateSupportTicketByAdmin,
} from '../../services/supportService';
import { SUPER_ADMIN_EMAIL } from '../../services/adminService';
import type { SupportTicket, SupportTicketStatus } from '../../types/chat';

interface AdminSupportTabProps {
  language: string;
  adminEmail: string;
  tickets: SupportTicket[];
}

export function AdminSupportTab({ language, adminEmail, tickets }: AdminSupportTabProps) {
  const bn = language === 'bn';
  const [filterStatus, setFilterStatus] = useState<'all' | SupportTicketStatus>('all');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState('');
  const [statusDraft, setStatusDraft] = useState<SupportTicketStatus>('resolved');
  const [busy, setBusy] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tickets.filter((t) => {
      if (filterStatus !== 'all' && t.status !== filterStatus) return false;
      if (!q) return true;
      return (
        t.subject.toLowerCase().includes(q) ||
        t.body.toLowerCase().includes(q) ||
        t.senderName.toLowerCase().includes(q) ||
        t.senderEmail.toLowerCase().includes(q) ||
        (t.senderMailHandle || '').toLowerCase().includes(q)
      );
    });
  }, [tickets, filterStatus, search]);

  const selected = useMemo(
    () => tickets.find((t) => t.id === selectedId) || filtered[0] || null,
    [tickets, selectedId, filtered]
  );

  const handleUpdate = async () => {
    if (!selected) return;
    setBusy(true);
    try {
      await updateSupportTicketByAdmin(
        selected.id,
        { status: statusDraft, adminReply: replyDraft },
        adminEmail || SUPER_ADMIN_EMAIL
      );
      setReplyDraft('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4 max-w-6xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-800">
        <div>
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <LifeBuoy className="w-4 h-4 text-emerald-400" />
            <span>{bn ? 'সাপোর্ট ও কাস্টম মেইল ইনবক্স' : 'Support & Custom Mail Inbox'}</span>
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            {bn
              ? 'ইউজারদের সাপোর্ট বক্স (support@anomah.me) থেকে পাঠানো সব রিপোর্ট ও মেসেজ এখানে আসে।'
              : 'All logged-in user reports and messages sent to support@anomah.me arrive here.'}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {(
            [
              { id: 'all', label: bn ? 'সব' : 'All' },
              { id: 'pending', label: bn ? 'অপেক্ষমান' : 'Pending' },
              { id: 'in_review', label: bn ? 'পর্যালোচনায়' : 'In Review' },
              { id: 'resolved', label: bn ? 'সমাধান' : 'Resolved' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterStatus(tab.id)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer transition ${
                filterStatus === tab.id
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-900 border border-slate-800 text-slate-400 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="relative">
        <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={bn ? 'ইউজার, সাবজেক্ট বা মেইল হ্যান্ডেল খুঁজুন...' : 'Search tickets...'}
          className="w-full pl-9 pr-4 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Ticket List */}
        <div className="lg:col-span-5 bg-slate-950/60 border border-slate-800 rounded-2xl overflow-hidden max-h-[520px] overflow-y-auto divide-y divide-slate-800/70">
          {filtered.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              {bn ? 'কোনো সাপোর্ট টিকিট পাওয়া যায়নি।' : 'No support tickets found.'}
            </div>
          ) : (
            filtered.map((t) => {
              const isSelected = selected?.id === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(t.id);
                    setStatusDraft(t.status === 'pending' ? 'resolved' : t.status);
                    setReplyDraft(t.adminReply || '');
                  }}
                  className={`w-full p-3.5 text-left transition cursor-pointer ${
                    isSelected ? 'bg-slate-800/80' : 'hover:bg-slate-800/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white truncate">{t.subject}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                        t.status === 'pending'
                          ? 'bg-amber-500/20 text-amber-300'
                          : t.status === 'in_review'
                          ? 'bg-sky-500/20 text-sky-300'
                          : t.status === 'resolved'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-slate-700 text-slate-300'
                      }`}
                    >
                      {t.status}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400 truncate mt-0.5">
                    {t.senderName} · <span className="font-mono">{t.senderEmail}</span>
                  </div>
                  <div className="text-[10px] text-slate-500 mt-1 flex items-center justify-between">
                    <span className="uppercase font-semibold">{t.category}</span>
                    <span>{new Date(t.createdAt).toLocaleString()}</span>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Ticket Detail & Reply Box */}
        <div className="lg:col-span-7 bg-slate-950/60 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
          {!selected ? (
            <div className="h-64 flex flex-col items-center justify-center text-slate-500 text-xs">
              <Mail className="w-8 h-8 mb-2 opacity-50" />
              <span>{bn ? 'বাম দিক থেকে একটি টিকিট খুলুন' : 'Select a ticket to view & reply'}</span>
            </div>
          ) : (
            <>
              <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-800">
                <div>
                  <h4 className="text-sm font-bold text-white">{selected.subject}</h4>
                  <div className="text-xs text-slate-400 mt-1">
                    {selected.senderName} ({selected.senderEmail})
                    {selected.senderMailHandle && (
                      <span className="ml-2 font-mono text-emerald-400">
                        {selected.senderMailHandle}@anomah.me
                      </span>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => deleteSupportTicketByAdmin(selected.id, adminEmail)}
                  className="p-2 rounded-xl bg-slate-900 hover:bg-rose-900/40 text-rose-400 border border-slate-800 cursor-pointer"
                  title={bn ? 'ডিলিট' : 'Delete'}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              <div className="p-3.5 bg-slate-900/80 border border-slate-800 rounded-xl text-xs text-slate-200 whitespace-pre-wrap leading-relaxed">
                {selected.body}
              </div>

              {selected.adminReply && (
                <div className="p-3.5 bg-emerald-950/30 border border-emerald-500/30 rounded-xl space-y-1">
                  <div className="text-[11px] font-bold text-emerald-400">
                    {bn ? 'পূর্ববর্তী অ্যাডমিন উত্তর' : 'Previous Admin Reply'}
                  </div>
                  <p className="text-xs text-slate-200 whitespace-pre-wrap">
                    {selected.adminReply}
                  </p>
                </div>
              )}

              <div className="space-y-3 pt-2 border-t border-slate-800">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <label className="text-xs font-semibold text-slate-300">
                    {bn ? 'অবস্থা ও উত্তর পাঠান' : 'Status & Reply to User'}
                  </label>
                  <div className="flex items-center gap-1.5">
                    {(
                      [
                        { id: 'in_review', label: bn ? 'পর্যালোচনা' : 'Review', icon: Clock },
                        { id: 'resolved', label: bn ? 'সমাধান' : 'Resolve', icon: CheckCircle2 },
                        { id: 'dismissed', label: bn ? 'বাতিল' : 'Dismiss', icon: XCircle },
                      ] as const
                    ).map((s) => {
                      const Icon = s.icon;
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => setStatusDraft(s.id)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 cursor-pointer border ${
                            statusDraft === s.id
                              ? 'bg-emerald-600 border-emerald-500 text-white'
                              : 'bg-slate-900 border-slate-800 text-slate-400'
                          }`}
                        >
                          <Icon className="w-3 h-3" />
                          <span>{s.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <textarea
                  rows={3}
                  value={replyDraft}
                  onChange={(e) => setReplyDraft(e.target.value)}
                  placeholder={bn ? 'ইউজারের জন্য রিপ্লাই লিখুন...' : 'Write reply for user...'}
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                />

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleUpdate}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer"
                  >
                    {busy ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Send className="w-3.5 h-3.5" />
                    )}
                    <span>{bn ? 'আপডেট ও উত্তর সেভ করুন' : 'Save Reply & Status'}</span>
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
