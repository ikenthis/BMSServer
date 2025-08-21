// utils/firebaseStorage.js - VERSIÓN CORREGIDA PARA ARCHIVOS GRANDES

const firebaseAdmin = require('../config/firebase');
const path = require('path');
const { v4: uuidv4 } = require('uuid');

// Configuración de tipos de archivo permitidos
const ALLOWED_MIME_TYPES = {
  images: ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp', 'image/svg+xml'],
  videos: ['video/mp4', 'video/mpeg', 'video/quicktime', 'video/x-msvideo', 'video/webm'],
  documents: [
    'application/pdf', 
    'application/msword', 
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'text/plain', 
    'text/csv'
  ],
  models: [
    'application/octet-stream',
    'model/gltf-binary',
    'model/gltf+json',
    'application/x-navistree', // .ifc files
    'application/step', // .stp files
    'model/obj', // .obj files
    'text/plain' // Para archivos .frag y otros
  ]
};

const MODEL_EXTENSIONS = ['.ifc', '.rvt', '.dwg', '.nwd', '.nwc', '.rfa', '.skp', '.frag', '.glb', '.gltf', '.obj', '.stp', '.step'];

// LÍMITE AUMENTADO A 200MB
const MAX_FILE_SIZE = 200 * 1024 * 1024; // 200MB

/**
 * Valida el archivo antes de subirlo - VERSIÓN MEJORADA
 * @param {Object} file - Express file object
 * @returns {boolean} - Si el archivo es válido
 */
const validateFile = (file) => {
  console.log('🔍 Validando archivo:', {
    name: file.originalname,
    size: file.size,
    sizeInMB: (file.size / (1024 * 1024)).toFixed(2),
    mimeType: file.mimetype
  });

  if (!file) {
    throw new Error('No se proporcionó ningún archivo');
  }

  if (file.size > MAX_FILE_SIZE) {
    throw new Error(`El archivo es demasiado grande. Máximo permitido: ${MAX_FILE_SIZE / (1024 * 1024)}MB. Archivo actual: ${(file.size / (1024 * 1024)).toFixed(2)}MB`);
  }

  const fileExtension = path.extname(file.originalname).toLowerCase();
  console.log('📄 Extensión del archivo:', fileExtension);

  // Verificar si es un archivo de modelo por extensión (más permisivo)
  if (MODEL_EXTENSIONS.includes(fileExtension)) {
    console.log('✅ Archivo de modelo válido por extensión');
    return true;
  }

  // Verificar MIME types permitidos
  const isAllowed = Object.values(ALLOWED_MIME_TYPES).some(types => 
    types.includes(file.mimetype)
  );

  if (!isAllowed) {
    console.log('⚠️ Tipo de archivo no reconocido, pero permitiendo continuar:', file.mimetype);
    // En lugar de fallar, permitir el archivo y clasificarlo como modelo
    return true;
  }

  console.log('✅ Archivo válido');
  return true;
};

/**
 * Determina la carpeta apropiada basada en el tipo de archivo
 * @param {string} mimeType - Tipo MIME del archivo
 * @param {string} fileExtension - Extensión del archivo
 * @returns {string} - Ruta de la carpeta
 */
const determineFolderByType = (mimeType, fileExtension) => {
  if (mimeType.startsWith('image/')) {
    return 'projectfiles/Imagenes';
  } else if (mimeType.startsWith('video/')) {
    return 'projectfiles/Videos';
  } else if (
    mimeType.startsWith('application/pdf') || 
    mimeType.startsWith('application/msword') || 
    mimeType.includes('document') || 
    mimeType.includes('text/') ||
    mimeType.includes('spreadsheet')
  ) {
    return 'projectfiles/Documentos';
  } else if (MODEL_EXTENSIONS.includes(fileExtension)) {
    return 'projectfiles/Modelos';
  }
  
  return 'projectfiles/Modelos'; // Por defecto, tratar como modelo
};

/**
 * Sanitiza el nombre del archivo
 * @param {string} filename - Nombre original del archivo
 * @returns {string} - Nombre sanitizado
 */
const sanitizeFileName = (filename) => {
  return filename
    .replace(/[^a-zA-Z0-9.-_]/g, '_') // Reemplazar caracteres especiales
    .replace(/_{2,}/g, '_') // Eliminar múltiples guiones bajos consecutivos
    .toLowerCase();
};

