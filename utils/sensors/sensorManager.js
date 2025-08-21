// utils/sensors/sensorManager.js
const EventEmitter = require('events');
const TemperatureSensorSimulator = require('./temperatureSensorSimulator');
const OccupancySensorSimulator = require('./occupancySensorSimulator');
const IoTSensor = require('../../model/iotSensor');
const SensorReading = require('../../model/SensorReading');
const webSocketServer = require('../websocket/websocketServer');

class SensorManager extends EventEmitter {
  constructor() {
    super();
    this.sensors = new Map();
    this.isRunning = false;
    this.monitoringInterval = null;
    this.cleanupInterval = null;
    this.errorRecoveryInterval = null;
    this.recoveryEnabled = true;
    this.recoveryIntervalMs = 60000; // 1 minuto entre intentos de recuperación
  }
  
  async initialize() {
    console.log('🚀 Inicializando Gestor de Sensores IoT...');
    
    try {
      // Configurar limpieza automática de lecturas antiguas
      this.setupCleanupJob();
      
      // Configurar recuperación automática de sensores con error
      this.setupErrorRecovery();
      
      // Cargar sensores existentes de la base de datos
      const existingSensors = await IoTSensor.find({ isActive: true });
      console.log(`📡 ${existingSensors.length} sensores activos encontrados en la base de datos`);
      
      // Cargar sensores existentes a memoria
      for (const dbSensor of existingSensors) {
        try {
          // Solo cargar si tiene un estado activo
          if (dbSensor.status === 'active') {
            const config = {
              sensorId: dbSensor.sensorId,
              name: dbSensor.name,
              type: dbSensor.type,
              location: dbSensor.location,
              ...dbSensor.config,
              ...dbSensor.simulation
            };
            
            await this.createSensor(config);
            console.log(`✅ Sensor ${dbSensor.sensorId} cargado desde la base de datos`);
          }
        } catch (error) {
          console.error(`❌ Error al cargar sensor ${dbSensor.sensorId}:`, error);
        }
      }
      
      // Inicializar monitoreo
      this.startMonitoring();
      
      console.log('✅ Gestor de Sensores IoT inicializado correctamente');
      return true;
      
    } catch (error) {
      console.error('❌ Error al inicializar el gestor de sensores:', error);
      throw error;
    }
  }
  
  async createSensor(sensorConfig) {
    try {
      // Validar configuración
      if (!sensorConfig.sensorId) {
        throw new Error('sensorId es requerido');
      }
      
      if (!sensorConfig.type) {
        throw new Error('type es requerido');
      }
      
      if (!sensorConfig.location?.spaceGuid) {
        throw new Error('location.spaceGuid es requerido');
      }
      
      // Verificar si el sensor ya existe
      if (this.sensors.has(sensorConfig.sensorId)) {
        throw new Error(`El sensor ${sensorConfig.sensorId} ya existe`);
      }
      
      let sensor;
      
      // Crear el simulador según el tipo
      switch (sensorConfig.type) {
        case 'temperature':
          sensor = new TemperatureSensorSimulator(sensorConfig);
          break;
          
        case 'occupancy':
          sensor = new OccupancySensorSimulator(sensorConfig);
          break;
          
        default:
          throw new Error(`Tipo de sensor no soportado: ${sensorConfig.type}`);
      }
      
      // Inicializar el sensor
      await sensor.initialize();
      
      // Configurar listeners
      this.setupSensorListeners(sensor);
      
      // Agregar a la colección
      this.sensors.set(sensorConfig.sensorId, sensor);
      
      console.log(`✅ Sensor ${sensorConfig.sensorId} creado exitosamente`);
      
      // Emitir evento
      this.emit('sensorCreated', {
        sensorId: sensorConfig.sensorId,
        type: sensorConfig.type,
        location: sensorConfig.location
      });
      
      return sensor;
      
    } catch (error) {
      console.error('❌ Error al crear sensor:', error);
      throw error;
    }
  }
  
