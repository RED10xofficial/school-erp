import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { resources, defaultLocale, type Locale } from '@classsync/i18n';

const saved = (typeof localStorage !== 'undefined'
  ? localStorage.getItem('classsync.locale')
  : null) as Locale | null;

void i18n.use(initReactI18next).init({
  resources,
  lng: saved === 'ml' ? 'ml' : defaultLocale,
  fallbackLng: defaultLocale,
  defaultNS: 'common',
  interpolation: { escapeValue: false },
});

function syncDocumentLanguage(locale: Locale) {
  document.documentElement.lang = locale;
}

syncDocumentLanguage(saved === 'ml' ? 'ml' : defaultLocale);

export function setLocale(locale: Locale) {
  void i18n.changeLanguage(locale);
  localStorage.setItem('classsync.locale', locale);
  syncDocumentLanguage(locale);
}

export default i18n;
