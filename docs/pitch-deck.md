# VaniKhata: pitch deck text

Each section is one slide. The judges read the text, so every key point is written out.

## 1. VaniKhata: bolo, hisaab ho jaye
A voice-first bookkeeping and GST helper for India's kirana shops. Shopkeepers speak in Hindi, Hinglish or English, and the books keep themselves.

## 2. The problem
- Kirana owners can't keep accurate books while serving customers. Their hands are busy, and typing in English apps is slow and unfamiliar.
- Udhaar (credit) goes into a paper notebook, or nowhere at all. Balances get disputed or forgotten, and money is lost.
- Stock runs out without warning.
- At GST time, the owner hands a bag of bills to a CA, pays for an estimate, and often misses input tax credit.
- This pain comes with every sale, dozens of times a day, and peaks every month at filing time.

## 3. The solution
- Tap the mic and speak the way you already do: "Sharma ji ko do kilo cheeni, udhaar mein."
- VaniKhata turns that into a ledger entry (customer, items, quantity, price, payment mode), reads it back, and saves it after a spoken "haan".
- Ask questions out loud: "Aaj kitna bika?", "Kiska udhaar baaki hai?", "Cheeni kitni bachi?"
- One sentence sends a WhatsApp reminder for unpaid credit.
- GST runs in the background: sales are grouped by rate and HSN, purchases add input credit, and the monthly summary goes to the CA as a CSV.

## 4. Why voice comes first
- The shopkeeper's hands are busy. Speaking takes two seconds and happens at the moment of sale, so records stay accurate.
- There are no menus, forms or English to learn. Code-mixed speech in Devanagari or Roman script just works.
- It matches the existing habit of calling out orders and amounts.
- The screen only confirms what was heard. Without voice, this is just another bookkeeping app that kirana owners abandon.

## 5. Built for real shops (handling failures)
- In noise it says "Thoda shor hai, phir se boliye". Low-confidence entries never auto-save. After two failures a tap panel opens.
- It asks only about the unclear field: "Ramesh Sharma ya Suresh Sharma?", "Aapne 'mada' bola — Maida?", "do kilo ya barah kilo?"
- It understands Hindi number words: dedh, dhai, sawa, paav, "paanch sau", "250 gram".
- Corrections take one breath: "nahi, teen kilo". "Pichla hatao" undoes the last entry.
- Credit sales and amounts over ₹2,000 always need a spoken "haan".

## 6. Who it is for
- **Primary users:** owners and family members running India's roughly 12 million kirana and small retail stores, many in Hindi-speaking cities and towns, who are more comfortable speaking than typing.
- **First segment:** about 1 lakh shops in Hindi-belt cities, then regional languages.
- **Also benefits:** credit customers (clear balances, polite reminders) and local CAs (clean monthly data instead of a bag of bills).

## 7. What it depends on
| Component | Today | If it gets costly or stops working |
|---|---|---|
| Speech-to-text | Browser Web Speech API (free, no key) | The parser is vendor-neutral, so we can switch to Sarvam AI, open-source Whisper, or an on-device Indic model. Typing and tap input keep working meanwhile. |
| Understanding | Our own rule-based Hinglish parser (offline, no LLM cost) | No external dependency. An LLM can be added later only for hard sentences. |
| Text-to-speech | Device voices (free, offline) | Replies are always shown on screen too. |
| Storage | On the device | Cloud sync is planned. Entries are already saved offline first. |
| WhatsApp reminders | `wa.me` links (free) | Message text can be copied and shared any other way. |
| GST | A draft summary only | A human (owner or CA) files. We never submit returns automatically. |

## 8. Launch plan
- **Pilot:** 50 kirana shops in one neighbourhood for 4 weeks, onboarded in person (a 5-minute demo: "just say what you sold").
- **Success targets:** 60% of shops using it daily in week 4; at least 70% of daily sales logged by voice; 90% of entries right on the first try; 15% more udhaar recovered in 30 days.
- **Growth through CAs:** one local CA serves dozens of shops and benefits from clean data, so they refer their clients.
- **Growth through distributors and FMCG salesmen,** who already visit every kirana weekly.
- **Built-in word of mouth:** every WhatsApp reminder carries the VaniKhata name.
- **Next steps:** more regional languages (Marathi, Bengali, Tamil), cloud backup, bill photo capture, and UPI reconciliation.

## 9. Risks and how we handle them
- **Speech errors becoming money errors:** every entry is read back, credit needs a "haan", undo is one sentence away, and the tap fallback is always there.
- **Languages beyond Hindi and Hinglish are not yet proven:** the pilot measures accuracy per language before expanding.
- **Compliance:** VaniKhata prepares a draft only. The owner or CA reviews and files.
