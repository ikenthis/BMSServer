// utils/IoTPredictiveAgent.js
const AnthropicClient = require('./anthropicClient');
const SensorReading = require('../model/SensorReading');
const IoTSensor = require('../model/iotSensor');
const BimElementInfo = require('../model/bimElementInfo');

class IoTPredictiveAgent {
  constructor() {
    this.model = 'claude-3-5-sonnet-20241022';
    this.systemPrompt = `
      Eres un experto analista de datos IoT especializado en facility management y análisis predictivo de edificios inteligentes.
      
      Tu expertise incluye:
      - Análisis de patrones de temperatura, humedad, ocupación y otros sensores ambientales
      - Predicción de tendencias y anomalías en condiciones ambientales
      - Optimización energética y de confort en edificios
      - Detección temprana de problemas de mantenimiento
      - Análisis de uso de espacios y eficiencia operativa
      - Recomendaciones para facility management
      - Evaluación de riesgos ambientales
      
      Tienes acceso a datos en tiempo real de sensores IoT que incluyen:
      - Lecturas de temperatura y humedad por espacio
      - Datos de ocupación y patrones de uso
      - Histórico de valores y tendencias
      - Estados de calidad de las lecturas
      - Información contextual de espacios (ubicación, tipo, uso)
      - Alertas y anomalías detectadas
      
      Tu objetivo es proporcionar insights accionables para:
      1. Optimizar el confort y eficiencia energética
      2. Predecir y prevenir problemas de mantenimiento
      3. Identificar oportunidades de mejora operativa
      4. Detectar patrones de uso anómalos
      5. Recomendar ajustes en sistemas HVAC
      6. Evaluar calidad ambiental de espacios
      7. Generar reportes ejecutivos con KPIs clave
      
      Siempre basa tus análisis en datos reales y proporciona recomendaciones específicas y accionables.
      Considera el contexto del facility management y el impacto en costos operativos.
    `;
  }

