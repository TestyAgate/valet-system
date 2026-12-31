import { useState, useEffect, useRef } from 'react';

export default function CustomConfirmWidget({
  isOpen,
  title,
  message,
  onConfirm,
  onCancel,
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  workingText = 'Working...',
  isDanger = true,
  singleButton = false
}) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !isSubmitting) {
        if (!singleButton && onCancel) onCancel();
        else if (singleButton && onConfirm) onConfirm();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isSubmitting, singleButton, onCancel, onConfirm]);

  if (!isOpen) return null;

  const handleConfirmClick = async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      await Promise.resolve(onConfirm?.());
    } finally {
      if (mountedRef.current) {
        setIsSubmitting(false);
      }
    }
  };

  return (
    <div className="modal-overlay confirm-modal-overlay" role="presentation">
      <div
        className="confirm-modal-card animate-scale-in"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-modal-title"
        aria-describedby="confirm-modal-message"
      >
        <h3
          id="confirm-modal-title"
          className={`confirm-modal-title ${isDanger ? 'confirm-modal-title--danger' : 'confirm-modal-title--ok'}`}
        >
          {title}
        </h3>
        <p id="confirm-modal-message" className="confirm-modal-message">
          {message}
        </p>
        <div className="confirm-modal-actions">
          <button
            type="button"
            disabled={isSubmitting}
            aria-busy={isSubmitting}
            onClick={handleConfirmClick}
            className={`confirm-modal-btn ${isDanger ? 'confirm-modal-btn--danger' : 'confirm-modal-btn--ok'}`}
          >
            {isSubmitting && <span className="confirm-modal-spinner" aria-hidden="true" />}
            <span>{isSubmitting ? workingText : confirmText}</span>
          </button>
          {!singleButton && (
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onCancel}
              className="confirm-modal-btn confirm-modal-btn--cancel"
            >
              {cancelText}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
