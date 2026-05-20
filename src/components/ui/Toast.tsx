import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';

interface ToastProps {
  message: string;
  isVisible: boolean;
  onClose: () => void;
  type?: 'success' | 'error';
}

export const Toast = ({ message, isVisible, onClose, type = 'success' }: ToastProps) => {
  const isError = type === 'error';
  return (
    <AnimatePresence>
      {isVisible && (
        <motion.div
          initial={{ y: 100, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 100, opacity: 0 }}
          className={[
            'fixed bottom-6 sm:bottom-10 left-1/2 -translate-x-1/2 z-[110] text-white px-4 sm:px-6 py-3 rounded-2xl shadow-xl flex items-center gap-3 max-w-[92vw]',
            isError ? 'bg-rose-700' : 'bg-slate-900',
          ].join(' ')}
          role="status"
          aria-live="polite"
        >
          {isError ? (
            <AlertCircle size={18} className="text-rose-100" aria-hidden="true" />
          ) : (
            <CheckCircle2 size={18} className="text-emerald-400" aria-hidden="true" />
          )}
          <span className="text-sm font-medium whitespace-pre-line break-words max-w-[70vw]">{message}</span>
          <button
            onClick={onClose}
            className="icon-btn rounded-full text-white/80 hover:text-white hover:bg-white/10"
            aria-label="Dismiss notification"
          >
            <X size={16} />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
