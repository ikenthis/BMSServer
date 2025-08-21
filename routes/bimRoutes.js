// bimRoutes.js - Rutas para operaciones de modelos BIM - VERSIÓN ACTUALIZADA
const express = require('express');
const path = require('path');
const router = express.Router();
const bimController = require('../controller/bimController');
const isAuthenticated = require('../middlewares/isAuthenticated');
const multer = require('multer');
const admin = require('../config/firebase'); // Importar configuración de Firebase

// ============================================================================
// CONFIGURACIÓN MEJORADA DE MULTER PARA ARCHIVOS GRANDES
// ============================================================================

// CAMBIO CRÍTICO: Usar memoryStorage en lugar de diskStorage para archivos grandes
const upload = multer({
  storage: multer.memoryStorage(), // ✅ Cambio de diskStorage a memoryStorage
  limits: { 
    fileSize: 200 * 1024 * 1024, // ✅ Aumentado de 50MB a 200MB
    fieldSize: 200 * 1024 * 1024,
    fields: 10,
    files: 1
  },
  fileFilter: (req, file, cb) => {
    console.log('📁 Multer recibió archivo:', {
      originalname: file.originalname,
      mimetype: file.mimetype,
      encoding: file.encoding
    });
    
    // Aceptar todos los archivos por ahora, validación se hace después
    cb(null, true);
  }
});

// ============================================================================
// MIDDLEWARES MEJORADOS
// ============================================================================

// Middleware de manejo de errores de multer
const handleMulterErrors = (err, req, res, next) => {
  console.error('❌ Error de Multer:', err);
  
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({
        status: 'error',
        message: 'El archivo es demasiado grande. Máximo 200MB permitido.',
        error: err.message,
        code: 'FILE_TOO_LARGE'
      });
    }
    if (err.code === 'LIMIT_UNEXPECTED_FILE') {
      return res.status(400).json({
        status: 'error',
        message: 'Campo de archivo inesperado.',
        error: err.message,
        code: 'UNEXPECTED_FILE'
      });
    }
  }
  
  return res.status(500).json({
    status: 'error',
    message: 'Error al procesar el archivo',
    error: err.message,
    code: 'PROCESSING_ERROR'
  });
};

// Middleware para comprobar si Firebase está disponible
const checkFirebaseAvailable = (req, res, next) => {
  if (!admin || !admin.apps || admin.apps.length === 0 || admin._isMock) {
    return res.status(503).json({
      status: 'error',
      message: 'Servicio de Firebase no disponible actualmente',
      suggestion: 'Contacta al administrador del sistema'
    });
  }
  next();
};

// Middleware para configurar timeouts largos
const configureTimeout = (req, res, next) => {
  console.log('=== 🚀 NUEVA PETICIÓN DE UPLOAD ===');
  
  const contentLength = req.headers['content-length'];
  if (contentLength) {
    const sizeMB = (parseInt(contentLength) / (1024 * 1024)).toFixed(2);
    console.log(`📊 Tamaño del archivo: ${sizeMB}MB`);
  }
  
  // Configurar timeouts extendidos para archivos grandes
  const timeout = 15 * 60 * 1000; // 15 minutos
  req.setTimeout(timeout);
  res.setTimeout(timeout);
  
  console.log(`⏱️ Timeout configurado a ${timeout / 1000} segundos`);
  next();
};

// Middleware para obtener información del modelo
const getModelInfo = async (req, res, next) => {
  try {
    const Model = require('../model/bimModel');
    const modelId = req.params.id;
    
    const model = await Model.findById(modelId);
    
    if (!model) {
      return res.status(404).json({
        status: 'fail',
        message: 'Modelo no encontrado'
      });
    }
    
    req.model = model;
    next();
  } catch (error) {
    return res.status(500).json({
      status: 'error',
      message: 'Error al obtener información del modelo',
      error: error.message
    });
  }
};

