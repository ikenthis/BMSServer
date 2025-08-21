// utils/sensors/occupancySensorSimulator.js
const SensorBaseClass = require('./sensorBaseClass');
const IoTSensor = require('../../model/iotSensor');
const SensorReading = require('../../model/SensorReading');

//region Constants
const OCCUPANCY_UNIT = 'personas';
const SENSOR_TYPE = 'occupancy';
const DEFAULT_MAX_CAPACITY = 50;
const DEFAULT_BASE_OCCUPANCY = 0;
const DEFAULT_SAMPLING_INTERVAL = 30000; // 30 seconds
const DEFAULT_DETECTION_ACCURACY = 0.95; // 95% accuracy
const DEFAULT_ERROR_RATE = 0.02; // 2% probability of error
const DEFAULT_EVENT_SIMULATION_INTERVAL = 5000; // Simulate occupancy change every 5 seconds
const HISTORY_MAX_LENGTH = 100;
const TREND_HISTORY_LENGTH = 10;
const ANOMALY_TOLERANCE_PERCENTAGE = 0.3; // 30% of max capacity
const CONFIDENCE_HIGH_OCCUPANCY_PENALTY = 5;
const CONFIDENCE_RAPID_CHANGE_PENALTY = 3;
const MIN_CONFIDENCE = 70;
const MAX_CONFIDENCE = 100;

// Log messages
const LOG_MESSAGES = {
  SENSOR_CREATED: (sensorId) => `✅ Sensor de ocupación ${sensorId} creado en la base de datos`,
  SENSOR_RECONNECTED: (sensorId) => `✅ Sensor de ocupación ${sensorId} reconectado`,
  SENSOR_ALREADY_RUNNING: (sensorId) => `⚠️ El sensor ${sensorId} ya está en funcionamiento`,
  SENSOR_STARTING: (sensorId) => `👥 Iniciando simulación de sensor de ocupación ${sensorId}`,
  SENSOR_NOT_RUNNING: (sensorId) => `⚠️ El sensor ${sensorId} no está en funcionamiento`,
  SENSOR_STOPPING: (sensorId) => `🛑 Deteniendo simulación de sensor ${sensorId}`,
  SENSOR_ERROR: (sensorId, message) => `❌ Error en sensor ${sensorId}: ${message}`,
  SENSOR_CLEANED_UP: (sensorId) => `🧹 Sensor ${sensorId} limpiado y desconectado`,
  OCCUPANCY_SET: (sensorId, count) => `👥 Ocupación establecida en ${sensorId}: ${count} personas`,
  EVACUATION: (sensorId, count) => `🚨 Evacuación simulada en ${sensorId}. ${count} personas evacuadas`,
  ENTRY_EVENT: (count, currentOccupancy) => `➕ ${count} personas entraron. Ocupación actual: ${currentOccupancy}`,
  EXIT_EVENT: (count, currentOccupancy) => `➖ ${count} personas salieron. Ocupación actual: ${currentOccupancy}`,
  STATS_ERROR: (sensorId) => `Error al obtener estadísticas del sensor ${sensorId}`,
};
//endregion

/**
 * @class OccupancySensorSimulator
 * @extends SensorBaseClass
 * @description Simulates an occupancy sensor, generating readings, simulating entries/exits, and interacting with a database.
 */