  async startSensor(sensorId) {
    const sensor = this.sensors.get(sensorId);
    
    if (!sensor) {
      throw new Error(`Sensor ${sensorId} no encontrado`);
    }
    
    // Si el sensor tiene error, intentar recuperarlo primero
    if (sensor.hasError) {
      const recovered = sensor.attemptRecovery();
      if (!recovered) {
        throw new Error(`No se pudo recuperar el sensor ${sensorId} del estado de error`);
      }
      return true;
    }
    
    sensor.start();
    return true;
  }
  
  async stopSensor(sensorId) {
    const sensor = this.sensors.get(sensorId);
    
    if (!sensor) {
      throw new Error(`Sensor ${sensorId} no encontrado`);
    }
    
    sensor.stop();
    return true;
  }
  
  async resetSensor(sensorId) {
    const sensor = this.sensors.get(sensorId);
    
    if (!sensor) {
      throw new Error(`Sensor ${sensorId} no encontrado`);
    }
    
    if (!sensor.reset) {
      throw new Error(`El sensor ${sensorId} no implementa el método reset()`);
    }
    
    sensor.reset();
    
    // Actualizar estado en la base de datos
    if (sensor.dbSensor) {
      sensor.dbSensor.status = 'active';
      await sensor.dbSensor.save();
    }
    
    console.log(`🔄 Sensor ${sensorId} reiniciado manualmente`);
    
    this.emit('sensorReset', {
      sensorId,
      timestamp: new Date(),
      automatic: false
    });
    
    return true;
  }
  
  async removeSensor(sensorId) {
    const sensor = this.sensors.get(sensorId);
    
    if (!sensor) {
      throw new Error(`Sensor ${sensorId} no encontrado`);
    }
    
    // Limpiar el sensor
    await sensor.cleanup();
    
    // Remover de la colección
    this.sensors.delete(sensorId);
    
    console.log(`🗑️ Sensor ${sensorId} removido`);
    
    this.emit('sensorRemoved', { sensorId });
    
    return true;
  }
  
  async startAll() {
    console.log('▶️ Iniciando todos los sensores...');
    
    const results = {
      success: 0,
      failed: 0,
      errors: []
    };
    
    for (const [sensorId, sensor] of this.sensors) {
      try {
        sensor.start();
        console.log(`✅ Sensor ${sensorId} iniciado`);
        results.success++;
      } catch (error) {
        console.error(`❌ Error al iniciar sensor ${sensorId}:`, error);
        results.failed++;
        results.errors.push({
          sensorId,
          error: error.message
        });
      }
    }
    
    this.isRunning = true;
    this.emit('allStarted', { 
      count: this.sensors.size,
      results
    });
    
    return results;
  }
  
  async stopAll() {
    console.log('⏹️ Deteniendo todos los sensores...');
    
    const results = {
      success: 0,
      failed: 0,
      errors: []
    };
    
    for (const [sensorId, sensor] of this.sensors) {
      try {
        sensor.stop();
        console.log(`✅ Sensor ${sensorId} detenido`);
        results.success++;
      } catch (error) {
        console.error(`❌ Error al detener sensor ${sensorId}:`, error);
        results.failed++;
        results.errors.push({
          sensorId,
          error: error.message
        });
      }
    }
    
    this.isRunning = false;
    this.emit('allStopped', { 
      count: this.sensors.size,
      results
    });
    
    return results;
  }
  
  /**
   * @method resetAllErrorSensors
   * @description Reinicia todos los sensores en estado de error
   * @returns {Object} Resultados de la operación
   */
  async resetAllErrorSensors() {
    console.log('🔄 Reiniciando todos los sensores con error...');
    
    const results = {
      success: 0,
      failed: 0,
      errors: []
    };
    
    for (const [sensorId, sensor] of this.sensors) {
      if (!sensor.hasError) continue;
      
      try {
        if (sensor.reset) {
          sensor.reset();
          
          // Intenta iniciar el sensor nuevamente
          setTimeout(() => {
            try {
              sensor.start();
            } catch (startError) {
              console.error(`❌ Error al iniciar sensor ${sensorId} después del reset:`, startError);
            }
          }, 1000);
          
          console.log(`✅ Sensor ${sensorId} reiniciado`);
          results.success++;
        } else {
          throw new Error(`El sensor no implementa el método reset()`);
        }
      } catch (error) {
        console.error(`❌ Error al reiniciar sensor ${sensorId}:`, error);
        results.failed++;
        results.errors.push({
          sensorId,
          error: error.message
        });
      }
    }
    
    this.emit('errorsReset', { 
      results
    });
    
    return results;
  }
  
