// controller/aiAssistantController.js
const catchAsync = require('../utils/catchAsync');
const AppError = require('../utils/appError');
const BimElement = require('../model/buildingElement');
const BimElementInfo = require('../model/bimElementInfo');
const BimModel = require('../model/bimModel');
const axios = require('axios');

// Configuración para la API de Claude (Anthropic)
const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY;
const ANTHROPIC_API_URL = 'https://api.anthropic.com/v1/messages';

// Función para llamar a la API de Claude
const callClaudeAPI = async (messages, systemPrompt) => {
  try {
    const response = await axios.post(
      ANTHROPIC_API_URL,
      {
        model: "claude-3-sonnet-20240229", // Puedes ajustar al modelo que prefieras
        max_tokens: 4000,
        messages: messages,
        system: systemPrompt
      },
      {
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': ANTHROPIC_API_KEY,
          'anthropic-version': '2023-06-01'
        }
      }
    );

    return response.data.content[0].text;
  } catch (error) {
    console.error('Error al llamar a la API de Claude:', error.response?.data || error.message);
    throw new Error('Error al comunicarse con el asistente de IA');
  }
};

exports.predictMaintenance = catchAsync(async (req, res, next) => {
  const { elementId, timeFrame } = req.body;
  
  // Obtener datos del elemento BIM
  const element = await BimElement.findById(elementId);
  if (!element) {
    return next(new AppError('Elemento no encontrado', 404));
  }
  
  const elementInfo = await BimElementInfo.find({ elementId });
  
  // Preparar el contexto para Claude
  const elementData = {
    type: element.type,
    lastMaintenance: element.lastMaintenance || 'No disponible',
    currentState: element.currentState || 'Normal',
    additionalInfo: elementInfo
  };
  
  // Sistema de prompts para Claude
  const systemPrompt = `Eres un experto en facility management y mantenimiento predictivo de edificios.
  Analiza los datos proporcionados sobre el elemento de construcción y predice su mantenimiento futuro.
  Proporciona información detallada sobre:
  1. Probabilidad de fallo
  2. Tipo de mantenimiento recomendado
  3. Fecha estimada para el próximo mantenimiento
  4. Costos estimados
  
  Basa tus predicciones en patrones comunes de mantenimiento para este tipo de elementos y en las mejores prácticas de la industria.`;
  
  // Mensaje para enviar a Claude
  const messages = [
    {
      role: "user",
      content: `Necesito una predicción de mantenimiento para los próximos ${timeFrame} meses para el siguiente elemento:
      
      Tipo: ${elementData.type}
      Último mantenimiento: ${elementData.lastMaintenance}
      Estado actual: ${elementData.currentState}
      Información adicional: ${JSON.stringify(elementData.additionalInfo, null, 2)}
      
      Por favor, proporciona una predicción detallada.`
    }
  ];
  
  // Llamar a la API de Claude
  const prediction = await callClaudeAPI(messages, systemPrompt);
  
  // Enviar respuesta
  res.status(200).json({
    status: 'success',
    data: {
      elementId,
      prediction
    }
  });
});

exports.optimizeSpace = catchAsync(async (req, res, next) => {
  const { spaceId, currentUsage, requirements } = req.body;
  
  // Sistema de prompts para Claude
  const systemPrompt = `Eres un experto en optimización de espacios y diseño arquitectónico para facility management.
  Proporciona recomendaciones detalladas para optimizar el uso del espacio basándote en los datos proporcionados.
  Considera aspectos como ergonomía, flujo de personas, eficiencia energética y requisitos funcionales.`;
  
  // Mensaje para enviar a Claude
  const messages = [
    {
      role: "user",
      content: `Necesito optimizar el siguiente espacio:
      
      ID del espacio: ${spaceId}
      Uso actual: ${currentUsage}
      Requisitos: ${requirements}
      
      Por favor, proporciona una propuesta detallada de optimización.`
    }
  ];
  
  // Llamar a la API de Claude
  const optimization = await callClaudeAPI(messages, systemPrompt);
  
  // Enviar respuesta
  res.status(200).json({
    status: 'success',
    data: {
      spaceId,
      optimization
    }
  });
});

exports.detectAnomalies = catchAsync(async (req, res, next) => {
  const { buildingData, timeRange } = req.body;
  
  // Sistema de prompts para Claude
  const systemPrompt = `Eres un experto en análisis de sistemas de edificios y detección de anomalías.
  Analiza los datos proporcionados para identificar patrones anómalos, fallos potenciales o tendencias problemáticas.
  Proporciona una evaluación clara de los riesgos y recomendaciones para mitigarlos.`;
  
  // Mensaje para enviar a Claude
  const messages = [
    {
      role: "user",
      content: `Necesito detectar anomalías en los siguientes datos del edificio:
      
      Periodo de tiempo: ${timeRange}
      Datos del edificio: ${JSON.stringify(buildingData, null, 2)}
      
      Por favor, identifica posibles problemas o anomalías.`
    }
  ];
  
  // Llamar a la API de Claude
  const analysis = await callClaudeAPI(messages, systemPrompt);
  
  // Enviar respuesta
  res.status(200).json({
    status: 'success',
    data: {
      analysis
    }
  });
});

