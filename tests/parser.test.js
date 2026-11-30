import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse, transliterate, readAnswerNumber, parseYesNo, parseCorrection, nameFromText, extractPhone } from '../public/js/parser.js';
import { SEED_PRODUCTS as products, SEED_CUSTOMERS as customers } from '../public/js/data.js';

const ctx = { products, customers };
const one = (text) => parse(text, ctx)[0];

test('Hinglish credit sale with two items and an ambiguous Sharma', () => {
  const r = one('Sharma ji ko do kilo cheeni aur ek Parle-G, udhaar mein');
  assert.equal(r.type, 'sale');
  assert.equal(r.mode, 'udhaar');
  assert.deepEqual(r.customer.ids, ['ramesh', 'suresh']);
  assert.deepEqual(r.items.map(i => [i.productId, i.qty]), [['cheeni', 2], ['parleg', 1]]);
});

test('Same sentence in Devanagari gives the same result', () => {
  const r = one('शर्मा जी को दो किलो चीनी और एक पारले जी, उधार में');
  assert.equal(r.type, 'sale');
  assert.deepEqual(r.items.map(i => [i.productId, i.qty]), [['cheeni', 2], ['parleg', 1]]);
});

test('Fractions: dedh kilo → 1.5, paav → 0.25, 250 gram → 0.25 kg', () => {
  assert.equal(one('Sharma ji ko dedh kilo cheeni udhaar').items[0].qty, 1.5);
  assert.equal(one('paav kilo haldi').items[0].qty, 0.25);
  assert.equal(one('250 gram haldi').items[0].qty, 0.25);
});

test('Missing payment mode defaults to cash but is flagged', () => {
  const r = one('ek surf');
  assert.equal(r.mode, 'cash');
  assert.equal(r.modeAssumed, true);
});

test('Payments in words, digits and Devanagari', () => {
  assert.deepEqual(one('Rekha didi ne paanch sau diye'), { type: 'payment', customer: { status: 'ok', id: 'rekha' }, amount: 500 });
  assert.equal(one('Gupta ji ne 200 diye').amount, 200);
  assert.equal(one('रेखा दीदी ने पांच सौ दिए').amount, 500);
});

test('"28 rupae diye" is a payment — rupees are never mistaken for a product', () => {
  const pay = (s) => one(s);
  assert.deepEqual(pay('गुप्ता जी ने 28 रुपए दिए'), { type: 'payment', customer: { status: 'ok', id: 'gupta' }, amount: 28 });
  assert.equal(pay('Gupta ji ne 28 rupaye diye').amount, 28);
  assert.equal(pay('Gupta ji paid 28 rupees').amount, 28);
  assert.equal(pay('Gupta ji ne 200 rupaye wapas kiye').type, 'payment');
  // A clearly named product still makes it a sale.
  assert.equal(pay('Gupta ji ko do kilo cheeni de diya').type, 'sale');
});

test('Purchase with GST bill', () => {
  assert.deepEqual(one('Amul se paanch hazaar ka maal aaya, GST bill hai'),
    { type: 'purchase', supplier: 'Amul', amount: 5000, gstBill: true, rate: null });
  assert.equal(one('HUL se 2360 ka maal aaya, 18 percent GST bill').rate, 18);
});

test('Questions, reminder, GST and undo', () => {
  assert.equal(one('aaj kitna bika').what, 'sales');
  assert.equal(one('आज कितना बिका').what, 'sales');
  assert.equal(one('kiska udhaar baaki hai').what, 'dues');
  assert.deepEqual(one('cheeni kitni bachi'), { type: 'query', what: 'stock', productId: 'cheeni' });
  assert.equal(one('Gupta ji ka hisaab').what, 'balance');
  assert.deepEqual(one('Rekha didi ko yaad dilao'), { type: 'reminder', customer: { status: 'ok', id: 'rekha' } });
  assert.equal(one('is mahine ka GST batao').type, 'gst');
  assert.equal(one('pichla hatao').type, 'undo');
  assert.equal(one('galat ho gaya').type, 'undo');
});

