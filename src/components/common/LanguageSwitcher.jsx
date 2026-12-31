import { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Globe, X } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';

export function LanguagePickerModal({ isOpen, onClose, returnFocusRef = null }) {
  const { lang, setLang, languages, t } = useLanguage();
  const closeBtnRef = useRef(null);

  const handleDismiss = useCallback(() => {
    onClose();
    if (returnFocusRef?.current) {
      requestAnimationFrame(() => {
        returnFocusRef.current?.focus();
      });
    }
  }, [onClose, returnFocusRef]);

  useEffect(() => {
    if (!isOpen) return;
    requestAnimationFrame(() => {
      closeBtnRef.current?.focus();
    });
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleDismiss();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, handleDismiss]);

  if (!isOpen) return null;

  return createPortal(
    <div className="modal-overlay" style={{ zIndex: 99999 }} onClick={handleDismiss}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="lang-picker-title"
        className="vibrant-card lang-modal-card animate-scale-in"
        style={{ maxWidth: '440px', padding: '24px 20px', maxHeight: '82vh', overflowY: 'auto' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px', gap: '12px' }}>
          <h3 id="lang-picker-title" className="inline-icon-row" style={{ margin: 0, fontSize: '1.25rem', fontWeight: 900, color: 'var(--text-main)' }}>
            <Globe size={20} strokeWidth={2.2} color="var(--accent-green)" aria-hidden="true" />
            <span>{t('selectLanguage')}</span>
          </h3>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={handleDismiss}
            className="lang-modal-close-btn"
            aria-label={t('close') || 'Close'}
          >
            <X size={20} strokeWidth={2.4} aria-hidden="true" />
          </button>
        </div>

        <div className="lang-grid">
          {languages.map((item) => {
            const isSelected = item.code === lang;
            return (
              <button
                key={item.code}
                type="button"
                aria-pressed={isSelected}
                onClick={() => {
                  setLang(item.code);
                  handleDismiss();
                }}
                className={`lang-option-btn ${isSelected ? 'active' : ''}`}
              >
                <span className="lang-option-native" lang={item.code} dir={item.dir}>{item.label}</span>
                <span className="lang-option-code" dir="ltr">{item.short}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>,
    document.body
  );
}

export default function LanguageSwitcher({
  darkSurface = false,
  className = '',
  iconSize = 15,
  iconColor
}) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef(null);
  const { currentLanguage } = useLanguage();
  const hasCustomClass = Boolean(className);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(true)}
        className={hasCustomClass ? className : (darkSurface ? 'app-welcome-pill-btn' : 'lang-pill-light')}
        style={hasCustomClass ? undefined : { display: 'inline-flex', alignItems: 'center', gap: '6px' }}
        aria-label={`Change language (${currentLanguage.label})`}
        aria-haspopup="dialog"
        aria-expanded={open}
        title={`Language: ${currentLanguage.label} (${currentLanguage.short})`}
      >
        <Globe size={iconSize} strokeWidth={2.2} color={iconColor} aria-hidden="true" />
        <span>{currentLanguage.short}</span>
      </button>
      <LanguagePickerModal
        isOpen={open}
        onClose={() => setOpen(false)}
        returnFocusRef={triggerRef}
      />
    </>
  );
}