# VaniKhata · वाणीखाता

**Bolo, hisaab ho jaye.** A voice-first bookkeeping and GST helper for kirana shop owners. Speak in Hindi, Hinglish or English, in Devanagari or Roman script. VaniKhata records sales, udhaar (credit), payments, purchases and stock. It answers questions aloud and prepares a draft monthly GST summary for your CA.

Built for the *India Runs on Voice* hackathon.

## Run it

```bash
docker compose up --build
```

Open **http://localhost:3000**. No API keys or `.env` file are needed.

Without Docker (Node 20+):

```bash
npm start      # serves on PORT (default 3000)
npm test       # parser tests
```

Deploy for free on Vercel: import the repo. `vercel.json` serves `public/` as a static site over HTTPS, which Chrome requires for the mic.

> **Voice input needs Chrome or Edge** (desktop or Android). It uses the browser's Web Speech API. Mic access needs `localhost` or HTTPS. In other browsers, or without a mic, use the typed box, the **Try saying** examples, or **Tap se likho**. All of them go through the same flow.

## What you can say

| Say | VaniKhata does |
|---|---|
| *Sharma ji ko do kilo cheeni aur ek Parle-G, udhaar mein* | Asks "Ramesh Sharma ya Suresh Sharma?", reads back the items and total, asks "Sahi hai?", then saves and updates udhaar and stock |
| *Ek Surf Excel, cash* | Cash sales under ₹500 auto-save after 5 seconds, with Save / Badlo / Hatao buttons |
| *Gupta ji ne 200 diye* | Records the payment: "Gupta ji se ₹200 mile. Baaki ₹340." |
| *Amul se paanch hazaar ka maal aaya, GST bill hai* | Asks the GST rate, then records the purchase and input tax credit |
| *Aaj kitna bika? · Kiska udhaar baaki hai? · Cheeni kitni bachi?* | Spoken one-line answers |
| *Badam aur kaju ka stock add karo, dono 10 10 kilo, GST 5%* | Reads back "Badam +10 kilo, Kaju +10 kilo · GST 5%. Sahi hai?", then adds the stock and sets the GST rate. New items ("pista ka stock 5 kilo, daam 1200") are created, and undo works |
| *Rekha didi ko yaad dilao* | Previews a WhatsApp reminder, asks "Bhejoon?", then opens WhatsApp |
| *Is mahine ka GST batao* | Shows output tax by rate, input credit and net payable, then asks "CA ko bhejoon?" and exports a CSV |
| *Pichla hatao / Galat ho gaya* | Confirms, then deletes the last entry |
| *Gupta ji ko ek atta, aur Rekha didi ne 100 diye* | Splits this into two entries and handles each one in turn |
| *Gupta ji ka number 98765 43210 hai* | Saves or changes the phone number. Digit-by-digit ("nau aath saat…") and +91 work too, and the number is checked to be a valid 10-digit mobile. New customers are asked for a number ("baad mein" skips it), and a reminder to someone with no number asks for one. In Khata, tap ✏️ to type it |
| *Aakash Kumar ka naam Akash Kumar karo* | Renames the customer. The old spelling still finds them. You can also tap ✏️ in Khata to type an exact spelling |

## When things go wrong

- **Noise or low confidence:** the app says "Thoda shor hai, phir se boliye". It estimates the noise floor from the mic level meter and also uses recogniser confidence. Low-confidence entries never auto-save.
- **Two failures in a row:** a tap panel opens with customer, number, product and mode buttons, so the shopkeeper can still finish the entry.
- **Unclear quantity:** if the recogniser's alternatives disagree (do / barah), it asks "do kilo ya barah kilo?"
- **Product not recognised:** a close match prompts *"Aapne 'mada' bola — Maida?"*. With no match it asks *"Naya saaman? Daam boliye"* and adds the product.
- **Ambiguous or new customer:** it asks *"Ramesh Sharma ya Suresh Sharma?"*, or *"Naya grahak jodein?"* for a new name. At that prompt you can say or type the corrected spelling, or press **Naam badlo**. Names heard in Devanagari are written the usual way: आकाश कुमार becomes "Aakash Kumar", not "Aakaash Kumaar".
- **Missing details:** the payment mode defaults to cash and is said aloud so it can be corrected. Credit sales always need a customer and a spoken "haan". Amounts over ₹2,000 always need "haan".
- **Corrections in one breath:** "nahi, teen kilo" or "UPI se" changes only that field.
- **Silence:** after 6 seconds the app stops listening and shows "Mic dabake boliye".
- **Offline:** entries are saved on the device and marked "Baad mein sync hoga". You can say "Chhodo" at any time to drop the current entry.

## How it works

```
mic → Web Speech API (hi-IN / en-IN, 3 alternatives)
    → parser.js: Devanagari→Roman transliteration, phonetic keys, fuzzy matching,
                 Hindi/English number words (dedh, dhai, sawa, paav, "5 sau"), units, intents
    → app.js:    conversation state machine (ask only what's unclear → read back → save)
    → store.js:  ledger in localStorage (stock, udhaar, GST by rate & HSN)
    → speechSynthesis: replies in Hindi voice (Devanagari) or Indian-English voice
```

- `public/js/parser.js`: rule-based Hinglish understanding. It works offline and needs no LLM key.
- `public/js/app.js`: voice flows, clarifying questions, auto-save, undo, the tap fallback and rendering.
- `public/js/store.js`: the ledger, today's summary, dues and the GST summary. Prices are GST-inclusive.
- `public/js/voice.js`: speech recognition, the 6-second silence timeout, the noise meter, TTS and the chime.
- `server.js`: a static server with no dependencies, plus `/healthz`.

### Dependencies and what happens if they fail

| Depends on | If it becomes costly or unavailable |
|---|---|
| Browser Web Speech API (free; Chrome sends audio to Google's recogniser) | Typed and tap input keep working. The parser has no vendor tie-in, so recognition can be swapped for Whisper, Sarvam or an on-device model. |
| Browser speechSynthesis (on-device voices) | Replies stay visible on screen. TTS can be muted. |
| WhatsApp `wa.me` links | The message text is shown and can be copied. |

## Notes

- The GST rates in the demo catalogue are illustrative (post-Sept-2025 slabs). The GST output is a **draft** for the owner or CA to review, not a filing.
- Demo customers use placeholder phone numbers.
- Use **Demo data reset karein** at the bottom of the page to restore the seed data.
