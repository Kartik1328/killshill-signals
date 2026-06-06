const express = require('express');
const router = express.Router();
const controller = require('../controllers/signalController');

router.post('/',          controller.createSignal);
router.get('/',           controller.getAllSignals);
router.get('/stats',      controller.getStats);
router.get('/:id',        controller.getSignalById);
router.get('/:id/status', controller.getLiveStatus);
router.delete('/:id',     controller.deleteSignal);

module.exports = router;
