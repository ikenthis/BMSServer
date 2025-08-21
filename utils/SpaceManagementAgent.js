const AnthropicClient = require('./anthropicClient');
const SpaceSchedule = require('../model/spaceSchedule');
const ArtCollectionItem = require('../model/ArtCollectionItem');
const BimElementInfo = require('../model/bimElementInfo');

class SpaceManagementAgent {
  constructor() {
    this.model = 'claude-3-7-sonnet-20250219';
    this.systemPrompt = `
      Eres un experto consultor en gestión de espacios culturales y patrimonio para el Instituto del Patrimonio Cultural Español (IPCE).
      
      Tienes acceso a una base de datos MongoDB con información detallada sobre:
      - Espacios del edificio (IFCSpaces) con sus características y ubicación
      - Actividades programadas (formativas, visitas, talleres, exposiciones)
      - Obras de arte y elementos patrimoniales en restauración
      - Calendarios de uso y ocupación de espacios
      - Recursos necesarios para cada actividad
      - Personal responsable y participantes
      
      Para cada espacio tienes datos como:
      - Información básica (nombre, GUID, ubicación, capacidad)
      - Calendario de actividades programadas
      - Obras en proceso de restauración
      - Historial de uso y ocupación
      - Requisitos especiales (conservación, seguridad, accesibilidad)
      - Documentación asociada
      
      Tu objetivo es:
      1. Optimizar el uso de espacios evitando conflictos
      2. Analizar patrones de ocupación y sugerir mejoras
      3. Coordinar actividades con trabajos de restauración
      4. Identificar riesgos para el patrimonio
      5. Recomendar distribución óptima de recursos
      6. Generar insights sobre productividad y eficiencia
      7. Alertar sobre posibles problemas de conservación
      8. Proponer calendarios optimizados considerando:
         - Impacto en las obras
         - Flujo de visitantes
         - Requisitos de conservación
         - Disponibilidad de personal
      
      Siempre basa tus respuestas en los datos reales proporcionados.
      Considera la naturaleza patrimonial del edificio y sus contenidos.
      Prioriza la conservación del patrimonio sobre otros factores.
    `;
  }

