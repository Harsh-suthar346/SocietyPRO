const express = require('express');
const { body } = require('express-validator');
const { query } = require('../../config/db');
const { authenticate, requireAdmin } = require('../middleware/auth');
const router = express.Router();

// GET /api/amenities (All users can see)
router.get('/', authenticate, async (req, res) => {
  try {
    const { rows } = await query('SELECT * FROM amenities WHERE is_active=true ORDER BY name');
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/amenities/bookings (Admins see all, residents see theirs)
router.get('/bookings', authenticate, async (req, res) => {
  try {
    let sql = `
      SELECT b.*, a.name as amenity_name, f.flat_number, u.name as booked_by_name
      FROM amenity_bookings b
      JOIN amenities a ON a.id = b.amenity_id
      JOIN flats f ON f.id = b.flat_id
      JOIN users u ON u.id = b.booked_by
      WHERE b.booking_date >= CURRENT_DATE
    `;
    const params = [];

    if (req.user.role === 'resident') {
      sql += ` AND b.flat_id = $1`;
      params.push(req.user.flat_id);
    }
    sql += ` ORDER BY b.booking_date, b.start_time`;

    const { rows } = await query(sql, params);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/amenities/book (Resident books an amenity)
router.post('/book', authenticate, [
  body('amenity_id').isInt(),
  body('booking_date').isDate(),
  body('start_time').matches(/^([01]\d|2[0-3]):?([0-5]\d)$/),
  body('end_time').matches(/^([01]\d|2[0-3]):?([0-5]\d)$/),
], async (req, res) => {
  const { amenity_id, booking_date, start_time, end_time } = req.body;
  if (req.user.role !== 'resident') return res.status(403).json({ error: 'Only residents can book amenities' });

  try {
    // Check if slot is taken
    const { rows: conflict } = await query(
      `SELECT id FROM amenity_bookings 
       WHERE amenity_id=$1 AND booking_date=$2 AND status='confirmed'
       AND ((start_time < $4 AND end_time > $3))`,
      [amenity_id, booking_date, start_time, end_time]
    );

    if (conflict.length > 0) return res.status(400).json({ error: 'This time slot is already booked' });

    // Get fee
    const { rows: [amenity] } = await query('SELECT booking_fee FROM amenities WHERE id=$1', [amenity_id]);
    
    const { rows: [booking] } = await query(
      `INSERT INTO amenity_bookings (amenity_id, flat_id, booked_by, booking_date, start_time, end_time, fee_amount)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [amenity_id, req.user.flat_id, req.user.id, booking_date, start_time, end_time, amenity.booking_fee]
    );

    res.status(201).json({ success: true, booking });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/amenities/bookings/:id/cancel
router.put('/bookings/:id/cancel', authenticate, async (req, res) => {
  try {
    // Verify ownership or admin
    const { rows: [booking] } = await query(`SELECT * FROM amenity_bookings WHERE id=$1`, [req.params.id]);
    if (!booking) return res.status(404).json({ error: 'Booking not found' });
    
    if (req.user.role !== 'admin' && booking.flat_id !== req.user.flat_id) {
      return res.status(403).json({ error: 'Cannot cancel this booking' });
    }

    await query(`UPDATE amenity_bookings SET status='cancelled' WHERE id=$1`, [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
