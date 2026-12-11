import { useState } from 'react';
import { X, Link as LinkIcon, Copy, Check, Share2 } from 'lucide-react';
import { useApp } from '../store';
import { useI18n } from '../i18n';
import { useToast } from '../context/ToastContext';

interface Props {
  onClose: () => void;
}

export default function InviteModal({ onClose }: Props) {
  const { currentUser } = useApp();
  const { t } = useI18n();
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);

  // Ссылка с ID пригласившего
  const inviteLink = `${window.location.origin}?invite=${currentUser?.id}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(inviteLink);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast(t('invite.copyFail') + ' ' + inviteLink, 'warning');
    }
  };

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: t('invite.shareTitle'),
          text: t('invite.shareText'),
          url: inviteLink,
        });
      } catch {
        // пользователь отменил
      }
    } else {
      handleCopy();
    }
  };

  return (
    <div className="fixed inset-0 z-[60] bg-bark/60 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in" onClick={onClose}>
      <div className="bg-white dark:bg-[#232020] rounded-3xl w-full max-w-md overflow-hidden shadow-2xl animate-slide-up" onClick={e => e.stopPropagation()}>
        <div className="p-4 border-b border-bark/10 dark:border-white/10 flex justify-between items-center">
          <h3 className="font-serif text-xl font-bold text-bark dark:text-white">{t('invite.title')}</h3>
          <button onClick={onClose} aria-label={t('common.close')} className="text-bark/50 hover:text-bark dark:text-white/50"><X size={24} /></button>
        </div>

        <div className="p-5 space-y-4">
          <div className="text-center text-4xl mb-2">🕊️</div>
          <p className="text-sm text-bark/70 dark:text-white/70 text-center">
            {t('invite.intro')}
          </p>

          <div className="bg-sage/5 dark:bg-white/5 border border-sage/20 dark:border-white/10 rounded-xl p-3 flex items-center gap-2">
            <LinkIcon size={16} className="text-sage shrink-0" />
            <p className="text-xs text-bark/80 dark:text-white/80 truncate flex-1">{inviteLink}</p>
          </div>

          <div className="flex gap-2">
            <button onClick={handleCopy} className="btn-primary flex-1 py-2.5 flex items-center justify-center gap-2">
              {copied ? <><Check size={18} /> {t('common.copied')}</> : <><Copy size={18} /> {t('common.copy')}</>}
            </button>
            <button onClick={handleShare} aria-label={t('feed.share')} className="px-4 py-2.5 rounded-2xl bg-sage/10 hover:bg-sage/20 text-sageDark dark:text-sage transition flex items-center gap-2 font-medium">
              <Share2 size={18} />
            </button>
          </div>

          <p className="text-xs text-bark/40 dark:text-white/40 text-center">
            {t('invite.alwaysValid')}
          </p>
        </div>
      </div>
    </div>
  );
}