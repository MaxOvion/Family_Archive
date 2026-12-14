import { useMemo, useState } from 'react';
import { ShieldCheck, AlertTriangle, CheckCircle2, ChevronRight } from 'lucide-react';
import { useI18n } from '../i18n';
import { consentItems } from '../i18n/legal';
import LegalViewer from './LegalViewer';
import { ageFromBirthdate } from '../utils';
export { ageFromBirthdate } from '../utils';

export interface ConsentState {
  terms: boolean;
  privacy: boolean;
  pd_processing: boolean;
  cross_border: boolean;
  special_categories: boolean;
}

export const emptyConsents: ConsentState = {
  terms: false,
  privacy: false,
  pd_processing: false,
  cross_border: false,
  special_categories: false,
};

/**
 * Плоский вид согласий для отправки в стор: только юридически значимые id из
 * consentItems.
 */
export function consentFlags(state: ConsentState): Record<string, boolean> {
  return Object.fromEntries(consentItems.map((c) => [c.id, !!state[c.id as keyof ConsentState]]));
}

export type AgeStatus = 'unknown' | 'ok' | 'child';

export function ageStatus(age: number | null): AgeStatus {
  if (age == null) return 'unknown';
  if (age < 16) return 'child';
  return 'ok';
}

interface Props {
  value: ConsentState;
  onChange: (next: ConsentState) => void;
  birthDate: string;
  compact?: boolean;
}

/**
 * Required consents are listed separately. Age eligibility is checked against
 * the date of birth and enforced again in the registration store action.
 */
export default function ConsentBlock({ value, onChange, birthDate, compact }: Props) {
  const { t } = useI18n();
  const [doc, setDoc] = useState<'privacy' | 'terms' | 'pdConsent' | null>(null);

  const age = useMemo(() => ageFromBirthdate(birthDate), [birthDate]);
  const status = ageStatus(age);

  const set = (patch: Partial<ConsentState>) => onChange({ ...value, ...patch });

  const requiredIds = consentItems.filter((c) => c.required).map((c) => c.id);
  const missingRequired = requiredIds.filter((id) => !value[id as keyof ConsentState]);
  const allRequiredOk = missingRequired.length === 0;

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
              {t('auth.ageUnder16')}
            </p>
          </div>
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
                      onClick={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        setDoc(c.labelKey === 'auth.privacy' ? 'privacy' : 'terms');
                      }}
                      className="text-terra font-medium hover:underline inline-flex items-center gap-0.5"
                    >
                      {t(c.labelKey)}
                      <ChevronRight size={12} />
                    </button>
                  </>
                ) : c.id === 'pd_processing' ? (
                  <>
                    {t(c.labelKey)}{' '}
                    <button
                      type="button"
                      onClick={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        setDoc('pdConsent');
                      }}
                      className="text-terra font-medium hover:underline inline-flex items-center gap-0.5"
                    >
                      {t('auth.consentPdDocument')}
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
