import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X } from 'lucide-react';
import { createPortal } from 'react-dom';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  maxWidthClass?: 'max-w-md' | 'max-w-lg' | 'max-w-xl' | 'max-w-2xl';
  footer?: React.ReactNode;
}

export const Modal = ({ isOpen, onClose, title, children, maxWidthClass = 'max-w-xl', footer }: ModalProps) => {
  React.useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  React.useEffect(() => {
    if (!isOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [isOpen]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-[100] flex items-end justify-center sm:items-center p-0 sm:p-4 min-h-0"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-black/40 backdrop-blur-sm"
            aria-hidden="true"
            onMouseDown={onClose}
          />
          <motion.div
            initial={{ scale: 0.96, opacity: 0, y: 24 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.96, opacity: 0, y: 24 }}
            transition={{ type: 'spring', stiffness: 380, damping: 32 }}
            className={[
              'relative z-10 flex w-full flex-col overflow-hidden bg-white shadow-2xl',
              'rounded-t-3xl sm:rounded-2xl',
              maxWidthClass,
              'sm:w-full',
              'max-h-[88dvh] sm:max-h-[min(90dvh,42rem)]',
              'mb-[env(safe-area-inset-bottom,0px)] sm:mb-0',
            ].join(' ')}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="shrink-0 flex items-start justify-between gap-3 border-b border-border px-4 pt-4 pb-3 sm:px-6 sm:pt-6 sm:pb-4">
              <h3
                id="modal-title"
                className="min-w-0 flex-1 text-left text-base font-bold text-primary sm:text-lg leading-snug break-words"
              >
                {title}
              </h3>
              <button
                type="button"
                onClick={onClose}
                className="icon-btn shrink-0 rounded-full"
                aria-label="Close modal"
              >
                <X size={20} />
              </button>
            </div>
            <div
              className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-6 touch-pan-y"
              style={{ WebkitOverflowScrolling: 'touch' }}
            >
              {children}
            </div>
            {footer ? (
              <div className="shrink-0 border-t border-border bg-white px-4 py-4 sm:px-6">
                {footer}
              </div>
            ) : null}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
};
