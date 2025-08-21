const express = require('express');
const router = express.Router();
const multer = require('multer');
const bimElementInfoController = require('../controller/bimElementInfoController');
const { uploadFileToFirebase, deleteFileFromFirebase } = require('../utils/firebaseStorage');

// Configuración de autenticación dinámica
const auth = initializeAuthMiddleware();

// Configuración de Multer para almacenamiento en memoria
const upload = configureMulter();

// Middlewares
router.use(handleUuidErrors());
router.use(express.json({ limit: '50mb' }));

// Rutas base
configureBaseRoutes(router, auth);

// Rutas para modelId/localId (legacy)
configureLegacyRoutes(router, auth, upload);

// Rutas para UUID (nuevo estándar)
configureUuidRoutes(router, auth, upload);

module.exports = router;

// --- Funciones auxiliares ---

function initializeAuthMiddleware() {
  try {
    const auth = require('../middleware/auth');
    console.log('Middleware de autenticación cargado correctamente');
    return auth;
  } catch (error) {
    console.warn('Middleware de autenticación no encontrado, usando simulado');
    return {
      required: (req, res, next) => next(),
      optional: (req, res, next) => next()
    };
  }
}

function configureMulter() {
  return multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 10 * 1024 * 1024 } // 10MB
  });
}

function handleUuidErrors() {
  return (err, req, res, next) => {
    if (err.name === 'URIError') {
      return res.status(400).json({
        success: false,
        message: 'UUID inválido: contiene caracteres especiales no codificados correctamente',
        error: err.message
      });
    }
    next(err);
  };
}

function decodeUuidParam(req, res, next) {
  if (req.params.elementUuid) {
    try {
      req.params.elementUuid = decodeURIComponent(req.params.elementUuid);
    } catch (error) {
      console.warn('Error al decodificar UUID:', error);
    }
  }
  next();
}

async function handleFileUpload(req, res, next) {
  // Validar presencia de archivo según la ruta
  if (!req.file) {
    // Solo devolver error si es una ruta que requiere archivo
    if (req.path.includes('/documents') || req.path.includes('/images') || req.path.includes('/videos')) {
      return res.status(400).json({ 
        success: false, 
        message: 'No se ha proporcionado ningún archivo'
      });
    }
    return next();
  }

  try {
    const { modelId, localId, elementUuid } = req.params;
    
    // Validar que tenemos al menos uno de los identificadores
    if (!elementUuid && (!modelId || !localId)) {
      return res.status(400).json({
        success: false,
        message: 'Se requiere elementUuid o modelId+localId para subir archivos'
      });
    }
    
    const fileType = determineFileType(req.path);
    const folderPath = buildFolderPath(elementUuid, modelId, localId, fileType);

    console.log(`Subiendo archivo a Firebase en ruta ${folderPath}`);
    
    const fileUrl = await uploadFileToFirebase(req.file, folderPath);
    
    if (!fileUrl) {
      return res.status(500).json({
        success: false,
        message: 'Error al obtener URL del archivo subido'
      });
    }
    
    // Añadir información del archivo al body
    req.body.url = fileUrl;
    req.body.name = req.body.name || req.file.originalname;
    
    // Log para depuración
    console.log(`Archivo subido correctamente a Firebase: ${fileUrl}`);
    
    next();
  } catch (error) {
    console.error('Error en middleware de subida de archivo:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Error al subir archivo: ' + error.message
    });
  }
}

function determineFileType(path) {
  if (path.includes('/documents')) return 'Documentos';
  if (path.includes('/images')) return 'Imagenes';
  if (path.includes('/videos')) return 'Videos';
  return 'Otros';
}

function buildFolderPath(uuid, modelId, localId, fileType) {
  const base = 'projectfiles';
  return uuid 
    ? `${base}/${fileType}/${uuid}`
    : `${base}/${fileType}/${modelId}/${localId}`;
}

