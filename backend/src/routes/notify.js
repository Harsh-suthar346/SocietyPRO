const router      = require('express').Router();
const nodemailer  = require('nodemailer');
const { query }   = require('../../config/db');
const { authenticate, requireAdmin } = require('../middleware/auth');

// Email transporter
const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: parseInt(process.env.SMTP_PORT || '587'),
  secure: false,
  auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
});

function buildEmailHTML(resident, flat_number, month_label, amount, due_date) {
  return `
  <div style="font-family:sans-serif;max-width:520px;margin:auto">
    <div style="background:#2E7D32;color:#fff;padding:24px 32px;border-radius:8px 8px 0 0">
      <h2 style="margin:0;font-size:20px">Sunrise Heights CHS</h2>
      <p style="margin:4px 0 0;opacity:0.85;font-size:13px">Maintenance Reminder</p>
    </div>
    <div style="background:#fff;border:1px solid #e0e0e0;padding:28px 32px;border-radius:0 0 8px 8px">
      <p style="color:#333">Dear <strong>${resident}</strong>,</p>
      <p style="color:#555">This is a friendly reminder that your maintenance fee for <strong>${month_label}</strong> is due.</p>
      <table style="width:100%;border-collapse:collapse;margin:16px 0">
        <tr style="background:#f5f5f5"><td style="padding:10px 14px;color:#666;font-size:13px">Flat No.</td><td style="padding:10px 14px;font-weight:600">${flat_number}</td></tr>
        <tr><td style="padding:10px 14px;color:#666;font-size:13px">Period</td><td style="padding:10px 14px;font-weight:600">${month_label}</td></tr>
        <tr style="background:#f5f5f5"><td style="padding:10px 14px;color:#666;font-size:13px">Amount Due</td><td style="padding:10px 14px;font-weight:600;color:#C62828">₹${parseFloat(amount).toFixed(2)}</td></tr>
        <tr><td style="padding:10px 14px;color:#666;font-size:13px">Due Date</td><td style="padding:10px 14px;font-weight:600">${due_date}</td></tr>
      </table>
      <p style="color:#555;font-size:13px">Please pay at the earliest to avoid late fees. You can pay via UPI at the portal or hand cash to the secretary.</p>
      <p style="color:#888;font-size:12px;margin-top:24px">Sunrise Heights CHS | admin@sunriseheights.in</p>
    </div>
  </div>`;
}

// POST /api/notify/email
router.post('/email', authenticate, requireAdmin, async (req, res) => {
  const { bill_id, flat_ids } = req.body;  // single bill or array of flat_ids for bulk

  let bills = [];
  if (bill_id) {
    const { rows } = await query(
      `SELECT b.*, f.flat_number, u.name, u.email, bc.month, bc.year
       FROM bills b JOIN flats f ON f.id=b.flat_id
       LEFT JOIN users u ON u.flat_id=f.id AND u.role='resident'
       JOIN billing_cycles bc ON bc.id=b.billing_cycle_id WHERE b.id=$1`,
      [bill_id]
    );
    bills = rows;
  } else if (flat_ids && flat_ids.length) {
    // bulk: find latest pending cycle for each flat
    const { rows } = await query(
      `SELECT b.*, f.flat_number, u.name, u.email, bc.month, bc.year
       FROM bills b JOIN flats f ON f.id=b.flat_id
       LEFT JOIN users u ON u.flat_id=f.id AND u.role='resident'
       JOIN billing_cycles bc ON bc.id=b.billing_cycle_id
       WHERE f.flat_number=ANY($1) AND b.status IN ('pending','partial')
       ORDER BY bc.year DESC, bc.month DESC`,
      [flat_ids]
    );
    bills = rows;
  }

  const results = [];
  for (const bill of bills) {
    if (!bill.email) { results.push({ flat_number: bill.flat_number, status: 'no_email' }); continue; }
    try {
      const month_label = new Date(bill.year, bill.month - 1).toLocaleString('en-IN', { month: 'long', year: 'numeric' });
      await transporter.sendMail({
        from: process.env.EMAIL_FROM,
        to: bill.email,
        subject: `Maintenance Due — Flat ${bill.flat_number} — ${month_label}`,
        html: buildEmailHTML(bill.name || 'Resident', bill.flat_number, month_label,
                             bill.total_amount - bill.paid_amount,
                             new Date(bill.due_date).toLocaleDateString('en-IN')),
      });
      await query(
        `INSERT INTO reminder_logs (flat_id, bill_id, channel, sent_by) VALUES ($1,$2,'email',$3)`,
        [bill.flat_id, bill.id, req.user.id]
      );
      results.push({ flat_number: bill.flat_number, status: 'sent' });
    } catch (err) {
      results.push({ flat_number: bill.flat_number, status: 'failed', error: err.message });
    }
  }
  res.json({ results });
});

// POST /api/notify/whatsapp
router.post('/whatsapp', authenticate, requireAdmin, async (req, res) => {
  const { bill_id } = req.body;
  const { rows } = await query(
    `SELECT b.*, f.flat_number, u.name, u.phone, bc.month, bc.year
     FROM bills b JOIN flats f ON f.id=b.flat_id
     LEFT JOIN users u ON u.flat_id=f.id AND u.role='resident'
     JOIN billing_cycles bc ON bc.id=b.billing_cycle_id WHERE b.id=$1`,
    [bill_id]
  );
  if (!rows.length) return res.status(404).json({ error: 'Bill not found' });
  const bill = rows[0];
  if (!bill.phone) return res.status(400).json({ error: 'No phone number on record' });

  const month_label = new Date(bill.year, bill.month - 1).toLocaleString('en-IN', { month: 'long', year: 'numeric' });
  const due = parseFloat(bill.total_amount) - parseFloat(bill.paid_amount);
  const message = `Dear ${bill.name || 'Resident'},\n\nReminder: Your maintenance fee of ₹${due.toFixed(2)} for Flat ${bill.flat_number} (${month_label}) is pending.\n\nDue Date: ${new Date(bill.due_date).toLocaleDateString('en-IN')}\n\nPlease pay at the earliest.\n\n— Sunrise Heights CHS`;

  // Twilio WhatsApp integration
  try {
    const twilio = require('twilio')(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
    await twilio.messages.create({
      from: process.env.TWILIO_WHATSAPP_FROM,
      to:   `whatsapp:+91${bill.phone.replace(/\D/g,'')}`,
      body: message,
    });
    await query(
      `INSERT INTO reminder_logs (flat_id, bill_id, channel, sent_by) VALUES ($1,$2,'whatsapp',$3)`,
      [bill.flat_id, bill.id, req.user.id]
    );
    res.json({ success: true, phone: bill.phone });
  } catch (err) {
    // Twilio not configured — return the message for manual sending
    res.json({ success: false, message, phone: bill.phone, error: 'Twilio not configured — message ready to send manually' });
  }
});

// GET /api/notify/logs
router.get('/logs', authenticate, requireAdmin, async (req, res) => {
  const { rows } = await query(
    `SELECT rl.*, f.flat_number, u.name AS sent_by_name
     FROM reminder_logs rl
     JOIN flats f ON f.id=rl.flat_id
     LEFT JOIN users u ON u.id=rl.sent_by
     ORDER BY rl.sent_at DESC LIMIT 50`
  );
  res.json(rows);
});

module.exports = router;
