import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { cx } from './ui';

type Toast = { id: number; text: string; tone: 'success' | 'error' };
const Ctx = createContext<(text: string, tone?: Toast['tone']) => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((text: string, tone: Toast['tone'] = 'success') => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, text, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3500);
  }, []);
  return (
    <Ctx.Provider value={push}>
      {children}
      <div className="fixed right-4 bottom-4 z-[60] space-y-2">
        {toasts.map((t) => (
          <div key={t.id} className={cx('rounded-lg px-4 py-2.5 text-sm text-white shadow-lg', t.tone === 'error' ? 'bg-red-600' : 'bg-slate-900')}>
            {t.text}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}
export const useToast = () => useContext(Ctx);
export const errMsg = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong');
