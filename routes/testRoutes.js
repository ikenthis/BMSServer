// routes/testRoutes.js
const express = require('express');
const router = express.Router();
const dummyAuth = require('../middlewares/dummyAuth');

// Aplicar middleware de autenticación
router.use(dummyAuth.protect);

// Ruta de prueba simple
router.get('/test', (req, res) => {
  res.json({ message: 'Test route works!' });
});

module.exports = router;