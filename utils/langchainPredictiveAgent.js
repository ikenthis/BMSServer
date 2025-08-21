// utils/langchainPredictiveAgent.js
const { ChatAnthropic } = require("@langchain/anthropic");
const { PromptTemplate } = require("@langchain/core/prompts");
const { RunnableSequence } = require("@langchain/core/runnables");
const { StructuredTool } = require("@langchain/core/tools");
const BimElementInfo = require('../model/bimElementInfo');
const ArtCollectionItem = require('../model/artCollectionItem');
const SpaceSchedule = require('../model/spaceSchedule');
const { z } = require("zod");
const mongoose = require('mongoose');

class LangchainPredictiveAgent {
  constructor(config = {}) {
    this.anthropicApiKey = config.anthropicApiKey;
    this.model = config.model || 'claude-3-7-sonnet-20250219';
    this.tools = this._defineTools();
  }

  _getClaudeModel() {
    if (!this.anthropicApiKey) {
      throw new Error('API key de Anthropic requerida');
    }
    
    return new ChatAnthropic({
      modelName: this.model,
      anthropicApiKey: this.anthropicApiKey,
      temperature: 0.3,
      maxTokens: 4000
    });
  }

  _defineTools() {
    return [
      // Herramienta para obtener información del elemento BIM por GUID
      new ElementInfoTool(),
      
      // Herramienta para obtener historial de mantenimiento por GUID
      new MaintenanceHistoryTool(),
      
      // Herramienta para obtener elementos con mantenimiento próximo
      new UpcomingMaintenanceTool(),
      
      // Herramienta para obtener elementos con mantenimiento vencido
      new OverdueMaintenanceTool(),
      
      // Herramienta para obtener estadísticas de mantenimiento
      new MaintenanceStatsTool(),
      
      // Herramienta para obtener elementos de alto riesgo (fallos recurrentes)
      new HighRiskElementsTool(),
      
      // Herramienta para obtener información de obras de arte en un espacio
      new ArtworksInSpaceTool(),
      
      // Herramienta para obtener programación de un espacio
      new SpaceScheduleTool()
    ];
  }

  async processQuery(query, contextData = {}) {
    try {
      // Inicializar el modelo de Claude
      const model = this._getClaudeModel();
      
      // Configurar el prompt del sistema
      const systemPrompt = `
        Eres un asistente especializado en mantenimiento predictivo y gestión de activos para instalaciones de edificios.
        Tu objetivo es analizar la información de los elementos BIM, especialmente equipos mecánicos, 
        climatización, sensores de temperatura, luminarias y dispositivos eléctricos para predecir fallos,
        recomendar mantenimientos preventivos y generar informes útiles.
        
        Tienes acceso a la base de datos MongoDB con información detallada sobre cada elemento, 
        incluyendo su historial de mantenimiento, especificaciones técnicas y documentos relacionados.
        
        Prioriza los elementos con estados de mantenimiento "overdue" o "upcoming" y aquellos 
        que han tenido fallos recurrentes. Identifica patrones en los fallos para sugerir
        acciones preventivas específicas.
        
        Usa las herramientas disponibles para obtener la información necesaria para responder a las consultas.
      `;
      
      // Configurar el agente con LangChain
      const agent = await this._initializeAgent(model, this.tools, systemPrompt);
      
      // Preparar los datos de contexto para la consulta
      const enhancedQuery = this._prepareQueryWithContext(query, contextData);
      
      // Ejecutar el agente
      const result = await agent.invoke({
        input: enhancedQuery
      });
      
      return result.output;
    } catch (error) {
      console.error('Error al procesar consulta con LangChain:', error);
      throw new Error(`Error al procesar la consulta: ${error.message}`);
    }
  }

  async _initializeAgent(llm, tools, systemPrompt) {
    // Importamos los módulos necesarios de LangChain dinámicamente
    // para evitar problemas de importación
    const { AgentExecutor } = require("@langchain/core/agents");
    const { createStructuredChatAgent } = require("langchain/agents/structured_chat");
    
    // Creamos el agente
    const agent = await createStructuredChatAgent({
      llm,
      tools,
      systemMessage: systemPrompt
    });
    
    // Creamos el ejecutor del agente
    return new AgentExecutor({
      agent,
      tools,
      verbose: process.env.NODE_ENV === 'development'
    });
  }

