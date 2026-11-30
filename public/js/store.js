// Ledger kept in the browser (localStorage). Every entry keeps its raw transcript for transparency.
import { SEED_PRODUCTS, SEED_CUSTOMERS, seedTransactions } from './data.js';

const KEY = 'vanikhata.v1';
const round2 = (n) => Math.round(n * 100) / 100;
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'item';

function fresh() {
  return {
    products: structuredClone(SEED_PRODUCTS),
    customers: structuredClone(SEED_CUSTOMERS),
    txns: seedTransactions(),
  };
}

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

export function createStore() {
  let s = load() || fresh();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private mode: keep in memory */ } };
  // Catalogue items added in later versions (e.g. Badam, Kaju) appear without wiping the shop's saved entries.
  for (const p of SEED_PRODUCTS) if (!s.products.some(x => x.id === p.id)) s.products.push(structuredClone(p));
  save();

  const product = (id) => s.products.find(p => p.id === id);
  const customer = (id) => s.customers.find(c => c.id === id);

  function apply(t, sign) {
    if (t.type === 'sale') {
      for (const it of t.items) { const p = product(it.productId); if (p) p.stock = round2(p.stock - sign * it.qty); }
      if (t.mode === 'udhaar' && t.customerId) customer(t.customerId).balance = round2(customer(t.customerId).balance + sign * t.total);
    }
    if (t.type === 'payment' && t.customerId) customer(t.customerId).balance = round2(customer(t.customerId).balance - sign * t.total);
    if (t.type === 'stock') {
      for (const it of t.items) {
        const p = product(it.productId);
        if (!p) continue;
        p.stock = round2(p.stock + sign * it.qty);
        if (it.rate != null) p.rate = sign > 0 ? it.rate : it.prevRate;
        if (it.price != null) p.price = sign > 0 ? it.price : it.prevPrice;
      }
    }
  }

  const inMonth = (ts, d = new Date()) => { const x = new Date(ts); return x.getFullYear() === d.getFullYear() && x.getMonth() === d.getMonth(); };
  const isToday = (ts) => new Date(ts).toDateString() === new Date().toDateString();

  return {
    get products() { return s.products; },
    get customers() { return s.customers; },
    get txns() { return s.txns; },
    product, customer,

    addCustomer(name, phone = '') {
      let id = slug(name); while (customer(id)) id += '1';
      const c = { id, name, hi: name, aliases: name.toLowerCase().split(/\s+/).filter(w => w !== 'ji'), phone, balance: 0 };
      s.customers.push(c); save(); return c;
    },

    // Keeps the old spelling as an alias so either spelling still finds the customer.
    renameCustomer(id, name) {
      const c = customer(id);
      if (!c || !name) return null;
      const words = (s) => s.toLowerCase().split(/\s+/).filter(w => w && w !== 'ji');
      c.aliases = [...new Set([...(c.aliases || []), ...words(c.name), ...words(name)])];
      c.name = name;
      c.hi = name;
      s.txns.forEach(t => { if (t.customerId === id) t.customerName = name; });
      save(); return c;
    },

    setPhone(id, phone) {
      const c = customer(id);
      if (!c) return null;
      c.phone = phone ?? '';
      save(); return c;
    },

    addProduct(name, price, unit = 'piece', rate = 5) {
      let id = slug(name); while (product(id)) id += '1';
      const p = { id, name: name.replace(/\b\w/g, m => m.toUpperCase()), hi: name, unit, price, stock: 0, hsn: '', rate, aliases: [name.toLowerCase()] };
      s.products.push(p); save(); return p;
    },

    // Builds priced sale lines from parsed items.
    priceItems(items) {
      return items.map(it => {
        const p = product(it.productId);
        return { productId: p.id, name: p.name, qty: it.qty, price: p.price, amount: round2(it.qty * p.price), rate: p.rate, hsn: p.hsn };
      });
    },

    addTxn(t) {
      const txn = { id: uid(), ts: Date.now(), offline: !navigator.onLine, ...t };
      apply(txn, 1); s.txns.push(txn); save(); return txn;
    },

    removeTxn(id) {
      const t = s.txns.find(x => x.id === id);
      if (!t) return null;
      apply(t, -1); s.txns = s.txns.filter(x => x.id !== id); save(); return t;
    },

    lastTxn() { return [...s.txns].reverse().find(t => !t.seed) ?? null; },

    markSynced() { s.txns.forEach(t => { t.offline = false; }); save(); },

    today() {
      const sales = s.txns.filter(t => t.type === 'sale' && isToday(t.ts));
      const by = (m) => round2(sales.filter(t => t.mode === m).reduce((a, t) => a + t.total, 0));
      return { total: round2(sales.reduce((a, t) => a + t.total, 0)), count: sales.length, cash: by('cash'), upi: by('upi'), udhaar: by('udhaar') };
    },

    dues() {
      const list = s.customers.filter(c => c.balance > 0).sort((a, b) => b.balance - a.balance);
      return { list, total: round2(list.reduce((a, c) => a + c.balance, 0)) };
    },

    // Prices are GST-inclusive, so tax = amount − amount / (1 + rate).
    gst(d = new Date()) {
      const byRate = {}, byHsn = {};
      let output = 0, input = 0;
      for (const t of s.txns) {
        if (!inMonth(t.ts, d)) continue;
        if (t.type === 'purchase') { input += t.inputTax || 0; continue; }
        if (t.type !== 'sale') continue;
        for (const it of t.items) {
          const taxable = it.amount / (1 + it.rate / 100), tax = it.amount - taxable;
          const r = (byRate[it.rate] ??= { rate: it.rate, sales: 0, taxable: 0, tax: 0 });
          r.sales += it.amount; r.taxable += taxable; r.tax += tax;
          const hk = `${it.hsn || 'NA'}|${it.rate}`;
          const h = (byHsn[hk] ??= { hsn: it.hsn || 'NA', rate: it.rate, taxable: 0, tax: 0 });
          h.taxable += taxable; h.tax += tax;
          output += tax;
        }
      }
      const fix = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'number' ? round2(v) : v]));
      return {
        month: d.toLocaleString('en-IN', { month: 'long', year: 'numeric' }),
        byRate: Object.values(byRate).sort((a, b) => a.rate - b.rate).map(fix),
        byHsn: Object.values(byHsn).sort((a, b) => a.hsn.localeCompare(b.hsn)).map(fix),
        output: round2(output), input: round2(input),
        net: round2(Math.max(0, output - input)), carry: round2(Math.max(0, input - output)),
      };
    },

    reset() { s = fresh(); save(); },
  };
}
