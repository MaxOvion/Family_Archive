import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import type { ReactNode } from 'react';
import { dict } from './dict';

export type Lang = 'ru' | 'en';
export type Theme = 'light' | 'dark' | 'system';
export type FontSize = 'normal' | 'large' | 'xl';

interface I18nState {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (key: string, params?: Record<string, string | number>) => string;
  theme: Theme;
  setTheme: (t: Theme) => void;
  /** Фактическая тёмная тема (с учётом system) */
  resolvedTheme: 'light' | 'dark';
  fontSize: FontSize;
  setFontSize: (f: FontSize) => void;
  reducedMotion: boolean;
  setReducedMotion: (v: boolean) => void;
  /** Локализованный формат даты (dd.mm.yyyy или mm/dd/yyyy) */
  formatDate: (iso: string | null | undefined) => string;
  /** Локализованный формат времени (hh:mm) */
  formatTime: (iso: string | null | undefined) => string;
  locale: string;
}

const Ctx = createContext<I18nState | null>(null);

const LS = {
  lang: 'fa.lang',
  theme: 'fa.theme',
  fontSize: 'fa.fontSize',
  motion: 'fa.reducedMotion',
};

function read<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  const raw = localStorage.getItem(key);
  if (raw == null) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function detectInitialLang(): Lang {
  if (typeof window === 'undefined') return 'ru';
  const saved = read<Lang | null>(LS.lang, null);
  if (saved === 'ru' || saved === 'en') return saved;
  const nav = navigator.language.toLowerCase();
  if (nav.startsWith('ru')) return 'ru';
  return 'ru'; // по умолчанию русский
}

function detectInitialTheme(): Theme {
  if (typeof window === 'undefined') return 'system';
  const saved = read<Theme | null>(LS.theme, null);
  if (saved === 'light' || saved === 'dark' || saved === 'system') return saved;
  return 'system';
}

function detectInitialFontSize(): FontSize {
  if (typeof window === 'undefined') return 'normal';
  const saved = read<FontSize | null>(LS.fontSize, null);
  if (saved === 'normal' || saved === 'large' || saved === 'xl') return saved;
  return 'normal';
}

function detectInitialMotion(): boolean {
  if (typeof window === 'undefined') return false;
  return read<boolean>(LS.motion, false);
}

function getSystemTheme(): 'light' | 'dark' {
  if (typeof window === 'undefined') return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(detectInitialLang);
  const [theme, setThemeState] = useState<Theme>(detectInitialTheme);
  const [fontSize, setFontSizeState] = useState<FontSize>(detectInitialFontSize);
  const [reducedMotion, setReducedMotionState] = useState<boolean>(detectInitialMotion);
  const [systemTheme, setSystemTheme] = useState<'light' | 'dark'>(getSystemTheme);

  // Следим за системной темой
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (e: MediaQueryListEvent) => setSystemTheme(e.matches ? 'dark' : 'light');
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  const resolvedTheme: 'light' | 'dark' = theme === 'system' ? systemTheme : theme;

  // Применяем тёмную тему на <html>
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    if (resolvedTheme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
  }, [resolvedTheme]);

  // Применяем размер шрифта и reduced-motion на <html>
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    root.classList.remove('font-normal', 'font-large', 'font-xl');
    root.classList.add(
      fontSize === 'normal' ? 'font-normal' : fontSize === 'large' ? 'font-large' : 'font-xl'
    );
    // Используем кастомные классы для размера, но если их нет в tailwind,
    // это не сломает вёрстку: базовый text-base останется.
  }, [fontSize]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    if (reducedMotion) root.classList.add('reduced-motion');
    else root.classList.remove('reduced-motion');
  }, [reducedMotion]);

  // Устанавливаем lang на <html>
  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.lang = lang;
  }, [lang]);

  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    try { localStorage.setItem(LS.lang, JSON.stringify(l)); } catch {}
  }, []);

  const setTheme = useCallback((t: Theme) => {
    setThemeState(t);
    try { localStorage.setItem(LS.theme, JSON.stringify(t)); } catch {}
  }, []);

  const setFontSize = useCallback((f: FontSize) => {
    setFontSizeState(f);
    try { localStorage.setItem(LS.fontSize, JSON.stringify(f)); } catch {}
  }, []);

  const setReducedMotion = useCallback((v: boolean) => {
    setReducedMotionState(v);
    try { localStorage.setItem(LS.motion, JSON.stringify(v)); } catch {}
  }, []);

  const t = useCallback(
    (key: string, params?: Record<string, string | number>) => {
      const table = dict[lang] ?? dict.ru;
      let str = table[key] ?? dict.ru[key] ?? key;
      if (params) {
        for (const [k, v] of Object.entries(params)) {
          str = str.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
        }
      }
      return str;
    },
    [lang],
  );

  const locale = lang === 'ru' ? 'ru-RU' : 'en-US';

  const formatDate = useCallback(
    (iso: string | null | undefined) => {
      if (!iso) return '';
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return iso;
      if (lang === 'ru') {
        const dd = String(d.getDate()).padStart(2, '0');
        const mm = String(d.getMonth() + 1).padStart(2, '0');
        return `${dd}.${mm}.${d.getFullYear()}`;
      }
      return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
    },
    [lang],
  );

  const formatTime = useCallback(
    (iso: string | null | undefined) => {
      if (!iso) return '';
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return '';
      const hh = String(d.getHours()).padStart(2, '0');
      const mm = String(d.getMinutes()).padStart(2, '0');
      return `${hh}:${mm}`;
    },
    [],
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
    [
      lang, setLang, t,
      theme, setTheme, resolvedTheme,
      fontSize, setFontSize,
      reducedMotion, setReducedMotion,
      formatDate, formatTime, locale,
    ],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useI18n(): I18nState {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useI18n должен использоваться внутри I18nProvider');
  return ctx;
}