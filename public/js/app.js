// VaniKhata — the conversation loop. Every flow is: hear → parse → ask only what is unclear → read back → save.
import { parse, parseYesNo, isCancel, readAnswerNumber, customerFromText, nameFromText, parseCorrection, parseStockText, extractPhone, phoneDigits, phoneProblem, matchProductText, ACCEPT, MAYBE } from './parser.js';
import { createStore } from './store.js';
import { Voice, chime } from './voice.js';

const $ = (id) => document.getElementById(id);
const store = createStore();
const ctx = () => ({ products: store.products, customers: store.customers });

/* ---------- phrasing: every reply has Roman text (shown) and Devanagari (spoken by a Hindi voice) ---------- */

const fmt = (n) => Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const rs = (n) => `₹${fmt(n)}`;
const rsHi = (n) => `${fmt(n)} रुपये`;
const msg = (text, say = null) => ({ text, say });
const round2 = (n) => Math.round(n * 100) / 100;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const Q_EN = { 0.25: 'paav', 0.5: 'aadha', 1: 'ek', 1.25: 'sawa', 1.5: 'dedh', 2: 'do', 2.5: 'dhai', 3: 'teen', 4: 'chaar', 5: 'paanch', 6: 'chhe', 7: 'saat', 8: 'aath', 9: 'nau', 10: 'das', 12: 'barah' };
const Q_HI = { 0.25: 'पाव', 0.5: 'आधा', 1: 'एक', 1.25: 'सवा', 1.5: 'डेढ़', 2: 'दो', 2.5: 'ढाई', 3: 'तीन', 4: 'चार', 5: 'पाँच', 6: 'छह', 7: 'सात', 8: 'आठ', 9: 'नौ', 10: 'दस', 12: 'बारह' };
const U_EN = { kg: 'kilo', l: 'litre', piece: '' };
const U_HI = { kg: 'किलो', l: 'लीटर', piece: '' };
const MODE_EN = { cash: 'cash', upi: 'UPI', udhaar: 'udhaar' };
const MODE_HI = { cash: 'कैश', upi: 'यूपीआई', udhaar: 'उधार' };
const qtyEn = (q, p) => [Q_EN[q] ?? fmt(q), U_EN[p.unit]].filter(Boolean).join(' ');
const itemEn = (q, p) => `${qtyEn(q, p)} ${p.name}`;
const itemHi = (q, p) => [Q_HI[q] ?? fmt(q), U_HI[p.unit], p.hi].filter(Boolean).join(' ');
const custHi = (c) => c.hi || c.name;
const balEn = (c) => c.balance >= 0 ? `Baaki ${rs(c.balance)}` : `Advance ${rs(-c.balance)}`;
const balHi = (c) => c.balance >= 0 ? `बाकी ${rsHi(c.balance)}` : `एडवांस ${rsHi(-c.balance)}`;

const YESNO = [{ label: 'Haan ✓', value: 'haan' }, { label: 'Nahi ✗', value: 'nahi' }];
const T = {
  noise: msg('Thoda shor hai, phir se boliye.', 'थोड़ा शोर है, फिर से बोलिए।'),
  again: msg('Samjha nahi, phir se boliye.', 'समझा नहीं, फिर से बोलिए।'),
  useTap: msg('Samajh nahi aaya. Neeche buttons se bhi likh sakte hain.', 'समझ नहीं आया। नीचे बटन से भी लिख सकते हैं।'),
  dropped: msg('Theek hai, chhod diya.', 'ठीक है, छोड़ दिया।'),
  removed: msg('Hata diya.', 'हटा दिया।'),
  ok: msg('Theek hai.', 'ठीक है।'),
};

/* ---------- conversation state ---------- */

let awaiting = null;   // { handler } — the next utterance answers this question
let autoSave = null;   // { d, timer } — small cash sale saving itself in 5 s
let queue = [];        // intents waiting their turn (one sentence can hold two)
let failCount = 0;
let lastInputVoice = false;

const voice = new Voice({
  canvas: $('wave'),
  onResult: (alts, meta) => onInput(alts, meta),
  onInterim: (t) => { $('heard').textContent = `“${t}…”`; },
  onState: (s) => {
    $('mic').classList.toggle('on', s === 'listening');
    $('status').textContent = s === 'listening' ? 'Sun rahi hoon… बोलिए' : 'Mic dabake boliye · माइक दबाकर बोलिए';
  },
  onError: (e) => {
    if (e === 'silence') { $('status').textContent = 'Kuch suna nahi — mic dabake boliye'; return; }
    const m = {
      denied: msg('Mic ki permission nahi mili. Browser mein mic allow karein, ya neeche likhiye.'),
      network: msg('Voice ke liye internet chahiye. Abhi likh kar ya tap karke entry karein.'),
      nomic: msg('Mic nahi mila. Neeche likh kar entry karein.'),
      unsupported: msg('Is browser mein voice nahi chalti — Chrome kholiye, ya neeche likhiye.'),
    }[e] ?? msg(`Mic error: ${e}`);
    showReply(m.text, 'warn');
    showFallback();
  },
});

const lang = () => $('lang').value;

async function say(m, { listen = false, kind = 'info' } = {}) {
  showReply(m.text, kind);
  await voice.speak(m);
  if (listen && lastInputVoice && voice.supported && (awaiting || autoSave)) voice.start(lang());
}

const finish = (m, kind = 'info') => say(m, { kind }).then(next);

function ask(m, handler, choices = []) {
  awaiting = { handler };
  renderChoices([...choices, { label: 'Chhodo', value: 'chhodo', ghost: true }]);
  say(m, { listen: true, kind: 'ask' });
}

function next() {
  if (awaiting || autoSave || !queue.length) return;
  const it = queue.shift();
  ({ sale: handleSale, payment: handlePayment, purchase: handlePurchase, query: handleQuery,
    reminder: handleReminder, gst: handleGst, undo: handleUndo, rename: handleRename, stock: handleStock, phone: handlePhone })[it.type]?.(it);
}

/* ---------- input ---------- */

