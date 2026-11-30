// VaniKhata parser: turns a Hindi / English / Hinglish utterance — in Devanagari, Roman script, or both —
// into structured intents. Rule-based and offline, so the app works without any API key.

/* ---------- 1. Devanagari → Roman transliteration ---------- */

const VOWELS = { 'अ': 'a', 'आ': 'aa', 'इ': 'i', 'ई': 'ee', 'उ': 'u', 'ऊ': 'oo', 'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au', 'ऋ': 'ri', 'ऑ': 'o' };
const MATRAS = { 'ा': 'aa', 'ि': 'i', 'ी': 'ee', 'ु': 'u', 'ू': 'oo', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ृ': 'ri', 'ॉ': 'o', 'ॅ': 'e' };
const CONS = {
  'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'ङ': 'n', 'च': 'ch', 'छ': 'chh', 'ज': 'j', 'झ': 'jh', 'ञ': 'n',
  'ट': 't', 'ठ': 'th', 'ड': 'd', 'ढ': 'dh', 'ण': 'n', 'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n',
  'प': 'p', 'फ': 'ph', 'ब': 'b', 'भ': 'bh', 'म': 'm', 'य': 'y', 'र': 'r', 'ल': 'l', 'व': 'v',
  'श': 'sh', 'ष': 'sh', 'स': 's', 'ह': 'h',
};
const NUKTA_CONS = { 'क': 'q', 'ख': 'kh', 'ग': 'g', 'ज': 'z', 'ड': 'r', 'ढ': 'dh', 'फ': 'f', 'य': 'y' };
const SIGNS = { 'ं': 'n', 'ँ': 'n', 'ः': 'h' };
const NUKTA = '़', VIRAMA = '्', INH = '\u0001'; // INH marks an inherent (unwritten) "a"
const DEV_DIGITS = '०१२३४५६७८९';

export function transliterate(input) {
  const chars = [...String(input).normalize('NFD')];
  let out = '';
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i];
    if (DEV_DIGITS.includes(c)) { out += DEV_DIGITS.indexOf(c); continue; }
    if (c in CONS) {
      let base = CONS[c];
      if (chars[i + 1] === NUKTA) { base = NUKTA_CONS[c] ?? base; i++; }
      out += base;
      const next = chars[i + 1];
      if (next === VIRAMA) i++;
      else if (next in MATRAS) { out += MATRAS[next]; i++; }
      else out += INH;
      continue;
    }
    if (c in VOWELS) { out += VOWELS[c]; continue; }
    // Anusvara is pronounced "m" before p/ph/b/bh/m: नंबर → nambar, अंबर → ambar, खंभा → khambha.
    if (c === 'ं' && 'पफबभम'.includes(chars[i + 1])) { out += 'm'; continue; }
    if (c in SIGNS) { out += SIGNS[c]; continue; }
    if (c === NUKTA) continue;
    if (c === '।' || c === '॥') { out += ' . '; continue; }
    out += c;
  }
  // Hindi schwa deletion: drop the inherent "a" in V-C_C-V (रखना → rakhna) and at word end (उधार → udhaar).
  return out
    .replace(new RegExp(`([aeiou${INH}][^aeiou${INH}\\s]+)${INH}(?=[^aeiou${INH}\\s]+[aeiou])`, 'g'), '$1')
    .replace(new RegExp(`(\\S\\S)${INH}(?=[\\s.,!?;:'"-]|$)`, 'g'), '$1')
    .replaceAll(INH, 'a');
}

/* ---------- 2. Phonetic keys and fuzzy matching ---------- */

// Collapses spelling variants: cheeni/chini/चीनी → "cini", udhaar/udhar → "udar", theek/thik → "tik".
export function pkey(word) {
  return String(word).toLowerCase().replace(/[^a-z0-9]/g, '')
    .replace(/chh/g, 'c').replace(/ch/g, 'c').replace(/sh/g, 's').replace(/ph/g, 'f')
    .replace(/([bdgjktc])h/g, '$1')
    .replace(/w/g, 'v').replace(/z/g, 'j').replace(/q/g, 'k').replace(/x/g, 'ks')
    .replace(/ee|ii/g, 'i').replace(/oo|ou/g, 'u').replace(/aa/g, 'a')
    .replace(/([a-z])\1+/g, '$1');
}