  setupSensorListeners(sensor) {
    // Reenviar eventos del sensor
    sensor.on('reading', (data) => {
      this.emit('sensorReading', data);
      
      // Si el WebSocket está inicializado, notificar a los clientes suscritos
      if (webSocketServer.isInitialized) {
        webSocketServer.broadcast(`sensor:${data.sensorId}`, {
          type: 'reading',
          ...data
        });
        
        // También emitir en el canal general de lecturas
        webSocketServer.broadcast('readings', data);
      }
    });
    
    sensor.on('alert', (data) => {
      this.emit('sensorAlert', data);
      
      if (webSocketServer.isInitialized) {
        webSocketServer.broadcast(`sensor:${data.sensorId}`, {
          type: 'alert',
          ...data
        });
        
        webSocketServer.broadcast('alerts', data);
      }
    });
    
    sensor.on('error', (data) => {
      this.emit('sensorError', data);
      
      if (webSocketServer.isInitialized) {
        webSocketServer.broadcast(`sensor:${data.sensorId}`, {
          type: 'error',
          ...data
        });
        
        webSocketServer.broadcast('errors', data);
      }
    });
    
    sensor.on('started', (data) => {
      this.emit('sensorStarted', data);
      
      if (webSocketServer.isInitialized) {
        webSocketServer.broadcast(`sensor:${data.sensorId}`, {
          type: 'status',
          status: 'started',
          ...data
        });
        
        webSocketServer.broadcast('status', {
          type: 'status',
          status: 'started',
          ...data
        });
      }
    });
    
    sensor.on('stopped', (data) => {
      this.emit('sensorStopped', data);
      
      if (webSocketServer.isInitialized) {
        webSocketServer.broadcast(`sensor:${data.sensorId}`, {
          type: 'status',
          status: 'stopped',
          ...data
        });
        
        webSocketServer.broadcast('status', {
          type: 'status',
          status: 'stopped',
          ...data
        });
      }
    });
    
    sensor.on('reset', (data) => {
      this.emit('sensorReset', data);
      
      if (webSocketServer.isInitialized) {
        webSocketServer.broadcast(`sensor:${data.sensorId}`, {
          type: 'status',
          status: 'reset',
          ...data
        });
        
        webSocketServer.broadcast('status', {
          type: 'status',
          status: 'reset',
          ...data
        });
      }
    });
    
    sensor.on('recovered', (data) => {
      this.emit('sensorRecovered', data);
      
      if (webSocketServer.isInitialized) {
        webSocketServer.broadcast(`sensor:${data.sensorId}`, {
          type: 'status',
          status: 'recovered',
          ...data
        });
        
        webSocketServer.broadcast('status', {
          type: 'status',
          status: 'recovered',
          ...data
        });
      }
    });
    
    sensor.on('inactive', (data) => {
      this.emit('sensorInactive', data);
      
      if (webSocketServer.isInitialized) {
        webSocketServer.broadcast(`sensor:${data.sensorId}`, {
          type: 'status',
          status: 'inactive',
          ...data
        });
        
        webSocketServer.broadcast('status', {
          type: 'status',
          status: 'inactive',
          ...data
        });
      }
    });
  }
  
  startMonitoring() {
    if (this.monitoringInterval) return;
    
    console.log('👁️ Iniciando monitoreo de sensores...');
    
    // Monitorear estado cada minuto
    this.monitoringInterval = setInterval(async () => {
      const status = await this.getSystemStatus();
      this.emit('systemStatus', status);
      
      // Verificar sensores con problemas
      if (status.sensors.error > 0 || status.sensors.inactive > 0) {
        this.emit('systemWarning', {
          message: `${status.sensors.error} sensores en error, ${status.sensors.inactive} inactivos`,
          status
        });
        
        // Notificar por WebSocket
        if (webSocketServer.isInitialized) {
          webSocketServer.broadcast('system', {
            type: 'warning',
            message: `${status.sensors.error} sensores en error, ${status.sensors.inactive} inactivos`,
            status
          });
        }
      }
      
      // Emitir estado por WebSocket
      if (webSocketServer.isInitialized) {
        webSocketServer.broadcast('system', {
          type: 'systemStatus',
          ...status
        });
      }
    }, 60000); // Cada minuto
  }
  
