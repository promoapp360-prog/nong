import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { formatEUR } from "@shared/money";
import { ApiError } from "./api";
import { ZH, ZH_ERR } from "./i18n-zh";

export type Lang = "it" | "en" | "zh";
const KEY = "nong-lang";

/**
 * Le chiavi sono i testi italiani: in italiano si mostrano così come sono,
 * in inglese si cerca la traduzione qui sotto (se manca, resta l'italiano: c'è un test che lo impedisce).
 * {nome} nei testi è un segnaposto sostituito dai parametri.
 */
export const EN: Record<string, string> = {
  // Layout e intestazione
  "MODALITÀ PROVA · i pagamenti sono simulati, nessun addebito reale": "TEST MODE · payments are simulated, no real charge",
  "CUCINA TRADIZIONALE CINESE": "TRADITIONAL CHINESE CUISINE",
  "Ordina online · ritiro o consegna": "Order online · pickup or delivery",
  "Informativa privacy": "Privacy policy",
  "Realizzato da": "Made by",
  // Modalità di ordine (asporto, consegna, tavolo) e nuova home
  "Asporto": "Takeaway", "asporto": "takeaway", "Al tavolo": "At the table", "Tavolo {n}": "Table {n}",
  "Come vuoi ordinare?": "How would you like to order?",
  "Numero del tavolo": "Table number", "Lo trovi sul segnatavolo o nel QR.": "You'll find it on the table sign or the QR code.",
  "Pronto in circa {min} minuti, lo ritiri al locale.": "Ready in about {min} minutes, collect it at the restaurant.",
  "Ordini dal telefono e paghi con carta: il piatto arriva al tuo tavolo.": "Order from your phone and pay by card: the food comes to your table.",
  "Indica il numero del tavolo (da 1 a {max}).": "Enter your table number (1 to {max}).",
  "(facoltativo)": "(optional)", "Note per la cucina (facoltative)": "Notes for the kitchen (optional)",
  "Il tuo ordine è pronto: lo portiamo al tavolo.": "Your order is ready: we'll bring it to your table.",
  "Categorie": "Categories", "Prossima categoria: {name}": "Next category: {name}",
  "Ordina": "Order", "L'ordine arriva in cucina subito dopo il pagamento.": "Your order goes to the kitchen right after payment.",
  "Ordina, paga online e ritira al locale senza fare coda.": "Order, pay online and collect at the restaurant, no queue.",
  "Te lo portiamo a casa, caldo, all'orario che scegli.": "We bring it to your door, hot, at the time you choose.",
  "Ordina dal telefono con il QR del tavolo: arriva subito in cucina.": "Order from your phone with the table QR code: it goes straight to the kitchen.",
  "Il nostro menu": "Our menu", "{n} piatti in {c} categorie: scegli da dove cominciare.": "{n} dishes in {c} categories: pick where to start.",
  "Perché ordinare da noi": "Why order from us",
  "Piatti preparati al momento": "Dishes prepared to order", "Pagamento sicuro con carta, senza contanti": "Secure card payment, no cash needed", "Ordini seguiti in tempo reale dal telefono": "Follow your order live from your phone",
  // Home page, pagine del sito, installazione
  "Home": "Home", "Chi siamo": "About us", "Menu": "Menu", "Area riservata": "Staff area",
  "Menu del sito": "Site menu", "Orari e contatti": "Opening hours & contact",
  "Installa l'app": "Install the app",
  "Su iPhone: tocca il pulsante Condividi e poi «Aggiungi alla schermata Home».": "On iPhone: tap the Share button, then “Add to Home Screen”.",
  "Il sapore della cucina cinese tradizionale, a casa tua": "The taste of traditional Chinese cuisine, at your home",
  "Scegli dal menu, paga online con carta e ritira al locale oppure fatti portare tutto a domicilio.": "Pick from the menu, pay online by card, then collect at the restaurant or have it delivered to your door.",
  "Ordina ora": "Order now", "Guarda il menu": "See the menu", "Vedi tutto il menu": "See the full menu",
  "Chiama {phone}": "Call {phone}",
  "In questo momento non accettiamo ordini online.": "We are not taking online orders right now.",
  "Come funziona": "How it works",
  "Scegli i piatti": "Choose your dishes", "Sfoglia il menu e aggiungi quello che vuoi al carrello.": "Browse the menu and add what you like to your basket.",
  "Paga con carta": "Pay by card", "Scegli ritiro o consegna, l'orario e paga online in sicurezza.": "Choose pickup or delivery and a time, then pay securely online.",
  "Ritira o ricevi": "Collect or receive", "Segui l'ordine in tempo reale e vieni a ritirarlo o aspetta il fattorino.": "Follow your order live, then come and collect it or wait for the courier.",
  "Nong Jia Le porta in tavola la cucina tradizionale cinese: piatti preparati al momento, dalle specialità in pentola ai classici della casa. Puoi ordinare online e ritirare al locale oppure riceverli comodamente a casa.": "Nong Jia Le brings traditional Chinese cooking to your table: dishes prepared to order, from our hot pot specialities to the house classics. Order online and collect at the restaurant, or have it delivered to your door.",
  "Orari di apertura": "Opening hours", "Chiuso": "Closed", "Dove siamo": "Find us",
  "Consegna a domicilio: {fee} · minimo {min}": "Home delivery: {fee} · minimum {min}",
  "Apri in Mappe": "Open in Maps", "I recapiti saranno disponibili a breve.": "Contact details coming soon.",
  "Hai fame?": "Hungry?",
  "Ordini dal telefono e paghi con carta o alla cassa: il piatto arriva al tuo tavolo.": "Order from your phone and pay by card or at the till: your food comes to your table.",
  "Coperto {price} a persona.": "Cover charge {price} per person.",
  "Scegli il numero del tavolo.": "Choose your table number.",
  "Scegli come ordinate al tavolo.": "Choose how your table is ordering.",
  "Il tavolo {n} è già aperto ({g} persone): questo ordine si aggiunge al conto del tavolo.": "Table {n} is already open ({g} people): this order is added to the table's bill.",
  "Al tavolo {n} ognuno ordina per sé: paghi solo i tuoi piatti e il tuo coperto.": "At table {n} everyone orders for themselves: you only pay for your dishes and your cover charge.",
  "Siete al tavolo {n}: quanti siete?": "You're at table {n}: how many of you are there?",
  "Numero di persone": "Number of people",
  "Una persona in meno": "One person fewer",
  "Una persona in più": "One more person",
  "persone": "people",
  "Come ordinate?": "How are you ordering?",
  "Ordino io per tutto il tavolo": "I'll order for the whole table",
  "Una persona ordina e paga per tutti, coperti compresi.": "One person orders and pays for everyone, cover charges included.",
  "Ognuno ordina per sé": "Everyone orders for themselves",
  "Ognuno scansiona il QR, ordina e paga i suoi piatti e il suo coperto.": "Everyone scans the QR code, orders and pays for their own dishes and cover charge.",
  "Coperto ({n} × {price})": "Cover charge ({n} × {price})",
  "Come paghi?": "How will you pay?",
  "Con carta, ora": "By card, now",
  "Alla cassa": "At the till",
  "L'ordine va subito in cucina; paghi alla cassa prima di uscire.": "Your order goes straight to the kitchen; pay at the till before you leave.",
  "Invia l'ordine · {total} alla cassa": "Send order · {total} at the till",
  "Da pagare alla cassa prima di uscire.": "To be paid at the till before you leave.", "È disponibile una nuova versione dell'app.": "A new version of the app is available.", "Aggiorna": "Update", "Ingrandisci la foto": "Enlarge photo",
  "Apri il menu del sito": "Open site menu", "Chiudi il menu": "Close menu", "Il locale": "The restaurant",
  "Dove siamo e orari": "Find us & opening hours", "Ordina da asporto": "Order takeaway", "Ordina con consegna": "Order delivery", "Ordina al tavolo": "Order at your table",
  "Chiamaci": "Call us", "Cucina cinese tradizionale, come in famiglia": "Traditional Chinese cooking, family style",
  "Ordina da asporto, fatti portare tutto a casa o ordina dal tavolo. Paghi online con carta, in modo sicuro.": "Order takeaway, get it delivered, or order from your table. Pay securely online by card.",
  "Vuoi solo dare un'occhiata?": "Just want a look?", "Le nostre specialità": "Our specialties",
  "Sfoglia il menu a categorie e aggiungi al carrello.": "Browse the menu by category and add to your cart.",
  "Paga online": "Pay online", "Con carta, in modo sicuro. Nessun contante.": "By card, securely. No cash needed.",
  "Al locale, a casa tua o direttamente al tavolo.": "At the restaurant, at your door, or right at your table.",
  "Nong Jia Le (农家乐) è il nome dei ristoranti di campagna cinesi, dove si mangia in famiglia piatti semplici e genuini. Dal maggio 2026 portiamo questa cucina tradizionale a Castronno, in provincia di Varese: ordina online e ritira al locale, fatti portare tutto a casa o mangia comodamente al tavolo.": "Nong Jia Le (农家乐) is the name of Chinese countryside restaurants, where families share simple, genuine dishes. Since May 2026 we have brought this traditional cooking to Castronno, in the province of Varese: order online and pick up at the restaurant, have it delivered, or enjoy it comfortably at your table.",

  "Domenica": "Sunday", "Lunedì": "Monday", "Martedì": "Tuesday", "Mercoledì": "Wednesday", "Giovedì": "Thursday", "Venerdì": "Friday", "Sabato": "Saturday",
  // Home
  "Aggiungi": "Add", "Esaurito": "Sold out",
  "Aggiungi {name}": "Add {name}",
  "Togli una porzione di {name}": "Remove one {name}",
  "Aggiungi una porzione di {name}": "Add one more {name}",
  "Quantità di {name}": "Quantity of {name}",
  "Allergeni: {list}": "Allergens: {list}",
  "Scelto per te": "Our pick", "Scelti per te": "Our picks",
  "Caricamento del menu…": "Loading the menu…",
  "In questo momento non accettiamo ordini online. Puoi comunque consultare il menu": "We are not taking online orders right now. You can still browse the menu",
  " o chiamarci al {phone}": " or call us on {phone}",
  "Ritiro": "Pickup", "Consegna": "Delivery", " e ": " and ", "consegna a domicilio": "home delivery",
  " · pagamento con carta online": " · online card payment",
  "Cerca un piatto…": "Search for a dish…", "Cerca nel menu": "Search the menu", "Categorie del menu": "Menu categories",
  "Nessun piatto trovato per “{q}”.": "No dishes found for “{q}”.",
  "Per informazioni su allergeni e ingredienti chiedi al personale prima di ordinare.": "For information on allergens and ingredients, please ask our staff before ordering.",
  "Vedi ordine ({n})": "View order ({n})",
  // Checkout
  "Il tuo ordine": "Your order", "Chiudi": "Close", "Togli {name}": "Remove {name}",
  "Come vuoi riceverlo?": "How would you like it?",
  "Consegna {fee} · minimo {min}": "Delivery {fee} · minimum {min}",
  "Ritiro presso: {address}": "Pickup at: {address}",
  "Quando?": "When?", "Oggi": "Today", "Domani": "Tomorrow", "Orario": "Time",
  "Carico gli orari…": "Loading times…", "Nessun orario disponibile in questo giorno.": "No times available on this day.",
  "Orario al completo": "Fully booked", "Troppo vicino": "Too soon",
  "Nome e cognome": "Full name", "Telefono": "Phone",
  "Email (facoltativa, per la ricevuta)": "Email (optional, for the receipt)",
  "Indirizzo (via, civico, scala/interno)": "Address (street, number, staircase/flat)", "Città": "City",
  "Note per la cucina o il fattorino (facoltative)": "Notes for the kitchen or the courier (optional)",
  "Ho letto l'": "I have read the ", "informativa privacy": "privacy policy",
  " e acconsento al trattamento dei dati per questo ordine.": " and agree to my data being used for this order.",
  "Prodotti": "Items", "Totale": "Total",
  "Pagamento online con carta": "Online card payment", " (in prova: nessun addebito)": " (test mode: no charge)",
  "Un attimo…": "One moment…", "Paga con carta · {total}": "Pay by card · {total}",
  "Il carrello è vuoto.": "Your basket is empty.",
  "Ordine minimo per la consegna: {min} (mancano {missing}).": "Minimum order for delivery: {min} ({missing} to go).",
  "Scegli l'orario.": "Please choose a time.", "Inserisci il nome.": "Please enter your name.",
  "Inserisci un numero di telefono.": "Please enter a phone number.",
  "Inserisci indirizzo e città di consegna.": "Please enter the delivery address and city.",
  "Accetta l'informativa privacy per continuare.": "Please accept the privacy policy to continue.",
  "Connessione assente. Riprova.": "No connection. Please try again.",
  // Pagamento
  "Pagamento annullato. Puoi riprovare.": "Payment cancelled. You can try again.",
  "Pagamento": "Payment", "Ordine n. {n}": "Order no. {n}",
  "ritiro": "pickup", "consegna": "delivery", "Consegna: {fee}": "Delivery: {fee}", "Totale {total}": "Total {total}",
  "Questo ordine è scaduto o è stato annullato.": "This order has expired or was cancelled.",
  "Torna al menu": "Back to the menu", " per rifarlo.": " to order again.",
  "Pagamento di prova": "Test payment",
  "Nessun dato di carta viene richiesto e nessun importo viene addebitato. Scegli l'esito da simulare.": "No card details are asked for and nothing is charged. Choose the outcome to simulate.",
  "Simula pagamento riuscito": "Simulate successful payment", "Simula carta rifiutata": "Simulate declined card",
  "Vai al pagamento sicuro con carta": "Go to secure card payment", "Errore di connessione.": "Connection error.",
  // Stato ordine
  "Ricevuto": "Received", "In preparazione": "Being prepared", "Pronto": "Ready", "Completato": "Completed",
  "Stato dell'ordine": "Order status",
  "Ordine annullato": "Order cancelled", ": l'importo è stato rimborsato.": ": the amount has been refunded.",
  " Per informazioni chiama il {phone}.": " For information call {phone}.",
  "In attesa del pagamento": "Waiting for payment", "L'ordine arriva in cucina solo dopo il pagamento.": "The order reaches the kitchen only after payment.",
  "Completa il pagamento": "Complete the payment",
  "Pagamento: {status}": "Payment: {status}", " (simulato)": " (simulated)",
  "In attesa": "Pending", "Pagato": "Paid", "Non riuscito": "Failed", "Rimborsato": "Refunded",
  "Consegna a: {address}, {city}": "Delivery to: {address}, {city}", "Note: {notes}": "Notes: {notes}",
  "Questa pagina si aggiorna da sola. Conserva il link per seguire l'ordine.": "This page updates by itself. Keep the link to follow your order.",
  // Privacy
  "Titolare del trattamento:": "Data controller:", "tel. {phone}": "tel. {phone}",
  "Quali dati.": "What data.", "Nome, telefono, email (facoltativa), indirizzo di consegna e note, che inserisci tu al momento dell'ordine.": "Name, phone, email (optional), delivery address and notes, which you enter yourself when ordering.",
  "Perché.": "Why.", "Solo per ricevere, preparare, consegnare e farti seguire il tuo ordine e per assisterti in caso di problemi (base giuridica: esecuzione del contratto).": "Only to receive, prepare and deliver your order, let you follow it, and help you if something goes wrong (legal basis: performance of a contract).",
  "Pagamento.": "Payment.", "Il pagamento avviene con carta tramite il fornitore di pagamenti; il locale non vede né conserva i dati della tua carta.": "Payment is made by card through the payment provider; the restaurant never sees or stores your card details.",
  "Conservazione e comunicazione.": "Retention and sharing.", "I dati non sono usati per pubblicità né ceduti a terzi, salvo i fornitori tecnici necessari al servizio (hosting e pagamenti). Sono conservati per il tempo richiesto dagli obblighi fiscali e di legge.": "Your data is not used for advertising or sold to third parties, apart from the technical providers needed for the service (hosting and payments). It is kept for as long as tax and legal obligations require.",
  "I tuoi diritti.": "Your rights.", "Puoi chiedere accesso, rettifica o cancellazione dei dati e proporre reclamo al Garante per la protezione dei dati personali, contattando il titolare ai recapiti qui sopra.": "You may ask to access, correct or delete your data and lodge a complaint with the Italian data protection authority (Garante), by contacting the controller using the details above.",
  "Questo sito usa solo il salvataggio locale sul tuo dispositivo per ricordare il carrello e i tuoi dati di contatto: nessun cookie di tracciamento o pubblicitario.": "This site only uses local storage on your device to remember your basket and contact details: no tracking or advertising cookies.",
  // Lingua
  "Lingua": "Language",
};