function lev(a, b) {
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

export function similarity(a, b) {
  const ka = pkey(a), kb = pkey(b);
  if (!ka || !kb) return 0;
  return 1 - lev(ka, kb) / Math.max(ka.length, kb.length);
}

export const ACCEPT = 0.84; // use the match silently
export const MAYBE = 0.5;   // ask "Aapne X bola, Y?"

/* ---------- 3. Vocabulary ---------- */

const K = (words) => new Set(words.map(pkey));
const KMap = (obj) => Object.fromEntries(Object.entries(obj).map(([k, v]) => [pkey(k), v]));

const NUMS = KMap({
  ek: 1, one: 1, do: 2, two: 2, teen: 3, three: 3, char: 4, chaar: 4, four: 4, paanch: 5, panch: 5, five: 5,
  chhe: 6, chhah: 6, six: 6, saat: 7, seven: 7, aath: 8, eight: 8, nau: 9, nine: 9, das: 10, dus: 10, ten: 10,
  gyarah: 11, eleven: 11, barah: 12, twelve: 12, terah: 13, chaudah: 14, pandrah: 15, solah: 16, satrah: 17,
  atharah: 18, unnis: 19, bees: 20, twenty: 20, pachchis: 25, tees: 30, thirty: 30, chalis: 40, forty: 40,
  pachas: 50, fifty: 50, sattar: 70, assi: 80, nabbe: 90,
});
const FRACTIONS = KMap({ dedh: 1.5, dhai: 2.5, adha: 0.5, aadha: 0.5, aadhi: 0.5, half: 0.5, paav: 0.25, pav: 0.25, quarter: 0.25 });
const MULTS = KMap({ sau: 100, so: 100, hundred: 100, hazaar: 1000, hazar: 1000, thousand: 1000, lakh: 100000 });
const PREFIXES = KMap({ sawa: 0.25, saadhe: 0.5, sadhe: 0.5, paune: -0.25 });
const PERCENT = K(['percent', 'pratishat', 'parsent', 'pratisat']);
// Every way "rupees" arrives: typed, English, and Chrome's Devanagari (रुपए → "rupae", रुपये → "rupaye", रुपया → "rupaya").
const CURRENCY = K(['rupae', 'rupaye', 'rupay', 'rupaiye', 'rupaiya', 'rupaya', 'rupiya', 'rupiye', 'rupee', 'rupees', 'ruppe', 'rupe', 'rs', 'inr', 'rupaiyaa', 'taka']);

const UNITS = KMap({
  kilo: { u: 'kg', f: 1 }, kg: { u: 'kg', f: 1 }, kilogram: { u: 'kg', f: 1 }, killo: { u: 'kg', f: 1 },
  gram: { u: 'kg', f: 0.001 }, gm: { u: 'kg', f: 0.001 }, g: { u: 'kg', f: 0.001 }, grams: { u: 'kg', f: 0.001 },
  litre: { u: 'l', f: 1 }, liter: { u: 'l', f: 1 }, litar: { u: 'l', f: 1 }, ltr: { u: 'l', f: 1 }, ml: { u: 'l', f: 0.001 },
  packet: { u: 'piece', f: 1 }, pack: { u: 'piece', f: 1 }, pkt: { u: 'piece', f: 1 }, paket: { u: 'piece', f: 1 },
  piece: { u: 'piece', f: 1 }, pc: { u: 'piece', f: 1 }, pcs: { u: 'piece', f: 1 }, nag: { u: 'piece', f: 1 },
  dabba: { u: 'piece', f: 1 }, bottle: { u: 'piece', f: 1 }, botal: { u: 'piece', f: 1 }, pouch: { u: 'piece', f: 1 },
  dozen: { u: 'piece', f: 12 }, darjan: { u: 'piece', f: 12 },
});

const MARKERS = K(['ko', 'ne', 'ka', 'ki', 'ke', 'se']);
// English sentences put the person before a verb: "Kapil Verma has bought…", "Gupta ji paid 200".
const EN_SUBJECT = K(['has', 'have', 'had', 'took', 'taken', 'takes', 'brought', 'bought', 'buys', 'purchased', 'got', 'gave', 'given', 'paid', 'pays', 'owes', 'wants', 'needs', 'returned']);
const SELF = K(['i', 'we', 'maine', 'humne', 'hamne']);
const EN_BUY = K(['bought', 'purchased']);
const AND = K(['aur', 'and', 'phir', 'fir', 'tatha']);
const HONORIFICS = K(['ji', 'bhai', 'bhaiya', 'bhaiyya', 'didi', 'sahab', 'saab', 'aunty', 'uncle', 'madam', 'bhabhi', 'chacha', 'behen', 'seth']);
const IMPERATIVE = K(['de', 'kar', 'likh', 'bata', 'bhej', 'hata', 'mita', 'chhod', 'rakh', 'jod', 'dal', 'daal']);
const STOP = K([
  'mein', 'me', 'main', 'men', 'de', 'diya', 'dena', 'dijiye', 'dedo', 'karo', 'kar', 'kardo', 'hai', 'hain', 'tha', 'the',
  'aaj', 'abhi', 'bhi', 'to', 'toh', 'wala', 'wali', 'please',
  'is', 'us', 'mahine', 'mahina', 'month', 'hafte', 'din', 'kal', 'kis', 'kiska', 'kiske', 'kiski', 'kaun', 'sab',
  'sabka', 'mera', 'mere', 'apna', 'total', 'pura', 'vani', 'hey', 'ok', 'okay', 'haan', 'nahi', 'gaya', 'gaye', 'gayi',
  'hua', 'hue', 'ho', 'bolo', 'batao', 'kitna', 'kitni', 'kitne', 'kya', 'naya', 'nayi', 'liya', 'liye', 'le', 'lo',
  'karen', 'karein', 'kijiye', 'kariye', 'on', 'of', 'the', 'a', 'to', 'for', 'in', 'please', 'saaman', 'saman',
]);

const MODE_UDHAAR = K(['udhaar', 'udhar', 'udhari', 'credit', 'khata', 'khate', 'khaate', 'likh', 'likho', 'likhdo', 'likhna']);
const MODE_UPI = K(['upi', 'paytm', 'phonepe', 'gpay', 'googlepay', 'online', 'qr', 'scan']);
const MODE_CASH = K(['cash', 'kash', 'nakad', 'nagad', 'nakit', 'naqad', 'khulla']);

const W = {
  undo: K(['undo', 'cancel', 'delete', 'galat', 'galti']),
  remove: K(['hatao', 'hata', 'hatado', 'mitao', 'mita', 'remove']),
  last: K(['pichla', 'pichli', 'pichhla', 'pichhli', 'last', 'aakhri', 'akhri']),
  remind: K(['yaad', 'reminder', 'remind', 'tagada', 'takaza', 'yaadi']),
  message: K(['message', 'msg', 'whatsapp']),
  gst: K(['gst', 'jiesti', 'jisti', 'tax', 'return']),
  buy: K(['kharida', 'kharide', 'kharidi', 'khareeda', 'purchase', 'mangaya', 'mangwaya']),
  goods: K(['maal', 'saman', 'samaan', 'stock', 'supply']),
  arrived: K(['aaya', 'aaye', 'aayi', 'aai', 'aagaya', 'aya']),
  bill: K(['bill', 'invoice', 'pakka', 'gst']),
  noBill: K(['kachcha', 'kaccha', 'bina']),
  left: K(['bacha', 'bachi', 'bache', 'stock', 'stok', 'khatam', 'kam']),
  stock: K(['stock', 'stok', 'stak', 'inventory', 'maal']),
  add: K(['add', 'aid', 'ad', 'jodo', 'jod', 'jodna', 'jodiye', 'jodein', 'dalo', 'daalo', 'daaliye', 'badhao', 'badhaiye', 'badhana', 'bharo', 'chadhao', 'increase', 'plus']),
  price: K(['daam', 'dam', 'price', 'rate', 'bhav', 'keemat', 'mrp']),
  each: K(['dono', 'donon', 'both', 'each', 'har', 'sabko', 'teeno', 'teenon']),
  sales: K(['bika', 'biki', 'bike', 'bikri', 'sale', 'sales', 'kamai', 'galla', 'dhandha', 'dhanda']),
  dues: K(['udhaar', 'udhar', 'udhari', 'baaki', 'baki', 'bakaya', 'dues', 'pending', 'hisaab', 'hisab', 'balance']),
  who: K(['kiska', 'kiske', 'kiski', 'kaun', 'kis', 'sab', 'sabka', 'list', 'sabhi']),
  paid: K(['diye', 'diya', 'die', 'dia', 'jama', 'paid', 'payment', 'chukaya', 'chukaye', 'lautaye', 'lautaya', 'mile', 'mila', 'wapas', 'vapas', 'received']),
  yes: K(['haan', 'han', 'ha', 'haanji', 'ji', 'theek', 'thik', 'sahi', 'ok', 'okay', 'yes', 'yeah', 'bilkul', 'karo', 'kardo', 'bhejo', 'bhej', 'chalega', 'done', 'hanji']),
  no: K(['nahi', 'nahin', 'nai', 'na', 'no', 'nope', 'mat', 'galat', 'ruko', 'cancel']),
  name: K(['naam', 'name', 'spelling']),
  phone: K(['number', 'numbar', 'nambar', 'nanbar', 'namber', 'phone', 'fone', 'mobile', 'mobail', 'contact', 'nambr']),
  rename: K(['badlo', 'badal', 'badla', 'badlna', 'karo', 'kardo', 'sahi', 'change', 'rename', 'theek', 'thik', 'rakho', 'correct', 'update', 'likho']),
  cancel: K(['chhodo', 'chodo', 'rehne', 'cancel', 'band']),
};
const INTENT_WORDS = new Set(Object.values(W).flatMap(s => [...s]));

/* ---------- 4. Tokenising ---------- */

export function normalize(text) {
  return transliterate(text).toLowerCase()
    .replace(/(\d),(\d)/g, '$1$2')
    .replace(/%/g, ' percent ')
    .replace(/₹/g, ' ')
    .replace(/(\d)([a-z])/g, '$1 $2')
    .replace(/([a-z])(\d)/g, '$1 $2');
}

function tokensOf(str) {
  return str.replace(/[^a-z0-9.\s]/g, ' ').replace(/(?<!\d)\.|\.(?!\d)/g, ' ').split(/\s+/).filter(Boolean);
}

// Splits on punctuation and on "aur/and"; a piece only becomes its own intent if it names a new person ("X ko / X ne").
function segments(text) {
  const out = [];
  for (const part of normalize(text).split(/[,;!?|]+|(?<!\d)\.(?!\d)/)) {
    let cur = [];
    for (const t of tokensOf(part)) {
      if (AND.has(pkey(t))) { if (cur.length) out.push(cur); cur = []; } else cur.push(t);
    }
    if (cur.length) out.push(cur);
  }
  const merged = [];
  for (const seg of out) {
    const keys = seg.map(pkey);
    const newPerson = keys.some((k, i) => (k === 'ko' || k === 'ne') && i > 0 && !isBreaker(keys[i - 1], keys, i - 1));
    if (merged.length && !newPerson) merged[merged.length - 1].push(...seg); else merged.push([...seg]);
  }
  return merged;
}

/* ---------- 5. Numbers, units, products, customers ---------- */

const isNumericKey = (k) => /^\d+(\.\d+)?$/.test(k) || k in NUMS || k in FRACTIONS;

// Reads "do sau pachas" → 250, "paanch hazaar" → 5000, "5 sau" → 500, "dedh" → 1.5, "sawa do" → 2.25.
export function readNumber(keys, i) {
  let j = i, total = 0, cur = 0, seen = false, canAdd = true, lastMult = 1, prefix = 0;
  if (keys[j] in PREFIXES) { prefix = PREFIXES[keys[j]]; j++; }
  while (j < keys.length) {
    const k = keys[j];
    const v = /^\d+(\.\d+)?$/.test(k) ? parseFloat(k) : (NUMS[k] ?? FRACTIONS[k]);
    if (v !== undefined && canAdd) { cur += v; seen = true; canAdd = false; j++; continue; }
    if (k in MULTS && seen) {
      const m = MULTS[k];
      if (m >= 1000) { total += (cur || 1) * m; cur = 0; } else cur = (cur || 1) * m;
      lastMult = m; canAdd = true; j++; continue;
    }
    break;
  }
  if (!seen) return prefix ? { value: 1 + prefix, end: j } : null;
  const value = total + cur + prefix * lastMult;
  return { value: Math.round(value * 1000) / 1000, end: j };
}

function isImperativeDo(keys, i) {
  return keys[i] === 'do' && (i === keys.length - 1 || IMPERATIVE.has(keys[i - 1]));
}

function isBreaker(k, keys, i) {
  return STOP.has(k) || MARKERS.has(k) || EN_SUBJECT.has(k) || SELF.has(k) || AND.has(k) || k in UNITS || INTENT_WORDS.has(k) ||
    MODE_UDHAAR.has(k) || MODE_UPI.has(k) || MODE_CASH.has(k) || (isNumericKey(k) && !isImperativeDo(keys, i)) ||
    k in MULTS || k in PREFIXES || PERCENT.has(k) || CURRENCY.has(k);
}

function bestProduct(phrase, products) {
  let best = null;
  for (const p of products) {
    for (const a of [p.name, ...(p.aliases || [])]) {
      const s = similarity(phrase, a.replace(/[\s-]/g, ''));
      if (!best || s > best.score) best = { product: p, score: s };
    }
  }
  return best;
}

function matchProductAt(tokens, keys, i, products, used) {
  let best = null;
  for (let n = 3; n >= 1; n--) {
    if (i + n > tokens.length) continue;
    const span = keys.slice(i, i + n);
    if (span.some((k, x) => used.has(i + x) || (x > 0 && isBreaker(k, keys, i + x)))) continue;
    const m = bestProduct(tokens.slice(i, i + n).join(''), products);
    if (m && (!best || m.score > best.score + 0.02)) best = { ...m, n };
  }
  return best;
}

export function matchProductText(text, products) {
  const toks = tokensOf(normalize(text)).filter(t => !STOP.has(pkey(t)));
  if (!toks.length) return null;
  return matchProductAt(toks, toks.map(pkey), 0, products, new Set()) ?? null;
}

function extractItems(tokens, keys, used, products) {
  const items = [];
  let pend = null;
  for (let i = 0; i < keys.length; i++) {
    if (used.has(i)) continue;
    const k = keys[i];
    if (isImperativeDo(keys, i)) continue;
    const num = readNumber(keys, i);
    if (num && CURRENCY.has(keys[num.end])) { pend = null; i = num.end; continue; } // "28 rupae" is money, not a quantity
    if (num && !PERCENT.has(keys[num.end])) { pend = { value: num.value, unit: null, heard: tokens.slice(i, num.end).join(' ') }; i = num.end - 1; continue; }
    if (k in UNITS) { pend = { value: pend?.value ?? 1, unit: UNITS[k], assumed: !pend }; continue; }
    if (isBreaker(k, keys, i) || HONORIFICS.has(k)) continue;
    const m = matchProductAt(tokens, keys, i, products, used);
    const qtyOf = (p) => {
      if (!pend) return 1;
      if (!pend.unit) return pend.value;
      if (pend.unit.u === p.unit || pend.unit.f === 12) return pend.value * pend.unit.f;
      return pend.unit.u === 'piece' ? pend.value : 1; // "250 gram" of a packet item → one packet
    };
    if (m && m.score >= ACCEPT) {
      items.push({ productId: m.product.id, heard: tokens.slice(i, i + m.n).join(' '), qty: qtyOf(m.product), qtyAssumed: !pend, match: 'ok', score: m.score });
      pend = null; i += m.n - 1; continue;
    }
    if (pend) {
      if (m && m.score >= MAYBE) {
        items.push({ productId: m.product.id, heard: tokens.slice(i, i + m.n).join(' '), qty: qtyOf(m.product), qtyAssumed: false, match: 'maybe', score: m.score });
        i += m.n - 1;
      } else {
        const name = [tokens[i]];
        if (tokens[i + 1] && !isBreaker(keys[i + 1], keys, i + 1)) { name.push(tokens[i + 1]); i++; }
        items.push({ productId: null, heard: name.join(' '), qty: pend.value * (pend.unit?.f === 12 ? 12 : 1), unit: pend.unit?.u ?? 'piece', qtyAssumed: false, match: 'unknown', score: m?.score ?? 0 });
      }
      pend = null;
    }
  }
  return items;
}

// "gupta ji" → "Gupta ji", "rekha didi" → "Rekha didi" (honorifics stay lowercase, as in the seed data).
const titleCase = (ws) => ws.map((w, i) => i > 0 && HONORIFICS.has(pkey(w)) ? w.toLowerCase() : w[0].toUpperCase() + w.slice(1)).join(' ');

// Names heard in Devanagari come out of strict transliteration as "aakaash kumaar".
// Write them the way people spell names in Roman script: "Aakash Kumar", "Didi", "Sharma".
export function prettyWord(w) {
  return w.replace(/(?<=.)aa/g, 'a').replace(/ee$/, 'i').replace(/(?<=.)oo$/, 'u');
}
const nameCase = (ws, fromDevanagari) => titleCase(fromDevanagari ? ws.map(prettyWord) : ws);
const hasDevanagari = (s) => /[ऀ-ॿ]/.test(s);

// Two name words are the same person-word only if they sound close AND start with the same sound:
// "Ramesh"≈"Ramish", but "Verma"≠"Sharma" and "Suresh"≠"Ramesh".
const nameWordMatch = (a, b) => pkey(a)[0] === pkey(b)[0] && similarity(a, b) >= 0.8;
const customerWords = (c) => [...c.name.split(/\s+/), ...(c.aliases || [])].filter(w => !HONORIFICS.has(pkey(w)));

export function resolveCustomer(nameTokens, customers, fromDevanagari = false) {
  if (!nameTokens?.length) return null;
  // Saying a customer's full name exactly ("Gupta ji") picks them, even if another name shares a word ("Sandeep Gupta").
  const said = pkey(nameTokens.join(''));
  const exact = customers.filter(c => pkey(c.name) === said);
  if (exact.length === 1) return { status: 'ok', id: exact[0].id };
  const significant = nameTokens.filter(t => !HONORIFICS.has(pkey(t)));
  const probe = significant.length ? significant : nameTokens;
  let best = 0, hits = [];
  for (const c of customers) {
    const words = customerWords(c);
    const matched = probe.filter(t => words.some(w => nameWordMatch(t, w))).length;
    // Every word that was said must belong to this customer; "Kapil Verma" is not a Sharma.
    const score = matched === probe.length ? matched : 0;
    if (score > best) { best = score; hits = [c]; } else if (score === best && score > 0) hits.push(c);
  }
  if (!best) return { status: 'new', name: nameCase(nameTokens, fromDevanagari) };
  if (hits.length === 1) return { status: 'ok', id: hits[0].id };
  return { status: 'ambiguous', ids: hits.map(c => c.id), heard: nameTokens.join(' ') };
}

// Finds "<name> ko/ne/ka/se"; falls back to any token that sounds like a known customer.
function findName(tokens, keys, markers, customers) {
  for (let i = 1; i < keys.length; i++) {
    if (!markers.has(keys[i])) continue;
    const idx = [];
    for (let j = i - 1; j >= 0 && idx.length < 3; j--) {
      if (isBreaker(keys[j], keys, j) && !HONORIFICS.has(keys[j])) break;
      idx.unshift(j);
    }
    if (idx.length && idx.some(j => !HONORIFICS.has(keys[j]))) return idx;
  }
  if (!customers) return null;
  const idx = [];
  tokens.forEach((t, i) => {
    if (isBreaker(keys[i], keys, i)) return;
    const known = customers.some(c => customerWords(c).some(w => nameWordMatch(t, w) && similarity(t, w) >= ACCEPT));
    if (known && !HONORIFICS.has(keys[i])) { idx.push(i); if (HONORIFICS.has(keys[i + 1])) idx.push(i + 1); }
  });
  return idx.length ? idx : null;
}

// "बादाम और काजू की स्टॉक ऐड करें, दोनों को 10 10 किलो, GST 5%" → add 10 kg each, set GST 5%.
// Quantities pair with products in order ("10 kilo badam aur 5 kilo kaju"), or one quantity applies to all ("dono 10 kilo").
export function parseStockText(text, { products }) {
  const tokens = tokensOf(normalize(text));
  const keys = tokens.map(pkey);
  const items = [], nums = [];
  let rate = null, price = null;
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    if (isImperativeDo(keys, i)) continue;
    const n = readNumber(keys, i);
    if (n) {
      const after = keys[n.end];
      if (PERCENT.has(after)) { rate = n.value; i = n.end; continue; }
      if (W.price.has(keys[i - 1]) || (STOP.has(keys[i - 1]) && W.price.has(keys[i - 2]))) { price = n.value; i = n.end - 1; continue; }
      const unit = UNITS[after] ?? null;
      nums.push({ value: n.value, unit });
      i = unit ? n.end : n.end - 1;
      continue;
    }
    if (isBreaker(k, keys, i) || HONORIFICS.has(k) || W.each.has(k)) continue;
    const m = matchProductAt(tokens, keys, i, products, new Set());
    if (m && m.score >= MAYBE) {
      items.push({ productId: m.product.id, heard: tokens.slice(i, i + m.n).join(' '), match: m.score >= ACCEPT ? 'ok' : 'maybe' });
      i += m.n - 1;
      continue;
    }
    // A new product: a word right before "ka/ki/ke", "stock" or a quantity ("pista ka stock 5 kilo").
    const nk = keys[i + 1];
    if (nk !== undefined && (MARKERS.has(nk) || W.stock.has(nk) || isNumericKey(nk))) items.push({ productId: null, heard: tokens[i], match: 'unknown' });
  }
  for (let j = nums.length - 2; j >= 0; j--) nums[j].unit ??= nums[j + 1].unit; // "10 10 kilo" → both kilo

  const qtyOf = (item, num) => {
    const p = products.find(x => x.id === item.productId);
    const u = num.unit;
    if (!u) return num.value;
    if (u.f === 12 || !p || u.u === p.unit) return num.value * u.f;
    return num.value;
  };
  return {
    type: 'stock',
    rate, price,
    items: items.map((item, idx) => {
      const num = nums.length === 1 ? nums[0] : nums[idx];
      return { ...item, unit: num?.unit?.u ?? null, qty: num ? qtyOf(item, num) : null, qtyMissing: !num };
    }),
  };
}

