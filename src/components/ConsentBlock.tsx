import { useMemo, useState } from 'react';
import { ShieldCheck, AlertTriangle, Baby, CheckCircle2, ChevronRight } from 'lucide-react';
import { useI18n } from '../i18n';
import { consentItems } from '../i18n/legal';
import LegalViewer from './LegalViewer';

export interface ConsentState {
  terms: boolean;
  privacy: boolean;
  pd_processing: boolean;
  cross_border: boolean;
  special_categories: boolean;
  parentConsent: boolean;
  parentName: string;
  parentEmail: string;
  relation: string;
}

export const emptyConsents: ConsentState = {
  terms: false,
  privacy: false,
  pd_processing: false,
  cross_border: false,
  special_categories: false,
  parentConsent: false,
  parentName: '',
  parentEmail: '',
  relation: '',
};

/**
 * Плоский вид согласий для отправки в стор: только юридически значимые id из
 * consentItems, без родительских полей (они едут отдельно в профиль).
 */
export function consentFlags(state: ConsentState): Record<string, boolean> {
  return Object.fromEntries(consentItems.map((c) => [c.id, !!state[c.id as keyof ConsentState]]));
}

/** Возраст по дате рождения, полных лет. */
export function ageFromBirthdate(birthDate: string): number | null {
  if (!birthDate) return null;
  const d = new Date(birthDate);
  if (Number.isNaN(d.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - d.getFullYear();
  const m = now.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < d.getDate())) age--;
  return age;
}

export type AgeStatus = 'unknown' | 'ok' | 'teen' | 'child';

export function ageStatus(age: number | null): AgeStatus {
  if (age == null) return 'unknown';
  if (age < 13) return 'child';
  if (age < 14) return 'teen';
  return 'ok';
}

const RELATIONS = [
  { id: 'mother', key: 'consent.relMother' },
  { id: 'father', key: 'consent.relFather' },
  { id: 'guardian', key: 'consent.relGuardian' },
];

interface Props {
  value: ConsentState;
  onChange: (next: ConsentState) => void;
  birthDate: string;
  /** Показывать блок родителя только когда возраст 13–14 */
  compact?: boolean;
}

/**
 * Блок согласий. Обязательные пункты берутся из consentItems; возрастная
 * проверка вытекает из даты рождения, а не из чекбокса «мне есть 18» — так
 * требование COPPA / GDPR ст. 8 / 152-ФЗ ст. 21 реально исполняется.
 */
