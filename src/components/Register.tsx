import { useRef, useState, useEffect } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import {
  Camera, Loader2, Sparkles, LogIn, UserPlus, ArrowLeft, MailCheck,
  AlertTriangle, Globe, Check,
} from 'lucide-react';
import { useApp } from '../store';
import { useI18n } from '../i18n';
import { initialsAvatar } from '../utils';
import ConsentBlock, { emptyConsents, ageStatus, ageFromBirthdate, consentFlags, type ConsentState } from './ConsentBlock';
import LegalViewer from './LegalViewer';

type Mode = 'login' | 'register' | 'forgot' | 'recover' | 'sent' | 'reset-sent';

const MIN_PASSWORD = 8;

/** Оценки пароля: длина, разные регистры, цифра, спецсимвол. */
function passwordScore(pw: string): number {
  let s = 0;
  if (pw.length >= MIN_PASSWORD) s++;
  if (pw.length >= 12) s++;
  if (/[a-zа-я]/.test(pw) && /[A-ZА-Я]/.test(pw)) s++;
  if (/\d/.test(pw)) s++;
  if (/[^\w\s]/.test(pw)) s++;
  return Math.min(s, 4);
}

export default function Register() {
  const { t, lang, setLang } = useI18n();
  const {
    signIn, signUp, uploadAvatar, updateProfile, requestPasswordReset,
    resendSignupConfirmation, completePasswordRecovery, cancelPasswordRecovery,
    passwordRecoveryPending,
  } = useApp();
  const [mode, setMode] = useState<Mode>('login');

  const [invitedBy, setInvitedBy] = useState<string | null>(null);
  useEffect(() => {
    const invite = new URLSearchParams(window.location.search).get('invite');
    if (invite) {
      setInvitedBy(invite);
      setMode('register');
    }
  }, []);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState('');
  const [consents, setConsents] = useState<ConsentState>(emptyConsents);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [sentEmail, setSentEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [viewDoc, setViewDoc] = useState<'privacy' | 'terms' | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const age = ageFromBirthdate(birthDate);
  const status = ageStatus(age);
  const today = new Date();
  const maxBirthDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

  const score = passwordScore(password);

  useEffect(() => {
    if (passwordRecoveryPending) {
      setError('');
      setMode('recover');
    }
  }, [passwordRecoveryPending]);

  const handleFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) {
      setError(t('auth.errBigFile'));
      return;
    }
    setAvatarFile(file);
    setAvatarPreview(URL.createObjectURL(file));
  };

  const switchMode = (next: Mode) => {
    setMode(next);
    setError('');
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanEmail = email.trim().toLowerCase();
    if (mode !== 'recover' && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail))
      return setError(t('auth.emailInvalid'));

    if (mode === 'forgot') {
      setLoading(true);
      try {
        await requestPasswordReset(cleanEmail);
        setEmail(cleanEmail);
        setSentEmail(cleanEmail);
        switchMode('reset-sent');
      } catch (err: any) {
        setError(mapPasswordResetError(err, t));
      } finally {
        setLoading(false);
      }
      return;
    }

    if (mode === 'recover') {
      if (newPassword.length < MIN_PASSWORD) return setError(t('auth.passwordShort'));
      if (newPassword !== confirmNewPassword) return setError(t('auth.passwordMismatch'));
      setLoading(true);
      try {
        await completePasswordRecovery(newPassword);
      } catch (err: any) {
        setError(mapError(err, t));
      } finally {
        setLoading(false);
      }
      return;
    }

    if (password.length < MIN_PASSWORD) return setError(t('auth.passwordShort'));

    if (mode === 'login') {
      setLoading(true);
      try {
        await signIn(cleanEmail, password);
      } catch (err: any) {
        setError(mapError(err, t));
      } finally {
        setLoading(false);
      }
      return;
    }

    // Регистрация
    if (!fullName.trim()) return setError(t('auth.nameRequired'));
    if (!birthDate) return setError(t('auth.birthRequired'));
    if (age === null) return setError(t('auth.birthInvalid'));
    if (status === 'child') return setError(t('auth.ageUnder16'));
    if (consents.pd_processing !== true) return setError(t('auth.needPdConsent'));
    if (!Object.values(consentFlags(consents)).every(Boolean))
      return setError(t('auth.needAllConsents'));

    setLoading(true);
    try {
      const { needsEmailConfirm } = await signUp(cleanEmail, password, {
        full_name: fullName.trim(),
        birth_date: birthDate,
        avatar_url: '',
      }, invitedBy || undefined, consentFlags(consents));

      if (needsEmailConfirm) {
        setSentEmail(cleanEmail);
        switchMode('sent');
        setLoading(false);
        return;
      }

      // Сессия есть — догружаем аватар и обновляем профиль.
      if (avatarFile) {
        try {
          const url = await uploadAvatar(avatarFile);
          await updateProfile({ avatar_url: url });
        } catch {
          /* аватар не критичен для входа — пользователь догрузит его в профиле */
        }
      }
      // Убираем ?invite из адресной строки.
      window.history.replaceState({}, '', window.location.pathname);
    } catch (err: any) {
      setError(mapError(err, t));
      setLoading(false);
    }
  };

  const preview = avatarPreview || (fullName.trim() ? initialsAvatar(fullName) : '');

  if (viewDoc) {
    return (
      <LegalViewer
        kind={viewDoc}
        onClose={() => setViewDoc(null)}
      />
    );
  }

  return (
    <div className="min-h-dvh flex items-center justify-center p-0 md:p-4 bg-paper">
      <div className="w-full max-w-5xl md:grid md:grid-cols-2 rounded-none md:rounded-[32px] overflow-hidden shadow-warm-lg bg-white dark:bg-[#1b1917] min-h-dvh md:min-h-[640px]">
        <aside className="hidden md:flex relative overflow-hidden bg-bark min-h-[600px]">
          <div className="absolute inset-0 grid grid-cols-2 grid-rows-2">
            {[701, 702, 703, 704].map((n) => (
              <img
                key={n}
                src={`https://picsum.photos/400/400?random=${n}`}
                alt=""
                loading="lazy"
                className="w-full h-full object-cover brightness-90"
              />
            ))}
          </div>
          <div className="absolute inset-0 bg-gradient-to-br from-bark/90 via-bark/75 to-terraDark/80" />
          <div className="relative z-10 flex flex-col justify-between p-10 text-white w-full">
            <div>
              <div className="text-4xl mb-6 drop-shadow">🕊️</div>
              <h1 className="font-serif text-4xl leading-tight mb-4 drop-shadow-sm">
                {t('app.name').split(' ')[0]}
                <br />
                {t('app.name').split(' ').slice(1).join(' ')}
              </h1>
              <p className="text-white/90 leading-relaxed max-w-xs">{t('app.tagline')}</p>
            </div>
            <ul className="space-y-3 text-sm text-white/90">
              <li className="flex items-center gap-3"><Sparkles size={16} /> {t('auth.feat1')}</li>
              <li className="flex items-center gap-3"><Sparkles size={16} /> {t('auth.feat2')}</li>
              <li className="flex items-center gap-3"><Sparkles size={16} /> {t('auth.feat3')}</li>
              <li className="flex items-center gap-3"><Sparkles size={16} /> {t('auth.feat4')}</li>
            </ul>
          </div>
        </aside>

        <div className="p-5 md:p-10 flex flex-col justify-center">
          <div className="flex items-center justify-between mb-5">
            <div className="md:hidden text-2xl">🕊️</div>
            <div className="ml-auto flex items-center gap-1 bg-sage/10 rounded-xl p-1">
              {(['ru', 'en'] as const).map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => setLang(l)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition flex items-center gap-1 ${
                    lang === l ? 'bg-white dark:bg-[#2a2724] text-bark dark:text-white shadow-sm' : 'text-bark/50 dark:text-white/50'
                  }`}
                >
                  {l === 'ru' ? 'RU' : 'EN'}
                  {lang === l && <Check size={11} />}
                </button>
              ))}
              <Globe size={13} className="text-bark/30 dark:text-white/30 mr-1 ml-0.5" />
            </div>
          </div>

          {invitedBy && mode === 'register' && (
            <div className="bg-sage/10 border border-sage/30 rounded-2xl p-3 mb-4 text-center animate-fade-in">
              <p className="text-sm text-sageDark dark:text-sage font-medium">🎉 {t('auth.invitedTitle')}</p>
              <p className="text-xs text-bark/60 dark:text-white/60 mt-1">{t('auth.invitedText')}</p>
            </div>
          )}

          {mode === 'sent' || mode === 'reset-sent' ? (
            <div className="animate-fade-in text-center py-6">
              <div className="w-16 h-16 rounded-full bg-sage/15 flex items-center justify-center mx-auto mb-4">
                <MailCheck size={30} className="text-sage" />
              </div>
              <h2 className="font-serif text-2xl text-bark dark:text-white mb-2">
                {mode === 'sent' ? t('auth.checkEmailTitle') : t('auth.resetTitle')}
              </h2>
              <p className="text-sm text-bark/60 dark:text-white/60 leading-relaxed">
                {mode === 'sent'
                  ? t('auth.confirmEmailText').replace('{email}', sentEmail)
                  : t('auth.resetEmailSent').replace('{email}', sentEmail)}
              </p>
              {mode === 'sent' && (
                <p className="text-xs text-bark/45 dark:text-white/45 mt-3 flex items-center justify-center gap-1.5">
                  <AlertTriangle size={13} /> {t('auth.checkEmailSpam')}
                </p>
              )}
              {error && <p className="text-terra text-sm mt-4">{error}</p>}
              <div className="mt-6 space-y-2">
                {mode === 'sent' && (
                  <button
                    onClick={async () => {
                      setLoading(true);
                      setError('');
                      try {
                        await resendSignupConfirmation(sentEmail);
                      } catch (err: any) {
                        setError(mapError(err, t));
                      } finally {
                        setLoading(false);
                      }
                    }}
                    className="btn-ghost w-full text-sm"
                    disabled={loading}
                  >
                    {t('auth.resend')}
                  </button>
                )}
                <button onClick={() => switchMode('login')} className="btn-primary w-full">
                  {t('auth.backToLogin')}
                </button>
              </div>
            </div>
          ) : (
            <>
              <h2 className="font-serif text-2xl md:text-3xl text-bark dark:text-white mb-1.5">
                {mode === 'login' && t('auth.welcome')}
                {mode === 'register' && t('auth.createAccount')}
                {mode === 'forgot' && t('auth.resetTitle')}
                {mode === 'recover' && t('auth.resetTitle')}
              </h2>
              <p className="text-bark/60 dark:text-white/60 mb-5 text-sm">
                {mode === 'login' && t('auth.loginSubtitle')}
                {mode === 'register' && t('auth.registerSubtitle')}
                {mode === 'forgot' && t('auth.resetSubtitle')}
                {mode === 'recover' && t('auth.newPasswordSubtitle')}
              </p>

              {(mode === 'login' || mode === 'register') && (
                <div className="flex gap-1.5 mb-5 bg-sage/10 rounded-2xl p-1">
                  <TabButton active={mode === 'login'} onClick={() => switchMode('login')} icon={LogIn}>
                    {t('auth.tabLogin')}
                  </TabButton>
                  <TabButton active={mode === 'register'} onClick={() => switchMode('register')} icon={UserPlus}>
                    {t('auth.tabRegister')}
                  </TabButton>
                </div>
              )}

              <form onSubmit={submit} className="space-y-3.5">
                {mode === 'register' && (
                  <div className="flex items-center gap-4">
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className="w-[72px] h-[72px] rounded-full bg-sage/10 border-2 border-dashed border-sage/40 flex items-center justify-center overflow-hidden relative hover:border-sage transition shrink-0"
                    >
                      {preview ? (
                        <img src={preview} className="w-full h-full object-cover" alt="" />
                      ) : (
                        <Camera className="text-sage" size={22} />
                      )}
                    </button>
                    <input ref={fileRef} type="file" accept="image/*" onChange={handleFile} className="hidden" />
                    <div>
                      <p className="font-medium text-bark dark:text-white text-sm">{t('auth.avatarTitle')}</p>
                      <p className="text-xs text-bark/50 dark:text-white/50">{t('auth.avatarOptional')}</p>
                    </div>
                  </div>
                )}

                {mode !== 'recover' && (
                  <Field label={t('auth.email')}>
                    <input
                      type="email"
                      className="input"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      autoComplete="email"
                      inputMode="email"
                    />
                  </Field>
                )}

                {mode === 'recover' && (
                  <>
                    <Field label={t('auth.newPassword')}>
                      <input
                        type="password"
                        className="input"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder={t('auth.passwordPlaceholder')}
                        autoComplete="new-password"
                      />
                    </Field>
                    <Field label={t('auth.confirmNewPassword')}>
                      <input
                        type="password"
                        className="input"
                        value={confirmNewPassword}
                        onChange={(e) => setConfirmNewPassword(e.target.value)}
                        placeholder={t('auth.confirmNewPassword')}
                        autoComplete="new-password"
                      />
                    </Field>
                  </>
                )}

                {(mode === 'login' || mode === 'register') && (
                  <Field
                    label={t('auth.password')}
                    right={
                      mode === 'login' ? (
                        <button type="button" onClick={() => switchMode('forgot')} className="text-xs text-terra hover:underline">
                          {t('auth.forgot')}
                        </button>
                      ) : undefined
                    }
                  >
                    <input
                      type="password"
                      className="input"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={t('auth.passwordPlaceholder')}
                      autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                    />
                    {mode === 'register' && password.length > 0 && (
                      <div className="flex items-center gap-1.5 mt-2">
                        {[0, 1, 2, 3].map((i) => (
                          <span
                            key={i}
                            className={`h-1 flex-1 rounded-full transition-colors ${
                              i < score
                                ? score <= 1 ? 'bg-red-400' : score === 2 ? 'bg-amber-400' : 'bg-sage'
                                : 'bg-bark/10 dark:bg-white/10'
                            }`}
                          />
                        ))}
                        <span className="text-[10px] text-bark/50 dark:text-white/50 w-14 shrink-0">
                          {score <= 1 ? t('auth.pwWeak') : score === 2 ? t('auth.pwMedium') : t('auth.pwStrong')}
                        </span>
                      </div>
                    )}
                  </Field>
                )}

                {mode === 'register' && (
                  <>
                    <Field label={t('auth.fullNameLabel')}>
                      <input
                        className="input"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder={t('auth.fullNamePlaceholder')}
                        autoComplete="name"
                      />
                    </Field>
                    <Field label={t('auth.birthDateLabel')}>
                      <input
                        type="date"
                        className="input"
                        value={birthDate}
                        max={maxBirthDate}
                        onChange={(e) => setBirthDate(e.target.value)}
                        autoComplete="bday"
                      />
                    </Field>
                    <div className="pt-1">
                      <ConsentBlock value={consents} onChange={setConsents} birthDate={birthDate} compact />
                    </div>
                  </>
                )}

                {error && (
                  <p className="text-terra dark:text-terra text-sm bg-terra/10 p-3 rounded-xl border border-terra/20 animate-fade-in">
                    {error}
                  </p>
                )}

                <button type="submit" className="btn-primary w-full mt-1" disabled={loading}>
                  {loading ? (
                    <span className="flex items-center justify-center gap-2">
                      <Loader2 className="animate-spin" size={18} /> {t('auth.processing')}
                    </span>
                  ) : mode === 'login' ? (
                    t('auth.tabLogin')
                  ) : mode === 'forgot' ? (
                    t('auth.sendLink')
                  ) : mode === 'recover' ? (
                    t('auth.updatePassword')
                  ) : (
                    t('auth.createAccount')
                  )}
                </button>

                {(mode === 'forgot' || mode === 'recover') && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        if (mode === 'recover') cancelPasswordRecovery();
                        switchMode('login');
                      }}
                      className="w-full flex items-center justify-center gap-1.5 text-sm text-bark/60 dark:text-white/60 hover:text-bark py-1"
                    >
                      <ArrowLeft size={15} /> {t('auth.backToLogin')}
                    </button>
                  </>
                )}

                {mode === 'login' && (
                  <p className="text-xs text-center text-bark/45 dark:text-white/45 pt-1">
                    {t('auth.noAccount')}{' '}
                    <button type="button" onClick={() => switchMode('register')} className="text-terra font-medium hover:underline">
                      {t('auth.tabRegister')}
                    </button>
                  </p>
                )}
              </form>
              {mode === 'login' && (
                <nav aria-label={t('auth.legalDocuments')} className="mt-4 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs">
                  <button type="button" onClick={() => setViewDoc('privacy')} className="text-terra hover:underline">
                    {t('legal.privacyTitle')}
                  </button>
                  <button type="button" onClick={() => setViewDoc('terms')} className="text-terra hover:underline">
                    {t('legal.termsTitle')}
                  </button>
                </nav>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function TabButton({
  active,
  onClick,
  icon: Icon,
  children,
}: {
  active: boolean;
  onClick: () => void;
  icon: typeof LogIn;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex-1 py-2.5 rounded-xl text-sm font-medium transition flex items-center justify-center gap-2 ${
        active ? 'bg-white dark:bg-[#2a2724] text-bark dark:text-white shadow-sm' : 'text-bark/60 dark:text-white/60 hover:text-bark'
      }`}
    >
      <Icon size={16} /> {children}
    </button>
  );
}