/**
 * Sube un archivo a Firebase Storage - VERSIÓN OPTIMIZADA PARA ARCHIVOS GRANDES
 * @param {Object} file - Express file object
 * @param {string} folder - Carpeta de destino (opcional)
 * @param {string} customFileName - Nombre personalizado (opcional)
 * @param {Object} options - Opciones adicionales
 * @returns {Promise<Object>} - Información del archivo subido
 */
const uploadFileToFirebase = async (file, folder = null, customFileName = null, options = {}) => {
  try {
    console.log('🚀 Iniciando upload a Firebase...');
    
    // Validar archivo
    validateFile(file);
    
    // Verificar que Firebase esté disponible
    if (firebaseAdmin._isMock) {
      throw new Error('Firebase Admin no está inicializado correctamente');
    }
    
    const fileExtension = path.extname(file.originalname).toLowerCase();
    const mimeType = file.mimetype;
    
    console.log('📁 Determinando carpeta...');
    
    // Determinar carpeta si no se proporciona
    if (!folder) {
      folder = determineFolderByType(mimeType, fileExtension);
    } else {
      // Asegurar que la carpeta empiece con projectfiles/
      if (!folder.startsWith('projectfiles/')) {
        folder = `projectfiles/${folder}`;
      }
    }
    
    console.log('📂 Carpeta destino:', folder);
    
    // Generar nombre de archivo
    let fileName;
    if (customFileName) {
      fileName = `${sanitizeFileName(customFileName)}${fileExtension}`;
    } else {
      const originalName = sanitizeFileName(path.parse(file.originalname).name);
      fileName = `${originalName}_${uuidv4().substring(0, 8)}${fileExtension}`;
    }
    
    // Ruta completa en Firebase Storage
    const storagePath = `${folder}/${fileName}`;
    console.log('🗂️ Ruta de storage:', storagePath);
    
    // Obtener referencia del bucket
    const bucket = firebaseAdmin.storage().bucket();
    const fileRef = bucket.file(storagePath);
    
    console.log('💾 Iniciando escritura a Firebase Storage...');
    
    // Metadatos del archivo
    const metadata = {
      contentType: mimeType,
      cacheControl: 'public, max-age=31536000',
      metadata: {
        originalName: file.originalname,
        uploadedAt: new Date().toISOString(),
        fileSize: file.size.toString(),
        firebaseStorageDownloadTokens: uuidv4(),
        ...options.metadata
      }
    };
    
    // MÉTODO DIRECTO: Usar save() con buffer para mejor rendimiento
    // No usar archivos temporales para archivos grandes
    await fileRef.save(file.buffer, {
      metadata,
      resumable: file.size > 10 * 1024 * 1024, // Usar resumable para archivos > 10MB
      timeout: 600000, // 10 minutos de timeout
      // Para archivos grandes, Firebase automáticamente usará upload resumable
    });
    
    console.log('✅ Archivo guardado en Firebase Storage');
    
    // Hacer el archivo público
    console.log('🌐 Haciendo archivo público...');
    await fileRef.makePublic();
    
    // Generar URL pública directa (más eficiente que signed URLs)
    const publicUrl = `https://storage.googleapis.com/${bucket.name}/${storagePath}`;
    
    // Información del archivo subido
    const fileInfo = {
      url: publicUrl,
      storagePath,
      fileName,
      originalName: file.originalname,
      mimeType,
      size: file.size,
      folder,
      uploadedAt: new Date().toISOString()
    };
    
    console.log(`🎉 Archivo subido exitosamente: ${storagePath}`);
    console.log(`🔗 URL pública: ${publicUrl}`);
    
    return fileInfo;
    
  } catch (error) {
    console.error('❌ Error detallado al subir archivo a Firebase:', {
      message: error.message,
      code: error.code,
      details: error.details,
      stack: error.stack
    });
    
    // Proporcionar mensajes de error más específicos
    let errorMessage = error.message;
    
    if (error.code === 'storage/unauthorized') {
      errorMessage = 'Sin permisos para escribir en Firebase Storage. Verificar configuración de autenticación.';
    } else if (error.code === 'storage/retry-limit-exceeded') {
      errorMessage = 'Se agotaron los reintentos de conexión. El archivo puede ser demasiado grande o la conexión muy lenta.';
    } else if (error.message.includes('timeout')) {
      errorMessage = 'Tiempo de espera agotado. El archivo es muy grande para la conexión actual.';
    } else if (error.message.includes('memory') || error.message.includes('heap')) {
      errorMessage = 'Memoria insuficiente en el servidor para procesar el archivo.';
    }
    
    throw new Error(`Error al subir archivo: ${errorMessage}`);
  }
};