export default function ConsentBlock({ value, onChange, birthDate, compact }: Props) {
  const { t } = useI18n();
  const [doc, setDoc] = useState<'privacy' | 'terms' | null>(null);

  const age = useMemo(() => ageFromBirthdate(birthDate), [birthDate]);
  const status = ageStatus(age);

  const set = (patch: Partial<ConsentState>) => onChange({ ...value, ...patch });

  const requiredIds = consentItems.filter((c) => c.required).map((c) => c.id);
  const missingRequired = requiredIds.filter((id) => !value[id as keyof ConsentState]);
  const needsParent = status === 'teen';
  const parentOk = !needsParent || (value.parentConsent && !!value.parentName.trim() && /@/.test(value.parentEmail));
  const allRequiredOk = missingRequired.length === 0 && parentOk;

  if (doc) {
    return (
      <LegalViewer
        kind={doc}
        onClose={() => setDoc(null)}
      />
    );
  }

  return (
    <div className={compact ? 'space-y-2.5' : 'space-y-3'}>
      {status === 'child' && (
        <div className="rounded-2xl bg-red-50 dark:bg-red-900/25 border border-red-200 dark:border-red-800/60 p-3.5 flex gap-3 animate-fade-in">
          <AlertTriangle size={20} className="text-red-500 shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-semibold text-red-700 dark:text-red-300">{t('auth.ageTitle')}</p>
            <p className="text-xs text-red-600/90 dark:text-red-300/80 mt-1 leading-relaxed">
              {t('auth.ageUnder13')}
            </p>
          </div>
        </div>
      )}

      {status === 'teen' && (
        <div className="rounded-2xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800/60 p-3.5 animate-fade-in space-y-3">
          <div className="flex gap-3">
            <Baby size={20} className="text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <p className="text-xs text-amber-800 dark:text-amber-200 leading-relaxed">
              {t('auth.ageNeedParent').replace('{age}', String(age))}
            </p>
          </div>

          <div>
            <label className="text-xs font-medium text-bark/70 dark:text-white/70">{t('auth.whoIsThis')}</label>
            <div className="flex flex-wrap gap-1.5 mt-1.5">
              {RELATIONS.map((r) => (
                <button
                  type="button"
                  key={r.id}
                  onClick={() => set({ relation: r.id })}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                    value.relation === r.id
                      ? 'bg-amber-500 text-white'
                      : 'bg-white dark:bg-black/30 text-bark/70 dark:text-white/70 border border-amber-200 dark:border-amber-800'
                  }`}
                >
                  {t(r.key)}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              className="input text-sm py-2.5"
              placeholder={t('auth.parentName')}
              value={value.parentName}
              onChange={(e) => set({ parentName: e.target.value })}
              autoComplete="name"
            />
            <input
              className="input text-sm py-2.5"
              type="email"
              placeholder={t('auth.parentEmail')}
              value={value.parentEmail}
              onChange={(e) => set({ parentEmail: e.target.value })}
              autoComplete="email"
            />
          </div>

          <Checkbox
            checked={value.parentConsent}
            onChange={(v) => set({ parentConsent: v })}
            label={t('auth.parentConsent')}
            accent="amber"
          />
        </div>
      )}

      {consentItems.map((c) => (
        <div key={c.id}>
          <Checkbox
            checked={!!value[c.id as keyof ConsentState]}
            onChange={(v) => set({ [c.id]: v } as Partial<ConsentState>)}
            label={
              <>
                {c.labelKey === 'auth.terms' || c.labelKey === 'auth.privacy' ? (
                  <>
                    {t('auth.agree')}{' '}
                    <button
                      type="button"
                      onClick={() => setDoc(c.labelKey === 'auth.privacy' ? 'privacy' : 'terms')}
                      className="text-terra font-medium hover:underline inline-flex items-center gap-0.5"
                    >
                      {t(c.labelKey)}
                      <ChevronRight size={12} />
                    </button>
                  </>
                ) : (
                  t(c.labelKey)
                )}
                {!c.required && <span className="text-bark/40 dark:text-white/40"> · {t('common.optional')}</span>}
              </>
            }
            accent="sage"
          />
          <p className="text-[10px] text-bark/40 dark:text-white/40 ml-7 mt-0.5 font-mono leading-snug">{c.basis}</p>
        </div>
      ))}

      <div
        className={`flex items-center gap-2 text-xs font-medium pt-0.5 transition ${
          allRequiredOk ? 'text-sageDark dark:text-sage' : 'text-bark/45 dark:text-white/45'
        }`}
      >
        {allRequiredOk ? <CheckCircle2 size={15} /> : <ShieldCheck size={15} />}
        {allRequiredOk ? t('consent.allGood') : t('auth.needAllConsents')}
      </div>

      {missingRequired.length > 0 && !allRequiredOk && (
        <p className="text-[11px] text-terra/80 ml-7">
          {t('consent.missing')}: {missingRequired.map((id) => t(consentItems.find((c) => c.id === id)!.labelKey)).join(', ')}
        </p>
      )}
    </div>
  );
}

function Checkbox({
  checked,
  onChange,
  label,
  accent = 'sage',
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: React.ReactNode;
  accent?: 'sage' | 'amber';
}) {
  const id = useIdSafe();
  return (
    <div className="flex items-start gap-2.5">
      <button
        type="button"
        role="checkbox"
        aria-checked={checked}
        id={id}
        onClick={() => onChange(!checked)}
        className={`mt-0.5 w-5 h-5 rounded-md border-2 flex items-center justify-center shrink-0 transition active:scale-90 ${
          checked
            ? accent === 'amber'
              ? 'bg-amber-500 border-amber-500 text-white'
              : 'bg-sage border-sage text-white'
            : 'bg-white dark:bg-black/30 border-bark/25 dark:border-white/25'
        }`}
      >
        {checked && <CheckCircle2 size={13} />}
      </button>
      <label htmlFor={id} className="text-xs text-bark/75 dark:text-white/75 leading-snug cursor-pointer select-none">
        {label}
      </label>
    </div>
  );
}

let seq = 0;
function useIdSafe(): string {
  return useMemo(() => `cb-${++seq}`, []);
}
