import { useEffect, useState } from 'react';
import { Clock, Rss, TreePine, MessageCircle, Settings, Sun, Moon, Users } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useApp } from '../store';
import { useI18n } from '../i18n';
import type { Page } from '../types';
import FamilyTree from './FamilyTree';
import Timeline from './Timeline';
import Feed from './Feed';
import Messages from './Messages';
import ProfileModal from './ProfileModal';
import SettingsModal from './SettingsModal';
import { PostSkeleton } from './Skeleton';
import { useToast } from '../context/ToastContext';

const navItems: { id: Page; labelKey: string; icon: LucideIcon }[] = [
  { id: 'tree', labelKey: 'nav.tree', icon: TreePine },
  { id: 'timeline', labelKey: 'nav.album', icon: Clock },
  { id: 'feed', labelKey: 'nav.feed', icon: Rss },
  { id: 'messages', labelKey: 'nav.messages', icon: MessageCircle },
];

export default function Layout() {
  const { currentUser, loading, chatRequest, familyMemberships, activeFamilyId, setActiveFamily } = useApp();
  const { setTheme, resolvedTheme, t } = useI18n();
  const { toast } = useToast();
  const [page, setPage] = useState<Page>('feed');
  const [profileOpen, setProfileOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [switchingFamily, setSwitchingFamily] = useState(false);

  const handleFamilyChange = async (familyId: string) => {
    if (!familyId || familyId === activeFamilyId) return;
    setSwitchingFamily(true);
    try {
      await setActiveFamily(familyId);
    } catch (error) {
      toast(`${t('common.error')}: ${error instanceof Error ? error.message : String(error)}`, 'error');
    } finally {
      setSwitchingFamily(false);
    }
  };

  const familySwitcher = familyMemberships.length > 1 ? (
    <label className="flex items-center gap-2 rounded-xl border border-sage/15 bg-sage/5 px-3 py-2 text-sageDark">
      <Users size={16} className="shrink-0" />
      <select
        aria-label={t('family.switch')}
        className="max-w-[180px] bg-transparent text-sm font-medium outline-none dark:text-white"
        value={activeFamilyId ?? ''}
        disabled={switchingFamily}
        onChange={(event) => void handleFamilyChange(event.target.value)}
      >
        {familyMemberships.map((family) => (
          <option key={family.family_id} value={family.family_id} className="text-bark">
            {family.name}
          </option>
        ))}
      </select>
    </label>
  ) : null;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setProfileOpen(false); setSettingsOpen(false); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (chatRequest) setPage('messages');
  }, [chatRequest]);

  if (loading)
    return (
      <div className="h-screen flex flex-col bg-paper">
        <div className="h-16 shrink-0 border-b border-bark/5 bg-white/70 dark:bg-black/20" />
        <div className="flex-1 max-w-3xl w-full mx-auto p-4 md:p-8 space-y-4">
          <div className="skeleton h-10 w-2/5 rounded-xl" />
          <div className="skeleton h-4 w-3/5 rounded-full" />
          <PostSkeleton />
          <PostSkeleton />
        </div>
      </div>
    );
  if (!currentUser) return null;

  const current = navItems.find((n) => n.id === page) ?? navItems[0];
  const CurrentIcon = current.icon;

  return (
    <div className="min-h-screen bg-paper relative">
      <header className="hidden md:block sticky top-0 z-30 bg-white/85 backdrop-blur-md border-b border-bark/5">
        <div className="max-w-6xl mx-auto px-6 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button onClick={() => setPage('tree')} className="font-serif text-xl text-bark flex items-center gap-2 hover:text-terra transition">
              <span className="text-2xl">🕊️</span> {t('app.name')}
            </button>
            {familySwitcher}
          </div>
          <nav className="flex gap-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = page === item.id;
              return (
                <button key={item.id} onClick={() => setPage(item.id)} className={`flex items-center gap-2 px-4 py-2 min-h-[44px] rounded-xl text-sm font-medium transition ${active ? 'bg-sage text-white shadow-sm' : 'text-bark/70 hover:bg-sage/10 hover:text-bark'}`}>
                  <Icon size={16} />{t(item.labelKey)}
                </button>
              );
            })}
          </nav>
          <div className="flex items-center gap-1">
            <button onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')} className="p-2 rounded-full hover:bg-bark/5 text-bark/60 hover:text-bark transition" title={resolvedTheme === 'dark' ? t('layout.toLight') : t('layout.toDark')}>
              {resolvedTheme === 'dark' ? <Sun size={20} /> : <Moon size={20} />}
            </button>
            <button onClick={() => setSettingsOpen(true)} className="p-2 rounded-full hover:bg-bark/5 text-bark/60 hover:text-bark transition" title={t('settings.title')}>
              <Settings size={20} />
            </button>
            <button onClick={() => setProfileOpen(true)} className="flex items-center gap-2 px-2 py-1 rounded-full hover:bg-bark/5 transition">
              <img src={currentUser.avatar_url} alt="" className="w-9 h-9 rounded-full object-cover ring-2 ring-white shadow" />
              <span className="text-sm text-bark/80 hidden lg:inline max-w-[140px] truncate">{currentUser.full_name}</span>
            </button>
          </div>
        </div>
      </header>

      <header className="md:hidden sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-bark/5">
        <div className="px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CurrentIcon size={22} className="text-sage" />
            <h1 className="font-serif text-lg text-bark">{t(current.labelKey)}</h1>
          </div>
          <div className="flex items-center gap-1">
            <button onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')} className="p-2 rounded-full hover:bg-bark/5 text-bark/60" title={resolvedTheme === 'dark' ? t('layout.toLight') : t('layout.toDark')}>
              {resolvedTheme === 'dark' ? <Sun size={20} /> : <Moon size={20} />}
            </button>
            <button onClick={() => setSettingsOpen(true)} className="p-2 rounded-full hover:bg-bark/5 text-bark/60">
              <Settings size={20} />
            </button>
            <button onClick={() => setProfileOpen(true)} className="w-9 h-9 rounded-full overflow-hidden ring-2 ring-white shadow">
              <img src={currentUser.avatar_url} alt="" className="w-full h-full object-cover" />
            </button>
          </div>
        </div>
        {familySwitcher && <div className="px-4 pb-3">{familySwitcher}</div>}
      </header>

      <main className="main-frame pb-20 md:pb-0">
        {page === 'tree' && <FamilyTree />}
        {page === 'timeline' && <Timeline />}
        {page === 'feed' && <Feed />}
        {page === 'messages' && <Messages />}
      </main>

      {page !== 'messages' && (
        <button onClick={() => setPage('messages')} className="fixed bottom-[calc(6rem+env(safe-area-inset-bottom))] md:bottom-8 right-4 md:right-8 z-40 w-14 h-14 rounded-full bg-terra text-white shadow-2xl flex items-center justify-center hover:bg-terraDark transition hover:scale-110 active:scale-95 animate-float glow-terra" title={t('messages.title')}>
          <MessageCircle size={24} />
        </button>
      )}

      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-bark/10" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
        <div className="grid grid-cols-4">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = page === item.id;
            return (
              <button key={item.id} onClick={() => setPage(item.id)} className={`flex flex-col items-center justify-center gap-1 py-2.5 min-h-[64px] transition ${active ? 'text-terra' : 'text-bark/50 hover:text-bark'}`}>
                <Icon size={22} strokeWidth={active ? 2.4 : 2} />
                <span className={`text-[11px] font-medium ${active ? 'text-terra' : ''}`}>{t(item.labelKey)}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Профиль (открывается при клике на аватарку) */}
      {profileOpen && currentUser && (
        <ProfileModal
          profile={currentUser}
          canEdit
          onClose={() => setProfileOpen(false)}
        />
      )}

      {settingsOpen && <SettingsModal onClose={() => setSettingsOpen(false)} />}
    </div>
  );
}