  stopMonitoring() {
    if (this.monitoringInterval) {
      clearInterval(this.monitoringInterval);
      this.monitoringInterval = null;
      console.log('👁️ Monitoreo detenido');
    }
  }
  
  setupCleanupJob() {
    // Limpiar lecturas antiguas cada 24 horas
    this.cleanupInterval = setInterval(async () => {
      try {
        const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
        
        const result = await SensorReading.deleteMany({
          timestamp: { $lt: thirtyDaysAgo },
          archived: true
        });
        
        console.log(`🧹 Limpieza automática: ${result.deletedCount} lecturas antiguas eliminadas`);
        
      } catch (error) {
        console.error('❌ Error en limpieza automática:', error);
      }
    }, 24 * 60 * 60 * 1000); // Cada 24 horas
  }
  
  /**
   * @method setupErrorRecovery
   * @description Configura un intervalo para intentar recuperar sensores en estado de error
   */
  setupErrorRecovery() {
    if (this.errorRecoveryInterval) return;
    
    console.log('🔄 Configurando recuperación automática de sensores...');
    
    this.errorRecoveryInterval = setInterval(() => {
      if (!this.recoveryEnabled) return;
      
      // Buscar sensores con error
      const errorSensors = Array.from(this.sensors.values())
        .filter(sensor => sensor.hasError);
      
      if (errorSensors.length === 0) return;
      
      console.log(`🔄 Intentando recuperar ${errorSensors.length} sensores con error...`);
      
      // Intentar recuperarlos
      for (const sensor of errorSensors) {
        try {
          const recovered = sensor.attemptRecovery();
          if (recovered) {
            console.log(`✅ Sensor ${sensor.sensorId} recuperado automáticamente`);
          }
        } catch (error) {
          console.error(`❌ Error al intentar recuperar sensor ${sensor.sensorId}:`, error);
        }
      }
    }, this.recoveryIntervalMs);
  }
  
  /**
   * @method enableAutoRecovery
   * @description Habilita la recuperación automática de sensores
   */
  enableAutoRecovery() {
    this.recoveryEnabled = true;
    console.log('✅ Recuperación automática de sensores habilitada');
  }
  
  /**
   * @method disableAutoRecovery
   * @description Deshabilita la recuperación automática de sensores
   */
  disableAutoRecovery() {
    this.recoveryEnabled = false;
    console.log('⛔ Recuperación automática de sensores deshabilitada');
  }
  
  // Métodos de consulta
  getSensor(sensorId) {
    return this.sensors.get(sensorId);
  }
  
  getAllSensors() {
    return Array.from(this.sensors.values());
  }
  
  getSensorsByType(type) {
    return Array.from(this.sensors.values()).filter(sensor => 
      sensor.type === type || sensor.config?.type === type
    );
  }
  
  getSensorsBySpace(spaceGuid) {
    return Array.from(this.sensors.values()).filter(sensor => 
      sensor.location?.spaceGuid === spaceGuid
    );
  }
  
  /**
   * @method getErrorSensors
   * @description Obtiene los sensores que están en estado de error
   * @returns {Array} Lista de sensores con error
   */
  getErrorSensors() {
    return Array.from(this.sensors.values()).filter(sensor => 
      sensor.hasError
    );
  }
  
