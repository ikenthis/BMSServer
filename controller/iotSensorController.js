// controller/iotSensorController.js
const IoTSensor = require('../model/iotSensor');
const SensorReading = require('../model/SensorReading');
const sensorManager = require('../utils/sensors/sensorManager');

// Función helper para manejar errores async
const catchAsync = (fn) => {
  return (req, res, next) => {
    fn(req, res, next).catch(next);
  };
};

// Clase simple de error si no existe AppError
class AppError extends Error {
  constructor(message, statusCode) {
    super(message);
    this.statusCode = statusCode;
    this.status = `${statusCode}`.startsWith('4') ? 'fail' : 'error';
    this.isOperational = true;
    
    Error.captureStackTrace(this, this.constructor);
  }
}

// === GESTIÓN DE SENSORES ===

exports.getAllSensors = catchAsync(async (req, res, next) => {
  const { type, status, spaceGuid, limit = 100, skip = 0 } = req.query;
  
  // Construir filtros
  const filters = { isActive: true };
  if (type) filters.type = type;
  if (status) filters.status = status;
  if (spaceGuid) filters['location.spaceGuid'] = spaceGuid;
  
  const sensors = await IoTSensor.find(filters)
    .limit(parseInt(limit))
    .skip(parseInt(skip))
    .sort({ createdAt: -1 });
  
  const total = await IoTSensor.countDocuments(filters);
  
  res.status(200).json({
    status: 'success',
    results: sensors.length,
    total,
    data: { sensors }
  });
});

exports.getSensorsByType = catchAsync(async (req, res, next) => {
  const { type } = req.params;
  
  const sensors = await IoTSensor.find({ 
    type, 
    isActive: true 
  }).sort({ name: 1 });
  
  res.status(200).json({
    status: 'success',
    results: sensors.length,
    data: { sensors }
  });
});

exports.getSensorsBySpace = catchAsync(async (req, res, next) => {
  const { spaceGuid } = req.params;
  
  const sensors = await IoTSensor.find({ 
    'location.spaceGuid': spaceGuid,
    isActive: true 
  }).sort({ type: 1, name: 1 });
  
  // Obtener última lectura de cada sensor
  const sensorsWithReadings = await Promise.all(
    sensors.map(async (sensor) => {
      const lastReading = await SensorReading.findOne({ 
        sensorId: sensor.sensorId 
      }).sort({ timestamp: -1 });
      
      return {
        ...sensor.toObject(),
        currentReading: lastReading
      };
    })
  );
  
  res.status(200).json({
    status: 'success',
    results: sensorsWithReadings.length,
    data: { sensors: sensorsWithReadings }
  });
});

exports.getSensor = catchAsync(async (req, res, next) => {
  const { sensorId } = req.params;
  
  const sensor = await IoTSensor.findOne({ sensorId });
  
  if (!sensor) {
    return next(new AppError('Sensor no encontrado', 404));
  }
  
  // Obtener estadísticas básicas
  const stats = await SensorReading.aggregate([
    {
      $match: {
        sensorId,
        timestamp: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) }
      }
    },
    {
      $group: {
        _id: null,
        avgValue: { $avg: '$value' },
        minValue: { $min: '$value' },
        maxValue: { $max: '$value' },
        totalReadings: { $sum: 1 }
      }
    }
  ]);
  
  res.status(200).json({
    status: 'success',
    data: { 
      sensor,
      statistics: stats[0] || null
    }
  });
});

exports.createSensor = catchAsync(async (req, res, next) => {
  const sensorConfig = req.body;
  
  // Validar que no exista
  const existingSensor = await IoTSensor.findOne({ 
    sensorId: sensorConfig.sensorId 
  });
  
  if (existingSensor) {
    return next(new AppError('El sensor ya existe', 400));
  }
  
  // Crear en el gestor de sensores
  const sensor = await sensorManager.createSensor(sensorConfig);
  
  // Iniciar automáticamente si se solicita
  if (sensorConfig.autoStart) {
    await sensorManager.startSensor(sensorConfig.sensorId);
  }
  
  res.status(201).json({
    status: 'success',
    data: { sensor: sensor.dbSensor }
  });
});