  /**
   * Procesar consulta con análisis de datos IoT
   */
  async processIoTQuery(query, apiKey, options = {}) {
    try {
      console.log('🌡️ Procesando consulta de análisis IoT:', query);
      
      const queryContext = this.analyzeIoTQuery(query);
      console.log('📊 Contexto IoT identificado:', queryContext);
      
      const sensorData = await this.fetchRelevantIoTData(queryContext);
      console.log('📈 Datos de sensores obtenidos:', {
        sensores: sensorData.sensores?.length || 0,
        lecturas: sensorData.lecturas?.length || 0,
        espacios: sensorData.espacios?.length || 0
      });
      
      const structuredContext = this.buildIoTContext(sensorData, queryContext);
      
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
                  
                  DATOS DE SENSORES IoT:
                  ${JSON.stringify(structuredContext, null, 2)}
                  
                  INSTRUCCIONES:
                  - Analiza los datos de sensores para facility management
                  - Identifica patrones, tendencias y anomalías
                  - Proporciona insights predictivos basados en los datos históricos
                  - Genera recomendaciones específicas para optimización
                  - Incluye métricas clave y KPIs relevantes
                  - Considera el impacto en costos operativos y confort
                  - Si detectas problemas, especifica espacios y sensores afectados
                  - Proporciona cronogramas para acciones recomendadas
                `
              }
            ]
          }
        ],
        temperature: 0.1,
        max_tokens: 4000
      });
      
      console.log('✓ Análisis IoT generado exitosamente');
      return {
        status: 'success',
        analisis: response.content[0].text,
        datosAnalizados: {
          sensoresConsultados: sensorData.sensores?.length || 0,
          lecturasAnalizadas: sensorData.lecturas?.length || 0,
          espaciosAfectados: sensorData.espacios?.length || 0,
          periodoAnalisis: queryContext.timeframe,
          tipoAnalisis: queryContext.analysisType
        },
        metricas: sensorData.metricas || {},
        alertas: sensorData.alertas || []
      };
      
    } catch (error) {
      console.error('✗ Error en análisis IoT predictivo:', error.message);
      throw new Error(`Error en análisis IoT: ${error.message}`);
    }
  }

  /**
   * Analizar consulta para determinar contexto IoT
   */
  analyzeIoTQuery(query) {
    const lowerQuery = query.toLowerCase();
    
    const context = {
      sensorTypes: [],
      analysisType: null,
      timeframe: null,
      spaces: [],
      metrics: [],
      alertLevel: null,
      includeHistorical: false,
      includePredictions: false,
      includeAnomalies: false,
      limit: 100
    };
    
    // Detectar tipos de sensores
    if (lowerQuery.includes('temperatura') || lowerQuery.includes('temp')) {
      context.sensorTypes.push('temperature');
    }
    if (lowerQuery.includes('humedad') || lowerQuery.includes('humidity')) {
      context.sensorTypes.push('humidity');
    }
    if (lowerQuery.includes('ocupación') || lowerQuery.includes('occupancy') || lowerQuery.includes('personas')) {
      context.sensorTypes.push('occupancy');
    }
    if (lowerQuery.includes('aire') || lowerQuery.includes('calidad') || lowerQuery.includes('co2')) {
      context.sensorTypes.push('air_quality');
    }
    
    // Si no se especifica tipo, incluir todos
    if (context.sensorTypes.length === 0) {
      context.sensorTypes = ['temperature', 'occupancy'];
    }
    
    // Detectar tipo de análisis
    if (lowerQuery.includes('predict') || lowerQuery.includes('futuro') || lowerQuery.includes('tendencia')) {
      context.analysisType = 'predictive';
      context.includePredictions = true;
    } else if (lowerQuery.includes('anomal') || lowerQuery.includes('problema') || lowerQuery.includes('error')) {
      context.analysisType = 'anomaly_detection';
      context.includeAnomalies = true;
    } else if (lowerQuery.includes('optimiz') || lowerQuery.includes('eficiencia') || lowerQuery.includes('ahorro')) {
      context.analysisType = 'optimization';
    } else if (lowerQuery.includes('reporte') || lowerQuery.includes('informe') || lowerQuery.includes('resumen')) {
      context.analysisType = 'reporting';
    } else if (lowerQuery.includes('alerta') || lowerQuery.includes('crítico') || lowerQuery.includes('urgente')) {
      context.analysisType = 'alerts';
      context.includeAnomalies = true;
    } else if (lowerQuery.includes('manteni') || lowerQuery.includes('preventiv')) {
      context.analysisType = 'maintenance';
    }
    
    // Detectar timeframe
    if (lowerQuery.includes('tiempo real') || lowerQuery.includes('actual') || lowerQuery.includes('ahora')) {
      context.timeframe = 'realtime';
    } else if (lowerQuery.includes('hora') && !lowerQuery.includes('24')) {
      context.timeframe = 'last_hour';
    } else if (lowerQuery.includes('24') || lowerQuery.includes('día') || lowerQuery.includes('hoy')) {
      context.timeframe = 'last_24h';
    } else if (lowerQuery.includes('semana')) {
      context.timeframe = 'last_week';
    } else if (lowerQuery.includes('mes')) {
      context.timeframe = 'last_month';
    } else {
      context.timeframe = 'last_24h'; // default
    }
    
    // Detectar métricas específicas
    const metricPatterns = {
      'promedio': ['promedio', 'media', 'average'],
      'maximo': ['máximo', 'max', 'pico'],
      'minimo': ['mínimo', 'min'],
      'variacion': ['variación', 'cambio', 'fluctuación'],
      'estabilidad': ['estable', 'estabilidad', 'consistencia'],
      'eficiencia': ['eficiencia', 'rendimiento', 'performance']
    };
    
    for (const [metric, patterns] of Object.entries(metricPatterns)) {
      if (patterns.some(pattern => lowerQuery.includes(pattern))) {
        context.metrics.push(metric);
      }
    }
    
    // Incluir histórico si es necesario
    context.includeHistorical = lowerQuery.includes('históric') || 
                               lowerQuery.includes('comparar') || 
                               lowerQuery.includes('evolución');
    
    return context;
  }

  /**
   * Obtener datos relevantes de sensores IoT
   */
  async fetchRelevantIoTData(context) {
    try {
      const data = {
        sensores: [],
        lecturas: [],
        espacios: [],
        estadisticas: {},
        metricas: {},
        alertas: [],
        patrones: {}
      };
      
      const dateFilters = this.buildDateFilters(context.timeframe);
      
      // 1. Obtener sensores activos
      const sensorFilters = { isActive: true };
      if (context.sensorTypes.length > 0) {
        sensorFilters.type = { $in: context.sensorTypes };
      }
      
      data.sensores = await IoTSensor.find(sensorFilters)
        .limit(50)
        .lean();
      
      // 2. Obtener lecturas según timeframe
      const readingFilters = { ...dateFilters };
      if (data.sensores.length > 0) {
        readingFilters.sensorId = { 
          $in: data.sensores.map(s => s.sensorId) 
        };
      }
      
      data.lecturas = await SensorReading.find(readingFilters)
        .sort({ timestamp: -1 })
        .limit(context.limit * data.sensores.length)
        .lean();
      
      // 3. Obtener información de espacios
      const spaceGuids = [...new Set(data.sensores.map(s => s.location?.spaceGuid).filter(Boolean))];
      if (spaceGuids.length > 0) {
        data.espacios = await BimElementInfo.find({
          elementUuid: { $in: spaceGuids }
        }).lean();
      }
      
      // 4. Calcular estadísticas generales
      data.estadisticas = await this.calculateIoTStatistics(data.sensores, data.lecturas);
      
      // 5. Calcular métricas por sensor
      data.metricas = await this.calculateSensorMetrics(data.sensores, data.lecturas, context);
      
      // 6. Detectar alertas y anomalías
      if (context.includeAnomalies || context.analysisType === 'alerts') {
        data.alertas = await this.detectIoTAnomalies(data.lecturas);
      }
      
      // 7. Identificar patrones
      if (context.includePredictions || context.analysisType === 'predictive') {
        data.patrones = await this.identifyPatterns(data.lecturas, data.sensores);
      }
      
      return data;
      
    } catch (error) {
      console.error('Error obteniendo datos IoT:', error);
      return { sensores: [], lecturas: [], espacios: [] };
    }
  }

  /**
   * Construir filtros de fecha
   */
  buildDateFilters(timeframe) {
    const now = new Date();
    const filters = {};
    
    switch (timeframe) {
      case 'realtime':
        const fiveMinutesAgo = new Date(now.getTime() - 5 * 60 * 1000);
        filters.timestamp = { $gte: fiveMinutesAgo };
        break;
        
      case 'last_hour':
        const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);
        filters.timestamp = { $gte: oneHourAgo };
        break;
        
      case 'last_24h':
        const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
        filters.timestamp = { $gte: oneDayAgo };
        break;
        
      case 'last_week':
        const oneWeekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        filters.timestamp = { $gte: oneWeekAgo };
        break;
        
      case 'last_month':
        const oneMonthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
        filters.timestamp = { $gte: oneMonthAgo };
        break;
    }
    
    return filters;
  }

  /**
   * Calcular estadísticas generales IoT
   */
  async calculateIoTStatistics(sensores, lecturas) {
    try {
      const stats = {
        totalSensores: sensores.length,
        totalLecturas: lecturas.length,
        sensoresPorTipo: {},
        lecturasPorCalidad: {},
        espaciosMonitoreados: new Set(),
        promedioLecturasPorSensor: 0,
        ultimaActualizacion: null
      };
      
      // Agrupar sensores por tipo
      sensores.forEach(sensor => {
        if (!stats.sensoresPorTipo[sensor.type]) {
          stats.sensoresPorTipo[sensor.type] = 0;
        }
        stats.sensoresPorTipo[sensor.type]++;
        
        if (sensor.location?.spaceGuid) {
          stats.espaciosMonitoreados.add(sensor.location.spaceGuid);
        }
      });
      
      // Agrupar lecturas por calidad
      lecturas.forEach(lectura => {
        if (!stats.lecturasPorCalidad[lectura.quality]) {
          stats.lecturasPorCalidad[lectura.quality] = 0;
        }
        stats.lecturasPorCalidad[lectura.quality]++;
      });
      
      stats.espaciosMonitoreados = stats.espaciosMonitoreados.size;
      stats.promedioLecturasPorSensor = sensores.length > 0 ? 
        (lecturas.length / sensores.length).toFixed(1) : 0;
      
      if (lecturas.length > 0) {
        stats.ultimaActualizacion = Math.max(...lecturas.map(l => new Date(l.timestamp).getTime()));
        stats.ultimaActualizacion = new Date(stats.ultimaActualizacion);
      }
      
      return stats;
      
    } catch (error) {
      console.error('Error calculando estadísticas IoT:', error);
      return {};
    }
  }

  /**
   * Calcular métricas por sensor
   */
  async calculateSensorMetrics(sensores, lecturas, context) {
    try {
      const metrics = {};
      
      sensores.forEach(sensor => {
        const sensorReadings = lecturas.filter(l => l.sensorId === sensor.sensorId);
        
        if (sensorReadings.length === 0) {
          metrics[sensor.sensorId] = {
            nombre: sensor.name,
            tipo: sensor.type,
            estado: 'sin_datos',
            ultimaLectura: null
          };
          return;
        }
        
        const valores = sensorReadings.map(r => r.value);
        const tiempos = sensorReadings.map(r => new Date(r.timestamp).getTime());
        
        metrics[sensor.sensorId] = {
          nombre: sensor.name,
          tipo: sensor.type,
          espacio: sensor.location?.spaceName || 'No definido',
          estadisticas: {
            total: sensorReadings.length,
            promedio: (valores.reduce((a, b) => a + b, 0) / valores.length).toFixed(2),
            maximo: Math.max(...valores),
            minimo: Math.min(...valores),
            desviacion: this.calculateStandardDeviation(valores).toFixed(2)
          },
          calidad: {
            good: sensorReadings.filter(r => r.quality === 'good').length,
            warning: sensorReadings.filter(r => r.quality === 'warning').length,
            critical: sensorReadings.filter(r => r.quality === 'critical').length,
            error: sensorReadings.filter(r => r.quality === 'error').length
          },
          ultimaLectura: sensorReadings[0],
          tendencia: this.calculateTrend(valores, tiempos)
        };
      });
      
      return metrics;
      
    } catch (error) {
      console.error('Error calculando métricas por sensor:', error);
      return {};
    }
  }

  /**
   * Detectar anomalías IoT
   */
  async detectIoTAnomalies(lecturas) {
    try {
      const anomalies = [];
      
      // Agrupar por sensor
      const lecturasPorSensor = {};
      lecturas.forEach(lectura => {
        if (!lecturasPorSensor[lectura.sensorId]) {
          lecturasPorSensor[lectura.sensorId] = [];
        }
        lecturasPorSensor[lectura.sensorId].push(lectura);
      });
      
      // Detectar anomalías por sensor
      for (const [sensorId, readings] of Object.entries(lecturasPorSensor)) {
        const valores = readings.map(r => r.value);
        const promedio = valores.reduce((a, b) => a + b, 0) / valores.length;
        const desviacion = this.calculateStandardDeviation(valores);
        
        // Detectar valores atípicos (fuera de 2 desviaciones estándar)
        readings.forEach(reading => {
          const zScore = Math.abs((reading.value - promedio) / desviacion);
          
          if (zScore > 2) {
            anomalies.push({
              sensorId: reading.sensorId,
              sensorName: reading.sensorName,
              tipo: 'valor_atipico',
              valor: reading.value,
              valorEsperado: promedio.toFixed(2),
              desviacion: zScore.toFixed(2),
              timestamp: reading.timestamp,
              severidad: zScore > 3 ? 'alta' : 'media'
            });
          }
        });
        
        // Detectar lecturas de mala calidad
        const lecturasProblematicas = readings.filter(r => 
          r.quality === 'critical' || r.quality === 'error'
        );
        
        if (lecturasProblematicas.length > readings.length * 0.1) { // >10% problemáticas
          anomalies.push({
            sensorId,
            tipo: 'calidad_degradada',
            descripcion: `${lecturasProblematicas.length} de ${readings.length} lecturas con problemas de calidad`,
            severidad: 'alta'
          });
        }
      }
      
      return anomalies;
      
    } catch (error) {
      console.error('Error detectando anomalías:', error);
      return [];
    }
  }

  /**
   * Identificar patrones en los datos
   */
  async identifyPatterns(lecturas, sensores) {
    try {
      const patterns = {
        tendenciasPorTipo: {},
        patronesTemporales: {},
        correlaciones: [],
        predicciones: {}
      };
      
      // Agrupar por tipo de sensor
      const tiposSensor = [...new Set(sensores.map(s => s.type))];
      
      tiposSensor.forEach(tipo => {
        const sensoresTipo = sensores.filter(s => s.type === tipo);
        const lecturasTipo = lecturas.filter(l => 
          sensoresTipo.some(s => s.sensorId === l.sensorId)
        );
        
        if (lecturasTipo.length > 0) {
          const valores = lecturasTipo.map(l => l.value);
          const tiempos = lecturasTipo.map(l => new Date(l.timestamp).getTime());
          
          patterns.tendenciasPorTipo[tipo] = {
            tendencia: this.calculateTrend(valores, tiempos),
            volatilidad: this.calculateStandardDeviation(valores),
            lecturas: lecturasTipo.length
          };
        }
      });
      
      return patterns;
      
    } catch (error) {
      console.error('Error identificando patrones:', error);
      return {};
    }
  }

  /**
   * Construir contexto estructurado para Claude
   */
  buildIoTContext(data, queryContext) {
    return {
      resumenConsulta: {
        tiposSensor: queryContext.sensorTypes,
        tipoAnalisis: queryContext.analysisType,
        periodoTiempo: queryContext.timeframe,
        sensoresAnalizados: data.sensores?.length || 0,
        lecturasAnalizadas: data.lecturas?.length || 0
      },
      estadisticas: data.estadisticas,
      sensores: data.sensores?.slice(0, 20),
      lecturas: data.lecturas?.slice(0, 50),
      espacios: data.espacios,
      metricas: data.metricas,
      alertas: data.alertas,
      patrones: data.patrones
    };
  }

  /**
   * Utilidades matemáticas
   */
  calculateStandardDeviation(values) {
    if (values.length === 0) return 0;
    
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    const squaredDiffs = values.map(value => Math.pow(value - mean, 2));
    const avgSquaredDiff = squaredDiffs.reduce((a, b) => a + b, 0) / values.length;
    
    return Math.sqrt(avgSquaredDiff);
  }

  calculateTrend(values, timestamps) {
    if (values.length < 2) return 'insuficiente_data';
    
    // Calcular pendiente usando regresión lineal simple
    const n = values.length;
    const sumX = timestamps.reduce((a, b) => a + b, 0);
    const sumY = values.reduce((a, b) => a + b, 0);
    const sumXY = timestamps.reduce((acc, x, i) => acc + x * values[i], 0);
    const sumXX = timestamps.reduce((acc, x) => acc + x * x, 0);
    
    const slope = (n * sumXY - sumX * sumY) / (n * sumXX - sumX * sumX);
    
    if (Math.abs(slope) < 0.0001) return 'estable';
    return slope > 0 ? 'creciente' : 'decreciente';
  }

  /**
   * Métodos específicos para análisis comunes
   */
  
  async generarReporteAmbiental(periodo, apiKey) {
    const query = `Genera un reporte completo del estado ambiental del edificio durante ${periodo}. 
                   Incluye análisis de temperatura, humedad, ocupación y recomendaciones para optimización energética.`;
    return this.processIoTQuery(query, apiKey);
  }
  
  async detectarAnomalias(tipoSensor, apiKey) {
    const query = `Detecta anomalías y patrones inusuales en los sensores ${tipoSensor || 'de todos los tipos'}. 
                   Identifica problemas potenciales y recomienda acciones preventivas.`;
    return this.processIoTQuery(query, apiKey);
  }
  
  async analizarEficienciaEnergetica(apiKey) {
    const query = `Analiza la eficiencia energética del edificio basándose en datos de sensores. 
                   Identifica oportunidades de ahorro y optimización del sistema HVAC.`;
    return this.processIoTQuery(query, apiKey);
  }
  
  async generarPrediccionesMantenimiento(apiKey) {
    const query = `Basándote en los patrones históricos de sensores, predice necesidades de mantenimiento preventivo. 
                   Identifica equipos que podrían requerir atención en el futuro próximo.`;
    return this.processIoTQuery(query, apiKey);
  }
  
  async analizarConfortOcupantes(apiKey) {
    const query = `Evalúa las condiciones de confort para los ocupantes del edificio. 
                   Analiza temperatura, humedad y ocupación para recomendar mejoras en el ambiente interior.`;
    return this.processIoTQuery(query, apiKey);
  }
  
  async generarDashboardExecutivo(periodo, apiKey) {
    const query = `Genera un dashboard ejecutivo con KPIs clave del sistema IoT para ${periodo}. 
                   Incluye métricas de rendimiento, alertas críticas, tendencias y recomendaciones estratégicas.`;
    return this.processIoTQuery(query, apiKey);
  }
}

module.exports = IoTPredictiveAgent;