/** Errori del server, per codice. Le parti variabili arrivano in `params`. */
export const EN_ERR: Record<string, (p: Record<string, any>, money: (c: number) => string) => string> = {
  closed: () => "We are not taking online orders right now.",
  pickup_off: () => "Pickup is not available.",
  delivery_off: () => "Delivery is not available.",
  product_missing: () => "A dish in your basket is no longer on the menu. Please refresh.",
  product_unavailable: p => `“${p.name}” is not available at the moment.`,
  min_order: (p, m) => `The minimum order is ${m(p.min)}.`,
  slot_unavailable: () => "That time is no longer available. Please choose another.",
  dinein_off: () => "Ordering from the table is not available right now.",
  table_invalid: p => `This table number does not exist. Tables: ${p.list}.`,
  table_setup: () => "Tell us how many of you there are and how you are ordering.",
  rate_limit: () => "Too many requests. Please try again in a few minutes.",
  invalid_data: () => "Some details are not valid. Please check the form.",
  order_not_found: () => "Order not found.",
  order_expired: () => "This order has expired or was cancelled. Please order again.",
  card_declined: () => "Card declined (simulation). You can try again.",
};

type Ctx = {
  lang: Lang; setLang: (l: Lang) => void;
  t: (key: string, params?: Record<string, string | number>) => string;
  money: (cents: number) => string;
  /** Nome del piatto/categoria nella lingua scelta (se manca la traduzione, italiano). */
  name: (it: string, en?: string | null, zh?: string | null) => string;
  error: (e: unknown) => string;
  day: (date: string, today: string) => string;
  time: (iso: string) => string;
  dateTime: (iso: string) => string;
};
const I18n = createContext<Ctx | null>(null);