// Función para extraer la ruta del archivo en Firebase
const extractFirebasePath = (model) => {
  // Si el modelo tiene un campo firebasePath explícito, úsalo
  if (model.firebasePath) {
    return model.firebasePath;
  }
  
  // Intentar extraer la ruta de la URL
  if (model.fileUrl && model.fileUrl.includes('firebase')) {
    try {
      const urlObj = new URL(model.fileUrl);
      const pathMatch = urlObj.pathname.match(/\/o\/([^?]+)/);
      if (pathMatch && pathMatch[1]) {
        return decodeURIComponent(pathMatch[1]);
      }
    } catch (error) {
      console.error('Error al analizar URL de Firebase:', error);
    }
  }
  
  // Construir una ruta basada en el nombre del archivo
  if (model.fileName) {
    return `uploads/${model.fileName}`;
  }
  
  return null;
};

// ============================================================================
// ⚠️ IMPORTANTE: RUTAS ESPECÍFICAS PRIMERO (antes de rutas con parámetros)
// ============================================================================

// Rutas de búsqueda y eliminación (SIN autenticación para lectura)
router.get('/find-by-url', bimController.findModelByUrl);
router.post('/delete-by-path', bimController.deleteModelByPath);

// Rutas para elementos (específicas)
router.get('/elements/count/:modelId', bimController.countElementsByModel);
router.delete('/elements/model/:modelId', bimController.deleteElementsByModel);
router.post('/elements/filter', bimController.filterElements);
router.post('/elements/import', isAuthenticated, bimController.importElements);

// Rutas de modelos específicas
router.post('/models/find-by-path', isAuthenticated, bimController.findModelByPath);

// ============================================================================
// RUTA DE UPLOAD COMPLETAMENTE REESCRITA PARA ARCHIVOS GRANDES
// ============================================================================

