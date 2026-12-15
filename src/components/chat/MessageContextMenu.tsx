import { Copy, Download, Flag, Info, Pencil, Reply, ShieldAlert, Trash2 } from 'lucide-react';
import { usePlatform } from '../../context/PlatformContext';
import type { ChatMessage, UserProfile } from '../../types/chat';
import { isSafeImageMediaUrl } from '../../utils/mediaUrl';

interface MessageContextMenuProps {
  message: ChatMessage;
  position: { x: number; y: number };
  chatId: string;
  chatType?: 'direct' | 'group';
  user: UserProfile | null;
  ghostUser?: UserProfile | null;
  language: string;
  t: (key: any, params?: Record<string, any>) => string;
  onReact: (msgId: string, emoji: string) => void;
  onReply: (msg: ChatMessage) => void;
  onInfo: (msg: ChatMessage) => void;
  onCopy: (text: string) => void;
  onEdit: (msg: ChatMessage) => void;
  onReport: (msg: ChatMessage) => void;
  onDelete: (msg: ChatMessage) => void;
  onDownloadImage?: (msg: ChatMessage) => void;
  onClose: () => void;
}

export function MessageContextMenu({
  message,
  position,
  chatType = 'direct',
  user,
  ghostUser,
  language,
  t,
  onReact,
  onReply,
  onInfo,
  onCopy,
  onEdit,
  onReport,
  onDelete,
  onDownloadImage,
  onClose,
}: MessageContextMenuProps) {
  const { features } = usePlatform();
  const canDownloadImage =
    features.allowImageDownload !== false &&
    message.type === 'image' &&
    isSafeImageMediaUrl(message.mediaUrl) &&
    Boolean(onDownloadImage);

  const canEditWithinWindow = (() => {
    if (!features.allowMessageEdit) return false;
    if (!features.messageEditWindowMinutes || features.messageEditWindowMinutes <= 0) return true;
    const createdMs = new Date(message.createdAt).getTime();
    if (!Number.isFinite(createdMs)) return true;
    return Date.now() - createdMs <= features.messageEditWindowMinutes * 60 * 1000;
  })();

  const hasStandardActions = Boolean(
    features.allowMessageReplies ||
      canDownloadImage ||
      (features.allowMessageSeenInfo &&
        message.type !== 'call' &&
        (message.senderId === user?.userId || chatType === 'group')) ||
      (features.allowCopyMessageText && message.type === 'text') ||
      (message.senderId === user?.userId && message.type === 'text' && canEditWithinWindow) ||
      (features.allowUserReports && message.senderId !== user?.userId && message.type !== 'call') ||
      (features.allowMessageDelete && message.senderId === user?.userId)
  );

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      style={{ top: `${position.y}px`, left: `${position.x}px` }}
      className="fixed z-50 flex flex-col gap-1.5 animate-in zoom-in-95 duration-150"
    >
      {!ghostUser && features.allowEmojiReactions && (
        <div className="flex items-center gap-2 p-1.5 bg-slate-900/95 border border-slate-700 rounded-full shadow-2xl backdrop-blur-md">
          {['👍', '❤️', '😂', '😮', '😢', '🙏'].map((emoji) => (
            <button
              key={emoji}
              onClick={() => {
                if (user) onReact(message.id, emoji);
                onClose();
              }}
              className="w-8 h-8 rounded-full hover:bg-slate-800 flex items-center justify-center text-lg hover:scale-125 transition cursor-pointer"
            >
              {emoji}
            </button>
          ))}
        </div>
      )}

      {(ghostUser || hasStandardActions) && (
        <div className="bg-slate-900/95 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden py-1 min-w-[170px] backdrop-blur-md">
          {ghostUser ? (
            <>
              <div className="px-3.5 py-1.5 border-b border-slate-800 text-[10px] text-sky-400 font-semibold flex items-center gap-1.5">
                <ShieldAlert className="w-3 h-3" />
                <span>{language === 'bn' ? 'রিড-অনলি গোস্ট অডিট' : 'Read-Only Ghost Audit'}</span>
              </div>
              {message.type === 'text' && features.allowCopyMessageText && (
                <button
                  onClick={() => onCopy(message.text)}
                  className="w-full px-3.5 py-2 text-left text-xs text-white hover:bg-slate-800 flex items-center gap-2.5 cursor-pointer transition font-medium"
                >
                  <Copy className="w-3.5 h-3.5 text-sky-400" />
                  <span>{t('copyTextAction')}</span>
                </button>
              )}
              {canDownloadImage && onDownloadImage && (
                <button
                  onClick={() => {
                    onDownloadImage(message);
                    onClose();
                  }}
                  className="w-full px-3.5 py-2 text-left text-xs text-white hover:bg-slate-800 flex items-center gap-2.5 cursor-pointer transition font-medium"
                >
                  <Download className="w-3.5 h-3.5 text-emerald-400" />
                  <span>{language === 'bn' ? 'ছবি সেভ করুন' : 'Save Image'}</span>
                </button>
              )}
            </>
          ) : (
            <>
              {features.allowMessageReplies && (
                <button
                  onClick={() => {
                    onReply(message);
                    onClose();
                  }}
                  className="w-full px-3.5 py-2 text-left text-xs text-white hover:bg-slate-800 flex items-center gap-2.5 cursor-pointer transition font-medium"
                >
                  <Reply className="w-3.5 h-3.5 text-emerald-400" />
                  <span>{t('replyAction')}</span>
                </button>
              )}

              {features.allowMessageSeenInfo &&
                message.type !== 'call' &&
                (message.senderId === user?.userId || chatType === 'group') && (
                  <button
                    onClick={() => {
                      onInfo(message);
                      onClose();
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs text-sky-300 hover:bg-slate-800 flex items-center gap-2.5 cursor-pointer transition font-medium"
                  >
                    <Info className="w-3.5 h-3.5 text-sky-400" />
                    <span>{t('messageInfoTitle')}</span>
                  </button>
                )}

              {features.allowCopyMessageText && message.type === 'text' && (
                <button
                  onClick={() => onCopy(message.text)}
                  className="w-full px-3.5 py-2 text-left text-xs text-white hover:bg-slate-800 flex items-center gap-2.5 cursor-pointer transition font-medium"
                >
                  <Copy className="w-3.5 h-3.5 text-sky-400" />
                  <span>{t('copyTextAction')}</span>
                </button>
              )}

              {canDownloadImage && onDownloadImage && (
                <button
                  onClick={() => {
                    onDownloadImage(message);
                    onClose();
                  }}
                  className="w-full px-3.5 py-2 text-left text-xs text-emerald-300 hover:bg-slate-800 flex items-center gap-2.5 cursor-pointer transition font-medium"
                >
                  <Download className="w-3.5 h-3.5 text-emerald-400" />
                  <span>{language === 'bn' ? 'ছবি সেভ করুন' : 'Save Image'}</span>
                </button>
              )}

              {message.senderId === user?.userId &&
                message.type === 'text' &&
                canEditWithinWindow && (
                  <button
                    onClick={() => onEdit(message)}
                    className="w-full px-3.5 py-2 text-left text-xs text-amber-300 hover:bg-slate-800 flex items-center gap-2.5 cursor-pointer transition font-medium"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>{t('editAction')}</span>
                  </button>
                )}

              {features.allowUserReports &&
                message.senderId !== user?.userId &&
                message.type !== 'call' && (
                  <button
                    onClick={() => {
                      onReport(message);
                      onClose();
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs text-amber-300 hover:bg-slate-800 flex items-center gap-2.5 cursor-pointer transition font-medium"
                  >
                    <Flag className="w-3.5 h-3.5" />
                    <span>{t('reportMessageAction')}</span>
                  </button>
                )}

              {features.allowMessageDelete && message.senderId === user?.userId && (
                <button
                  onClick={() => {
                    onDelete(message);
                    onClose();
                  }}
                  className="w-full px-3.5 py-2 text-left text-xs text-red-400 hover:bg-red-500/15 flex items-center gap-2.5 cursor-pointer transition font-medium border-t border-slate-800"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{t('deleteForEveryoneAction')}</span>
                </button>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