  _prepareQueryWithContext(query, contextData) {
    // Si hay un GUID de elemento en el contexto, lo incluimos en la consulta
    if (contextData.elementUuid) {
      return `[Contexto: Analizando el elemento con GUID ${contextData.elementUuid}] ${query}`;
    }
    
    // Si hay un GUID de espacio en el contexto, lo incluimos en la consulta
    if (contextData.spaceGuid) {
      return `[Contexto: Analizando el espacio con GUID ${contextData.spaceGuid}] ${query}`;
    }
    
    return query;
  }

  // Métodos específicos para diferentes tipos de análisis
  async generarReporteMantenimientoPredictivo() {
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
    
    return this.processQuery(query);
  }
  
  async analizarEquipoEspecifico(elementUuid) {
    const query = `
      Analiza en detalle este equipo específico. Proporciona:
      1. Resumen del historial de mantenimiento
      2. Patrones identificados en fallos anteriores
      3. Predicción de posibles fallos futuros basada en el historial
      4. Recomendaciones específicas de mantenimiento
      5. Vida útil restante estimada
    `;
    
    return this.processQuery(query, { elementUuid });
  }
  
  async generarCalendarioMantenimiento(periodo = 'trimestral') {
    const query = `
      Genera un calendario optimizado de mantenimiento ${periodo} que:
      1. Distribuya equitativamente las tareas para evitar sobrecarga
      2. Priorice equipos críticos y con historial de fallos
      3. Agrupe mantenimientos por ubicación para optimizar desplazamientos
      4. Considere la estacionalidad y uso de los equipos
      5. Sugiera recursos necesarios (personal, tiempo, materiales)
    `;
    
    return this.processQuery(query);
  }
  
  async analizarConsumoEnergetico() {
    const query = `
      Analiza el consumo energético de los equipos eléctricos y de climatización.
      Identifica patrones inusuales que podrían indicar fallos o ineficiencias.
      Recomienda ajustes para optimizar el consumo energético y reducir costos.
    `;
    
    return this.processQuery(query, { category: 'HVAC' });
  }
}

// Definición de la herramienta para obtener información del elemento BIM
class ElementInfoTool extends StructuredTool {
  constructor() {
    super();
    this.name = "get_element_info";
    this.description = "Obtiene información detallada de un elemento BIM específico usando su GUID";
    this.schema = z.object({
      elementUuid: z.string().describe("GUID único del elemento BIM")
    });
  }

  async _call({ elementUuid }) {
    try {
      const elemento = await BimElementInfo.findOne({ elementUuid });
      
      if (!elemento) {
        return JSON.stringify({ error: "Elemento no encontrado" });
      }
      
      return JSON.stringify(elemento.toObject());
    } catch (error) {
      console.error('Error al obtener información del elemento:', error);
      return JSON.stringify({ error: error.message });
    }
  }
}

// Herramienta para obtener historial de mantenimiento
class MaintenanceHistoryTool extends StructuredTool {
  constructor() {
    super();
    this.name = "get_maintenance_history";
    this.description = "Obtiene el historial de mantenimiento de un elemento BIM específico";
    this.schema = z.object({
      elementUuid: z.string().describe("GUID único del elemento BIM"),
      limit: z.number().optional().describe("Número máximo de registros a devolver")
    });
  }

  async _call({ elementUuid, limit = 10 }) {
    try {
      const elemento = await BimElementInfo.findOne({ elementUuid });
      
      if (!elemento || !elemento.history) {
        return JSON.stringify({ error: "Historial no encontrado" });
      }
      
      // Ordenar por fecha (más reciente primero) y limitar resultados
      const historialOrdenado = [...elemento.history]
        .sort((a, b) => new Date(b.date) - new Date(a.date))
        .slice(0, limit);
      
      return JSON.stringify({
        elementName: elemento.elementName,
        elementType: elemento.elementType,
        history: historialOrdenado
      });
    } catch (error) {
      console.error('Error al obtener historial de mantenimiento:', error);
      return JSON.stringify({ error: error.message });
    }
  }
}