exports.updateSensor = catchAsync(async (req, res, next) => {
  const { sensorId } = req.params;
  const updates = req.body;
  
  // Campos que no se pueden actualizar
  delete updates.sensorId;
  delete updates._id;
  delete updates.createdAt;
  
  const sensor = await IoTSensor.findOneAndUpdate(
    { sensorId },
    updates,
    { new: true, runValidators: true }
  );
  
  if (!sensor) {
    return next(new AppError('Sensor no encontrado', 404));
  }
  
  // Si el sensor está activo en el gestor, actualizar configuración
  const activeSensor = sensorManager.getSensor(sensorId);
  if (activeSensor && updates.config) {
    Object.assign(activeSensor.config, updates.config);
  }
  
  res.status(200).json({
    status: 'success',
    data: { sensor }
  });
});

exports.deleteSensor = catchAsync(async (req, res, next) => {
  const { sensorId } = req.params;
  
  // Remover del gestor si está activo
  try {
    await sensorManager.removeSensor(sensorId);
  } catch (error) {
    console.log('Sensor no estaba activo en el gestor');
  }
  
  // Marcar como inactivo en la base de datos
  const sensor = await IoTSensor.findOneAndUpdate(
    { sensorId },
    { isActive: false, status: 'inactive' },
    { new: true }
  );
  
  if (!sensor) {
    return next(new AppError('Sensor no encontrado', 404));
  }
  
  res.status(200).json({
    status: 'success',
    message: 'Sensor eliminado correctamente'
  });
});

// === CONTROL DE SENSORES ===

exports.startSensor = catchAsync(async (req, res, next) => {
  const { sensorId } = req.params;
  
  // Verificar si existe en la DB
  const dbSensor = await IoTSensor.findOne({ sensorId });
  if (!dbSensor) {
    return next(new AppError('Sensor no encontrado', 404));
  }
  
  // Verificar si ya está en el gestor
  let sensor = sensorManager.getSensor(sensorId);
  
  if (!sensor) {
    // Crear el sensor en el gestor
    const config = {
      sensorId: dbSensor.sensorId,
      name: dbSensor.name,
      type: dbSensor.type,
      location: dbSensor.location,
      ...dbSensor.config
    };
    
    sensor = await sensorManager.createSensor(config);
  }
  
  // Iniciar el sensor
  await sensorManager.startSensor(sensorId);
  
  res.status(200).json({
    status: 'success',
    message: 'Sensor iniciado correctamente'
  });
});

exports.stopSensor = catchAsync(async (req, res, next) => {
  const { sensorId } = req.params;
  
  await sensorManager.stopSensor(sensorId);
  
  res.status(200).json({
    status: 'success',
    message: 'Sensor detenido correctamente'
  });
});

exports.startAllSensors = catchAsync(async (req, res, next) => {
  await sensorManager.startAll();
  
  res.status(200).json({
    status: 'success',
    message: 'Todos los sensores iniciados',
    count: sensorManager.sensors.size
  });
});

exports.stopAllSensors = catchAsync(async (req, res, next) => {
  await sensorManager.stopAll();
  
  res.status(200).json({
    status: 'success',
    message: 'Todos los sensores detenidos',
    count: sensorManager.sensors.size
  });
});

// === LECTURAS Y DATOS ===

exports.getSensorReadings = catchAsync(async (req, res, next) => {
  const { sensorId } = req.params;
  const { limit = 100 } = req.query;
  
  const readings = await SensorReading.find({ sensorId })
    .sort({ timestamp: -1 })
    .limit(parseInt(limit));
  
  res.status(200).json({
    status: 'success',
    results: readings.length,
    data: { readings }
  });
});

