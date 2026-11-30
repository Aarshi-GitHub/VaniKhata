# Demo video: script and checklist (under 3 minutes)

Judges weigh **the voice flow** most, then **handling of failures**, then **whether it's buildable and working**. The video should show real speech in, spoken replies out, and the app recovering from mistakes.

## Before you record (10 minutes)

1. **Use Chrome** at `http://localhost:3000` (`docker compose up` or `npm start`). Voice input needs Chrome or Edge on `localhost`.
2. **Reset the data:** scroll down and press **Demo data reset karein**. Do one practice run, then **reset again** right before the real take, so the numbers match this script.
3. **Check the voice:** open **Awaaz settings → ▶ Sunao**. Pick **Google हिन्दी** if it's listed; otherwise Rishi (English India) is fine. Make sure 🔊 isn't muted.
4. **Allow the mic:** click the mic once and accept Chrome's permission prompt, so the popup doesn't appear mid-video.
5. **Optional, for the WhatsApp moment:** in **Khata**, set Rekha didi's number to your own or a teammate's number, with their permission, so WhatsApp opens to a real chat.
6. **Record the app's voice too.** macOS's built-in recorder (⌘⇧5 / QuickTime) does **not** capture system sound, so the app's spoken replies would be missing. Use **Loom**, **OBS**, or **ScreenFlow** with system audio and your mic on. Or play the replies through speakers so your mic picks them up. The app stops listening while it speaks.
7. **Window:** use a narrow Chrome window (about 500 px wide) or Chrome DevTools' phone view, zoomed to 110–125% so the text is readable on YouTube.
8. **Speak naturally,** with short pauses. Tap the mic before each line.

## Shot list

| Time | You say / do | App replies (on screen and spoken) | What it proves |
|---|---|---|---|
| **0:00–0:12** | Voice-over: "12 million kirana shops keep credit in a notebook. VaniKhata lets the shopkeeper just speak." Show the home screen. | | The problem |
| **0:12–0:40** | 🎤 **"Sharma ji ko do kilo cheeni aur ek Parle-G, udhaar mein"** | "Ramesh Sharma ya Suresh Sharma?" | Asks only what's unclear |
| | 🎤 **"Ramesh"** | "Ramesh Sharma, do kilo Cheeni, ek Parle-G — ₹100 udhaar. Sahi hai?" | Reads it back |
| | 🎤 **"Nahi, teen kilo"** | "…teen kilo Cheeni… ₹145 udhaar. Sahi hai?" | One-breath correction |
| | 🎤 **"Haan"** | "Darj. Ramesh Sharma ka kul udhaar ₹385." Chime; Kul udhaar goes up. | Saved, balance updated |
| **0:40–0:50** | 🎤 **"Ek Surf Excel, cash"** | Amber card with a 5-second countdown → "Darj ho gaya." | Small cash sales need no "haan" |
| **0:50–1:00** | 🎤 **"Gupta ji ne 200 rupaye diye"** | "Gupta ji se ₹200 mile. Baaki ₹340." | Payment recorded |
| **1:00–1:15** | 🎤 **"Ramesh Sharma ko 2 kilo mada"** → **"Haan"** | "Aapne 'mada' bola — Maida?" → auto-save | Misheard word handled |
| **1:15–1:40** | 🎤 **"कपिल वर्मा ने एक किलो बादाम लिया"** (say it in Hindi) | "Naya grahak 'Kapil Varma' jodein?" | Hindi speech, new customer |
| | 🎤 **"Haan"** → 🎤 **"98765 43210"** → 🎤 **"Haan"** | Asks for the phone number → "…ek kilo Badam — ₹900 cash. Sahi hai?" → "Darj ho gaya." | Phone captured; over ₹500 asks first |
| **1:40–1:55** | Mumble, or say something off-topic, **twice** (or play some noise) | "Samjha nahi / Thoda shor hai, phir se boliye" → the **tap panel** opens | Noise and failure fallback |
| **1:55–2:10** | 🎤 **"Badam aur kaju ka stock add karo, dono 10 kilo, GST 5%"** → **"Haan"** | "Stock badhayein: Badam +10 kilo, Kaju +10 kilo · GST 5%. Sahi hai?" → "Stock update: Badam ab 14 kilo, Kaju ab 15 kilo." | Stock by voice |
| **2:10–2:25** | 🎤 **"Amul se paanch hazaar ka maal aaya, GST bill hai"** → **"5"** → **"Haan"** | Asks the rate → "…input credit ₹238.1. Sahi hai?" → saved | Purchase and input credit |
| **2:25–2:40** | 🎤 **"Kiska udhaar baaki hai?"**, then 🎤 **"Rekha didi ko yaad dilao"** → **"Haan"** | "Kul udhaar ₹1,495. Sabse zyada: Rekha didi ₹650…" → WhatsApp opens with the reminder | Spoken answers, reminder |
| **2:40–2:52** | 🎤 **"Is mahine ka GST batao"** → **"Haan"** | GST tab: tax by rate, input credit, net payable → CSV downloads | GST summary for the CA |
| **2:52–3:00** | Voice-over: "No typing, no forms. Bolo, hisaab ho jaye." | | Close |

**If you're short on time, cut** the Surf Excel auto-save (0:40) and the "mada" step (1:00). **Never cut** the Sharma correction, the Hindi new customer, the noise fallback, or the GST summary.

## If something goes wrong while recording
- **Chrome mishears:** keep going. A clarifying question or "Phir se boliye" is exactly what the judges want to see.
- **A wrong entry got saved:** say **"Pichla hatao"** → **"Haan"**. Undo is a feature, so it's fine to leave in the video.
- **The app is stuck on a question:** say **"Chhodo"**, or tap **Chhodo**.
- **The numbers no longer match this script:** they only change if you skipped the reset. The flow still works.

## Upload
YouTube, **Unlisted** is fine, 3:00 or shorter. Use a title like *"VaniKhata – voice-first bookkeeping & GST for kirana shops (India Runs on Voice)"*, and put the GitHub link in the description.