router.post(
  '/upload-to-firebase',
  configureTimeout,
  checkFirebaseAvailable,
  upload.single('file'),
  handleMulterErrors,
  
  async (req, res) => {
    const startTime = Date.now();
    console.log('🎯 Iniciando procesamiento del archivo...');
    
    // ✅ DECLARAR TODAS LAS VARIABLES AL INICIO
    let publicUrl = null;
    let filePath = null;
    let fileRef = null;
    let savedModel = null;
    
    try {
      // 1. Verificar que llegó el archivo
      if (!req.file) {
        console.log('❌ No se recibió archivo en la petición');
        return res.status(400).json({
          status: 'fail',
          message: 'No se ha proporcionado ningún archivo',
          code: 'NO_FILE_RECEIVED'
        });
      }
      
      const file = req.file;
      const fileSizeMB = (file.size / (1024 * 1024)).toFixed(2);
      
      console.log('📄 Archivo recibido:', {
        originalname: file.originalname,
        mimetype: file.mimetype,
        size: `${fileSizeMB} MB`,
        hasBuffer: !!file.buffer,
        bufferLength: file.buffer?.length || 0
      });
      
      // 2. Verificaciones básicas
      if (file.size === 0) {
        return res.status(400).json({
          status: 'fail',
          message: 'El archivo está vacío',
          code: 'EMPTY_FILE'
        });
      }
      
      if (!file.buffer || file.buffer.length === 0) {
        return res.status(400).json({
          status: 'fail',
          message: 'No se pudo leer el contenido del archivo',
          code: 'INVALID_BUFFER'
        });
      }
      
      // 3. Preparar datos para Firebase
      const timestamp = Date.now();
      const fileName = file.originalname;
      const uniqueFileName = `${timestamp}_${fileName}`;
      filePath = `projectfiles/Modelos/${uniqueFileName}`;
      
      console.log('📂 Ruta de Firebase:', filePath);
      
      // 4. Obtener bucket y crear referencia del archivo
      const bucket = admin.storage().bucket();
      fileRef = bucket.file(filePath);
      
      console.log('💾 Iniciando escritura directa a Firebase Storage...');
      
      // 5. Subir archivo a Firebase
      await fileRef.save(file.buffer, {
        metadata: {
          contentType: file.mimetype,
          cacheControl: 'public, max-age=31536000',
          metadata: {
            originalName: fileName,
            uploadedBy: req.user?.id || 'anonymous',
            uploadDate: new Date().toISOString(),
            fileSize: file.size.toString(),
            requestId: req.id || 'unknown'
          }
        },
        resumable: file.size > 10 * 1024 * 1024,
        timeout: 600000
      });
      
      console.log('✅ Archivo guardado en Firebase Storage');
      
      // 6. Hacer el archivo público
      console.log('🌐 Haciendo archivo público...');
      await fileRef.makePublic();
      
      // 7. ✅ GENERAR URL PÚBLICA AQUÍ - FUERA DEL TRY/CATCH ANIDADO
      const bucketName = bucket.name;
      publicUrl = `https://storage.googleapis.com/${bucketName}/${filePath}`;
      
      console.log('🔗 URL pública generada:', publicUrl);
      
      // 8. Verificar que la URL se generó correctamente
      if (!publicUrl) {
        throw new Error('No se pudo generar la URL pública del archivo');
      }
      
      // 9. ✅ CREAR MODELO EN MONGODB - AHORA publicUrl ESTÁ GARANTIZADA
      console.log('💾 Creando modelo BIM en MongoDB...');
      console.log('🔗 Usando publicUrl:', publicUrl);
      
      const Model = require('../model/bimModel');
      const modelName = fileName.replace(/\.[^/.]+$/, "");
      
      const newModel = new Model({
        // Campos requeridos según tu esquema
        name: modelName,
        fileName: fileName,
        fileUrl: publicUrl, // ✅ publicUrl está definida aquí
        
        // Información del archivo
        fileType: file.mimetype,
        fileSize: file.size,
        
        // Firebase específico
        firebasePath: filePath,
        storageType: 'firebase',
        
        // Fechas
        uploadDate: new Date(),
        lastModified: new Date(),
        createdAt: new Date(),
        
        // Estado y propietario
        status: 'active',
        uploadedBy: req.user?.id || req.user?.email || 'anonymous',
        
        // Descripción y metadatos
        description: req.body.description || `Modelo ${modelName} subido el ${new Date().toLocaleString()}`,
        owner: req.user?.id || null,
        projectId: req.body.projectId || null,
        
        metadata: {
          uploadedAt: new Date().toISOString(),
          requestProcessingTime: Date.now() - startTime,
          originalSize: file.size,
          uploadMethod: 'firebase-direct-buffer',
          clientInfo: {
            userAgent: req.headers['user-agent']?.substring(0, 100),
            ip: req.ip || req.connection.remoteAddress,
            timestamp: new Date().toISOString()
          },
          fileInfo: {
            encoding: file.encoding,
            mimetype: file.mimetype,
            folder: 'projectfiles/Modelos'
          }
        }
      });
      
      savedModel = await newModel.save();
      console.log('✅ Modelo BIM guardado en MongoDB:', savedModel._id);
      
      // 10. Respuesta exitosa
      const totalTime = Date.now() - startTime;
      console.log(`🎉 Upload completado exitosamente en ${totalTime}ms total`);
      
      res.status(201).json({
        status: 'success',
        message: 'Archivo subido exitosamente a Firebase Storage',
        data: {
          model: savedModel,
          file: {
            url: publicUrl,
            path: filePath,
            size: file.size,
            type: file.mimetype,
            name: fileName
          },
          metadata: {
            processingTime: totalTime,
            fileSizeMB: fileSizeMB,
            timestamp: new Date().toISOString()
          }
        }
      });
      
    } catch (error) {
      const totalTime = Date.now() - startTime;
      console.error('❌ ERROR GENERAL en upload-to-firebase:', {
        message: error.message,
        code: error.code,
        stack: error.stack,
        processingTime: totalTime,
        publicUrlExists: !!publicUrl,
        filePathExists: !!filePath
      });
      
      // Si hay un error y el archivo se subió a Firebase, limpiarlo
      if (fileRef && filePath) {
        try {
          console.log('🧹 Limpiando archivo de Firebase debido a error...');
          await fileRef.delete();
          console.log('🗑️ Archivo eliminado de Firebase');
        } catch (cleanupError) {
          console.error('⚠️ No se pudo limpiar archivo de Firebase:', cleanupError.message);
        }
      }
      
      // Determinar código de estado apropiado
      let statusCode = 500;
      let errorCode = 'INTERNAL_ERROR';
      
      if (error.message.includes('demasiado grande')) {
        statusCode = 413;
        errorCode = 'FILE_TOO_LARGE';
      } else if (error.message.includes('timeout') || error.message.includes('tiempo')) {
        statusCode = 408;
        errorCode = 'TIMEOUT';
      } else if (error.message.includes('memoria') || error.message.includes('heap')) {
        statusCode = 507;
        errorCode = 'INSUFFICIENT_STORAGE';
      } else if (error.name === 'ValidationError' || error.name === 'MongoError') {
        statusCode = 400;
        errorCode = 'DATABASE_ERROR';
      }
      
      res.status(statusCode).json({
        status: 'error',
        message: error.name === 'ValidationError' ? 
          'Error de validación en la base de datos' : 
          'Error en el proceso de carga a Firebase',
        error: error.message,
        code: errorCode,
        metadata: {
          processingTime: totalTime,
          timestamp: new Date().toISOString(),
          errorName: error.name,
          publicUrlGenerated: !!publicUrl
        }
      });
    }
  }
);

