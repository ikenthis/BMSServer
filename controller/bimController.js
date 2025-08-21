// bimController.js - Controller for BIM model operations
const BimModel = require('../model/bimModel');
const BuildingElement = require('../model/buildingElement');
const fs = require('fs');
const path = require('path');
const catchAsync = require('../utils/catchAsync');
const AppError = require('../utils/appError');
const admin = require('../config/firebase'); // Importar configuración de Firebase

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

/**
 * Get all BIM models
 */
exports.getAllModels = catchAsync(async (req, res, next) => {
  const models = await BimModel.find();
  
  res.status(200).json({
    status: 'success',
    results: models.length,
    data: {
      models
    }
  });
});

/**
 * Get a specific BIM model
 */
exports.getModel = catchAsync(async (req, res, next) => {
  const model = await BimModel.findById(req.params.id);
  
  if (!model) {
    return next(new AppError('No model found with that ID', 404));
  }
  
  res.status(200).json({
    status: 'success',
    data: {
      model
    }
  });
});

/**
 * Find model by Firebase file URL
 */
exports.findModelByUrl = catchAsync(async (req, res, next) => {
  const { fileUrl } = req.query;
  
  if (!fileUrl) {
    return next(new AppError('Please provide a file URL', 400));
  }
  
  const model = await BimModel.findOne({ fileUrl });
  
  if (!model) {
    return res.status(404).json({
      status: 'fail',
      message: 'No se encontró ningún modelo con esta URL',
      fileUrl
    });
  }
  
  res.status(200).json({
    status: 'success',
    data: {
      model
    }
  });
});

/**
 * Find and delete models by Firebase Storage path
 */
