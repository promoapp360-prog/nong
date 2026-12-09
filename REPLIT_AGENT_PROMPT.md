# Prompt per l'Agent di Replit (da incollare all'import)

Importa il repository GitHub `promoapp360-prog/nong`.

**Non riscrivere né rifattorizzare l'app: è completa e testata.** Fai solo questo:

1. Esegui `npm install`.
2. Attiva il database PostgreSQL di Replit (imposta `DATABASE_URL`).
3. Imposta questi Secrets e nessun altro:
   - `SESSION_SECRET`: genera tu una stringa casuale di almeno 32 caratteri.
   - `ADMIN_PASSWORD`: la password per entrare nell'area di gestione (`/admin`). Si entra solo con la password, senza email. Usa esattamente questa: `<INSERISCI-QUI-LA-PASSWORD>` (almeno 12 caratteri). Non scriverla nei file del progetto, nel codice o nei messaggi: solo nei Secrets.
   - `PAYMENTS_MODE=simulated` (non attivare Stripe, non inserire chiavi di pagamento).
4. Esegui `npm run db:push` e poi `npm run seed`.
5. Avvia con `npm run dev` (porta 5000) e conferma che `/api/health` risponde `{ "ok": true }`.
6. Configura il deploy **Autoscale** con i comandi già presenti in `.replit` (build: `npm run build`, run: `npm run start`).

Non modificare il codice, il menu, i prezzi né il file `.replit`. Se qualcosa non parte, descrivimi l'errore prima di cambiare qualsiasi file.
