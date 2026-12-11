import { createContext, useContext, useState, useCallback } from 'react';

export type ToastType = 'info' | 'success' | 'error' | 'warning';

interface ToastItem {
  id: number;
  message: string;
  type: ToastType;
}

const TOAST_DURATION = 3500;

const COLORS: Record<ToastType, string> = {
  info: 'bg-white dark:bg-[#232020] border-sage text-bark',
  success: 'bg-white dark:bg-[#232020] border-green-400 text-bark',
  error: 'bg-white dark:bg-[#232020] border-red-400 text-bark',
  warning: 'bg-white dark:bg-[#232020] border-amber-400 text-bark',
};

const ICONS: Record<ToastType, string> = {
  info: 'ℹ️',
  success: '✓',
  error: '✕',
  warning: '⚠',
};

interface ToastContextValue {
  toast: (msg: string, type?: ToastType) => void;
}

const Ctx = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const toast = useCallback((message: string, type: ToastType = 'info') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), TOAST_DURATION);
  }, []);

  return (
    <Ctx.Provider value={{ toast }}>
      {children}
      <div className="fixed bottom-[calc(4rem+env(safe-area-inset-bottom))] md:bottom-8 left-1/2 -translate-x-1/2 z-[200] flex flex-col gap-2 items-center pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`toast px-4 py-2.5 rounded-2xl shadow-warm-lg border text-sm font-medium flex items-center gap-2 pointer-events-auto ${COLORS[t.type]}`}
          >
            <span className="text-base">{ICONS[t.type]}</span>
            <span>{t.message}</span>
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useToast внутри ToastProvider');
  return ctx;
}