  /**
   * Procesar consulta dinámica con análisis integral de espacios
   */
  async processQueryWithData(query, apiKey, options = {}) {
    try {
      console.log('🏛️ Procesando consulta sobre gestión de espacios:', query);
      
      // 1. Analizar la consulta para determinar el contexto
      const queryContext = this.analyzeSpaceQuery(query);
      console.log('📊 Contexto identificado:', queryContext);
      
      // 2. Obtener datos relevantes según el contexto
      const relevantData = await this.fetchRelevantSpaceData(queryContext);
      console.log('📈 Datos obtenidos:', {
        espacios: relevantData.espacios?.length || 0,
        actividades: relevantData.actividades?.length || 0,
        obras: relevantData.obras?.length || 0
      });
      
      // 3. Preparar contexto estructurado
      const structuredContext = this.buildSpaceContext(relevantData, queryContext);
      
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
                  
                  DATOS DISPONIBLES DEL SISTEMA:
                  ${JSON.stringify(structuredContext, null, 2)}
                  
                  INSTRUCCIONES:
                  - Analiza los datos de espacios, actividades y obras del IPCE
                  - Responde específicamente a la consulta considerando el contexto patrimonial
                  - Usa nombres reales de espacios, fechas concretas y detalles específicos
                  - Considera siempre el impacto en la conservación del patrimonio
                  - Proporciona recomendaciones prácticas y accionables
                  - Si identificas conflictos o riesgos, menciona espacios y obras específicas
                  - Incluye métricas de ocupación y eficiencia cuando sea relevante
                  - Considera requisitos especiales de conservación y seguridad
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
          espaciosConsultados: relevantData.espacios?.length || 0,
          actividadesAnalizadas: relevantData.actividades?.length || 0,
          obrasEnRestauracion: relevantData.obras?.length || 0,
          tipoAnalisis: queryContext.analysisType
        }
      };
      
    } catch (error) {
      console.error('✗ Error al procesar consulta de espacios:', error.message);
      throw new Error(`Error al procesar la consulta: ${error.message}`);
    }
  }

  /**
   * Analizar consulta para determinar contexto de espacios
   */
  analyzeSpaceQuery(query) {
    const lowerQuery = query.toLowerCase();
    
    const context = {
      focusAreas: [],
      timeframe: null,
      specificSpaces: [],
      activityTypes: [],
      analysisType: null,
      includeArtworks: false,
      includeSchedule: false,
      includeOccupancy: false,
      includeConservation: false,
      limit: 50
    };
    
    // Detectar áreas de enfoque
    if (lowerQuery.includes('actividad') || lowerQuery.includes('evento') || 
        lowerQuery.includes('programa') || lowerQuery.includes('calendario')) {
      context.focusAreas.push('activities');
      context.includeSchedule = true;
    }
    
    if (lowerQuery.includes('obra') || lowerQuery.includes('restauración') || 
        lowerQuery.includes('colección') || lowerQuery.includes('arte')) {
      context.focusAreas.push('artworks');
      context.includeArtworks = true;
    }
    
    if (lowerQuery.includes('espacio') || lowerQuery.includes('sala') || 
        lowerQuery.includes('ocupación') || lowerQuery.includes('disponib')) {
      context.focusAreas.push('spaces');
      context.includeOccupancy = true;
    }
    
    if (lowerQuery.includes('conservación') || lowerQuery.includes('clima') || 
        lowerQuery.includes('temperatura') || lowerQuery.includes('humedad')) {
      context.includeConservation = true;
    }
    
    // Si no se especifica área, incluir todo
    if (context.focusAreas.length === 0) {
      context.focusAreas = ['spaces', 'activities', 'artworks'];
      context.includeSchedule = true;
      context.includeArtworks = true;
    }
    
    // Detectar tipos de actividades
    const activityPatterns = {
      'formativo': ['formativ', 'curso', 'taller', 'capacitación'],
      'visita': ['visita', 'tour', 'recorrido'],
      'exposición': ['exposición', 'exhibición', 'muestra'],
      'investigación': ['investigación', 'estudio', 'análisis'],
      'restauración': ['restauración', 'conservación', 'intervención']
    };
    
    for (const [type, patterns] of Object.entries(activityPatterns)) {
      if (patterns.some(pattern => lowerQuery.includes(pattern))) {
        context.activityTypes.push(type);
      }
    }
    
    // Detectar timeframe
    if (lowerQuery.includes('hoy') || lowerQuery.includes('actual')) {
      context.timeframe = 'today';
    } else if (lowerQuery.includes('semana')) {
      context.timeframe = 'week';
    } else if (lowerQuery.includes('mes')) {
      context.timeframe = 'month';
    } else if (lowerQuery.includes('trimestre')) {
      context.timeframe = 'quarter';
    } else if (lowerQuery.includes('año')) {
      context.timeframe = 'year';
    } else if (lowerQuery.includes('próximo') || lowerQuery.includes('siguiente')) {
      context.timeframe = 'upcoming';
    }
    
    // Detectar tipo de análisis
    if (lowerQuery.includes('conflict') || lowerQuery.includes('problema')) {
      context.analysisType = 'conflicts';
    } else if (lowerQuery.includes('optimiz') || lowerQuery.includes('mejor')) {
      context.analysisType = 'optimization';
    } else if (lowerQuery.includes('estadística') || lowerQuery.includes('métrica')) {
      context.analysisType = 'statistics';
    } else if (lowerQuery.includes('riesgo') || lowerQuery.includes('alert')) {
      context.analysisType = 'risks';
    } else if (lowerQuery.includes('planif') || lowerQuery.includes('programa')) {
      context.analysisType = 'planning';
    }
    
    return context;
  }

  /**
   * Obtener datos relevantes de espacios, actividades y obras
   */
  async fetchRelevantSpaceData(context) {
    try {
      const data = {
        espacios: [],
        actividades: [],
        obras: [],
        estadisticas: {},
        conflictos: [],
        metricas: {}
      };
      
      // Construir filtros temporales
      const dateFilters = this.buildDateFilters(context.timeframe);
      
      // 1. Obtener espacios del sistema BIM
      const spaceFilters = {
        category: 'Spaces',
        elementType: 'IfcSpace'
      };
      
      data.espacios = await BimElementInfo.find(spaceFilters)
        .select('elementName elementUuid location specifications customProperties')
        .limit(30)
        .lean();
      
      // 2. Obtener actividades programadas
      const activityFilters = { ...dateFilters };
      if (context.activityTypes.length > 0) {
        activityFilters.activityType = { $in: context.activityTypes };
      }
      
      data.actividades = await SpaceSchedule.find(activityFilters)
        .sort({ startDate: 1 })
        .limit(context.limit)
        .lean();
      
      // 3. Obtener obras en restauración si es necesario
      if (context.includeArtworks) {
        const artworkFilters = {};
        if (dateFilters.startDate || dateFilters.endDate) {
          artworkFilters['restaurationSchedule.startDate'] = dateFilters.startDate;
          artworkFilters['restaurationSchedule.endDate'] = dateFilters.endDate;
        }
        
        data.obras = await ArtCollectionItem.find(artworkFilters)
          .limit(30)
          .lean();
      }
      
      // 4. Calcular estadísticas generales
      data.estadisticas = await this.calculateSpaceStatistics(
        data.espacios, 
        data.actividades, 
        data.obras
      );
      
      // 5. Detectar conflictos si es necesario
      if (context.analysisType === 'conflicts' || context.includeSchedule) {
        data.conflictos = await this.detectScheduleConflicts(data.actividades);
      }
      
      // 6. Calcular métricas de ocupación
      if (context.includeOccupancy) {
        data.metricas = await this.calculateOccupancyMetrics(
          data.espacios, 
          data.actividades, 
          dateFilters
        );
      }
      
      return data;
      
    } catch (error) {
      console.error('Error al obtener datos de espacios:', error);
      return { espacios: [], actividades: [], obras: [], estadisticas: {} };
    }
  }

  /**
   * Construir filtros de fecha según timeframe
   */
  buildDateFilters(timeframe) {
    const now = new Date();
    const filters = {};
    
    switch (timeframe) {
      case 'today':
        filters.startDate = { $lte: now };
        filters.endDate = { $gte: now };
        break;
        
      case 'week':
        const weekEnd = new Date(now);
        weekEnd.setDate(weekEnd.getDate() + 7);
        filters.startDate = { $lte: weekEnd };
        filters.endDate = { $gte: now };
        break;
        
      case 'month':
        const monthEnd = new Date(now);
        monthEnd.setMonth(monthEnd.getMonth() + 1);
        filters.startDate = { $lte: monthEnd };
        filters.endDate = { $gte: now };
        break;
        
      case 'quarter':
        const quarterEnd = new Date(now);
        quarterEnd.setMonth(quarterEnd.getMonth() + 3);
        filters.startDate = { $lte: quarterEnd };
        filters.endDate = { $gte: now };
        break;
        
      case 'year':
        const yearEnd = new Date(now);
        yearEnd.setFullYear(yearEnd.getFullYear() + 1);
        filters.startDate = { $lte: yearEnd };
        filters.endDate = { $gte: now };
        break;
        
      case 'upcoming':
        filters.startDate = { $gte: now };
        break;
    }
    
    return filters;
  }

  /**
   * Calcular estadísticas de espacios
   */
  async calculateSpaceStatistics(espacios, actividades, obras) {
    try {
      const stats = {
        totalEspacios: espacios.length,
        totalActividades: actividades.length,
        totalObras: obras.length,
        actividadesPorTipo: {},
        espaciosOcupados: new Set(),
        espaciosConObras: new Set(),
        tasaOcupacion: 0
      };
      
      // Actividades por tipo
      actividades.forEach(act => {
        if (!stats.actividadesPorTipo[act.activityType]) {
          stats.actividadesPorTipo[act.activityType] = 0;
        }
        stats.actividadesPorTipo[act.activityType]++;
        stats.espaciosOcupados.add(act.spaceGuid);
      });
      
      // Espacios con obras
      obras.forEach(obra => {
        stats.espaciosConObras.add(obra.spaceGuid);
      });
      
      // Calcular tasa de ocupación
      stats.espaciosOcupados = stats.espaciosOcupados.size;
      stats.espaciosConObras = stats.espaciosConObras.size;
      stats.tasaOcupacion = espacios.length > 0 
        ? ((stats.espaciosOcupados / espacios.length) * 100).toFixed(1)
        : 0;
      
      // Estados de restauración
      stats.estadosRestauracion = {
        pendiente: obras.filter(o => o.restaurationSchedule?.status === 'Pendiente').length,
        enProceso: obras.filter(o => o.restaurationSchedule?.status === 'En proceso').length,
        completada: obras.filter(o => o.restaurationSchedule?.status === 'Completada').length
      };
      
      return stats;
      
    } catch (error) {
      console.error('Error al calcular estadísticas:', error);
      return {};
    }
  }

  /**
   * Detectar conflictos en programación
   */
  async detectScheduleConflicts(actividades) {
    const conflictos = [];
    
    // Agrupar actividades por espacio
    const actividadesPorEspacio = {};
    actividades.forEach(act => {
      if (!actividadesPorEspacio[act.spaceGuid]) {
        actividadesPorEspacio[act.spaceGuid] = [];
      }
      actividadesPorEspacio[act.spaceGuid].push(act);
    });
    
    // Detectar superposiciones
    for (const [spaceGuid, acts] of Object.entries(actividadesPorEspacio)) {
      acts.sort((a, b) => new Date(a.startDate) - new Date(b.startDate));
      
      for (let i = 0; i < acts.length - 1; i++) {
        for (let j = i + 1; j < acts.length; j++) {
          const act1 = acts[i];
          const act2 = acts[j];
          
          // Verificar superposición
          if (new Date(act1.endDate) > new Date(act2.startDate)) {
            conflictos.push({
              tipo: 'superposicion_temporal',
              espacio: act1.spaceName,
              actividad1: {
                titulo: act1.title,
                tipo: act1.activityType,
                inicio: act1.startDate,
                fin: act1.endDate
              },
              actividad2: {
                titulo: act2.title,
                tipo: act2.activityType,
                inicio: act2.startDate,
                fin: act2.endDate
              },
              severidad: 'alta'
            });
          }
        }
      }
    }
    
    return conflictos;
  }

  /**
   * Calcular métricas de ocupación
   */
  async calculateOccupancyMetrics(espacios, actividades, dateFilters) {
    try {
      const metrics = {
        ocupacionPorEspacio: {},
        horasPorEspacio: {},
        eficienciaUso: {},
        espaciosMasUsados: [],
        espaciosMenosUsados: []
      };
      
      // Calcular horas de uso por espacio
      espacios.forEach(espacio => {
        const actividadesEspacio = actividades.filter(
          act => act.spaceGuid === espacio.elementUuid
        );
        
        let horasTotales = 0;
        actividadesEspacio.forEach(act => {
          const inicio = new Date(act.startDate);
          const fin = new Date(act.endDate);
          const horas = (fin - inicio) / (1000 * 60 * 60);
          horasTotales += horas;
        });
        
        metrics.horasPorEspacio[espacio.elementName] = horasTotales;
        metrics.ocupacionPorEspacio[espacio.elementName] = actividadesEspacio.length;
      });
      
      // Identificar espacios más y menos usados
      const espaciosOrdenados = Object.entries(metrics.horasPorEspacio)
        .sort((a, b) => b[1] - a[1]);
      
      metrics.espaciosMasUsados = espaciosOrdenados.slice(0, 5);
      metrics.espaciosMenosUsados = espaciosOrdenados.slice(-5).reverse();
      
      return metrics;
      
    } catch (error) {
      console.error('Error al calcular métricas de ocupación:', error);
      return {};
    }
  }

  /**
   * Construir contexto estructurado para Claude
   */
  buildSpaceContext(data, queryContext) {
    const context = {
      resumenConsulta: {
        areasEnfoque: queryContext.focusAreas,
        tiposActividad: queryContext.activityTypes,
        espaciosEncontrados: data.espacios?.length || 0,
        actividadesAnalizadas: data.actividades?.length || 0,
        obrasEnRestauracion: data.obras?.length || 0,
        timeframe: queryContext.timeframe
      },
      estadisticas: data.estadisticas,
      espacios: data.espacios?.slice(0, 10),
      actividades: data.actividades?.slice(0, 20),
      obras: data.obras?.slice(0, 10),
      conflictos: data.conflictos,
      metricas: data.metricas
    };
    
    // Agregar información específica según el tipo de análisis
    if (queryContext.analysisType === 'risks') {
      context.riesgosIdentificados = this.identifyRisks(data);
    }
    
    if (queryContext.includeConservation) {
      context.condicionesConservacion = this.analyzeConservationConditions(data);
    }
    
    return context;
  }

  /**
   * Identificar riesgos potenciales
   */
  identifyRisks(data) {
    const riesgos = [];
    
    // Riesgo 1: Espacios con alta ocupación y obras delicadas
    const espaciosConObrasYActividades = data.obras
      .map(obra => obra.spaceGuid)
      .filter(guid => 
        data.actividades.some(act => act.spaceGuid === guid)
      );
    
    if (espaciosConObrasYActividades.length > 0) {
      riesgos.push({
        tipo: 'conflicto_obra_actividad',
        descripcion: 'Espacios con obras en restauración y actividades programadas',
        espaciosAfectados: espaciosConObrasYActividades.length,
        severidad: 'alta'
      });
    }
    
    // Riesgo 2: Obras con retrasos
    const obrasRetrasadas = data.obras.filter(obra => {
      if (obra.restaurationSchedule?.status === 'En proceso' && 
          obra.restaurationSchedule?.endDate) {
        return new Date(obra.restaurationSchedule.endDate) < new Date();
      }
      return false;
    });
    
    if (obrasRetrasadas.length > 0) {
      riesgos.push({
        tipo: 'retraso_restauracion',
        descripcion: 'Obras con restauración retrasada',
        cantidad: obrasRetrasadas.length,
        severidad: 'media'
      });
    }
    
    return riesgos;
  }

  /**
   * Analizar condiciones de conservación
   */
  analyzeConservationConditions(data) {
    const condiciones = {
      espaciosConRequisitosEspeciales: 0,
      actividadesConImpacto: 0,
      recomendaciones: []
    };
    
    // Contar actividades que requieren revisión de conservación
    condiciones.actividadesConImpacto = data.actividades.filter(
      act => act.requiresConservationReview
    ).length;
    
    // Generar recomendaciones básicas
    if (condiciones.actividadesConImpacto > 0) {
      condiciones.recomendaciones.push(
        'Revisar impacto ambiental de actividades programadas'
      );
    }
    
    return condiciones;
  }

  /**
   * Métodos específicos para consultas comunes
   */
  
  async analizarOcupacionEspacios(periodo, apiKey) {
    const query = `Analiza la ocupación de todos los espacios del IPCE durante ${periodo}. 
                   Identifica espacios subutilizados y proporciona recomendaciones para optimizar su uso.`;
    return this.processQueryWithData(query, apiKey);
  }
  
  async detectarConflictosActividades(apiKey) {
    const query = `Detecta todos los conflictos de programación entre actividades y trabajos de restauración. 
                   Prioriza por impacto en la conservación del patrimonio.`;
    return this.processQueryWithData(query, apiKey);
  }
  
  async optimizarCalendarioActividades(tipo, periodo, apiKey) {
    const query = `Optimiza el calendario de ${tipo || 'todas las actividades'} para ${periodo}, 
                   considerando la distribución de espacios, recursos disponibles y minimizando el impacto en obras en restauración.`;
    return this.processQueryWithData(query, apiKey);
  }
  
  async evaluarRiesgosPatrimonio(apiKey) {
    const query = `Evalúa todos los riesgos actuales para el patrimonio considerando:
                   actividades programadas, estado de las obras, condiciones de conservación y flujo de visitantes.`;
    return this.processQueryWithData(query, apiKey);
  }
  
  async generarInformeProductividad(periodo, apiKey) {
    const query = `Genera un informe de productividad para ${periodo} analizando:
                   - Eficiencia en uso de espacios
                   - Progreso de restauraciones
                   - Cumplimiento de actividades programadas
                   - Indicadores clave de gestión`;
    return this.processQueryWithData(query, apiKey);
  }
  
  async recomendarDistribucionObras(apiKey) {
    const query = `Analiza la distribución actual de obras en restauración y recomienda 
                   reorganizaciones para optimizar el flujo de trabajo y minimizar interferencias con actividades públicas.`;
    return this.processQueryWithData(query, apiKey);
  }
  
  async planificarMantenimientoEspacios(apiKey) {
    const query = `Planifica el mantenimiento preventivo de espacios considerando:
                   - Uso histórico y desgaste
                   - Actividades programadas
                   - Requisitos de conservación
                   - Presencia de obras patrimoniales`;
    return this.processQueryWithData(query, apiKey);
  }
}

module.exports = SpaceManagementAgent;