  async getSystemStatus() {
    try {
      const [activeCount, errorCount, inactiveCount] = await Promise.all([
        IoTSensor.countDocuments({ status: 'active' }),
        IoTSensor.countDocuments({ status: 'error' }),
        IoTSensor.countDocuments({ status: 'inactive' })
      ]);
      
      const recentReadings = await SensorReading.countDocuments({
        timestamp: { $gte: new Date(Date.now() - 5 * 60 * 1000) }
      });
      
      const alerts = await SensorReading.countDocuments({
        quality: { $in: ['warning', 'critical'] },
        timestamp: { $gte: new Date(Date.now() - 60 * 60 * 1000) }
      });
      
      // Contar sensores con error en memoria
      const errorSensorsCount = this.getErrorSensors().length;
      
      return {
        timestamp: new Date(),
        sensors: {
          total: this.sensors.size,
          active: activeCount,
          error: errorCount,
          errorInMemory: errorSensorsCount,
          inactive: inactiveCount,
          running: Array.from(this.sensors.values()).filter(s => s.isRunning).length
        },
        readings: {
          recentCount: recentReadings,
          rate: (recentReadings / 5).toFixed(1) + ' lecturas/min'
        },
        alerts: {
          lastHour: alerts
        },
        system: {
          uptime: process.uptime(),
          memory: process.memoryUsage(),
          isRunning: this.isRunning,
          recoveryEnabled: this.recoveryEnabled
        }
      };
      
    } catch (error) {
      console.error('Error al obtener estado del sistema:', error);
      return null;
    }
  }
  
  async getSpaceEnvironment(spaceGuid) {
    try {
      // Obtener últimas lecturas de todos los sensores en el espacio
      const sensors = await IoTSensor.find({ 
        'location.spaceGuid': spaceGuid,
        isActive: true 
      });
      
      const environment = {
        spaceGuid,
        timestamp: new Date(),
        sensors: sensors.length,
        conditions: {}
      };
      
      // Obtener última lectura de cada tipo de sensor
      for (const sensor of sensors) {
        const lastReading = await SensorReading.findOne({ 
          sensorId: sensor.sensorId 
        }).sort({ timestamp: -1 });
        
        if (lastReading) {
          environment.conditions[sensor.type] = {
            value: lastReading.value,
            unit: lastReading.unit,
            quality: lastReading.quality,
            timestamp: lastReading.timestamp,
            sensorName: sensor.name
          };
        }
      }
      
      return environment;
      
    } catch (error) {
      console.error('Error al obtener ambiente del espacio:', error);
      return null;
    }
  }
  
  // Métodos de control para simulación
  async simulateTemperatureChange(sensorId, change) {
    const sensor = this.sensors.get(sensorId);
    
    if (!sensor || sensor.type !== 'temperature') {
      throw new Error('Sensor de temperatura no encontrado');
    }
    
    sensor.config.baseTemperature += change;
    console.log(`🌡️ Temperatura base ajustada en ${change}°C para sensor ${sensorId}`);
  }
  
  async simulateOccupancyEvent(sensorId, eventType, count = 1) {
    const sensor = this.sensors.get(sensorId);
    
    if (!sensor || sensor.type !== 'occupancy') {
      throw new Error('Sensor de ocupación no encontrado');
    }
    
    sensor.simulateEvent(eventType, count);
  }
  
  async setEnvironmentalFactor(sensorId, factor, value) {
    const sensor = this.sensors.get(sensorId);
    
    if (!sensor) {
      throw new Error('Sensor no encontrado');
    }
    
    // Para sensores de temperatura
    if (sensor.environmentalFactors) {
      switch (factor) {
        case 'occupancy':
          sensor.setOccupancy(value);
          break;
        case 'hvac':
          sensor.setHVACStatus(value);
          break;
        case 'door':
          sensor.setDoorStatus(value);
          break;
      }
    }
  }
  
  // Limpieza general
  async cleanup() {
    console.log('🧹 Limpiando gestor de sensores...');
    
    // Detener monitoreo
    this.stopMonitoring();
    
    // Detener limpieza automática
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
      this.cleanupInterval = null;
    }
    
    // Detener recuperación automática
    if (this.errorRecoveryInterval) {
      clearInterval(this.errorRecoveryInterval);
      this.errorRecoveryInterval = null;
    }
    
    // Limpiar todos los sensores
    for (const [sensorId, sensor] of this.sensors) {
      await sensor.cleanup();
    }
    
    // Limpiar colección
    this.sensors.clear();
    
    // Remover listeners
    this.removeAllListeners();
    
    console.log('✅ Gestor de sensores limpiado');
  }
}

// Singleton
module.exports = new SensorManager();