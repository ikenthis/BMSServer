// controller/bimElementInfoController.js

const BimElementInfo = require('../model/bimElementInfo');
const { v4: uuidv4 } = require('uuid');

// Helper function para manejar errores de forma consistente
const handleError = (res, error) => {
  console.error('Error:', error);
  
  // Errores específicos de Mongoose/MongoDB
  if (error.name === 'ValidationError') {
    return res.status(400).json({ 
      success: false, 
      message: 'Error de validación', 
      errors: Object.values(error.errors).map(e => e.message)
    });
  }
  
  if (error.name === 'MongoServerError' && error.code === 11000) {
    return res.status(409).json({ 
      success: false, 
      message: 'Conflicto: el elemento con ese identificador ya existe' 
    });
  }
  
  return res.status(500).json({ 
    success: false, 
    message: error.message || 'Error interno del servidor' 
  });
};

// Función auxiliar para construir el filtro de búsqueda
const buildElementFilter = (elementUuid, modelId, localId) => {
  if (elementUuid) {
    return { elementUuid };
  } else if (modelId && localId !== undefined) {
    return { modelId, localId: parseInt(localId) };
  }
  return null;
};

// Controller methods
const bimElementInfoController = {
  // Create or update element information
  saveElementInfo: async (req, res) => {
    try {
      const { modelId, localId, elementUuid } = req.body;
      
      // Verificar que tenemos al menos uno de los identificadores
      if (!modelId || (localId === undefined && !elementUuid)) {
        return res.status(400).json({ 
          success: false, 
          message: 'Se requiere modelId y localId o elementUuid'
        });
      }
      
      let elementInfo = null;
      const updatedBy = req.user?.id || 'system';
      
      // Si se proporciona elementUuid, priorizar búsqueda por UUID
      if (elementUuid) {
        elementInfo = await BimElementInfo.findOne({ elementUuid });
        
        if (elementInfo) {
          // Actualizar registro existente por UUID
          console.log('Actualizando elemento por UUID:', elementUuid);
          
          // Mantener los arreglos existentes si no se envían en el request
          const updateData = { ...req.body, updatedBy };
          
          // Excluir arrays de la actualización si no están en el request
          // para evitar sobrescribirlos con arrays vacíos
          if (!req.body.documents) delete updateData.documents;
          if (!req.body.images) delete updateData.images;
          if (!req.body.videos) delete updateData.videos;
          if (!req.body.history) delete updateData.history;
          
          elementInfo = await BimElementInfo.findOneAndUpdate(
            { elementUuid },
            updateData,
            { new: true, runValidators: true }
          );
          
          return res.status(200).json({ 
            success: true, 
            message: 'Información del elemento actualizada correctamente',
            data: elementInfo
          });
        }
      }
      
      // Si no hay UUID o no se encontró, buscar por modelId/localId
      if (modelId && localId !== undefined) {
        // Convertir localId a número para consistencia
        const numericLocalId = parseInt(localId);
        
        // Verificar si el elemento ya existe
        elementInfo = await BimElementInfo.findOne({ 
          modelId, 
          localId: numericLocalId 
        });
        
        if (elementInfo) {
          // Actualizar registro existente
          console.log('Actualizando elemento por modelId/localId:', { modelId, localId: numericLocalId });
          
          // Si no tenía UUID, generamos uno
          const updateData = {
            ...req.body,
            localId: numericLocalId,
            updatedBy
          };
          
          // Excluir arrays de la actualización si no están en el request
          if (!req.body.documents) delete updateData.documents;
          if (!req.body.images) delete updateData.images;
          if (!req.body.videos) delete updateData.videos;
          if (!req.body.history) delete updateData.history;
          
          if (!elementInfo.elementUuid && !req.body.elementUuid) {
            updateData.elementUuid = uuidv4();
            console.log('Generando nuevo UUID para elemento existente:', updateData.elementUuid);
          }
          
          elementInfo = await BimElementInfo.findOneAndUpdate(
            { modelId, localId: numericLocalId },
            updateData,
            { new: true, runValidators: true }
          );
          
          return res.status(200).json({ 
            success: true, 
            message: 'Información del elemento actualizada correctamente',
            data: elementInfo
          });
        }
      }
      
      // Si llegamos aquí, es un nuevo elemento
      console.log('Creando nuevo elemento');
      
      // Preparar datos para el nuevo elemento
      const newElementData = {
        ...req.body,
        createdBy: updatedBy,
        updatedBy
      };
      
      // Asegurar que localId sea un número
      if (localId !== undefined) {
        newElementData.localId = parseInt(localId);
      }
      
      // Si no se proporcionó UUID, generar uno nuevo
      if (!newElementData.elementUuid) {
        newElementData.elementUuid = uuidv4();
        console.log('Generando nuevo UUID para nuevo elemento:', newElementData.elementUuid);
      }
      
      // Crear nuevo registro
      elementInfo = new BimElementInfo(newElementData);
      await elementInfo.save();
      
      return res.status(201).json({ 
        success: true, 
        message: 'Información del elemento creada correctamente',
        data: elementInfo
      });
    } catch (error) {
      return handleError(res, error);
    }
  },
  
  // Get element information by UUID, modelId or localId
  getElementInfo: async (req, res) => {
    try {
      const { modelId, localId, elementUuid } = req.params;
      
      // Construir el filtro de búsqueda
      const filter = buildElementFilter(elementUuid, modelId, localId);
      
      if (!filter) {
        return res.status(400).json({ 
          success: false, 
          message: 'Se requiere elementUuid o modelId+localId para buscar'
        });
      }
      
      console.log('Buscando elemento con filtro:', filter);
      
      const elementInfo = await BimElementInfo.findOne(filter);
      
      if (!elementInfo) {
        return res.status(404).json({ 
          success: false, 
          message: 'Información del elemento no encontrada'
        });
      }
      
      return res.status(200).json({ 
        success: true, 
        data: elementInfo
      });
    } catch (error) {
      return handleError(res, error);
    }
  },
  
  // Get all element information with pagination and filtering
  getAllElementInfo: async (req, res) => {
    try {
      const { 
        page = 1, 
        limit = 10, 
        modelId, 
        category, 
        elementUuid, 
        sortBy = 'updatedAt', 
        sortDir = 'desc',
        search = '' 
      } = req.query;
      
      // Construir filtro avanzado
      const filter = {};
      if (modelId) filter.modelId = modelId;
      if (category) filter.category = category;
      if (elementUuid) filter.elementUuid = elementUuid;
      
      // Búsqueda por texto en campos relevantes
      if (search) {
        filter.$or = [
          { elementName: { $regex: search, $options: 'i' } },
          { description: { $regex: search, $options: 'i' } },
          { location: { $regex: search, $options: 'i' } },
          { manufacturer: { $regex: search, $options: 'i' } }
        ];
      }
      
      // Contar total de documentos que coinciden
      const total = await BimElementInfo.countDocuments(filter);
      
      // Determinar dirección de ordenamiento
      const sortDirection = sortDir === 'asc' ? 1 : -1;
      
      // Buscar elementos con paginación y ordenamiento
      const elements = await BimElementInfo.find(filter)
        .limit(limit * 1)
        .skip((page - 1) * limit)
        .sort({ [sortBy]: sortDirection });
      
      return res.status(200).json({
        success: true,
        data: elements,
        pagination: {
          total,
          page: parseInt(page),
          limit: parseInt(limit),
          pages: Math.ceil(total / limit)
        }
      });
    } catch (error) {
      return handleError(res, error);
    }
  },
  
  // Delete element information
  deleteElementInfo: async (req, res) => {
    try {
      const { modelId, localId, elementUuid } = req.params;
      
      // Construir el filtro de búsqueda
      const filter = buildElementFilter(elementUuid, modelId, localId);
      
      if (!filter) {
        return res.status(400).json({ 
          success: false, 
          message: 'Se requiere elementUuid o modelId+localId para eliminar'
        });
      }
      
      const result = await BimElementInfo.findOneAndDelete(filter);
      
      if (!result) {
        return res.status(404).json({ 
          success: false, 
          message: 'Información del elemento no encontrada'
        });
      }
      
      return res.status(200).json({ 
        success: true, 
        message: 'Información del elemento eliminada correctamente',
        data: {
          elementUuid: result.elementUuid,
          modelId: result.modelId,
          localId: result.localId
        }
      });
    } catch (error) {
      return handleError(res, error);
    }
  },
  

// En bimElementInfoController.js, modifica la función addDocument:
// En bimElementInfoController.js, reemplaza la función addDocument existente con esta versión corregida:

addDocument: async (req, res) => {
  try {
    const { elementUuid, modelId, localId } = req.params;
    const { name, description, url, type = 'file' } = req.body;
    
    if (!url) {
      return res.status(400).json({
        success: false,
        message: 'URL del documento requerida'
      });
    }
    
    // ✅ Extraer solo la URL string si viene como objeto
    let finalUrl;
    if (typeof url === 'object' && url.url) {
      finalUrl = url.url; // Extraer la URL del objeto Firebase
    } else if (typeof url === 'string') {
      finalUrl = url; // Ya es string
    } else {
      return res.status(400).json({
        success: false,
        message: 'Formato de URL inválido'
      });
    }
    
    // Construir filtro
    let filter = {};
    if (elementUuid) {
      filter = { elementUuid };
    } else if (modelId && localId) {
      filter = { modelId, localId: parseInt(localId) };
    } else {
      return res.status(400).json({
        success: false,
        message: 'Se requiere elementUuid o modelId+localId'
      });
    }
    
    // Crear objeto documento simple
    const documentObj = {
      _id: uuidv4(),
      name: name || 'Documento sin nombre',
      description: description || '',
      url: finalUrl, // ✅ Solo la URL string
      type,
      uploadDate: new Date()
    };
    
    console.log('Documento a añadir:', documentObj);
    
    // Buscar elemento y añadir documento
    const elementInfo = await BimElementInfo.findOneAndUpdate(
      filter,
      { 
        $push: { documents: documentObj },
        updatedAt: new Date()
      },
      { new: true, runValidators: true }
    );
    
    if (!elementInfo) {
      return res.status(404).json({
        success: false,
        message: 'Elemento no encontrado'
      });
    }
    
    return res.status(200).json({
      success: true,
      message: 'Documento añadido correctamente',
      data: documentObj
    });
  } catch (error) {
    console.error('Error añadiendo documento:', error);
    return res.status(500).json({ 
      success: false, 
      message: error.message || 'Error interno del servidor' 
    });
  }
},
  
  // Añadir imagen
  addImage: async (req, res) => {
  try {
    const { elementUuid, modelId, localId } = req.params;
    const { name, description, url } = req.body;
    
    if (!url) {
      return res.status(400).json({
        success: false,
        message: 'URL de la imagen requerida'
      });
    }
    
    // ✅ Extraer solo la URL string si viene como objeto
    let finalUrl;
    if (typeof url === 'object' && url.url) {
      finalUrl = url.url;
    } else if (typeof url === 'string') {
      finalUrl = url;
    } else {
      return res.status(400).json({
        success: false,
        message: 'Formato de URL inválido'
      });
    }
    
    const filter = buildElementFilter(elementUuid, modelId, localId);
    
    if (!filter) {
      return res.status(400).json({
        success: false,
        message: 'Se requiere elementUuid o modelId+localId'
      });
    }
    
    const image = {
      name: name || 'Imagen sin nombre',
      description: description || '',
      url: finalUrl, // ✅ Solo la URL string
      uploadDate: new Date(),
      _id: uuidv4()
    };
    
    const elementInfo = await BimElementInfo.findOneAndUpdate(
      filter,
      { 
        $push: { images: image },
        updatedAt: new Date()
      },
      { new: true, runValidators: true }
    );
    
    if (!elementInfo) {
      return res.status(404).json({
        success: false,
        message: 'Elemento no encontrado'
      });
    }
    
    return res.status(200).json({
      success: true,
      message: 'Imagen añadida correctamente',
      data: image
    });
  } catch (error) {
    return handleError(res, error);
  }
},
  
  // Añadir video
  addVideo: async (req, res) => {
    try {
      const { elementUuid, modelId, localId } = req.params;
      const { name, description, url } = req.body;
      
      if (!url) {
        return res.status(400).json({
          success: false,
          message: 'URL del video requerida'
        });
      }
      
      // Construir filtro según los parámetros disponibles
      const filter = buildElementFilter(elementUuid, modelId, localId);
      
      if (!filter) {
        return res.status(400).json({
          success: false,
          message: 'Se requiere elementUuid o modelId+localId'
        });
      }
      
      console.log('Añadiendo video a elemento con filtro:', filter);
      
      // Crear objeto de video
      const video = {
        name: name || 'Video sin nombre',
        description: description || '',
        url,
        uploadDate: new Date(),
        _id: uuidv4() // Generar ID único para el video
      };
      
      // Actualizar el elemento
      const elementInfo = await BimElementInfo.findOneAndUpdate(
        filter,
        { 
          $push: { videos: video },
          updatedAt: new Date() // Actualizar fecha de modificación
        },
        { new: true, runValidators: true }
      );
      
      if (!elementInfo) {
        return res.status(404).json({
          success: false,
          message: 'Elemento no encontrado'
        });
      }
      
      return res.status(200).json({
        success: true,
        message: 'Video añadido correctamente',
        data: video
      });
    } catch (error) {
      return handleError(res, error);
    }
  },
  
  // Eliminar medio (documento, imagen o video)
  removeMedia: async (req, res) => {
    try {
      const { elementUuid, modelId, localId } = req.params;
      const { mediaType, mediaId, mediaUrl } = req.body;
      
      if (!mediaType || !mediaId) {
        return res.status(400).json({
          success: false,
          message: 'Tipo de medio y ID requeridos'
        });
      }
      
      // Validar tipo de medio
      if (!['documents', 'images', 'videos'].includes(mediaType)) {
        return res.status(400).json({
          success: false,
          message: 'Tipo de medio inválido'
        });
      }
      
      // Construir filtro según los parámetros disponibles
      const filter = buildElementFilter(elementUuid, modelId, localId);
      
      if (!filter) {
        return res.status(400).json({
          success: false,
          message: 'Se requiere elementUuid o modelId+localId'
        });
      }
      
      console.log(`Eliminando ${mediaType} con ID ${mediaId} de elemento con filtro:`, filter);
      
      // Buscar primero el elemento para verificar que existe el media
      const existingElement = await BimElementInfo.findOne(filter);
      
      if (!existingElement) {
        return res.status(404).json({
          success: false,
          message: 'Elemento no encontrado'
        });
      }
      
      // Verificar que existe el media a eliminar
      let mediaExists = false;
      if (mediaType === 'documents' && existingElement.documents) {
        mediaExists = existingElement.documents.some(doc => doc._id === mediaId);
      } else if (mediaType === 'images' && existingElement.images) {
        mediaExists = existingElement.images.some(img => img._id === mediaId);
      } else if (mediaType === 'videos' && existingElement.videos) {
        mediaExists = existingElement.videos.some(vid => vid._id === mediaId);
      }
      
      if (!mediaExists) {
        return res.status(404).json({
          success: false,
          message: `${mediaType} con ID ${mediaId} no encontrado en el elemento`
        });
      }
      
      // Construir operación de actualización para eliminar el medio específico
      const updateOperation = {
        $pull: {
          [mediaType]: { _id: mediaId }
        },
        updatedAt: new Date() // Actualizar fecha de modificación
      };
      
      // Actualizar el elemento
      const elementInfo = await BimElementInfo.findOneAndUpdate(
        filter,
        updateOperation,
        { new: true }
      );
      
      return res.status(200).json({
        success: true,
        message: `${mediaType} eliminado correctamente`,
        data: {
          elementUuid: elementInfo.elementUuid,
          mediaType,
          mediaId,
          mediaUrl
        }
      });
    } catch (error) {
      return handleError(res, error);
    }
  },
  
  // Añadir registro de mantenimiento
  addMaintenanceRecord: async (req, res) => {
    try {
      const { elementUuid, modelId, localId } = req.params;
      const { action, description, performedBy, cost, notes, date } = req.body;
      
      if (!description) {
        return res.status(400).json({
          success: false,
          message: 'Descripción del mantenimiento requerida'
        });
      }
      
      // Construir filtro según los parámetros disponibles
      const filter = buildElementFilter(elementUuid, modelId, localId);
      
      if (!filter) {
        return res.status(400).json({
          success: false,
          message: 'Se requiere elementUuid o modelId+localId'
        });
      }
      
      console.log('Añadiendo registro de mantenimiento a elemento con filtro:', filter);
      
      // Crear objeto de registro de mantenimiento
      const maintenanceRecord = {
        action: action || 'maintenance',
        description,
        performedBy: performedBy || req.user?.name || 'Sistema',
        cost: cost !== undefined ? parseFloat(cost) : null,
        notes: notes || '',
        date: date ? new Date(date) : new Date(),
        _id: uuidv4() // Generar ID único para el registro
      };
      
      // Actualizar el elemento
      const elementInfo = await BimElementInfo.findOneAndUpdate(
        filter,
        { 
          $push: { history: maintenanceRecord },
          $set: { 
            lastMaintenanceDate: maintenanceRecord.date,
            updatedAt: new Date()
          }
        },
        { new: true, runValidators: true }
      );
      
      if (!elementInfo) {
        return res.status(404).json({
          success: false,
          message: 'Elemento no encontrado'
        });
      }
      
      // Calcular próxima fecha de mantenimiento basada en frecuencia si está configurada
      if (elementInfo.maintenanceFrequency) {
        try {
          let nextDate = new Date(maintenanceRecord.date);
          
          // Añadir período según la frecuencia configurada
          switch (elementInfo.maintenanceFrequency) {
            case 'daily':
              nextDate.setDate(nextDate.getDate() + 1);
              break;
            case 'weekly':
              nextDate.setDate(nextDate.getDate() + 7);
              break;
            case 'monthly':
              nextDate.setMonth(nextDate.getMonth() + 1);
              break;
            case 'quarterly':
              nextDate.setMonth(nextDate.getMonth() + 3);
              break;
            case 'biannual':
              nextDate.setMonth(nextDate.getMonth() + 6);
              break;
            case 'annual':
              nextDate.setFullYear(nextDate.getFullYear() + 1);
              break;
            case 'biennial':
              nextDate.setFullYear(nextDate.getFullYear() + 2);
              break;
          }
          
          // Actualizar próxima fecha de mantenimiento
          await BimElementInfo.updateOne(
            filter,
            { $set: { nextMaintenanceDate: nextDate } }
          );
          
          console.log(`Próxima fecha de mantenimiento actualizada: ${nextDate}`);
        } catch (dateError) {
          console.warn('Error calculando próxima fecha de mantenimiento:', dateError);
        }
      }
      
      return res.status(200).json({
        success: true,
        message: 'Registro de mantenimiento añadido correctamente',
        data: maintenanceRecord
      });
    } catch (error) {
      return handleError(res, error);
    }
  },
  
  // Obtener detalles de medios (documentos, imágenes, videos)
  getMediaDetails: async (req, res) => {
    try {
      const { elementUuid, modelId, localId } = req.params;
      const { mediaType } = req.query;
      
      // Validar tipo de medio si se proporciona
      if (mediaType && !['documents', 'images', 'videos'].includes(mediaType)) {
        return res.status(400).json({
          success: false,
          message: 'Tipo de medio inválido'
        });
      }
      
      // Construir filtro según los parámetros disponibles
      const filter = buildElementFilter(elementUuid, modelId, localId);
      
      if (!filter) {
        return res.status(400).json({
          success: false,
          message: 'Se requiere elementUuid o modelId+localId'
        });
      }
      
      // Construir proyección para seleccionar solo los campos de medios solicitados
      const projection = { elementUuid: 1, modelId: 1, localId: 1 };
      
      if (!mediaType) {
        // Si no se especifica tipo, incluir todos
        projection.documents = 1;
        projection.images = 1;
        projection.videos = 1;
      } else {
        // Solo incluir el tipo solicitado
        projection[mediaType] = 1;
      }
      
      const elementInfo = await BimElementInfo.findOne(filter, projection);
      
      if (!elementInfo) {
        return res.status(404).json({
          success: false,
          message: 'Elemento no encontrado'
        });
      }
      
      return res.status(200).json({
        success: true,
        data: elementInfo
      });
    } catch (error) {
      return handleError(res, error);
    }
  },
  
  // Obtener historial de mantenimiento
  getMaintenanceHistory: async (req, res) => {
    try {
      const { elementUuid, modelId, localId } = req.params;
      
      // Construir filtro según los parámetros disponibles
      const filter = buildElementFilter(elementUuid, modelId, localId);
      
      if (!filter) {
        return res.status(400).json({
          success: false,
          message: 'Se requiere elementUuid o modelId+localId'
        });
      }
      
      // Proyectar solo los campos necesarios
      const elementInfo = await BimElementInfo.findOne(filter, {
        elementUuid: 1,
        modelId: 1,
        localId: 1,
        elementName: 1,
        history: 1,
        lastMaintenanceDate: 1,
        nextMaintenanceDate: 1,
        maintenanceFrequency: 1
      });
      
      if (!elementInfo) {
        return res.status(404).json({
          success: false,
          message: 'Elemento no encontrado'
        });
      }
      
      // Ordenar historial por fecha (más reciente primero)
      let historyOrdenado = [];
      if (elementInfo.history && elementInfo.history.length > 0) {
        historyOrdenado = [...elementInfo.history].sort((a, b) => 
          new Date(b.date).getTime() - new Date(a.date).getTime()
        );
      }
      
      return res.status(200).json({
        success: true,
        data: {
          elementUuid: elementInfo.elementUuid,
          modelId: elementInfo.modelId,
          localId: elementInfo.localId,
          elementName: elementInfo.elementName,
          lastMaintenanceDate: elementInfo.lastMaintenanceDate,
          nextMaintenanceDate: elementInfo.nextMaintenanceDate,
          maintenanceFrequency: elementInfo.maintenanceFrequency,
          history: historyOrdenado
        }
      });
    } catch (error) {
      return handleError(res, error);
    }
  }
};

module.exports = bimElementInfoController;