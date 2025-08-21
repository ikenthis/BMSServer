// utils/sensors/sensorBaseClass.js
const EventEmitter = require('events');

/**
 * @class SensorBaseClass
 * @description Clase base para implementar simuladores de sensores IoT
 * @extends EventEmitter
 */
class SensorBaseClass extends EventEmitter {
  constructor(sensorConfig) {
    super();
    
    // Propiedades básicas
    this.sensorId = sensorConfig.sensorId;
    this.name = sensorConfig.name || `Sensor ${this.sensorId}`;
    this.type = sensorConfig.type || 'generic';
    this.location = sensorConfig.location || {};
    
    // Estado operativo
    this.isRunning = false;
    this.hasError = false;
    this.errorMessage = '';
    this.lastErrorTime = null;
    this.errorCount = 0;
    this.maxErrorsBeforeInactive = sensorConfig.maxErrorsBeforeInactive || 5;
    this.recoveryAttempts = 0;
    this.maxRecoveryAttempts = sensorConfig.maxRecoveryAttempts || 3;
    
    // Estado de la simulación
    this.intervalId = null;
    this.eventIntervalId = null;
    this.currentReading = null;
    
    // Referencia al documento en la base de datos (si existe)
    this.dbSensor = null;
  }
  
  /**
   * @method initialize
   * @description Inicializa el sensor (debe ser implementado por clases hijas)
   * @returns {Promise<Object>} Documento del sensor en la base de datos
   */
  async initialize() {
    throw new Error('El método initialize() debe ser implementado por la clase hija');
  }
  
  /**
   * @method start
   * @description Inicia la simulación del sensor (debe ser implementado por clases hijas)
   */
  start() {
    throw new Error('El método start() debe ser implementado por la clase hija');
  }
  
  /**
   * @method stop
   * @description Detiene la simulación del sensor (debe ser implementado por clases hijas)
   */
  stop() {
    throw new Error('El método stop() debe ser implementado por la clase hija');
  }
  
  /**
   * @method reset
   * @description Reinicia el sensor, restaurando su estado inicial
   */
  reset() {
    this.stop();
    this.clearErrorState();
    this.resetInternalState();
    console.log(`🔄 Sensor ${this.sensorId} reiniciado a estado inicial`);
    this.emit('reset', {
      sensorId: this.sensorId,
      timestamp: new Date()
    });
  }
  
  /**
   * @method resetInternalState
   * @description Restablece el estado interno del sensor (debe ser implementado por clases hijas)
   */
  resetInternalState() {
    // Método para ser sobrescrito por clases hijas
    // Por defecto, no hace nada
  }
  
  /**
   * @method clearErrorState
   * @description Limpia el estado de error del sensor
   */
  clearErrorState() {
    this.hasError = false;
    this.errorMessage = '';
    this.errorCount = 0;
    this.recoveryAttempts = 0;
    
    // Actualizar estado en la base de datos si está disponible
    if (this.dbSensor) {
      this.dbSensor.status = 'active';
      this.dbSensor.save().catch(err => {
        console.error(`Error al actualizar estado del sensor ${this.sensorId} en DB:`, err);
      });
    }
    
    this.emit('errorCleared', {
      sensorId: this.sensorId,
      timestamp: new Date()
    });
  }
  
  /**
   * @method handleError
   * @description Maneja errores del sensor de forma centralizada
   * @param {string} methodName - Nombre del método donde ocurrió el error
   * @param {Error} error - Objeto de error
   * @param {boolean} [critical=false] - Si el error es crítico
   */
  handleError(methodName, error, critical = false) {
    const errorMessage = error.message || 'Error desconocido';
    
    this.hasError = true;
    this.errorMessage = errorMessage;
    this.lastErrorTime = new Date();
    this.errorCount++;
    
    console.error(`❌ Error en sensor ${this.sensorId} (${methodName}): ${errorMessage}`, error);
    
    // Emitir evento de error
    this.emit('error', {
      sensorId: this.sensorId,
      method: methodName,
      error: errorMessage,
      timestamp: new Date(),
      critical: critical
    });
    
    // Si es un error crítico o se alcanza el número máximo de errores, marcar como inactivo
    if (critical || this.errorCount >= this.maxErrorsBeforeInactive) {
      this.stop();
      
      // Actualizar estado en la base de datos
      if (this.dbSensor) {
        this.dbSensor.status = 'error';
        this.dbSensor.save().catch(err => {
          console.error(`Error al actualizar estado del sensor ${this.sensorId} en DB:`, err);
        });
      }
      
      this.emit('inactive', {
        sensorId: this.sensorId,
        reason: 'error',
        errorCount: this.errorCount,
        timestamp: new Date()
      });
    }
  }
  
  /**
   * @method attemptRecovery
   * @description Intenta recuperar el sensor después de un error
   * @returns {boolean} True si el intento tuvo éxito
   */
  attemptRecovery() {
    if (!this.hasError) return true;
    
    // Incrementar contador de intentos
    this.recoveryAttempts++;
    
    console.log(`🔄 Intentando recuperar sensor ${this.sensorId} (intento ${this.recoveryAttempts}/${this.maxRecoveryAttempts})`);
    
    // Si se supera el número máximo de intentos, no seguir intentando
    if (this.recoveryAttempts > this.maxRecoveryAttempts) {
      console.error(`❌ No se pudo recuperar el sensor ${this.sensorId} después de ${this.maxRecoveryAttempts} intentos`);
      return false;
    }
    
    // Reiniciar estado
    this.clearErrorState();
    
    // Reiniciar sensor
    this.reset();
    
    // Intentar iniciar
    try {
      this.start();
      console.log(`✅ Sensor ${this.sensorId} recuperado exitosamente`);
      
      this.emit('recovered', {
        sensorId: this.sensorId,
        timestamp: new Date(),
        attempts: this.recoveryAttempts
      });
      
      return true;
    } catch (error) {
      this.handleError('attemptRecovery', error);
      return false;
    }
  }
  
  /**
   * @method cleanup
   * @description Limpia los recursos del sensor antes de eliminarlo
   */
  async cleanup() {
    this.stop();
    
    if (this.dbSensor) {
      this.dbSensor.status = 'inactive';
      await this.dbSensor.save();
    }
    
    this.removeAllListeners();
    console.log(`🧹 Sensor ${this.sensorId} limpiado y desconectado`);
  }
  
  /**
   * @method toJSON
   * @description Devuelve una representación JSON del sensor
   * @returns {Object} Representación JSON del sensor
   */
  toJSON() {
    return {
      sensorId: this.sensorId,
      name: this.name,
      type: this.type,
      location: this.location,
      status: this.isRunning ? (this.hasError ? 'error' : 'active') : 'inactive',
      error: this.hasError ? {
        message: this.errorMessage,
        time: this.lastErrorTime,
        count: this.errorCount
      } : null,
      currentReading: this.currentReading
    };
  }
}

module.exports = SensorBaseClass;