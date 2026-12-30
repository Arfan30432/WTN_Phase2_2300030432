import React, { createContext, useCallback, useContext, useState } from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import { cn } from '@/lib/utils';

type ToastKind = 'success' | 'error' | 'info';
interface ToastItem {
  id: number;
  kind: ToastKind;
  title: string;
  description?: string;
}

const ToastContext = createContext<{
  toast: (title: string, description?: string, kind?: ToastKind) => void;
  success: (title: string, description?: string) => void;
  error: (title: string, description?: string) => void;
}>({
  toast: () => {},
  success: () => {},
  error: () => {},
});

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const remove = useCallback((id: number) => {
    setItems((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const toast = useCallback(
    (title: string, description?: string, kind: ToastKind = 'info') => {
      const id = Date.now() + Math.random();
      setItems((prev) => [...prev, { id, kind, title, description }]);
      setTimeout(() => remove(id), 4000);
    },
    [remove]
  );

  return (
    <ToastContext.Provider
      value={{
        toast,
        success: (t, d) => toast(t, d, 'success'),
        error: (t, d) => toast(t, d, 'error'),
      }}
    >
      {children}
      <div className="fixed bottom-4 right-4 z-[100] flex w-full max-w-sm flex-col gap-2 pointer-events-none px-4 sm:px-0">
        {items.map((item) => (
          <div
            key={item.id}
            className={cn(
              'pointer-events-auto flex items-start gap-3 rounded-xl border bg-card p-3.5 shadow-lg transition-all',
              item.kind === 'success' && 'border-teal-200 dark:border-teal-800',
              item.kind === 'error' && 'border-red-200 dark:border-red-800',
              item.kind === 'info' && 'border-blue-200 dark:border-blue-800'
            )}
          >
            {item.kind === 'success' && <CheckCircle2 className="h-5 w-5 text-teal-600 shrink-0 mt-0.5" />}
            {item.kind === 'error' && <AlertCircle className="h-5 w-5 text-red-600 shrink-0 mt-0.5" />}
            {item.kind === 'info' && <Info className="h-5 w-5 text-primary shrink-0 mt-0.5" />}
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold">{item.title}</p>
              {item.description && <p className="text-xs text-muted-foreground mt-0.5">{item.description}</p>}
            </div>
            <button onClick={() => remove(item.id)} className="text-muted-foreground hover:text-foreground">
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}
