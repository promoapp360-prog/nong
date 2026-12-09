const fmts: Record<string, Intl.NumberFormat> = {};
export const formatEUR = (cents: number, locale = "it-IT") =>
  (fmts[locale] ??= new Intl.NumberFormat(locale, { style: "currency", currency: "EUR" })).format(cents / 100);