exports.getReadingsByTimeRange = catchAsync(async (req, res, next) => {
  const { sensorId } = req.params;
  const { start, end, limit = 1000 } = req.query;
  
  if (!start || !end) {
    return next(new AppError('start y end son requeridos', 400));
  }
  
  const readings = await SensorReading.find({
    sensorId,
    timestamp: {
      $gte: new Date(start),
      $lte: new Date(end)
    }
  })
    .sort({ timestamp: -1 })
    .limit(parseInt(limit));
  
  res.status(200).json({
    status: 'success',
    results: readings.length,
    data: { readings }
  });
});

exports.getSensorStatistics = catchAsync(async (req, res, next) => {
  const { sensorId } = req.params;
  const { hours = 24 } = req.query;
  
  const sensor = sensorManager.getSensor(sensorId);
  
  if (sensor && sensor.getStatistics) {
    const stats = await sensor.getStatistics(parseInt(hours));
    
    res.status(200).json({
      status: 'success',
      data: { statistics: stats }
    });
  } else {
    // Obtener estadísticas directamente de la DB
    const startTime = new Date(Date.now() - parseInt(hours) * 60 * 60 * 1000);
    
    const stats = await SensorReading.aggregate([
      {
        $match: {
          sensorId,
          timestamp: { $gte: startTime }
        }
      },
      {
        $group: {
          _id: null,
          avgValue: { $avg: '$value' },
          minValue: { $min: '$value' },
          maxValue: { $max: '$value' },
          totalReadings: { $sum: 1 },
          goodReadings: {
            $sum: { $cond: [{ $eq: ['$quality', 'good'] }, 1, 0] }
          },
          warningReadings: {
            $sum: { $cond: [{ $eq: ['$quality', 'warning'] }, 1, 0] }
          },
          criticalReadings: {
            $sum: { $cond: [{ $eq: ['$quality', 'critical'] }, 1, 0] }
          }
        }
      }
    ]);
    
    res.status(200).json({
      status: 'success',
      data: { statistics: stats[0] || {} }
    });
  }
});

exports.getHourlyAverages = catchAsync(async (req, res, next) => {
  const { sensorId } = req.params;
  const { hours = 24 } = req.query;
  
  const averages = await SensorReading.getHourlyAverages(
    sensorId, 
    parseInt(hours)
  );
  
  res.status(200).json({
    status: 'success',
    results: averages.length,
    data: { hourlyAverages: averages }
  });
});

exports.getDailyAverages = catchAsync(async (req, res, next) => {
  const { sensorId } = req.params;
  const { days = 30 } = req.query;
  
  const averages = await SensorReading.getDailyAverages(
    sensorId, 
    parseInt(days)
  );
  
  res.status(200).json({
    status: 'success',
    results: averages.length,
    data: { dailyAverages: averages }
  });
});

// === ANÁLISIS Y ALERTAS ===

exports.getActiveAlerts = catchAsync(async (req, res, next) => {
  const { hours = 1 } = req.query;
  
  const startTime = new Date(Date.now() - parseInt(hours) * 60 * 60 * 1000);
  
  const alerts = await SensorReading.find({
    quality: { $in: ['warning', 'critical'] },
    timestamp: { $gte: startTime }
  })
    .sort({ timestamp: -1 })
    .populate('sensorId', 'name type location');
  
  // Agrupar por sensor
  const alertsBySensor = {};
  alerts.forEach(alert => {
    const sensorKey = alert.sensorId;
    if (!alertsBySensor[sensorKey]) {
      alertsBySensor[sensorKey] = {
        sensor: alert.sensorId,
        alerts: []
      };
    }
    alertsBySensor[sensorKey].alerts.push(alert);
  });
  
  res.status(200).json({
    status: 'success',
    totalAlerts: alerts.length,
    sensorsAffected: Object.keys(alertsBySensor).length,
    data: { 
      alerts,
      alertsBySensor: Object.values(alertsBySensor)
    }
  });
});

