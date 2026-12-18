import { Loader2, Radio, Trash2 } from 'lucide-react';
import type { AnnouncementType, SystemAnnouncement } from '../../types/chat';

interface AdminAnnouncementsTabProps {
  t: (key: any) => string;
  language?: string;
  announcements: SystemAnnouncement[];
  newAnnTitle: string;
  setNewAnnTitle: (val: string) => void;
  newAnnContent: string;
  setNewAnnContent: (val: string) => void;
  newAnnType: AnnouncementType;
  setNewAnnType: (val: AnnouncementType) => void;
  publishingAnn: boolean;
  onCreateAnnouncement: (e: React.FormEvent) => void;
  onToggleAnnouncement: (id: string, nextActive: boolean) => void;
  onDeleteAnnouncement: (id: string) => void;
}

export function AdminAnnouncementsTab({
  t,
  language = 'en',
  announcements,
  newAnnTitle,
  setNewAnnTitle,
  newAnnContent,
  setNewAnnContent,
  newAnnType,
  setNewAnnType,
  publishingAnn,
  onCreateAnnouncement,
  onToggleAnnouncement,
  onDeleteAnnouncement,
}: AdminAnnouncementsTabProps) {
  const bn = language === 'bn';

  const typeLabel = (type: AnnouncementType) => {
    if (!bn) return type.charAt(0).toUpperCase() + type.slice(1);
    if (type === 'alert') return 'জরুরি সতর্কতা';
    if (type === 'warning') return 'সতর্কীকরণ';
    if (type === 'update') return 'আপডেট';
    return 'তথ্য';
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div className="pb-3 border-b border-slate-800/80">
        <h3 className="text-[15px] font-semibold text-white">{t('adminTabAnnouncements')}</h3>
        <p className="text-xs text-slate-400 mt-0.5">
          {bn
            ? 'সকল সক্রিয় ইউজারের জন্য গ্লোবাল নোটিশ বা আপডেট বার্তা প্রকাশ ও পরিচালনা করুন।'
            : 'Publish and manage platform-wide notices and updates for active users.'}
        </p>
      </div>

      <form
        onSubmit={onCreateAnnouncement}
        className="bg-slate-950/60 border border-slate-800/80 rounded-2xl p-5 space-y-4"
      >
        <div className="flex items-center gap-2">
          <Radio className="w-4 h-4 text-emerald-400 shrink-0" />
          <h4 className="text-[13px] font-semibold text-white">
            {t('createAnnouncementBtn')}
          </h4>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <div className="sm:col-span-2 space-y-1.5">
            <label className="text-xs text-slate-300 font-medium block">
              {t('announcementTitleLabel')}
            </label>
            <input
              type="text"
              value={newAnnTitle}
              onChange={(e) => setNewAnnTitle(e.target.value)}
              placeholder={t('announcementTitlePlaceholder')}
              className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs text-slate-300 font-medium block">
              {t('announcementTypeLabel')}
            </label>
            <select
              value={newAnnType}
              onChange={(e) => setNewAnnType(e.target.value as AnnouncementType)}
              className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-xl text-xs text-white focus:outline-none focus:border-emerald-500"
            >
              <option value="info">{typeLabel('info')}</option>
              <option value="warning">{typeLabel('warning')}</option>
              <option value="alert">{typeLabel('alert')}</option>
              <option value="update">{typeLabel('update')}</option>
            </select>
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs text-slate-300 font-medium block">
            {t('announcementContentLabel')}
          </label>
          <textarea
            value={newAnnContent}
            onChange={(e) => setNewAnnContent(e.target.value)}
            placeholder={t('announcementContentPlaceholder')}
            rows={3}
            className="w-full p-3 bg-slate-900 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 resize-none"
          />
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={publishingAnn || !newAnnTitle.trim() || !newAnnContent.trim()}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-xl text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            {publishingAnn ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Radio className="w-3.5 h-3.5" />
            )}
            <span>{t('publishAnnouncementBtn')}</span>
          </button>
        </div>
      </form>

      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2 px-0.5">
          <h4 className="text-xs font-semibold text-slate-300">
            {bn ? 'প্রকাশিত নোটিশসমূহ' : 'Published Broadcasts'}
          </h4>
          <span className="text-xs font-mono tabular-nums text-slate-500">
            {announcements.length}
          </span>
        </div>

        {announcements.length === 0 ? (
          <div className="bg-slate-950/50 border border-slate-800/80 rounded-2xl py-10 text-center text-slate-500 text-xs">
            {t('noAnnouncementsFound')}
          </div>
        ) : (
          <div className="bg-slate-950/60 border border-slate-800/80 rounded-2xl divide-y divide-slate-800/80 overflow-hidden">
            {announcements.map((ann) => (
              <div
                key={ann.id}
                className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 hover:bg-slate-800/40 transition-colors"
              >
                <div className="space-y-1 flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap text-xs">
                    <span
                      className={`font-semibold ${
                        ann.type === 'alert'
                          ? 'text-rose-400'
                          : ann.type === 'warning'
                          ? 'text-amber-400'
                          : ann.type === 'update'
                          ? 'text-sky-400'
                          : 'text-emerald-400'
                      }`}
                    >
                      {typeLabel(ann.type)}
                    </span>
                    <span className="text-slate-600" aria-hidden="true">·</span>
                    <span className="font-semibold text-white truncate">{ann.title}</span>
                    <span className="text-slate-600" aria-hidden="true">·</span>
                    <span
                      className={`text-[11px] font-medium ${
                        ann.active ? 'text-emerald-400' : 'text-slate-500'
                      }`}
                    >
                      {ann.active
                        ? bn
                          ? 'সক্রিয়'
                          : 'Active'
                        : bn
                        ? 'নিষ্ক্রিয়'
                        : 'Inactive'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">{ann.content}</p>
                  <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                    {new Date(ann.createdAt).toLocaleString()} · {ann.authorName}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onToggleAnnouncement(ann.id, !ann.active)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-medium border border-slate-800 transition-colors cursor-pointer whitespace-nowrap ${
                      ann.active
                        ? 'bg-slate-900 text-amber-300 hover:bg-slate-800'
                        : 'bg-slate-900 text-emerald-300 hover:bg-slate-800'
                    }`}
                  >
                    {ann.active
                      ? bn
                        ? 'বন্ধ করুন'
                        : 'Deactivate'
                      : bn
                      ? 'চালু করুন'
                      : 'Activate'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteAnnouncement(ann.id)}
                    className="p-2 rounded-xl text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                    title={bn ? 'নোটিশ মুছুন' : 'Delete announcement'}
                    aria-label={bn ? 'নোটিশ মুছুন' : 'Delete announcement'}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
