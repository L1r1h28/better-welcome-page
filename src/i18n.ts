export type Locale = 'en' | 'zh-tw' | 'zh-cn';

export type Translator = (key: string, vars?: Record<string, string | number>) => string;

interface I18nModule {
    MESSAGES: Record<Locale, Record<string, string>>;
    resolveLocale(lang?: string): Locale;
    createTranslator(locale?: string): Translator;
}

// Shared dictionary in media/i18n.js so extension host, webview, and welcomePanelModel.html share one source of truth.
// eslint-disable-next-line @typescript-eslint/no-var-requires
const sharedI18n: I18nModule = require('../media/i18n.js');

export function resolveLocale(lang?: string): Locale {
    return sharedI18n.resolveLocale(lang);
}

export function createTranslator(locale?: string): Translator {
    return sharedI18n.createTranslator(locale);
}
