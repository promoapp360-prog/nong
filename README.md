# Nong Jia Le · ordini online

Web app per il ristorante cinese **Nong Jia Le**, in **italiano e inglese** (pulsante IT/EN in alto; il menu ha i nomi dei piatti in entrambe le lingue). Il cliente ordina dal telefono con **ritiro** o **consegna a domicilio**, sceglie l'orario e **paga con carta online**. In cucina c'è un'area riservata (solo italiano, accesso con **sola password**) con gli ordini in tempo reale, la stampa della comanda, la gestione del menu (piatti esauriti, prezzi) e le impostazioni (orari, costo consegna, minimo ordine).

## Stato dei pagamenti

| Modalità | Cosa fa |
|---|---|
| `PAYMENTS_MODE=simulated` (**predefinita**) | Pagina di prova con i pulsanti "pagamento riuscito / carta rifiutata". Nessun addebito, nessun dato di carta. Ogni pagina mostra la fascia "MODALITÀ PROVA". |
| `PAYMENTS_MODE=stripe` | Stripe Checkout (pagina di pagamento ospitata da Stripe). L'ordine diventa "pagato" **solo** quando arriva il webhook firmato di Stripe e l'importo coincide con quello calcolato dal server. |

Il codice Stripe è scritto e provato con test automatici (firma del webhook, importi, doppi invii), ma **non è ancora stato collaudato con un vero conto Stripe**: va fatta almeno una prova in modalità test prima di aprire al pubblico (vedi sotto).

### Collegare Stripe (quando la cliente ha il conto)
1. Nel conto Stripe **della cliente**: Sviluppatori → Chiavi API → copia la chiave segreta (`sk_test_…` per provare, poi `sk_live_…`).
2. Sviluppatori → Webhook → aggiungi l'endpoint `https://<dominio-del-sito>/api/stripe/webhook` con gli eventi `checkout.session.completed`, `checkout.session.expired`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`. Copia il "segreto di firma" (`whsec_…`).
3. Nei Secrets di Replit imposta `PAYMENTS_MODE=stripe`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `PUBLIC_BASE_URL` (https, senza slash finale) e riavvia/ripubblica.
4. Prova un ordine con la carta di test `4242 4242 4242 4242` e verifica che compaia "Pagato" in Gestione.
5. Solo dopo passa alle chiavi `live`.

