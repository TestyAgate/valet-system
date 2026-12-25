import { useState, useRef } from 'react';
import { ArrowLeft, ArrowRight, Car, KeyRound } from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { db, auth } from '../../firebase';
import { ref, set, get } from 'firebase/database';
import { signInWithEmailAndPassword, createUserWithEmailAndPassword } from 'firebase/auth';
import { signOutAndUnbindPush } from '../../utils/fcm';
import { CAR_DATABASE, COUNTRY_CODES } from '../../config/valetConfig';
import { useLanguage } from '../../context/LanguageContext';
import Autocomplete from '../common/Autocomplete';
import LanguageSwitcher from '../common/LanguageSwitcher';
import PasswordStrengthMeter, { evaluatePasswordStrength } from '../common/PasswordStrengthMeter';
import {
  isNativeAutofillSupported,
  promptSaveCredentials,
  readSavedCredentials
} from '../../utils/passwordAutofill';

export default function LoginView({ initialMode = 'customer_login', onBackToLanding }) {
  const { t, isRtl } = useLanguage();
  const isNative = Capacitor.isNativePlatform();
  const [mode, setMode] = useState(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [countryCode, setCountryCode] = useState('');
  const [phone, setPhone] = useState('');
  const [firstCarMake, setFirstCarMake] = useState('');
  const [firstCarModel, setFirstCarModel] = useState('');
  const [firstCarColor, setFirstCarColor] = useState('');
  const [firstCarPlate, setFirstCarPlate] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const autofillPromptedRef = useRef(false);
  const autofilledCredsRef = useRef(null);

  const triggerNativeAutofill = async () => {
    const creds = await readSavedCredentials();
    if (creds) {
      autofilledCredsRef.current = {
        username: (creds.username || '').trim(),
        password: creds.password || ''
      };
      setEmail(creds.username);
      setPassword(creds.password);
      document.activeElement?.blur?.();
    }
  };

  const handleEmailFocus = async () => {
    if (!isNativeAutofillSupported() || mode === 'customer_register') return;
    if (autofillPromptedRef.current || email || password) return;
    autofillPromptedRef.current = true;
    await triggerNativeAutofill();
  };

  const availableMakes = Object.keys(CAR_DATABASE);
  const availableModels = CAR_DATABASE[firstCarMake] || [];

  const handleAuth = async (e) => {
    e.preventDefault();
    setError('');

    if (mode === 'customer_register') {
      if (!fullName.trim() || !phone.trim()) {
        setError(t('errNamePhone'));
        return;
      }
      const strength = evaluatePasswordStrength(password);
      if (!strength.isAcceptable) {
        setError(t('errWeakPassword'));
        return;
      }
    }

    setSubmitting(true);

    try {
      if (mode === 'customer_register') {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        const uid = cred.user.uid;
        const vipCode = `VIP-${Math.floor(1000 + Math.random() * 9000)}`;
        const fullPhone = `${countryCode} ${phone.trim()}`;

        const initialGarage = {};
        if (firstCarPlate.trim() && firstCarMake.trim()) {
          const carId = `car_${Date.now()}`;
          initialGarage[carId] = {
            id: carId,
            make: firstCarMake.trim(),
            model: firstCarModel.trim(),
            color: firstCarColor.trim() || 'Black',
            licensePlate: firstCarPlate.trim().toUpperCase(),
            vipCode
          };
        }

        await set(ref(db, `users/${uid}`), {
          role: 'customer',
          name: fullName.trim(),
          email: email.trim(),
          phone: fullPhone,
          vipCode,
          garage: initialGarage,
          createdAt: Date.now()
        });
        const usedAutofill =
          autofilledCredsRef.current &&
          autofilledCredsRef.current.username === email.trim() &&
          autofilledCredsRef.current.password === password;
        if (!usedAutofill) {
          await promptSaveCredentials(email.trim(), password);
        }
      } else {
        const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
        const snap = await get(ref(db, `users/${cred.user.uid}`));
        const role = snap.exists() ? (snap.val().role || 'customer') : 'valet_runner';

        if (mode === 'customer_login' && role !== 'customer') {
          await signOutAndUnbindPush();
          setError(t('errStaffPortalOnly'));
          setSubmitting(false);
          return;
        }
        if (mode === 'staff_login' && role === 'customer') {
          await signOutAndUnbindPush();
          setError(t('errCustomerLoginOnly'));
          setSubmitting(false);
          return;
        }
        const usedAutofill =
          autofilledCredsRef.current &&
          autofilledCredsRef.current.username === email.trim() &&
          autofilledCredsRef.current.password === password;
        if (!usedAutofill) {
          await promptSaveCredentials(email.trim(), password);
        }
      }
    } catch (err) {
      if (err?.code === 'auth/email-already-in-use') {
        setError(t('errEmailInUse'));
      } else {
        setError(t('errInvalidCreds'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const registerStrength = evaluatePasswordStrength(password);

  return (
    <div className="app-container center-wrapper">
      <div className="vibrant-card animate-scale-in" style={{ maxWidth: mode === 'customer_register' ? '520px' : '430px', padding: '32px 26px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px', gap: '8px' }}>
          {onBackToLanding ? (
            <button onClick={onBackToLanding} style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px', padding: 0, fontFamily: 'var(--font-ui)' }}>
              {isRtl ? <ArrowRight size={16} /> : <ArrowLeft size={16} />}
              <span>{t('backToHome')}</span>
            </button>
          ) : <div />}
          <LanguageSwitcher />
        </div>

        {mode !== 'staff_login' && (
          <div style={{ display: 'flex', background: 'var(--bg-color)', border: '1px solid var(--card-border)', padding: '6px', borderRadius: '14px', marginBottom: '24px', gap: '6px' }}>
            <button
              type="button"
              onClick={() => { setMode('customer_login'); setError(''); }}
              style={{
                flex: 1, padding: '10px', borderRadius: '10px', border: 'none', fontWeight: 700, cursor: 'pointer', fontFamily: 'var(--font-ui)',
                background: mode === 'customer_login' ? 'var(--card-bg)' : 'transparent',
                color: mode === 'customer_login' ? 'var(--accent-green)' : 'var(--text-muted)',
                boxShadow: mode === 'customer_login' ? 'var(--shadow-sm)' : 'none'
              }}
            >
              {t('login')}
            </button>
            <button
              type="button"
              onClick={() => { setMode('customer_register'); setError(''); }}
              style={{
                flex: 1, padding: '10px', borderRadius: '10px', border: 'none', fontWeight: 700, cursor: 'pointer', fontFamily: 'var(--font-ui)',
                background: mode === 'customer_register' ? 'var(--card-bg)' : 'transparent',
                color: mode === 'customer_register' ? 'var(--accent-green)' : 'var(--text-muted)',
                boxShadow: mode === 'customer_register' ? 'var(--shadow-sm)' : 'none'
              }}
            >
              {t('register')}
            </button>
          </div>
        )}

        <h2 className="heading-brand" style={{ marginBottom: '8px', fontSize: '1.8rem' }}>
          {mode === 'customer_register' ? t('createAccount') : mode === 'staff_login' ? t('staffPortal') : t('welcomeBack')}
        </h2>
        <p style={{ color: 'var(--text-muted)', marginTop: 0, marginBottom: '26px', fontWeight: 500, fontSize: '0.95rem' }}>
          {mode === 'customer_register'
            ? t('registerSubtitle')
            : mode === 'staff_login'
              ? t('staffSubtitle')
              : t('loginSubtitle')}
        </p>

        {error && <p style={{ color: 'var(--danger-red)', fontSize: '0.9rem', marginBottom: '20px', background: '#fef2f2', padding: '12px', borderRadius: '10px', fontWeight: 600, border: '1px solid #fecaca' }}>{error}</p>}

        <form key={mode} onSubmit={handleAuth} autoComplete="on" style={{ textAlign: isRtl ? 'right' : 'left' }}>
          {mode === 'customer_register' && (
            <>
              <input type="text" placeholder={t('fullName')} required className="vibrant-input" style={{ marginBottom: '14px' }} value={fullName} onChange={(e) => setFullName(e.target.value)} autoComplete="off" />
              <div style={{ display: 'grid', gridTemplateColumns: '110px 1fr', gap: '12px', marginBottom: '14px' }} dir="ltr">
                <Autocomplete
                  options={COUNTRY_CODES}
                  value={countryCode}
                  onChange={(val) => setCountryCode(val)}
                  placeholder={t('code')}
                  isObject={true}
                  prefix="+"
                  style={{ marginBottom: 0 }}
                />
                <input type="tel" placeholder={t('mobileNumber')} required className="vibrant-input" style={{ textAlign: isRtl ? 'right' : 'left' }} value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="off" />
              </div>
            </>
          )}

          {mode === 'customer_register' ? (
            <>
              <input type="email" name="email" placeholder={t('emailAddress')} required className="vibrant-input" style={{ marginBottom: '14px' }} value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" />
              <input type="password" name="password" placeholder={t('passwordPlaceholder')} required minLength={8} className="vibrant-input" style={{ marginBottom: password ? '12px' : '20px' }} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
              <PasswordStrengthMeter password={password} />
            </>
          ) : (
            <>
              <input type="email" name="email" placeholder={mode === 'staff_login' ? t('staffEmail') : t('emailAddress')} required className="vibrant-input" style={{ marginBottom: '14px' }} value={email} onChange={(e) => setEmail(e.target.value)} onFocus={handleEmailFocus} autoComplete="username" />
              <input type="password" name="password" placeholder={t('passwordPlaceholder')} required minLength={6} className="vibrant-input" style={{ marginBottom: '20px' }} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
            </>
          )}

          {mode === 'customer_register' && (
            <div style={{ background: 'var(--bg-color)', padding: '18px', borderRadius: '14px', border: '1px solid var(--card-border)', marginBottom: '24px' }}>
              <p className="inline-icon-row" style={{ margin: '0 0 12px 0', fontWeight: 800, fontSize: '0.85rem', color: 'var(--accent-green)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                <Car size={16} strokeWidth={2.2} />
                <span>{t('addPrimaryVehicle')}</span>
              </p>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <Autocomplete options={availableMakes} value={firstCarMake} onChange={(val) => { setFirstCarMake(val); setFirstCarModel(''); }} placeholder={t('makePlaceholder')} isObject={false} />
                <Autocomplete options={availableModels} value={firstCarModel} onChange={(val) => setFirstCarModel(val)} placeholder={t('modelPlaceholder')} isObject={false} />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <input placeholder={t('colorPlaceholder')} className="vibrant-input" value={firstCarColor} onChange={(e) => setFirstCarColor(e.target.value)} autoComplete="off" />
                <input placeholder={t('platePlaceholder')} className="vibrant-input" style={{ textTransform: 'uppercase', fontWeight: 700 }} value={firstCarPlate} onChange={(e) => setFirstCarPlate(e.target.value)} autoComplete="off" />
              </div>
            </div>
          )}

          {isNativeAutofillSupported() && mode !== 'customer_register' && (
            <button
              type="button"
              onClick={triggerNativeAutofill}
              style={{
                width: '100%',
                marginBottom: '14px',
                padding: '12px 16px',
                borderRadius: '14px',
                border: '1.5px solid rgba(16, 185, 129, 0.45)',
                background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.14) 0%, rgba(14, 165, 233, 0.08) 100%)',
                color: 'var(--text-main)',
                fontFamily: 'var(--font-ui)',
                fontWeight: 800,
                fontSize: '0.9rem',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '10px',
                boxShadow: '0 4px 14px rgba(16, 185, 129, 0.12)',
                transition: 'transform 0.15s ease, border-color 0.15s ease'
              }}
            >
              <span
                style={{
                  width: '28px',
                  height: '28px',
                  borderRadius: '9px',
                  background: 'rgba(16, 185, 129, 0.2)',
                  color: 'var(--accent-green)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0
                }}
              >
                <KeyRound size={15} strokeWidth={2.5} />
              </span>
              <span>Fill from Saved Passwords</span>
            </button>
          )}

          <button
            type="submit"
            disabled={submitting || (mode === 'customer_register' && Boolean(password) && !registerStrength.isAcceptable)}
            className={mode === 'staff_login' ? 'btn-dev' : 'btn-green'}
          >
            {submitting ? t('pleaseWait') : mode === 'customer_register' ? t('register') : t('login')}
          </button>

          {mode === 'customer_register' && (
            <p style={{ margin: '14px 0 0 0', fontSize: '0.78rem', color: 'var(--text-muted)', textAlign: 'center', lineHeight: 1.5 }}>
              {t('agreeTermsPrefix')}{' '}
              <a
                href={isNative ? 'https://tapbring.com/terms' : '/terms'}
                target="_blank"
                rel="noreferrer"
                style={{ color: 'var(--accent-green)', fontWeight: 700, textDecoration: 'underline', fontFamily: 'var(--font-ui)' }}
              >
                {t('termsOfService')}
              </a>
              {' & '}
              <a
                href={isNative ? 'https://tapbring.com/privacy' : '/privacy'}
                target="_blank"
                rel="noreferrer"
                style={{ color: 'var(--accent-green)', fontWeight: 700, textDecoration: 'underline', fontFamily: 'var(--font-ui)' }}
              >
                {t('privacyPolicy')}
              </a>
            </p>
          )}
        </form>
      </div>
    </div>
  );
}