// Herramienta para obtener elementos con mantenimiento próximo
class UpcomingMaintenanceTool extends StructuredTool {
  constructor() {
    super();
    this.name = "get_upcoming_maintenance";
    this.description = "Obtiene elementos con mantenimiento próximo (en los próximos días)";
    this.schema = z.object({
      days: z.number().optional().describe("Número de días a considerar"),
      limit: z.number().optional().describe("Número máximo de elementos a devolver")
    });
  }

  async _call({ days = 7, limit = 5 }) {
    try {
      const fechaActual = new Date();
      const fechaLimite = new Date();
      fechaLimite.setDate(fechaLimite.getDate() + days);
      
      const elementos = await BimElementInfo.find({
        nextMaintenanceDate: { 
          $gte: fechaActual,
          $lte: fechaLimite
        }
      }).limit(limit);
      
      return JSON.stringify({
        count: elementos.length,
        elements: elementos.map(el => ({
          elementUuid: el.elementUuid,
          elementName: el.elementName,
          elementType: el.elementType,
          category: el.category,
          nextMaintenanceDate: el.nextMaintenanceDate,
          daysUntilMaintenance: Math.ceil((new Date(el.nextMaintenanceDate) - fechaActual) / (1000 * 60 * 60 * 24))
        }))
      });
    } catch (error) {
      console.error('Error al obtener elementos con mantenimiento próximo:', error);
      return JSON.stringify({ error: error.message });
    }
  }
}

// Herramienta para obtener elementos con mantenimiento vencido
class OverdueMaintenanceTool extends StructuredTool {
  constructor() {
    super();
    this.name = "get_overdue_maintenance";
    this.description = "Obtiene elementos con mantenimiento vencido";
    this.schema = z.object({
      limit: z.number().optional().describe("Número máximo de elementos a devolver")
    });
  }

  async _call({ limit = 5 }) {
    try {
      const fechaActual = new Date();
      
      const elementos = await BimElementInfo.find({
        nextMaintenanceDate: { $lt: fechaActual }
      }).sort({ nextMaintenanceDate: 1 }).limit(limit);
      
      return JSON.stringify({
        count: elementos.length,
        elements: elementos.map(el => ({
          elementUuid: el.elementUuid,
          elementName: el.elementName,
          elementType: el.elementType,
          category: el.category,
          nextMaintenanceDate: el.nextMaintenanceDate,
          daysOverdue: Math.ceil((fechaActual - new Date(el.nextMaintenanceDate)) / (1000 * 60 * 60 * 24))
        }))
      });
    } catch (error) {
      console.error('Error al obtener elementos con mantenimiento vencido:', error);
      return JSON.stringify({ error: error.message });
    }
  }
}

// Herramienta para obtener estadísticas de mantenimiento
class MaintenanceStatsTool extends StructuredTool {
  constructor() {
    super();
    this.name = "get_maintenance_stats";
    this.description = "Obtiene estadísticas generales sobre el estado de mantenimiento de los elementos";
    this.schema = z.object({});
  }

  async _call() {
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
      
      return JSON.stringify({
        estadosMantenimiento: estadosMantenimiento,
        estadisticasPorCategoria: estadisticasPorCategoria
      });
    } catch (error) {
      console.error('Error al obtener estadísticas de mantenimiento:', error);
      return JSON.stringify({ error: error.message });
    }
  }
}

// Herramienta para obtener elementos de alto riesgo
class HighRiskElementsTool extends StructuredTool {
  constructor() {
    super();
    this.name = "get_high_risk_elements";
    this.description = "Obtiene elementos con patrones de fallos recurrentes (alto riesgo)";
    this.schema = z.object({
      months: z.number().optional().describe("Número de meses a considerar para el análisis"),
      minRepairs: z.number().optional().describe("Número mínimo de reparaciones para considerar un elemento de alto riesgo"),
      limit: z.number().optional().describe("Número máximo de elementos a devolver")
    });
  }

