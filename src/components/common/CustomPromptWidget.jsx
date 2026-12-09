import { useState, useEffect } from 'react';

export default function CustomPromptWidget({
  isOpen,
  title,
  message,
  expectedValue,
  onMatch,
  onCancel,
  placeholder = 'Enter 4-Digit Guest PIN',
  mismatchMessage = 'Incorrect Handover PIN. Do not hand over keys.',
  isNumericPin = true
}) {
  const [val, setVal] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => { setVal(''); setErrorMsg(''); }, [isOpen]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (val.trim().toUpperCase() === String(expectedValue || '').trim().toUpperCase()) {
      onMatch();
    } else {
      setErrorMsg(mismatchMessage);
    }
  };

  if (!isOpen) return null;
  return (
    <div className="modal-overlay" style={{ zIndex: 1100 }}>
      <div className="vibrant-card animate-scale-in" style={{ maxWidth: '400px', padding: '32px' }}>
        <h3 style={{ color: 'var(--accent-green)', marginTop: 0, fontWeight: 800, fontSize: '1.45rem', textTransform: 'uppercase' }}>{title}</h3>
        <p style={{ color: 'var(--text-muted)', marginBottom: '24px', lineHeight: '1.6', fontSize: '0.96rem', fontWeight: 500 }}>{message}</p>
        {errorMsg && (
          <div style={{ background: '#fef2f2', color: 'var(--danger-red)', padding: '12px', borderRadius: '8px', marginBottom: '16px', fontWeight: 700, border: '1px solid #fecaca' }}>
            {errorMsg}
          </div>
        )}
        <form onSubmit={handleSubmit}>
          <input
            type="text"
            inputMode={isNumericPin ? 'numeric' : 'text'}
            maxLength={isNumericPin ? 6 : 20}
            placeholder={placeholder}
            className="vibrant-input"
            style={{ marginBottom: '24px', textTransform: 'uppercase', textAlign: 'center', fontSize: '1.4rem', fontWeight: 800, letterSpacing: isNumericPin ? '6px' : '1px' }}
            value={val}
            onChange={(e) => { setVal(e.target.value); setErrorMsg(''); }}
            autoFocus
          />
          <div style={{ display: 'flex', gap: '12px' }}>
            <button type="submit" className="btn-green" style={{ flex: 2 }}>Verify & Release Keys</button>
            <button type="button" onClick={onCancel} className="btn-outline" style={{ flex: 1 }}>Cancel</button>
          </div>
        </form>
      </div>
    </div>
  );
}