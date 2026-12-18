import { useMemo, useState } from 'react';
import { Clock, Search, X } from 'lucide-react';
import type { AdminAuditLog } from '../../types/chat';

interface AdminLogsTabProps {
  t: (key: any) => string;
  language?: string;
  logs: AdminAuditLog[];
}

export function AdminLogsTab({ t, language = 'en', logs }: AdminLogsTabProps) {
  const bn = language === 'bn';
  const [search, setSearch] = useState('');

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return logs;
    return logs.filter(
      (log) =>
        log.action.toLowerCase().includes(q) ||
        log.details.toLowerCase().includes(q) ||
        log.adminEmail.toLowerCase().includes(q) ||
        (log.targetName || '').toLowerCase().includes(q)
    );
  }, [logs, search]);

  return (
    <div className="space-y-4 max-w-6xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-800/80">
        <div>
          <h3 className="text-[15px] font-semibold text-white">{t('auditLogsTitle')}</h3>
          <p className="text-xs text-slate-400 mt-0.5">{t('auditLogsSubtitle')}</p>
        </div>
        <div className="text-xs font-mono tabular-nums text-slate-400 shrink-0">
          {filteredLogs.length} / {logs.length}
        </div>
      </div>

      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={
            bn ? 'অ্যাকশন, বিবরণ বা ইমেইল দিয়ে লগ খুঁজুন...' : 'Filter logs by action, details, or email...'
          }
          className="w-full pl-9 pr-8 py-2 bg-slate-950/70 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
        />
        {search && (
          <button
            type="button"
            onClick={() => setSearch('')}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
            aria-label={bn ? 'সার্চ মুছুন' : 'Clear search'}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {filteredLogs.length === 0 ? (
        <div className="bg-slate-950/50 border border-slate-800/80 rounded-2xl py-12 text-center text-slate-500 text-xs">
          {search.trim()
            ? bn
              ? 'এই সার্চের সাথে কোনো অডিট লগ মেলেনি।'
              : 'No audit logs match your search.'
            : t('noAuditLogs')}
        </div>
      ) : (
        <div className="bg-slate-950/60 border border-slate-800/80 rounded-2xl divide-y divide-slate-800/80 overflow-hidden">
          {filteredLogs.map((log) => (
            <div
              key={log.id}
              className="p-4 sm:px-5 flex items-start gap-3.5 text-xs hover:bg-slate-800/40 transition-colors"
            >
              <div className="w-8 h-8 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-400 shrink-0 mt-0.5">
                <Clock className="w-3.5 h-3.5" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                  <span className="font-semibold text-white capitalize">
                    {log.action.replace(/_/g, ' ')}
                  </span>
                  <span className="text-[11px] text-slate-500 font-mono tabular-nums shrink-0">
                    {new Date(log.timestamp).toLocaleString()}
                  </span>
                </div>
                <p className="text-slate-300 mt-1 leading-relaxed">{log.details}</p>
                <div className="flex items-center gap-2 mt-1.5 text-[11px] text-slate-500 flex-wrap">
                  <span className="font-mono">{log.adminEmail}</span>
                  {log.targetName && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-slate-400">{log.targetName}</span>
                    </>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