exports.queryAssistant = catchAsync(async (req, res, next) => {
  const { query, context = {}, history = [] } = req.body;
  
  // Sistema de prompts para Claude
  const systemPrompt = `Eres un asistente virtual especializado en facility management para una aplicación web con visualizador 3D de modelos BIM.
  Tu objetivo es ayudar a los gestores de instalaciones a resolver problemas, optimizar recursos y mejorar la eficiencia de la gestión de edificios.
  
  Responde de manera concisa y práctica, proporcionando información relevante y consejos útiles.
  Si te preguntan sobre elementos específicos del modelo, utiliza la información del contexto proporcionado.
  
  Áreas de especialización:
  - Mantenimiento predictivo y correctivo
  - Gestión de espacios y activos
  - Eficiencia energética
  - Cumplimiento normativo
  - Análisis de costos y presupuestos
  - Planificación de mantenimiento
  
  Si te solicitan información que no está disponible en el contexto, indícalo claramente y sugiere qué datos serían necesarios para proporcionar una respuesta más precisa.`;
  
  // Preparar el historial de mensajes para Claude
  const formattedHistory = history.map(msg => ({
    role: msg.role === 'assistant' ? 'assistant' : 'user',
    content: msg.content
  }));
  
  // Añadir la consulta actual
  const messages = [
    ...formattedHistory,
    { role: "user", content: query }
  ];
  
  // Si hay información de contexto relevante, añadirla al prompt del sistema
  let enhancedSystemPrompt = systemPrompt;
  if (context.selectedElement) {
    enhancedSystemPrompt += `\n\nElemento actualmente seleccionado:
    ID: ${context.selectedElement.id || 'No disponible'}
    Tipo: ${context.selectedElement.type || 'No disponible'}
    Nombre: ${context.selectedElement.name || 'No disponible'}
    Estado: ${context.selectedElement.state || 'No disponible'}`;
  }
  
  if (context.modelInfo) {
    enhancedSystemPrompt += `\n\nInformación del modelo actual:
    Nombre: ${context.modelInfo.name || 'No disponible'}
    Tipo: ${context.modelInfo.type || 'No disponible'}
    Número de elementos: ${context.modelInfo.elementCount || 'No disponible'}`;
  }
  
  // Llamar a la API de Claude
  const response = await callClaudeAPI(messages, enhancedSystemPrompt);
  
  // Enviar respuesta
  res.status(200).json({
    status: 'success',
    data: {
      response
    }
  });
});

exports.analyzeEnergy = catchAsync(async (req, res, next) => {
  const { buildingData, period } = req.body;
  
  // Sistema de prompts para Claude
  const systemPrompt = `Eres un experto en eficiencia energética y sostenibilidad en edificios.
  Analiza los datos proporcionados para evaluar el consumo energético y proporciona recomendaciones detalladas para mejorarlo.
  Considera aspectos como aislamiento, sistemas HVAC, iluminación, fuentes de energía renovable y hábitos de consumo.`;
  
  // Mensaje para enviar a Claude
  const messages = [
    {
      role: "user",
      content: `Necesito un análisis energético para el siguiente edificio:
      
      Periodo: ${period}
      Datos del edificio: ${JSON.stringify(buildingData, null, 2)}
      
      Por favor, evalúa el consumo energético y proporciona recomendaciones para mejorarlo.`
    }
  ];
  
  // Llamar a la API de Claude
  const analysis = await callClaudeAPI(messages, systemPrompt);
  
  // Enviar respuesta
  res.status(200).json({
    status: 'success',
    data: {
      analysis
    }
  });
});