exports.getSensorAlerts = catchAsync(async (req, res, next) => {
  const { sensorId } = req.params;
  const { hours = 24, quality } = req.query;
  
  const startTime = new Date(Date.now() - parseInt(hours) * 60 * 60 * 1000);
  
  const filters = {
    sensorId,
    timestamp: { $gte: startTime }
  };
  
  if (quality) {
    filters.quality = quality;
  } else {
    filters.quality = { $in: ['warning', 'critical'] };
  }
  
  const alerts = await SensorReading.find(filters)
    .sort({ timestamp: -1 });
  
  res.status(200).json({
    status: 'success',
    results: alerts.length,
    data: { alerts }
  });
});

exports.detectAnomalies = catchAsync(async (req, res, next) => {
  const { sensorId } = req.params;
  const { threshold = 2 } = req.query;
  
  const anomalies = await SensorReading.detectAnomalies(
    sensorId, 
    parseFloat(threshold)
  );
  
  res.status(200).json({
    status: 'success',
    results: anomalies.length,
    data: { anomalies }
  });
});

// === ESPACIOS Y AMBIENTE ===

exports.getSpaceEnvironment = catchAsync(async (req, res, next) => {
  const { spaceGuid } = req.params;
  
  const environment = await sensorManager.getSpaceEnvironment(spaceGuid);
  
  if (!environment) {
    return next(new AppError('No se pudo obtener el ambiente del espacio', 500));
  }
  
  res.status(200).json({
    status: 'success',
    data: { environment }
  });
});

exports.getSpacesSummary = catchAsync(async (req, res, next) => {
  // Obtener todos los espacios con sensores
  const spaces = await IoTSensor.aggregate([
    {
      $match: { isActive: true }
    },
    {
      $group: {
        _id: '$location.spaceGuid',
        spaceName: { $first: '$location.spaceName' },
        floor: { $first: '$location.floor' },
        sensorCount: { $sum: 1 },
        sensorTypes: { $addToSet: '$type' }
      }
    }
  ]);
  
  // Para cada espacio, obtener condiciones actuales
  const spacesWithConditions = await Promise.all(
    spaces.map(async (space) => {
      const conditions = await sensorManager.getSpaceEnvironment(space._id);
      return {
        ...space,
        currentConditions: conditions?.conditions || {}
      };
    })
  );
  
  res.status(200).json({
    status: 'success',
    results: spacesWithConditions.length,
    data: { spaces: spacesWithConditions }
  });
});

// === SISTEMA Y MONITOREO ===

exports.getSystemStatus = catchAsync(async (req, res, next) => {
  const status = await sensorManager.getSystemStatus();
  
  res.status(200).json({
    status: 'success',
    data: { systemStatus: status }
  });
});

exports.getDashboardData = catchAsync(async (req, res, next) => {
  const { hours = 1 } = req.query;
  const startTime = new Date(Date.now() - parseInt(hours) * 60 * 60 * 1000);
  
  // Obtener datos para dashboard
  const [systemStatus, recentAlerts, sensorSummary] = await Promise.all([
    sensorManager.getSystemStatus(),
    
    SensorReading.find({
      quality: { $in: ['warning', 'critical'] },
      timestamp: { $gte: startTime }
    })
      .sort({ timestamp: -1 })
      .limit(10),
    
    IoTSensor.aggregate([
      {
        $match: { isActive: true }
      },
      {
        $group: {
          _id: '$type',
          count: { $sum: 1 },
          activeCount: {
            $sum: { $cond: [{ $eq: ['$status', 'active'] }, 1, 0] }
          }
        }
      }
    ])
  ]);
  
  // Obtener lecturas recientes por tipo
  const recentReadingsByType = {};
  for (const typeGroup of sensorSummary) {
    const readings = await SensorReading.find({
      sensorType: typeGroup._id,
      timestamp: { $gte: startTime }
    })
      .sort({ timestamp: -1 })
      .limit(100);
    
    if (readings.length > 0) {
      const values = readings.map(r => r.value);
      recentReadingsByType[typeGroup._id] = {
        count: readings.length,
        average: values.reduce((a, b) => a + b, 0) / values.length,
        min: Math.min(...values),
        max: Math.max(...values),
        latest: readings[0]
      };
    }
  }
  
  res.status(200).json({
    status: 'success',
    data: {
      systemStatus,
      recentAlerts,
      sensorSummary,
      recentReadingsByType,
      timestamp: new Date()
    }
  });
});