const isStockAdd = (keys) => keys.some(k => W.stock.has(k)) && keys.some(k => W.add.has(k));

// "Kapil Verma 2 maggi udhaar": no ko/ne, so a name at the very start followed by a quantity is the customer.
function leadingName(tokens, keys, products) {
  const idx = [];
  for (let i = 0; i < keys.length && idx.length < 4; i++) {
    if (HONORIFICS.has(keys[i]) && idx.length) { idx.push(i); continue; }
    if (isBreaker(keys[i], keys, i)) break;
    if (bestProduct(tokens[i], products)?.score >= ACCEPT) return null; // sentence starts with a product
    idx.push(i);
  }
  if (!idx.length || idx.every(j => HONORIFICS.has(keys[j]))) return null;
  const next = keys[idx[idx.length - 1] + 1];
  return next !== undefined && (isNumericKey(next) || next in UNITS) ? idx : null;
}

function firstAmount(keys, from = 0) {
  for (let i = from; i < keys.length; i++) {
    if (isImperativeDo(keys, i)) continue;
    const n = readNumber(keys, i);
    if (!n) continue;
    if (PERCENT.has(keys[n.end]) || keys[n.end] in UNITS) { i = n.end; continue; }
    return n.value;
  }
  return null;
}

function percentRate(keys) {
  for (let i = 0; i < keys.length; i++) {
    const n = readNumber(keys, i);
    if (n && PERCENT.has(keys[n.end])) return n.value;
  }
  return null;
}

