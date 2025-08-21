const express = require('express');
const http = require('http');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const path = require('path');
const morgan = require('morgan');
const globalErrorHandler = require('./controller/errorController');
const userRouter = require('./routes/userRouters');
const bimRoutes = require('./routes/bimRoutes');
const bimElementRoutes = require('./routes/bimElementRoutes');
const bimElementInfoRoutes = require('./routes/bimElementInfoRoutes');
const artCollectionRoutes = require('./routes/artCollectionRoutes');
const spaceScheduleRoutes = require('./routes/spaceScheduleRoutes');
const aiAssistantRoutes = require('./routes/aiAssistantRoutes');
const predictiveAgentRoutes = require('./routes/predictiveAgentRoutes');
const spaceManagementRoutes = require('./routes/spaceManagementRoutes');
const iotSensorRoutes = require('./routes/iotSensorRoutes');
const iotPredictiveRoutes = require('./routes/iotPredictiveRoutes'); // ← NUEVA LÍNEA
const sensorManager = require('./utils/sensors/sensorManager');
const webSocketServer = require('./utils/websocket/websocketServer');
const iotReportRoutes = require('./routes/iotReportRoutes');
const AppError = require('./utils/appError');

const app = express();
const server = http.createServer(app);

// Development logging
if (process.env.NODE_ENV === 'development') {
  app.use(morgan('dev'));
}

// Middleware
app.use(cookieParser());
app.use(cors({
  origin: ['http://localhost:3000', 'http://localhost:4000', 'https://bms-ipce.vercel.app'],
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'],
  credentials: true
}));

app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Serve uploaded files
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

// Set security headers
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  next();
});

// Routes
app.use('/api/v1/users', userRouter);
app.use('/api/bim/models', bimRoutes);
app.use('/api/bim/elements', bimElementRoutes);
app.use('/api/bim-element-info', bimElementInfoRoutes);
app.use('/api/art-collection', artCollectionRoutes);
app.use('/api/space-schedule', spaceScheduleRoutes);
app.use('/api/ai-assistant', aiAssistantRoutes);
app.use('/api/predictive-agent', predictiveAgentRoutes);
app.use('/api/space-management', spaceManagementRoutes);
app.use('/api/iot', iotSensorRoutes);
app.use('/api/iot-predictive', iotPredictiveRoutes); // ← NUEVA LÍNEA
app.use('/api/iot-reports', iotReportRoutes);

// Inicializar WebSocket y gestor de sensores
const initializeSystems = async () => {
  try {
    // Inicializar el servidor WebSocket
    webSocketServer.initialize(server);
    console.log('✅ Servidor WebSocket inicializado');
    
    // Inicializar gestor de sensores
    await sensorManager.initialize();
    console.log('✅ Sistema IoT inicializado');
    
    console.log('🌡️ Sistema de análisis predictivo IoT disponible en /api/iot-predictive');
  } catch (error) {
    console.error('❌ Error al inicializar sistemas:', error);
  }
};

// Documentation route
app.get('/api-docs', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'api-docs.html'));
});

// Health check route con información del sistema IoT
app.get('/health', async (req, res) => {
  try {
    const IoTSensor = require('./model/iotSensor');
    const SensorReading = require('./model/SensorReading');
    
    const [totalSensores, lecturasRecientes] = await Promise.all([
      IoTSensor.countDocuments({ isActive: true }),
      SensorReading.countDocuments({
        timestamp: { $gte: new Date(Date.now() - 5 * 60 * 1000) }
      })
    ]);
    
    res.status(200).json({ 
      status: 'success', 
      message: 'Server is running',
      iot: {
        sensoresActivos: totalSensores,
        lecturasRecientes,
        sistemaPredictivoActivo: true
      }
    });
  } catch (error) {
    res.status(200).json({ 
      status: 'success', 
      message: 'Server is running',
      iot: {
        sistemaPredictivoActivo: true,
        note: 'Datos IoT no disponibles en este momento'
      }
    });
  }
});

// WebSocket status route
app.get('/websocket-status', (req, res) => {
  const status = {
    isInitialized: webSocketServer.isInitialized,
    connectedClients: webSocketServer.clients ? webSocketServer.clients.size : 0,
    uptime: webSocketServer.isInitialized ? 
      Math.floor((Date.now() - webSocketServer.startTime) / 1000) : 0
  };
  
  res.status(200).json({
    status: 'success',
    data: { websocket: status }
  });
});

// Ruta de información del sistema IoT
app.get('/iot-system-info', async (req, res) => {
  try {
    const IoTSensor = require('./model/iotSensor');
    const SensorReading = require('./model/SensorReading');
    
    const [sensores, lecturas24h] = await Promise.all([
      IoTSensor.find({ isActive: true }).select('sensorId name type status location').lean(),
      SensorReading.countDocuments({
        timestamp: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) }
      })
    ]);
    
    const sistemaInfo = {
      sensores: {
        total: sensores.length,
        porTipo: sensores.reduce((acc, sensor) => {
          acc[sensor.type] = (acc[sensor.type] || 0) + 1;
          return acc;
        }, {}),
        activos: sensores.filter(s => s.status === 'active').length
      },
      lecturas: {
        ultimas24h: lecturas24h,
        promedioPorHora: Math.round(lecturas24h / 24)
      },
      capacidades: {
        analisisPredictivo: true,
        deteccionAnomalias: true,
        reportesEjecutivos: true,
        optimizacionEnergetica: true,
        prediccionMantenimiento: true
      }
    };
    
    res.status(200).json({
      status: 'success',
      data: sistemaInfo,
      endpoints: {
        consultaDinamica: '/api/iot-predictive/consulta-dinamica',
        reporteAmbiental: '/api/iot-predictive/reporte-ambiental',
        dashboard: '/api/iot-predictive/dashboard-ejecutivo',
        anomalias: '/api/iot-predictive/detectar-anomalias',
        documentacion: '/api-docs'
      }
    });
    
  } catch (error) {
    res.status(500).json({
      status: 'error',
      message: 'Error obteniendo información del sistema IoT',
      error: error.message
    });
  }
});

// Handle undefined routes
app.all('*', (req, res, next) => {
  next(new AppError(`Can't find ${req.originalUrl} on this server`, 404));
});

// Global error handler
app.use(globalErrorHandler);

// Inicializar sistemas después de configurar el servidor
initializeSystems();

// Gestión de cierre limpio
process.on('SIGTERM', () => {
  console.log('🔄 Señal SIGTERM recibida. Cerrando servidor...');
  if (webSocketServer.isInitialized) {
    webSocketServer.close();
  }
  
  sensorManager.cleanup().then(() => {
    server.close(() => {
      console.log('✅ Servidor HTTP cerrado correctamente');
      process.exit(0);
    });
  }).catch((err) => {
    console.error('❌ Error al limpiar sensores:', err);
    process.exit(1);
  });
});

// Exportar server en lugar de app para poder usarlo en bin/www o en otros archivos
module.exports = { app, server };