// === SIMULACIÓN ===

exports.simulateTemperatureChange = catchAsync(async (req, res, next) => {
  const { sensorId } = req.params;
  const { change } = req.body;
  
  if (!change || typeof change !== 'number') {
    return next(new AppError('change debe ser un número', 400));
  }
  
  await sensorManager.simulateTemperatureChange(sensorId, change);
  
  res.status(200).json({
    status: 'success',
    message: `Temperatura ajustada en ${change}°C`
  });
});

exports.simulateOccupancyEvent = catchAsync(async (req, res, next) => {
  const { sensorId } = req.params;
  const { eventType, count = 1 } = req.body;
  
  if (!eventType || !['entry', 'exit'].includes(eventType)) {
    return next(new AppError('eventType debe ser "entry" o "exit"', 400));
  }
  
  await sensorManager.simulateOccupancyEvent(sensorId, eventType, count);
  
  res.status(200).json({
    status: 'success',
    message: `Evento ${eventType} simulado con ${count} personas`
  });
});

exports.setEnvironmentalFactor = catchAsync(async (req, res, next) => {
  const { sensorId } = req.params;
  const { factor, value } = req.body;
  
  await sensorManager.setEnvironmentalFactor(sensorId, factor, value);
  
  res.status(200).json({
    status: 'success',
    message: `Factor ${factor} actualizado a ${value}`
  });
});

exports.createTestSensors = catchAsync(async (req, res, next) => {
  const { spaceGuid, spaceName = 'Espacio de Prueba' } = req.body;
  
  if (!spaceGuid) {
    return next(new AppError('spaceGuid es requerido', 400));
  }
  
  // Crear sensores de prueba
  const testSensors = [
    {
      sensorId: `TEMP-TEST-${Date.now()}`,
      name: 'Sensor Temperatura Prueba',
      type: 'temperature',
      location: {
        spaceGuid,
        spaceName,
        floor: 'Planta Test',
        zone: 'Zona Test'
      },
      config: {
        baseTemperature: 22,
        samplingInterval: 30000
      }
    },
    {
      sensorId: `OCC-TEST-${Date.now()}`,
      name: 'Sensor Ocupación Prueba',
      type: 'occupancy',
      location: {
        spaceGuid,
        spaceName,
        floor: 'Planta Test',
        zone: 'Zona Test'
      },
      config: {
        maxCapacity: 50,
        samplingInterval: 30000
      }
    }
  ];
  
  const createdSensors = [];
  
  for (const sensorConfig of testSensors) {
    try {
      const sensor = await sensorManager.createSensor(sensorConfig);
      await sensorManager.startSensor(sensorConfig.sensorId);
      createdSensors.push(sensor.dbSensor);
    } catch (error) {
      console.error('Error creando sensor de prueba:', error);
    }
  }
  
  res.status(201).json({
    status: 'success',
    message: 'Sensores de prueba creados',
    data: { sensors: createdSensors }
  });
});

// === EXPORTACIÓN ===

exports.exportDataToCSV = catchAsync(async (req, res, next) => {
  const { sensorId, start, end } = req.query;
  
  if (!sensorId || !start || !end) {
    return next(new AppError('sensorId, start y end son requeridos', 400));
  }
  
  const readings = await SensorReading.find({
    sensorId,
    timestamp: {
      $gte: new Date(start),
      $lte: new Date(end)
    }
  }).sort({ timestamp: 1 });
  
  // Generar CSV
  const csv = [
    'Timestamp,Value,Unit,Quality',
    ...readings.map(r => 
      `${r.timestamp.toISOString()},${r.value},${r.unit},${r.quality}`
    )
  ].join('\n');
  
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', `attachment; filename="${sensorId}_${start}_${end}.csv"`);
  res.send(csv);
});

