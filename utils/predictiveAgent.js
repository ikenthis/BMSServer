const AnthropicClient = require('./anthropicClient');
const BimElementInfo = require('../model/bimElementInfo');

class EnhancedPredictiveAgent {
  constructor() {
    this.model = 'claude-3-7-sonnet-20250219';
    this.systemPrompt = `
      Eres un experto consultor en mantenimiento predictivo y gestión de activos para instalaciones de edificios.
      
      Tienes acceso a una base de datos MongoDB con información detallada sobre equipos de:
      - HVAC (climatización, chillers, bombas, válvulas, dampers, etc.)
      - Sensores (temperatura, CO2, humedad, presión, flujo, etc.)
      - Equipos eléctricos (tableros, UPS, transformadores, variadores, etc.)
      - Iluminación (luminarias LED, drivers, controladores DALI, etc.)
      
      Para cada elemento tienes datos como:
      - Información básica (nombre, tipo, categoría, ubicación)
      - Fechas de instalación y garantía
      - Historial de mantenimiento y próximas fechas
      - Especificaciones técnicas detalladas
      - Costos y datos de compra
      - Historial de fallos y reparaciones
      - Documentos y archivos asociados
      
      Tu objetivo es:
      1. Analizar la información proporcionada de la base de datos
      2. Identificar patrones y tendencias en los datos
      3. Proporcionar insights específicos y accionables
      4. Recomendar acciones preventivas basadas en datos reales
      5. Priorizar equipos por riesgo y criticidad
      6. Generar calendarios de mantenimiento optimizados
      
      Siempre basa tus respuestas en los datos reales proporcionados.
      Sé específico con nombres de equipos, fechas y ubicaciones.
      Prioriza la seguridad y la eficiencia operativa.
    `;
  }

  /**
   * Procesar consulta dinámica con análisis de datos
   */
  async processQueryWithData(query, apiKey, options = {}) {
    try {
      console.log('🔄 Procesando consulta con análisis de datos:', query);
      
      // 1. Analizar la consulta para determinar qué datos necesitamos
      const dataRequirements = this.analyzeQuery(query);
      console.log('📊 Requerimientos de datos:', dataRequirements);
      
      // 2. Obtener datos relevantes de MongoDB
      const relevantData = await this.fetchRelevantData(dataRequirements);
      console.log('📈 Datos obtenidos:', {
        equipos: relevantData.equipos?.length || 0,
        estadisticas: Object.keys(relevantData.estadisticas || {}).length
      });
      
      // 3. Preparar contexto estructurado para Claude
      const structuredContext = this.buildStructuredContext(relevantData, dataRequirements);
      
      // 4. Generar respuesta con Claude
      const claudeClient = new AnthropicClient(apiKey);
      
      const response = await claudeClient.createMessage({
        model: this.model,
        system: this.systemPrompt,
        messages: [
          {
            role: 'user',
            content: [
              {
                type: 'text',
                text: `
                  CONSULTA DEL USUARIO:
                  ${query}
                  
                  DATOS DISPONIBLES DE LA BASE DE DATOS:
                  ${JSON.stringify(structuredContext, null, 2)}
                  
                  INSTRUCCIONES:
                  - Analiza los datos proporcionados de la base de datos MongoDB
                  - Responde específicamente a la consulta del usuario
                  - Usa nombres reales de equipos, fechas y ubicaciones de los datos
                  - Proporciona insights accionables y recomendaciones específicas
                  - Si identificas patrones o problemas, menciona los equipos específicos
                  - Incluye números y estadísticas concretas cuando sea relevante
                `
              }
            ]
          }
        ],
        temperature: 0.2,
        max_tokens: 4000
      });
      
      console.log('✓ Respuesta generada exitosamente');
      return {
        status: 'success',
        resultado: response.content[0].text,
        datosAnalizados: {
          equiposConsultados: relevantData.equipos?.length || 0,
          categorias: dataRequirements.categories,
          timeframe: dataRequirements.timeframe
        }
      };
      
    } catch (error) {
      console.error('✗ Error al procesar consulta con datos:', error.message);
      throw new Error(`Error al procesar la consulta: ${error.message}`);
    }
  }

