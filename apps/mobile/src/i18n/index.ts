import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { resources, defaultLocale, type Locale } from '@classsync/i18n';

// ponytail: expo-localization device locale at F1 polish
const deviceLocale = (): Locale => defaultLocale;

void i18n.use(initReactI18next).init({
  resources,
  lng: deviceLocale(),
  fallbackLng: 'en',
  defaultNS: 'common',
  interpolation: { escapeValue: false },
});

export default i18n;
