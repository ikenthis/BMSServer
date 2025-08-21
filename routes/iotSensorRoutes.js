// routes/iotSensorRoutes.js
const express = require('express');
const router = express.Router();
const controller = require('../controller/iotSensorController');

// Middleware de autenticación opcional - comentar si no existe
// const authController = require('../controller/authController');
// router.use(authController.protect);

// === GESTIÓN DE SENSORES ===

// Obtener todos los sensores
router.get('/sensors', controller.getAllSensors);

// Obtener sensores por tipo
router.get('/sensors/type/:type', controller.getSensorsByType);

// Obtener sensores por espacio
router.get('/sensors/space/:spaceGuid', controller.getSensorsBySpace);

// Obtener sensores con error
router.get('/sensors/errors', controller.getErrorSensors);

// Obtener un sensor específico
router.get('/sensors/:sensorId', controller.getSensor);

// Crear un nuevo sensor
router.post('/sensors', controller.createSensor);

// Actualizar configuración de un sensor
router.patch('/sensors/:sensorId', controller.updateSensor);

// Eliminar un sensor
router.delete('/sensors/:sensorId', controller.deleteSensor);

// === CONTROL DE SENSORES ===

// Iniciar un sensor
router.post('/sensors/:sensorId/start', controller.startSensor);

// Detener un sensor
router.post('/sensors/:sensorId/stop', controller.stopSensor);

// Reiniciar un sensor
router.post('/sensors/:sensorId/reset', controller.resetSensor);

// Iniciar todos los sensores
router.post('/sensors/control/start-all', controller.startAllSensors);

// Detener todos los sensores
router.post('/sensors/control/stop-all', controller.stopAllSensors);

// Reiniciar todos los sensores con error
router.post('/sensors/control/reset-errors', controller.resetErrorSensors);

// Establecer recuperación automática
router.post('/sensors/control/auto-recovery', controller.setAutoRecovery);

// === LECTURAS Y DATOS ===

// Obtener últimas lecturas de un sensor
router.get('/sensors/:sensorId/readings', controller.getSensorReadings);

// Obtener lecturas en un rango de tiempo
router.get('/sensors/:sensorId/readings/range', controller.getReadingsByTimeRange);

// Obtener estadísticas de un sensor
router.get('/sensors/:sensorId/statistics', controller.getSensorStatistics);

// Obtener promedios horarios
router.get('/sensors/:sensorId/hourly', controller.getHourlyAverages);

// Obtener promedios diarios
router.get('/sensors/:sensorId/daily', controller.getDailyAverages);

// === ANÁLISIS Y ALERTAS ===

// Obtener alertas activas
router.get('/alerts', controller.getActiveAlerts);

// Obtener alertas de un sensor
router.get('/sensors/:sensorId/alerts', controller.getSensorAlerts);

// Detectar anomalías
router.get('/sensors/:sensorId/anomalies', controller.detectAnomalies);

// === ESPACIOS Y AMBIENTE ===

// Obtener condiciones ambientales de un espacio
router.get('/spaces/:spaceGuid/environment', controller.getSpaceEnvironment);

// Obtener resumen de todos los espacios
router.get('/spaces/summary', controller.getSpacesSummary);

// === SISTEMA Y MONITOREO ===

// Estado general del sistema
router.get('/system/status', controller.getSystemStatus);

// Dashboard en tiempo real
router.get('/dashboard', controller.getDashboardData);

// === SIMULACIÓN (solo desarrollo) ===

if (process.env.NODE_ENV === 'development') {
  // Simular cambio de temperatura
  router.post('/simulate/temperature/:sensorId', controller.simulateTemperatureChange);
  
  // Simular evento de ocupación
  router.post('/simulate/occupancy/:sensorId', controller.simulateOccupancyEvent);
  
  // Cambiar factor ambiental
  router.post('/simulate/environment/:sensorId', controller.setEnvironmentalFactor);
  
  // Crear sensores de prueba
  router.post('/simulate/create-test-sensors', controller.createTestSensors);
}

// === EXPORTACIÓN DE DATOS ===

// Exportar datos a CSV
router.get('/export/csv', controller.exportDataToCSV);

