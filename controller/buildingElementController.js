// controller/buildingElementController.js
const BuildingElement = require('../model/buildingElement');
const BimModel = require('../model/bimModel');
const AppError = require('../utils/appError');
const catchAsync = require('../utils/catchAsync');

/**
 * Get a specific element
 */
exports.getElement = catchAsync(async (req, res, next) => {
  const element = await BuildingElement.findById(req.params.id);
  
  if (!element) {
    return next(new AppError('No element found with that ID', 404));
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
  const element = await BuildingElement.findByIdAndUpdate(req.params.id, req.body, {
    new: true,
    runValidators: true
  });
  
  if (!element) {
    return next(new AppError('No element found with that ID', 404));
  }
  
  res.status(200).json({
    status: 'success',
    data: {
      element
    }
  });
});

/**
 * Delete an element
 */
exports.deleteElement = catchAsync(async (req, res, next) => {
  const element = await BuildingElement.findByIdAndDelete(req.params.id);
  
  if (!element) {
    return next(new AppError('No element found with that ID', 404));
  }
  
  res.status(204).json({
    status: 'success',
    data: null
  });
});

/**
 * Filter elements by property values
 */
exports.filterElements = catchAsync(async (req, res, next) => {
  const { modelId, filters } = req.body;
  
  if (!modelId || !filters || typeof filters !== 'object') {
    return next(new AppError('Please provide a modelId and filters object', 400));
  }
  
  // Build query
  const query = { modelId: modelId };
  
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
 * Batch update elements
 */
exports.batchUpdateElements = catchAsync(async (req, res, next) => {
  const { modelId, updates } = req.body;
  
  if (!modelId || !updates || !Array.isArray(updates)) {
    return next(new AppError('Please provide modelId and updates array', 400));
  }
  
  const operations = updates.map(update => ({
    updateOne: {
      filter: { 
        modelId, 
        expressId: update.expressId 
      },
      update: { $set: update.data }
    }
  }));
  
  const result = await BuildingElement.bulkWrite(operations);
  
  res.status(200).json({
    status: 'success',
    data: {
      modifiedCount: result.modifiedCount,
      matchedCount: result.matchedCount
    }
  });
});

/**
 * Update visibility of multiple elements
 */
exports.updateElementsVisibility = catchAsync(async (req, res, next) => {
  const { modelId, elementIds, visible } = req.body;
  
  if (!modelId || !elementIds || visible === undefined || !Array.isArray(elementIds)) {
    return next(new AppError('Please provide modelId, elementIds array, and visible flag', 400));
  }
  
  const result = await BuildingElement.updateMany(
    { 
      modelId, 
      _id: { $in: elementIds } 
    },
    { $set: { visible } }
  );
  
  res.status(200).json({
    status: 'success',
    data: {
      modifiedCount: result.modifiedCount
    }
  });
});

/**
 * Get unique property names from all elements in a model
 */
exports.getUniquePropertyNames = catchAsync(async (req, res, next) => {
  const { modelId } = req.query;
  
  if (!modelId) {
    return next(new AppError('Please provide a modelId', 400));
  }
  
  // Get a sample element to check its properties
  const sampleElement = await BuildingElement.findOne({ modelId });
  
  if (!sampleElement) {
    return next(new AppError('No elements found for this model', 404));
  }
  
  // Extract property names from properties object
  const propertyNames = sampleElement.properties 
    ? Object.keys(sampleElement.properties) 
    : [];
  
  // Extract property names from property sets
  const propertySetNames = [];
  if (sampleElement.propertySets && sampleElement.propertySets.length > 0) {
    sampleElement.propertySets.forEach(pset => {
      if (pset.properties) {
        Object.keys(pset.properties).forEach(prop => {
          propertySetNames.push(`${pset.name}.${prop}`);
        });
      }
    });
  }
  
  // Combine both types of properties
  const allPropertyNames = [...propertyNames, ...propertySetNames];
  
  res.status(200).json({
    status: 'success',
    data: {
      propertyNames: allPropertyNames
    }
  });
});

/**
 * Get unique values for a specific property across all elements in a model
 */
exports.getPropertyValues = catchAsync(async (req, res, next) => {
  const { modelId } = req.query;
  const { name } = req.params;
  
  if (!modelId || !name) {
    return next(new AppError('Please provide modelId and property name', 400));
  }
  
  // Check if it's a property from a property set
  const isPsetProperty = name.includes('.');
  
  let propertyPath, propertyValues;
  
  if (isPsetProperty) {
    // For property set properties, we need a more complex aggregation
    const [psetName, propName] = name.split('.');
    
    propertyValues = await BuildingElement.aggregate([
      { $match: { modelId: modelId } },
      { $unwind: '$propertySets' },
      { $match: { 'propertySets.name': psetName } },
      { $project: { value: `$propertySets.properties.${propName}` } },
      { $group: { _id: '$value' } }
    ]);
    
    propertyValues = propertyValues.map(item => item._id).filter(val => val !== null && val !== undefined);
  } else {
    // For regular properties
    propertyPath = `properties.${name}`;
    
    propertyValues = await BuildingElement.distinct(propertyPath, { modelId });
  }
  
  res.status(200).json({
    status: 'success',
    data: {
      property: name,
      values: propertyValues
    }
  });
});

/**
 * Extraer y guardar todos los elementos de un modelo
 */
exports.extractModelElements = catchAsync(async (req, res, next) => {
  const { modelId } = req.params;
  const { elements } = req.body;
  
  if (!modelId) {
    return next(new AppError('Se requiere ID del modelo', 400));
  }
  
  if (!elements || !Array.isArray(elements)) {
    return next(new AppError('Se requiere un array de elementos', 400));
  }
  
  // Verificar que el modelo existe
  const model = await BimModel.findById(modelId);
  if (!model) {
    return next(new AppError('No se encontró el modelo con ese ID', 404));
  }
  
  // Operaciones para insertar/actualizar elementos
  const operations = elements.map(element => ({
    updateOne: {
      filter: { modelId, expressId: element.expressId },
      update: { 
        $set: {
          ...element,
          modified: new Date()
        } 
      },
      upsert: true
    }
  }));
  
  let result;
  try {
    // Usar bulkWrite para operaciones masivas
    result = await BuildingElement.bulkWrite(operations);
    
    // Actualizar el modelo con la cantidad de elementos
    await BimModel.findByIdAndUpdate(modelId, {
      elementCount: elements.length,
      lastElementUpdate: new Date()
    });
  } catch (error) {
    return next(new AppError(`Error al guardar elementos: ${error.message}`, 500));
  }
  
  res.status(200).json({
    status: 'success',
    data: {
      upsertedCount: result.upsertedCount,
      modifiedCount: result.modifiedCount,
      matchedCount: result.matchedCount,
      totalProcessed: elements.length
    }
  });
});

/**
 * Obtener mapping de IDs para un modelo
 */
exports.getModelIdMappings = catchAsync(async (req, res, next) => {
  const { modelId } = req.params;
  
  if (!modelId) {
    return next(new AppError('Se requiere ID del modelo', 400));
  }
  
  // Obtener solo expressId y _id para eficiencia
  const mappings = await BuildingElement.find(
    { modelId },
    { expressId: 1 }
  );
  
  if (!mappings || mappings.length === 0) {
    return next(new AppError('No se encontraron elementos para este modelo', 404));
  }
  
  // Formatear respuesta como array de objetos {expressId, _id}
  const formattedMappings = mappings.map(item => ({
    expressId: item.expressId,
    _id: item._id.toString()
  }));
  
  res.status(200).json({
    status: 'success',
    count: formattedMappings.length,
    data: {
      mappings: formattedMappings
    }
  });
});

/**
 * Consulta espacial de elementos por viewport
 */
exports.queryElementsByViewport = catchAsync(async (req, res, next) => {
  const { modelId } = req.params;
  const { viewport, camera } = req.body;
  
  if (!modelId) {
    return next(new AppError('Se requiere ID del modelo', 400));
  }
  
  if (!viewport || !camera) {
    return next(new AppError('Se requiere información de viewport y cámara', 400));
  }
  
  // NOTA: Esta es una consulta simplificada. Una implementación completa
  // requeriría cálculos más avanzados para determinar la visibilidad.
  
  // 1. Buscar elementos del modelo
  const elements = await BuildingElement.find(
    { modelId, visible: true },
    // Proyección para limitar campos y mejorar rendimiento
    {
      expressId: 1,
      name: 1,
      type: 1,
      category: 1,
      geometry: 1
    }
  ).limit(20); // Limitar resultados por rendimiento
  
  // 2. Si tenemos datos de geometría, podríamos ordenar por visibilidad o proximidad
  // a la cámara, pero esta es una implementación simple
  
  res.status(200).json({
    status: 'success',
    results: elements.length,
    data: {
      elements
    }
  });
});