test('Two intents in one sentence are split', () => {
  const r = parse('Gupta ji ko ek atta, aur Rekha didi ne 100 diye', ctx);
  assert.deepEqual(r.map(x => x.type), ['sale', 'payment']);
  assert.equal(r[1].amount, 100);
});

test('Misheard product is a "maybe", unknown product and new customer are flagged', () => {
  const maybe = one('Ramesh Sharma ko 2 kilo mada');
  assert.equal(maybe.customer.id, 'ramesh');
  assert.equal(maybe.items[0].match, 'maybe');
  assert.equal(maybe.items[0].productId, 'maida');
  const unk = one('Verma ji ko do packet kurkure');
  assert.equal(unk.customer.status, 'new');
  assert.equal(unk.items[0].match, 'unknown');
  assert.equal(unk.items[0].qty, 2);
});

test('Names heard in Devanagari are spelled the usual way (Kumar, not Kumaar)', () => {
  assert.deepEqual(one('आकाश कुमार को एक मैगी').customer, { status: 'new', name: 'Aakash Kumar' });
  assert.equal(nameFromText('आकाश कुमार'), 'Aakash Kumar');
  // Typed Roman spelling is kept exactly as typed.
  assert.equal(nameFromText('Aakaash Kumaar'), 'Aakaash Kumaar');
  assert.equal(nameFromText('nahi, Aakash Kumar'), 'Aakash Kumar');
  assert.equal(nameFromText('haan'), null);
  assert.equal(nameFromText('Gupta ji'), 'Gupta ji');
  assert.equal(nameFromText('Aakash Kumar ko ek maggi'), 'Aakash Kumar');
});

test('A new name is a new customer, not a near-miss of an existing one', () => {
  const kapil = (s) => one(s).customer;
  assert.deepEqual(kapil('kapil verma has brought 1 kg almonds and 1 kg cashews'), { status: 'new', name: 'Kapil Verma' });
  assert.deepEqual(kapil('Kapil Verma has bought 1 kg almonds'), { status: 'new', name: 'Kapil Verma' });
  assert.deepEqual(kapil('कपिल वर्मा ने एक किलो बादाम लिया'), { status: 'new', name: 'Kapil Varma' });
  assert.deepEqual(kapil('Kapil Verma 2 maggi udhaar'), { status: 'new', name: 'Kapil Verma' });
  assert.equal(one('Kapil Verma has bought 1 kg almonds').type, 'sale'); // a customer buying, not a purchase
  assert.deepEqual(one('kapil verma has brought 1 kg almonds and 1 kg cashews').items.map(i => i.productId), ['badam', 'kaju']);
  // Existing customers still resolve.
  assert.equal(kapil('Gupta ji 1 kg cheeni').id, 'gupta');
  assert.deepEqual(one('Gupta ji paid 200'), { type: 'payment', customer: { status: 'ok', id: 'gupta' }, amount: 200 });
  assert.deepEqual(kapil('Sharma ji has bought 2 maggi').ids, ['ramesh', 'suresh']);
  assert.equal(one('I bought maal worth 5000 from Amul').type, 'purchase');
});

test('Adding stock is its own command, not a GST question', () => {
  const r = one('बादाम और काजू की स्टॉक ऐड करें दोनों को 10 10 किलो और दोनों का जीएसटी 5% ऐड करें');
  assert.equal(r.type, 'stock');
  assert.equal(r.rate, 5);
  assert.deepEqual(r.items.map(i => [i.productId, i.qty]), [['badam', 10], ['kaju', 10]]);
  assert.deepEqual(one('10 kilo badam aur 5 kilo kaju stock mein daalo').items.map(i => i.qty), [10, 5]);
  assert.deepEqual(one('badam aur kaju ka stock add karo, dono 10 kilo').items.map(i => i.qty), [10, 10]);
  assert.equal(one('Maggi 2 dozen stock add').items[0].qty, 24);
  const pista = one('pista ka stock 5 kilo add karo, daam 1200, GST 5%');
  assert.deepEqual([pista.items[0].match, pista.items[0].heard, pista.items[0].qty, pista.price, pista.rate], ['unknown', 'pista', 5, 1200, 5]);
  assert.equal(one('cheeni ka stock badhao').items[0].qtyMissing, true);
  // Unchanged: stock questions and the GST summary.
  assert.equal(one('cheeni ka stock kitna hai').what, 'stock');
  assert.equal(one('is mahine ka GST batao').type, 'gst');
});

