import * as SecureStore from 'expo-secure-store';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { resources, defaultLocale, type Locale } from '@classsync/i18n';

const LOCALE_KEY = 'classsync_locale';

/** The language chosen in the app. Alerts to this phone use it too (F32). */
function savedLocale(): Locale {
  try {
    const saved = SecureStore.getItem(LOCALE_KEY);
    return saved === 'en' || saved === 'ml' ? saved : defaultLocale;
  } catch {
    return defaultLocale;
  }
}

void i18n.use(initReactI18next).init({
  resources,
  lng: savedLocale(),
  fallbackLng: 'en',
  defaultNS: 'common',
  interpolation: { escapeValue: false },
});

export function setLocale(locale: Locale) {
  void i18n.changeLanguage(locale);
  SecureStore.setItemAsync(LOCALE_KEY, locale).catch(() => {});
}

export default i18n;
