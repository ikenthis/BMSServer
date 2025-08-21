const ArtCollectionItem = require('../model/ArtCollectionItem');
const AppError = require('../utils/appError');
const catchAsync = require('../utils/catchAsync');

// Helper para generar ID único
const generateUniqueId = () => {
  const prefix = 'ART';
  const timestamp = Date.now().toString(36).toUpperCase();
  const random = Math.random().toString(36).substring(2, 7).toUpperCase();
  return `${prefix}-${timestamp}-${random}`;
};

// Obtener todos los elementos de colección
exports.getAllItems = catchAsync(async (req, res, next) => {
  const query = {};
  
  // Filtrar por espacio si se proporciona
  if (req.query.spaceGuid) {
    query.spaceGuid = req.query.spaceGuid;
  }
  
  // Filtrar por tipo si se proporciona
  if (req.query.type) {
    query.type = req.query.type;
  }
  
  // Filtrar por estado de restauración
  if (req.query.status) {
    query['restaurationSchedule.status'] = req.query.status;
  }
  
  // Filtrar elementos visibles/archivados
  if (req.query.archived === 'true') {
    query.isArchived = true;
  } else {
    query.isArchived = { $ne: true };
  }
  
  // Búsqueda por texto
  if (req.query.search) {
    const searchRegex = new RegExp(req.query.search, 'i');
    query.$or = [
      { name: searchRegex },
      { description: searchRegex },
      { author: searchRegex },
      { tags: searchRegex }
    ];
  }

  const items = await ArtCollectionItem.find(query).sort({ registrationDate: -1 });
  
  res.status(200).json({
    status: 'success',
    results: items.length,
    data: {
      items
    }
  });
});

// Obtener un elemento por ID
exports.getItemById = catchAsync(async (req, res, next) => {
  const { id } = req.params;
  
  const item = await ArtCollectionItem.findOne({ itemId: id });
  
  if (!item) {
    return next(new AppError('Elemento no encontrado', 404));
  }
  
  res.status(200).json({
    status: 'success',
    data: {
      item
    }
  });
});

// Crear nuevo elemento
exports.createItem = catchAsync(async (req, res, next) => {
  // Validar campos obligatorios
  const { name, type, spaceGuid } = req.body;
  
  if (!name || !type || !spaceGuid) {
    return next(new AppError('Los campos nombre, tipo y espacio son obligatorios', 400));
  }
  
  // Generar ID único si no se proporciona
  if (!req.body.itemId) {
    req.body.itemId = generateUniqueId();
  }
  
  const newItem = await ArtCollectionItem.create(req.body);
  
  res.status(201).json({
    status: 'success',
    data: {
      item: newItem
    }
  });
});

// Actualizar elemento
exports.updateItem = catchAsync(async (req, res, next) => {
  const { id } = req.params;
  
  // Actualizar fecha de última modificación
  req.body.lastModified = new Date();
  
  const item = await ArtCollectionItem.findOneAndUpdate(
    { itemId: id },
    req.body,
    { 
      new: true, 
      runValidators: true 
    }
  );
  
  if (!item) {
    return next(new AppError('Elemento no encontrado', 404));
  }
  
  res.status(200).json({
    status: 'success',
    data: {
      item
    }
  });
});

// Eliminar elemento
exports.deleteItem = catchAsync(async (req, res, next) => {
  const { id } = req.params;
  
  const item = await ArtCollectionItem.findOneAndDelete({ itemId: id });
  
  if (!item) {
    return next(new AppError('Elemento no encontrado', 404));
  }
  
  res.status(204).json({
    status: 'success',
    data: null
  });
});

// Obtener elementos por espacio
exports.getItemsBySpace = catchAsync(async (req, res, next) => {
  const { spaceGuid } = req.params;
  
  if (!spaceGuid) {
    return next(new AppError('Se requiere el GUID del espacio', 400));
  }
  
  const items = await ArtCollectionItem.find({ 
    spaceGuid, 
    isArchived: { $ne: true } 
  }).sort({ registrationDate: -1 });
  
  res.status(200).json({
    status: 'success',
    results: items.length,
    data: {
      items
    }
  });
});

// Archivar/desarchivar elemento
exports.toggleArchiveStatus = catchAsync(async (req, res, next) => {
  const { id } = req.params;
  const { isArchived } = req.body;
  
  const item = await ArtCollectionItem.findOneAndUpdate(
    { itemId: id },
    { isArchived, lastModified: new Date() },
    { new: true }
  );
  
  if (!item) {
    return next(new AppError('Elemento no encontrado', 404));
  }
  
  res.status(200).json({
    status: 'success',
    data: {
      item
    }
  });
});

// Obtener estadísticas
exports.getStats = catchAsync(async (req, res, next) => {
  const totalItems = await ArtCollectionItem.countDocuments();
  
  const byType = await ArtCollectionItem.aggregate([
    { $group: { _id: '$type', count: { $sum: 1 } } }
  ]);
  
  const byStatus = await ArtCollectionItem.aggregate([
    { $group: { _id: '$restaurationSchedule.status', count: { $sum: 1 } } }
  ]);
  
  const delayedItems = await ArtCollectionItem.countDocuments({
    'restaurationSchedule.status': 'En proceso',
    'restaurationSchedule.endDate': { $lt: new Date() }
  });
  
  res.status(200).json({
    status: 'success',
    data: {
      totalItems,
      byType,
      byStatus,
      delayedItems
    }
  });
});