/**
 * Elimina un archivo de Firebase Storage
 * @param {string} fileUrl - URL del archivo a eliminar
 * @returns {Promise<boolean>} - Estado de éxito
 */
const deleteFileFromFirebase = async (fileUrl) => {
  try {
    console.log('🗑️ Eliminando archivo:', fileUrl);
    
    if (!fileUrl) {
      throw new Error('URL del archivo no proporcionada');
    }
    
    let filePath;
    
    // Intentar extraer la ruta del archivo de diferentes formatos de URL
    try {
      const urlObj = new URL(fileUrl);
      
      // Para URLs de Google Cloud Storage
      if (urlObj.hostname.includes('googleapis.com') || urlObj.hostname.includes('firebasestorage.googleapis.com')) {
        // Formato: https://storage.googleapis.com/bucket-name/path/to/file
        const pathParts = urlObj.pathname.split('/');
        if (pathParts.length >= 3) {
          // Remover el primer elemento vacío y el nombre del bucket
          filePath = pathParts.slice(2).join('/');
        }
      }
      // Para URLs firmadas de Firebase Storage
      else if (urlObj.pathname.includes('/o/')) {
        const pathParts = urlObj.pathname.split('/o/');
        if (pathParts.length >= 2) {
          filePath = decodeURIComponent(pathParts[1].split('?')[0]);
        }
      }
      
      if (!filePath) {
        throw new Error('No se pudo extraer la ruta del archivo de la URL');
      }
      
    } catch (urlError) {
      throw new Error(`URL inválida: ${urlError.message}`);
    }
    
    console.log('📍 Ruta del archivo a eliminar:', filePath);
    
    // Eliminar archivo
    const bucket = firebaseAdmin.storage().bucket();
    const file = bucket.file(filePath);
    
    // Verificar si el archivo existe antes de eliminarlo
    const [exists] = await file.exists();
    if (!exists) {
      console.warn(`⚠️ El archivo no existe: ${filePath}`);
      return false;
    }
    
    await file.delete();
    console.log(`✅ Archivo eliminado exitosamente: ${filePath}`);
    return true;
    
  } catch (error) {
    console.error('❌ Error al eliminar archivo de Firebase:', error);
    throw new Error(`Error al eliminar archivo: ${error.message}`);
  }
};

/**
 * Obtiene información de un archivo en Storage
 * @param {string} storagePath - Ruta del archivo en Storage
 * @returns {Promise<Object>} - Información del archivo
 */
const getFileInfo = async (storagePath) => {
  try {
    const bucket = firebaseAdmin.storage().bucket();
    const file = bucket.file(storagePath);
    
    const [exists] = await file.exists();
    if (!exists) {
      return null;
    }
    
    const [metadata] = await file.getMetadata();
    
    return {
      name: metadata.name,
      size: parseInt(metadata.size),
      contentType: metadata.contentType,
      created: metadata.timeCreated,
      updated: metadata.updated,
      md5Hash: metadata.md5Hash
    };
    
  } catch (error) {
    console.error('Error al obtener información del archivo:', error);
    throw error;
  }
};

/**
 * Lista archivos en una carpeta específica
 * @param {string} folderPath - Ruta de la carpeta
 * @param {Object} options - Opciones de listado
 * @returns {Promise<Array>} - Lista de archivos
 */
const listFiles = async (folderPath, options = {}) => {
  try {
    const bucket = firebaseAdmin.storage().bucket();
    
    const [files] = await bucket.getFiles({
      prefix: folderPath,
      maxResults: options.limit || 100
    });
    
    return files.map(file => ({
      name: file.name,
      size: file.metadata.size,
      contentType: file.metadata.contentType,
      created: file.metadata.timeCreated,
      updated: file.metadata.updated
    }));
    
  } catch (error) {
    console.error('Error al listar archivos:', error);
    throw error;
  }
};

module.exports = {
  uploadFileToFirebase,
  deleteFileFromFirebase,
  getFileInfo,
  listFiles,
  validateFile,
  ALLOWED_MIME_TYPES,
  MAX_FILE_SIZE
};