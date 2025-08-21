// config/config.js
const dotenv = require('dotenv');

// Cargar variables de entorno si estamos en desarrollo
if (process.env.NODE_ENV !== 'production') {
  dotenv.config();
}

module.exports = {
  // Entorno
  nodeEnv: process.env.NODE_ENV || 'development',
  
  // Servidor
  port: process.env.PORT || 4000,
  
  // Base de datos
  database: {
    uri: process.env.DB
  },
  
  // JWT
  jwt: {
    secret: process.env.JWT_SECRET,
    expiresIn: process.env.JWT_EXPIRES_IN,
    cookieExpiresIn: process.env.JWT_COOKIE_EXPIRES_IN
  },
  
  // Email
  email: {
    user: process.env.EMAIL_USER,
    password: process.env.EMAIL_PASSWORD
  },
  
  // Firebase
  firebase: {
    projectId: process.env.FIREBASE_PROJECT_ID,
    clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
    privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
    storageBucket: process.env.FIREBASE_STORAGE_BUCKET
  },
  
  // Anthropic (Claude)
  anthropic: {
    apiKey: process.env.ANTHROPIC_API_KEY
  }
};