function onInput(alts, meta = {}) {
  const text = alts[0]?.transcript?.trim();
  if (!text) return;
  $('heard').textContent = `“${text}”`;

  if (autoSave) {
    const intent = parse(text, ctx())[0];
    if (isCancel(text) || intent.type === 'undo') { cancelAuto(); clearPending(); return finish(T.removed); }
    const yn = parseYesNo(text);
    if (yn === 'no') { const d = cancelAuto(); return askCorrection(d); }
    if (yn === 'yes') return commitAuto();
    commitAuto(true);
  }

  if (awaiting) {
    const a = awaiting;
    awaiting = null;
    renderChoices([]);
    if (isCancel(text)) { queue = []; clearPending(); return finish(T.dropped); }
    return a.handler(text, alts);
  }

  const intents = parse(text, ctx());
  if (intents[0].type === 'unknown') return failed(meta, alts[0].confidence);
  failCount = 0;
  const lowConf = Boolean(meta.noisy) || (alts[0].confidence > 0 && alts[0].confidence < 0.6);
  const altIntents = alts[1] ? parse(alts[1].transcript, ctx()) : [];
  intents.forEach((it, i) => { it.raw = text; it.lowConf = lowConf; markQtyConflict(it, altIntents[i]); });
  queue.push(...intents);
  next();
}

// Recogniser alternatives that disagree on a quantity ("do" vs "barah") → ask instead of guessing.
function markQtyConflict(it, alt) {
  if (it.type !== 'sale' || alt?.type !== 'sale') return;
  for (const item of it.items) {
    const other = alt.items.find(x => x.productId && x.productId === item.productId);
    if (other && other.qty !== item.qty && !item.qtyAssumed && !other.qtyAssumed) item.qtyConflict = [item.qty, other.qty];
  }
}

function failed(meta, conf) {
  failCount++;
  if (failCount >= 2) { showFallback(); return say(T.useTap, { kind: 'warn' }); }
  const noisy = meta.noisy || (conf > 0 && conf < 0.6);
  say(noisy ? T.noise : T.again, { kind: 'warn' }).then(() => { if (lastInputVoice && voice.supported) voice.start(lang()); });
}

/* ---------- shared step: who is this about? ---------- */

function needCustomer(res, done, opts = {}) {
  const { required = false, allowNew = true } = opts;
  if (!res) {
    if (!required) return done(null);
    return ask(msg('Kiske khate mein? Naam boliye.', 'किसके खाते में? नाम बोलिए।'),
      t => needCustomer(customerFromText(t, store.customers), done, opts), customerChoices());
  }
  if (res.status === 'ok') return done(store.customer(res.id));
  if (res.status === 'ambiguous') {
    const list = res.ids.map(id => store.customer(id));
    return ask(msg(`${list.map(c => c.name).join(' ya ')}?`, `${list.map(custHi).join(' या ')}?`), t => {
      const r = customerFromText(t, list);
      if (r?.status === 'ok') return done(store.customer(r.id));
      say(msg('Naam phir se boliye.', 'नाम फिर से बोलिए।')).then(() => needCustomer(res, done, opts));
    }, list.map(c => ({ label: c.name, value: c.name })));
  }
  if (!allowNew) {
    return say(msg(`"${res.name}" khate mein nahi mila.`, `${res.name} खाते में नहीं मिला।`), { kind: 'warn' })
      .then(() => needCustomer(null, done, { ...opts, required: true }));
  }
  ask(msg(`Naya grahak "${res.name}" jodein? Spelling galat ho to sahi naam boliye ya likhiye.`, `नया ग्राहक ${res.name} जोड़ें?`), t => {
    const yn = parseYesNo(t);
    const corrected = nameFromText(t);
    // A name in the answer is the corrected spelling: "Aakash Kumar", "nahi, Aakash Kumar" → ask again with it.
    if (corrected) return needCustomer({ ...res, name: corrected }, done, opts);
    if (yn === 'yes') {
      const c = store.addCustomer(res.name);
      render();
      if (opts.skipPhone) return done(c); // the number is being set by this same command
      // Ask once for the number (needed for WhatsApp reminders); "baad mein" skips it.
      return askPhone(c, (p) => { if (p) { store.setPhone(c.id, p); render(); } done(c); }, { skippable: true });
    }
    if (yn === 'no') return required ? needCustomer(null, done, opts) : done(null);
    askName(res.name, (name) => needCustomer({ ...res, name }, done, opts)); // "naam badlo"
  }, [...YESNO, { label: 'Naam badlo', value: 'naam badlo' }]);
}

// Asks for a name by voice or typing. Typing keeps the exact spelling the shopkeeper wants.
function askName(current, done) {
  setTypedHint(`Sahi naam likhiye — jaise ${current}`);
  ask(msg('Sahi naam boliye, ya neeche likhiye.', 'सही नाम बोलिए, या नीचे लिखिए।'), t => {
    setTypedHint();
    const name = nameFromText(t);
    if (!name) return say(msg('Naam samjha nahi.', 'नाम समझा नहीं।'), { kind: 'warn' }).then(() => askName(current, done));
    done(name);
  });
  $('typed-input').focus();
}

function setTypedHint(text) {
  $('typed-input').placeholder = text ?? 'Ya yahan likhiye… jaise: Gupta ji ne 200 diye';
}

/* ---------- phone numbers ---------- */

const fmtPhone = (p) => p ? `${p.slice(0, 5)} ${p.slice(5)}` : '';
const SKIP = /\b(baad|skip|later|nahi|nahin|no)\b|बाद|नहीं/i;

function askPhone(c, done, { skippable = false, problem = '' } = {}) {
  setTypedHint('10 ank ka mobile number, jaise 98765 43210');
  const why = problem ? `${problem} ` : '';
  ask(msg(`${why}${c.name} ka phone number boliye ya likhiye.${skippable ? ' Ya "baad mein".' : ''}`,
    `${problem ? 'नंबर दस अंकों का होना चाहिए। ' : ''}${custHi(c)} का फ़ोन नंबर बोलिए।`), t => {
    setTypedHint();
    const p = extractPhone(t);
    if (p) return done(p);
    if (skippable && SKIP.test(t)) return done(null);
    askPhone(c, done, { skippable, problem: phoneProblem(phoneDigits(t)) });
  }, skippable ? [{ label: 'Baad mein', value: 'baad mein' }] : []);
  $('typed-input').focus();
}