function paymentMode(keys) {
  if (keys.some(k => MODE_UDHAAR.has(k))) return 'udhaar';
  if (keys.some(k => MODE_UPI.has(k))) return 'upi';
  if (keys.some(k => MODE_CASH.has(k))) return 'cash';
  return null;
}

/* ---------- 6. Intents ---------- */

// Words that are never part of a person's name in an answer like "Aakash Kumar karo".
const notName = (k) => !HONORIFICS.has(k) &&
  (STOP.has(k) || MARKERS.has(k) || W.rename.has(k) || W.name.has(k) || W.yes.has(k) || W.no.has(k) || AND.has(k));

// "Aakash Kumar ko ek maggi" given as an answer → only the words before "ko/ne/ka" are the name.
function nameTokensOf(text) {
  const toks = tokensOf(normalize(text));
  const cut = toks.findIndex((t, i) => i > 0 && MARKERS.has(pkey(t)));
  return (cut > 0 ? toks.slice(0, cut) : toks).filter(t => !notName(pkey(t)));
}

function parseSegment(tokens, { products, customers }, dev = false) {
  const keys = tokens.map(pkey);
  const has = (set) => keys.some(k => set.has(k));
  const customerAt = (markers) => {
    const idx = findName(tokens, keys, new Set([...markers, ...EN_SUBJECT]), customers) ?? leadingName(tokens, keys, products);
    return idx ? { res: resolveCustomer(idx.map(i => tokens[i]), customers, dev), idx } : { res: null, idx: [] };
  };

  // "Gupta ji ka number 98765 43210 hai" / "Rekha didi ka phone number badlo"
  if (has(W.phone)) {
    const said = tokens.join(' ');
    return { type: 'phone', customer: customerAt(K(['ka', 'ki', 'ke', 'ko'])).res, phone: extractPhone(said), heard: phoneDigits(said) || null };
  }

  // "Aakaash Kumaar ka naam Aakash Kumar karo" / "Gupta ji ka naam sahi karo"
  if (has(W.name) && has(W.rename)) {
    const at = keys.findIndex(k => W.name.has(k));
    const before = tokens.slice(0, at), bkeys = keys.slice(0, at);
    const idx = findName(before, bkeys, K(['ka', 'ki', 'ke']), customers);
    const after = tokens.slice(at + 1).filter((_, i) => !notName(keys[at + 1 + i]));
    return {
      type: 'rename',
      customer: idx ? resolveCustomer(idx.map(i => before[i]), customers, dev) : null,
      newName: after.length ? nameCase(after, dev) : null,
    };
  }

  if (has(W.undo) || (has(W.last) && has(W.remove)) || (has(W.remove) && keys.length <= 3)) return { type: 'undo' };

  if (has(W.remind) || (has(W.message) && has(K(['bhejo', 'bhej', 'send'])))) {
    return { type: 'reminder', customer: customerAt(K(['ko', 'ka', 'ki', 'ke', 'se'])).res };
  }

  // "Maine Amul se maal kharida" / "I bought…" is the shop buying; "Kapil Verma has bought…" is a customer buying.
  const buying = has(W.buy) || (has(W.goods) && has(W.arrived)) || (has(EN_BUY) && has(SELF));
  if (has(W.gst) && !buying) return { type: 'gst' };

  if (buying) {
    const idx = findName(tokens, keys, K(['se']), null);
    return {
      type: 'purchase',
      supplier: idx ? nameCase(idx.map(i => tokens[i]), dev) : null,
      amount: firstAmount(keys),
      gstBill: has(W.bill) && !has(W.noBill),
      rate: percentRate(keys),
    };
  }

  const items = () => extractItems(tokens, keys, new Set(), products);

  if (has(W.left)) {
    const found = items()[0];
    return { type: 'query', what: 'stock', productId: found?.productId ?? null };
  }
  if (has(W.sales)) return { type: 'query', what: 'sales' };

  const { res: customer, idx } = customerAt(K(['ko', 'ne', 'ka', 'ki', 'ke', 'se']));
  const saleItems = extractItems(tokens, keys, new Set(idx), products);
  const amount = firstAmount(keys);

  // "Kapil Verma ne 28 rupae diye": money was given and no product was clearly named → a payment.
  // Only a confidently heard product ("do kilo cheeni de diya") makes it a sale.
  if (has(W.paid) && amount && !saleItems.some(i => i.match === 'ok')) return { type: 'payment', customer, amount };

  if (saleItems.length) {
    const mode = paymentMode(keys);
    return { type: 'sale', customer, items: saleItems, mode: mode ?? 'cash', modeAssumed: !mode };
  }
  if (has(W.dues)) {
    return customer && customer.status !== 'new' && !has(W.who)
      ? { type: 'query', what: 'balance', customer }
      : { type: 'query', what: 'dues' };
  }
  return { type: 'unknown' };
}