function configureBaseRoutes(router, auth) {
  // Element info routes
  router.get('/', auth.optional, bimElementInfoController.getAllElementInfo);
  router.post('/', auth.required, bimElementInfoController.saveElementInfo);
  
  // UUID routes
  router.get('/uuid/:elementUuid', auth.optional, decodeUuidParam, bimElementInfoController.getElementInfo);
  router.delete('/uuid/:elementUuid', auth.required, decodeUuidParam, bimElementInfoController.deleteElementInfo);
  
  // Legacy routes
  router.get('/:modelId/:localId', auth.optional, bimElementInfoController.getElementInfo);
  router.delete('/:modelId/:localId', auth.required, bimElementInfoController.deleteElementInfo);
  
  // Nuevas rutas para los métodos adicionales
  router.get('/uuid/:elementUuid/media', auth.optional, decodeUuidParam, bimElementInfoController.getMediaDetails);
  router.get('/uuid/:elementUuid/maintenance', auth.optional, decodeUuidParam, bimElementInfoController.getMaintenanceHistory);
  
  // Versiones legacy de las nuevas rutas
  router.get('/:modelId/:localId/media', auth.optional, bimElementInfoController.getMediaDetails);
  router.get('/:modelId/:localId/maintenance', auth.optional, bimElementInfoController.getMaintenanceHistory);
}

function configureLegacyRoutes(router, auth, upload) {
  const mediaRoutes = [
    { path: '/:modelId/:localId/documents', handler: bimElementInfoController.addDocument },
    { path: '/:modelId/:localId/images', handler: bimElementInfoController.addImage },
    { path: '/:modelId/:localId/videos', handler: bimElementInfoController.addVideo }
  ];

  mediaRoutes.forEach(route => {
    router.post(
      route.path,
      auth.required,
      upload.single('file'),
      handleFileUpload,
      route.handler
    );
  });

  router.post('/:modelId/:localId/maintenance', auth.required, bimElementInfoController.addMaintenanceRecord);
  
  router.delete('/:modelId/:localId/media', auth.required, createMediaDeletionHandler());
}

function configureUuidRoutes(router, auth, upload) {
  const mediaRoutes = [
    { path: '/uuid/:elementUuid/documents', handler: bimElementInfoController.addDocument },
    { path: '/uuid/:elementUuid/images', handler: bimElementInfoController.addImage },
    { path: '/uuid/:elementUuid/videos', handler: bimElementInfoController.addVideo }
  ];

  mediaRoutes.forEach(route => {
    router.post(
      route.path,
      auth.required,
      decodeUuidParam,
      upload.single('file'),
      handleFileUpload,
      route.handler
    );
  });

  router.post('/uuid/:elementUuid/maintenance', auth.required, decodeUuidParam, bimElementInfoController.addMaintenanceRecord);
  
  router.delete('/uuid/:elementUuid/media', auth.required, decodeUuidParam, createMediaDeletionHandler());

  // Debug route (solo para desarrollo)
  if (process.env.NODE_ENV !== 'production') {
    router.get('/debug/uuid/:elementUuid', auth.optional, decodeUuidParam, handleDebugRoute);
  }
}

function createMediaDeletionHandler() {
  return async (req, res) => {
    try {
      const { mediaUrl } = req.body;
      
      // Intentar eliminar archivo de Firebase si se proporciona URL
      if (mediaUrl) {
        console.log(`Intentando eliminar archivo de Firebase: ${mediaUrl}`);
        try {
          await deleteFileFromFirebase(mediaUrl);
          console.log('Archivo eliminado correctamente de Firebase');
        } catch (firebaseError) {
          console.warn('Error al eliminar archivo de Firebase:', firebaseError);
          // Continuar con la eliminación del registro en la base de datos
          // incluso si falla la eliminación en Firebase
        }
      }
      
      // Eliminar referencia en la base de datos
      return bimElementInfoController.removeMedia(req, res);
    } catch (error) {
      console.error('Error eliminando medio:', error);
      return res.status(500).json({ 
        success: false, 
        message: 'Error al eliminar medio: ' + error.message
      });
    }
  };
}

function handleDebugRoute(req, res) {
  try {
    const { elementUuid } = req.params;
    res.status(200).json({
      success: true,
      message: 'Prueba de decodificación exitosa',
      originalUuid: elementUuid,
      decodedUuid: elementUuid
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error en prueba de decodificación',
      error: error.message
    });
  }
}