function handlePhone(d) {
  needCustomer(d.customer, (c) => {
    const save = (p) => {
      const old = c.phone;
      store.setPhone(c.id, p);
      render();
      finish(msg(`${c.name} ka number ${old ? 'badal diya' : 'save ho gaya'}: ${fmtPhone(p)}.`, `${custHi(c)} का नंबर सेव हो गया।`), 'ok');
    };
    if (d.phone) return save(d.phone);
    // "…ka number 900001 hai": say exactly what was wrong, then ask again.
    askPhone(c, save, { problem: d.heard ? phoneProblem(d.heard) : '' });
  }, { required: true, skipPhone: true });
}

function handleRename(d) {
  needCustomer(d.customer, (c) => {
    const apply = (name) => {
      const old = c.name;
      store.renameCustomer(c.id, name);
      render();
      finish(msg(`Naam badal diya: ${old} → ${name}.`, `नाम बदल दिया: ${name}।`), 'ok');
    };
    d.newName ? apply(d.newName) : askName(c.name, apply);
  }, { required: true, allowNew: false });
}

/* ---------- sale ---------- */

function handleSale(d) {
  needCustomer(d.customer, (c) => { d.cust = c; resolveItems(d); }, { required: d.mode === 'udhaar' });
}

function resolveItems(d) {
  const maybe = d.items.find(i => i.match === 'maybe');
  if (maybe) {
    const p = store.product(maybe.productId);
    return ask(msg(`Aapne "${maybe.heard}" bola — ${p.name}?`, `आपने ${maybe.heard} बोला, ${p.hi}?`), t => {
      if (parseYesNo(t) === 'yes') { maybe.match = 'ok'; return resolveItems(d); }
      const m = matchProductText(t, store.products);
      if (m && m.score >= ACCEPT) { Object.assign(maybe, { productId: m.product.id, match: 'ok' }); return resolveItems(d); }
      ask(msg('Saaman ka naam phir boliye.', 'सामान का नाम फिर बोलिए।'), t2 => {
        const m2 = matchProductText(t2, store.products);
        if (m2 && m2.score >= MAYBE) Object.assign(maybe, { productId: m2.product.id, match: 'ok' });
        else Object.assign(maybe, { productId: null, match: 'unknown', heard: t2 });
        resolveItems(d);
      }, productChoices());
    }, YESNO);
  }

  const unk = d.items.find(i => i.match === 'unknown');
  if (unk) {
    return ask(msg(`Naya saaman "${unk.heard}"? Ek ka daam boliye.`, `नया सामान ${unk.heard}? एक का दाम बोलिए।`), t => {
      const price = readAnswerNumber(t);
      if (!price) {
        d.items = d.items.filter(i => i !== unk);
        return say(msg(`"${unk.heard}" hata diya.`, `${unk.heard} हटा दिया।`)).then(() => resolveItems(d));
      }
      const p = store.addProduct(unk.heard, price);
      Object.assign(unk, { productId: p.id, match: 'ok' });
      render();
      resolveItems(d);
    }, [{ label: 'Nahi, hatao', value: 'nahi' }]);
  }

  const c = d.items.find(i => i.qtyConflict);
  if (c) {
    const p = store.product(c.productId);
    const [a, b] = c.qtyConflict;
    return ask(msg(`${qtyEn(a, p)} ya ${qtyEn(b, p)}?`, `${Q_HI[a] ?? a} ${U_HI[p.unit]} या ${Q_HI[b] ?? b} ${U_HI[p.unit]}?`), t => {
      const n = readAnswerNumber(t);
      c.qty = n === b ? b : n ?? a;
      delete c.qtyConflict;
      resolveItems(d);
    }, [a, b].map(q => ({ label: `${fmt(q)} ${U_EN[p.unit]}`, value: String(q) })));
  }

  if (!d.items.length) return finish(msg('Koi saaman darj nahi hua.', 'कोई सामान दर्ज नहीं हुआ।'), 'warn');
  confirmSale(d);
}

function confirmSale(d) {
  if (d.mode === 'udhaar' && !d.cust) return needCustomer(null, (c) => { d.cust = c; confirmSale(d); }, { required: true });
  d.lines = store.priceItems(d.items);
  d.total = round2(d.lines.reduce((s, l) => s + l.amount, 0));
  const lines = d.lines.map(l => [l.qty, store.product(l.productId)]);
  const text = `${d.cust ? d.cust.name + ', ' : ''}${lines.map(([q, p]) => itemEn(q, p)).join(', ')} — ${rs(d.total)} ${MODE_EN[d.mode]}.`;
  const hi = `${d.cust ? custHi(d.cust) + ', ' : ''}${lines.map(([q, p]) => itemHi(q, p)).join(', ')}, ${rsHi(d.total)} ${MODE_HI[d.mode]}।`;

  const quick = d.mode !== 'udhaar' && d.total < 500 && !d.lowConf;
  renderPending(d, quick);
  if (quick) {
    autoSave = { d, timer: setTimeout(() => commitAuto(), 5000) };
    return say(msg(`${text} 5 second mein save.`, `${hi} सेव हो रहा है।`), { kind: 'ask' });
  }
  ask(msg(`${text} Sahi hai?`, `${hi} सही है?`), t => {
    const yn = parseYesNo(t);
    if (yn === 'yes') return saveSale(d);
    if (applyCorrection(d, t)) return confirmSale(d);
    askCorrection(d);
  }, [...YESNO]);
}

function applyCorrection(d, text) {
  const c = parseCorrection(text, ctx());
  let changed = false;
  if (c.mode && c.mode !== d.mode) { d.mode = c.mode; changed = true; }
  if (c.customer?.status === 'ok') { d.cust = store.customer(c.customer.id); changed = true; }
  if (c.items.length) {
    for (const it of c.items) {
      const existing = d.items.find(x => x.productId === it.productId);
      if (existing) existing.qty = it.qtyAssumed && c.qty == null ? existing.qty : it.qty;
      else d.items.push(it);
    }
    changed = true;
  } else if (c.qty != null && d.items.length) {
    d.items[0].qty = c.qty;
    changed = true;
  }
  return changed;
}

function askCorrection(d) {
  ask(msg('Kya badlein? Jaise "teen kilo" ya "UPI".', 'क्या बदलें?'), t => {
    if (applyCorrection(d, t)) return confirmSale(d);
    say(msg('Samjha nahi.', 'समझा नहीं।'), { kind: 'warn' }).then(() => askCorrection(d));
  }, [{ label: 'Cash', value: 'cash' }, { label: 'UPI', value: 'upi' }, { label: 'Udhaar', value: 'udhaar' }]);
}

