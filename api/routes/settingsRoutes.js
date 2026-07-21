const express = require('express');
const router = express.Router();
const settingsController = require('../controllers/settingsController');
const requireRegistrar = require('../middleware/requireRegistrar');

// GET  /api/settings       – anyone can read (students need credentials)
router.get('/', settingsController.getSettings);

// PUT  /api/settings       – registrar only
router.put('/', requireRegistrar, settingsController.updateSettings);

module.exports = router;
