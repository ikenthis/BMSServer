// config/firebase.js - Configuración de Firebase Admin SDK
const admin = require('firebase-admin');
const path = require('path');
const fs = require('fs');

/**
 * Inicializa Firebase Admin SDK para interactuar con Firebase Storage
 * @returns {Object} Instancia inicializada de Firebase Admin o un objeto simulado
 */
const initializeFirebase = () => {
  // Si ya está inicializado, devolver la instancia existente
  if (admin.apps.length > 0) {
    console.log('Firebase Admin ya está inicializado');
    return admin;
  }

  try {
    // 1. Intentar usar variables de entorno primero (método recomendado para producción)
    if (process.env.FIREBASE_PROJECT_ID && 
        process.env.FIREBASE_CLIENT_EMAIL && 
        process.env.FIREBASE_PRIVATE_KEY) {
      
      console.log('Inicializando Firebase Admin con variables de entorno...');
      
      admin.initializeApp({
        credential: admin.credential.cert({
          projectId: process.env.FIREBASE_PROJECT_ID,
          clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
          // Reemplazar los \n escapados con saltos de línea reales
          privateKey: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n'),
        }),
        storageBucket: process.env.FIREBASE_STORAGE_BUCKET
      });
      
      console.log('✅ Firebase Admin inicializado correctamente con variables de entorno');
      return admin;
    }
    
    // 2. Si no hay variables de entorno, buscar archivo de credenciales
    console.log('Buscando archivo de credenciales de Firebase...');
    
    // Posibles ubicaciones del archivo de credenciales
    const possiblePaths = [
      path.join(__dirname, '../firebase-credentials.json'),
      path.join(__dirname, '../config/firebase-credentials.json'),
      path.join(__dirname, '../../firebase-credentials.json')
    ];
    
    let credentialsPath = null;
    
    // Encontrar la primera ruta válida
    for (const p of possiblePaths) {
      if (fs.existsSync(p)) {
        credentialsPath = p;
        console.log(`✓ Archivo de credenciales encontrado en: ${p}`);
        break;
      }
    }
    
    if (!credentialsPath) {
      throw new Error('No se encontró archivo de credenciales de Firebase');
    }
    
    // Cargar y utilizar el archivo de credenciales
    const serviceAccount = require(credentialsPath);
    
    admin.initializeApp({
      credential: admin.credential.cert(serviceAccount),
      storageBucket: process.env.FIREBASE_STORAGE_BUCKET || `${serviceAccount.project_id}.appspot.com`
    });
    
    console.log('✅ Firebase Admin inicializado correctamente con archivo de credenciales');
    return admin;
  } catch (error) {
    console.error('❌ Error al inicializar Firebase Admin:');
    console.error(error);
    
    // Crear un objeto simulado que no causará errores en el código que lo utiliza
    console.warn('⚠️ Usando implementación simulada de Firebase. Las funcionalidades de Firebase no estarán disponibles.');
    
    return {
      // Simular métodos básicos para evitar errores
      storage: () => ({
        bucket: () => ({
          file: () => ({
            exists: async () => [false],
            getMetadata: async () => [{ contentType: 'application/octet-stream' }],
            createReadStream: () => {
              const { Readable } = require('stream');
              const readable = new Readable();
              readable._read = () => {};
              process.nextTick(() => {
                readable.emit('error', new Error('Firebase no está inicializado correctamente'));
              });
              return readable;
            },
            createWriteStream: () => {
              const { Writable } = require('stream');
              const writable = new Writable();
              writable._write = () => {};
              process.nextTick(() => {
                writable.emit('error', new Error('Firebase no está inicializado correctamente'));
              });
              return writable;
            },
            makePublic: async () => { throw new Error('Firebase no está inicializado correctamente'); }
          })
        })
      }),
      firestore: () => ({
        collection: () => ({
          doc: () => ({
            get: async () => ({ exists: false, data: () => null }),
            set: async () => { throw new Error('Firebase no está inicializado correctamente'); }
          })
        })
      }),
      // Indicador para verificar si es una implementación simulada
      _isMock: true
    };
  }
};

// Inicializar Firebase Admin
const firebaseAdmin = initializeFirebase();

module.exports = firebaseAdmin;