function saveSale(d) {
  store.addTxn({ type: 'sale', customerId: d.cust?.id ?? null, customerName: d.cust?.name ?? null, items: d.lines, total: d.total, mode: d.mode, transcript: d.raw });
  clearPending(); chime(); render();
  let text = 'Darj ho gaya.', hi = 'दर्ज हो गया।';
  if (d.mode === 'udhaar' && d.cust) { text = `Darj. ${d.cust.name} ka kul udhaar ${rs(d.cust.balance)}.`; hi = `दर्ज। ${custHi(d.cust)} का कुल उधार ${rsHi(d.cust.balance)}।`; }
  for (const l of d.lines) {
    const p = store.product(l.productId);
    if (p.stock < 2) { text += ` ${p.name} khatam hone wali hai.`; hi += ` ${p.hi} ख़त्म होने वाली है।`; }
  }
  finish(msg(text, hi), 'ok');
}

function commitAuto(silent = false) {
  if (!autoSave) return;
  clearTimeout(autoSave.timer);
  const { d } = autoSave;
  autoSave = null;
  if (silent) {
    store.addTxn({ type: 'sale', customerId: d.cust?.id ?? null, customerName: d.cust?.name ?? null, items: d.lines, total: d.total, mode: d.mode, transcript: d.raw });
    clearPending(); chime(); render();
    return;
  }
  saveSale(d);
}

function cancelAuto() {
  if (!autoSave) return null;
  clearTimeout(autoSave.timer);
  const { d } = autoSave;
  autoSave = null;
  return d;
}

/* ---------- payment, purchase ---------- */

function handlePayment(d) {
  needCustomer(d.customer, (c) => {
    const save = (amount) => {
      store.addTxn({ type: 'payment', customerId: c.id, customerName: c.name, total: amount, transcript: d.raw });
      chime(); render();
      finish(msg(`${c.name} se ${rs(amount)} mile. ${balEn(c)}.`, `${custHi(c)} से ${rsHi(amount)} मिले। ${balHi(c)}।`), 'ok');
    };
    const go = (amount) => {
      if (amount <= 2000 && !d.lowConf) return save(amount);
      ask(msg(`${c.name} se ${rs(amount)} mile — sahi hai?`, `${custHi(c)} से ${rsHi(amount)} मिले, सही है?`),
        t => parseYesNo(t) === 'yes' ? save(amount) : askAmount(), YESNO);
    };
    const askAmount = () => ask(msg('Kitne rupaye mile?', 'कितने रुपये मिले?'), t => { const n = readAnswerNumber(t); n ? go(n) : askAmount(); });
    d.amount ? go(d.amount) : askAmount();
  }, { required: true, allowNew: false });
}

function handlePurchase(d) {
  const supplier = d.supplier || 'Supplier';
  const withRate = (amount, rate) => {
    const inputTax = d.gstBill ? round2(amount - amount / (1 + rate / 100)) : 0;
    const text = `${supplier} se ${rs(amount)} ka maal${d.gstBill ? `, GST ${rate}%, input credit ${rs(inputTax)}` : ', bina GST bill'}.`;
    const hi = `${supplier} से ${rsHi(amount)} का माल${d.gstBill ? `, इनपुट क्रेडिट ${rsHi(inputTax)}` : ''}।`;
    const save = () => {
      store.addTxn({ type: 'purchase', supplier, total: amount, gstBill: d.gstBill, rate: d.gstBill ? rate : null, inputTax, transcript: d.raw });
      chime(); render();
      finish(msg(`Kharid darj: ${text}`, `ख़रीद दर्ज। ${hi}`), 'ok');
    };
    if (amount <= 2000 && !d.lowConf) return save();
    ask(msg(`${text} Sahi hai?`, `${hi} सही है?`), t => parseYesNo(t) === 'yes' ? save() : finish(msg('Theek hai, phir se boliye.', 'ठीक है, फिर से बोलिए।')), YESNO);
  };
  const withAmount = (amount) => {
    if (!d.gstBill) return withRate(amount, 0);
    if (d.rate != null) return withRate(amount, d.rate);
    ask(msg('Bill par GST kitne percent? 5, 18 ya 40?', 'बिल पर जीएसटी कितने प्रतिशत? पाँच, अठारह या चालीस?'),
      t => withRate(amount, readAnswerNumber(t) ?? 5), [0, 5, 18, 40].map(r => ({ label: `${r}%`, value: String(r) })));
  };
  if (d.amount) return withAmount(d.amount);
  ask(msg('Kitne ka maal aaya?', 'कितने का माल आया?'), t => { const n = readAnswerNumber(t); n ? withAmount(n) : finish(T.again, 'warn'); });
}

/* ---------- adding stock ---------- */

const unitEn = (p) => U_EN[p.unit] || 'pc';

