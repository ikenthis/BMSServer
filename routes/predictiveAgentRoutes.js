// routes/enhancedPredictiveRoutes.js
const express = require('express');
const router = express.Router();
const controller = require('../controller/predictiveAgentController');
const anthropicMiddleware = require('../middlewares/anthropicMiddleware');

// Ruta de prueba (sin middleware para testing)
router.get('/test', controller.test);

// Aplicar middleware de API key a todas las demás rutas
router.use(anthropicMiddleware.verifyAnthropicApiKey);

// === RUTAS PRINCIPALES ===

// Consulta dinámica principal - acepta cualquier pregunta y analiza datos relevantes
router.post('/consulta-dinamica', controller.procesarConsultaDinamica);

// === ANÁLISIS ESPECÍFICOS ===

// Mantenimiento
router.get('/mantenimiento/vencido', controller.analizarMantenimientoVencido);
router.get('/mantenimiento/calendario', controller.generarCalendarioMantenimiento);

// Costos y análisis financiero
router.get('/costos/analisis', controller.analizarCostos);

// Patrones y predicciones
router.get('/patrones/fallos', controller.identificarPatronesFallos);
router.get('/recomendaciones/mejoras', controller.recomendarMejoras);

// Eficiencia energética
router.get('/eficiencia/energetica', controller.analizarEficienciaEnergetica);

// === DATOS Y ESTADÍSTICAS ===

// Estadísticas generales del sistema
router.get('/estadisticas/generales', controller.obtenerEstadisticasGenerales);

// Búsqueda de equipos con filtros
router.get('/equipos/buscar', controller.buscarEquipos);

// Análisis específico de un equipo
router.get('/equipos/:elementUuid/analisis', controller.analizarEquipoEspecifico);

module.exports = router;

// === DOCUMENTACIÓN DE ENDPOINTS ===

/*

=== GUÍA DE USO DE LA API ===

1. CONSULTA DINÁMICA PRINCIPAL:
   POST /api/predictive-agent/consulta-dinamica
   Body: { "query": "¿Qué equipos de climatización necesitan mantenimiento urgente?" }
   
   Ejemplos de consultas:
   - "¿Cuántos equipos HVAC tengo?"
   - "¿Qué equipos tienen mantenimiento vencido?"
   - "Analiza los costos de los sensores de temperatura"
   - "¿Cuáles son los equipos más costosos?"
   - "¿Qué equipos están en el cuarto de máquinas?"
   - "Genera un reporte de mantenimiento para los próximos 3 meses"

2. ANÁLISIS ESPECÍFICOS:
   
   GET /api/predictive-agent/mantenimiento/vencido
   - Analiza equipos con mantenimiento vencido
   
   GET /api/predictive-agent/mantenimiento/calendario?periodo=trimestral
   - Genera calendario optimizado (mensual, trimestral, semestral, anual)
   
   GET /api/predictive-agent/costos/analisis?category=HVAC
   - Analiza costos por categoría (opcional)
   
   GET /api/predictive-agent/patrones/fallos
   - Identifica patrones en fallos recurrentes
   
   GET /api/predictive-agent/recomendaciones/mejoras
   - Sugiere mejoras basadas en análisis completo
   
   GET /api/predictive-agent/eficiencia/energetica
   - Analiza eficiencia energética

3. DATOS Y BÚSQUEDAS:
   
   GET /api/predictive-agent/estadisticas/generales
   - Estadísticas generales del sistema
   
   GET /api/predictive-agent/equipos/buscar?search=bomba&category=HVAC&maintenanceStatus=vencido
   - Busca equipos con filtros múltiples
   
   GET /api/predictive-agent/equipos/{elementUuid}/analisis
   - Análisis detallado de un equipo específico

=== PARÁMETROS DE BÚSQUEDA ===

Para /equipos/buscar:
- search: texto libre para buscar en nombre, tipo o ubicación
- category: HVAC, Sensors, Electrical, Lighting
- elementType: tipo específico (Chiller, Pump, etc.)
- location: filtro por ubicación
- manufacturer: filtro por fabricante
- maintenanceStatus: vencido, proximo, programado, sinProgramar
- limit: número máximo de resultados (default: 20)

=== RESPUESTAS ===

Todas las respuestas incluyen:
- status: 'success' o 'error'
- resultado: análisis generado por IA (para consultas dinámicas)
- data: datos estructurados (para endpoints específicos)
- datosAnalizados: metadatos sobre la consulta procesada

En modo simulación (sin API key):
- simulacion: true
- Los datos de MongoDB son reales, pero sin análisis de IA

*/