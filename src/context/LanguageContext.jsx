import { createContext, useContext, useState, useEffect, useMemo } from 'react';
import { LANGUAGES, TRANSLATIONS } from '../i18n/translations';
import { EXTRA_TRANSLATIONS } from '../i18n/extraTranslations';
import { NEW_FEATURE_TRANSLATIONS } from '../i18n/newFeatureTranslations';
import { STAFF_TRANSLATIONS } from '../i18n/staffTranslations';
import { HOSPITALITY_OVERRIDES } from '../i18n/hospitalityOverrides';
import { PHASE2_TRANSLATIONS } from '../i18n/phase2Translations';
import { TIER2_TRANSLATIONS } from '../i18n/tier2Translations';
import { ROOM_MODE_TRANSLATIONS } from '../i18n/roomModeTranslations';
import { VERSION_GATE_TRANSLATIONS } from '../i18n/versionGateTranslations';
import { PHOTO_STORAGE_TRANSLATIONS } from '../i18n/photoStorageTranslations';
import { DEV_PORTAL_TRANSLATIONS } from '../i18n/devPortalTranslations';
import { QA_POLISH_TRANSLATIONS } from '../i18n/qaPolishTranslations';

const LanguageContext = createContext(null);

const STORAGE_KEY = 'sky_valet_lang';

const getInitialLanguage = () => {
  if (typeof window === 'undefined') return 'en';
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved && TRANSLATIONS[saved]) return saved;

  const browserLang = (navigator.language || 'en').slice(0, 2).toLowerCase();
  if (TRANSLATIONS[browserLang]) return browserLang;
  return 'en';
};

export function LanguageProvider({ children }) {
  const [lang, setLangState] = useState(getInitialLanguage);

  const currentLanguage = useMemo(
    () => LANGUAGES.find((l) => l.code === lang) || LANGUAGES[0],
    [lang]
  );

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, lang);
    document.documentElement.lang = lang;
    document.documentElement.dir = currentLanguage.dir;
  }, [lang, currentLanguage.dir]);

  const setLang = (code) => {
    if (TRANSLATIONS[code]) {
      setLangState(code);
    }
  };

  const t = (key, vars = {}) => {
    let text =
      (QA_POLISH_TRANSLATIONS[lang] && QA_POLISH_TRANSLATIONS[lang][key]) ||
      (DEV_PORTAL_TRANSLATIONS[lang] && DEV_PORTAL_TRANSLATIONS[lang][key]) ||
      (PHOTO_STORAGE_TRANSLATIONS[lang] && PHOTO_STORAGE_TRANSLATIONS[lang][key]) ||
      (VERSION_GATE_TRANSLATIONS[lang] && VERSION_GATE_TRANSLATIONS[lang][key]) ||
      (ROOM_MODE_TRANSLATIONS[lang] && ROOM_MODE_TRANSLATIONS[lang][key]) ||
      (TIER2_TRANSLATIONS[lang] && TIER2_TRANSLATIONS[lang][key]) ||
      (PHASE2_TRANSLATIONS[lang] && PHASE2_TRANSLATIONS[lang][key]) ||
      (HOSPITALITY_OVERRIDES[lang] && HOSPITALITY_OVERRIDES[lang][key]) ||
      (TRANSLATIONS[lang] && TRANSLATIONS[lang][key]) ||
      (EXTRA_TRANSLATIONS[lang] && EXTRA_TRANSLATIONS[lang][key]) ||
      (NEW_FEATURE_TRANSLATIONS[lang] && NEW_FEATURE_TRANSLATIONS[lang][key]) ||
      (STAFF_TRANSLATIONS[lang] && STAFF_TRANSLATIONS[lang][key]) ||
      (QA_POLISH_TRANSLATIONS.en && QA_POLISH_TRANSLATIONS.en[key]) ||
      (DEV_PORTAL_TRANSLATIONS.en && DEV_PORTAL_TRANSLATIONS.en[key]) ||
      (PHOTO_STORAGE_TRANSLATIONS.en && PHOTO_STORAGE_TRANSLATIONS.en[key]) ||
      (VERSION_GATE_TRANSLATIONS.en && VERSION_GATE_TRANSLATIONS.en[key]) ||
      (ROOM_MODE_TRANSLATIONS.en && ROOM_MODE_TRANSLATIONS.en[key]) ||
      (TIER2_TRANSLATIONS.en && TIER2_TRANSLATIONS.en[key]) ||
      (PHASE2_TRANSLATIONS.en && PHASE2_TRANSLATIONS.en[key]) ||
      (HOSPITALITY_OVERRIDES.en && HOSPITALITY_OVERRIDES.en[key]) ||
      TRANSLATIONS.en[key] ||
      EXTRA_TRANSLATIONS.en[key] ||
      NEW_FEATURE_TRANSLATIONS.en[key] ||
      (STAFF_TRANSLATIONS.en && STAFF_TRANSLATIONS.en[key]) ||
      key;

    Object.keys(vars).forEach((varKey) => {
      text = text.split(`{${varKey}}`).join(vars[varKey]);
    });
    return text;
  };

  const value = useMemo(
    () => ({
      lang,
      setLang,
      t,
      dir: currentLanguage.dir,
      isRtl: currentLanguage.dir === 'rtl',
      currentLanguage,
      languages: LANGUAGES
    }),
    [lang, currentLanguage]
  );

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used inside a LanguageProvider');
  }
  return ctx;
}