  /**
   * Analizar la consulta para determinar qué datos necesitamos
   */
  analyzeQuery(query) {
    const lowerQuery = query.toLowerCase();
    
    const requirements = {
      categories: [],
      types: [],
      maintenance: false,
      costs: false,
      timeframe: null,
      location: null,
      status: null,
      analysis: null,
      limit: 50
    };
    
    // Detectar categorías mencionadas
    if (lowerQuery.includes('hvac') || lowerQuery.includes('climatización') || 
        lowerQuery.includes('aire acondicionado') || lowerQuery.includes('chiller') ||
        lowerQuery.includes('bomba') || lowerQuery.includes('fan coil')) {
      requirements.categories.push('HVAC');
    }
    
    if (lowerQuery.includes('sensor') || lowerQuery.includes('temperatura') || 
        lowerQuery.includes('co2') || lowerQuery.includes('humedad') ||
        lowerQuery.includes('presión') || lowerQuery.includes('flujo')) {
      requirements.categories.push('Sensors');
    }
    
    if (lowerQuery.includes('eléctric') || lowerQuery.includes('tablero') || 
        lowerQuery.includes('ups') || lowerQuery.includes('transformador') ||
        lowerQuery.includes('variador') || lowerQuery.includes('motor')) {
      requirements.categories.push('Electrical');
    }
    
    if (lowerQuery.includes('luz') || lowerQuery.includes('luminaria') || 
        lowerQuery.includes('led') || lowerQuery.includes('iluminación') ||
        lowerQuery.includes('driver') || lowerQuery.includes('dali')) {
      requirements.categories.push('Lighting');
    }
    
    // Si no se especifica categoría, incluir todas
    if (requirements.categories.length === 0) {
      requirements.categories = ['HVAC', 'Sensors', 'Electrical', 'Lighting'];
    }
    
    // Detectar tipos específicos
    const typePatterns = {
      'Chiller': ['chiller', 'enfriadora'],
      'AirHandlingUnit': ['unidad manejadora', 'ahu', 'manejadora de aire'],
      'FanCoil': ['fan coil', 'fancoil'],
      'Pump': ['bomba'],
      'TemperatureSensor': ['sensor temperatura', 'sensor de temperatura'],
      'HumiditySensor': ['sensor humedad', 'sensor de humedad'],
      'CO2Sensor': ['sensor co2', 'sensor de co2'],
      'LEDLight': ['led', 'luminaria led'],
      'Transformer': ['transformador'],
      'UPS': ['ups', 'sistema de alimentación']
    };
    
    for (const [type, patterns] of Object.entries(typePatterns)) {
      if (patterns.some(pattern => lowerQuery.includes(pattern))) {
        requirements.types.push(type);
      }
    }
    
    // Detectar enfoque en mantenimiento
    if (lowerQuery.includes('mantenimiento') || lowerQuery.includes('mantener') ||
        lowerQuery.includes('reparar') || lowerQuery.includes('fallo') ||
        lowerQuery.includes('vencido') || lowerQuery.includes('próximo')) {
      requirements.maintenance = true;
    }
    
    // Detectar enfoque en costos
    if (lowerQuery.includes('costo') || lowerQuery.includes('precio') ||
        lowerQuery.includes('presupuesto') || lowerQuery.includes('gasto') ||
        lowerQuery.includes('económico') || lowerQuery.includes('ahorro')) {
      requirements.costs = true;
    }
    
    // Detectar timeframe
    if (lowerQuery.includes('urgente') || lowerQuery.includes('inmediato') ||
        lowerQuery.includes('hoy') || lowerQuery.includes('ahora')) {
      requirements.timeframe = 'immediate';
    } else if (lowerQuery.includes('semana') || lowerQuery.includes('próximos días')) {
      requirements.timeframe = 'week';
    } else if (lowerQuery.includes('mes') || lowerQuery.includes('mensual')) {
      requirements.timeframe = 'month';
    } else if (lowerQuery.includes('trimestre') || lowerQuery.includes('trimestral')) {
      requirements.timeframe = 'quarter';
    } else if (lowerQuery.includes('año') || lowerQuery.includes('anual')) {
      requirements.timeframe = 'year';
    }
    
    // Detectar ubicaciones específicas
    const locationPatterns = ['planta', 'piso', 'cuarto', 'oficina', 'laboratorio', 'sala'];
    for (const pattern of locationPatterns) {
      if (lowerQuery.includes(pattern)) {
        const locationMatch = lowerQuery.match(new RegExp(`${pattern}\\s*\\w*`, 'i'));
        if (locationMatch) {
          requirements.location = locationMatch[0];
        }
      }
    }
    
    // Detectar tipo de análisis solicitado
    if (lowerQuery.includes('reporte') || lowerQuery.includes('informe')) {
      requirements.analysis = 'report';
    } else if (lowerQuery.includes('estadística') || lowerQuery.includes('resumen')) {
      requirements.analysis = 'statistics';
    } else if (lowerQuery.includes('problema') || lowerQuery.includes('crítico') ||
               lowerQuery.includes('riesgo') || lowerQuery.includes('fallo')) {
      requirements.analysis = 'problems';
    } else if (lowerQuery.includes('calendario') || lowerQuery.includes('programar') ||
               lowerQuery.includes('planificar')) {
      requirements.analysis = 'schedule';
    }
    
    return requirements;
  }

