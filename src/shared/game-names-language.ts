import type { AppLanguage, GameNamesLanguage } from './types';

export function normalizeGameNamesLanguage(value: unknown): GameNamesLanguage {
  return value === 'ru' || value === 'en' ? value : 'auto';
}

export function resolveGameNamesLanguage(language: AppLanguage, preference?: GameNamesLanguage): AppLanguage {
  return preference === 'ru' || preference === 'en' ? preference : language;
}
