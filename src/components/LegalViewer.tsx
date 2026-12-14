import { useMemo, useState } from 'react';
import { X, Shield, FileText, ShieldCheck, Printer, ListTree, ChevronRight } from 'lucide-react';
import { useI18n } from '../i18n';
import { legal, type LegalDoc } from '../i18n/legal';

type DocKind = 'privacy' | 'terms' | 'pdConsent';

interface Props {
  kind: DocKind;
  onClose: () => void;
  /** Режим выбора: внизу кнопки «Принять» / «Не принимаю» */
  onAccept?: () => void;
}

/**
 * Просмотр юридического документа с оглавлением. Оглавление нужно, потому что
 * тексты длинные и ссылки в них идут на конкретные статьи законов.
 */
export default function LegalViewer({ kind, onClose, onAccept }: Props) {
  const { t, lang } = useI18n();
  const doc: LegalDoc = legal[lang][kind];
  const [openSection, setOpenSection] = useState<number | null>(null);

  const title = kind === 'privacy'
    ? t('legal.privacyTitle')
    : kind === 'terms'
      ? t('legal.termsTitle')
      : t('legal.pdConsentTitle');
  const Icon = kind === 'privacy' ? Shield : kind === 'terms' ? FileText : ShieldCheck;

  const anchors = useMemo(
    () => doc.blocks.map((_, i) => `legal-sec-${kind}-${i}`),
    [doc, kind],
  );

  const goTo = (i: number) => {
    setOpenSection(i);
    const el = document.getElementById(anchors[i]);
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handlePrint = () => {
    const win = window.open('', '_blank', 'width=900,height=700');
    if (!win) return;
    const styles = [
      'body{font-family:Georgia,serif;color:#222;max-width:760px;margin:24px auto;padding:0 20px;line-height:1.6}',
      'h1{font-size:24px;margin-bottom:4px}',
      'h2{font-size:17px;margin-top:26px}',
      'p{font-size:13px}',
      'ul{font-size:13px}',
      'li{margin-bottom:6px}',
      '.meta{color:#666;font-size:12px;margin-bottom:24px}',
    ].join('');
    const body = doc.blocks
      .map(
        (b) =>
          `<h2>${escapeHtml(b.heading)}</h2>` +
          b.paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join('') +
          (b.list ? `<ul>${b.list.map((li) => `<li>${escapeHtml(li)}</li>`).join('')}</ul>` : ''),
      )
      .join('');
    win.document.write(
      `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title><style>${styles}</style></head><body>` +
        `<h1>${escapeHtml(title)}</h1><div class="meta">${escapeHtml(
          t('legal.updated').replace('{date}', doc.updated),
        )} · v${doc.version}</div>${body}</body></html>`,
    );
    win.document.close();
    win.focus();
    win.print();
  };

  return (
    <div
      className="fixed inset-0 z-[70] bg-bark/70 dark:bg-black/80 backdrop-blur-sm flex items-end md:items-center justify-center md:p-4 animate-fade-in"
      onClick={onClose}
    >
      <div
        className="bg-cream dark:bg-[#1b1917] w-full md:max-w-3xl sheet-tall md:rounded-[2rem] rounded-t-[2rem] shadow-2xl flex flex-col animate-slide-up overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 p-4 md:p-5 border-b border-bark/10 dark:border-white/10 bg-white/70 dark:bg-black/20">
          <div className="w-10 h-10 rounded-xl bg-sage/15 flex items-center justify-center text-sage shrink-0">
            <Icon size={20} />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="font-serif text-lg md:text-xl font-bold text-bark dark:text-white truncate">{title}</h3>
            <p className="text-[11px] text-bark/50 dark:text-white/50">
              {t('legal.updated').replace('{date}', doc.updated)} · v{doc.version}
            </p>
          </div>
          <button
            onClick={handlePrint}
            title={t('legal.print')}
            className="w-9 h-9 rounded-xl hover:bg-bark/5 dark:hover:bg-white/10 flex items-center justify-center text-bark/60 dark:text-white/60 shrink-0"
          >
            <Printer size={18} />
          </button>
          <button
            onClick={onClose}
            className="w-9 h-9 rounded-xl hover:bg-bark/5 dark:hover:bg-white/10 flex items-center justify-center text-bark/60 dark:text-white/60 shrink-0"
          >
            <X size={20} />
          </button>
        </div>

        {/* Оглавление — горизонтальная прокрутка, не занимает место на мобильном */}
        <div className="px-4 py-2 border-b border-bark/10 dark:border-white/10 bg-white/40 dark:bg-black/10 overflow-x-auto">
          <div className="flex items-center gap-1.5 min-w-max">
            <ListTree size={14} className="text-bark/40 dark:text-white/40 shrink-0" />
            {doc.blocks.map((b, i) => (
              <button
                key={i}
                onClick={() => goTo(i)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap transition ${
                  openSection === i
                    ? 'bg-sage text-white'
                    : 'bg-bark/5 dark:bg-white/10 text-bark/60 dark:text-white/60 hover:bg-sage/20'
                }`}
              >
                {b.heading.split('.')[0]}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-6 text-sm leading-relaxed">
          {doc.blocks.map((b, i) => (
            <section
              key={i}
              id={anchors[i]}
              className="scroll-mt-4 animate-fade-in"
              style={{ animationDelay: `${Math.min(i * 0.02, 0.2)}s` }}
            >
              <h4 className="font-serif font-bold text-bark dark:text-white text-base mb-2 flex items-start gap-2">
                <ChevronRight size={16} className="text-terra mt-0.5 shrink-0" />
                {b.heading}
              </h4>
              <div className="space-y-2 pl-6">
                {b.paragraphs.map((p, j) => (
                  <p key={j} className="text-bark/75 dark:text-white/70">
                    {p}
                  </p>
                ))}
                {b.list && (
                  <ul className="space-y-1.5 mt-1">
                    {b.list.map((li, j) => (
                      <li key={j} className="text-bark/75 dark:text-white/70 flex gap-2">
                        <span className="w-1.5 h-1.5 rounded-full bg-sage mt-2 shrink-0" />
                        <span>{li}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          ))}
        </div>

        <div className="p-4 border-t border-bark/10 dark:border-white/10 bg-white/70 dark:bg-black/20 flex flex-col sm:flex-row gap-2">
          {onAccept ? (
            <>
              <button onClick={onClose} className="btn-ghost sm:flex-1">
                {t('legal.decline')}
              </button>
              <button onClick={onAccept} className="btn-primary sm:flex-[2]">
                {t('legal.agree')}
              </button>
            </>
          ) : (
            <button onClick={onClose} className="btn-primary w-full">
              {t('common.close')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
