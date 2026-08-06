const router   = require('express').Router();
const crypto   = require('crypto');
const Razorpay = require('razorpay');
const { query, getClient } = require('../../config/db');
const { authenticate, requireAdmin } = require('../middleware/auth');
const { generateReceipt } = require('../utils/receiptGenerator');
const { body } = require('express-validator');

const razorpay = new Razorpay({
  key_id:     process.env.RAZORPAY_KEY_ID,
  key_secret: process.env.RAZORPAY_KEY_SECRET,
});

// GET /api/payments  (admin: all | resident: own)
router.get('/', authenticate, async (req, res) => {
  const { month, year, flat_id } = req.query;
  let sql = `
    SELECT p.*, f.flat_number, u.name AS resident_name, r.serial_no,
           bc.month, bc.year
    FROM payments p
    JOIN bills b ON b.id=p.bill_id
    JOIN billing_cycles bc ON bc.id=b.billing_cycle_id
    JOIN flats f ON f.id=p.flat_id
    LEFT JOIN users u ON u.flat_id=f.id AND u.role='resident'
    LEFT JOIN receipts r ON r.payment_id=p.id
    WHERE 1=1
  `;
  const params = [];

  if (req.user.role !== 'admin') {
    params.push(req.user.flat_id);
    sql += ` AND p.flat_id=$${params.length}`;
  } else if (flat_id) {
    params.push(flat_id);
    sql += ` AND p.flat_id=$${params.length}`;
  }
  if (month) { params.push(month); sql += ` AND bc.month=$${params.length}`; }
  if (year)  { params.push(year);  sql += ` AND bc.year=$${params.length}`; }

  sql += ' ORDER BY p.paid_at DESC';
  const { rows } = await query(sql, params);
  res.json(rows);
});

// POST /api/payments/razorpay/order  — create Razorpay order
router.post('/razorpay/order', authenticate, async (req, res) => {
  const { bill_id } = req.body;
  const { rows } = await query(
    `SELECT b.*, f.flat_number FROM bills b JOIN flats f ON f.id=b.flat_id WHERE b.id=$1`,
    [bill_id]
  );
  if (!rows.length) return res.status(404).json({ error: 'Bill not found' });
  const bill = rows[0];

  if (req.user.role !== 'admin' && req.user.flat_id !== bill.flat_id)
    return res.status(403).json({ error: 'Access denied' });

  const remaining = parseFloat(bill.total_amount) - parseFloat(bill.paid_amount);
  if (remaining <= 0) return res.status(400).json({ error: 'Bill already paid' });

  try {
    const order = await razorpay.orders.create({
      amount: Math.round(remaining * 100),  // paise
      currency: 'INR',
      receipt: `bill_${bill_id}_flat_${bill.flat_number}`,
      notes: { bill_id: String(bill_id), flat_number: String(bill.flat_number) },
    });
    res.json({ order, key: process.env.RAZORPAY_KEY_ID });
  } catch (err) {
    res.status(500).json({ error: err.error?.description || err.message || 'Razorpay order failed' });
  }
});

// POST /api/payments/razorpay/verify
router.post('/razorpay/verify', authenticate, async (req, res) => {
  const { razorpay_order_id, razorpay_payment_id, razorpay_signature, bill_id } = req.body;

  const sig = crypto
    .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
    .update(`${razorpay_order_id}|${razorpay_payment_id}`)
    .digest('hex');

  if (sig !== razorpay_signature)
    return res.status(400).json({ error: 'Payment verification failed' });

  try {
    const payment = await razorpay.payments.fetch(razorpay_payment_id);
    const amount  = payment.amount / 100;

    const receipt = await _recordPayment({
      bill_id,
      flat_id: null,        // resolved inside
      amount,
      mode: 'razorpay',
      reference_no: razorpay_payment_id,
      razorpay_order: razorpay_order_id,
      razorpay_payment: razorpay_payment_id,
      recorded_by: null,
    });
    res.json({ success: true, receipt });
  } catch (err) {
    res.status(500).json({ error: err.error?.description || err.message || 'Payment verification failed' });
  }
});

