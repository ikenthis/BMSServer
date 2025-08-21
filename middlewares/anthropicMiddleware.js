// middlewares/anthropicMiddleware.js
/**
 * Middleware simplificado para gestionar la API key de Claude
 */

// Middleware para verificar y configurar la API key
exports.verifyAnthropicApiKey = (req, res, next) => {
  console.log('⚙️ Verificando API key de Anthropic');
  
  // Intentar obtener la API key de las variables de entorno
  const apiKey = process.env.ANTHROPIC_API_KEY;
  
  if (apiKey) {
    // Guardar la API key en el objeto request para usarla después
    req.anthropicApiKey = apiKey;
    console.log('✓ API key obtenida de variables de entorno');
    return next();
  }
  
  // Si no hay API key, imprimir un warning pero continuar
  console.log('⚠️ API key de Anthropic no encontrada, usando simulación');
  req.simulationMode = true; // Modo de simulación
  next();
};

// Función auxiliar para obtener la API key
exports.getAnthropicApiKey = (req) => {
  return req.anthropicApiKey || process.env.ANTHROPIC_API_KEY;
};