// ============================================================================
// RUTAS GENERALES (sin parámetros específicos)
// ============================================================================

// Rutas principales para modelos BIM
router.get('/', bimController.getAllModels);
router.post('/', isAuthenticated, upload.single('file'), bimController.createModel);

// ============================================================================
// RUTAS CON PARÁMETROS (DEBEN IR AL FINAL)
// ============================================================================

// Obtener archivo de modelo desde Firebase Storage - VERSIÓN FINAL OPTIMIZADA
router.get(
  '/:id/firebase-file', 
  checkFirebaseAvailable,
  getModelInfo,
  async (req, res, next) => {
    try {
      const model = req.model;
      
      // Registro para depuración
      console.log(`📤 Enviando modelo: ${model._id}, filename: ${model.fileName}`);
      
      // Usar exclusivamente el campo firebasePath del modelo
      const filePath = model.firebasePath;
      
      if (!filePath) {
        return res.status(400).json({
          status: 'fail',
          message: 'No se pudo determinar la ruta del archivo en Firebase',
          detail: 'El modelo no tiene un campo firebasePath definido'
        });
      }
      
      // Obtener el archivo desde Firebase Storage
      const bucket = admin.storage().bucket();
      const file = bucket.file(filePath);
      
      // Verificar si el archivo existe
      const [exists] = await file.exists();
      if (!exists) {
        return res.status(404).json({
          status: 'fail',
          message: 'Archivo no encontrado en Firebase Storage',
          path: filePath
        });
      }
      
      // Obtener metadatos del archivo para determinar el tipo MIME
      const [metadata] = await file.getMetadata();
      const contentType = metadata.contentType || model.fileType || 'application/octet-stream';
      
      // Agregar cabeceras optimizadas con caché efectivo
      res.setHeader('Content-Type', contentType);
      res.setHeader('Content-Disposition', `inline; filename="${model.fileName || 'model.frag'}"`);
      
      // Cabeceras de caché más estrictas para evitar problemas de duplicación
      const etag = `"${model._id}-${model.lastModified?.getTime() || Date.now()}"`;
      res.setHeader('ETag', etag);
      res.setHeader('Cache-Control', 'private, max-age=3600'); // Cache de 1 hora, pero privado
      
      // Stream del archivo directamente al cliente
      file.createReadStream()
        .on('error', (err) => {
          console.error('Error streaming archivo desde Firebase:', err);
          if (!res.headersSent) {
            res.status(500).json({
              status: 'error',
              message: 'Error al leer el archivo desde Firebase',
              detail: err.message
            });
          } else {
            res.end();
          }
        })
        .pipe(res);
        
    } catch (error) {
      console.error('Error al obtener archivo desde Firebase:', error);
      
      // Si ya se enviaron las cabeceras HTTP, no podemos enviar un JSON
      if (res.headersSent) {
        res.end();
        return;
      }
      
      res.status(500).json({
        status: 'error',
        message: 'Error al procesar la solicitud',
        detail: error.message
      });
    }
  }
);

// Rutas para categorías y elementos (con ID)
router.get('/:id/categories', bimController.getModelCategories);
router.get('/:id/elements', bimController.getModelElements);
router.get('/:id/download', bimController.downloadModel);

// Rutas de modelo específico (con ID)
router.get('/:id', bimController.getModel);
router.put('/:id', isAuthenticated, bimController.updateModel);
router.delete('/:id', isAuthenticated, bimController.deleteModel);

// Rutas de elementos con múltiples parámetros
router.get('/:modelId/elements/:expressId', bimController.getElement);
router.put('/:modelId/elements/:expressId', isAuthenticated, bimController.updateElement);

module.exports = router;