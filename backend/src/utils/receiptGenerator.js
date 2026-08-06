const PDFDocument = require('pdfkit');
const fs   = require('fs');
const path = require('path');

const UPLOAD_DIR = process.env.UPLOAD_DIR || './uploads';

/**
 * Generates a PDF receipt and saves it to disk.
 * Returns the relative path of the saved PDF.
 */
async function generateReceipt({ serial, payment, bill, flat_number, resident_name, month_label }) {
  const dir = path.join(UPLOAD_DIR, 'receipts', String(bill.year), String(bill.month).padStart(2, '0'));
  fs.mkdirSync(dir, { recursive: true });

  const filename = `${serial}.pdf`;
  const filepath  = path.join(dir, filename);
  const relPath   = `/uploads/receipts/${bill.year}/${String(bill.month).padStart(2, '0')}/${filename}`;

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A5', margin: 40 });
    const stream = fs.createWriteStream(filepath);
    doc.pipe(stream);

    const W = doc.page.width;
    const green = '#2E7D32';
    const dark  = '#1A1A1A';
    const gray  = '#6B6B6B';

    // ── Header bar ──────────────────────────────
    doc.rect(0, 0, W, 80).fill(green);
    doc.fillColor('#fff').fontSize(18).font('Helvetica-Bold')
       .text('SUNRISE HEIGHTS CHS', 40, 20);
    doc.fontSize(9).font('Helvetica')
       .text('Maintenance Receipt — Official Document', 40, 44);
    doc.text(`Reg. No: MH/MUM/CHS/TC/12345/2018`, 40, 58);

    // ── Serial badge ─────────────────────────────
    doc.roundedRect(W - 160, 90, 120, 36, 6).fill('#EAF5E9').stroke(green);
    doc.fillColor(green).fontSize(8).font('Helvetica-Bold')
       .text('RECEIPT NO.', W - 155, 96);
    doc.fontSize(11).text(serial, W - 155, 108, { width: 110, align: 'center' });

    // ── Flat info block ───────────────────────────
    doc.fillColor(dark).fontSize(22).font('Helvetica-Bold')
       .text(`Flat ${flat_number}`, 40, 95);
    doc.fillColor(gray).fontSize(11).font('Helvetica')
       .text(resident_name, 40, 122);
    doc.text(`${month_label} Maintenance`, 40, 138);

    // ── Divider ───────────────────────────────────
    doc.moveTo(40, 165).lineTo(W - 40, 165).strokeColor('#E0E0E0').lineWidth(1).stroke();

    // ── Details table ─────────────────────────────
    const rows = [
      ['Flat No.',         flat_number],
      ['Floor',            Math.floor(flat_number / 100)],
      ['Resident',         resident_name],
      ['Billing Period',   month_label],
      ['Base Maintenance', `₹${parseFloat(bill.base_amount).toFixed(2)}`],
      ['Special Levy',     `₹${parseFloat(bill.levy_amount || 0).toFixed(2)}`],
      ['Payment Mode',     payment.mode.toUpperCase()],
      ['Reference No.',    payment.reference_no || '—'],
      ['Payment Date',     new Date(payment.paid_at).toLocaleDateString('en-IN', { day:'2-digit', month:'short', year:'numeric' })],
    ];

    let y = 175;
    rows.forEach(([label, value], i) => {
      if (i % 2 === 0) doc.rect(40, y - 3, W - 80, 20).fill('#F8F8F8').stroke('#F0F0F0');
      doc.fillColor(gray).fontSize(9).font('Helvetica').text(label, 48, y + 1);
      doc.fillColor(dark).fontSize(9).font('Helvetica-Bold').text(String(value), 200, y + 1);
      y += 22;
    });

    // ── Amount paid ────────────────────────────────
    doc.rect(40, y + 10, W - 80, 44).fill(green).stroke(green);
    doc.fillColor('#fff').fontSize(11).font('Helvetica').text('TOTAL AMOUNT PAID', 55, y + 20);
    doc.fontSize(20).font('Helvetica-Bold')
       .text(`₹${parseFloat(payment.amount).toFixed(2)}`, W - 170, y + 15);

    // ── Footer ─────────────────────────────────────
    y += 68;
    doc.fillColor(gray).fontSize(8).font('Helvetica')
       .text('This is a computer-generated receipt and does not require a signature.', 40, y, { align: 'center', width: W - 80 });
    doc.text('For queries contact: admin@sunriseheights.in | +91-98765-43210', 40, y + 12, { align: 'center', width: W - 80 });

    // ── Watermark status ──────────────────────────
    if (bill.status === 'paid') {
      doc.save().rotate(-30, { origin: [W / 2, doc.page.height / 2] });
      doc.fillColor(green).opacity(0.08).fontSize(72).font('Helvetica-Bold')
         .text('PAID', W / 2 - 80, doc.page.height / 2 - 40);
      doc.restore();
    }

    doc.end();
    stream.on('finish', () => resolve(relPath));
    stream.on('error', reject);
  });
}

module.exports = { generateReceipt };
