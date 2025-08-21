// models/iotSensor.js
const mongoose = require('mongoose');

const iotSensorSchema = new mongoose.Schema({
  // Identificación del sensor
  sensorId: {
    type: String,
    required: true,
    unique: true,
    index: true
  },
  name: {
    type: String,
    required: true
  },
  type: {
    type: String,
    required: true,
    enum: ['temperature', 'occupancy', 'humidity', 'co2', 'pressure', 'light', 'motion'],
    index: true
  },
  manufacturer: {
    type: String,
    default: 'CrownIOT'
  },
  model: {
    type: String,
    default: 'SIM-001'
  },
  
  // Ubicación y vinculación con espacios
  location: {
    spaceGuid: {
      type: String,
      required: true,
      index: true
    },
    spaceName: String,
    floor: String,
    zone: String,
    position: {
      x: Number,
      y: Number,
      z: Number
    }
  },
  
  // Estado y configuración
  status: {
    type: String,
    enum: ['active', 'inactive', 'maintenance', 'error', 'calibrating'],
    default: 'active',
    index: true
  },
  config: {
    samplingInterval: {
      type: Number,
      default: 60000 // milisegundos (1 minuto por defecto)
    },
    unit: {
      type: String,
      default: function() {
        switch(this.type) {
          case 'temperature': return '°C';
          case 'occupancy': return 'personas';
          case 'humidity': return '%';
          case 'co2': return 'ppm';
          case 'pressure': return 'hPa';
          case 'light': return 'lux';
          default: return '';
        }
      }
    },
    thresholds: {
      min: Number,
      max: Number,
      warning: {
        min: Number,
        max: Number
      },
      critical: {
        min: Number,
        max: Number
      }
    },
    calibration: {
      offset: {
        type: Number,
        default: 0
      },
      factor: {
        type: Number,
        default: 1
      },
      lastCalibration: Date
    }
  },
  
  // Última lectura
  lastReading: {
    value: Number,
    timestamp: {
      type: Date,
      default: Date.now
    },
    quality: {
      type: String,
      enum: ['good', 'warning', 'critical', 'error'],
      default: 'good'
    }
  },
  
  // Estadísticas
  statistics: {
    totalReadings: {
      type: Number,
      default: 0
    },
    averageValue: Number,
    minValue: Number,
    maxValue: Number,
    lastReset: {
      type: Date,
      default: Date.now
    }
  },
  
  // Metadatos
  installationDate: {
    type: Date,
    default: Date.now
  },
  lastMaintenance: Date,
  nextMaintenance: Date,
  firmware: {
    version: {
      type: String,
      default: '1.0.0'
    },
    lastUpdate: Date
  },
  
  // Comunicación
  communication: {
    protocol: {
      type: String,
      default: 'MQTT'
    },
    address: String,
    port: Number,
    lastConnection: Date,
    connectionQuality: {
      type: Number,
      min: 0,
      max: 100,
      default: 100
    }
  },
  
  // Simulación
  simulation: {
    enabled: {
      type: Boolean,
      default: true
    },
    baseValue: Number,
    variation: Number,
    trend: {
      type: String,
      enum: ['stable', 'increasing', 'decreasing', 'random'],
      default: 'stable'
    },
    pattern: {
      type: String,
      enum: ['constant', 'sine', 'random', 'schedule'],
      default: 'sine'
    }
  },
  
  // Control de cambios
  tags: [String],
  notes: String,
  isActive: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true
});

// Índices compuestos para búsquedas eficientes
iotSensorSchema.index({ type: 1, status: 1 });
iotSensorSchema.index({ 'location.spaceGuid': 1, type: 1 });
iotSensorSchema.index({ lastReading: -1 });

// Métodos del modelo
iotSensorSchema.methods.updateReading = async function(value) {
  this.lastReading = {
    value,
    timestamp: new Date(),
    quality: this.evaluateQuality(value)
  };
  
  this.statistics.totalReadings++;
  
  // Actualizar estadísticas
  if (!this.statistics.minValue || value < this.statistics.minValue) {
    this.statistics.minValue = value;
  }
  if (!this.statistics.maxValue || value > this.statistics.maxValue) {
    this.statistics.maxValue = value;
  }
  
  // Calcular promedio móvil
  if (this.statistics.averageValue) {
    const weight = Math.min(this.statistics.totalReadings, 100);
    this.statistics.averageValue = 
      (this.statistics.averageValue * (weight - 1) + value) / weight;
  } else {
    this.statistics.averageValue = value;
  }
  
  return this.save();
};

iotSensorSchema.methods.evaluateQuality = function(value) {
  if (!this.config.thresholds) return 'good';
  
  const { critical, warning } = this.config.thresholds;
  
  if (critical) {
    if ((critical.min && value < critical.min) || 
        (critical.max && value > critical.max)) {
      return 'critical';
    }
  }
  
  if (warning) {
    if ((warning.min && value < warning.min) || 
        (warning.max && value > warning.max)) {
      return 'warning';
    }
  }
  
  return 'good';
};

iotSensorSchema.methods.isOnline = function() {
  if (!this.communication.lastConnection) return false;
  const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);
  return this.communication.lastConnection > fiveMinutesAgo;
};

// Métodos estáticos
iotSensorSchema.statics.findBySpace = function(spaceGuid) {
  return this.find({ 'location.spaceGuid': spaceGuid, isActive: true });
};

iotSensorSchema.statics.findByType = function(type) {
  return this.find({ type, isActive: true });
};

iotSensorSchema.statics.findAlerting = function() {
  return this.find({
    'lastReading.quality': { $in: ['warning', 'critical'] },
    isActive: true
  });
};

module.exports = mongoose.model('IoTSensor', iotSensorSchema);