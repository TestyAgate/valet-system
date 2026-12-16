import { Check, X, ShieldCheck, ShieldAlert } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';

const COMMON_WEAK_PATTERNS = [
  '123456', '12345678', '123456789', 'password', 'qwerty',
  '111111', '000000', 'admin123', 'welcome', 'abcdef', 'iloveyou'
];

export function evaluatePasswordStrength(password = '') {
  const pw = String(password);
  const lower = pw.toLowerCase();

  const hasMinLength = pw.length >= 8;
  const hasUpperAndLower = /[A-Z]/.test(pw) && /[a-z]/.test(pw);
  const hasNumber = /\d/.test(pw);
  const hasSymbol = /[^A-Za-z0-9]/.test(pw);
  const isCommonBreached = COMMON_WEAK_PATTERNS.some((p) => lower.includes(p));

  if (!pw) {
    return {
      score: 0,
      labelKey: '',
      label: '',
      color: '#64748b',
      percent: 0,
      isAcceptable: false,
      checks: { hasMinLength, hasUpperAndLower, hasNumber, hasSymbol, isCommonBreached }
    };
  }

  let points = 0;
  if (hasMinLength) points += 1;
  if (hasUpperAndLower) points += 1;
  if (hasNumber) points += 1;
  if (hasSymbol || pw.length >= 12) points += 1;

  if (isCommonBreached || !hasMinLength) {
    return {
      score: 1,
      labelKey: isCommonBreached ? 'pwWeakBreached' : 'pwWeak',
      label: isCommonBreached ? 'Weak (Common / Breached)' : 'Weak',
      color: '#ef4444',
      percent: 25,
      isAcceptable: false,
      checks: { hasMinLength, hasUpperAndLower, hasNumber, hasSymbol, isCommonBreached }
    };
  }

  if (points <= 2) {
    return {
      score: 2,
      labelKey: 'pwFair',
      label: 'Fair',
      color: '#f59e0b',
      percent: 50,
      isAcceptable: false,
      checks: { hasMinLength, hasUpperAndLower, hasNumber, hasSymbol, isCommonBreached }
    };
  }

  if (points === 3) {
    return {
      score: 3,
      labelKey: 'pwGood',
      label: 'Good',
      color: '#0ea5e9',
      percent: 75,
      isAcceptable: true,
      checks: { hasMinLength, hasUpperAndLower, hasNumber, hasSymbol, isCommonBreached }
    };
  }

  return {
    score: 4,
    labelKey: 'pwStrong',
    label: 'Strong',
    color: '#10b981',
    percent: 100,
    isAcceptable: true,
    checks: { hasMinLength, hasUpperAndLower, hasNumber, hasSymbol, isCommonBreached }
  };
}

export default function PasswordStrengthMeter({ password }) {
  const { t, isRtl } = useLanguage();
  if (!password) return null;

  const { labelKey, color, percent, isAcceptable, checks } = evaluatePasswordStrength(password);

  const items = [
    { ok: checks.hasMinLength, text: t('pw8Chars') },
    { ok: checks.hasUpperAndLower, text: t('pwUpperLower') },
    { ok: checks.hasNumber, text: t('pwNumber') },
    { ok: checks.hasSymbol, text: t('pwSymbol') }
  ];

  return (
    <div
      style={{
        marginTop: '-4px',
        marginBottom: '14px',
        padding: '10px 12px',
        borderRadius: '12px',
        background: 'var(--bg-color)',
        border: '1px solid var(--card-border)',
        textAlign: isRtl ? 'right' : 'left'
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '7px' }}>
        <span className="inline-icon-row" style={{ fontSize: '0.76rem', fontWeight: 800, color }}>
          {isAcceptable ? <ShieldCheck size={14} strokeWidth={2.4} /> : <ShieldAlert size={14} strokeWidth={2.4} />}
          <span>{t('pwStrength')}: {t(labelKey)}</span>
        </span>
        <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)' }}>
          {percent}%
        </span>
      </div>

      <div style={{ height: '6px', width: '100%', background: 'var(--card-border)', borderRadius: '999px', overflow: 'hidden', marginBottom: '8px' }}>
        <div
          style={{
            height: '100%',
            width: `${percent}%`,
            background: color,
            borderRadius: '999px',
            transition: 'width 0.25s ease, background-color 0.25s ease'
          }}
        />
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 12px' }}>
        {items.map((item) => (
          <span
            key={item.text}
            className="inline-icon-row"
            style={{
              fontSize: '0.74rem',
              fontWeight: 700,
              color: item.ok ? 'var(--accent-green)' : 'var(--text-muted)'
            }}
          >
            {item.ok ? <Check size={12} strokeWidth={3} /> : <X size={12} strokeWidth={2.6} />}
            <span>{item.text}</span>
          </span>
        ))}
      </div>
    </div>
  );
}