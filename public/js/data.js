// Seed catalogue for the prototype. Prices are GST-inclusive (MRP), as on a kirana shelf.
// GST rates are illustrative (post Sept-2025 slabs) — verify against current notifications before real use.

export const SEED_PRODUCTS = [
  { id: 'cheeni', name: 'Cheeni', hi: 'चीनी', unit: 'kg', price: 45, stock: 25, hsn: '1701', rate: 5,
    aliases: ['cheeni', 'chini', 'sugar', 'shakkar', 'shakar', 'sakhar'] },
  { id: 'atta', name: 'Atta', hi: 'आटा', unit: 'kg', price: 50, stock: 40, hsn: '1101', rate: 5,
    aliases: ['atta', 'aata', 'flour', 'gehun atta', 'aashirvaad'] },
  { id: 'maida', name: 'Maida', hi: 'मैदा', unit: 'kg', price: 40, stock: 15, hsn: '1101', rate: 5,
    aliases: ['maida', 'meda'] },
  { id: 'toor', name: 'Toor Dal', hi: 'तूर दाल', unit: 'kg', price: 140, stock: 20, hsn: '0713', rate: 5,
    aliases: ['toor dal', 'tur dal', 'arhar dal', 'arhar', 'toor', 'dal', 'daal'] },
  { id: 'chawal', name: 'Chawal', hi: 'चावल', unit: 'kg', price: 60, stock: 50, hsn: '1006', rate: 5,
    aliases: ['chawal', 'chaawal', 'rice', 'basmati'] },
  { id: 'besan', name: 'Besan', hi: 'बेसन', unit: 'kg', price: 90, stock: 10, hsn: '1106', rate: 5,
    aliases: ['besan', 'gram flour'] },
  { id: 'namak', name: 'Tata Namak', hi: 'टाटा नमक', unit: 'piece', price: 28, stock: 30, hsn: '2501', rate: 0,
    aliases: ['tata namak', 'namak', 'salt'] },
  { id: 'doodh', name: 'Amul Doodh', hi: 'अमूल दूध', unit: 'piece', price: 30, stock: 24, hsn: '0401', rate: 0,
    aliases: ['amul doodh', 'doodh', 'dudh', 'milk', 'amul milk'] },
  { id: 'parleg', name: 'Parle-G', hi: 'पारले-जी', unit: 'piece', price: 10, stock: 60, hsn: '1905', rate: 5,
    aliases: ['parle g', 'parle ji', 'parle', 'biscuit', 'biskut'] },
  { id: 'maggi', name: 'Maggi', hi: 'मैगी', unit: 'piece', price: 14, stock: 48, hsn: '1902', rate: 5,
    aliases: ['maggi', 'magi', 'megi', 'maigee', 'noodles'] },
  { id: 'surf', name: 'Surf Excel', hi: 'सर्फ़ एक्सेल', unit: 'piece', price: 130, stock: 12, hsn: '3402', rate: 18,
    aliases: ['surf excel', 'surf', 'sarf', 'detergent', 'washing powder'] },
  { id: 'lux', name: 'Lux Sabun', hi: 'लक्स साबुन', unit: 'piece', price: 35, stock: 30, hsn: '3401', rate: 5,
    aliases: ['lux sabun', 'lux', 'sabun', 'saabun', 'soap'] },
  { id: 'colgate', name: 'Colgate', hi: 'कोलगेट', unit: 'piece', price: 55, stock: 18, hsn: '3306', rate: 5,
    aliases: ['colgate', 'kolgate', 'toothpaste', 'manjan'] },
  { id: 'tel', name: 'Sarson Tel', hi: 'सरसों तेल', unit: 'l', price: 180, stock: 20, hsn: '1514', rate: 5,
    aliases: ['sarson tel', 'sarson ka tel', 'sarso tel', 'tel', 'mustard oil', 'oil'] },
  { id: 'chai', name: 'Chai Patti', hi: 'चाय पत्ती', unit: 'piece', price: 120, stock: 15, hsn: '0902', rate: 5,
    aliases: ['chai patti', 'chaipatti', 'chai', 'tea', 'tata tea', 'patti'] },
  { id: 'anda', name: 'Anda', hi: 'अंडा', unit: 'piece', price: 7, stock: 90, hsn: '0407', rate: 0,
    aliases: ['anda', 'ande', 'egg', 'eggs'] },
  { id: 'bread', name: 'Bread', hi: 'ब्रेड', unit: 'piece', price: 40, stock: 10, hsn: '1905', rate: 0,
    aliases: ['bread', 'double roti', 'bred'] },
  { id: 'haldi', name: 'Haldi', hi: 'हल्दी', unit: 'kg', price: 300, stock: 5, hsn: '0910', rate: 5,
    aliases: ['haldi', 'turmeric'] },
  { id: 'dahi', name: 'Dahi', hi: 'दही', unit: 'piece', price: 35, stock: 12, hsn: '0403', rate: 5,
    aliases: ['dahi', 'curd'] },
  { id: 'badam', name: 'Badam', hi: 'बादाम', unit: 'kg', price: 900, stock: 5, hsn: '0802', rate: 5,
    aliases: ['badam', 'baadaam', 'almond', 'almonds'] },
  { id: 'kaju', name: 'Kaju', hi: 'काजू', unit: 'kg', price: 1000, stock: 5, hsn: '0801', rate: 5,
    aliases: ['kaju', 'kaaju', 'cashew', 'cashews', 'cashew nut', 'cashew nuts'] },
  { id: 'maachis', name: 'Maachis', hi: 'माचिस', unit: 'piece', price: 2, stock: 100, hsn: '3605', rate: 5,
    aliases: ['maachis', 'machis', 'matchbox'] },
];

