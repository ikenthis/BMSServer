  // models/sensorReading.js
  const mongoose = require('mongoose');

  const sensorReadingSchema = new mongoose.Schema({
    // Referencia al sensor
    sensorId: {
      type: String,
      required: true,
      index: true
    },
    sensorName: String,
    sensorType: {
      type: String,
      required: true,
      index: true
    },
    
    // Datos de la lectura
    value: {
      type: Number,
      required: true
    },
    unit: {
      type: String,
      required: true
    },
    
    // Metadatos de la lectura
    quality: {
      type: String,
      enum: ['good', 'warning', 'critical', 'error'],
      default: 'good'
    },
    
    // Información adicional para diferentes tipos de sensores
    additionalData: {
      // Para sensores de temperatura
      humidity: Number, // Si el sensor también mide humedad
      heatIndex: Number, // Índice de calor calculado
      
      // Para sensores de ocupación
      detectionType: String, // 'entry', 'exit', 'presence'
      confidence: Number, // 0-100% confianza en la detección
      zones: [{
        zoneId: String,
        count: Number
      }],
      
      // Datos comunes
      battery: Number, // Nivel de batería si aplica
      signalStrength: Number // RSSI o calidad de señal
    },
    
    // Contexto espacial
    location: {
      spaceGuid: {
        type: String,
        required: true,
        index: true
      },
      spaceName: String,
      floor: String,
      zone: String
    },
    
    // Información temporal
    timestamp: {
      type: Date,
      default: Date.now,
      required: true,
      index: true
    },
    
    // Agregaciones para análisis rápido
    aggregations: {
      minute: {
        type: Date,
        index: true
      },
      hour: {
        type: Date,
        index: true
      },
      day: {
        type: Date,
        index: true
      }
    },
    
    // Análisis y alertas
    analysis: {
      isAnomaly: {
        type: Boolean,
        default: false
      },
      // Este es el campo que causa el error
      threshold: {
        type: Object, // CAMBIO: De 'String' a 'Object'
        default: null // Opcional: puedes mantenerlo como un objeto vacío si siempre habrá uno.
      },
      trend: {
        type: String,
        enum: ['stable', 'rising', 'falling', 'volatile'],
        default: 'stable'
      },
      deviation: Number, // Si aplica, por ejemplo, % de desviación
    },
    
    // Flags
    processed: {
      type: Boolean,
      default: false,
      index: true
    },
    archived: {
      type: Boolean,
      default: false
    }
  }, {
    timestamps: true,
    // TTL para eliminar automáticamente lecturas antiguas (30 días por defecto)
    expireAfterSeconds: 2592000
  });

  // Índices compuestos para consultas eficientes
  sensorReadingSchema.index({ sensorId: 1, timestamp: -1 });
  sensorReadingSchema.index({ 'location.spaceGuid': 1, timestamp: -1 });
  sensorReadingSchema.index({ sensorType: 1, timestamp: -1 });
  sensorReadingSchema.index({ quality: 1, timestamp: -1 });
  sensorReadingSchema.index({ 'analysis.anomaly': 1, timestamp: -1 });

  // Pre-save middleware para calcular agregaciones
  sensorReadingSchema.pre('save', function(next) {
    const date = new Date(this.timestamp);
    
    // Redondear a minuto
    const minute = new Date(date);
    minute.setSeconds(0);
    minute.setMilliseconds(0);
    this.aggregations.minute = minute;
    
    // Redondear a hora
    const hour = new Date(date);
    hour.setMinutes(0);
    hour.setSeconds(0);
    hour.setMilliseconds(0);
    this.aggregations.hour = hour;
    
    // Redondear a día
    const day = new Date(date);
    day.setHours(0);
    day.setMinutes(0);
    day.setSeconds(0);
    day.setMilliseconds(0);
    this.aggregations.day = day;
    
    next();
  });

  // Métodos estáticos para consultas comunes
  sensorReadingSchema.statics.getLatestBySensor = function(sensorId, limit = 1) {
    return this.find({ sensorId })
      .sort({ timestamp: -1 })
      .limit(limit);
  };

  sensorReadingSchema.statics.getByTimeRange = function(sensorId, startTime, endTime) {
    return this.find({
      sensorId,
      timestamp: { $gte: startTime, $lte: endTime }
    }).sort({ timestamp: -1 });
  };

  sensorReadingSchema.statics.getHourlyAverages = function(sensorId, hours = 24) {
    const startTime = new Date(Date.now() - hours * 60 * 60 * 1000);
    
    return this.aggregate([
      {
        $match: {
          sensorId,
          timestamp: { $gte: startTime }
        }
      },
      {
        $group: {
          _id: '$aggregations.hour',
          avgValue: { $avg: '$value' },
          minValue: { $min: '$value' },
          maxValue: { $max: '$value' },
          count: { $sum: 1 }
        }
      },
      {
        $sort: { _id: 1 }
      }
    ]);
  };

  sensorReadingSchema.statics.getDailyAverages = function(sensorId, days = 30) {
    const startTime = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    
    return this.aggregate([
      {
        $match: {
          sensorId,
          timestamp: { $gte: startTime }
        }
      },
      {
        $group: {
          _id: '$aggregations.day',
          avgValue: { $avg: '$value' },
          minValue: { $min: '$value' },
          maxValue: { $max: '$value' },
          count: { $sum: 1 }
        }
      },
      {
        $sort: { _id: 1 }
      }
    ]);
  };

  sensorReadingSchema.statics.getSpaceAverages = function(spaceGuid, sensorType, hours = 1) {
    const startTime = new Date(Date.now() - hours * 60 * 60 * 1000);
    
    return this.aggregate([
      {
        $match: {
          'location.spaceGuid': spaceGuid,
          sensorType,
          timestamp: { $gte: startTime }
        }
      },
      {
        $group: {
          _id: null,
          currentAvg: { $avg: '$value' },
          minValue: { $min: '$value' },
          maxValue: { $max: '$value' },
          latestValue: { $last: '$value' },
          latestTimestamp: { $last: '$timestamp' },
          readingCount: { $sum: 1 }
        }
      }
    ]);
  };

  sensorReadingSchema.statics.detectAnomalies = function(sensorId, threshold = 2) {
    // Detectar anomalías basadas en desviación estándar
    return this.aggregate([
      {
        $match: { sensorId }
      },
      {
        $group: {
          _id: null,
          avg: { $avg: '$value' },
          stdDev: { $stdDevPop: '$value' }
        }
      }
    ]).then(stats => {
      if (!stats.length) return [];
      
      const { avg, stdDev } = stats[0];
      const upperLimit = avg + (threshold * stdDev);
      const lowerLimit = avg - (threshold * stdDev);
      
      return this.find({
        sensorId,
        $or: [
          { value: { $gt: upperLimit } },
          { value: { $lt: lowerLimit } }
        ]
      }).sort({ timestamp: -1 }).limit(100);
    });
  };

  module.exports = mongoose.model('SensorReading', sensorReadingSchema);