I **rimborsi** di ordini annullati dopo il pagamento si fanno dalla dashboard Stripe (l'app lo segnala con un avviso).

## Cosa va confermato con la cliente prima di aprire al pubblico
Questi valori sono **segnaposto** e si cambiano da *Gestione → Impostazioni*:
- orari di apertura (di partenza: tutti i giorni 11:30–14:30 e 18:30–22:30);
- costo consegna (3,00 €), minimo consegna (15,00 €), zona di consegna;
- telefono e indirizzo del locale (compaiono anche nell'informativa privacy);
- allergeni dei piatti (nessuno è stato assegnato), descrizioni e foto;
- testo dell'informativa privacy (da far rivedere: indicare ragione sociale e P.IVA del titolare).

## Menu
Il menu è stato trascritto dalla pagina pubblica attuale (26 categorie, 161 voci, 6 in evidenza "Scelto per te"). Corretti i refusi evidenti; "Maiale in salsa agrodolce" (presente due volte) è inserito una volta sola; il coperto non è incluso (vale solo al tavolo).

## Come funziona
- Il prezzo di ogni ordine è **ricalcolato dal server**: il browser non può alterare gli importi.
- Fasce orarie ogni 15 minuti con preavviso minimo (ritiro 25 min, consegna 45 min) e limite di 6 ordini per fascia (tutto modificabile).
- Un ordine non pagato libera la fascia dopo 35 minuti e non arriva mai in cucina.
- Un doppio tocco su "Paga" non crea due ordini.

## Comandi
```
npm install        # dipendenze
npm run db:push    # crea/aggiorna le tabelle (serve DATABASE_URL)
npm run seed       # inserisce il menu (it/en) e imposta la password di gestione (ADMIN_PASSWORD)
npm run dev        # sviluppo (porta 5000)
npm run build      # compila client e server in dist/
npm run start      # produzione
npm run check      # controllo dei tipi
npm test           # test automatici
```
`npm run seed` non sovrascrive un menu già presente (quindi le modifiche fatte da Gestione sono al sicuro); aggiorna invece la password di gestione e completa i nomi inglesi mancanti.

## Secrets (Replit → Secrets)
Vedi `.env.example`. Obbligatori: `DATABASE_URL` (impostato da Replit con PostgreSQL), `SESSION_SECRET`, `ADMIN_PASSWORD` (almeno 12 caratteri: è l'unica credenziale per entrare in `/admin`). Per Stripe: vedi sopra.

## Deploy
Replit **Autoscale**: l'app si spegne quando nessuno la usa e non servono processi sempre attivi. Porta `PORT` (5000), host `0.0.0.0`, controllo salute `GET /api/health`. Fuso orario di tutti gli orari: Europe/Rome.

## Struttura
```
client/   interfaccia React + Vite + Tailwind (clienti e area gestione su /admin)
server/   Express, rotte, pagamenti (simulato e Stripe), servizi
shared/   schema Drizzle, validazioni, logica orari e menu
scripts/  seed
tests/    test (database PostgreSQL reale in memoria con PGlite)
```

## Come ordina il cliente
Tre modalità, scelte in alto nella home e nel menu: **Asporto** (ritiro al locale in una fascia oraria), **Consegna** (indirizzo, costo e minimo d'ordine) e **Al tavolo** (numero del tavolo, niente orario: l'ordine arriva in cucina subito dopo il pagamento con carta). Il QR sul tavolo apre `/menu?tavolo=N` con il numero già compilato. Il menu si sfoglia una categoria alla volta (con elenco «Categorie» e ricerca).

## Area riservata
Ordini (filtro asporto/consegna/tavolo, suono, stampa comanda), **Menu** (aggiungere, modificare, eliminare e spostare categorie e piatti, nomi e descrizioni in italiano e inglese, allergeni, «in evidenza», «esaurito»), **Tavoli e QR** (QR stampabili per ogni tavolo) e **Impostazioni** (orari, costi, numero di tavoli, dati del locale, testo «Chi siamo»). Le foto dei piatti non sono ancora gestite.

## Dopo un aggiornamento
Se il database esiste già, eseguire `npm run db:push` (aggiunge la colonna del numero tavolo) e riavviare.

## Pagine del sito
- `/` home: presentazione, scelta asporto/consegna/tavolo, piatti scelti, categorie del menu, **Chi siamo**, orari e contatti (presi dalle Impostazioni), pulsante «Ordina ora».
- `/menu` menu e ordine. `/privacy` informativa. `/admin` area riservata (link «Area riservata» nel footer di ogni pagina).
- **Chi siamo**: il testo si scrive da Admin > Impostazioni (italiano e inglese). Se è vuoto, il sito mostra un testo generico: da sostituire con quello della cliente.

## App installabile (PWA)
Il sito si può installare sul telefono: su Android/Chrome compare il pulsante «Installa l'app» (home e footer), su iPhone si usa Condividi > «Aggiungi alla schermata Home». Funziona solo con il sito pubblicato in HTTPS. File in `client/public/` (`manifest.webmanifest`, `sw.js`, `icons/`). Le icone attuali sono provvisorie (sigla NJ): per cambiarle sostituire i quattro PNG in `client/public/icons/` con il logo della cliente, stessi nomi e dimensioni (192, 512, 512 maskable con margine di sicurezza, 180). Il service worker non salva mai gli ordini né le chiamate `/api`; senza rete mostra l'ultima pagina vista. Quando si cambia l'app, per forzare l'aggiornamento della copia salvata aumentare `VERSION` in `sw.js`.

## Lingue
Il sito clienti è in italiano e inglese. Le traduzioni dei piatti (`shared/menu-en.ts`) vanno fatte controllare dalla cliente, soprattutto per i piatti tipici. I testi dell'interfaccia sono in `client/src/lib/i18n.tsx` e un test impedisce di aggiungere un testo senza la traduzione inglese. Zona di consegna e note dalle Impostazioni restano nella lingua in cui vengono scritte.

## Fase 2 (non inclusa)
Email di conferma al cliente, notifiche WhatsApp, ordine al banco inserito dal personale, foto dei piatti, rimborsi automatici da Stripe, area gestione in inglese, cinese.

## Foto dei piatti

- In **Admin → Menu → Modifica** di ogni piatto: *Carica foto*, *Cambia foto*, *Rimuovi foto* (poi «Salva»). La foto viene ridotta dal browser (lato lungo 1000 px) e salvata nel database, quindi resta anche dopo un nuovo deploy.
- Le prime cinque foto (costine, pollo, granchio, cetrioli, uova centenarie) sono in `client/public/photos/` e si assegnano da sole ai piatti con lo stesso nome al primo avvio; se Gestione le toglie o le cambia non vengono rimesse.
- La tabella `images` si crea da sola all'avvio (non serve `npm run db:push`).
- Nel menu la foto compare in miniatura e si ingrandisce con un tocco; in home le specialità con foto vengono per prime.

## Stampa automatica degli ordini (tablet o PC al banco)

1. Collega al tablet/PC la stampante (meglio una da scontrino 80 mm) e impostala come **predefinita**.
2. Per stampare senza la finestra di conferma, apri Chrome con l'opzione `--kiosk-printing`
   (Windows: tasto destro sul collegamento di Chrome → Proprietà → in fondo a "Destinazione" aggiungi ` --kiosk-printing`).
3. Apri **/admin → Ordini** e tocca **▶ 开始接单 · Avvia ricezione ordini** (una volta, all'apertura).
4. Da quel momento ogni ordine pagato: suono ripetuto + schermata rossa «新订单 NUOVO ORDINE» finché qualcuno tocca **OK 好**, e stampa del ticket.

- Il ticket riporta tipo (自取 ASPORTO / 外送 CONSEGNA / 桌 TAVOLO), orario, quantità e piatti, note, telefono e indirizzo.
- Nome cinese dei piatti: **Admin → Menu → Modifica → Nome in cinese** (se vuoto, si stampa solo il nome italiano).
- Ogni ticket si stampa una sola volta su quel tablet; per ristamparlo c'è il pulsante **🖨 Stampa 打印** sull'ordine.
- Lo schermo resta acceso finché la ricezione è attiva (se il dispositivo lo permette). Usa **un solo** dispositivo in ricezione, altrimenti stampano entrambi.
- Il nuovo campo `name_zh` si aggiunge da solo all'avvio: non serve `npm run db:push`.

## Aggiornamenti dell'app installata

- A ogni `npm run build` il service worker riceve una versione nuova (`scripts/stamp-sw.mjs`).
- Chi ha l'app installata, alla riapertura (o entro un'ora), vede in basso **«È disponibile una nuova versione · Aggiorna»**: un tocco e l'app si ricarica con la versione nuova.
- Nota sull'icona: Android la aggiorna da solo nel giro di qualche giorno; su iPhone l'icona già sulla schermata Home resta quella vecchia finché non si rimuove e si aggiunge di nuovo l'app.

## Lingue: italiano, inglese, cinese

- Il sito ha tre lingue (IT / EN / 中文), scelte dal cliente in alto o nel menu.
- I nomi cinesi di categorie e piatti del menu iniziale sono in `shared/menu-zh.ts` e vengono copiati una sola volta all'avvio sui piatti che non li hanno; poi si correggono da **Admin → Menu** (campo «Nome in cinese»).
- Il **ticket di cucina è tutto in cinese** (自取 / 外送 / N号桌, 取餐时间, quantità e nomi dei piatti, 顾客备注, 电话, 地址). Le note scritte dal cliente restano nella sua lingua.
- Le colonne `name_zh` si aggiungono da sole all'avvio: non serve `npm run db:push`.

## Ordini al tavolo: persone, coperto e cassa

- Tavoli: 1–30 senza 13 e 27 (modificabili in Admin → Impostazioni → Tavoli). Il cliente sceglie il tavolo da un elenco o arriva dal QR.
- Il primo che ordina a un tavolo indica **quanti siete** e **come ordinate**:
  - *Ordino io per tutto il tavolo*: paga tutto, coperti compresi (es. 4 × 2 € = 8 €), una volta sola; i giri successivi non ripagano il coperto.
  - *Ognuno ordina per sé*: ogni telefono paga i suoi piatti e il suo coperto, una volta sola.
- Pagamento: **con carta** oppure **alla cassa** (solo al tavolo). Gli ordini alla cassa vanno subito in cucina con «收银台付款» sul ticket; in Admin → Ordini c'è «💶 Incassato».
- Admin → Tavoli e QR → **Tavoli aperti**: persone, ordini, pagato online, da incassare, «Libera tavolo». Un tavolo si chiude da solo dopo 4 ore.
- Coperto a persona: Admin → Impostazioni (2 €). Asporto e consegna non hanno coperto.
- **Asporto** ritirabile dalle 17:30 fino alla chiusura (Admin → Impostazioni). La consegna segue gli orari di apertura.
- Le nuove tabelle e colonne si creano da sole all'avvio: non serve `npm run db:push`.