function handleStock(d) {
  showTab('stock');
  const maybe = d.items.find(i => i.match === 'maybe');
  if (maybe) {
    const p = store.product(maybe.productId);
    return ask(msg(`Aapne "${maybe.heard}" bola — ${p.name}?`, `आपने ${maybe.heard} बोला, ${p.hi}?`), t => {
      if (parseYesNo(t) === 'yes') maybe.match = 'ok';
      else Object.assign(maybe, { productId: null, match: 'unknown' });
      handleStock(d);
    }, YESNO);
  }

  const unk = d.items.find(i => i.match === 'unknown');
  if (unk) {
    const create = (price) => {
      const p = store.addProduct(nameFromText(unk.heard) ?? unk.heard, price, unk.unit ?? 'piece', d.rate ?? 5);
      Object.assign(unk, { productId: p.id, match: 'ok' });
      render();
      handleStock(d);
    };
    // "pista ka stock 5 kilo, daam 1200" — the price was already said for a single new item.
    if (d.price != null && d.items.length === 1) { const price = d.price; d.price = null; return create(price); }
    const per = unk.unit === 'kg' ? 'ek kilo' : unk.unit === 'l' ? 'ek litre' : 'ek';
    return ask(msg(`Naya saaman "${unk.heard}"? ${per} ka daam boliye.`, `नया सामान ${unk.heard}? दाम बोलिए।`), t => {
      const price = readAnswerNumber(t);
      if (!price) {
        d.items = d.items.filter(i => i !== unk);
        return say(msg(`"${unk.heard}" hata diya.`, `${unk.heard} हटा दिया।`)).then(() => handleStock(d));
      }
      create(price);
    }, [{ label: 'Nahi, hatao', value: 'nahi' }]);
  }

  if (!d.items.length) {
    return ask(msg('Kis saaman ka stock? Jaise "badam 10 kilo".', 'किस सामान का स्टॉक? नाम और मात्रा बोलिए।'), t => {
      const more = parseStockText(t, ctx());
      if (!more.items.length) return finish(msg('Saaman samajh nahi aaya.', 'सामान समझ नहीं आया।'), 'warn');
      handleStock({ ...d, items: more.items, rate: d.rate ?? more.rate, price: d.price ?? more.price });
    }, productChoices());
  }

  const missing = d.items.find(i => i.qtyMissing);
  if (missing) {
    const p = store.product(missing.productId);
    return ask(msg(`${p.name} kitna aaya? (${unitEn(p)})`, `${p.hi} कितना आया?`), t => {
      const n = readAnswerNumber(t);
      if (n) { missing.qty = n; missing.qtyMissing = false; }
      else return say(T.again, { kind: 'warn' }).then(() => handleStock(d));
      handleStock(d);
    });
  }

  const ps = d.items.map(i => [i, store.product(i.productId)]);
  const extra = [d.rate != null && `GST ${d.rate}%`, d.price != null && `daam ${rs(d.price)}`].filter(Boolean).join(', ');
  const text = `Stock badhayein: ${ps.map(([i, p]) => `${p.name} +${fmt(i.qty)} ${unitEn(p)}`).join(', ')}${extra ? ` · ${extra}` : ''}.`;
  const hi = `स्टॉक बढ़ाएँ: ${ps.map(([i, p]) => `${p.hi} ${fmt(i.qty)} ${U_HI[p.unit] || 'पीस'}`).join(', ')}${d.rate != null ? `, जीएसटी ${d.rate} प्रतिशत` : ''}।`;
  ask(msg(`${text} Sahi hai?`, `${hi} सही है?`), t => {
    const yn = parseYesNo(t);
    if (yn === 'yes') return saveStock(d);
    // "nahi, 20 kilo" / "kaju 5 kilo" → change quantities and confirm again.
    const fix = parseStockText(t, ctx());
    const n = readAnswerNumber(t);
    let changed = false;
    for (const f of fix.items) {
      const it = d.items.find(x => x.productId && x.productId === f.productId);
      if (it && !f.qtyMissing) { it.qty = f.qty; changed = true; }
    }
    if (!changed && n != null && !fix.rate) { d.items.forEach(i => { i.qty = n; }); changed = true; }
    if (fix.rate != null) { d.rate = fix.rate; changed = true; }
    if (changed) return handleStock(d);
    finish(msg('Theek hai, stock nahi badla.', 'ठीक है, स्टॉक नहीं बदला।'));
  }, YESNO);
}

function saveStock(d) {
  const items = d.items.map(i => {
    const p = store.product(i.productId);
    return { productId: p.id, name: p.name, qty: i.qty, rate: d.rate, prevRate: p.rate, price: d.items.length === 1 ? d.price : null, prevPrice: p.price };
  });
  store.addTxn({ type: 'stock', items, total: 0, transcript: d.raw });
  chime(); render();
  const now = items.map(l => store.product(l.productId));
  finish(msg(`Stock update: ${now.map(p => `${p.name} ab ${fmt(p.stock)} ${unitEn(p)}`).join(', ')}.`,
    `स्टॉक अपडेट: ${now.map(p => `${p.hi} अब ${fmt(p.stock)} ${U_HI[p.unit] || 'पीस'}`).join(', ')}।`), 'ok');
}

/* ---------- questions, reminders, GST, undo ---------- */

function handleQuery(d) {
  if (d.what === 'sales') {
    const t = store.today();
    return finish(msg(`Aaj ${rs(t.total)} ki bikri, ${t.count} entry. Cash ${rs(t.cash)}, UPI ${rs(t.upi)}, udhaar ${rs(t.udhaar)}.`,
      `आज ${rsHi(t.total)} की बिक्री, ${t.count} एंट्री। उधार ${rsHi(t.udhaar)}।`));
  }
  if (d.what === 'dues') {
    const { list, total } = store.dues();
    showTab('khata');
    if (!list.length) return finish(msg('Kisi ka udhaar baaki nahi.', 'किसी का उधार बाकी नहीं।'));
    const top = list.slice(0, 3);
    return finish(msg(`Kul udhaar ${rs(total)}. Sabse zyada: ${top.map(c => `${c.name} ${rs(c.balance)}`).join(', ')}.`,
      `कुल उधार ${rsHi(total)}। सबसे ज़्यादा: ${top.map(c => `${custHi(c)} ${rsHi(c.balance)}`).join(', ')}।`));
  }
  if (d.what === 'balance') {
    return needCustomer(d.customer, (c) => finish(msg(`${c.name} ka hisaab: ${balEn(c)}.`, `${custHi(c)} का हिसाब: ${balHi(c)}।`)), { required: true, allowNew: false });
  }
  const tell = (p) => {
    showTab('stock');
    finish(msg(`${p.name}: ${fmt(p.stock)} ${U_EN[p.unit] || 'piece'} bacha hai.${p.stock < 2 ? ' Jaldi mangwa lijiye.' : ''}`,
      `${p.hi} ${fmt(p.stock)} ${U_HI[p.unit] || 'पीस'} बचा है।${p.stock < 2 ? ' जल्दी मँगवा लीजिए।' : ''}`), p.stock < 2 ? 'warn' : 'info');
  };
  if (d.productId) return tell(store.product(d.productId));
  ask(msg('Kaunsa saaman?', 'कौनसा सामान?'), t => {
    const m = matchProductText(t, store.products);
    m && m.score >= MAYBE ? tell(m.product) : finish(msg('Ye saaman list mein nahi hai.', 'ये सामान लिस्ट में नहीं है।'), 'warn');
  }, productChoices());
}

