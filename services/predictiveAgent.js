// predictiveAgent.js
const mongoose = require('mongoose');
const { default: Anthropic } = require('@anthropic-ai/sdk');
const BimElementInfo = require('./model/bimElementInfo');

class PredictiveAgent {
  constructor(config = {}) {
    // Permitir pasar la API key directamente o recuperarla de la petición
    this.apiKey = config.anthropicApiKey;
    // No inicializamos Anthropic aquí, lo haremos en cada petición para usar la API key correcta
    
    this.model = config.model || 'claude-3-7-sonnet-20250219'; // Usando la versión más reciente
    this.systemPrompt = `
      Eres un asistente especializado en mantenimiento predictivo y gestión de activos para instalaciones de edificios.
      Tu objetivo es analizar la información de los elementos BIM, especialmente equipos mecánicos, 
      climatización, sensores de temperatura, luminarias y dispositivos eléctricos para predecir fallos,
      recomendar mantenimientos preventivos y generar informes útiles.
      
      Tienes acceso a la base de datos MongoDB con información detallada sobre cada elemento, 
      incluyendo su historial de mantenimiento, especificaciones técnicas y documentos relacionados.
      
      Prioriza los elementos con estados de mantenimiento "overdue" o "upcoming" y aquellos 
      que han tenido fallos recurrentes. Identifica patrones en los fallos para sugerir
      acciones preventivas específicas.
    `;
  }

  // Método principal para procesar consultas
  async processQuery(query, contextData = {}, apiKey = null) {
    try {
      // Usar la API key proporcionada o la configurada en la inicialización
      const effectiveApiKey = apiKey || this.apiKey;
      
      if (!effectiveApiKey) {
        throw new Error('No se ha proporcionado la API key de Anthropic');
      }
      
      // Inicializar Anthropic con la API key efectiva
      const anthropic = new Anthropic({
        apiKey: effectiveApiKey
      });
      
      // 1. Recuperar el contexto relevante
      const context = await this.buildContext(contextData);
      
      // 2. Crear mensaje para Claude
      const response = await anthropic.messages.create({
        model: this.model,
        system: this.systemPrompt,
        messages: [
          {
            role: 'user',
            content: [
              {
                type: 'text',
                text: `
                  Contexto del sistema:
                  ${JSON.stringify(context, null, 2)}
                  
                  Consulta del usuario:
                  ${query}
                `
              }
            ]
          }
        ],
        temperature: 0.3, // Bajo para respuestas más precisas
        max_tokens: 4000
      });
      
      return response.content[0].text;
    } catch (error) {
      console.error('Error al procesar la consulta con Claude:', error);
      throw new Error('No pudimos procesar tu consulta. Por favor, inténtalo de nuevo.');
    }
  }

  // Construir el contexto relevante para Claude
  async buildContext(contextData) {
    const context = {
      elementosRelevantes: [],
      estadisticasMantenimiento: {},
      elementosRiesgo: []
    };
    
    try {
      // Si se proporcionó un elementoId específico
      if (contextData.elementUuid) {
        const elemento = await BimElementInfo.findOne({ elementUuid: contextData.elementUuid });
        if (elemento) context.elementosRelevantes.push(elemento);
      } 
      // Si se proporcionó un tipo de elemento
      else if (contextData.elementType) {
        const elementos = await BimElementInfo.find({ 
          elementType: contextData.elementType 
        }).limit(10);
        context.elementosRelevantes = elementos;
      }
      // Si se proporcionó una categoría
      else if (contextData.category) {
        const elementos = await BimElementInfo.find({ 
          category: contextData.category 
        }).limit(10);
        context.elementosRelevantes = elementos;
      }
      // Por defecto, buscar elementos con mantenimiento próximo o vencido
      else {
        // Elementos con mantenimiento vencido
        const elementosVencidos = await BimElementInfo.find({
          nextMaintenanceDate: { $lt: new Date() }
        }).limit(5);
        
        // Elementos con mantenimiento próximo (próximos 7 días)
        const fechaLimite = new Date();
        fechaLimite.setDate(fechaLimite.getDate() + 7);
        
        const elementosProximos = await BimElementInfo.find({
          nextMaintenanceDate: { 
            $gte: new Date(),
            $lte: fechaLimite
          }
        }).limit(5);
        
        context.elementosRelevantes = [...elementosVencidos, ...elementosProximos];
      }
      
      // Buscar elementos con historial de fallos recurrentes
      context.elementosRiesgo = await this.identificarElementosRiesgo();
      
      // Calcular estadísticas generales
      context.estadisticasMantenimiento = await this.calcularEstadisticasMantenimiento();
      
      return context;
    } catch (error) {
      console.error('Error al construir el contexto:', error);
      return { error: 'No se pudo construir el contexto completo' };
    }
  }
  
