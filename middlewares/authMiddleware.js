// middleware/authMiddleware.js
const authMiddleware = (req, res, next) => {
  // Middleware simulado para desarrollo
  console.log('Autenticación simulada activa');
  next(); // Continúa con la siguiente función
};

module.exports = authMiddleware;