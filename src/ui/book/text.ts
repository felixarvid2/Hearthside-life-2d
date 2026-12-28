/** New journal screens are built in the currently selected language, including player-entered names. */
export const t = (sv: string, en: string) => (document.documentElement.lang === 'sv' ? sv : en);