class OccupancySensorSimulator extends SensorBaseClass {
  /**
   * @constructor
   * @param {object} sensorConfig - Configuration object for the sensor.
   * @param {string} sensorConfig.sensorId - Unique ID for the sensor.
   * @param {string} [sensorConfig.name] - Name of the sensor.
   * @param {object} sensorConfig.location - Location details of the sensor.
   * @param {number} [sensorConfig.maxCapacity=50] - Maximum capacity of the space.
   * @param {number} [sensorConfig.baseOccupancy=0] - Base occupancy for simulation.
   * @param {number} [sensorConfig.samplingInterval=30000] - Interval for generating readings (ms).
   * @param {number} [sensorConfig.detectionAccuracy=0.95] - Accuracy of the sensor's detection (0-1).
   * @param {number} [sensorConfig.errorRate=0.02] - Probability of a sensor error (0-1).
   * @param {string} [sensorConfig.spaceType='office'] - Type of space for occupancy patterns.
   * @param {object} [sensorConfig.config] - Additional sensor configuration.
   * @param {object} [sensorConfig.thresholds] - Custom thresholds for warning/critical levels.
   * @param {Array<object>} [sensorConfig.zones] - Configuration for different zones within the space.
   */
  constructor(sensorConfig) {
    // Pasar configuración a la clase base
    super({
      ...sensorConfig,
      type: SENSOR_TYPE
    });

    /**
     * @property {object} config - Configuration settings for the sensor.
     * @property {number} config.maxCapacity - Maximum capacity of the space.
     * @property {number} config.baseOccupancy - Base occupancy value.
     * @property {number} config.samplingInterval - Interval for generating sensor readings.
     * @property {number} config.detectionAccuracy - Accuracy of the sensor's detection.
     */
    this.config = {
      maxCapacity: sensorConfig.maxCapacity || DEFAULT_MAX_CAPACITY,
      baseOccupancy: sensorConfig.baseOccupancy || DEFAULT_BASE_OCCUPANCY,
      samplingInterval: sensorConfig.samplingInterval || DEFAULT_SAMPLING_INTERVAL,
      detectionAccuracy: sensorConfig.detectionAccuracy || DEFAULT_DETECTION_ACCURACY,
      ...sensorConfig.config
    };

    // Estado interno específico
    this.currentOccupancy = 0;
    this.realOccupancy = 0; // Simulated actual occupancy
    this.eventIntervalId = null;
    this.errorRate = sensorConfig.errorRate || DEFAULT_ERROR_RATE;

    /**
     * @property {object} thresholds - Defined thresholds for occupancy levels.
     * @property {number} thresholds.min - Minimum allowable occupancy.
     * @property {number} thresholds.max - Maximum allowable occupancy.
     * @property {object} thresholds.warning - Warning threshold details.
     * @property {number} thresholds.warning.max - Upper bound for warning.
     * @property {object} thresholds.critical - Critical threshold details.
     * @property {number} thresholds.critical.max - Upper bound for critical.
     */
    this.thresholds = {
      min: 0,
      max: this.config.maxCapacity,
      warning: {
        min: 0,
        max: Math.floor(this.config.maxCapacity * 0.8) // 80% capacity
      },
      critical: {
        min: 0,
        max: Math.floor(this.config.maxCapacity * 0.95) // 95% capacity
      },
      ...sensorConfig.thresholds
    };

    // Occupancy patterns based on space type
    this.occupancyPatterns = this.getOccupancyPatterns(sensorConfig.spaceType || 'office');

    // Simulated event history
    this.events = {
      entries: [],
      exits: [],
      lastEventTime: new Date()
    };

    // History for trend analysis
    this.occupancyHistory = [];

    // Space zones (if applicable)
    this.zones = sensorConfig.zones || [
      { zoneId: 'main', name: 'Zona Principal', percentage: 1.0 }
    ];
  }

  /**
   * @method initialize
   * @description Initializes the sensor, creating it in the database if it doesn't exist, or updating its status if it does.
   * @returns {Promise<import('../../model/iotSensor')>} The IoT sensor document from the database.
   * @throws {Error} If there's an error during database interaction.
   */
  async initialize() {
    try {
      let sensor = await IoTSensor.findOne({ sensorId: this.sensorId });

      if (!sensor) {
        sensor = new IoTSensor({
          sensorId: this.sensorId,
          name: this.name,
          type: SENSOR_TYPE,
          location: this.location,
          status: 'active',
          config: {
            samplingInterval: this.config.samplingInterval,
            unit: OCCUPANCY_UNIT,
            thresholds: this.thresholds
          },
          simulation: {
            enabled: true,
            baseValue: this.config.baseOccupancy,
            variation: this.config.maxCapacity,
            pattern: 'schedule'
          }
        });

        await sensor.save();
        console.log(LOG_MESSAGES.SENSOR_CREATED(this.sensorId));
      } else {
        sensor.status = 'active';
        sensor.communication.lastConnection = new Date();
        await sensor.save();
        console.log(LOG_MESSAGES.SENSOR_RECONNECTED(this.sensorId));
      }

      this.dbSensor = sensor;
      return sensor;

    } catch (error) {
      this.handleError('initialize', error);
      throw error;
    }
  }

