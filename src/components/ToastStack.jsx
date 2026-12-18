import React from 'react';
import { X } from 'lucide-react';

export default function ToastStack({ toasts, onDismiss }) {
  if (!toasts || toasts.length === 0) return null;
  return (
    <div
      className="fixed bottom-11 right-4 z-50 flex flex-col gap-2.5 w-[310px] max-w-[calc(100vw-2rem)] pointer-events-none"
      aria-live="polite"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`pointer-events-auto animate-fade-up px-4 py-3 flex items-start justify-between gap-3 ${
            t.tone === 'accent' ? 'cd-toast-accent' : 'cd-toast'
          }`}
        >
          <div className="min-w-0">
            <p className="text-[13px] font-semibold text-[#181816] leading-snug">{t.title}</p>
            {t.detail && (
              <p className="text-[12px] text-[#575750] mt-0.5 leading-snug break-words">{t.detail}</p>
            )}
          </div>
          <button
            type="button"
            onClick={() => onDismiss(t.id)}
            className="text-[#75746c] hover:text-[#181816] p-0.5 rounded cursor-pointer shrink-0"
            aria-label="Dismiss notification"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
