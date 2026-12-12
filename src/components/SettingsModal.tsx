import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import {
  X, LogOut, Trash2, Shield, FileText, Globe, Type, Sparkles,
  Download, Users, Check, Loader2, Sun, Moon, Monitor, Zap, ChevronRight,
  ShieldCheck, ShieldX, Lock,
} from 'lucide-react';
import { useApp } from '../store';
import type { ConsentRecord } from '../store';
import { useI18n } from '../i18n';
import type { FontSize, Theme } from '../i18n';
import { useToast } from '../context/ToastContext';
import { consentItems } from '../i18n/legal';
import LegalViewer from './LegalViewer';
import InviteModal from './InviteModal';

interface Props {
  onClose: () => void;
}

export default function SettingsModal({ onClose }: Props) {
  const {
    signOut, deleteAccount, exportMyData, getMyConsents, revokeConsent,
    currentUser, updateProfile,
  } = useApp();
  const {
    t, lang, setLang, theme, setTheme, resolvedTheme, fontSize, setFontSize,
    reducedMotion, setReducedMotion,
    formatDate,
  } = useI18n();
  const { toast } = useToast();

  const [doc, setDoc] = useState<'privacy' | 'terms' | null>(null);
  const [tab, setTab] = useState<'appearance' | 'privacy' | 'legal' | 'account'>('appearance');
  const [consents, setConsents] = useState<ConsentRecord[] | null>(null);
  const [exporting, setExporting] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [busyConsent, setBusyConsent] = useState<string | null>(null);

  // === ПРИВАТНОСТЬ ===
  const [hideAvatar, setHideAvatar] = useState(false);
  const [hideBirthDate, setHideBirthDate] = useState(false);
  const [hideBio, setHideBio] = useState(false);
  const [hidePhotos, setHidePhotos] = useState(false);
  const [savingPrivacy, setSavingPrivacy] = useState(false);

  useEffect(() => {
    if (!currentUser?.privacy) return;
    setHideAvatar(!!currentUser.privacy.hide_avatar);
    setHideBirthDate(!!currentUser.privacy.hide_birth_date);
    setHideBio(!!currentUser.privacy.hide_biography);
    setHidePhotos(!!currentUser.privacy.hide_photos);
  }, [currentUser?.privacy]);

  useEffect(() => {
    if (tab === 'legal') getMyConsents().then(setConsents).catch(() => setConsents([]));
  }, [tab, getMyConsents]);

  const handleSavePrivacy = async () => {
    setSavingPrivacy(true);
    try {
      await updateProfile({
        privacy: {
          hide_avatar: hideAvatar,
          hide_birth_date: hideBirthDate,
          hide_biography: hideBio,
          hide_photos: hidePhotos,
        },
      });
      toast(t('settings.privacySaved'), 'success');
    } catch {
      toast(t('common.error'), 'error');
    } finally {
      setSavingPrivacy(false);
    }
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      const blob = await exportMyData();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `family-archive-data-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch {
      toast(t('settings.exportFailed'), 'error');
    } finally {
      setExporting(false);
    }
  };

  const handleDelete = async () => {
    if (!window.confirm(t('settings.deleteWarn1'))) return;
    if (!window.confirm(t('settings.deleteWarn2'))) return;
    setDeleting(true);
    try {
      await deleteAccount();
    } catch (err: any) {
      toast(`${t('common.error')}: ${err?.message ?? err}`, 'error');
      setDeleting(false);
    }
  };

  const handleRevoke = async (consentId: string) => {
    if (!window.confirm(t('legal.withdrawConfirm'))) return;
    setBusyConsent(consentId);
    try {
      await revokeConsent(consentId);
      setConsents(await getMyConsents());
    } finally {
      setBusyConsent(null);
    }
  };

  if (doc) return <LegalViewer kind={doc} onClose={() => setDoc(null)} />;
  if (inviteOpen) return <InviteModal onClose={() => setInviteOpen(false)} />;

  const joinedAt = (currentUser as any)?.created_at as string | undefined;

  return (
    <div
      className="fixed inset-0 z-[60] bg-bark/60 dark:bg-black/75 backdrop-blur-sm flex items-end md:items-center justify-center md:p-4 animate-fade-in"
      onClick={onClose}
    >
      <div
        className="sheet bg-cream dark:bg-[#1b1917] w-full md:max-w-lg md:rounded-[2rem] rounded-t-[2rem] shadow-warm-lg flex flex-col overflow-hidden animate-slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between p-4 md:p-5 border-b border-bark/10 dark:border-white/10">
          <h3 className="font-serif text-xl md:text-2xl font-bold text-bark dark:text-white">{t('settings.title')}</h3>
          <button
            onClick={onClose}
            className="w-10 h-10 rounded-xl hover:bg-bark/5 dark:hover:bg-white/10 flex items-center justify-center text-bark/50 dark:text-white/50"
            aria-label={t('common.close')}
          >
            <X size={22} />
          </button>
        </div>

        {/* ТАБЫ */}
        <div className="flex gap-1 px-4 pt-3 bg-white/50 dark:bg-black/20 border-b border-bark/10 dark:border-white/10 overflow-x-auto">
          <TabBtn active={tab === 'appearance'} onClick={() => setTab('appearance')} icon={Sparkles}>
            {t('settings.sectionAppearance')}
          </TabBtn>
          <TabBtn active={tab === 'privacy'} onClick={() => setTab('privacy')} icon={Lock}>
            {t('settings.sectionPrivacy')}
          </TabBtn>
          <TabBtn active={tab === 'legal'} onClick={() => setTab('legal')} icon={Shield}>
            {t('settings.sectionLegal')}
          </TabBtn>
          <TabBtn active={tab === 'account'} onClick={() => setTab('account')} icon={Users}>
            {t('settings.sectionAccount')}
          </TabBtn>
        </div>

        <div className="flex-1 overflow-y-auto p-4 md:p-5 space-y-5">
          {tab === 'appearance' && (
            <>
              <Section title={t('settings.language')} hint={t('settings.languageHint')}>
                <Segmented
                  value={lang}
                  onChange={(v) => setLang(v as 'ru' | 'en')}
                  options={[
                    { value: 'ru', label: t('settings.langRu') },
                    { value: 'en', label: t('settings.langEn') },
                  ]}
                />
              </Section>

              <Section title={t('settings.theme')}>
                <Segmented
                  value={theme}
                  onChange={(v) => setTheme(v as Theme)}
                  options={[
                    { value: 'light', label: t('settings.themeLight'), icon: Sun },
                    { value: 'dark', label: t('settings.themeDark'), icon: Moon },
                    { value: 'system', label: t('settings.themeSystem'), icon: Monitor },
                  ]}
                />
                {theme === 'system' && (
                  <p className="text-[11px] text-bark/45 dark:text-white/45 mt-2">
                    {resolvedTheme === 'dark' ? t('settings.themeDark') : t('settings.themeLight')}
                  </p>
                )}
              </Section>

              <Section title={t('settings.fontSize')} hint={t('settings.fontHint')}>
                <Segmented
                  value={fontSize}
                  onChange={(v) => setFontSize(v as FontSize)}
                  options={[
                    { value: 'normal', label: t('settings.sizeNormal') },
                    { value: 'large', label: t('settings.sizeLarge') },
                    { value: 'xl', label: t('settings.sizeXl') },
                  ]}
                />
                <div className="mt-3 rounded-2xl bg-white dark:bg-black/30 border border-bark/10 dark:border-white/10 p-3">
                  <p className="flex items-center gap-2 text-xs text-bark/50 dark:text-white/50 mb-1">
                    <Type size={13} /> {t('app.name')}
                  </p>
                  <p className="text-bark dark:text-white leading-snug">{t('app.tagline')}</p>
                </div>
              </Section>

              <Toggle
                checked={reducedMotion}
                onChange={setReducedMotion}
                icon={Zap}
                label={t('settings.reducedMotion')}
                hint={t('settings.reducedMotionHint')}
              />
            </>
          )}

          {tab === 'privacy' && (
            <>
              <Toggle
                checked={hideAvatar}
                onChange={setHideAvatar}
                icon={Lock}
                label={t('settings.privacyAvatar')}
                hint={t('settings.privacyAvatarHint')}
              />
              <Toggle
                checked={hideBirthDate}
                onChange={setHideBirthDate}
                icon={Lock}
                label={t('settings.privacyBirthDate')}
                hint={t('settings.privacyBirthDateHint')}
              />
              <Toggle
                checked={hideBio}
                onChange={setHideBio}
                icon={Lock}
                label={t('settings.privacyBio')}
                hint={t('settings.privacyBioHint')}
              />
              <Toggle
                checked={hidePhotos}
                onChange={setHidePhotos}
                icon={Lock}
                label={t('settings.privacyPhotos')}
                hint={t('settings.privacyPhotosHint')}
              />
              <button
                onClick={handleSavePrivacy}
                disabled={savingPrivacy}
                className="btn-primary w-full py-3 flex items-center justify-center gap-2 mt-4"
              >
                {savingPrivacy ? <Loader2 size={18} className="animate-spin" /> : <Check size={18} />}
                {t('common.save')}
              </button>
            </>
          )}

          {tab === 'legal' && (
            <>
              <Row icon={Shield} title={t('settings.privacy')} hint={t('settings.privacyHint')} onClick={() => setDoc('privacy')} />
              <Row icon={FileText} title={t('settings.terms')} hint={t('settings.termsHint')} onClick={() => setDoc('terms')} />

              <div className="rounded-2xl bg-white dark:bg-black/30 border border-bark/10 dark:border-white/10 p-4">
                <h4 className="font-serif font-bold text-bark dark:text-white flex items-center gap-2 mb-2">
                  <Globe size={16} className="text-sage" /> {t('legal.consentHistory')}
                </h4>
                {consents === null && (
                  <p className="text-xs text-bark/50 dark:text-white/50 flex items-center gap-2 py-2">
                    <Loader2 size={14} className="animate-spin" /> {t('common.loading')}
                  </p>
                )}
                {consents !== null && consents.length === 0 && (
                  <p className="text-xs text-bark/55 dark:text-white/55 leading-relaxed">{t('settings.consentNone')}</p>
                )}
                {consents !== null && consents.length > 0 && (
                  <ul className="space-y-2">
                    {consents.map((c) => {
                      const item = consentItems.find((i) => i.id === c.id);
                      const label = item ? t(item.labelKey) : c.id;
                      const revoked = !!c.revoked_at;
                      return (
                        <li key={`${c.id}-${c.accepted_at}`} className="rounded-xl border border-bark/10 dark:border-white/10 p-2.5 bg-cream/60 dark:bg-black/20">
                          <div className="flex items-start gap-2">
                            <div className={`mt-0.5 shrink-0 ${revoked ? 'text-red-500' : 'text-sage'}`}>
                              {revoked ? <ShieldX size={15} /> : <ShieldCheck size={15} />}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-medium text-bark dark:text-white leading-snug">{label}</p>
                              <p className="text-[10px] text-bark/50 dark:text-white/50 mt-0.5">
                                {t('consent.recorded').replace('{date}', formatDate(c.accepted_at))} · {t('consent.version')}: {c.version}
                              </p>
                              {revoked && <p className="text-[10px] text-red-500 mt-0.5">{t('legal.withdrawn')} · {formatDate(c.revoked_at!)}</p>}
                            </div>
                            {!revoked && item && (
                              <button onClick={() => handleRevoke(c.id)} disabled={busyConsent === c.id} className="text-[10px] font-medium text-terra hover:underline shrink-0 disabled:opacity-50">
                                {busyConsent === c.id ? <Loader2 size={12} className="animate-spin" /> : t('legal.withdraw')}
                              </button>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
                {consents !== null && consents.length > 0 && (
                  <p className="text-[10px] text-bark/45 dark:text-white/45 mt-2 leading-relaxed">{t('settings.revokeOnlyOne')}</p>
                )}
              </div>

              <div className="rounded-2xl bg-white dark:bg-black/30 border border-bark/10 dark:border-white/10 p-4">
                <h4 className="font-serif font-bold text-bark dark:text-white flex items-center gap-2 mb-1.5">
                  <Download size={16} className="text-sage" /> {t('settings.dataExport')}
                </h4>
                <p className="text-xs text-bark/60 dark:text-white/60 leading-relaxed mb-3">{t('settings.exportText')}</p>
                <button onClick={handleExport} disabled={exporting} className="btn-primary w-full py-2.5 text-sm flex items-center justify-center gap-2">
                  {exporting ? <><Loader2 size={16} className="animate-spin" /> {t('settings.exporting')}</> : <><Download size={16} /> {t('settings.exportButton')}</>}
                </button>
                <p className="text-[10px] text-bark/45 dark:text-white/45 mt-2 font-mono">{t('settings.dataExportHint')}</p>
              </div>
            </>
          )}

          {tab === 'account' && (
            <>
              <Row icon={Users} title={t('settings.invite')} hint={t('settings.inviteHint')} onClick={() => setInviteOpen(true)} />
              {joinedAt && <p className="text-[11px] text-bark/45 dark:text-white/45 text-center">{t('settings.joined')} · {formatDate(joinedAt)}</p>}
              <div className="h-px bg-bark/10 dark:bg-white/10" />
              <Row icon={LogOut} title={t('settings.logout')} hint={t('settings.logoutHint')} onClick={() => signOut()} />
              <button onClick={handleDelete} disabled={deleting} className="w-full flex items-center gap-3 p-3 rounded-2xl bg-red-50 dark:bg-red-900/20 hover:bg-red-100 dark:hover:bg-red-900/30 transition text-left text-red-600 dark:text-red-300 disabled:opacity-50">
                <Trash2 size={20} className="shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-sm">{deleting ? t('settings.deleting') : t('settings.deleteAccount')}</p>
                  <p className="text-xs text-red-400 dark:text-red-300/70">{t('settings.deleteHint')}</p>
                </div>
              </button>
              <p className="text-[10px] text-bark/35 dark:text-white/35 text-center pt-1">{t('settings.version')} 2.0 · {t('legal.updated').replace('{date}', '28.10.2026')}</p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function TabBtn({ active, onClick, icon: Icon, children }: { active: boolean; onClick: () => void; icon: typeof Sparkles; children: ReactNode; }) {
  return (
    <button onClick={onClick} className={`flex items-center gap-1.5 px-3 py-2.5 rounded-t-xl text-xs font-medium transition min-h-[44px] ${active ? 'bg-cream dark:bg-[#1b1917] text-bark dark:text-white' : 'text-bark/55 dark:text-white/55 hover:text-bark dark:hover:text-white'}`}>
      <Icon size={14} />
      <span className="truncate">{children}</span>
    </button>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <div>
      <h4 className="font-serif font-bold text-bark dark:text-white text-sm mb-0.5">{title}</h4>
      {hint && <p className="text-[11px] text-bark/50 dark:text-white/50 mb-2 leading-snug">{hint}</p>}
      {children}
    </div>
  );
}

function Segmented<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { value: T; label: string; icon?: typeof Sun }[]; }) {
  return (
    <div className="flex gap-1 bg-sage/10 dark:bg-white/5 rounded-2xl p-1">
      {options.map((o) => {
        const Icon = o.icon;
        const active = value === o.value;
        return (
          <button key={o.value} onClick={() => onChange(o.value)} className={`flex-1 flex items-center justify-center gap-1.5 px-2 py-2.5 min-h-[44px] rounded-xl text-xs font-medium transition ${active ? 'bg-white dark:bg-[#2a2724] text-bark dark:text-white shadow-sm' : 'text-bark/60 dark:text-white/60 hover:text-bark dark:hover:text-white'}`}>
            {Icon && <Icon size={14} />}
            <span className="truncate">{o.label}</span>
            {active && <Check size={12} className="shrink-0" />}
          </button>
        );
      })}
    </div>
  );
}

function Toggle({ checked, onChange, icon: Icon, label, hint }: { checked: boolean; onChange: (v: boolean) => void; icon: typeof Sun; label: string; hint: string; }) {
  return (
    <button onClick={() => onChange(!checked)} role="switch" aria-checked={checked} className="w-full flex items-center gap-3 p-3 rounded-2xl bg-white dark:bg-black/30 border border-bark/10 dark:border-white/10 text-left transition hover:border-sage/40">
      <Icon size={18} className={checked ? 'text-sage' : 'text-bark/40 dark:text-white/40'} />
      <div className="min-w-0 flex-1">
        <p className="font-medium text-sm text-bark dark:text-white">{label}</p>
        <p className="text-[11px] text-bark/50 dark:text-white/50 leading-snug">{hint}</p>
      </div>
      <span className={`w-12 h-7 rounded-full p-1 transition shrink-0 ${checked ? 'bg-sage' : 'bg-bark/15 dark:bg-white/15'}`}>
        <span className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-5' : ''}`} />
      </span>
    </button>
  );
}

function Row({ icon: Icon, title, hint, onClick }: { icon: typeof Sun; title: string; hint: string; onClick: () => void; }) {
  return (
    <button onClick={onClick} className="w-full flex items-center gap-3 p-3 rounded-2xl bg-white dark:bg-black/30 border border-bark/10 dark:border-white/10 hover:border-sage/40 transition text-left">
      <Icon size={18} className="text-sage shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="font-medium text-sm text-bark dark:text-white">{title}</p>
        <p className="text-[11px] text-bark/50 dark:text-white/50 leading-snug">{hint}</p>
      </div>
      <ChevronRight size={16} className="text-bark/30 dark:text-white/30 shrink-0" />
    </button>
  );
}