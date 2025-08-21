// middleware/authDummyMiddleware.js
/**
 * Middleware de autenticación simulado para desarrollo
 * Esto permite probar las rutas sin necesidad de autenticación real
 * IMPORTANTE: Reemplaza esto con tu middleware de autenticación real en producción
 */

exports.protect = (req, res, next) => {
  console.log('⚠️ Usando middleware de autenticación simulado');
  // Simular un usuario autenticado
  req.user = {
    id: 'dummy-user-id',
    email: 'usuario.simulado@ejemplo.com',
    name: 'Usuario Simulado',
    role: 'admin'
  };
  next();
};