export function parse(text, ctx) {
  // Adding stock is read as one sentence: "badam aur kaju … dono 10 10 kilo" must not split on "aur".
  if (isStockAdd(tokensOf(normalize(text)).map(pkey))) return [parseStockText(text, ctx)];
  const segs = segments(text);
  const intents = segs.map(seg => parseSegment(seg, ctx, hasDevanagari(text)));
  const known = intents.filter(i => i.type !== 'unknown');
  return known.length ? known : [{ type: 'unknown' }];
}

/* ---------- 7. Short answers during a conversation ---------- */

export function parseYesNo(text) {
  const keys = tokensOf(normalize(text)).map(pkey);
  const no = keys.some(k => W.no.has(k)), yes = keys.some(k => W.yes.has(k));
  if (no) return 'no';
  if (yes) return 'yes';
  return null;
}

export const isCancel = (text) => tokensOf(normalize(text)).map(pkey).some(k => W.cancel.has(k));

export function readAnswerNumber(text) {
  const keys = tokensOf(normalize(text)).map(pkey);
  for (let i = 0; i < keys.length; i++) {
    const n = readNumber(keys, i);
    if (n) return n.value;
  }
  return null;
}

// Indian mobile number from speech or typing: "98765 43210", "+91 98765-43210",
// or digit by digit "nau aath saat…" / "नौ आठ सात…", including "double five". Returns 10 digits or null.
const DIGIT_WORDS = KMap({
  zero: 0, shunya: 0, sunya: 0, shoony: 0, shoonya: 0, sifar: 0, ek: 1, one: 1, do: 2, two: 2, teen: 3, three: 3, char: 4, chaar: 4, four: 4,
  paanch: 5, panch: 5, five: 5, chhe: 6, chhah: 6, six: 6, saat: 7, seven: 7, aath: 8, eight: 8, nau: 9, nine: 9,
});
const REPEAT = KMap({ double: 2, dabal: 2, triple: 3, tripal: 3 });
// All the digits that were said, in order ("900001", "nau aath…" → "98…").
export function phoneDigits(text) {
  const keys = tokensOf(normalize(text)).map(pkey);
  let digits = '';
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    if (/^\d+$/.test(k)) digits += k;
    else if (k in DIGIT_WORDS) digits += DIGIT_WORDS[k];
    else if (k in REPEAT && keys[i + 1] in DIGIT_WORDS) { digits += String(DIGIT_WORDS[keys[i + 1]]).repeat(REPEAT[k]); i++; }
  }
  return digits.replace(/^(91|0)(?=\d{10}$)/, '');
}