function Field({
  label,
  children,
  right,
}: {
  label: string;
  children: React.ReactNode;
  right?: React.ReactNode;
}) {
  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <label className="text-sm font-medium text-bark/80 dark:text-white/80">{label}</label>
        {right}
      </div>
      {children}
    </div>
  );
}

/** Переводим технические сообщения Supabase в человеческие. */
function mapError(err: any, t: (k: string) => string): string {
  const m = String(err?.message ?? '');
  if (m === 'auth.ageUnder16' || m === 'auth.birthInvalid' || m === 'auth.needPdConsent' || m === 'auth.needAllConsents') return t(m);
  if (/Invalid login credentials/i.test(m)) return t('auth.errInvalidCreds');
  if (/already registered|already been registered|User already registered/i.test(m)) return t('auth.errAlready');
  if (/Email not confirmed|not confirmed/i.test(m)) return t('auth.errUnconfirmed');
  if (/not found|no user/i.test(m)) return t('auth.errNotFound');
  if (/rate limit|too many/i.test(m)) return t('auth.errTooMany');
  if (/weak_password|password should be/i.test(m)) return t('auth.passwordWeak');
  if (/network|Failed to fetch|NetworkError/i.test(m)) return t('auth.errNetwork');
  return m || t('common.error');
}

function mapPasswordResetError(err: any, t: (k: string) => string): string {
  const message = String(err?.message ?? '');
  if (/rate limit|too many/i.test(message)) return t('auth.errTooMany');
  if (/network|Failed to fetch|NetworkError/i.test(message)) return t('auth.errNetwork');
  return t('common.error');
}
