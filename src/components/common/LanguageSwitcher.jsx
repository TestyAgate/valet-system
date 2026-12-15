import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Globe, X } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';

export function LanguagePickerModal({ isOpen, onClose }) {
  const { lang, setLang, languages, t } = useLanguage();

  if (!isOpen) return null;

  return createPortal(
    <div className="modal-overlay" style={{ zIndex: 99999 }} onClick={onClose}>
      <div
        className="vibrant-card animate-scale-in"
        style={{ maxWidth: '440px', padding: '24px 20px', maxHeight: '82vh', overflowY: 'auto' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px' }}>
          <h3 className="inline-icon-row" style={{ margin: 0, fontSize: '1.25rem', fontWeight: 900, color: 'var(--text-main)' }}>
            <Globe size={20} strokeWidth={2.2} color="var(--accent-green)" />
            {t('selectLanguage')}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', padding: '4px', display: 'inline-flex', alignItems: 'center' }}
          >
            <X size={20} strokeWidth={2.4} />
          </button>
        </div>

        <div className="lang-grid">
          {languages.map((item) => {
            const isSelected = item.code === lang;
            return (
              <button
                key={item.code}
                type="button"
                onClick={() => {
                  setLang(item.code);
                  onClose();
                }}
                className={`lang-option-btn ${isSelected ? 'active' : ''}`}
              >
                <span className="lang-option-native">{item.label}</span>
                <span className="lang-option-code">{item.short}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>,
    document.body
  );
}

export default function LanguageSwitcher({ darkSurface = false }) {
  const [open, setOpen] = useState(false);
  const { currentLanguage } = useLanguage();

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={darkSurface ? 'app-welcome-pill-btn' : 'lang-pill-light'}
        style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
        aria-label="Change Language"
      >
        <Globe size={15} strokeWidth={2.2} />
        <span>{currentLanguage.short}</span>
      </button>
      <LanguagePickerModal isOpen={open} onClose={() => setOpen(false)} />
    </>
  );
}