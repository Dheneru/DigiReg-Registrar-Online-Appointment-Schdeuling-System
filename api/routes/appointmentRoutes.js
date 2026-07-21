const express = require("express");
const router = express.Router();
const controller = require("../controllers/appointmentController");
const { pool } = require("../config/db");
const requireAdmin = require('../middleware/requireAdmin');
const requireAdminOrRegistrar = require('../middleware/requireAdminOrRegistrar');


router.get("/", controller.getAppointments);
router.get("/document-types", controller.getDocumentTypes);
router.get('/document-types/all', requireAdminOrRegistrar, controller.getAllDocumentTypes);
router.post('/document-types', requireAdminOrRegistrar, controller.createDocumentType);
router.put('/document-types/:id', requireAdminOrRegistrar, controller.updateDocumentType);
router.delete('/document-types/:id', requireAdminOrRegistrar, controller.archiveDocumentType);
router.delete('/document-types/:id/hard', requireAdminOrRegistrar, controller.deleteDocumentType);
router.get("/user/:userId", controller.getAppointmentsByUser);
router.post("/", controller.createAppointment);
router.delete("/delete-all", requireAdmin, controller.deleteAllAppointments);

router.get("/timeslots/:date", controller.getAvailableTimeSlots);
router.get("/booked-slots", controller.getBookedSlots);

// Time Slots Collection Routes (dedicated database for time slot management)
router.post("/time-slots/initialize", controller.initializeTimeSlots);
router.post("/time-slots/book", controller.bookTimeSlot);
router.post("/time-slots/release", controller.releaseTimeSlot);
router.get("/time-slots/:date", controller.getTimeSlotsFromCollection);


router.post('/:id/upload-proof', controller.uploadPaymentProof);
router.post('/:id/upload-id-photo', controller.uploadIdPhoto);
router.put('/:id/documents/:docId', controller.updateDocumentStatus);
router.get("/:id", controller.getAppointmentById);
router.put('/:id/cancel', controller.cancelAppointment);
router.put('/:id', controller.updateStatus);
router.delete('/:id', controller.deleteAppointment);

// Appointment statistics endpoint
router.get('/stats/overview', async (req, res) => {
  try {
    const client = await pool.connect();
    
    // Get total appointments
    const totalResult = await client.query(
      'SELECT COUNT(*) as total FROM appointments'
    );
    
    // Get appointments by status
    const statusResult = await client.query(`
      SELECT status, COUNT(*) as count 
      FROM appointments 
      GROUP BY status
    `);
    
    client.release();
    
    const stats = {
      total: parseInt(totalResult.rows[0].total),
      byStatus: {}
    };
    
    statusResult.rows.forEach(row => {
      stats.byStatus[row.status || 'pending'] = parseInt(row.count);
    });
    
    res.json(stats);
  } catch (err) {
    console.error("Appointment stats error:", err);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
