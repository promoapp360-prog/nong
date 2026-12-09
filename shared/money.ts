const fmt = new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" });
export const formatEUR = (cents: number) => fmt.format(cents / 100);