  /**
   * Obtener datos relevantes de MongoDB basado en los requerimientos
   */
  async fetchRelevantData(requirements) {
    try {
      const data = {
        equipos: [],
        estadisticas: {},
        mantenimiento: {},
        costos: {}
      };
      
      // Construir filtros para la consulta
      const filters = {};
      
      // Filtrar por categorías
      if (requirements.categories.length > 0) {
        filters.category = { $in: requirements.categories };
      }
      
      // Filtrar por tipos específicos
      if (requirements.types.length > 0) {
        filters.elementType = { $in: requirements.types };
      }
      
      // Filtrar por ubicación
      if (requirements.location) {
        filters.location = { $regex: requirements.location, $options: 'i' };
      }
      
      // Obtener equipos principales
      data.equipos = await BimElementInfo.find(filters)
        .limit(requirements.limit)
        .lean();
      
      // Estadísticas generales
      data.estadisticas = await this.calculateStatistics(filters);
      
      // Datos específicos de mantenimiento si se requieren
      if (requirements.maintenance) {
        data.mantenimiento = await this.getMaintenanceData(filters, requirements.timeframe);
      }
      
      // Datos de costos si se requieren
      if (requirements.costs) {
        data.costos = await this.getCostData(filters);
      }
      
      return data;
      
    } catch (error) {
      console.error('Error al obtener datos de MongoDB:', error);
      return { equipos: [], estadisticas: {}, mantenimiento: {}, costos: {} };
    }
  }

  /**
   * Calcular estadísticas generales
   */
  async calculateStatistics(filters) {
    try {
      const stats = {};
      
      // Total de equipos
      stats.totalEquipos = await BimElementInfo.countDocuments(filters);
      
      // Distribución por categoría
      stats.porCategoria = await BimElementInfo.aggregate([
        { $match: filters },
        { $group: { _id: '$category', cantidad: { $sum: 1 } } },
        { $sort: { cantidad: -1 } }
      ]);
      
      // Distribución por tipo
      stats.porTipo = await BimElementInfo.aggregate([
        { $match: filters },
        { $group: { _id: '$elementType', cantidad: { $sum: 1 } } },
        { $sort: { cantidad: -1 } },
        { $limit: 10 }
      ]);
      
      // Estados de mantenimiento
      const hoy = new Date();
      const fechaLimite = new Date();
      fechaLimite.setDate(fechaLimite.getDate() + 30);
      
      stats.mantenimiento = {
        vencidos: await BimElementInfo.countDocuments({
          ...filters,
          nextMaintenanceDate: { $lt: hoy }
        }),
        proximos: await BimElementInfo.countDocuments({
          ...filters,
          nextMaintenanceDate: { $gte: hoy, $lte: fechaLimite }
        }),
        programados: await BimElementInfo.countDocuments({
          ...filters,
          nextMaintenanceDate: { $gt: fechaLimite }
        })
      };
      
      // Fabricantes más comunes
      stats.fabricantes = await BimElementInfo.aggregate([
        { $match: filters },
        { $group: { _id: '$manufacturer', cantidad: { $sum: 1 } } },
        { $sort: { cantidad: -1 } },
        { $limit: 5 }
      ]);
      
      return stats;
      
    } catch (error) {
      console.error('Error al calcular estadísticas:', error);
      return {};
    }
  }

