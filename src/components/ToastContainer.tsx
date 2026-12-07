import React from 'react';
import { useGate } from '../context/GateContext';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

export const ToastContainer: React.FC = () => {
  const { toasts, dismissToast } = useGate();

  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0">
      {toasts.map(toast => (
        <div
          key={toast.id}
          className={`pointer-events-auto rounded-xl border p-3.5 shadow-2xl bg-[#171A20] flex items-start gap-3 transition-all ${
            toast.type === 'success'
              ? 'border-[#2FB68D]/45'
              : toast.type === 'error'
              ? 'border-[#E2525C]/45'
              : 'border-[#4B7BE5]/45'
          }`}
        >
          <div className="shrink-0 mt-0.5">
            {toast.type === 'success' && <CheckCircle2 className="w-4 h-4 text-[#2FB68D]" />}
            {toast.type === 'error' && <AlertCircle className="w-4 h-4 text-[#E2525C]" />}
            {toast.type === 'info' && <Info className="w-4 h-4 text-[#4B7BE5]" />}
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-xs font-bold text-[#F2F4F8]">{toast.title}</div>
            <div className="text-[11px] text-[#A6B0C0] mt-0.5 leading-relaxed">
              {toast.message}
            </div>
          </div>
          <button
            type="button"
            onClick={() => dismissToast(toast.id)}
            className="text-[#6F7889] hover:text-[#F2F4F8] p-0.5 shrink-0 cursor-pointer"
            aria-label="Dismiss notification"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
};