  // Identificar elementos con patrones de fallos recurrentes
  async identificarElementosRiesgo() {
    try {
      // Buscar elementos con más de 3 reparaciones en los últimos 6 meses
      const seisMesesAtras = new Date();
      seisMesesAtras.setMonth(seisMesesAtras.getMonth() - 6);
      
      const elementosConFallosRecurrentes = await BimElementInfo.aggregate([
        // Descomponer el array de history
        { $unwind: "$history" },
        // Filtrar solo reparaciones recientes
        { 
          $match: { 
            "history.action": "repair",
            "history.date": { $gte: seisMesesAtras }
          } 
        },
        // Agrupar por elemento y contar reparaciones
        { 
          $group: { 
            _id: "$elementUuid", 
            elementName: { $first: "$elementName" },
            elementType: { $first: "$elementType" },
            category: { $first: "$category" },
            repairCount: { $sum: 1 },
            repairHistory: { $push: "$history" }
          } 
        },
        // Filtrar solo los que tienen más de 3 reparaciones
        { $match: { repairCount: { $gt: 3 } } },
        // Ordenar por número de reparaciones (descendente)
        { $sort: { repairCount: -1 } },
        // Limitar a 5 resultados
        { $limit: 5 }
      ]);
      
      return elementosConFallosRecurrentes;
    } catch (error) {
      console.error('Error al identificar elementos de riesgo:', error);
      return [];
    }
  }
  
  // Calcular estadísticas generales de mantenimiento
  async calcularEstadisticasMantenimiento() {
    try {
      const hoy = new Date();
      
      // Contar elementos por estado de mantenimiento
      const estadosMantenimiento = await BimElementInfo.aggregate([
        {
          $project: {
            estado: {
              $cond: [
                { $eq: [{ $type: "$nextMaintenanceDate" }, "missing"] },
                "sinProgramar",
                {
                  $cond: [
                    { $lt: ["$nextMaintenanceDate", hoy] },
                    "vencido",
                    {
                      $cond: [
                        { 
                          $lte: [
                            { $divide: [
                              { $subtract: ["$nextMaintenanceDate", hoy] },
                              1000 * 60 * 60 * 24
                            ]},
                            7
                          ]
                        },
                        "proximo",
                        "programado"
                      ]
                    }
                  ]
                }
              ]
            },
            category: 1,
            elementType: 1
          }
        },
        {
          $group: {
            _id: "$estado",
            cantidad: { $sum: 1 }
          }
        }
      ]);
      
      // Estadísticas por categoría
      const estadisticasPorCategoria = await BimElementInfo.aggregate([
        {
          $group: {
            _id: "$category",
            cantidad: { $sum: 1 },
            equiposConMantenimientoVencido: {
              $sum: {
                $cond: [
                  { $lt: ["$nextMaintenanceDate", hoy] },
                  1,
                  0
                ]
              }
            }
          }
        }
      ]);
      
      return {
        estadosMantenimiento: estadosMantenimiento,
        estadisticasPorCategoria: estadisticasPorCategoria
      };
    } catch (error) {
      console.error('Error al calcular estadísticas:', error);
      return {};
    }
  }

  // Métodos especializados para diferentes tipos de consultas
  
  // Generar reporte de mantenimiento predictivo
  async generarReporteMantenimientoPredictivo(apiKey = null) {
    const contexto = await this.buildContext({});
    
    const query = `
      Genera un reporte detallado de mantenimiento predictivo para los equipos de climatización,
      sensores de temperatura, luminarias y dispositivos eléctricos. Basado en el historial
      de mantenimiento y reparaciones, identifica patrones y recomienda acciones preventivas
      específicas para cada tipo de equipo.
      
      Incluye:
      1. Resumen ejecutivo con estadísticas clave
      2. Lista priorizada de equipos que requieren atención inmediata
      3. Calendario recomendado para los próximos mantenimientos
      4. Análisis de causas raíz para equipos con fallos recurrentes
      5. Recomendaciones para optimizar la vida útil de los equipos
    `;
    
    return this.processQuery(query, contexto, apiKey);
  }
  
  // Analizar equipo específico
  async analizarEquipoEspecifico(elementUuid, apiKey = null) {
    return this.processQuery(
      `Analiza en detalle este equipo específico. Proporciona:
       1. Resumen del historial de mantenimiento
       2. Patrones identificados en fallos anteriores
       3. Predicción de posibles fallos futuros basada en el historial
       4. Recomendaciones específicas de mantenimiento
       5. Vida útil restante estimada`,
      { elementUuid },
      apiKey
    );
  }
  
  // Generar calendario de mantenimiento optimizado
  async generarCalendarioMantenimiento(periodo = 'trimestral', apiKey = null) {
    return this.processQuery(
      `Genera un calendario optimizado de mantenimiento ${periodo} que:
       1. Distribuya equitativamente las tareas para evitar sobrecarga
       2. Priorice equipos críticos y con historial de fallos
       3. Agrupe mantenimientos por ubicación para optimizar desplazamientos
       4. Considere la estacionalidad y uso de los equipos
       5. Sugiera recursos necesarios (personal, tiempo, materiales)`,
      {},
      apiKey
    );
  }
  
  // Analizar consumo energético
  async analizarConsumoEnergetico(apiKey = null) {
    return this.processQuery(
      `Analiza el consumo energético de los equipos eléctricos y de climatización.
       Identifica patrones inusuales que podrían indicar fallos o ineficiencias.
       Recomienda ajustes para optimizar el consumo energético y reducir costos.`,
      { category: 'HVAC' },
      apiKey
    );
  }
  
  // Recomendar mejoras de equipamiento
  async recomendarMejoras(apiKey = null) {
    return this.processQuery(
      `Basado en el historial de mantenimiento y fallos:
       1. Identifica equipos que deberían ser reemplazados pronto
       2. Sugiere alternativas más eficientes para los equipos problemáticos
       3. Recomienda tecnologías para mejorar el monitoreo y mantenimiento
       4. Propone mejoras en la configuración o uso de los equipos existentes`,
      {},
      apiKey
    );
  }
}

module.exports = PredictiveAgent;