function handleReminder(d) {
  needCustomer(d.customer, (c) => {
    if (c.balance <= 0) return finish(msg(`${c.name} ka koi udhaar baaki nahi.`, `${custHi(c)} का कोई उधार बाकी नहीं।`));
    const text = `Namaste ${c.name}, aapka ${rs(c.balance)} udhaar baaki hai. Suvidha se chuka dijiye. Dhanyavaad! — VaniKhata`;
    ask(msg(`WhatsApp message: "${text}" — Bhejoon?`, `${custHi(c)} को व्हाट्सऐप पर ${rsHi(c.balance)} की याद दिलाऊँ? भेजूँ?`), t => {
      if (parseYesNo(t) !== 'yes') return finish(msg('Nahi bheja.', 'नहीं भेजा।'));
      const send = (phone) => {
        const url = `https://wa.me/91${phone}?text=${encodeURIComponent(text)}`;
        const win = window.open(url, '_blank', 'noopener');
        finish(msg(win ? 'WhatsApp khol diya.' : 'WhatsApp link taiyaar — neeche dabaiye.', 'व्हाट्सऐप तैयार है।'), 'ok')
          .then(() => { if (!win) $('reply').insertAdjacentHTML('beforeend', ` <a class="btn primary" target="_blank" rel="noopener" href="${esc(url)}">WhatsApp kholo</a>`); });
      };
      if (c.phone) return send(c.phone);
      // No number yet: ask for it now instead of giving up.
      askPhone(c, (p) => {
        if (!p) return finish(msg('Number ke bina WhatsApp nahi bhej sakte.', 'नंबर के बिना व्हाट्सऐप नहीं भेज सकते।'), 'warn');
        store.setPhone(c.id, p); render(); send(p);
      }, { skippable: true });
    }, YESNO);
  }, { required: true, allowNew: false });
}

function handleGst() {
  showTab('gst');
  const g = store.gst();
  const line = g.net > 0 ? `${rs(g.net)} GST banta hai` : `koi GST nahi, ${rs(g.carry)} credit aage jayega`;
  ask(msg(`${g.month}: bikri par GST ${rs(g.output)}, input credit ${rs(g.input)}. Is mahine ${line}. CA ko bhejoon?`,
    g.net > 0 ? `इस महीने ${rsHi(g.net)} जीएसटी बनता है। सीए को भेजूँ?` : `इस महीने कोई जीएसटी नहीं बनता। सीए को भेजूँ?`), t => {
    if (parseYesNo(t) !== 'yes') return finish(T.ok);
    shareCsv();
    finish(msg('GST summary (CSV) taiyaar hai — CA ko bhej dijiye.', 'जीएसटी समरी तैयार है।'), 'ok');
  }, YESNO);
}

const stockLine = (t) => t.items.map(i => `${i.name} +${fmt(i.qty)}`).join(', ');
const describe = (t) => t.type === 'stock' ? `Stock: ${stockLine(t)}`
  : t.type === 'sale' ? `${t.customerName ? t.customerName + ', ' : ''}${rs(t.total)} ${MODE_EN[t.mode]}`
  : t.type === 'payment' ? `${t.customerName} se ${rs(t.total)} mile` : `${t.supplier} se ${rs(t.total)} ka maal`;
const describeHi = (t) => {
  if (t.type === 'stock') return `स्टॉक: ${t.items.map(i => `${store.product(i.productId)?.hi ?? i.name} ${fmt(i.qty)}`).join(', ')}`;
  const c = t.customerId ? store.customer(t.customerId) : null;
  return t.type === 'sale' ? `${c ? custHi(c) + ', ' : ''}${rsHi(t.total)} ${MODE_HI[t.mode]}`
    : t.type === 'payment' ? `${c ? custHi(c) : ''} से ${rsHi(t.total)} मिले` : `${t.supplier} से ${rsHi(t.total)} का माल`;
};

function handleUndo() {
  const t = store.lastTxn();
  if (!t) return finish(msg('Hatane ke liye koi nayi entry nahi.', 'हटाने के लिए कोई नई एंट्री नहीं।'));
  ask(msg(`Pichli entry hatayein? ${describe(t)}.`, `पिछली एंट्री हटाएँ? ${describeHi(t)}।`), a => {
    if (parseYesNo(a) !== 'yes') return finish(msg('Theek hai, rehne diya.', 'ठीक है, रहने दिया।'));
    store.removeTxn(t.id); render();
    finish(T.removed, 'ok');
  }, YESNO);
}

async function shareCsv() {
  const g = store.gst();
  const rows = [
    ['VaniKhata GST summary (draft)', g.month], [],
    ['HSN', 'GST rate %', 'Taxable value', 'Tax'],
    ...g.byHsn.map(h => [h.hsn, h.rate, h.taxable.toFixed(2), h.tax.toFixed(2)]), [],
    ['Output tax', '', '', g.output.toFixed(2)], ['Input tax credit', '', '', g.input.toFixed(2)],
    ['Net payable', '', '', g.net.toFixed(2)], ['Credit carried forward', '', '', g.carry.toFixed(2)],
  ];
  const file = new File([rows.map(r => r.join(',')).join('\n')], `vanikhata-gst-${new Date().toISOString().slice(0, 7)}.csv`, { type: 'text/csv' });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: 'GST summary' }); return; } catch { /* fall back to download */ }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/* ---------- rendering ---------- */

function showReply(text, kind = 'info') {
  const el = $('reply');
  el.hidden = false;
  el.className = `reply ${kind}`;
  el.textContent = text;
}

function renderChoices(list) {
  $('choices').innerHTML = list.map((c, i) => `<button type="button" class="chip ${c.ghost ? 'ghost' : ''}" data-i="${i}">${esc(c.label)}</button>`).join('');
  $('choices').onclick = (e) => {
    const b = e.target.closest('button');
    if (b) onInput([{ transcript: list[b.dataset.i].value, confidence: 1 }]);
  };
}

const customerChoices = () => store.customers.slice(0, 6).map(c => ({ label: c.name, value: c.name }));
const productChoices = () => store.products.slice(0, 8).map(p => ({ label: p.name, value: p.name }));

