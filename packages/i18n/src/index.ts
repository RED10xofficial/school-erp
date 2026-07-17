import en from './locales/en/common.json';
import ml from './locales/ml/common.json';

export type Locale = 'en' | 'ml';

export const resources = {
  en: { common: en },
  ml: { common: ml },
} as const;

export const defaultLocale: Locale = 'en';
