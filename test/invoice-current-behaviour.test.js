const test = require('node:test');
const assert = require('node:assert/strict');

const pricing = require('../lib/pricing');
const invoice = require('../lib/invoice');
const reports = require('../lib/reports');

test('invoice should match the customer-billed HSN GST and discounted total', () => {
  const items = [
    { id: 1, name: 'Rice', sku: 'GRN-001', hsn: '1006', price: 640, qty: 1 },
    { id: 8, name: 'Tea', sku: 'BEV-001', hsn: '0902', price: 140, qty: 1 }
  ];
  const billed = pricing.computeTotals(items, 'SAVE10');
  const invoiceFigures = invoice.computeInvoiceFigures({ items, coupon: 'SAVE10' });

  assert.equal(invoiceFigures.tax, billed.tax);
  assert.equal(invoiceFigures.discount, billed.discount);
  assert.equal(invoiceFigures.total, billed.total);
  assert.deepEqual(invoiceFigures.rows.map((row) => row.gstPercent), [5, 18]);
});

test('CURRENT BEHAVIOUR: order pricing applies HSN GST to post-discount line values', () => {
  const items = [
    { id: 1, name: 'Rice', hsn: '1006', price: 640, qty: 1 },
    { id: 8, name: 'Tea', hsn: '0902', price: 140, qty: 1 }
  ];

  const totals = pricing.computeTotals(items, 'SAVE10');

  assert.deepEqual(
    {
      subtotal: totals.subtotal,
      discount: totals.discount,
      taxable: totals.taxable,
      tax: totals.tax,
      cgst: totals.cgst,
      sgst: totals.sgst,
      total: totals.total
    },
    {
      subtotal: 780,
      discount: 78,
      taxable: 702,
      tax: 51.48,
      cgst: 25.74,
      sgst: 25.74,
      total: 753.48
    }
  );
});

test('invoice uses the order pricing HSN slab for GST', () => {
  const order = {
    id: 2001,
    items: [{ name: 'Rice', sku: 'GRN-001', hsn: '1006', price: 640, qty: 1 }],
    coupon: '',
    total: 672
  };

  const figures = invoice.computeInvoiceFigures(order);

  assert.equal(figures.subtotal, 640);
  assert.equal(figures.tax, 32);
  assert.equal(figures.total, 672);
  assert.equal(figures.rows[0].gstPercent, 5);
});

test('invoice applies the coupon before GST and respects the billed discount', () => {
  const order = {
    id: 2002,
    items: [{ name: 'Tea', sku: 'BEV-001', hsn: '0902', price: 140, qty: 5 }],
    coupon: 'SAVE10',
    total: 0
  };

  const figures = invoice.computeInvoiceFigures(order);

  assert.equal(figures.subtotal, 700);
  assert.equal(figures.tax, 113.4);
  assert.equal(figures.discount, 70);
  assert.equal(figures.total, 743.4);
});

test('reconciliation matches invoice figures to the in-memory ledger figures', () => {
  const db = {
    orders: [{
      id: 2003,
      date: '05/12/2026',
      customer: 'Test Customer',
      status: 'completed',
      items: [{ name: 'Rice', sku: 'GRN-001', hsn: '1006', price: 640, qty: 1 }],
      coupon: '',
      subtotal: 640,
      discount: 0,
      tax: 32,
      total: 672
    }],
    products: [],
    customers: []
  };

  const result = reports.getGstReconciliation(db);

  assert.equal(result.totalChecked, 1);
  assert.equal(result.mismatchCount, 0);
  assert.equal(result.rows[0].ledgerTax, 32);
  assert.equal(result.rows[0].invoiceTax, 32);
  assert.equal(result.rows[0].invoiceTotal, 672);
  assert.equal(result.rows[0].delta, 0);
  assert.equal(result.rows[0].matched, true);
});
