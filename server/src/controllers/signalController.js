const signalService = require('../services/signalService');

async function createSignal(req, res, next) {
  try {
    const signal = await signalService.createSignal(req.body);
    res.status(201).json({ success: true, data: signal });
  } catch (err) {
    next(err);
  }
}

async function getAllSignals(req, res, next) {
  try {
    const signals = await signalService.getAllSignals();
    res.json({ success: true, data: signals });
  } catch (err) {
    next(err);
  }
}

async function getSignalById(req, res, next) {
  try {
    const signal = await signalService.getSignalById(req.params.id);
    res.json({ success: true, data: signal });
  } catch (err) {
    next(err);
  }
}

async function getLiveStatus(req, res, next) {
  try {
    const status = await signalService.getLiveStatus(req.params.id);
    res.json({ success: true, data: status });
  } catch (err) {
    next(err);
  }
}

async function deleteSignal(req, res, next) {
  try {
    await signalService.deleteSignal(req.params.id);
    res.json({ success: true, message: 'Signal deleted' });
  } catch (err) {
    next(err);
  }
}

async function getStats(req, res, next) {
  try {
    const stats = await signalService.getStats();
    res.json({ success: true, data: stats });
  } catch (err) {
    next(err);
  }
}

module.exports = { createSignal, getAllSignals, getSignalById, getLiveStatus, deleteSignal, getStats };