exports.deleteModelByPath = catchAsync(async (req, res, next) => {
  const { firebasePath } = req.body;
  
  if (!firebasePath) {
    return next(new AppError('Please provide a Firebase path', 400));
  }
  
  // Buscar modelos que coincidan con esta ruta o URL que contenga la ruta
  const models = await BimModel.find({
    $or: [
      { firebasePath },
      { fileUrl: { $regex: firebasePath.replace(/\//g, '\\/'), $options: 'i' } }
    ]
  });
  
  if (!models || models.length === 0) {
    return res.status(404).json({
      status: 'fail',
      message: 'No se encontró ningún modelo con esta ruta',
      path: firebasePath
    });
  }
  
  // Eliminar elementos asociados a cada modelo
  for (const model of models) {
    await BuildingElement.deleteMany({ modelId: model._id });
  }
  
  // Eliminar los modelos
  const deleteResults = await Promise.all(
    models.map(model => BimModel.findByIdAndDelete(model._id))
  );
  
  res.status(200).json({
    status: 'success',
    message: `Se eliminaron ${deleteResults.length} modelos asociados a esta ruta`,
    data: {
      deletedCount: deleteResults.length,
      models: deleteResults.map(m => ({ id: m._id, name: m.name }))
    }
  });
});

/**
 * Download a BIM model file
 */
exports.downloadModel = catchAsync(async (req, res, next) => {
  const model = await BimModel.findById(req.params.id);
  
  if (!model) {
    return next(new AppError('No model found with that ID', 404));
  }
  
  // Check if the file exists locally
  if (model.fileUrl && model.storageType === 'local') {
    const filePath = path.join(process.cwd(), model.fileUrl.replace(/^\//, ''));
    
    if (fs.existsSync(filePath)) {
      // Set the appropriate headers
      res.setHeader('Content-Type', model.fileType || 'application/octet-stream');
      res.setHeader('Content-Disposition', `attachment; filename="${model.fileName || 'model.ifc'}"`);
      
      // Stream the file
      const fileStream = fs.createReadStream(filePath);
      fileStream.pipe(res);
      return;
    }
  }
  
  // If the file is in Firebase Storage
  if ((model.firebasePath || (model.fileUrl && model.fileUrl.includes('firebase'))) && model.storageType === 'firebase') {
    try {
      // Intentar acceder directamente desde Firebase en lugar de redireccionar
      if (!admin || !admin.storage) {
        console.error('Firebase Storage no está inicializado correctamente');
        return next(new AppError('Servicio de almacenamiento no disponible', 503));
      }
      
      // Extraer la ruta del archivo en Firebase
      let filePath = model.firebasePath;
      if (!filePath && model.fileUrl && model.fileUrl.includes('firebase')) {
        try {
          const urlObj = new URL(model.fileUrl);
          const pathMatch = urlObj.pathname.match(/\/o\/([^?]+)/);
          if (pathMatch && pathMatch[1]) {
            filePath = decodeURIComponent(pathMatch[1]);
          } else {
            filePath = `uploads/${model.fileName || 'unknown-file'}`;
          }
        } catch (error) {
          console.error('Error al analizar URL de Firebase:', error);
          filePath = `uploads/${model.fileName || 'unknown-file'}`;
        }
      }
      
      // Obtener el archivo desde Firebase Storage
      const bucket = admin.storage().bucket();
      const file = bucket.file(filePath);
      
      // Verificar si el archivo existe
      const [exists] = await file.exists();
      if (!exists) {
        return next(new AppError('Archivo no encontrado en Firebase Storage', 404));
      }
      
      // Obtener metadatos del archivo para determinar el tipo MIME
      const [metadata] = await file.getMetadata();
      const contentType = metadata.contentType || model.fileType || 'application/octet-stream';
      
      // Configurar cabeceras para el streaming
      res.setHeader('Content-Type', contentType);
      res.setHeader('Content-Disposition', `attachment; filename="${model.fileName || 'model.ifc'}"`);
      res.setHeader('Cache-Control', 'public, max-age=3600'); // Cache de 1 hora
      
      // Stream del archivo directamente al cliente
      file.createReadStream()
        .on('error', (err) => {
          console.error('Error streaming archivo desde Firebase:', err);
          if (!res.headersSent) {
            return next(new AppError('Error al leer el archivo', 500));
          } else {
            res.end();
          }
        })
        .pipe(res);
      
      return;
    } catch (error) {
      console.error('Error al acceder a Firebase Storage:', error);
      return next(new AppError('Error al acceder al almacenamiento en la nube', 500));
    }
  }
  
  return next(new AppError('Archivo no encontrado', 404));
});

/**
 * Create a new BIM model
 */
exports.createModel = catchAsync(async (req, res, next) => {
  if (!req.file) {
    return next(new AppError('Please upload a file', 400));
  }
  
  // Extract metadata from request body
  const metadata = req.body.metadata ? JSON.parse(req.body.metadata) : {};
  
  // Create destination directory if it doesn't exist
  const uploadsDir = path.join(process.cwd(), 'uploads', 'bim');
  if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
  }
  
  // Create permanent file path
  const fileName = req.file.originalname;
  const relativePath = `/uploads/bim/${Date.now()}_${fileName}`;
  const destPath = path.join(process.cwd(), relativePath.replace(/^\//, ''));
  
  // Copy file from temp location to permanent location
  fs.copyFileSync(req.file.path, destPath);
  fs.unlinkSync(req.file.path); // Remove temp file
  
  // Create model in database
  const newModel = await BimModel.create({
    name: metadata.name || req.file.originalname,
    description: metadata.description || '',
    fileName: fileName,
    fileUrl: relativePath,
    fileType: req.file.mimetype,
    fileSize: req.file.size,
    uploadDate: Date.now(),
    lastModified: Date.now(),
    categories: metadata.categories || [],
    owner: req.user ? req.user._id : null,
    projectId: metadata.projectId || null,
    metadata: metadata,
    storageType: 'local'
  });
  
  // Process model elements if included in metadata
  if (metadata.elements && Array.isArray(metadata.elements)) {
    try {
      // Prepare bulk insert
      const elements = metadata.elements.map(element => ({
        ...element,
        modelId: newModel._id,
        created: Date.now(),
        modified: Date.now()
      }));
      
      // Save elements to database
      await BuildingElement.insertMany(elements);
    } catch (error) {
      console.error('Error importing elements:', error);
      // Continue even if element import fails
    }
  }
  
  res.status(201).json({
    status: 'success',
    data: {
      model: newModel
    }
  });
});

/**
 * Update a BIM model
 */
exports.updateModel = catchAsync(async (req, res, next) => {
  // Prevent updating critical fields
  const updateData = { ...req.body };
  delete updateData.fileUrl; // Prevent changing file URL directly
  
  // Update modification date
  updateData.lastModified = Date.now();
  
  const model = await BimModel.findByIdAndUpdate(
    req.params.id,
    updateData,
    { new: true, runValidators: true }
  );
  
  if (!model) {
    return next(new AppError('No model found with that ID', 404));
  }
  
  res.status(200).json({
    status: 'success',
    data: {
      model
    }
  });
});

/**
 * Delete a BIM model
 */
exports.deleteModel = catchAsync(async (req, res, next) => {
  const model = await BimModel.findById(req.params.id);
  
  if (!model) {
    return next(new AppError('No model found with that ID', 404));
  }
  
  // Remove file if exists locally
  if (model.fileUrl && model.storageType === 'local') {
    try {
      const filePath = path.join(process.cwd(), model.fileUrl.replace(/^\//, ''));
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    } catch (error) {
      console.error('Error deleting file:', error);
      // Continue even if file deletion fails
    }
  }
  
  // Remove file from Firebase if applicable
  if (model.storageType === 'firebase') {
    try {
      if (!admin || !admin.storage) {
        console.warn('Firebase Storage no está inicializado correctamente');
      } else {
        // Extraer la ruta del archivo en Firebase
        const filePath = extractFirebasePath(model);
        
        if (filePath) {
          const bucket = admin.storage().bucket();
          const file = bucket.file(filePath);
          
          // Check if file exists before deleting
          const [exists] = await file.exists();
          if (exists) {
            await file.delete();
            console.log(`Firebase file deleted: ${filePath}`);
          } else {
            console.warn(`Firebase file not found: ${filePath}`);
          }
        } else {
          console.warn('No se pudo determinar la ruta en Firebase para el archivo:', model.fileName);
        }
      }
    } catch (error) {
      console.error('Error deleting file from Firebase:', error);
      // Continue even if Firebase deletion fails
    }
  }
  
  // Delete model from database
  await BimModel.findByIdAndDelete(req.params.id);
  
  // Delete all associated elements
  await BuildingElement.deleteMany({ modelId: req.params.id });
  
  // Enviar una respuesta con información en lugar de 204 sin contenido
  // (esto es útil para confirmar la eliminación al cliente)
  res.status(200).json({
    status: 'success',
    message: 'Modelo eliminado correctamente',
    data: {
      id: req.params.id,
      name: model.name,
      storageType: model.storageType
    }
  });
});

/**
 * Get model categories
 */
exports.getModelCategories = catchAsync(async (req, res, next) => {
  // Check if model exists
  const modelExists = await BimModel.exists({ _id: req.params.id });
  if (!modelExists) {
    return next(new AppError('No model found with that ID', 404));
  }
  
  // Get all elements for the model
  const elements = await BuildingElement.find({ modelId: req.params.id });
  
  // Extract unique categories
  const categories = [...new Set(elements.map(el => el.category).filter(Boolean))];
  
  res.status(200).json({
    status: 'success',
    results: categories.length,
    data: {
      categories
    }
  });
});

/**
 * Get model elements
 */
exports.getModelElements = catchAsync(async (req, res, next) => {
  const { id } = req.params;
  const { categories, types, expressIds, property, limit = 1000, page = 1 } = req.query;
  
  // Check if model exists
  const modelExists = await BimModel.exists({ _id: id });
  if (!modelExists) {
    return next(new AppError('No model found with that ID', 404));
  }
  
  // Build query
  const query = { modelId: id };
  
  // Filter by categories
  if (categories) {
    const categoryList = categories.split(',');
    query.category = { $in: categoryList };
  }
  
  // Filter by types
  if (types) {
    const typeList = types.split(',');
    query.type = { $in: typeList };
  }
  
  // Filter by express IDs
  if (expressIds) {
    const idList = expressIds.split(',').map(id => parseInt(id));
    query.expressId = { $in: idList };
  }
  
  // Filter by property values
  if (property) {
    const propertyEntries = Object.entries(req.query)
      .filter(([key]) => key.startsWith('property['))
      .map(([key, value]) => {
        const propName = key.match(/property\[(.*?)\]/)[1];
        return [propName, value];
      });
    
    if (propertyEntries.length > 0) {
      propertyEntries.forEach(([propName, propValue]) => {
        query[`properties.${propName}`] = propValue;
      });
    }
  }
  
  // Pagination
  const skip = (parseInt(page) - 1) * parseInt(limit);
  const limitNum = parseInt(limit);
  
  // Get total count for pagination info
  const total = await BuildingElement.countDocuments(query);
  
  // Execute query with pagination
  const elements = await BuildingElement.find(query)
    .skip(skip)
    .limit(limitNum)
    .sort({ expressId: 1 });
  
  res.status(200).json({
    status: 'success',
    results: elements.length,
    pagination: {
      total,
      page: parseInt(page),
      limit: limitNum,
      pages: Math.ceil(total / limitNum)
    },
    data: {
      elements
    }
  });
});

/**
 * Get a specific element
 */
exports.getElement = catchAsync(async (req, res, next) => {
  const { modelId, expressId } = req.params;
  
  const element = await BuildingElement.findOne({
    modelId,
    expressId: parseInt(expressId)
  });
  
  if (!element) {
    return next(new AppError('Element not found', 404));
  }
  
  res.status(200).json({
    status: 'success',
    data: {
      element
    }
  });
});

/**
 * Update an element
 */
exports.updateElement = catchAsync(async (req, res, next) => {
  const { modelId, expressId } = req.params;
  
  // Add modified timestamp
  const updateData = { 
    ...req.body,
    modified: Date.now() 
  };
  
  const element = await BuildingElement.findOneAndUpdate(
    { modelId, expressId: parseInt(expressId) },
    updateData,
    { new: true, runValidators: true }
  );
  
  if (!element) {
    return next(new AppError('Element not found', 404));
  }
  
  res.status(200).json({
    status: 'success',
    data: {
      element
    }
  });
});

/**
 * Filter elements by property values
 */
exports.filterElements = catchAsync(async (req, res, next) => {
  const { modelId, filters } = req.body;
  
  if (!modelId || !filters || typeof filters !== 'object') {
    return next(new AppError('Please provide modelId and filters object', 400));
  }
  
  // Check if model exists
  const modelExists = await BimModel.exists({ _id: modelId });
  if (!modelExists) {
    return next(new AppError('No model found with that ID', 404));
  }
  
  // Build query
  const query = { modelId };
  
  // Add property filters
  Object.entries(filters).forEach(([key, value]) => {
    // Handle property path notation (e.g., "properties.Material")
    if (key.includes('.')) {
      query[key] = value;
    } else {
      // Default to properties object
      query[`properties.${key}`] = value;
    }
  });
  
  // Execute query
  const elements = await BuildingElement.find(query);
  
  res.status(200).json({
    status: 'success',
    results: elements.length,
    data: {
      elements
    }
  });
});

/**
 * Import elements from IFC data
 */
exports.importElements = catchAsync(async (req, res, next) => {
  const { modelId, elements } = req.body;
  
  if (!modelId || !elements || !Array.isArray(elements)) {
    return next(new AppError('Please provide modelId and elements array', 400));
  }
  
  // Check if model exists
  const modelExists = await BimModel.exists({ _id: modelId });
  if (!modelExists) {
    return next(new AppError('No model found with that ID', 404));
  }
  
  // Format elements for insertion
  const elementsToInsert = elements.map(element => ({
    ...element,
    modelId,
    created: Date.now(),
    modified: Date.now()
  }));
  
  // Remove existing elements if specified
  if (req.body.replaceExisting) {
    await BuildingElement.deleteMany({ modelId });
  }
  
  // Insert elements in batches to prevent memory issues
  const batchSize = 500;
  let insertedCount = 0;
  
  for (let i = 0; i < elementsToInsert.length; i += batchSize) {
    const batch = elementsToInsert.slice(i, i + batchSize);
    const result = await BuildingElement.insertMany(batch, { ordered: false });
    insertedCount += result.length;
  }
  
  // Update model categories
  const allCategories = [...new Set(elements
    .map(el => el.category)
    .filter(Boolean))];
  
  await BimModel.findByIdAndUpdate(modelId, {
    categories: allCategories,
    lastModified: Date.now()
  });
  
  res.status(201).json({
    status: 'success',
    results: insertedCount,
    data: {
      insertedCount,
      modelId
    }
  });
});

exports.countElementsByModel = catchAsync(async (req, res, next) => {
  const { modelId } = req.params;
  
  // Verificar si el modelo existe
  const modelExists = await BimModel.exists({ _id: modelId });
  if (!modelExists) {
    return next(new AppError('No model found with that ID', 404));
  }
  
  // Contar elementos
  const count = await BuildingElement.countDocuments({ modelId });
  
  res.status(200).json({
    status: 'success',
    count,
    modelId
  });
});

/**
 * Delete all elements associated with a model
 */
exports.deleteElementsByModel = catchAsync(async (req, res, next) => {
  const { modelId } = req.params;
  
  // Verificar si el modelo existe
  const modelExists = await BimModel.exists({ _id: modelId });
  if (!modelExists) {
    return next(new AppError('No model found with that ID', 404));
  }
  
  // Eliminar todos los elementos
  const result = await BuildingElement.deleteMany({ modelId });
  
  res.status(200).json({
    status: 'success',
    deletedCount: result.deletedCount,
    modelId
  });
});

/**
 * Find model by Firebase path
 */
exports.findModelByPath = catchAsync(async (req, res, next) => {
  const { firebasePath } = req.body;
  
  if (!firebasePath) {
    return next(new AppError('Please provide a Firebase path', 400));
  }
  
  // Buscar modelo por ruta exacta primero
  let model = await BimModel.findOne({ firebasePath });
  
  // Si no lo encuentra, intentar buscar por URL que contenga la ruta
  if (!model && firebasePath) {
    model = await BimModel.findOne({
      fileUrl: { $regex: firebasePath.replace(/\//g, '\\/'), $options: 'i' }
    });
  }
  
  if (!model) {
    return res.status(404).json({
      status: 'fail',
      message: 'No se encontró ningún modelo con esta ruta',
      path: firebasePath
    });
  }
  
  res.status(200).json({
    status: 'success',
    data: {
      model
    }
  });
});