  async _call({ months = 6, minRepairs = 3, limit = 5 }) {
    try {
      // Periodo de análisis
      const fechaLimite = new Date();
      fechaLimite.setMonth(fechaLimite.getMonth() - months);
      
      const elementosRiesgo = await BimElementInfo.aggregate([
        // Descomponer el array de history
        { $unwind: "$history" },
        // Filtrar solo reparaciones recientes
        { 
          $match: { 
            "history.action": "repair",
            "history.date": { $gte: fechaLimite }
          } 
        },
        // Agrupar por elemento y contar reparaciones
        { 
          $group: { 
            _id: "$elementUuid", 
            elementName: { $first: "$elementName" },
            elementType: { $first: "$elementType" },
            category: { $first: "$category" },
            location: { $first: "$location" },
            repairCount: { $sum: 1 },
            repairHistory: { $push: "$history" }
          } 
        },
        // Filtrar por número mínimo de reparaciones
        { $match: { repairCount: { $gt: minRepairs } } },
        // Ordenar por número de reparaciones (descendente)
        { $sort: { repairCount: -1 } },
        // Limitar resultados
        { $limit: limit }
      ]);
      
      return JSON.stringify({
        count: elementosRiesgo.length,
        elements: elementosRiesgo
      });
    } catch (error) {
      console.error('Error al obtener elementos de alto riesgo:', error);
      return JSON.stringify({ error: error.message });
    }
  }
}

// Herramienta para obtener obras de arte en un espacio
class ArtworksInSpaceTool extends StructuredTool {
  constructor() {
    super();
    this.name = "get_artworks_in_space";
    this.description = "Obtiene las obras de arte ubicadas en un espacio específico";
    this.schema = z.object({
      spaceGuid: z.string().describe("GUID único del espacio"),
      limit: z.number().optional().describe("Número máximo de obras a devolver")
    });
  }

  async _call({ spaceGuid, limit = 10 }) {
    try {
      const artworks = await ArtCollectionItem.find({
        spaceGuid: spaceGuid
      }).limit(limit);
      
      return JSON.stringify({
        count: artworks.length,
        artworks: artworks.map(art => ({
          itemId: art.itemId,
          name: art.name,
          type: art.type,
          author: art.author,
          period: art.period,
          conservationState: {
            currentRating: art.conservationState?.currentState?.rating || 'No disponible',
            description: art.conservationState?.currentState?.description || 'No disponible'
          }
        }))
      });
    } catch (error) {
      console.error('Error al obtener obras de arte en el espacio:', error);
      return JSON.stringify({ error: error.message });
    }
  }
}

// Herramienta para obtener programación de un espacio
class SpaceScheduleTool extends StructuredTool {
  constructor() {
    super();
    this.name = "get_space_schedule";
    this.description = "Obtiene la programación de actividades para un espacio específico";
    this.schema = z.object({
      spaceGuid: z.string().describe("GUID único del espacio"),
      days: z.number().optional().describe("Número de días a partir de hoy para considerar")
    });
  }

  async _call({ spaceGuid, days = 30 }) {
    try {
      const fechaActual = new Date();
      const fechaLimite = new Date();
      fechaLimite.setDate(fechaLimite.getDate() + days);
      
      const actividades = await SpaceSchedule.find({
        spaceGuid: spaceGuid,
        startDate: { $gte: fechaActual, $lte: fechaLimite }
      }).sort({ startDate: 1 });
      
      return JSON.stringify({
        count: actividades.length,
        activities: actividades.map(act => ({
          scheduleId: act.scheduleId,
          title: act.title,
          activityType: act.activityType,
          startDate: act.startDate,
          endDate: act.endDate,
          status: act.status,
          requiresConservationReview: act.requiresConservationReview,
          conservationNotes: act.conservationNotes
        }))
      });
    } catch (error) {
      console.error('Error al obtener programación del espacio:', error);
      return JSON.stringify({ error: error.message });
    }
  }
}

module.exports = LangchainPredictiveAgent;