import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { dict } from './dict';
import type { Lang } from './dict';

export type { Lang };

export type FontSize = 'normal' | 'large' | 'xl';
export type Theme = 'light' | 'dark' | 'system';

interface I18nState {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (key: string, params?: Record<string, string | number>) => string;
  theme: Theme;
  setTheme: (t: Theme) => void;
  /** Фактическая тёмность с учётом системной темы. */
  resolvedTheme: 'light' | 'dark';
  fontSize: FontSize;
  setFontSize: (f: FontSize) => void;
  reducedMotion: boolean;
  setReducedMotion: (v: boolean) => void;
  /** Локализованный формат даты/времени через Intl. */
  formatDate: (iso: string | null | undefined, opts?: Intl.DateTimeFormatOptions) => string;
  formatTime: (iso: string | null | undefined) => string;
  locale: string;
}

const Ctx = createContext<I18nState | null>(null);

const LS = {
  lang: 'fa.lang',
  theme: 'theme',
  fontSize: 'fa.fontSize',
  motion: 'fa.reducedMotion',
};

const read = <T,>(key: string, fallback: T): T => {
  if (typeof window === 'undefined') return fallback;
  const raw = localStorage.getItem(key);
  return (raw as T) || fallback;
};

export const FONT_SCALE: Record<FontSize, number> = {
  normal: 1,
  large: 1.15,
  xl: 1.32,
};

function detectLang(): Lang {
  const saved = read<string>(LS.lang, '');
  if (saved === 'ru' || saved === 'en') return saved;
  const nav = typeof navigator !== 'undefined' ? navigator.language.toLowerCase() : 'ru';
  return nav.startsWith('ru') ? 'ru' : 'en';
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(detectLang);
  const [theme, setThemeState] = useState<Theme>(() => read<Theme>(LS.theme, 'light'));
  const [fontSize, setFontSizeState] = useState<FontSize>(() => read<FontSize>(LS.fontSize, 'normal'));
  const [reducedMotion, setReducedMotionState] = useState<boolean>(() => {
    const saved = read<string>(LS.motion, '');
    if (saved) return saved === '1';
    return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  });

  const locale = lang === 'ru' ? 'ru-RU' : 'en-US';

  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    localStorage.setItem(LS.lang, l);
  }, []);

  const setTheme = useCallback((t: Theme) => {
    setThemeState(t);
    localStorage.setItem(LS.theme, t);
  }, []);

  const setFontSize = useCallback((f: FontSize) => {
    setFontSizeState(f);
    localStorage.setItem(LS.fontSize, f);
  }, []);

  const setReducedMotion = useCallback((v: boolean) => {
    setReducedMotionState(v);
    localStorage.setItem(LS.motion, v ? '1' : '0');
  }, []);

  // Тема: системная предпочтительность + класс на <html>.
  const [systemDark, setSystemDark] = useState<boolean>(() =>
    typeof window !== 'undefined' ? !!window.matchMedia?.('(prefers-color-scheme: dark)').matches : false,
  );

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'system' && !!mq?.matches);
      setSystemDark(!!mq?.matches);
      document.documentElement.classList.toggle('dark', dark);
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', dark ? '#141210' : '#faf6f0');
    };
    apply();
    mq?.addEventListener?.('change', apply);
    return () => mq?.removeEventListener?.('change', apply);
  }, [theme]);

  const resolvedTheme: 'light' | 'dark' = theme === 'dark' || (theme === 'system' && systemDark) ? 'dark' : 'light';

  useEffect(() => {
    const root = document.documentElement;
    root.style.fontSize = `${16 * FONT_SCALE[fontSize]}px`;
    root.classList.toggle('reduced-motion', reducedMotion);
  }, [fontSize, reducedMotion]);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const t = useCallback(
    (key: string, params?: Record<string, string | number>) => {
      let str = dict[lang]?.[key] ?? dict.ru[key] ?? key;
      if (params) {
        for (const [k, v] of Object.entries(params)) {
          str = str.replaceAll(`{${k}}`, String(v));
        }
      }
      return str;
    },
    [lang],
  );

  const formatDate = useCallback(
    (iso: string | null | undefined, opts?: Intl.DateTimeFormatOptions) => {
      if (!iso) return '';
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return iso;
      return d.toLocaleDateString(locale, opts ?? { day: 'numeric', month: 'long', year: 'numeric' });
    },
    [locale],
  );

  const formatTime = useCallback(
    (iso: string | null | undefined) => {
      if (!iso) return '';
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return '';
      return d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
    },
    [locale],
  );

  const value = useMemo<I18nState>(
    () => ({
      lang,
      setLang,
      t,
      theme,
      setTheme,
      resolvedTheme,
      fontSize,
      setFontSize,
      reducedMotion,
      setReducedMotion,
      formatDate,
      formatTime,
      locale,
    }),
    [lang, setLang, t, theme, setTheme, resolvedTheme, fontSize, setFontSize, reducedMotion, setReducedMotion, formatDate, formatTime, locale],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useI18n(): I18nState {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useI18n должен использоваться внутри I18nProvider');
  return ctx;
}
