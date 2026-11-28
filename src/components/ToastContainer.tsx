import React from 'react';
import { Bell, CheckCircle2, AlertTriangle, Info } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const ToastContainer: React.FC = () => {
  const { toasts } = useApp();
  if (!toasts.length) return null;

  return (
    <div className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2 max-w-[360px] pointer-events-none">
      {toasts.map((t) => {
        const accent =
          t.type === 'success'
            ? 'border-l-[#089981]'
            : t.type === 'danger'
            ? 'border-l-[#f23645]'
            : t.type === 'alert'
            ? 'border-l-[#ff9800]'
            : 'border-l-[#2962ff]';
        const Icon =
          t.type === 'success'
            ? CheckCircle2
            : t.type === 'danger'
            ? AlertTriangle
            : t.type === 'alert'
            ? Bell
            : Info;
        const iconColor =
          t.type === 'success'
            ? 'text-[#089981]'
            : t.type === 'danger'
            ? 'text-[#f23645]'
            : t.type === 'alert'
            ? 'text-[#ff9800]'
            : 'text-[#2962ff]';

        return (
          <div
            key={t.id}
            className={`pointer-events-auto bg-white dark:bg-[#1e222d] border border-[#e0e3eb] dark:border-[#2a2e39] border-l-4 ${accent} rounded-lg shadow-xl px-3.5 py-2.5 flex items-start gap-2.5`}
          >
            <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${iconColor}`} />
            <div className="min-w-0">
              <div className="text-[13px] font-semibold text-[#131722] dark:text-white leading-tight">
                {t.title}
              </div>
              {t.message && (
                <div className="text-[12px] text-[#6a6d78] dark:text-[#787b86] mt-0.5 leading-snug">
                  {t.message}
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};