exports.exportStatistics = catchAsync(async (req, res, next) => {
  const { hours = 24 } = req.query;
  
  const stats = await sensorManager.getSystemStatus();
  
  res.status(200).json({
    status: 'success',
    data: {
      exportDate: new Date(),
      period: `Last ${hours} hours`,
      statistics: stats
    }
  });
});
// Nuevo controlador para reiniciar un sensor (reset)
exports.resetSensor = catchAsync(async (req, res, next) => {
  const { sensorId } = req.params;
  
  // Verificar si existe en la DB
  const dbSensor = await IoTSensor.findOne({ sensorId });
  if (!dbSensor) {
    return next(new AppError('Sensor no encontrado', 404));
  }
  
  try {
    await sensorManager.resetSensor(sensorId);
    
    // Actualizar estado en la base de datos
    dbSensor.status = 'active';
    await dbSensor.save();
    
    res.status(200).json({
      status: 'success',
      message: 'Sensor reiniciado correctamente'
    });
  } catch (error) {
    return next(new AppError(`Error al reiniciar sensor: ${error.message}`, 500));
  }
});

// Nuevo controlador para reiniciar todos los sensores con error
exports.resetErrorSensors = catchAsync(async (req, res, next) => {
  const results = await sensorManager.resetAllErrorSensors();
  
  res.status(200).json({
    status: 'success',
    message: `${results.success} sensores reiniciados, ${results.failed} fallidos`,
    data: { results }
  });
});

// Nuevo método para controlar recuperación automática
exports.setAutoRecovery = catchAsync(async (req, res, next) => {
  const { enabled } = req.body;
  
  if (enabled === undefined) {
    return next(new AppError('El parámetro "enabled" es requerido', 400));
  }
  
  if (enabled) {
    sensorManager.enableAutoRecovery();
  } else {
    sensorManager.disableAutoRecovery();
  }
  
  res.status(200).json({
    status: 'success',
    message: `Recuperación automática ${enabled ? 'habilitada' : 'deshabilitada'}`,
    data: {
      autoRecoveryEnabled: sensorManager.recoveryEnabled
    }
  });
});

// Nuevo método para obtener sensores con error
exports.getErrorSensors = catchAsync(async (req, res, next) => {
  // Obtener sensores con error en memoria
  const errorSensors = sensorManager.getErrorSensors().map(sensor => ({
    sensorId: sensor.sensorId,
    name: sensor.name,
    type: sensor.type,
    location: sensor.location,
    errorMessage: sensor.errorMessage,
    errorCount: sensor.errorCount,
    lastErrorTime: sensor.lastErrorTime
  }));
  
  // Obtener sensores con estado de error en la base de datos
  const dbErrorSensors = await IoTSensor.find({ 
    status: 'error',
    isActive: true
  });
  
  res.status(200).json({
    status: 'success',
    results: {
      memory: errorSensors.length,
      database: dbErrorSensors.length
    },
    data: { 
      memorySensors: errorSensors,
      databaseSensors: dbErrorSensors 
    }
  });
});

// === MÉTODOS ACTUALIZADOS ===