export function extractPhone(text) {
  const digits = phoneDigits(text);
  return /^[6-9]\d{9}$/.test(digits) ? digits : null;
}

// Why a number was rejected, in the shopkeeper's words.
export function phoneProblem(digits) {
  if (!digits) return 'Koi number nahi suna.';
  if (digits.length !== 10) return `${digits} mein ${digits.length} ank hain — mobile number 10 ank ka hota hai.`;
  return `${digits} 6, 7, 8 ya 9 se shuru hona chahiye.`;
}

// A spoken or typed name in an answer ("Aakash Kumar", "naam Aakash Kumar hai") → "Aakash Kumar".
export function nameFromText(text) {
  const toks = nameTokensOf(text);
  if (!toks.length || toks.every(t => HONORIFICS.has(pkey(t)))) return null;
  return nameCase(toks, hasDevanagari(text));
}

export function customerFromText(text, customers) {
  const toks = nameTokensOf(text);
  return toks.length ? resolveCustomer(toks, customers, hasDevanagari(text)) : null;
}

// "nahi, teen kilo" / "UPI se" / "Suresh" — what should change in the pending entry.
export function parseCorrection(text, ctx) {
  const tokens = tokensOf(normalize(text));
  const keys = tokens.map(pkey);
  const items = extractItems(tokens, keys, new Set(), ctx.products).filter(i => i.match === 'ok');
  let qty = null;
  for (let i = 0; i < keys.length; i++) {
    const n = readNumber(keys, i);
    if (n) { const u = UNITS[keys[n.end]]; qty = n.value * (u && u.u === 'kg' ? u.f : 1); break; }
  }
  const named = tokens.filter((t, i) => !isBreaker(keys[i], keys, i) && !W.no.has(keys[i]) && !items.some(it => pkey(it.heard).includes(keys[i])));
  const cust = named.length ? resolveCustomer(named, ctx.customers) : null;
  return { mode: paymentMode(keys), qty, items, customer: cust && cust.status !== 'new' ? cust : null };
}
