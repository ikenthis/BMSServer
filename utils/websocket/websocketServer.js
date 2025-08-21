// utils/websocket/websocketServer.js
const WebSocket = require('ws');
const sensorManager = require('../sensors/sensorManager');

class WebSocketServer {
  constructor() {
    this.wss = null;
    this.clients = new Map(); // Map para guardar clientes y sus suscripciones
    this.isInitialized = false;
  }

  initialize(server) {
    if (this.isInitialized) return;
    
    console.log('🔌 Inicializando servidor WebSocket para sensores IoT...');
    
    // Crear servidor WebSocket
    this.wss = new WebSocket.Server({ server });
    
    // Configurar evento de conexión
    this.wss.on('connection', this.handleConnection.bind(this));
    
    // Suscribirse a eventos del gestor de sensores
    this.setupSensorEvents();
    
    this.isInitialized = true;
    console.log('✅ Servidor WebSocket inicializado');
  }
  
  handleConnection(ws, req) {
    try {
      console.log('📡 Nueva conexión WebSocket');
      
      // Guardar cliente con suscripción vacía
      const clientId = this.generateClientId();
      this.clients.set(ws, {
        id: clientId,
        subscriptions: new Set(),
        lastActivity: Date.now()
      });
      
      // Evento de recepción de mensajes
      ws.on('message', (message) => this.handleMessage(ws, message));
      
      // Evento de cierre de conexión
      ws.on('close', () => {
        console.log(`📡 Cliente ${clientId} desconectado`);
        this.clients.delete(ws);
      });
      
      // Evento de error
      ws.on('error', (error) => {
        console.error(`❌ Error en WebSocket: ${error.message}`);
        this.clients.delete(ws);
      });
      
      // CORRECCIÓN: Validar sensorManager antes de acceder a sus propiedades
      const systemStatus = this.getSystemStatus();
      
      // Enviar mensaje de bienvenida
      this.sendToClient(ws, {
        type: 'connection',
        status: 'success',
        clientId,
        message: 'Conectado al servidor de sensores IoT',
        timestamp: new Date().toISOString(),
        systemStatus
      });
      
    } catch (error) {
      console.error('❌ Error en handleConnection:', error);
      // Intentar cerrar la conexión de forma segura
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.close();
      }
    }
  }
  
  // NUEVO MÉTODO: Obtener estado del sistema de forma segura
  getSystemStatus() {
    try {
      // Verificar que sensorManager existe y tiene los métodos necesarios
      if (!sensorManager) {
        console.warn('⚠️ sensorManager no está disponible');
        return {
          activeSensors: 0,
          isRunning: false,
          error: 'SensorManager no disponible'
        };
      }
      
      // Verificar si tiene la propiedad sensors y es un Map/Set
      let activeSensors = 0;
      if (sensorManager.sensors) {
        if (typeof sensorManager.sensors.size === 'number') {
          activeSensors = sensorManager.sensors.size;
        } else if (Array.isArray(sensorManager.sensors)) {
          activeSensors = sensorManager.sensors.length;
        } else if (typeof sensorManager.sensors === 'object') {
          activeSensors = Object.keys(sensorManager.sensors).length;
        }
      }
      
      // Verificar si tiene la propiedad isRunning
      const isRunning = Boolean(sensorManager.isRunning);
      
      return {
        activeSensors,
        isRunning,
        sensorManagerAvailable: true
      };
      
    } catch (error) {
      console.error('❌ Error obteniendo estado del sistema:', error);
      return {
        activeSensors: 0,
        isRunning: false,
        error: error.message
      };
    }
  }
  
  handleMessage(ws, message) {
    try {
      const data = JSON.parse(message);
      const client = this.clients.get(ws);
      
      if (!client) return;
      
      // Actualizar última actividad
      client.lastActivity = Date.now();
      
      switch (data.action) {
        case 'subscribe':
          this.handleSubscribe(ws, client, data);
          break;
        
        case 'unsubscribe':
          this.handleUnsubscribe(ws, client, data);
          break;
        
        case 'getSensors':
          this.handleGetSensors(ws);
          break;
        
        case 'getSensorDetails':
          this.handleGetSensorDetails(ws, data.sensorId);
          break;
        
        case 'controlSensor':
          this.handleControlSensor(ws, data);
          break;
        
        case 'ping':
          this.sendToClient(ws, { type: 'pong', timestamp: new Date().toISOString() });
          break;
          
        default:
          this.sendToClient(ws, { 
            type: 'error', 
            message: 'Acción no reconocida',
            originalAction: data.action
          });
      }
    } catch (error) {
      console.error('Error procesando mensaje WebSocket:', error);
      this.sendToClient(ws, { 
        type: 'error', 
        message: 'Error procesando mensaje',
        error: error.message
      });
    }
  }
  
  handleSubscribe(ws, client, data) {
    if (!data.channel) {
      return this.sendToClient(ws, {
        type: 'error',
        message: 'Se requiere un canal para suscribirse'
      });
    }
    
    // Añadir a las suscripciones del cliente
    client.subscriptions.add(data.channel);
    
    console.log(`📡 Cliente ${client.id} suscrito a: ${data.channel}`);
    
    this.sendToClient(ws, {
      type: 'subscription',
      status: 'success',
      channel: data.channel,
      message: `Suscrito a ${data.channel}`
    });
    
    // Si es un sensor específico, enviar la última lectura de inmediato
    if (data.channel.startsWith('sensor:')) {
      const sensorId = data.channel.split(':')[1];
      
      // CORRECCIÓN: Validar sensorManager antes de usar
      if (sensorManager && typeof sensorManager.getSensor === 'function') {
        const sensor = sensorManager.getSensor(sensorId);
        
        if (sensor) {
          // Enviar estado actual del sensor
          this.sendToClient(ws, {
            type: 'sensorStatus',
            sensorId: sensor.sensorId,
            status: sensor.isRunning ? 'active' : 'inactive',
            error: sensor.hasError
          });
        }
      }
    }
  }
  
  handleUnsubscribe(ws, client, data) {
    if (!data.channel) {
      return this.sendToClient(ws, {
        type: 'error',
        message: 'Se requiere un canal para desuscribirse'
      });
    }
    
    // Eliminar de las suscripciones
    client.subscriptions.delete(data.channel);
    
    console.log(`📡 Cliente ${client.id} desuscrito de: ${data.channel}`);
    
    this.sendToClient(ws, {
      type: 'subscription',
      status: 'success',
      channel: data.channel,
      message: `Desuscrito de ${data.channel}`
    });
  }
  
  handleGetSensors(ws) {
    try {
      // CORRECCIÓN: Validar sensorManager
      if (!sensorManager || typeof sensorManager.getAllSensors !== 'function') {
        return this.sendToClient(ws, {
          type: 'error',
          message: 'Sistema de sensores no disponible'
        });
      }
      
      const sensorsArray = sensorManager.getAllSensors().map(sensor => ({
        sensorId: sensor.sensorId,
        name: sensor.name,
        type: sensor.type || sensor.config?.type,
        location: sensor.location,
        status: sensor.isRunning ? 'active' : 'inactive',
        error: sensor.hasError || false,
        lastReading: sensor.currentReading || null
      }));
      
      this.sendToClient(ws, {
        type: 'sensorsList',
        sensors: sensorsArray,
        count: sensorsArray.length,
        timestamp: new Date().toISOString()
      });
      
    } catch (error) {
      console.error('Error obteniendo sensores:', error);
      this.sendToClient(ws, {
        type: 'error',
        message: 'Error obteniendo lista de sensores',
        error: error.message
      });
    }
  }
  
  handleGetSensorDetails(ws, sensorId) {
    if (!sensorId) {
      return this.sendToClient(ws, {
        type: 'error',
        message: 'Se requiere un ID de sensor'
      });
    }
    
    try {
      // CORRECCIÓN: Validar sensorManager
      if (!sensorManager || typeof sensorManager.getSensor !== 'function') {
        return this.sendToClient(ws, {
          type: 'error',
          message: 'Sistema de sensores no disponible'
        });
      }
      
      const sensor = sensorManager.getSensor(sensorId);
      
      if (!sensor) {
        return this.sendToClient(ws, {
          type: 'error',
          message: `Sensor ${sensorId} no encontrado`
        });
      }
      
      // Extraer propiedades relevantes
      const sensorDetails = {
        sensorId: sensor.sensorId,
        name: sensor.name,
        type: sensor.type || sensor.config?.type,
        location: sensor.location,
        status: sensor.isRunning ? 'active' : 'inactive',
        error: sensor.hasError || false,
        config: sensor.config,
        lastReading: sensor.currentReading || null,
        thresholds: sensor.thresholds || sensor.config?.thresholds
      };
      
      this.sendToClient(ws, {
        type: 'sensorDetails',
        sensor: sensorDetails,
        timestamp: new Date().toISOString()
      });
      
    } catch (error) {
      console.error('Error obteniendo detalles del sensor:', error);
      this.sendToClient(ws, {
        type: 'error',
        message: `Error obteniendo detalles del sensor: ${error.message}`,
        sensorId
      });
    }
  }
  
  handleControlSensor(ws, data) {
    if (!data.sensorId) {
      return this.sendToClient(ws, {
        type: 'error',
        message: 'Se requiere un ID de sensor'
      });
    }
    
    const { sensorId, command } = data;
    
    try {
      // CORRECCIÓN: Validar sensorManager
      if (!sensorManager || typeof sensorManager.getSensor !== 'function') {
        return this.sendToClient(ws, {
          type: 'error',
          message: 'Sistema de sensores no disponible'
        });
      }
      
      const sensor = sensorManager.getSensor(sensorId);
      
      if (!sensor) {
        return this.sendToClient(ws, {
          type: 'error',
          message: `Sensor ${sensorId} no encontrado`
        });
      }
      
      let result = false;
      let message = '';
      
      switch (command) {
        case 'start':
          if (typeof sensorManager.startSensor === 'function') {
            sensorManager.startSensor(sensorId);
            result = true;
            message = `Sensor ${sensorId} iniciado correctamente`;
          } else {
            message = 'Función startSensor no disponible';
          }
          break;
          
        case 'stop':
          if (typeof sensorManager.stopSensor === 'function') {
            sensorManager.stopSensor(sensorId);
            result = true;
            message = `Sensor ${sensorId} detenido correctamente`;
          } else {
            message = 'Función stopSensor no disponible';
          }
          break;
          
        case 'reset':
          if (sensor.reset && typeof sensor.reset === 'function') {
            sensor.reset();
            result = true;
            message = `Sensor ${sensorId} reiniciado correctamente`;
          } else {
            message = `El sensor ${sensorId} no soporta reinicio`;
          }
          break;
          
        case 'restart':
          if (typeof sensorManager.stopSensor === 'function' && typeof sensorManager.startSensor === 'function') {
            sensorManager.stopSensor(sensorId);
            setTimeout(() => {
              sensorManager.startSensor(sensorId);
            }, 1000);
            result = true;
            message = `Sensor ${sensorId} reiniciándose`;
          } else {
            message = 'Funciones de control no disponibles';
          }
          break;
          
        default:
          message = `Comando ${command} no reconocido`;
      }
      
      this.sendToClient(ws, {
        type: 'controlResult',
        sensorId,
        command,
        success: result,
        message
      });
      
    } catch (error) {
      console.error(`Error controlando sensor ${sensorId}:`, error);
      this.sendToClient(ws, {
        type: 'error',
        message: `Error controlando sensor: ${error.message}`,
        sensorId,
        command
      });
    }
  }
  
  // Configurar escucha de eventos de sensores
  setupSensorEvents() {
    try {
      // CORRECCIÓN: Validar que sensorManager tiene eventos
      if (!sensorManager || typeof sensorManager.on !== 'function') {
        console.warn('⚠️ sensorManager no soporta eventos, saltando configuración de eventos');
        return;
      }
      
      // Evento de lectura
      sensorManager.on('sensorReading', (data) => {
        this.broadcast('readings', data);
        this.broadcast(`sensor:${data.sensorId}`, {
          type: 'reading',
          ...data
        });
      });
      
      // Evento de alerta
      sensorManager.on('sensorAlert', (data) => {
        this.broadcast('alerts', data);
        this.broadcast(`sensor:${data.sensorId}`, {
          type: 'alert',
          ...data
        });
      });
      
      // Evento de error
      sensorManager.on('sensorError', (data) => {
        this.broadcast('errors', data);
        this.broadcast(`sensor:${data.sensorId}`, {
          type: 'error',
          ...data
        });
      });
      
      // Eventos de inicio/detención
      sensorManager.on('sensorStarted', (data) => {
        this.broadcast('status', {
          type: 'status',
          status: 'started',
          ...data
        });
        this.broadcast(`sensor:${data.sensorId}`, {
          type: 'status',
          status: 'started',
          ...data
        });
      });
      
      sensorManager.on('sensorStopped', (data) => {
        this.broadcast('status', {
          type: 'status',
          status: 'stopped',
          ...data
        });
        this.broadcast(`sensor:${data.sensorId}`, {
          type: 'status',
          status: 'stopped',
          ...data
        });
      });
      
      // Estado del sistema
      sensorManager.on('systemStatus', (status) => {
        this.broadcast('system', {
          type: 'systemStatus',
          ...status
        });
      });
      
      console.log('✅ Eventos de sensores configurados correctamente');
      
    } catch (error) {
      console.error('❌ Error configurando eventos de sensores:', error);
    }
  }
  
  // Enviar mensaje a un cliente específico
  sendToClient(client, data) {
    try {
      if (client && client.readyState === WebSocket.OPEN) {
        client.send(JSON.stringify(data));
      }
    } catch (error) {
      console.error('Error enviando mensaje a cliente:', error);
    }
  }
  
  // Broadcast a todos los clientes suscritos a un canal
  broadcast(channel, data) {
    for (const [client, clientData] of this.clients.entries()) {
      if (clientData.subscriptions.has(channel) && client.readyState === WebSocket.OPEN) {
        try {
          client.send(JSON.stringify(data));
        } catch (error) {
          console.error('Error en broadcast:', error);
          // Eliminar cliente problemático
          this.clients.delete(client);
        }
      }
    }
  }
  
  // Broadcast a todos los clientes
  broadcastAll(data) {
    for (const [client, _] of this.clients.entries()) {
      if (client.readyState === WebSocket.OPEN) {
        try {
          client.send(JSON.stringify(data));
        } catch (error) {
          console.error('Error en broadcastAll:', error);
          // Eliminar cliente problemático
          this.clients.delete(client);
        }
      }
    }
  }
  
  // Generar ID de cliente único
  generateClientId() {
    return `client_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }
  
  // Limpiar conexiones inactivas
  cleanupInactiveConnections() {
    const now = Date.now();
    const timeout = 30 * 60 * 1000; // 30 minutos
    
    for (const [client, clientData] of this.clients.entries()) {
      if (now - clientData.lastActivity > timeout) {
        console.log(`🧹 Limpiando cliente inactivo ${clientData.id}`);
        client.terminate();
        this.clients.delete(client);
      }
    }
  }
  
  // Detener el servidor WebSocket
  close() {
    if (!this.wss) return;
    
    console.log('🛑 Cerrando servidor WebSocket...');
    
    // Enviar mensaje de cierre a todos los clientes
    this.broadcastAll({
      type: 'server',
      status: 'shutdown',
      message: 'El servidor está cerrando la conexión',
      timestamp: new Date().toISOString()
    });
    
    // Cerrar todas las conexiones
    for (const [client, _] of this.clients.entries()) {
      try {
        client.terminate();
      } catch (error) {
        console.error('Error cerrando cliente:', error);
      }
    }
    
    this.clients.clear();
    this.wss.close();
    this.isInitialized = false;
    
    console.log('✅ Servidor WebSocket cerrado');
  }
}

// Singleton
module.exports = new WebSocketServer();