  /**
   * @method start
   * @description Starts the sensor simulation, generating readings at the configured interval and simulating occupancy changes.
   * Emits a 'started' event.
   */
  start() {
    if (this.isRunning) {
      console.log(LOG_MESSAGES.SENSOR_ALREADY_RUNNING(this.sensorId));
      return;
    }

    console.log(LOG_MESSAGES.SENSOR_STARTING(this.sensorId));
    this.isRunning = true;
    this.hasError = false;

    // Generate initial reading
    this.generateReading();

    // Configure reading interval
    this.intervalId = setInterval(() => {
      this.generateReading();
    }, this.config.samplingInterval);

    // Simulate more frequent entry/exit events
    this.eventIntervalId = setInterval(() => {
      this.simulateOccupancyChange();
    }, DEFAULT_EVENT_SIMULATION_INTERVAL);

    this.emit('started', {
      sensorId: this.sensorId,
      timestamp: new Date()
    });
  }

  /**
   * @method stop
   * @description Stops the sensor simulation, clearing all intervals.
   * Emits a 'stopped' event.
   */
  stop() {
    if (!this.isRunning) {
      console.log(LOG_MESSAGES.SENSOR_NOT_RUNNING(this.sensorId));
      return;
    }

    console.log(LOG_MESSAGES.SENSOR_STOPPING(this.sensorId));
    this.isRunning = false;

    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }

    if (this.eventIntervalId) {
      clearInterval(this.eventIntervalId);
      this.eventIntervalId = null;
    }