// Placeholder phone numbers — not real people.
export const SEED_CUSTOMERS = [
  { id: 'ramesh', name: 'Ramesh Sharma', hi: 'रमेश शर्मा', aliases: ['ramesh', 'sharma'], phone: '9000000001', balance: 240 },
  { id: 'suresh', name: 'Suresh Sharma', hi: 'सुरेश शर्मा', aliases: ['suresh', 'sharma'], phone: '9000000002', balance: 120 },
  { id: 'gupta', name: 'Gupta ji', hi: 'गुप्ता जी', aliases: ['gupta'], phone: '9000000003', balance: 540 },
  { id: 'rekha', name: 'Rekha didi', hi: 'रेखा दीदी', aliases: ['rekha'], phone: '9000000004', balance: 650 },
];

// A few entries from earlier this month so the GST screen has something to show on first run.
export function seedTransactions(now = new Date()) {
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1, 10).getTime();
  const daysAgo = (d, h = 11) => Math.max(monthStart + h * 60000, now.getTime() - d * 86400000 - h * 60000);
  const line = (id, qty) => {
    const p = SEED_PRODUCTS.find(x => x.id === id);
    return { productId: id, name: p.name, qty, price: p.price, amount: qty * p.price, rate: p.rate, hsn: p.hsn };
  };
  const sale = (id, d, mode, items) => ({
    id, type: 'sale', ts: daysAgo(d), mode, items, total: items.reduce((s, i) => s + i.amount, 0), seed: true,
  });
  return [
    sale('seed1', 6, 'cash', [line('cheeni', 5), line('maggi', 10), line('surf', 2)]),
    sale('seed2', 4, 'upi', [line('parleg', 4), line('lux', 2), line('colgate', 1), line('tel', 1)]),
    sale('seed3', 2, 'cash', [line('atta', 10), line('chai', 2), line('anda', 12)]),
    sale('seed6', 1, 'cash', [line('surf', 10), line('maggi', 50), line('tel', 5)]),
    { id: 'seed4', type: 'purchase', ts: daysAgo(5, 9), supplier: 'Amul', total: 3000, gstBill: true, rate: 0, inputTax: 0, seed: true },
    { id: 'seed5', type: 'purchase', ts: daysAgo(3, 9), supplier: 'HUL', total: 1180, gstBill: true, rate: 18, inputTax: 180, seed: true },
  ];
}