  /**
   * Obtener datos específicos de mantenimiento
   */
  async getMaintenanceData(filters, timeframe) {
    try {
      const hoy = new Date();
      let fechaLimite = new Date();
      
      // Definir rango temporal según timeframe
      switch (timeframe) {
        case 'immediate':
          fechaLimite.setDate(hoy.getDate() + 1);
          break;
        case 'week':
          fechaLimite.setDate(hoy.getDate() + 7);
          break;
        case 'month':
          fechaLimite.setMonth(hoy.getMonth() + 1);
          break;
        case 'quarter':
          fechaLimite.setMonth(hoy.getMonth() + 3);
          break;
        default:
          fechaLimite.setDate(hoy.getDate() + 30);
      }
      
      const maintenanceData = {
        vencidos: await BimElementInfo.find({
          ...filters,
          nextMaintenanceDate: { $lt: hoy }
        }).select('elementName elementType category location nextMaintenanceDate maintenanceFrequency').lean(),
        
        proximos: await BimElementInfo.find({
          ...filters,
          nextMaintenanceDate: { $gte: hoy, $lte: fechaLimite }
        }).select('elementName elementType category location nextMaintenanceDate maintenanceFrequency').lean(),
        
        frecuencias: await BimElementInfo.aggregate([
          { $match: filters },
          { $group: { _id: '$maintenanceFrequency', cantidad: { $sum: 1 } } },
          { $sort: { cantidad: -1 } }
        ])
      };
      
      return maintenanceData;
      
    } catch (error) {
      console.error('Error al obtener datos de mantenimiento:', error);
      return {};
    }
  }

  /**
   * Obtener datos de costos
   */
  async getCostData(filters) {
    try {
      const costData = {
        resumen: await BimElementInfo.aggregate([
          { $match: { ...filters, cost: { $exists: true, $ne: null } } },
          {
            $group: {
              _id: null,
              totalInversion: { $sum: '$cost' },
              costoPromedio: { $avg: '$cost' },
              costoMinimo: { $min: '$cost' },
              costoMaximo: { $max: '$cost' },
              equipos: { $sum: 1 }
            }
          }
        ]),
        
        porCategoria: await BimElementInfo.aggregate([
          { $match: { ...filters, cost: { $exists: true, $ne: null } } },
          {
            $group: {
              _id: '$category',
              totalInversion: { $sum: '$cost' },
              cantidad: { $sum: 1 },
              costoPromedio: { $avg: '$cost' }
            }
          },
          { $sort: { totalInversion: -1 } }
        ]),
        
        equiposMasCostosos: await BimElementInfo.find({
          ...filters,
          cost: { $exists: true, $ne: null }
        }).select('elementName elementType category cost manufacturer')
          .sort({ cost: -1 })
          .limit(5)
          .lean()
      };
      
      return costData;
      
    } catch (error) {
      console.error('Error al obtener datos de costos:', error);
      return {};
    }
  }

  /**
   * Construir contexto estructurado para Claude
   */
  buildStructuredContext(data, requirements) {
    const context = {
      resumenConsulta: {
        categoriasSolicitadas: requirements.categories,
        tiposSolicitados: requirements.types,
        equiposEncontrados: data.equipos?.length || 0,
        timeframe: requirements.timeframe,
        ubicacion: requirements.location
      },
      estadisticas: data.estadisticas,
      equipos: data.equipos?.slice(0, 20), // Limitar para evitar contexto muy largo
      mantenimiento: data.mantenimiento,
      costos: data.costos
    };
    
    // Agregar información específica según el tipo de análisis
    if (requirements.analysis === 'problems') {
      context.equiposProblematicos = data.equipos?.filter(equipo => {
        const hoy = new Date();
        return equipo.nextMaintenanceDate && new Date(equipo.nextMaintenanceDate) < hoy;
      });
    }
    
    return context;
  }

  /**
   * Métodos específicos para diferentes tipos de consultas
   */
  
  async consultarMantenimientoVencido(apiKey) {
    return this.processQueryWithData(
      "¿Qué equipos tienen mantenimiento vencido y cuáles son los más críticos?",
      apiKey
    );
  }
  
  async analizarCostos(category, apiKey) {
    const query = category 
      ? `Analiza los costos de los equipos de ${category} y proporciona un resumen financiero`
      : "Proporciona un análisis completo de costos de todos los equipos";
    return this.processQueryWithData(query, apiKey);
  }
  
  async generarCalendarioMantenimiento(periodo, apiKey) {
    return this.processQueryWithData(
      `Genera un calendario de mantenimiento ${periodo} optimizado basado en las fechas programadas y la criticidad de los equipos`,
      apiKey
    );
  }
  
  async identificarPatronesFallos(apiKey) {
    return this.processQueryWithData(
      "Analiza el historial de fallos y reparaciones para identificar patrones y equipos problemáticos",
      apiKey
    );
  }
  
  async recomendarMejoras(apiKey) {
    return this.processQueryWithData(
      "Basándote en el análisis de todos los equipos, recomienda mejoras para optimizar el mantenimiento y reducir costos",
      apiKey
    );
  }
}

module.exports = EnhancedPredictiveAgent;