    this.emit('stopped', {
      sensorId: this.sensorId,
      timestamp: new Date()
    });
  }

  /**
   * @method resetInternalState
   * @description Implementación específica para el sensor de ocupación.
   * Restablece el estado interno específico de este tipo de sensor.
   */
  resetInternalState() {
    this.currentOccupancy = 0;
    this.realOccupancy = 0;
    this.occupancyHistory = [];
    this.events = {
      entries: [],
      exits: [],
      lastEventTime: new Date()
    };
    
    // Actualizar currentReading (propiedad de la clase base)
    this.currentReading = {
      value: 0,
      unit: OCCUPANCY_UNIT,
      quality: 'good',
      timestamp: new Date()
    };
  }

  /**
   * @method generateReading
   * @description Generates a new occupancy reading based on simulated real occupancy, applies sensor accuracy,
   * evaluates quality, calculates zone distribution, saves the reading to the database, and emits events.
   * Handles simulated sensor errors.
   * @emits {reading} When a new reading is generated.
   * @emits {alert} When occupancy exceeds warning or critical thresholds.
   * @emits {error} When a simulated sensor error occurs.
   */
  async generateReading() {
    try {
      // Simulate possible sensor error
      if (Math.random() < this.errorRate) {
        throw new Error('Error de detección del sensor de ocupación');
      }

      // Apply sensor accuracy to the real occupancy
      const detectedOccupancy = this.applyDetectionAccuracy(this.realOccupancy);
      this.currentOccupancy = detectedOccupancy;

      // Actualizar currentReading (propiedad de la clase base)
      this.currentReading = {
        value: detectedOccupancy,
        unit: OCCUPANCY_UNIT,
        quality: this.evaluateQuality(detectedOccupancy),
        timestamp: new Date()
      };

      // Evaluate reading quality
      const quality = this.evaluateQuality(detectedOccupancy);

      // Calculate occupancy distribution by zones
      const zoneDistribution = this.calculateZoneDistribution(detectedOccupancy);

      // Create new SensorReading document
      const reading = new SensorReading({
        sensorId: this.sensorId,
        sensorName: this.name,
        sensorType: SENSOR_TYPE,
        value: detectedOccupancy,
        unit: OCCUPANCY_UNIT,
        quality: quality,
        location: this.location,
        additionalData: {
          detectionType: 'presence',
          confidence: this.calculateConfidence(),
          zones: zoneDistribution,
          capacity: this.config.maxCapacity,
          occupancyRate: (detectedOccupancy / this.config.maxCapacity * 100).toFixed(1)
        },
        analysis: {
          trend: this.analyzeTrend(),
          anomaly: this.detectAnomaly(detectedOccupancy),
          threshold: this.checkThresholds(detectedOccupancy)
        }
      });

      await reading.save();

      // Update sensor's last reading in the database
      if (this.dbSensor) {
        // Assuming updateReading method in IoTSensor model updates basic stats
        await this.dbSensor.updateReading(detectedOccupancy);
      }

      // Emit reading event
      this.emit('reading', {
        sensorId: this.sensorId,
        value: detectedOccupancy,
        unit: OCCUPANCY_UNIT,
        quality: quality,
        occupancyRate: (detectedOccupancy / this.config.maxCapacity * 100).toFixed(1) + '%',
        timestamp: new Date(),
        location: this.location,
        zones: zoneDistribution
      });

      // Emit alerts if necessary
      if (quality === 'warning' || quality === 'critical') {
        this.emit('alert', {
          sensorId: this.sensorId,
          type: quality,
          value: detectedOccupancy,
          message: this.getAlertMessage(detectedOccupancy, quality),
          timestamp: new Date()
        });
      }

    } catch (error) {
      // Usar el manejador de errores de la clase base
      this.handleError('generateReading', error);
    }
  }

  /**
   * @method getStatistics
   * @description Retrieves aggregate statistics for the sensor's readings from the database.
   * @param {number} [hours=24] - The number of past hours for which to retrieve statistics.
   * @returns {Promise<object|null>} An object containing summary statistics and hourly patterns, or null if an error occurs.
   */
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
            avgOccupancy: { $avg: '$value' },
            maxOccupancy: { $max: '$value' },
            minOccupancy: { $min: '$value' },
            avgOccupancyRate: { $avg: { $divide: ['$value', this.config.maxCapacity] } },
            totalReadings: { $sum: 1 },
            overCapacityCount: {
              $sum: {
                $cond: [
                  { $gt: ['$value', this.config.maxCapacity * 0.8] }, // Count readings above 80% capacity
                  1,
                  0
                ]
              }
            }
          }
        }
      ]);

      // Get hourly pattern for the last 7 days
      const hourlyPattern = await SensorReading.aggregate([
        {
          $match: {
            sensorId: this.sensorId,
            timestamp: { $gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) }
          }
        },
        {
          $project: {
            hour: { $hour: '$timestamp' },
            value: 1
          }
        },
        {
          $group: {
            _id: '$hour',
            avgOccupancy: { $avg: '$value' }
          }
        },
        {
          $sort: { _id: 1 }
        }
      ]);

      return {
        summary: stats[0] || null,
        hourlyPattern
      };
    } catch (error) {
      // Usar el manejador de errores de la clase base, pero sin marcar como error crítico
      this.handleError('getStatistics', error, false);
      return null;
    }
  }
  simulateOccupancyChange() {
    const now = new Date();
    const hour = now.getHours();
    const minute = now.getMinutes();
    const dayOfWeek = now.getDay(); // Sunday - 0, Saturday - 6

    // Simplified: Less activity on weekends
    if (dayOfWeek === 0 || dayOfWeek === 6) {
      this.realOccupancy = Math.max(0, Math.floor(this.config.maxCapacity * 0.1 * Math.random()));
      return;
    }

    // Get expected occupancy based on daily patterns
    const expectedOccupancy = this.getExpectedOccupancy(hour, minute);

    // Gradual change towards expected occupancy
    const diff = expectedOccupancy - this.realOccupancy;
    const changeRate = 0.2; // 20% of the difference per interval for gradual adjustment
    const change = Math.round(diff * changeRate);

    // Simulate entries and exits
    if (change > 0) {
      // Entries: Randomly add between 1 and 5 people, up to the calculated change
      const entries = Math.min(change, Math.floor(Math.random() * 5) + 1);
      this.realOccupancy = Math.min(this.config.maxCapacity, this.realOccupancy + entries);
      this.recordEvent('entry', entries);
    } else if (change < 0) {
      // Exits: Randomly remove between 1 and 5 people, up to the calculated change
      const exits = Math.min(Math.abs(change), Math.floor(Math.random() * 5) + 1);
      this.realOccupancy = Math.max(0, this.realOccupancy - exits);
      this.recordEvent('exit', exits);
    }

    // Add small random fluctuation for more realism
    if (Math.random() < 0.3) { // 30% chance of a small random change
      const randomChange = Math.random() < 0.5 ? -1 : 1; // -1 or +1
      this.realOccupancy = Math.max(0,
        Math.min(this.config.maxCapacity, this.realOccupancy + randomChange)
      );
    }

    // Ensure occupancy stays within valid bounds
    this.realOccupancy = Math.max(0, Math.min(this.config.maxCapacity, this.realOccupancy));
  }

  /**
   * @method getExpectedOccupancy
   * @description Calculates the expected occupancy based on the current time and predefined patterns.
   * @param {number} hour - Current hour (0-23).
   * @param {number} minute - Current minute (0-59).
   * @returns {number} The expected occupancy count.
   */
  getExpectedOccupancy(hour, minute) {
    const timeValue = hour + minute / 60;
    const pattern = this.occupancyPatterns;

    // Find the current time range in the pattern
    for (let i = 0; i < pattern.length; i++) {
      if (timeValue >= pattern[i].start && timeValue < pattern[i].end) {
        const baseOccupancy = pattern[i].occupancy * this.config.maxCapacity;
        // Add a small random variation to the base occupancy
        const variation = (Math.random() - 0.5) * 0.2; // ±10% variation
        return Math.floor(baseOccupancy * (1 + variation));
      }
    }
    return 0; // Default to 0 if no pattern matches (e.g., outside defined hours)
  }

  /**
   * @method getOccupancyPatterns
   * @description Returns predefined occupancy patterns based on the space type.
   * @param {string} spaceType - The type of space (e.g., 'office', 'meetingRoom', 'cafeteria', 'exhibition').
   * @returns {Array<object>} An array of occupancy pattern objects.
   */
  getOccupancyPatterns(spaceType) {
    const patterns = {
      office: [
        { start: 0, end: 7, occupancy: 0 },
        { start: 7, end: 9, occupancy: 0.3 }, // Gradual arrival
        { start: 9, end: 12, occupancy: 0.8 }, // Morning peak
        { start: 12, end: 14, occupancy: 0.4 }, // Lunch
        { start: 14, end: 17, occupancy: 0.7 }, // Afternoon
        { start: 17, end: 19, occupancy: 0.3 }, // Gradual departure
        { start: 19, end: 24, occupancy: 0.05 } // Night
      ],
      meetingRoom: [
        { start: 0, end: 8, occupancy: 0 },
        { start: 8, end: 9, occupancy: 0.2 },
        { start: 9, end: 11, occupancy: 0.7 }, // Morning meetings
        { start: 11, end: 13, occupancy: 0.8 }, // Peak meetings
        { start: 13, end: 14, occupancy: 0.1 }, // Lunch
        { start: 14, end: 16, occupancy: 0.6 }, // Afternoon meetings
        { start: 16, end: 18, occupancy: 0.4 },
        { start: 18, end: 24, occupancy: 0 }
      ],
      cafeteria: [
        { start: 0, end: 7, occupancy: 0 },
        { start: 7, end: 9, occupancy: 0.4 }, // Breakfast
        { start: 9, end: 11, occupancy: 0.2 },
        { start: 11, end: 14, occupancy: 0.9 }, // Lunch peak
        { start: 14, end: 16, occupancy: 0.3 }, // Afternoon coffee
        { start: 16, end: 18, occupancy: 0.2 },
        { start: 18, end: 24, occupancy: 0 }
      ],
      exhibition: [
        { start: 0, end: 9, occupancy: 0 },
        { start: 9, end: 10, occupancy: 0.2 },
        { start: 10, end: 13, occupancy: 0.6 }, // Morning
        { start: 13, end: 14, occupancy: 0.4 },
        { start: 14, end: 17, occupancy: 0.5 }, // Afternoon
        { start: 17, end: 18, occupancy: 0.2 },
        { start: 18, end: 24, occupancy: 0 }
      ]
    };

    return patterns[spaceType] || patterns.office;
  }

  /**
   * @method applyDetectionAccuracy
   * @description Applies a simulated detection error based on the sensor's accuracy.
   * @param {number} realCount - The actual number of people in the space.
   * @returns {number} The detected occupancy count after applying accuracy.
   */
  applyDetectionAccuracy(realCount) {
    const errorMargin = 1 - this.config.detectionAccuracy;
    // Introduce an error that varies based on errorMargin and a random factor
    const error = Math.floor(realCount * errorMargin * (Math.random() - 0.5) * 2);

    return Math.max(0, Math.min(this.config.maxCapacity, realCount + error));
  }

  /**
   * @method calculateConfidence
   * @description Calculates a confidence score for the current reading based on detection accuracy and recent events.
   * @returns {number} Confidence score (0-100).
   */
  calculateConfidence() {
    let confidence = this.config.detectionAccuracy * 100;

    // Reduce confidence if occupancy is very high (harder to count accurately)
    if (this.currentOccupancy > this.config.maxCapacity * 0.7) {
      confidence -= CONFIDENCE_HIGH_OCCUPANCY_PENALTY;
    }

    // Reduce confidence if there are many rapid changes (more potential for miscounts)
    if (this.events.entries.length + this.events.exits.length > 10) {
      confidence -= CONFIDENCE_RAPID_CHANGE_PENALTY;
    }

    return Math.max(MIN_CONFIDENCE, Math.min(MAX_CONFIDENCE, confidence));
  }

  /**
   * @method calculateZoneDistribution
   * @description Distributes the total detected occupancy across predefined zones based on their percentages.
   * @param {number} totalOccupancy - The total detected occupancy.
   * @returns {Array<object>} An array of zone objects with their respective counts and percentages.
   */
  calculateZoneDistribution(totalOccupancy) {
    let distributedCount = 0;
    const zonesWithOccupancy = this.zones.map(zone => {
      const zoneOccupancy = Math.floor(totalOccupancy * zone.percentage);
      distributedCount += zoneOccupancy;
      return {
        zoneId: zone.zoneId,
        name: zone.name,
        count: zoneOccupancy,
        percentage: totalOccupancy > 0 ?
          ((zoneOccupancy / totalOccupancy) * 100).toFixed(1) : 0
      };
    });

    // Distribute any remaining occupancy due to rounding
    let remainder = totalOccupancy - distributedCount;
    for (let i = 0; i < remainder; i++) {
      zonesWithOccupancy[i % zonesWithOccupancy.length].count++;
    }

    // Recalculate percentages after distributing remainder
    return zonesWithOccupancy.map(zone => ({
      ...zone,
      percentage: totalOccupancy > 0 ?
        ((zone.count / totalOccupancy) * 100).toFixed(1) : 0
    }));
  }

  /**
   * @method evaluateQuality
   * @description Evaluates the quality of the reading ('good', 'warning', 'critical') based on defined thresholds.
   * @param {number} occupancy - The current detected occupancy.
   * @returns {string} The quality status.
   */
  evaluateQuality(occupancy) {
    if (occupancy > this.thresholds.critical.max) {
      return 'critical';
    }

    if (occupancy > this.thresholds.warning.max) {
      return 'warning';
    }

    return 'good';
  }

  /**
   * @method checkThresholds
   * @description Checks if any threshold (specifically max capacity) has been exceeded.
   * @param {number} occupancy - The current detected occupancy.
   * @returns {object} An object indicating if a threshold was exceeded, its type, and value.
   */
  checkThresholds(occupancy) {
    const thresholdStatus = {
      exceeded: false,
      type: '',
      value: 0
    };

    if (occupancy > this.thresholds.max) {
      thresholdStatus.exceeded = true;
      thresholdStatus.type = 'max';
      thresholdStatus.value = this.thresholds.max;
    }

    return thresholdStatus;
  }

  /**
   * @method analyzeTrend
   * @description Analyzes the recent occupancy history to determine a trend ('rising', 'falling', 'stable').
   * @returns {string} The trend of occupancy.
   */
  analyzeTrend() {
    // Ensure history array exists
    if (!this.occupancyHistory) {
      this.occupancyHistory = [];
    }

    // Add current occupancy to history
    this.occupancyHistory.push(this.currentOccupancy);

    // Keep history length manageable
    if (this.occupancyHistory.length > TREND_HISTORY_LENGTH) {
      this.occupancyHistory.shift(); // Remove oldest reading
    }

    // Need at least 3 readings to determine a trend
    if (this.occupancyHistory.length < 3) return 'stable';

    const recentReadings = this.occupancyHistory.slice(-3); // Last 3 readings
    const previousReadings = this.occupancyHistory.slice(0, -3); // Readings before the last 3

    if (previousReadings.length === 0) return 'stable'; // Not enough data for comparison

    const avgRecent = recentReadings.reduce((a, b) => a + b, 0) / recentReadings.length;
    const avgPrevious = previousReadings.reduce((a, b) => a + b, 0) / previousReadings.length;

    const diff = avgRecent - avgPrevious;

    // Define a threshold for what constitutes a significant change
    if (Math.abs(diff) < 2) return 'stable'; // Change of less than 2 people is stable
    return diff > 0 ? 'rising' : 'falling';
  }

  /**
   * @method detectAnomaly
   * @description Detects if the current occupancy is anomalous compared to expected patterns.
   * @param {number} occupancy - The current detected occupancy.
   * @returns {boolean} True if an anomaly is detected, false otherwise.
   */
  detectAnomaly(occupancy) {
    const now = new Date();
    const hour = now.getHours();
    // Get expected occupancy for the current hour (minute is irrelevant for expected range)
    const expectedOccupancy = this.getExpectedOccupancy(hour, 0);
    const tolerance = this.config.maxCapacity * ANOMALY_TOLERANCE_PERCENTAGE; // E.g., 30% of max capacity

    return Math.abs(occupancy - expectedOccupancy) > tolerance;
  }

  /**
   * @method getAlertMessage
   * @description Generates an alert message based on the occupancy and quality status.
   * @param {number} occupancy - The current detected occupancy.
   * @param {string} quality - The quality status ('warning' or 'critical').
   * @returns {string} The formatted alert message.
   */
  getAlertMessage(occupancy, quality) {
    const occupancyRate = (occupancy / this.config.maxCapacity * 100).toFixed(0);

    const messages = {
      warning: `Ocupación alta en ${this.location.spaceName}: ${occupancy} ${OCCUPANCY_UNIT} (${occupancyRate}% de capacidad)`,
      critical: `¡ALERTA! Capacidad casi excedida en ${this.location.spaceName}: ${occupancy} ${OCCUPANCY_UNIT} (${occupancyRate}% de capacidad). Considerar medidas de control.`
    };

    return messages[quality] || `Alerta de ocupación: ${occupancy} ${OCCUPANCY_UNIT}`;
  }

  /**
   * @method recordEvent
   * @description Records an entry or exit event, storing it in the sensor's event history.
   * @param {string} type - Type of event ('entry' or 'exit').
   * @param {number} count - Number of people involved in the event.
   */
  recordEvent(type, count) {
    const event = {
      type,
      count,
      timestamp: new Date()
    };

    if (type === 'entry') {
      this.events.entries.push(event);
      if (this.events.entries.length > HISTORY_MAX_LENGTH) this.events.entries.shift(); // Keep history limited
    } else {
      this.events.exits.push(event);
      if (this.events.exits.length > HISTORY_MAX_LENGTH) this.events.exits.shift(); // Keep history limited
    }

    this.events.lastEventTime = new Date();
  }

  /**
   * @method simulateEvent
   * @description Manually simulates an entry or exit event, affecting the real occupancy count.
   * @param {string} type - The type of event ('entry' or 'exit').
   * @param {number} [count=1] - The number of people entering or exiting.
   */
  simulateEvent(type, count = 1) {
    if (type === 'entry') {
      this.realOccupancy = Math.min(this.config.maxCapacity, this.realOccupancy + count);
      this.recordEvent('entry', count);
      console.log(LOG_MESSAGES.ENTRY_EVENT(count, this.realOccupancy));
    } else if (type === 'exit') {
      this.realOccupancy = Math.max(0, this.realOccupancy - count);
      this.recordEvent('exit', count);
      console.log(LOG_MESSAGES.EXIT_EVENT(count, this.realOccupancy));
    }
  }

  /**
   * @method setOccupancy
   * @description Manually sets the real occupancy to a specific count.
   * @param {number} count - The desired occupancy count.
   */
  setOccupancy(count) {
    this.realOccupancy = Math.max(0, Math.min(this.config.maxCapacity, count));
    console.log(LOG_MESSAGES.OCCUPANCY_SET(this.sensorId, this.realOccupancy));
  }

  /**
   * @method evacuate
   * @description Simulates an evacuation, setting occupancy to zero and recording an exit event.
   * Emits an 'evacuation' event.
   * @emits {evacuation} When an evacuation is simulated.
   */
  evacuate() {
    const previousOccupancy = this.realOccupancy;
    this.realOccupancy = 0;
    this.recordEvent('exit', previousOccupancy);
    console.log(LOG_MESSAGES.EVACUATION(this.sensorId, previousOccupancy));

    this.emit('evacuation', {
      sensorId: this.sensorId,
      evacuatedCount: previousOccupancy,
      timestamp: new Date()
    });
  }

  /**
   * @method getStatistics
   * @description Retrieves aggregate statistics for the sensor's readings from the database.
   * @param {number} [hours=24] - The number of past hours for which to retrieve statistics.
   * @returns {Promise<object|null>} An object containing summary statistics and hourly patterns, or null if an error occurs.
   */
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
            avgOccupancy: { $avg: '$value' },
            maxOccupancy: { $max: '$value' },
            minOccupancy: { $min: '$value' },
            avgOccupancyRate: { $avg: { $divide: ['$value', this.config.maxCapacity] } },
            totalReadings: { $sum: 1 },
            overCapacityCount: {
              $sum: {
                $cond: [
                  { $gt: ['$value', this.config.maxCapacity * 0.8] }, // Count readings above 80% capacity
                  1,
                  0
                ]
              }
            }
          }
        }
      ]);

      // Get hourly pattern for the last 7 days
      const hourlyPattern = await SensorReading.aggregate([
        {
          $match: {
            sensorId: this.sensorId,
            timestamp: { $gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) }
          }
        },
        {
          $project: {
            hour: { $hour: '$timestamp' },
            value: 1
          }
        },
        {
          $group: {
            _id: '$hour',
            avgOccupancy: { $avg: '$value' }
          }
        },
        {
          $sort: { _id: 1 }
        }
      ]);

      return {
        summary: stats[0] || null,
        hourlyPattern
      };
    } catch (error) {
      this.handleError('getStatistics', error);
      return null;
    }
  }

  /**
   * @method cleanup
   * @description Stops the sensor simulation, deactivates its database record, and removes all event listeners.
   */
  async cleanup() {
    this.stop(); // Stop simulation intervals

    if (this.dbSensor) {
      this.dbSensor.status = 'inactive';
      await this.dbSensor.save();
    }

    this.removeAllListeners(); // Remove all event listeners to prevent memory leaks
    console.log(LOG_MESSAGES.SENSOR_CLEANED_UP(this.sensorId));
  }

  /**
   * @private
   * @method handleError
   * @description Centralized error handling method for the sensor. Logs the error and emits an 'error' event.
   * @param {string} methodName - The name of the method where the error occurred.
   * @param {Error} error - The error object.
   */
  handleError(methodName, error) {
    const errorMessage = error.message || 'Unknown error';
    console.error(LOG_MESSAGES.SENSOR_ERROR(this.sensorId, errorMessage), error);

    this.emit('error', {
      sensorId: this.sensorId,
      method: methodName,
      error: errorMessage,
      timestamp: new Date()
    });
  }
}

module.exports = OccupancySensorSimulator;