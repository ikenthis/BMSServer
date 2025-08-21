// utils/sensors/temperatureSensorSimulator.js
const SensorBaseClass = require('./sensorBaseClass');
const IoTSensor = require('../../model/iotSensor');
const SensorReading = require('../../model/SensorReading');

class TemperatureSensorSimulator extends SensorBaseClass {
  constructor(sensorConfig) {
    // Pasar configuración a la clase base
    super({
      ...sensorConfig,
      type: 'temperature'
    });

    // Configuración de simulación
    this.config = {
      baseTemperature: sensorConfig.baseTemperature || 22, // °C
      dailyVariation: sensorConfig.dailyVariation || 3, // °C de variación durante el día
      randomVariation: sensorConfig.randomVariation || 0.5, // °C de variación aleatoria
      samplingInterval: sensorConfig.samplingInterval || 60000, // 1 minuto
      seasonalOffset: sensorConfig.seasonalOffset || 0, // Ajuste estacional
      ...sensorConfig.config
    };

    // Estado interno específico de temperatura
    this.currentTemperature = this.config.baseTemperature;
    this.lastReadings = []; // Inicializar array de lecturas previas
    this.errorRate = sensorConfig.errorRate || 0.01; // 1% de probabilidad de error

    // Umbrales para alertas
    this.thresholds = {
      min: 15,
      max: 30,
      warning: {
        min: 18,
        max: 27
      },
      critical: {
        min: 10,
        max: 35
      },
      ...sensorConfig.thresholds
    };

    // Factores ambientales simulados
    this.environmentalFactors = {
      sunlight: 0, // 0-1, afecta la temperatura
      occupancy: 0, // número de personas, cada persona añade ~0.1°C
      hvacStatus: 'auto', // 'heating', 'cooling', 'off', 'auto'
      doorOpen: false, // puerta abierta afecta la temperatura
      season: this.getCurrentSeason()
    };
  }

  async initialize() {
    try {
      // Buscar o crear el sensor en la base de datos
      let sensor = await IoTSensor.findOne({ sensorId: this.sensorId });

      if (!sensor) {
        sensor = new IoTSensor({
          sensorId: this.sensorId,
          name: this.name,
          type: 'temperature',
          location: this.location,
          status: 'active',
          config: {
            samplingInterval: this.config.samplingInterval,
            unit: '°C',
            thresholds: this.thresholds
          },
          simulation: {
            enabled: true,
            baseValue: this.config.baseTemperature,
            variation: this.config.dailyVariation,
            pattern: 'sine'
          }
        });

        await sensor.save();
        console.log(`✅ Sensor de temperatura ${this.sensorId} creado en la base de datos`);
      } else {
        // Actualizar estado del sensor
        sensor.status = 'active';
        sensor.communication.lastConnection = new Date();
        await sensor.save();
        console.log(`✅ Sensor de temperatura ${this.sensorId} reconectado`);
      }

      this.dbSensor = sensor;
      return sensor;

    } catch (error) {
      this.handleError('initialize', error);
      throw error;
    }
  }

  start() {
    if (this.isRunning) {
      console.log(`⚠️ El sensor ${this.sensorId} ya está en funcionamiento`);
      return;
    }

    console.log(`🌡️ Iniciando simulación de sensor de temperatura ${this.sensorId}`);
    this.isRunning = true;
    this.hasError = false;

    // Generar lectura inicial
    this.generateReading();

    // Configurar intervalo de lecturas
    this.intervalId = setInterval(() => {
      this.generateReading();
    }, this.config.samplingInterval);

    this.emit('started', {
      sensorId: this.sensorId,
      timestamp: new Date()
    });
  }

  stop() {
    if (!this.isRunning) {
      console.log(`⚠️ El sensor ${this.sensorId} no está en funcionamiento`);
      return;
    }

    console.log(`🛑 Deteniendo simulación de sensor ${this.sensorId}`);
    this.isRunning = false;

    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }

    this.emit('stopped', {
      sensorId: this.sensorId,
      timestamp: new Date()
    });
  }

  /**
   * @method resetInternalState
   * @description Implementación específica para el sensor de temperatura
   */
  resetInternalState() {
    this.currentTemperature = this.config.baseTemperature;
    this.lastReadings = [];
    
    // Restablecer factores ambientales
    this.environmentalFactors = {
      sunlight: 0,
      occupancy: 0,
      hvacStatus: 'auto',
      doorOpen: false,
      season: this.getCurrentSeason()
    };
    
    // Actualizar currentReading
    this.currentReading = {
      value: this.config.baseTemperature,
      unit: '°C',
      quality: 'good',
      timestamp: new Date()
    };
  }

  async generateReading() {
    try {
      // Simular posible error del sensor
      if (Math.random() < this.errorRate) {
        throw new Error('Error de lectura del sensor de temperatura');
      }

      // Calcular nueva temperatura
      const temperature = this.calculateTemperature();
      this.currentTemperature = temperature;

      // Actualizar currentReading (propiedad de la clase base)
      this.currentReading = {
        value: temperature,
        unit: '°C',
        quality: this.evaluateQuality(temperature),
        timestamp: new Date()
      };

      // Evaluar calidad de la lectura
      const quality = this.evaluateQuality(temperature);

      // Calcular si es una anomalía
      const isAnomaly = this.detectAnomaly(temperature);

      // Obtener el trend (tendencia)
      const trend = this.analyzeTrend();
      
      // Obtener el objeto de umbral (el resultado de la evaluación)
      const thresholdAnalysis = this.checkThresholds(temperature);

      // Crear lectura en la base de datos
      const reading = new SensorReading({
        sensorId: this.sensorId,
        sensorName: this.name,
        sensorType: 'temperature',
        value: temperature,
        unit: '°C',
        quality: quality,
        location: this.location,
        additionalData: {
          humidity: this.simulateHumidity(temperature),
          heatIndex: this.calculateHeatIndex(temperature, this.simulateHumidity(temperature))
        },
        analysis: {
          anomaly: isAnomaly,
          threshold: thresholdAnalysis.exceeded ? thresholdAnalysis : undefined,
          trend: trend,
          deviation: null
        }
      });

      await reading.save();

      // Actualizar sensor en la base de datos
      if (this.dbSensor) {
        await this.dbSensor.updateReading(temperature);
      }

      // Emitir evento con la nueva lectura
      this.emit('reading', {
        sensorId: this.sensorId,
        value: temperature,
        unit: '°C',
        quality: quality,
        timestamp: new Date(),
        location: this.location,
        additionalData: {
          humidity: this.simulateHumidity(temperature),
          heatIndex: this.calculateHeatIndex(temperature, this.simulateHumidity(temperature))
        }
      });

      // Emitir alertas si es necesario
      if (quality === 'warning' || quality === 'critical') {
        this.emit('alert', {
          sensorId: this.sensorId,
          type: quality,
          value: temperature,
          message: this.getAlertMessage(temperature, quality),
          timestamp: new Date()
        });
      }

    } catch (error) {
      // Usar el manejador de errores de la clase base
      this.handleError('generateReading', error);
    }
  }

  calculateTemperature() {
    const now = new Date();
    const hour = now.getHours() + now.getMinutes() / 60;

    // Variación diaria sinusoidal (más frío de madrugada, más cálido por la tarde)
    const dailyPhase = (hour - 6) / 24 * 2 * Math.PI; // Mínimo a las 6 AM
    const dailyVariation = Math.sin(dailyPhase) * this.config.dailyVariation;

    // Variación estacional
    const seasonalVariation = this.getSeasonalVariation();

    // Efecto de la ocupación (cada persona añade ~0.1°C)
    const occupancyEffect = this.environmentalFactors.occupancy * 0.1;

    // Efecto del HVAC
    const hvacEffect = this.getHVACEffect();

    // Efecto de puertas/ventanas abiertas
    const openingEffect = this.environmentalFactors.doorOpen ?
      (this.config.baseTemperature - this.currentTemperature) * 0.1 : 0;

    // Variación aleatoria
    const randomVariation = (Math.random() - 0.5) * 2 * this.config.randomVariation;

    // Temperatura final
    let temperature = this.config.baseTemperature +
      dailyVariation +
      seasonalVariation +
      occupancyEffect +
      hvacEffect +
      openingEffect +
      randomVariation;

    // Suavizar cambios bruscos
    const maxChange = 0.5; // Máximo cambio por lectura
    const change = temperature - this.currentTemperature;
    if (Math.abs(change) > maxChange) {
      temperature = this.currentTemperature + Math.sign(change) * maxChange;
    }

    // Redondear a 1 decimal
    return Math.round(temperature * 10) / 10;
  }

  getSeasonalVariation() {
    const season = this.environmentalFactors.season;
    const variations = {
      'winter': -3,
      'spring': 0,
      'summer': 3,
      'fall': 0
    };
    return variations[season] || 0;
  }

  getCurrentSeason() {
    const month = new Date().getMonth();
    if (month >= 2 && month <= 4) return 'spring';
    if (month >= 5 && month <= 7) return 'summer';
    if (month >= 8 && month <= 10) return 'fall';
    return 'winter';
  }

  getHVACEffect() {
    const targetTemp = 22; // Temperatura objetivo del HVAC
    const currentDiff = this.currentTemperature - targetTemp;

    switch (this.environmentalFactors.hvacStatus) {
      case 'heating':
        return currentDiff < 0 ? Math.min(-currentDiff * 0.2, 2) : 0;
      case 'cooling':
        return currentDiff > 0 ? Math.max(-currentDiff * 0.2, -2) : 0;
      case 'auto':
        if (Math.abs(currentDiff) > 2) {
          return -currentDiff * 0.1;
        }
        return 0;
      default:
        return 0;
    }
  }

  simulateHumidity(temperature) {
    // Simular humedad correlacionada con temperatura
    const baseHumidity = 45;
    const tempEffect = (temperature - 22) * -1.5; // Menos humedad con más calor
    const randomVariation = (Math.random() - 0.5) * 10;

    let humidity = baseHumidity + tempEffect + randomVariation;
    humidity = Math.max(20, Math.min(80, humidity)); // Limitar entre 20% y 80%

    return Math.round(humidity);
  }

  calculateHeatIndex(temperature, humidity) {
    // Fórmula simplificada del índice de calor
    if (temperature < 27) return temperature;

    const c1 = -8.78469475556;
    const c2 = 1.61139411;
    const c3 = 2.33854883889;
    const c4 = -0.14611605;
    const c5 = -0.012308094;
    const c6 = -0.0164248277778;
    const c7 = 0.002211732;
    const c8 = 0.00072546;
    const c9 = -0.000003582;

    const T = temperature;
    const R = humidity;

    const HI = c1 + c2 * T + c3 * R + c4 * T * R + c5 * T * T + c6 * R * R +
      c7 * T * T * R + c8 * T * R * R + c9 * T * T * R * R;

    return Math.round(HI * 10) / 10;
  }

  evaluateQuality(temperature) {
    if (temperature < this.thresholds.critical.min ||
      temperature > this.thresholds.critical.max) {
      return 'critical';
    }

    if (temperature < this.thresholds.warning.min ||
      temperature > this.thresholds.warning.max) {
      return 'warning';
    }

    return 'good';
  }

  checkThresholds(temperature) {
    const threshold = {
      exceeded: false,
      type: '',
      value: 0
    };

    // Evaluar contra umbrales críticos
    if (temperature < this.thresholds.critical.min) {
      threshold.exceeded = true;
      threshold.type = 'critical_min';
      threshold.value = this.thresholds.critical.min;
      return threshold; // Retornar inmediatamente si es crítico
    }
    if (temperature > this.thresholds.critical.max) {
      threshold.exceeded = true;
      threshold.type = 'critical_max';
      threshold.value = this.thresholds.critical.max;
      return threshold; // Retornar inmediatamente si es crítico
    }

    // Evaluar contra umbrales de advertencia
    if (temperature < this.thresholds.warning.min) {
      threshold.exceeded = true;
      threshold.type = 'warning_min';
      threshold.value = this.thresholds.warning.min;
      return threshold;
    }
    if (temperature > this.thresholds.warning.max) {
      threshold.exceeded = true;
      threshold.type = 'warning_max';
      threshold.value = this.thresholds.warning.max;
      return threshold;
    }
    
    // Si no se excede ningún umbral, el objeto 'threshold' ya está inicializado con `exceeded: false`
    return threshold;
  }

  analyzeTrend() {
    // Analizar tendencia basada en las últimas lecturas
    if (!this.lastReadings) this.lastReadings = [];

    this.lastReadings.push(this.currentTemperature);
    if (this.lastReadings.length > 10) {
      this.lastReadings.shift();
    }

    if (this.lastReadings.length < 3) return 'stable';

    const recent = this.lastReadings.slice(-3);
    const avgRecent = recent.reduce((a, b) => a + b, 0) / recent.length;
    const avgPrevious = this.lastReadings.slice(0, -3).reduce((a, b) => a + b, 0) /
      (this.lastReadings.length - 3);

    const diff = avgRecent - avgPrevious;

    if (Math.abs(diff) < 0.5) return 'stable';
    return diff > 0 ? 'rising' : 'falling';
  }

  detectAnomaly(temperature) {
    // Detectar anomalías simples
    const expectedRange = this.config.dailyVariation + this.config.randomVariation;
    const deviation = Math.abs(temperature - this.config.baseTemperature);

    return deviation > expectedRange * 2;
  }

  getAlertMessage(temperature, quality) {
    const messages = {
      warning: `Temperatura fuera de rango normal: ${temperature}°C en ${this.location.spaceName}`,
      critical: `¡ALERTA CRÍTICA! Temperatura extrema: ${temperature}°C en ${this.location.spaceName}. Requiere atención inmediata.`
    };

    return messages[quality] || `Alerta de temperatura: ${temperature}°C`;
  }

  // Métodos para control externo
  setOccupancy(count) {
    this.environmentalFactors.occupancy = Math.max(0, count);
    console.log(`👥 Ocupación actualizada en ${this.sensorId}: ${count} personas`);
  }

  setHVACStatus(status) {
    const validStatuses = ['heating', 'cooling', 'off', 'auto'];
    if (validStatuses.includes(status)) {
      this.environmentalFactors.hvacStatus = status;
      console.log(`🌡️ HVAC actualizado en ${this.sensorId}: ${status}`);
    }
  }

  setDoorStatus(isOpen) {
    this.environmentalFactors.doorOpen = isOpen;
    console.log(`🚪 Puerta ${isOpen ? 'abierta' : 'cerrada'} en ${this.sensorId}`);
  }

  // Métodos para obtener estadísticas
  async getStatistics(hours = 24) {
    try {
      const stats = await SensorReading.aggregate([
        {
          $match: {
            sensorId: this.sensorId,
            timestamp: { $gte: new Date(Date.now() - hours * 60 * 60 * 1000) }
          }
        },
        {
          $group: {
            _id: null,
            avgTemp: { $avg: '$value' },
            minTemp: { $min: '$value' },
            maxTemp: { $max: '$value' },
            avgHumidity: { $avg: '$additionalData.humidity' },
            totalReadings: { $sum: 1 },
            warningCount: {
              $sum: { $cond: [{ $eq: ['$quality', 'warning'] }, 1, 0] }
            },
            criticalCount: {
              $sum: { $cond: [{ $eq: ['$quality', 'critical'] }, 1, 0] }
            }
          }
        }
      ]);

      return stats[0] || null;
    } catch (error) {
      this.handleError('getStatistics', error, false);
      return null;
    }
  }
}

module.exports = TemperatureSensorSimulator;