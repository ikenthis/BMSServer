// middleware/dummyAuth.js
// Middleware de autenticación ultra simple
exports.protect = (req, res, next) => {
  // Simular un usuario autenticado
  req.user = { id: 'dummy-user' };
  next();
};