function renderPending(d, quick) {
  const rows = d.lines.map(l => {
    const p = store.product(l.productId);
    return `<tr><td>${esc(p.name)}</td><td>${fmt(l.qty)} ${esc(U_EN[p.unit] || 'pc')}</td><td>${rs(l.amount)}</td></tr>`;
  }).join('');
  $('pending').innerHTML = `
    <article class="card pending">
      <header><strong>${esc(d.cust?.name ?? 'Grahak')}</strong><span class="tag ${d.mode}">${MODE_EN[d.mode]}${d.modeAssumed ? ' (maana)' : ''}</span></header>
      <table>${rows}</table>
      <footer><span>Kul</span><strong>${rs(d.total)}</strong></footer>
      <p class="raw">“${esc(d.raw)}”</p>
      ${quick ? `<div class="countdown"></div>
      <div class="row"><button class="btn primary" data-act="save">Save abhi</button><button class="btn" data-act="edit">Badlo</button><button class="btn ghost" data-act="drop">Hatao</button></div>` : ''}
    </article>`;
  $('pending').onclick = (e) => {
    const act = e.target.closest('button')?.dataset.act;
    if (!act || !autoSave) return;
    if (act === 'save') commitAuto();
    if (act === 'edit') askCorrection(cancelAuto());
    if (act === 'drop') { cancelAuto(); clearPending(); finish(T.removed); }
  };
}

const clearPending = () => { $('pending').innerHTML = ''; };

function render() {
  const t = store.today(), dues = store.dues();
  $('stat-sales').textContent = rs(t.total);
  $('stat-dues').textContent = rs(dues.total);

  const icon = { sale: '🛒', payment: '💰', purchase: '📦', stock: '📥' };
  $('entries').innerHTML = [...store.txns].sort((a, b) => b.ts - a.ts).slice(0, 6).map(x => {
    const when = new Date(x.ts).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    const title = x.type === 'stock' ? `Stock badhaya · ${stockLine(x)}${x.items[0]?.rate != null ? ` · GST ${x.items[0].rate}%` : ''}`
      : x.type === 'sale' ? `${x.customerName ?? 'Grahak'} · ${x.items.map(i => `${fmt(i.qty)} ${i.name}`).join(', ')}`
      : x.type === 'payment' ? `${x.customerName} ne diye` : `${x.supplier} se maal${x.gstBill ? ` · GST ${x.rate}%` : ''}`;
    const tag = x.type === 'sale' ? `<span class="tag ${x.mode}">${MODE_EN[x.mode]}</span>` : '';
    return `<li class="card entry ${x.type}">
      <span class="ico">${icon[x.type]}</span>
      <div><strong>${esc(title)}</strong><small>${when} ${tag} ${x.offline ? '<span class="tag offline">Baad mein sync hoga</span>' : ''}</small>
      ${x.transcript ? `<small class="raw">“${esc(x.transcript)}”</small>` : ''}</div>
      <b class="amt ${x.type === 'payment' ? 'in' : ''}">${x.type === 'stock' ? '' : `${x.type === 'purchase' ? '−' : ''}${rs(x.total)}`}</b></li>`;
  }).join('');

  $('khata').innerHTML = [...store.customers].sort((a, b) => b.balance - a.balance).map(c => `
    <li class="card row-item"><div><strong>${esc(c.name)}</strong>
    <button class="link-btn" data-rename="${esc(c.id)}" aria-label="${esc(c.name)} ka naam sahi karein">✏️ naam sahi karein</button>
    <small>📞 ${c.phone ? esc(fmtPhone(c.phone)) : 'number nahi'}
      <button class="link-btn" data-phone="${esc(c.id)}" aria-label="${esc(c.name)} ka phone number ${c.phone ? 'badlein' : 'jodein'}">${c.phone ? '✏️ number badlo' : '➕ number jodo'}</button></small></div>
    <b class="${c.balance > 0 ? 'due' : ''}">${rs(c.balance)}</b>
    ${c.balance > 0 ? `<button class="btn small" data-remind="${esc(c.id)}">Yaad dilao</button>` : ''}</li>`).join('');

  $('stock').innerHTML = store.products.map(p => `
    <li class="card row-item ${p.stock < 2 ? 'low' : ''}"><div><strong>${esc(p.name)}</strong><small>${rs(p.price)}/${U_EN[p.unit] || 'pc'} · GST ${p.rate}% · HSN ${esc(p.hsn || '—')}</small></div>
    <b>${fmt(p.stock)} ${U_EN[p.unit] || 'pc'}</b></li>`).join('');

  const g = store.gst();
  $('gst-month').textContent = g.month;
  $('gst').innerHTML = `
    <table class="gst"><thead><tr><th>Rate</th><th>Bikri</th><th>Taxable</th><th>GST</th></tr></thead>
    <tbody>${g.byRate.map(r => `<tr><td>${r.rate}%</td><td>${rs(r.sales)}</td><td>${rs(r.taxable)}</td><td>${rs(r.tax)}</td></tr>`).join('')}</tbody></table>
    <dl class="gst-sum"><dt>Bikri par GST (output)</dt><dd>${rs(g.output)}</dd><dt>Input tax credit</dt><dd>− ${rs(g.input)}</dd>
    <dt><strong>Is mahine dena hai</strong></dt><dd><strong>${rs(g.net)}</strong></dd>
    ${g.carry ? `<dt>Credit aage jayega</dt><dd>${rs(g.carry)}</dd>` : ''}</dl>`;
}

function showTab(name) {
  document.querySelectorAll('.tab').forEach(s => s.classList.toggle('active', s.id === `tab-${name}`));
  document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('active', b.dataset.tab === name));
}

/* ---------- tap fallback: build a sentence by tapping, then it goes through the same parser ---------- */

let composed = [];
function showFallback() {
  $('fallback').hidden = false;
  const chips = (list) => list.map(([label, value]) => `<button type="button" class="chip" data-v="${esc(value)}">${esc(label)}</button>`).join('');
  $('fb-customers').innerHTML = chips(store.customers.map(c => [c.name, `${c.name} ko`]));
  $('fb-products').innerHTML = chips(store.products.slice(0, 12).map(p => [p.name, p.name]));
  $('fb-numbers').innerHTML = chips([['¼', '0.25'], ['½', '0.5'], ...[1, 2, 3, 4, 5, 10].map(n => [String(n), String(n)]), ['kilo', 'kilo'], ['packet', 'packet']]);
  $('fb-modes').innerHTML = chips([['Cash', 'cash'], ['UPI', 'upi'], ['Udhaar', 'udhaar'], ['ne diye (payment)', 'ne diye']]);
}