// Exportar estadísticas
router.get('/export/statistics', controller.exportStatistics);

module.exports = router;

// === DOCUMENTACIÓN DE LA API ===

/*
=== ENDPOINTS DE SENSORES IoT ===

1. GESTIÓN DE SENSORES:
   GET    /api/iot/sensors                    - Lista todos los sensores
   GET    /api/iot/sensors/type/:type         - Sensores por tipo (temperature, occupancy)
   GET    /api/iot/sensors/space/:spaceGuid   - Sensores de un espacio
   GET    /api/iot/sensors/errors             - Sensores con error
   GET    /api/iot/sensors/:sensorId          - Detalles de un sensor
   POST   /api/iot/sensors                    - Crear nuevo sensor
   PATCH  /api/iot/sensors/:sensorId          - Actualizar sensor
   DELETE /api/iot/sensors/:sensorId          - Eliminar sensor

2. CONTROL:
   POST   /api/iot/sensors/:sensorId/start    - Iniciar sensor
   POST   /api/iot/sensors/:sensorId/stop     - Detener sensor
   POST   /api/iot/sensors/:sensorId/reset    - Reiniciar sensor (nuevo)
   POST   /api/iot/sensors/control/start-all  - Iniciar todos
   POST   /api/iot/sensors/control/stop-all   - Detener todos
   POST   /api/iot/sensors/control/reset-errors - Reiniciar sensores con error (nuevo)
   POST   /api/iot/sensors/control/auto-recovery - Establecer recuperación automática (nuevo)

3. LECTURAS:
   GET    /api/iot/sensors/:sensorId/readings - Últimas lecturas
   GET    /api/iot/sensors/:sensorId/readings/range?start=&end= - Rango de tiempo
   GET    /api/iot/sensors/:sensorId/statistics - Estadísticas
   GET    /api/iot/sensors/:sensorId/hourly   - Promedios por hora
   GET    /api/iot/sensors/:sensorId/daily    - Promedios diarios

4. ALERTAS:
   GET    /api/iot/alerts                     - Todas las alertas activas
   GET    /api/iot/sensors/:sensorId/alerts   - Alertas de un sensor
   GET    /api/iot/sensors/:sensorId/anomalies - Detectar anomalías

5. ESPACIOS:
   GET    /api/iot/spaces/:spaceGuid/environment - Ambiente del espacio
   GET    /api/iot/spaces/summary             - Resumen de espacios

6. SISTEMA:
   GET    /api/iot/system/status              - Estado del sistema
   GET    /api/iot/dashboard                  - Datos para dashboard

=== FORMATO DE DATOS ===

Crear sensor (POST /api/iot/sensors):
{
  "sensorId": "TEMP-001",
  "name": "Sensor Temperatura Sala Principal",
  "type": "temperature",
  "location": {
    "spaceGuid": "guid-del-espacio",
    "spaceName": "Sala Principal",
    "floor": "Planta 1",
    "zone": "Norte"
  },
  "config": {
    "samplingInterval": 60000,
    "baseTemperature": 22,
    "thresholds": {
      "min": 18,
      "max": 26,
      "warning": { "min": 19, "max": 25 },
      "critical": { "min": 15, "max": 30 }
    }
  }
}

Establecer recuperación automática (POST /api/iot/sensors/control/auto-recovery):
{
  "enabled": true  // o false para desactivar
}

Respuesta de lectura:
{
  "sensorId": "TEMP-001",
  "value": 22.5,
  "unit": "°C",
  "quality": "good",
  "timestamp": "2024-01-15T10:30:00Z",
  "location": { ... },
  "additionalData": { ... }
}

=== QUERY PARAMETERS ===

Para lecturas por rango:
- start: fecha inicio (ISO 8601)
- end: fecha fin (ISO 8601)
- limit: número máximo de resultados

Para estadísticas:
- hours: últimas N horas (default: 24)
- days: últimos N días (para daily averages)

=== WEBSOCKET EVENTS ===

El sistema emite eventos en tiempo real:
- sensorReading: nueva lectura
- sensorAlert: alerta generada
- sensorError: error en sensor
- sensorReset: sensor reiniciado
- sensorRecovered: sensor recuperado
- systemStatus: actualización de estado

*/