// Método actualizado para mostrar el estado de error en memoria
exports.getSensor = catchAsync(async (req, res, next) => {
  const { sensorId } = req.params;
  
  const sensor = await IoTSensor.findOne({ sensorId });
  
  if (!sensor) {
    return next(new AppError('Sensor no encontrado', 404));
  }
  
  // Obtener estadísticas básicas
  const stats = await SensorReading.aggregate([
    {
      $match: {
        sensorId,
        timestamp: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) }
      }
    },
    {
      $group: {
        _id: null,
        avgValue: { $avg: '$value' },
        minValue: { $min: '$value' },
        maxValue: { $max: '$value' },
        totalReadings: { $sum: 1 }
      }
    }
  ]);
  
  // Verificar si el sensor está activo en memoria
  const memorySensor = sensorManager.getSensor(sensorId);
  const memoryStatus = memorySensor ? {
    isRunning: memorySensor.isRunning,
    hasError: memorySensor.hasError || false,
    errorMessage: memorySensor.errorMessage || null,
    errorCount: memorySensor.errorCount || 0
  } : null;
  
  res.status(200).json({
    status: 'success',
    data: { 
      sensor,
      statistics: stats[0] || null,
      memoryStatus
    }
  });
});

// Método actualizado para manejar la recuperación de error
exports.startSensor = catchAsync(async (req, res, next) => {
  const { sensorId } = req.params;
  
  // Verificar si existe en la DB
  const dbSensor = await IoTSensor.findOne({ sensorId });
  if (!dbSensor) {
    return next(new AppError('Sensor no encontrado', 404));
  }
  
  // Verificar si ya está en el gestor
  let sensor = sensorManager.getSensor(sensorId);
  
  if (!sensor) {
    // Crear el sensor en el gestor
    const config = {
      sensorId: dbSensor.sensorId,
      name: dbSensor.name,
      type: dbSensor.type,
      location: dbSensor.location,
      ...dbSensor.config
    };
    
    sensor = await sensorManager.createSensor(config);
  }
  
  // Iniciar el sensor (la función ahora intenta recuperar si tiene error)
  await sensorManager.startSensor(sensorId);
  
  // Actualizar estado en la base de datos
  dbSensor.status = 'active';
  await dbSensor.save();
  
  res.status(200).json({
    status: 'success',
    message: 'Sensor iniciado correctamente'
  });
});

// Método actualizado para devolver información sobre errores
exports.getDashboardData = catchAsync(async (req, res, next) => {
  const { hours = 1 } = req.query;
  const startTime = new Date(Date.now() - parseInt(hours) * 60 * 60 * 1000);
  
  // Obtener datos para dashboard
  const [systemStatus, recentAlerts, sensorSummary, errorSensors] = await Promise.all([
    sensorManager.getSystemStatus(),
    
    SensorReading.find({
      quality: { $in: ['warning', 'critical'] },
      timestamp: { $gte: startTime }
    })
      .sort({ timestamp: -1 })
      .limit(10),
    
    IoTSensor.aggregate([
      {
        $match: { isActive: true }
      },
      {
        $group: {
          _id: '$type',
          count: { $sum: 1 },
          activeCount: {
            $sum: { $cond: [{ $eq: ['$status', 'active'] }, 1, 0] }
          },
          errorCount: {
            $sum: { $cond: [{ $eq: ['$status', 'error'] }, 1, 0] }
          }
        }
      }
    ]),
    
    // Lista de sensores con error
    sensorManager.getErrorSensors().map(s => ({
      sensorId: s.sensorId,
      name: s.name,
      type: s.type,
      errorMessage: s.errorMessage,
      errorCount: s.errorCount
    }))
  ]);
  
  // Obtener lecturas recientes por tipo
  const recentReadingsByType = {};
  for (const typeGroup of sensorSummary) {
    const readings = await SensorReading.find({
      sensorType: typeGroup._id,
      timestamp: { $gte: startTime }
    })
      .sort({ timestamp: -1 })
      .limit(100);
    
    if (readings.length > 0) {
      const values = readings.map(r => r.value);
      recentReadingsByType[typeGroup._id] = {
        count: readings.length,
        average: values.reduce((a, b) => a + b, 0) / values.length,
        min: Math.min(...values),
        max: Math.max(...values),
        latest: readings[0]
      };
    }
  }
  
  res.status(200).json({
    status: 'success',
    data: {
      systemStatus,
      recentAlerts,
      sensorSummary,
      errorSensors,
      recentReadingsByType,
      timestamp: new Date()
    }
  });
});