const readLang = (): Lang => { try { const l = localStorage.getItem(KEY); return l === "en" || l === "zh" ? l : "it"; } catch { return "it"; } };
const fill = (s: string, p?: Record<string, string | number>) => p ? s.replace(/\{(\w+)\}/g, (_, k) => String(p[k] ?? `{${k}}`)) : s;

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(readLang);
  useEffect(() => { document.documentElement.lang = lang === "zh" ? "zh-CN" : lang; }, [lang]);
  const value = useMemo<Ctx>(() => {
    const locale = lang === "en" ? "en-GB" : lang === "zh" ? "zh-CN" : "it-IT";
    const money = (c: number) => formatEUR(c, lang === "en" ? "en-IE" : lang === "zh" ? "zh-CN" : "it-IT");
    const dict = lang === "en" ? EN : lang === "zh" ? ZH : null;
    const errs = lang === "en" ? EN_ERR : lang === "zh" ? ZH_ERR : null;
    return {
      lang,
      setLang: l => { setLangState(l); try { localStorage.setItem(KEY, l); } catch { /* ignora */ } },
      t: (key, params) => fill(dict?.[key] ?? key, params),
      money,
      name: (it, en, zh) => (lang === "en" && en) || (lang === "zh" && zh) || it,
      error: e => {
        if (e instanceof ApiError && errs && e.code && errs[e.code]) return errs[e.code](e.params ?? {}, money);
        return e instanceof Error ? e.message : String(e);
      },
      day: (date, today) => {
        const word = (it: string) => dict?.[it] ?? it;
        if (date === today) return word("Oggi");
        const d = new Date(date + "T12:00:00Z"); const tm = new Date(today + "T12:00:00Z"); tm.setUTCDate(tm.getUTCDate() + 1);
        if (d.toISOString().slice(0, 10) === tm.toISOString().slice(0, 10)) return word("Domani");
        return new Intl.DateTimeFormat(locale, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(d);
      },
      time: iso => new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome" }).format(new Date(iso)),
      dateTime: iso => new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome" }).format(new Date(iso)),
    };
  }, [lang]);
  return <I18n.Provider value={value}>{children}</I18n.Provider>;
}

export function useI18n() {
  const c = useContext(I18n);
  if (!c) throw new Error("LangProvider mancante");
  return c;
}