$('fallback').addEventListener('click', (e) => {
  const v = e.target.closest('[data-v]')?.dataset.v;
  if (!v) return;
  if (v === 'ne diye') composed = composed.map(w => w.replace(/ ko$/, ''));
  composed.push(v);
  $('fb-text').textContent = composed.join(' ');
});
$('fb-clear').onclick = () => { composed = []; $('fb-text').textContent = ''; };
$('fb-send').onclick = () => {
  if (!composed.length) return;
  const text = composed.join(' ').replace(/ ko ne diye/, ' ne diye');
  composed = []; $('fb-text').textContent = '';
  lastInputVoice = false;
  onInput([{ transcript: text, confidence: 1 }]);
};

/* ---------- wiring ---------- */

const EXAMPLES = [
  'Sharma ji ko do kilo cheeni aur ek Parle-G, udhaar mein', 'Ek Surf Excel, cash', 'Gupta ji ne 200 diye',
  'Amul se paanch hazaar ka maal aaya, GST bill hai', 'Aaj kitna bika?', 'Kiska udhaar baaki hai?', 'Cheeni kitni bachi?',
  'Rekha didi ko yaad dilao', 'Is mahine ka GST batao', 'Pichla hatao', 'Verma ji ko do packet kurkure',
  'Badam aur kaju ka stock add karo, dono 10 10 kilo, GST 5%', 'Ramesh Sharma ko 2 kilo mada','Gupta ji ko ek atta, aur Rekha didi ne 100 diye', 'रेखा दीदी ने पांच सौ दिए',
];
$('examples').innerHTML = EXAMPLES.map(e => `<button type="button" class="chip">${esc(e)}</button>`).join('');
$('examples').onclick = (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  lastInputVoice = false;
  onInput([{ transcript: b.textContent, confidence: 1 }]);
};

$('mic').onclick = () => {
  if (!voice.supported) { voice.onError('unsupported'); return; }
  if (voice.listening) return voice.stop();
  lastInputVoice = true;
  voice.start(lang());
};

$('typed').onsubmit = (e) => {
  e.preventDefault();
  const v = $('typed-input').value.trim();
  if (!v) return;
  $('typed-input').value = '';
  lastInputVoice = false;
  onInput([{ transcript: v, confidence: 1 }]);
};

$('mute').onclick = () => {
  voice.muted = !voice.muted;
  $('mute').textContent = voice.muted ? '🔇' : '🔊';
  if (voice.muted) window.speechSynthesis?.cancel();
};

$('show-tap').onclick = showFallback;

document.querySelector('.tabs').onclick = (e) => {
  const b = e.target.closest('button');
  if (b) showTab(b.dataset.tab);
};

$('khata').onclick = (e) => {
  const phoneId = e.target.closest('[data-phone]')?.dataset.phone;
  if (phoneId) {
    const c = store.customer(phoneId);
    const input = prompt(`${c.name} ka mobile number (10 ank). Khaali chhodein to number hat jayega.`, c.phone || '');
    if (input === null) return;
    if (!input.trim()) { store.setPhone(c.id, ''); render(); return showReply(`${c.name} ka number hata diya.`, 'ok'); }
    const p = extractPhone(input);
    if (!p) return showReply(`${phoneProblem(phoneDigits(input))} Jaise 98765 43210.`, 'warn');
    store.setPhone(c.id, p);
    render();
    return showReply(`${c.name} ka number save: ${fmtPhone(p)}.`, 'ok');
  }
  const renameId = e.target.closest('[data-rename]')?.dataset.rename;
  if (renameId) {
    const c = store.customer(renameId);
    const name = prompt('Sahi naam likhiye', c.name)?.trim().replace(/\s+/g, ' ');
    if (name && name !== c.name) {
      store.renameCustomer(c.id, name);
      render();
      showReply(`Naam badal diya: ${name}.`, 'ok');
    }
    return;
  }
  const id = e.target.closest('[data-remind]')?.dataset.remind;
  if (!id || awaiting || autoSave) return;
  lastInputVoice = false;
  queue.push({ type: 'reminder', customer: { status: 'ok', id } });
  next();
};

$('gst-share').onclick = shareCsv;
$('reset').onclick = (e) => {
  e.preventDefault();
  if (!confirm('Demo data reset karein? Saari nayi entries hat jayengi.')) return;
  store.reset(); render(); clearPending();
};

function updateOnline() {
  $('offline').hidden = navigator.onLine;
  if (navigator.onLine) { store.markSynced(); render(); }
}
window.addEventListener('online', updateOnline);
window.addEventListener('offline', updateOnline);

/* ---------- voice picker (remembered per device) ---------- */

const VOICE_KEY = 'vanikhata.voice';
try { voice.voiceName = localStorage.getItem(VOICE_KEY) || null; } catch { /* storage blocked */ }

function fillVoices() {
  const list = voice.voices();
  const auto = voice.voiceName ? null : voice.pickVoice();
  $('voice-pick').innerHTML = `<option value="">Apne aap (best)${auto ? ` — ${esc(auto.name)}` : ''}</option>` +
    list.map(v => `<option value="${esc(v.name)}" ${v.name === voice.voiceName ? 'selected' : ''}>${esc(v.name)} (${esc(v.lang)})</option>`).join('');
}
window.speechSynthesis?.addEventListener?.('voiceschanged', fillVoices);
fillVoices();

$('voice-pick').onchange = (e) => {
  voice.voiceName = e.target.value || null;
  try { e.target.value ? localStorage.setItem(VOICE_KEY, e.target.value) : localStorage.removeItem(VOICE_KEY); } catch { /* ignore */ }
  fillVoices();
};
$('voice-test').onclick = () => {
  const was = voice.muted;
  voice.muted = false;
  voice.speak(msg('Namaste! Ramesh Sharma, do kilo cheeni, ₹90 udhaar. Sahi hai?', 'नमस्ते! रमेश शर्मा, दो किलो चीनी, 90 रुपये उधार। सही है?'))
    .then(() => { voice.muted = was; });
};
if (!voice.supported) $('status').textContent = 'Voice ke liye Chrome kholiye — ya neeche likhiye';
updateOnline();
render();