// POST /api/payments/cash  — admin records offline payment instantly
router.post('/cash', authenticate, requireAdmin, [
  body('bill_id').isInt(),
  body('amount').isFloat({ min: 1 }),
  body('mode').isIn(['cash', 'cheque', 'neft', 'rtgs', 'upi']),
], async (req, res) => {
  const { bill_id, amount, mode, reference_no, notes } = req.body;
  try {
    const receipt = await _recordPayment({ bill_id, amount, mode, reference_no, notes, recorded_by: req.user.id });
    res.status(201).json({ success: true, receipt });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/payments/report_offline — resident reports bank transfer
router.post('/report_offline', authenticate, [
  body('bill_id').isInt(),
  body('amount').isFloat({ min: 1 }),
  body('reference_no').isString().notEmpty(),
], async (req, res) => {
  const { bill_id, amount, reference_no } = req.body;
  const client = await getClient();
  try {
    // verify bill belongs to resident
    const { rows: [bill] } = await client.query(`SELECT * FROM bills WHERE id=$1 AND flat_id=$2`, [bill_id, req.user.flat_id]);
    if (!bill) throw new Error('Bill not found');

    await client.query(
      `INSERT INTO payments (bill_id, flat_id, amount, mode, status, reference_no, recorded_by)
       VALUES ($1,$2,$3,'neft','pending',$4,$5)`,
      [bill_id, bill.flat_id, amount, reference_no, req.user.id]
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

// POST /api/payments/:id/verify — admin verifies reported offline payment
router.post('/:id/verify', authenticate, requireAdmin, async (req, res) => {
  const client = await getClient();
  try {
    const { rows: [payment] } = await client.query(`SELECT * FROM payments WHERE id=$1 AND status='pending'`, [req.params.id]);
    if (!payment) throw new Error('Pending payment not found');

    // we need to record this properly (update bill, create receipt)
    await client.query('BEGIN');
    
    // update payment status
    await client.query(`UPDATE payments SET status='verified', recorded_by=$1 WHERE id=$2`, [req.user.id, req.params.id]);
    
    // update bill
    const { rows: [bill] } = await client.query(
      `SELECT b.*, f.flat_number, f.floor, bc.month, bc.year
       FROM bills b JOIN flats f ON f.id=b.flat_id
       JOIN billing_cycles bc ON bc.id=b.billing_cycle_id WHERE b.id=$1 FOR UPDATE`,
      [payment.bill_id]
    );
    
    const newPaid = parseFloat(bill.paid_amount) + parseFloat(payment.amount);
    const newStatus = newPaid >= parseFloat(bill.total_amount) ? 'paid' : 'partial';

    await client.query(
      `UPDATE bills SET paid_amount=$1, status=$2, updated_at=NOW() WHERE id=$3`,
      [newPaid, newStatus, payment.bill_id]
    );

    // Get resident info
    const { rows: [resident] } = await client.query(
      `SELECT name FROM users WHERE flat_id=$1 AND role='resident' LIMIT 1`,
      [bill.flat_id]
    );

    // Generate serial + receipt row
    const { rows: [serialRow] } = await client.query(
      `SELECT generate_receipt_serial($1,$2,$3) AS serial`,
      [bill.flat_number, bill.month, bill.year]
    );
    const serial = serialRow.serial;
    const monthLabel = new Date(bill.year, bill.month - 1).toLocaleString('en-IN', { month: 'long', year: 'numeric' });

    const pdfPath = await generateReceipt({
      serial, payment, bill, flat_number: bill.flat_number,
      resident_name: resident?.name || 'Resident', month_label: monthLabel,
    });

    const { rows: [receipt] } = await client.query(
      `INSERT INTO receipts (serial_no, payment_id, bill_id, flat_id, resident_name, month_label, amount, pdf_path)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [serial, payment.id, payment.bill_id, bill.flat_id, resident?.name || 'Resident', monthLabel, payment.amount, pdfPath]
    );

    await client.query('COMMIT');
    res.json({ success: true, receipt });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

// POST /api/payments/:id/reject — admin rejects reported offline payment
router.post('/:id/reject', authenticate, requireAdmin, async (req, res) => {
  try {
    await query(`UPDATE payments SET status='rejected', recorded_by=$1 WHERE id=$2`, [req.user.id, req.params.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

async function _recordPayment({ bill_id, amount, mode, reference_no, razorpay_order, razorpay_payment, notes, recorded_by }) {
  const client = await getClient();
  try {
    await client.query('BEGIN');

    const { rows: [bill] } = await client.query(
      `SELECT b.*, f.flat_number, f.floor, bc.month, bc.year
       FROM bills b JOIN flats f ON f.id=b.flat_id
       JOIN billing_cycles bc ON bc.id=b.billing_cycle_id WHERE b.id=$1 FOR UPDATE`,
      [bill_id]
    );
    if (!bill) throw new Error('Bill not found');

    const newPaid = parseFloat(bill.paid_amount) + parseFloat(amount);
    const newStatus = newPaid >= parseFloat(bill.total_amount) ? 'paid' : 'partial';

    await client.query(
      `UPDATE bills SET paid_amount=$1, status=$2, updated_at=NOW() WHERE id=$3`,
      [newPaid, newStatus, bill_id]
    );

    const { rows: [payment] } = await client.query(
      `INSERT INTO payments (bill_id, flat_id, amount, mode, status, reference_no, razorpay_order, razorpay_payment, notes, recorded_by)
       VALUES ($1,$2,$3,$4,'verified',$5,$6,$7,$8,$9) RETURNING *`,
      [bill_id, bill.flat_id, amount, mode, reference_no || null,
       razorpay_order || null, razorpay_payment || null, notes || null, recorded_by || null]
    );

    // Get resident info
    const { rows: [resident] } = await client.query(
      `SELECT name FROM users WHERE flat_id=$1 AND role='resident' LIMIT 1`,
      [bill.flat_id]
    );

    // Generate serial + receipt row
    const { rows: [serialRow] } = await client.query(
      `SELECT generate_receipt_serial($1,$2,$3) AS serial`,
      [bill.flat_number, bill.month, bill.year]
    );
    const serial = serialRow.serial;
    const monthLabel = new Date(bill.year, bill.month - 1).toLocaleString('en-IN', { month: 'long', year: 'numeric' });

    const pdfPath = await generateReceipt({
      serial, payment, bill, flat_number: bill.flat_number,
      resident_name: resident?.name || 'Resident', month_label: monthLabel,
    });

    const { rows: [receipt] } = await client.query(
      `INSERT INTO receipts (serial_no, payment_id, bill_id, flat_id, resident_name, month_label, amount, pdf_path)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [serial, payment.id, bill_id, bill.flat_id, resident?.name || 'Resident', monthLabel, amount, pdfPath]
    );

    await client.query('COMMIT');
    return receipt;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

module.exports = router;