test('Phone numbers: spoken, typed, digit by digit, and the "X ka number" command', () => {
  assert.equal(extractPhone('98765 43210'), '9876543210');
  assert.equal(extractPhone('+91 98765-43210'), '9876543210');
  assert.equal(extractPhone('09876543210'), '9876543210');
  assert.equal(extractPhone('nau aath saat chhe paanch chaar teen do ek zero'), '9876543210');
  assert.equal(extractPhone('नौ आठ सात छह पांच चार तीन दो एक शून्य'), '9876543210');
  assert.equal(extractPhone('nine eight double seven six five four three two one'), '9877654321');
  assert.equal(extractPhone('12345'), null);
  assert.equal(extractPhone('1234567890'), null); // Indian mobiles start with 6–9
  assert.deepEqual(one('Gupta ji ka number 98765 43210 hai'), { type: 'phone', customer: { status: 'ok', id: 'gupta' }, phone: '9876543210', heard: '9876543210' });
  assert.deepEqual(one('Rekha didi ka phone number badlo'), { type: 'phone', customer: { status: 'ok', id: 'rekha' }, phone: null, heard: null });
  // Devanagari नंबर (anusvara before b) and a too-short number from a new person.
  assert.equal(transliterate('नंबर'), 'nambar');
  assert.deepEqual(one('संदीप गुप्ता का नंबर 900001 है'), { type: 'phone', customer: { status: 'new', name: 'Sandeep Gupta' }, phone: null, heard: '900001' });
  assert.equal(one('संदीप गुप्ता का नंबर 98765 43210 है').phone, '9876543210');
  // Exact full name wins over a shared surname.
  const withSandeep = [...customers, { id: 'sandeep', name: 'Sandeep Gupta', aliases: ['sandeep', 'gupta'], balance: 0 }];
  assert.deepEqual(parse('Gupta ji ka hisaab', { products, customers: withSandeep })[0].customer, { status: 'ok', id: 'gupta' });
  assert.deepEqual(parse('Sandeep Gupta ka hisaab', { products, customers: withSandeep })[0].customer, { status: 'ok', id: 'sandeep' });
});

test('Rename a customer by voice', () => {
  const withAakash = [...customers, { id: 'aakaash', name: 'Aakaash Kumaar', aliases: ['aakaash', 'kumaar'], balance: 0 }];
  const r = parse('Aakaash Kumaar ka naam Aakash Kumar karo', { products, customers: withAakash })[0];
  assert.deepEqual(r, { type: 'rename', customer: { status: 'ok', id: 'aakaash' }, newName: 'Aakash Kumar' });
  const r2 = parse('Gupta ji ka naam sahi karo', ctx)[0];
  assert.deepEqual(r2, { type: 'rename', customer: { status: 'ok', id: 'gupta' }, newName: null });
});

test('Gibberish is unknown', () => {
  assert.equal(one('hmm hello testing').type, 'unknown');
});

test('Helpers: numbers, yes/no, corrections, transliteration', () => {
  assert.equal(readAnswerNumber('do sau pachas'), 250);
  assert.equal(readAnswerNumber('dhai hazaar'), 2500);
  assert.equal(readAnswerNumber('sawa do'), 2.25);
  assert.equal(parseYesNo('haan ji'), 'yes');
  assert.equal(parseYesNo('नहीं'), 'no');
  assert.equal(parseCorrection('nahi, teen kilo', ctx).qty, 3);
  assert.equal(parseCorrection('UPI se', ctx).mode, 'upi');
  assert.equal(transliterate('उधार'), 'udhaar');
  assert.equal(transliterate('रखना'), 'rakhnaa');
});