// Nueva función para interpretar y ejecutar acciones del agente IA
exports.executeAgentAction = catchAsync(async (req, res, next) => {
  const { action, context } = req.body;
  
  if (!action) {
    return next(new AppError('Se requiere una acción para ejecutar', 400));
  }
  
  // Sistema de prompts para Claude
  const systemPrompt = `Eres un asistente especializado en interpretar acciones para un agente IA de facility management.
  Tu tarea es analizar la solicitud del usuario y determinar qué acción del API debería ejecutarse y con qué parámetros.
  
  Las acciones disponibles en el API son:
  - selectElement(id): Selecciona un elemento específico por ID
  - selectElementsByType(type): Selecciona todos los elementos de un tipo específico
  - selectElementsByProperty(property, value): Selecciona elementos con una propiedad específica
  - zoomToElement(id): Hace zoom a un elemento específico
  - resetView(): Restablece la vista al estado inicial
  - countElements(type?): Cuenta elementos, opcionalmente por tipo
  - analyzeElement(id): Analiza un elemento específico
  - findSpaces(criteria?): Encuentra espacios en el modelo
  - generateReport(type?): Genera un informe, opcionalmente de un tipo específico
  - highlightElements(type/ids): Destaca elementos por tipo o lista de IDs
  - isolateCategory(category): Aísla elementos de una categoría específica
  - createGeometry(params): Crea geometría 3D
  - createDiagram(type, data): Crea un diagrama visual
  
  Debes responder SOLO con un objeto JSON con las propiedades 'action' y 'parameters'.
  No incluyas ningún otro texto en tu respuesta.`;
  
  // Mensaje para enviar a Claude
  const messages = [
    {
      role: "user",
      content: `Interpreta esta solicitud de acción: "${action}"`
    }
  ];
  
  try {
    // Llamar a la API de Claude
    const interpretation = await callClaudeAPI(messages, systemPrompt);
    
    // Extraer objeto JSON de la respuesta
    let jsonResponse;
    try {
      // Intentar encontrar un objeto JSON en la respuesta
      const jsonStart = interpretation.indexOf('{');
      const jsonEnd = interpretation.lastIndexOf('}');
      
      if (jsonStart >= 0 && jsonEnd >= 0) {
        const jsonString = interpretation.substring(jsonStart, jsonEnd + 1);
        jsonResponse = JSON.parse(jsonString);
      } else {
        throw new Error('No se encontró un objeto JSON válido en la respuesta');
      }
    } catch (jsonError) {
      return next(new AppError(`Error al interpretar acción: ${jsonError.message}`, 400));
    }
    
    // Validar que la respuesta tenga el formato esperado
    if (!jsonResponse.action) {
      return next(new AppError('La interpretación no devolvió una acción válida', 400));
    }
    
    // Enviar la interpretación al cliente
    res.status(200).json({
      status: 'success',
      data: {
        action: jsonResponse.action,
        parameters: jsonResponse.parameters || {}
      }
    });
  } catch (error) {
    console.error('Error al interpretar acción:', error);
    return next(new AppError(`Error al interpretar acción: ${error.message}`, 500));
  }
});

// Nuevas funciones para integración BIM-MCP

/**
 * Consulta avanzada sobre el modelo BIM
 */
exports.queryBimModel = catchAsync(async (req, res, next) => {
  const { modelId, query, includeElements = false } = req.body;
  
  // 1. Obtener el modelo BIM y sus elementos
  const [model, elements, elementInfos] = await Promise.all([
    BimModel.findById(modelId),
    BimElement.find({ modelId }),
    BimElementInfo.find({ modelId })
  ]);
  
  if (!model) {
    return next(new AppError('Modelo no encontrado', 404));
  }
  
  // 2. Construir contexto estructurado para Claude
  const context = {
    model: {
      id: model._id,
      name: model.name,
      description: model.description,
      categories: model.categories,
      elementsCount: elements.length,
      mainTypes: [...new Set(elements.map(el => el.type))]
    },
    elements: elements.map(el => ({
      id: el.expressId,
      name: el.name,
      type: el.type,
      category: el.category,
      level: el.level,
      properties: el.properties
    })),
    elementInfos: elementInfos.map(info => ({
      elementId: info.localId,
      maintenanceStatus: info.maintenanceStatus,
      nextMaintenance: info.nextMaintenanceDate,
      specifications: info.specifications
    }))
  };
  
  // 3. Generar prompt con capacidad de acción
  const systemPrompt = `Eres un experto en BIM y gestión de instalaciones. Analiza modelos 3D y responde consultas técnicas.
  
  Contexto del Modelo:
  - Nombre: ${context.model.name}
  - Categorías: ${context.model.categories.join(', ')}
  - Tipos de elementos: ${context.model.mainTypes.join(', ')}
  - Total elementos: ${context.elements.length}
  
  Instrucciones:
  1. Responde consultas sobre el modelo BIM
  2. Usa formato [ID:123] para referenciar elementos
  3. Para acciones MCP usa: ACTION: tipo|parámetros
  4. Proporciona respuestas técnicas precisas`;
  
  const messages = [{
    role: "user",
    content: query
  }];
  
  // 4. Consultar a Claude
  const response = await callClaudeAPI(messages, systemPrompt);
  
  // 5. Procesar respuesta para acciones
  const elementMatches = response.match(/\[ID:(\d+)\]/g) || [];
  const elementIds = [...new Set(elementMatches.map(m => parseInt(m.replace('[ID:', '').replace(']', ''))))];
  
  const actions = [];
  if (response.includes('ACTION:')) {
    const actionParts = response.split('ACTION:')[1].split('\n')[0].trim();
    actions.push(...actionParts.split('|').map(a => a.trim()));
  }
  
  // 6. Preparar respuesta
  res.status(200).json({
    status: 'success',
    data: {
      answer: response,
      elements: includeElements ? context.elements.filter(el => elementIds.includes(el.id)) : undefined,
      actions
    }
  });
});

