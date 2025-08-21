const mongoose = require('mongoose');
const dotenv = require('dotenv');
const fs = require('fs');
const path = require('path');

dotenv.config({ path: './.env' });
console.log(`Entorno: ${process.env.NODE_ENV}`);

// Importar el objeto con app y server
const { app, server } = require('./app');

// Configuración optimizada para la conexión a MongoDB
const connectDB = async () => {
  try {
    await mongoose.connect(process.env.DB, {
      // Configuración general
      useNewUrlParser: true,
      useUnifiedTopology: true,
      
      // Configuración de timeouts
      serverSelectionTimeoutMS: 30000, // Aumentar a 30 segundos (por defecto es 10s)
      connectTimeoutMS: 30000,         // Tiempo de espera para conectar
      socketTimeoutMS: 45000,          // Tiempo de espera para operaciones individuales
      
      // Configuración de pool de conexiones
      maxPoolSize: 20,                 // Aumentar el tamaño del pool de conexiones (por defecto 5)
      minPoolSize: 5,                  // Mantener al menos 5 conexiones abiertas
      
      // Otras opciones útiles
      heartbeatFrequencyMS: 10000,     // Verificar el estado del servidor cada 10s
      autoIndex: process.env.NODE_ENV === 'development', // Crear índices automáticamente solo en desarrollo
    });
    
    console.log('🚀 Conexión a MongoDB establecida correctamente');
    
    mongoose.connection.on('error', (err) => {
      console.error('❌ Error en la conexión a MongoDB:', err);
    });
    
    mongoose.connection.on('disconnected', () => {
      console.warn('⚠️ Desconectado de MongoDB. Intentando reconectar...');
    });
    
    // Monitoreo de consultas lentas (solo para desarrollo)
    if (process.env.NODE_ENV === 'development') {
      mongoose.set('debug', (collectionName, method, query, doc) => {
        console.log(`MongoDB :: ${collectionName}.${method}`, JSON.stringify(query));
      });
    }
    
  } catch (error) {
    console.error('❌ Error al conectar con MongoDB:', error.message);
    process.exit(1); // Salir si no se puede conectar a la base de datos
  }
};

// Conectar a la base de datos
connectDB();

// Crear directorios de uploads si no existen
const createUploadDirs = () => {
  // Directorio principal de uploads
  const uploadsDir = path.join(__dirname, '../uploads');
  if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
    console.log('📁 Directorio de uploads creado');
  }

  // Directorio específico para modelos BIM
  const bimUploadsDir = path.join(__dirname, '../uploads/bim');
  if (!fs.existsSync(bimUploadsDir)) {
    fs.mkdirSync(bimUploadsDir, { recursive: true });
    console.log('📁 Directorio de uploads BIM creado');
  }
};

createUploadDirs();

// Manejar errores inesperados
process.on('uncaughtException', err => {
  console.log('❗ EXCEPCIÓN NO CAPTURADA! 💥 Cerrando la aplicación...');
  console.log(err.name, err.message);
  console.log(err.stack);
  process.exit(1);
});

// Iniciar servidor
const port = process.env.PORT || 4000;
server.listen(port, () => {
  console.log(`🌐 Servidor iniciado en el puerto ${port}`);
  console.log(`📡 Entorno: ${process.env.NODE_ENV}`);
  console.log(`🔌 WebSocket listo para conexiones`);
});

// Manejar rechazos de promesas no controlados
process.on('unhandledRejection', err => {
  console.log('❗ RECHAZO DE PROMESA NO CONTROLADO! 💥 Cerrando la aplicación...');
  console.log(err.name, err.message);
  console.log(err.stack);
  server.close(() => {
    process.exit(1);
  });
});

// Manejar señal SIGTERM (por ejemplo, de Heroku)
process.on('SIGTERM', () => {
  console.log('👋 SIGTERM RECIBIDO. Cerrando el servidor de forma controlada');
  server.close(() => {
    mongoose.connection.close(false, () => {
      console.log('💤 Conexión a MongoDB cerrada');
      console.log('💥 Proceso terminado!');
    });
  });
});