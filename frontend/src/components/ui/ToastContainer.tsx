import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, CheckCircle2, Info, X, AlertTriangle } from 'lucide-react';
import { useLab } from '../../context/LabContext';

export const ToastContainer: React.FC = () => {
  const { toasts, dismissToast } = useLab();

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2.5 max-w-sm w-full pointer-events-none px-4 sm:px-0">
      <AnimatePresence>
        {toasts.map((toast) => {
          const styles =
            toast.type === 'success'
              ? 'border-emerald-500/40 bg-[#071514]/95 text-emerald-100'
              : toast.type === 'error'
                ? 'border-rose-500/45 bg-[#190a10]/95 text-rose-100'
                : toast.type === 'warning'
                  ? 'border-amber-500/45 bg-[#171207]/95 text-amber-100'
                  : 'border-violet-500/45 bg-[#0e0c1d]/95 text-slate-100';

          const Icon =
            toast.type === 'success'
              ? CheckCircle2
              : toast.type === 'error'
                ? AlertCircle
                : toast.type === 'warning'
                  ? AlertTriangle
                  : Info;

          return (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: 16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.96 }}
              className={`pointer-events-auto rounded-xl border backdrop-blur-xl px-4 py-3 shadow-2xl flex items-start gap-3 ${styles}`}
            >
              <Icon className="w-4 h-4 mt-0.5 shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold tracking-wide">{toast.title}</p>
                {toast.description && (
                  <p className="text-xs opacity-80 mt-0.5 break-words">{toast.description}</p>
                )}
              </div>
              <button
                onClick={() => dismissToast(toast.id)}
                className="p-1 rounded-lg hover:bg-white/10 transition-colors"
                aria-label="Dismiss notification"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
};