/**
 * Ejecuta una acción MCP interpretada por el agente IA
 */
exports.executeMcpAction = catchAsync(async (req, res, next) => {
  const { action, parameters, modelId } = req.body;
  
  if (!action) {
    return next(new AppError('Se requiere una acción para ejecutar', 400));
  }
  
  // Validar el modelo
  const model = await BimModel.findById(modelId);
  if (!model) {
    return next(new AppError('Modelo no encontrado', 404));
  }
  
  // Ejecutar acción según el tipo
  let result;
  try {
    switch (action) {
      case 'parameterChange':
        result = await axios.post(`${process.env.MCP_API_URL}/parameters`, {
          modelId,
          elementId: parameters.elementId,
          parameter: parameters.parameter,
          value: parameters.value
        });
        break;
        
      case 'geometryUpdate':
        result = await axios.patch(`${process.env.MCP_API_URL}/geometry`, {
          modelId,
          elementId: parameters.elementId,
          operations: parameters.operations
        });
        break;
        
      case 'validation':
        result = await axios.get(
          `${process.env.MCP_API_URL}/validate?modelId=${modelId}&type=${parameters.validationType}`
        );
        break;
        
      default:
        return next(new AppError('Tipo de acción no soportado', 400));
    }
    
    res.status(200).json({
      status: 'success',
      data: result.data
    });
  } catch (error) {
    console.error('Error al ejecutar acción MCP:', error);
    return next(new AppError(`Error al ejecutar acción: ${error.message}`, 500));
  }
});

/**
 * Análisis avanzado del modelo BIM
 */
exports.analyzeBimModel = catchAsync(async (req, res, next) => {
  const { modelId, analysisType } = req.body;
  
  const model = await BimModel.findById(modelId).populate('elements');
  if (!model) {
    return next(new AppError('Modelo no encontrado', 404));
  }
  
  const systemPrompt = `Eres un analista BIM experto. Realiza un análisis detallado del modelo.
  
  Tipos de análisis:
  - 'completeness': Verifica integridad del modelo
  - 'clashes': Detecta conflictos geométricos
  - 'standards': Verifica cumplimiento de estándares
  - 'performance': Evalúa rendimiento energético
  
  Proporciona:
  1. Hallazgos principales
  2. Problemas detectados
  3. Recomendaciones
  4. Prioridades de acción`;
  
  const messages = [{
    role: "user",
    content: `Realiza análisis de tipo "${analysisType}" para el modelo "${model.name}"`
  }];
  
  const analysis = await callClaudeAPI(messages, systemPrompt);
  
  res.status(200).json({
    status: 'success',
    data: {
      analysis,
      modelId,
      analysisType
    }
  });
});

/**
 * Genera reportes del modelo BIM
 */
exports.generateBimReport = catchAsync(async (req, res, next) => {
  const { modelId, reportType } = req.body;
  
  const [model, elements] = await Promise.all([
    BimModel.findById(modelId),
    BimElement.find({ modelId })
  ]);
  
  if (!model) {
    return next(new AppError('Modelo no encontrado', 404));
  }
  
  const systemPrompt = `Eres un generador de reportes BIM experto. Crea reportes técnicos detallados.
  
  Tipos de reporte:
  - 'element-count': Conteo por tipos de elementos
  - 'material-summary': Resumen de materiales
  - 'maintenance': Plan de mantenimiento
  - 'validation': Validación de estándares
  
  Formato:
  1. Resumen ejecutivo
  2. Datos principales
  3. Hallazgos
  4. Recomendaciones
  5. Anexos técnicos`;
  
  const context = {
    modelName: model.name,
    elementCount: elements.length,
    elementTypes: [...new Set(elements.map(el => el.type))],
    materials: [...new Set(elements.map(el => el.properties?.material).filter(Boolean))]
  };
  
  const messages = [{
    role: "user",
    content: `Genera reporte "${reportType}" para modelo ${model.name}.
    
    Datos del modelo:
    ${JSON.stringify(context, null, 2)}`
  }];
  
  const report = await callClaudeAPI(messages, systemPrompt);
  
  res.status(200).json({
    status: 'success',
    data: {
      report,
      modelId,
      reportType,
      generatedAt: new Date()
    }
  });
});

// Mantener al final para evitar sobrescritura
module.exports = exports;