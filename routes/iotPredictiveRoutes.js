// routes/iotPredictiveRoutes.js
const express = require('express');
const router = express.Router();
const controller = require('../controller/iotPredictiveController');
const anthropicMiddleware = require('../middlewares/anthropicMiddleware');

// Ruta de prueba (sin middleware para testing)
router.get('/test', controller.test);

// Aplicar middleware de API key a todas las demás rutas
router.use(anthropicMiddleware.verifyAnthropicApiKey);

// === ANÁLISIS PREDICTIVO PRINCIPAL ===

// Consulta dinámica principal - acepta cualquier pregunta sobre datos IoT
router.post('/consulta-dinamica', controller.procesarConsultaIoT);

// === REPORTES Y ANÁLISIS ===

// Reporte ambiental completo
router.get('/reporte-ambiental', controller.generarReporteAmbiental);

// Dashboard ejecutivo con KPIs
router.get('/dashboard-ejecutivo', controller.generarDashboardExecutivo);

// Métricas en tiempo real
router.get('/metricas-tiempo-real', controller.obtenerMetricasRealTime);

// === DETECCIÓN Y PREDICCIÓN ===

// Detectar anomalías en sensores
router.get('/detectar-anomalias', controller.detectarAnomalias);

// Predicciones de mantenimiento
router.get('/predicciones-mantenimiento', controller.generarPrediccionesMantenimiento);

// === ANÁLISIS ESPECÍFICOS ===

// Análisis de eficiencia energética
router.get('/eficiencia-energetica', controller.analizarEficienciaEnergetica);

// Análisis de confort de ocupantes
router.get('/confort-ocupantes', controller.analizarConfortOcupantes);

// === EXPORTACIÓN DE DATOS ===

// Exportar datos para análisis externo
router.get('/exportar-datos', controller.exportarDatosAnalisis);

module.exports = router;

// === DOCUMENTACIÓN DE LA API ===

/*
=== GUÍA DE USO DE LA API DE ANÁLISIS PREDICTIVO IoT ===

1. CONSULTA DINÁMICA PRINCIPAL:
   POST /api/iot-predictive/consulta-dinamica
   Body: { "query": "¿Qué anomalías hay en los sensores de temperatura?" }
   
   Ejemplos de consultas inteligentes:
   - "Analiza el patrón de temperatura de las últimas 24 horas"
   - "¿Qué sensores requieren mantenimiento preventivo?"
   - "Detecta anomalías en la ocupación de espacios"
   - "Evalúa la eficiencia energética del edificio"
   - "¿Cuáles son las condiciones de confort actuales?"
   - "Predice problemas potenciales en los próximos días"
   - "Genera un reporte ejecutivo del sistema IoT"

2. REPORTES Y DASHBOARDS:
   
   GET /api/iot-predictive/reporte-ambiental?periodo=dia
   - Genera reporte completo del estado ambiental
   - Parámetros: periodo (hora, dia, semana, mes)
   
   GET /api/iot-predictive/dashboard-ejecutivo?periodo=semana
   - Dashboard con KPIs ejecutivos del sistema IoT
   - Incluye métricas clave, tendencias y recomendaciones
   
   GET /api/iot-predictive/metricas-tiempo-real
   - Métricas actuales del sistema (últimos 5 minutos)
   - Estado de sensores, alertas activas, calidad del servicio

3. ANÁLISIS PREDICTIVO:
   
   GET /api/iot-predictive/detectar-anomalias?tipoSensor=temperature&periodo=dia
   - Detecta patrones anómalos en sensores
   - Parámetros: tipoSensor (temperature, occupancy), periodo
   
   GET /api/iot-predictive/predicciones-mantenimiento
   - Predice necesidades de mantenimiento preventivo
   - Basado en histórico de alertas y patrones de fallo

4. ANÁLISIS ESPECÍFICOS:
   
   GET /api/iot-predictive/eficiencia-energetica
   - Análisis de eficiencia energética del edificio
   - Recomendaciones para optimización de HVAC
   
   GET /api/iot-predictive/confort-ocupantes
   - Evaluación de condiciones de confort
   - Análisis de temperatura, humedad y ocupación

5. EXPORTACIÓN:
   
   GET /api/iot-predictive/exportar-datos?formato=csv&periodo=semana&tipoSensor=temperature
   - Exporta datos históricos para análisis externo
   - Formatos: json, csv
   - Filtros por tipo de sensor y periodo

=== PARÁMETROS COMUNES ===

Períodos disponibles:
- hora: Última hora
- dia: Últimas 24 horas
- semana: Últimos 7 días
- mes: Últimos 30 días

Tipos de sensores:
- temperature: Sensores de temperatura
- occupancy: Sensores de ocupación
- humidity: Sensores de humedad
- air_quality: Sensores de calidad del aire

=== RESPUESTAS ===

Estructura estándar de respuestas:
{
  "status": "success|error",
  "analisis": "Análisis generado por IA (para consultas dinámicas)",
  "datosAnalizados": {
    "sensoresConsultados": 25,
    "lecturasAnalizadas": 1500,
    "espaciosAfectados": 8,
    "tipoAnalisis": "predictive"
  },
  "metricas": { ... },
  "alertas": [ ... ],
  "timestamp": "2024-01-15T10:30:00Z"
}

En modo simulación (sin API key):
- simulacion: true
- Los datos son reales pero sin análisis de IA avanzado

=== CASOS DE USO PARA FACILITY MANAGEMENT ===

1. Monitoreo Preventivo:
   - Detección temprana de problemas en sensores
   - Predicción de fallos en equipos HVAC
   - Identificación de espacios con condiciones subóptimas

2. Optimización Energética:
   - Análisis de patrones de temperatura y ocupación
   - Recomendaciones para ahorro energético
   - Identificación de espacios sobreclimatizados

3. Confort y Productividad:
   - Evaluación de condiciones ambientales
   - Optimización de temperatura por zona
   - Análisis de correlación ocupación-confort

4. Mantenimiento Predictivo:
   - Programación de mantenimiento basada en datos
   - Identificación de sensores que requieren calibración
   - Predicción de vida útil de equipos

5. Reportes Ejecutivos:
   - KPIs de facility management
   - Análisis de tendencias a largo plazo
   - ROI de inversiones en eficiencia energética

=== INTEGRACIÓN CON SISTEMAS EXISTENTES ===

El sistema se integra con:
- Gestor de sensores IoT existente
- Base de datos de lecturas (SensorReading)
- Sistema BIM para información espacial
- WebSocket para notificaciones en tiempo real

=== ALERTAS Y NOTIFICACIONES ===

Niveles de severidad:
- baja: Desviaciones menores de parámetros
- media: Condiciones subóptimas sostenidas
- alta: Problemas críticos que requieren acción inmediata

Tipos de alertas:
- valor_extremo: Lecturas fuera de rangos normales
- sensor_inactivo: Sensores sin reportar datos
- calidad_degradada: Alta frecuencia de lecturas con problemas
- tendencia_negativa: Deterioro gradual de condiciones

*/