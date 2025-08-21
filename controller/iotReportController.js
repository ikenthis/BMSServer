// controller/iotReportController.js - VERSIÓN COMPLETA Y FINAL
const { getAnthropicApiKey } = require('../middlewares/anthropicMiddleware');
const IoTReportGenerator = require('../utils/ReportGenerator');
const IoTPredictiveAgent = require('../utils/IoTPredictiveAgent');
const SensorReading = require('../model/SensorReading');
const IoTSensor = require('../model/iotSensor');
const path = require('path');
const fs = require('fs').promises;

// Instancias de los generadores
const reportGenerator = new IoTReportGenerator();
const iotAgent = new IoTPredictiveAgent();

// ====== CONFIGURACIÓN DE LÍMITES DINÁMICOS POR PERÍODO ======
const READING_LIMITS = {
  'hora': {
    maxReadings: 500,        // Para 1 hora
    description: 'Última hora'
  },
  'dia': {
    maxReadings: 2000,       // Para 24 horas
    description: 'Últimas 24 horas'
  },
  'semana': {
    maxReadings: 5000,       // Para 7 días
    description: 'Últimos 7 días'
  },
  'mes': {
    maxReadings: 15000,      // Para 30 días
    description: 'Últimos 30 días'
  },
  'trimestre': {
    maxReadings: 25000,      // Para 90 días
    description: 'Últimos 90 días'
  }
};

// Helper functions mejorados
const handleError = (res, error, customMessage = null) => {
  console.error('❌ Error en controlador de reportes:', error);
  return res.status(500).json({
    status: 'error',
    message: customMessage || error.message || 'Error interno del servidor',
    details: process.env.NODE_ENV === 'development' ? error.stack : undefined,
    timestamp: new Date().toISOString()
  });
};

const sendSuccess = (res, data, message = null) => {
  return res.status(200).json({
    status: 'success',
    ...(message && { message }),
    ...data,
    timestamp: new Date().toISOString()
  });
};

const generateFullUrl = (req, path) => {
  const protocol = req.protocol || 'http';
  const host = req.get('host') || 'localhost:4000';
  return `${protocol}://${host}${path}`;
};

// ✅ FUNCIÓN AUXILIAR: CALCULAR FECHA DE INICIO
function calcularFechaInicio(periodo, ahora) {
  const fechaInicio = new Date(ahora);
  
  switch (periodo) {
    case 'hora':
      fechaInicio.setHours(ahora.getHours() - 1);
      break;
    case 'dia':
      fechaInicio.setDate(ahora.getDate() - 1);
      break;
    case 'semana':
      fechaInicio.setDate(ahora.getDate() - 7);
      break;
    case 'mes':
      fechaInicio.setMonth(ahora.getMonth() - 1);
      break;
    case 'trimestre':
      fechaInicio.setMonth(ahora.getMonth() - 3);
      break;
    default:
      fechaInicio.setDate(ahora.getDate() - 7);
  }
  
  return fechaInicio;
}

// ✅ FUNCIÓN AUXILIAR: OBTENER MUESTRA OPTIMIZADA
async function obtenerMuestraOptimizada(fechaInicio, fechaFin, limite) {
  try {
    // Estrategia de muestreo inteligente
    const totalEnRango = await SensorReading.countDocuments({
      timestamp: { $gte: fechaInicio, $lte: fechaFin }
    });
    
    if (totalEnRango <= limite) {
      // Si hay menos lecturas que el límite, obtener todas
      return await SensorReading.find({
        timestamp: { $gte: fechaInicio, $lte: fechaFin }
      }).sort({ timestamp: -1 }).lean();
    } else {
      // Muestreo estratificado: obtener lecturas distribuidas en el tiempo
      const intervalos = 10; // Dividir el período en 10 intervalos
      const lecturasPorIntervalo = Math.floor(limite / intervalos);
      const duracionIntervalo = (fechaFin - fechaInicio) / intervalos;
      
      const muestras = [];
      
      for (let i = 0; i < intervalos; i++) {
        const inicioIntervalo = new Date(fechaInicio.getTime() + (i * duracionIntervalo));
        const finIntervalo = new Date(fechaInicio.getTime() + ((i + 1) * duracionIntervalo));
        
        const lecturaIntervalo = await SensorReading.find({
          timestamp: { $gte: inicioIntervalo, $lt: finIntervalo }
        })
        .sort({ timestamp: -1 })
        .limit(lecturasPorIntervalo)
        .lean();
        
        muestras.push(...lecturaIntervalo);
      }
      
      // Ordenar por timestamp descendente
      return muestras.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
    }
  } catch (error) {
    console.error('❌ Error en muestreo optimizado:', error);
    // Fallback a consulta simple
    return await SensorReading.find({
      timestamp: { $gte: fechaInicio, $lte: fechaFin }
    }).sort({ timestamp: -1 }).limit(limite).lean();
  }
}

// ✅ FUNCIÓN AUXILIAR: CREAR DATOS SIN LECTURAS
function crearDatosSinLecturas(sensores, periodo, fechaInicio, fechaFin) {
  return {
    periodo,
    fechaInicio,
    fechaFin,
    sensores,
    lecturas: [],
    totalLecturasReales: 0,
    alertas: [],
    estadisticas: {
      totalSensores: sensores.length,
      totalLecturas: 0,
      espaciosMonitoreados: new Set(sensores.map(s => s.location?.spaceGuid).filter(Boolean)).size,
      sensoresPorTipo: sensores.reduce((acc, s) => {
        const tipo = s.type || s.sensorType || 'unknown';
        acc[tipo] = (acc[tipo] || 0) + 1;
        return acc;
      }, {}),
      lecturasPorCalidad: {},
      saludSistema: {
        sensoresActivos: sensores.filter(s => s.isActive !== false).length,
        lecturasRecientes: 0,
        alertasActivas: 0,
        porcentajeCalidadBuena: 0
      }
    },
    metricas: {},
    problemasDetectados: [{
      tipo: 'sin_datos',
      severidad: 'alta',
      descripcion: `No hay lecturas disponibles para el período: ${READING_LIMITS[periodo]?.description || periodo}`,
      recomendacion: 'Verificar conectividad de sensores y frecuencia de lecturas'
    }],
    metadatos: {
      limiteAplicado: 0,
      muestreoRealizado: false,
      porcentajeMuestreado: 0,
      consultaOptimizada: true,
      sinDatos: true
    },
    resumenEjecutivo: {
      sensoresOperativos: sensores.filter(s => s.isActive !== false).length,
      lecturasGeneradas: 0,
      lecturasMuestreadas: 0,
      calidadPromedio: 0,
      alertasActivas: 0,
      problemasDetectados: 1
    }
  };
}

// ✅ ESTADÍSTICAS COMPLETAS OPTIMIZADAS
async function calcularEstadisticasCompletas(sensores, lecturas, alertas, totalLecturas, periodo) {
  const sensoresPorTipo = sensores.reduce((acc, sensor) => {
    const tipo = sensor.type || sensor.sensorType || 'unknown';
    acc[tipo] = (acc[tipo] || 0) + 1;
    return acc;
  }, {});
  
  const lecturasPorCalidad = lecturas.reduce((acc, lectura) => {
    const calidad = lectura.quality || 'unknown';
    acc[calidad] = (acc[calidad] || 0) + 1;
    return acc;
  }, {});
  
  const espaciosMonitoreados = new Set();
  sensores.forEach(sensor => {
    if (sensor.location?.spaceGuid) {
      espaciosMonitoreados.add(sensor.location.spaceGuid);
    }
  });
  
  // Calcular lecturas recientes (última hora)
  const unaHoraAtras = new Date(Date.now() - 60 * 60 * 1000);
  const lecturasRecientes = await SensorReading.countDocuments({
    timestamp: { $gte: unaHoraAtras }
  });
  
  const porcentajeCalidadBuena = lecturas.length > 0 ? 
    ((lecturasPorCalidad.good || 0) / lecturas.length * 100) : 0;
  
  return {
    totalSensores: sensores.length,
    totalLecturas: totalLecturas, // Total real en BD
    lecturasMuestreadas: lecturas.length, // Muestra utilizada
    espaciosMonitoreados: espaciosMonitoreados.size,
    promedioLecturasPorSensor: sensores.length > 0 ? 
      (totalLecturas / sensores.length) : 0,
    ultimaActualizacion: lecturas.length > 0 ? 
      lecturas[0].timestamp : null,
    sensoresPorTipo,
    lecturasPorCalidad,
    periodo: READING_LIMITS[periodo]?.description || periodo,
    
    saludSistema: {
      sensoresActivos: sensores.filter(s => s.isActive !== false).length,
      lecturasRecientes,
      alertasActivas: alertas.length,
      porcentajeCalidadBuena: Number(porcentajeCalidadBuena.toFixed(1)),
      eficienciaRecoleccion: sensores.length > 0 ? 
        Number((lecturasRecientes / sensores.length).toFixed(1)) : 0
    }
  };
}

// ✅ MÉTRICAS POR SENSOR OPTIMIZADAS
function calcularMetricasPorSensor(sensores, lecturas) {
  const metricas = {};
  
  sensores.forEach(sensor => {
    const sensorId = sensor.sensorId || sensor._id.toString();
    const sensorLecturas = lecturas.filter(l => 
      l.sensorId === sensorId || l.sensorId === sensor.sensorId
    );
    
    if (sensorLecturas.length > 0) {
      const valores = sensorLecturas
        .map(l => l.value)
        .filter(v => typeof v === 'number' && !isNaN(v));
      
      if (valores.length > 0) {
        // Calcular estadísticas avanzadas
        const media = valores.reduce((a, b) => a + b, 0) / valores.length;
        const varianza = valores.reduce((acc, val) => acc + Math.pow(val - media, 2), 0) / valores.length;
        const desviacionEstandar = Math.sqrt(varianza);
        
        metricas[sensorId] = {
          sensor: {
            id: sensorId,
            nombre: sensor.name || sensor.sensorName || `Sensor ${sensorId}`,
            tipo: sensor.type || sensor.sensorType || 'unknown',
            ubicacion: sensor.location?.spaceName || 'No definida',
            isActive: sensor.isActive !== false
          },
          estadisticas: {
            total: sensorLecturas.length,
            promedio: Number(media.toFixed(2)),
            maximo: Math.max(...valores),
            minimo: Math.min(...valores),
            desviacionEstandar: Number(desviacionEstandar.toFixed(2)),
            rango: Math.max(...valores) - Math.min(...valores),
            ultimaLectura: sensorLecturas[0].timestamp,
            ultimoValor: sensorLecturas[0].value
          },
          calidad: {
            buenas: sensorLecturas.filter(l => l.quality === 'good').length,
            advertencias: sensorLecturas.filter(l => l.quality === 'warning').length,
            criticas: sensorLecturas.filter(l => l.quality === 'critical').length,
            errores: sensorLecturas.filter(l => l.quality === 'error').length,
            porcentajeBuenas: Number(((sensorLecturas.filter(l => l.quality === 'good').length / sensorLecturas.length) * 100).toFixed(1))
          },
          anomalias: sensorLecturas.filter(l => l.analysis?.isAnomaly).length,
          tendencia: calcularTendencia(sensorLecturas)
        };
      }
    }
  });
  
  return metricas;
}

// ✅ CALCULAR TENDENCIA DE SENSOR
function calcularTendencia(lecturas) {
  if (lecturas.length < 2) return 'insuficientes_datos';
  
  const valores = lecturas
    .filter(l => typeof l.value === 'number')
    .sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp))
    .map(l => l.value);
  
  if (valores.length < 2) return 'insuficientes_datos';
  
  const primeraMitad = valores.slice(0, Math.floor(valores.length / 2));
  const segundaMitad = valores.slice(Math.floor(valores.length / 2));
  
  const promedioPrimera = primeraMitad.reduce((a, b) => a + b, 0) / primeraMitad.length;
  const promedioSegunda = segundaMitad.reduce((a, b) => a + b, 0) / segundaMitad.length;
  
  const diferencia = promedioSegunda - promedioPrimera;
  const umbral = Math.abs(promedioPrimera) * 0.05; // 5% de umbral
  
  if (Math.abs(diferencia) < umbral) return 'estable';
  return diferencia > 0 ? 'creciente' : 'decreciente';
}

// ✅ DETECCIÓN INTELIGENTE DE PROBLEMAS
function detectarProblemasInteligentes(sensores, lecturas, alertas, estadisticas) {
  const problemas = [];
  
  // 1. Sensores sin lecturas
  const sensoresSinLecturas = sensores.filter(sensor => {
    const sensorId = sensor.sensorId || sensor._id.toString();
    return !lecturas.some(l => l.sensorId === sensorId || l.sensorId === sensor.sensorId);
  });
  
  if (sensoresSinLecturas.length > 0) {
    problemas.push({
      tipo: 'sensores_inactivos',
      severidad: 'alta',
      descripcion: `${sensoresSinLecturas.length} sensores sin lecturas en el período`,
      sensores: sensoresSinLecturas.map(s => s.sensorId || s._id.toString()),
      recomendacion: 'Verificar conectividad y configuración de sensores inactivos',
      impacto: 'Pérdida de monitoreo en áreas críticas'
    });
  }
  
  // 2. Calidad general baja del sistema
  if (estadisticas.saludSistema.porcentajeCalidadBuena < 80) {
    problemas.push({
      tipo: 'calidad_general_baja',
      severidad: estadisticas.saludSistema.porcentajeCalidadBuena < 60 ? 'alta' : 'media',
      descripcion: `Solo ${estadisticas.saludSistema.porcentajeCalidadBuena}% de las lecturas tienen buena calidad`,
      recomendacion: 'Revisar calibración de sensores y condiciones de instalación',
      impacto: 'Datos poco confiables para toma de decisiones'
    });
  }
  
  // 3. Pocas lecturas recientes
  if (estadisticas.saludSistema.eficienciaRecoleccion < 1) {
    problemas.push({
      tipo: 'baja_frecuencia_lecturas',
      severidad: 'media',
      descripcion: `Promedio de ${estadisticas.saludSistema.eficienciaRecoleccion} lecturas por sensor en la última hora`,
      recomendacion: 'Verificar configuración de frecuencia de muestreo',
      impacto: 'Monitoreo menos preciso del sistema'
    });
  }
  
  // 4. Muchas alertas activas
  if (alertas.length > estadisticas.totalSensores * 0.1) {
    problemas.push({
      tipo: 'muchas_alertas',
      severidad: 'alta',
      descripcion: `${alertas.length} alertas activas en el sistema`,
      recomendacion: 'Revisar y atender alertas pendientes por prioridad',
      impacto: 'Posibles problemas operativos no resueltos'
    });
  }
  
  return problemas;
}

// ====== FUNCIÓN PRINCIPAL: OBTENER DATOS OPTIMIZADA ======
async function obtenerDatosParaReporte(periodo, tipo) {
  try {
    console.log(`🔍 Iniciando consulta optimizada para período: ${periodo}, tipo: ${tipo}`);
    
    const ahora = new Date();
    const fechaInicio = calcularFechaInicio(periodo, ahora);
    const limiteConfig = READING_LIMITS[periodo] || READING_LIMITS['semana'];
    
    console.log(`📅 Rango temporal: ${fechaInicio.toISOString()} - ${ahora.toISOString()}`);
    console.log(`⚙️ Límite de lecturas: ${limiteConfig.maxReadings} (${limiteConfig.description})`);
    
    // ✅ CONSULTAS PARALELAS OPTIMIZADAS
    const [sensores, totalLecturas, lecturasMuestra, alertas] = await Promise.all([
      // 1. Obtener sensores activos
      IoTSensor.find({ 
        $or: [
          { isActive: true },
          { isActive: { $exists: false } }
        ]
      }).lean(),
      
      // 2. Contar total de lecturas en el período (para estadísticas)
      SensorReading.countDocuments({
        timestamp: { $gte: fechaInicio, $lte: ahora }
      }),
      
      // 3. Obtener muestra representativa de lecturas (CON LÍMITE DINÁMICO)
      obtenerMuestraOptimizada(fechaInicio, ahora, limiteConfig.maxReadings),
      
      // 4. Obtener alertas y problemas
      SensorReading.find({
        $or: [
          { quality: { $in: ['warning', 'critical', 'error'] } },
          { 'analysis.isAnomaly': true }
        ],
        timestamp: { $gte: fechaInicio, $lte: ahora }
      }).limit(1000).lean() // Límite razonable para alertas
    ]);
    
    console.log('📊 Resultados de consultas optimizadas:', {
      sensoresEncontrados: sensores.length,
      totalLecturasEnPeriodo: totalLecturas,
      lecturasMuestreadas: lecturasMuestra.length,
      alertasEncontradas: alertas.length,
      porcentajeMuestreado: totalLecturas > 0 ? 
        ((lecturasMuestra.length / totalLecturas) * 100).toFixed(1) + '%' : '0%'
    });
    
    // ✅ VALIDACIONES INTELIGENTES
    if (sensores.length === 0) {
      throw new Error('No hay sensores configurados en el sistema IoT');
    }
    
    if (totalLecturas === 0) {
      console.warn(`⚠️ Sin lecturas para ${periodo} - generando reporte informativo`);
      return crearDatosSinLecturas(sensores, periodo, fechaInicio, ahora);
    }
    
    // ✅ PROCESAR ANÁLISIS COMPLETO
    const estadisticas = await calcularEstadisticasCompletas(
      sensores, 
      lecturasMuestra, 
      alertas, 
      totalLecturas,
      periodo
    );
    
    const metricas = calcularMetricasPorSensor(sensores, lecturasMuestra);
    const problemasDetectados = detectarProblemasInteligentes(sensores, lecturasMuestra, alertas, estadisticas);
    
    const resultado = {
      periodo,
      fechaInicio,
      fechaFin: ahora,
      sensores,
      lecturas: lecturasMuestra, // Muestra optimizada
      totalLecturasReales: totalLecturas, // Total real en BD
      alertas,
      estadisticas,
      metricas,
      problemasDetectados,
      metadatos: {
        limiteAplicado: limiteConfig.maxReadings,
        muestreoRealizado: lecturasMuestra.length < totalLecturas,
        porcentajeMuestreado: totalLecturas > 0 ? 
          ((lecturasMuestra.length / totalLecturas) * 100).toFixed(1) : 0,
        consultaOptimizada: true
      },
      resumenEjecutivo: {
        sensoresOperativos: estadisticas.saludSistema?.sensoresActivos || 0,
        lecturasGeneradas: totalLecturas,
        lecturasMuestreadas: lecturasMuestra.length,
        calidadPromedio: estadisticas.saludSistema?.porcentajeCalidadBuena || 0,
        alertasActivas: alertas.length,
        problemasDetectados: problemasDetectados.length,
        periodoAnalizado: limiteConfig.description
      }
    };
    
    console.log('✅ Análisis completado:', {
      sensoresAnalizados: Object.keys(metricas).length,
      problemasDetectados: problemasDetectados.length,
      calidadPromedio: `${estadisticas.saludSistema?.porcentajeCalidadBuena || 0}%`,
      eficienciaMuestreo: `${resultado.metadatos.porcentajeMuestreado}%`
    });
    
    return resultado;
    
  } catch (error) {
    console.error('❌ Error en obtenerDatosParaReporte:', error);
    throw new Error(`Error consultando base de datos: ${error.message}`);
  }
}

// Función auxiliar para determinar estado del sistema
function determinarEstadoSistema(sensoresActivos, lecturasRecientes, alertas) {
  if (sensoresActivos === 0) return 'sin_sensores';
  if (lecturasRecientes === 0) return 'sin_datos';
  if (alertas > sensoresActivos * 0.2) return 'problemas';
  if (lecturasRecientes < sensoresActivos * 0.5) return 'degradado';
  return 'normal';
}

// ====== CONTROLADORES PRINCIPALES ======

// Test del sistema
exports.test = (req, res) => {
  try {
    const apiKey = getAnthropicApiKey(req);
    
    return sendSuccess(res, {
      message: 'Sistema de Reportes IoT funcionando correctamente',
      apiKeyConfigured: !!apiKey,
      simulationMode: req.simulationMode || false,
      hasValidApiKey: req.hasValidApiKey || false,
      readingLimits: READING_LIMITS,
      availableReports: [
        'ejecutivo', 'ambiental', 'mantenimiento', 
        'eficiencia', 'anomalias', 'confort'
      ],
      features: [
        'Consultas optimizadas con límites dinámicos',
        'Análisis con IA integrado (si hay API key)',
        'Gráficos interactivos con Chart.js',
        'Exportación y descarga de reportes',
        'Templates profesionales responsivos',
        'Detección automática de problemas',
        'Modo simulación disponible'
      ]
    });
  } catch (error) {
    return handleError(res, error);
  }
};

// Generar reporte individual
exports.generarReporte = async (req, res) => {
  try {
    const { tipo = 'ejecutivo', periodo = 'semana' } = req.query;
    const apiKey = getAnthropicApiKey(req);
    const hasValidApiKey = req.hasValidApiKey || false;
    
    console.log(`📊 Iniciando generación de reporte ${tipo} para ${periodo}...`);
    console.log(`🔑 Modo IA habilitado: ${hasValidApiKey}`);
    
    // Obtener datos optimizados
    const data = await obtenerDatosParaReporte(periodo, tipo);
    
    if (!data.sensores || data.sensores.length === 0) {
      return res.status(400).json({
        status: 'error',
        message: 'No hay sensores configurados en el sistema',
        details: 'Configure sensores IoT antes de generar reportes',
        timestamp: new Date().toISOString()
      });
    }
    
    // Generar reporte según disponibilidad de IA
    let reportResult;
    
    if (hasValidApiKey && apiKey) {
      console.log('🤖 Generando reporte con análisis IA completo...');
      try {
        reportResult = await reportGenerator.generateComprehensiveReport(data, tipo, apiKey);
      } catch (iaError) {
        console.error('❌ Error en análisis IA, fallback a modo básico:', iaError.message);
        reportResult = await reportGenerator.generateBasicReport(data, tipo);
      }
    } else {
      console.log('📊 Generando reporte básico (sin IA)...');
      reportResult = await reportGenerator.generateBasicReport(data, tipo);
    }
    
    return sendSuccess(res, {
      reporte: reportResult,
      downloadUrl: generateFullUrl(req, `/api/iot-reports/download/${reportResult.fileName}`),
      previewUrl: generateFullUrl(req, `/api/iot-reports/preview/${reportResult.fileName}`),
      dataAnalyzed: {
        sensoresAnalizados: data.sensores.length,
        lecturasAnalizadas: data.lecturas.length,
        totalLecturasReales: data.totalLecturasReales,
        alertasEncontradas: data.alertas.length,
        periodo: data.periodo,
        modoIA: hasValidApiKey,
        fechaInicio: data.fechaInicio,
        fechaFin: data.fechaFin,
        optimizaciones: data.metadatos
      },
      message: `Reporte ${tipo} generado con ${data.totalLecturasReales} lecturas (${data.lecturas.length} analizadas)`
    });
    
  } catch (error) {
    console.error('❌ Error completo en generación de reporte:', error);
    return handleError(res, error, 'Error al generar reporte IoT');
  }
};

// Generar suite completa
exports.generarReporteCompleto = async (req, res) => {
  try {
    const { periodo = 'semana' } = req.query;
    const apiKey = getAnthropicApiKey(req);
    const hasValidApiKey = req.hasValidApiKey || false;
    
    console.log(`🚀 Generando suite completa para ${periodo}...`);
    
    const tiposReporte = ['ejecutivo', 'ambiental', 'mantenimiento', 'eficiencia'];
    const reportes = [];
    
    // Obtener datos una sola vez para eficiencia
    const data = await obtenerDatosParaReporte(periodo, 'completo');
    
    if (!data.sensores || data.sensores.length === 0) {
      return res.status(400).json({
        status: 'error',
        message: 'No hay sensores configurados para generar la suite de reportes',
        timestamp: new Date().toISOString()
      });
    }
    
    // Generar cada tipo de reporte
    for (const tipo of tiposReporte) {
      try {
        let reportResult;
        
        if (hasValidApiKey && apiKey) {
          try {
            reportResult = await reportGenerator.generateComprehensiveReport(data, tipo, apiKey);
          } catch (iaError) {
            console.error(`❌ Error IA para reporte ${tipo}, usando modo básico`);
            reportResult = await reportGenerator.generateBasicReport(data, tipo);
          }
        } else {
          reportResult = await reportGenerator.generateBasicReport(data, tipo);
        }
        
        reportes.push({
          tipo,
          success: true,
          ...reportResult,
          downloadUrl: generateFullUrl(req, `/api/iot-reports/download/${reportResult.fileName}`),
          previewUrl: generateFullUrl(req, `/api/iot-reports/preview/${reportResult.fileName}`)
        });
        
        console.log(`✅ Reporte ${tipo} completado`);
        
      } catch (error) {
        console.error(`❌ Error generando reporte ${tipo}:`, error);
        reportes.push({
          tipo,
          success: false,
          error: error.message
        });
      }
    }
    
    return sendSuccess(res, {
      reportes,
      totalGenerados: reportes.filter(r => r.success).length,
      totalSolicitados: tiposReporte.length,
      dataAnalyzed: {
        sensoresAnalizados: data.sensores.length,
        lecturasAnalizadas: data.lecturas.length,
        totalLecturasReales: data.totalLecturasReales,
        periodo: data.periodo,
        optimizaciones: data.metadatos
      },
      message: 'Suite de reportes generada exitosamente'
    });
    
  } catch (error) {
    return handleError(res, error, 'Error al generar suite completa');
  }
};

// Generar reporte personalizado
exports.generarReportePersonalizado = async (req, res) => {
  try {
    const { consulta, periodo = 'semana', incluirGraficos = true } = req.body;
    const apiKey = getAnthropicApiKey(req);
    const hasValidApiKey = req.hasValidApiKey || false;
    
    if (!consulta || typeof consulta !== 'string') {
      return res.status(400).json({
        status: 'error',
        message: 'La consulta es requerida para generar un reporte personalizado',
        timestamp: new Date().toISOString()
      });
    }
    
    console.log(`🎯 Generando reporte personalizado: "${consulta.substring(0, 50)}..."`);
    
    // Obtener datos del sistema
    const data = await obtenerDatosParaReporte(periodo, 'personalizado');
    
    if (!data.sensores || data.sensores.length === 0) {
      return res.status(400).json({
        status: 'error',
        message: 'No hay sensores configurados para generar reporte personalizado',
        timestamp: new Date().toISOString()
      });
    }
    
    let reportResult;
    
    if (hasValidApiKey && apiKey) {
      console.log('🤖 Procesando consulta personalizada con IA...');
      try {
        // Usar el agente predictivo para generar análisis personalizado
        const analisisIA = await iotAgent.processIoTQuery(consulta, apiKey);
        
        // Crear datos específicos para el reporte personalizado
        const reportData = {
          ...data,
          aiAnalysis: {
            resumenEjecutivo: analisisIA.analisis || 'Análisis personalizado generado',
            analisisDetallado: analisisIA.analisis || 'Ver secciones específicas',
            tendencias: analisisIA.tendencias || 'Análisis basado en consulta personalizada',
            recomendaciones: analisisIA.recomendaciones || 'Ver análisis detallado para recomendaciones específicas',
            conclusiones: analisisIA.conclusiones || 'Reporte generado según consulta específica del usuario'
          },
          consultaPersonalizada: consulta
        };
        
        reportResult = await reportGenerator.generateComprehensiveReport(
          reportData, 
          'personalizado', 
          apiKey,
          { 
            customQuery: consulta,
            includeCharts: incluirGraficos
          }
        );
      } catch (iaError) {
        console.error('❌ Error en análisis IA personalizado, usando modo básico:', iaError.message);
        reportResult = await reportGenerator.generateBasicReport(data, 'personalizado');
      }
    } else {
      console.log('📊 Generando reporte personalizado básico...');
      // Modo básico con información de la consulta
      const reportData = {
        ...data,
        consultaPersonalizada: consulta,
        aiAnalysis: {
          resumenEjecutivo: `Reporte generado para: "${consulta}"`,
          analisisDetallado: 'Análisis básico de datos disponibles en el sistema',
          tendencias: 'Análisis limitado disponible sin IA',
          recomendaciones: 'Active el análisis IA para recomendaciones específicas',
          conclusiones: 'Reporte básico generado según datos disponibles'
        }
      };
      
      reportResult = await reportGenerator.generateBasicReport(reportData, 'personalizado');
    }
    
    return sendSuccess(res, {
      reporte: reportResult,
      downloadUrl: generateFullUrl(req, `/api/iot-reports/download/${reportResult.fileName}`),
      previewUrl: generateFullUrl(req, `/api/iot-reports/preview/${reportResult.fileName}`),
      consultaOriginal: consulta,
      dataAnalyzed: {
        sensoresAnalizados: data.sensores.length,
        lecturasAnalizadas: data.lecturas.length,
        totalLecturasReales: data.totalLecturasReales,
        periodo: data.periodo,
        modoIA: hasValidApiKey,
        optimizaciones: data.metadatos
      },
      message: `Reporte personalizado generado ${hasValidApiKey ? 'con análisis IA' : 'en modo básico'}`
    });
    
  } catch (error) {
    return handleError(res, error, 'Error al generar reporte personalizado');
  }
};

// Listar reportes disponibles
exports.listarReportes = async (req, res) => {
  try {
    console.log('📁 Listando reportes disponibles...');
    
    const reportsPath = path.join(__dirname, '../generated-reports');
    
    // Crear directorio si no existe
    try {
      await fs.mkdir(reportsPath, { recursive: true });
    } catch (error) {
      // Directorio ya existe
    }
    
    let archivos = [];
    try {
      archivos = await fs.readdir(reportsPath);
    } catch (error) {
      return sendSuccess(res, {
        reportes: [],
        total: 0,
        message: 'No hay reportes disponibles - directorio inicializado'
      });
    }
    
    const reportes = [];
    
    for (const archivo of archivos) {
      if (archivo.endsWith('.html')) {
        try {
          const filePath = path.join(reportsPath, archivo);
          const stats = await fs.stat(filePath);
          
          // Extraer información del nombre del archivo
          const partes = archivo.replace('.html', '').split('-');
          const tipo = partes[1] || 'desconocido';
          
          reportes.push({
            fileName: archivo,
            tipo,
            fechaGeneracion: stats.mtime.toISOString(),
            tamaño: stats.size,
            downloadUrl: generateFullUrl(req, `/api/iot-reports/download/${archivo}`),
            previewUrl: generateFullUrl(req, `/api/iot-reports/preview/${archivo}`),
            deleteUrl: generateFullUrl(req, `/api/iot-reports/eliminar/${archivo}`)
          });
        } catch (fileError) {
          console.warn(`⚠️ Error procesando archivo ${archivo}:`, fileError.message);
        }
      }
    }
    
    // Ordenar por fecha (más recientes primero)
    reportes.sort((a, b) => new Date(b.fechaGeneracion) - new Date(a.fechaGeneracion));
    
    console.log(`✅ Encontrados ${reportes.length} reportes`);
    
    return sendSuccess(res, {
      reportes: reportes.slice(0, 50), // Limitar a 50 más recientes
      total: reportes.length,
      message: `${reportes.length} reportes encontrados`
    });
    
  } catch (error) {
    return handleError(res, error, 'Error al listar reportes');
  }
};

// Descargar reporte
exports.descargarReporte = async (req, res) => {
  try {
    const { fileName } = req.params;
    
    // Validar nombre de archivo
    if (!fileName || !fileName.endsWith('.html')) {
      return res.status(400).json({
        status: 'error',
        message: 'Nombre de archivo inválido'
      });
    }
    
    const filePath = path.join(__dirname, '../generated-reports', fileName);
    
    // Verificar que el archivo existe
    try {
      await fs.access(filePath);
    } catch (error) {
      return res.status(404).json({
        status: 'error',
        message: 'Reporte no encontrado'
      });
    }
    
    // Configurar headers para descarga
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.setHeader('Cache-Control', 'no-cache');
    
    // Enviar archivo
    const content = await fs.readFile(filePath);
    res.send(content);
    
  } catch (error) {
    return handleError(res, error, 'Error al descargar reporte');
  }
};

// Previsualizar reporte
exports.previsualizarReporte = async (req, res) => {
  try {
    const { fileName } = req.params;
    
    // Validar nombre de archivo
    if (!fileName || !fileName.endsWith('.html')) {
      return res.status(400).json({
        status: 'error',
        message: 'Nombre de archivo inválido'
      });
    }
    
    const filePath = path.join(__dirname, '../generated-reports', fileName);
    
    // Verificar que el archivo existe
    try {
      await fs.access(filePath);
    } catch (error) {
      return res.status(404).json({
        status: 'error',
        message: 'Reporte no encontrado'
      });
    }
    
    // Servir archivo HTML directamente
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache');
    
    const content = await fs.readFile(filePath);
    res.send(content);
    
  } catch (error) {
    return handleError(res, error, 'Error al previsualizar reporte');
  }
};

// Eliminar reporte
exports.eliminarReporte = async (req, res) => {
  try {
    const { fileName } = req.params;
    
    // Validar nombre de archivo
    if (!fileName || !fileName.endsWith('.html')) {
      return res.status(400).json({
        status: 'error',
        message: 'Nombre de archivo inválido'
      });
    }
    
    const filePath = path.join(__dirname, '../generated-reports', fileName);
    
    // Verificar que el archivo existe
    try {
      await fs.access(filePath);
    } catch (error) {
      return res.status(404).json({
        status: 'error',
        message: 'Reporte no encontrado'
      });
    }
    
    // Eliminar archivo
    await fs.unlink(filePath);
    
    console.log(`✅ Reporte eliminado: ${fileName}`);
    
    return sendSuccess(res, {
      message: `Reporte ${fileName} eliminado correctamente`,
      fileName
    });
    
  } catch (error) {
    return handleError(res, error, 'Error al eliminar reporte');
  }
};

// Limpiar reportes antiguos
exports.limpiarReportesAntiguos = async (req, res) => {
  try {
    const { dias = 30 } = req.query;
    const diasLimite = parseInt(dias);
    
    if (isNaN(diasLimite) || diasLimite < 1) {
      return res.status(400).json({
        status: 'error',
        message: 'El parámetro "dias" debe ser un número positivo'
      });
    }
    
    console.log(`🧹 Limpiando reportes anteriores a ${diasLimite} días...`);
    
    const reportsPath = path.join(__dirname, '../generated-reports');
    const fechaLimite = new Date();
    fechaLimite.setDate(fechaLimite.getDate() - diasLimite);
    
    try {
      const archivos = await fs.readdir(reportsPath);
      let eliminados = 0;
      let errores = 0;
      
      for (const archivo of archivos) {
        if (archivo.endsWith('.html')) {
          try {
            const filePath = path.join(reportsPath, archivo);
            const stats = await fs.stat(filePath);
            
            if (stats.mtime < fechaLimite) {
              await fs.unlink(filePath);
              eliminados++;
              console.log(`🗑️ Eliminado: ${archivo}`);
            }
          } catch (fileError) {
            console.error(`❌ Error eliminando ${archivo}:`, fileError.message);
            errores++;
          }
        }
      }
      
      return sendSuccess(res, {
        eliminados,
        errores,
        diasLimite,
        message: `${eliminados} reportes eliminados, ${errores} errores`
      });
      
    } catch (dirError) {
      console.error('❌ Error accediendo al directorio de reportes:', dirError);
      return sendSuccess(res, {
        eliminados: 0,
        errores: 0,
        message: 'Directorio de reportes no accesible'
      });
    }
    
  } catch (error) {
    return handleError(res, error, 'Error al limpiar reportes antiguos');
  }
};

// Verificar disponibilidad de datos
exports.verificarDatos = async (req, res) => {
  try {
    const { periodo = 'semana' } = req.query;
    
    console.log(`🔍 Verificando disponibilidad de datos para: ${periodo}`);
    
    const ahora = new Date();
    const fechaInicio = calcularFechaInicio(periodo, ahora);
    
    const [totalSensores, totalLecturas, lecturasPorCalidad] = await Promise.all([
      IoTSensor.countDocuments({ 
        $or: [
          { isActive: true },
          { isActive: { $exists: false } }
        ]
      }),
      
      SensorReading.countDocuments({
        timestamp: { $gte: fechaInicio, $lte: ahora }
      }),
      
      SensorReading.aggregate([
        {
          $match: {
            timestamp: { $gte: fechaInicio, $lte: ahora }
          }
        },
        {
          $group: {
            _id: '$quality',
            count: { $sum: 1 }
          }
        }
      ])
    ]);
    
    const calidad = lecturasPorCalidad.reduce((acc, item) => {
      acc[item._id || 'unknown'] = item.count;
      return acc;
    }, {});
    
    const porcentajeCalidadBuena = totalLecturas > 0 ? 
      ((calidad.good || 0) / totalLecturas * 100).toFixed(1) : 0;
    
    const available = totalSensores > 0 && totalLecturas > 0;
    
    return sendSuccess(res, {
      available,
      details: {
        periodo: READING_LIMITS[periodo]?.description || periodo,
        fechaInicio: fechaInicio.toISOString(),
        fechaFin: ahora.toISOString(),
        totalSensores,
        totalLecturas,
        lecturasPorCalidad: calidad,
        porcentajeCalidadBuena: Number(porcentajeCalidadBuena),
        recomendacion: available ? 
          'Datos suficientes para generar reportes' : 
          'Insuficientes datos para análisis completo',
        limiteOptimo: READING_LIMITS[periodo]?.maxReadings || 5000
      }
    });
    
  } catch (error) {
    return handleError(res, error, 'Error verificando disponibilidad de datos');
  }
};

// Obtener estadísticas del sistema
exports.estadisticasSistema = async (req, res) => {
  try {
    console.log('📊 Obteniendo estadísticas generales del sistema...');
    
    const ahora = new Date();
    const unaHoraAtras = new Date(ahora.getTime() - 60 * 60 * 1000);
    const unDiaAtras = new Date(ahora.getTime() - 24 * 60 * 60 * 1000);
    
    const [
      totalSensores,
      sensoresActivos,
      lecturasUltimaHora,
      lecturasUltimoDia,
      alertasActivas,
      ultimaLectura
    ] = await Promise.all([
      IoTSensor.countDocuments(),
      IoTSensor.countDocuments({ isActive: { $ne: false } }),
      SensorReading.countDocuments({ timestamp: { $gte: unaHoraAtras } }),
      SensorReading.countDocuments({ timestamp: { $gte: unDiaAtras } }),
      SensorReading.countDocuments({
        quality: { $in: ['warning', 'critical', 'error'] },
        timestamp: { $gte: unDiaAtras }
      }),
      SensorReading.findOne().sort({ timestamp: -1 }).lean()
    ]);
    
    // Distribución por tipos de sensores
    const tiposSensores = await IoTSensor.aggregate([
      {
        $group: {
          _id: { $ifNull: ['$type', '$sensorType'] },
          count: { $sum: 1 }
        }
      }
    ]);
    
    const distribucionTipos = tiposSensores.reduce((acc, item) => {
      acc[item._id || 'unknown'] = item.count;
      return acc;
    }, {});
    
    // Espacios monitoreados
    const espacios = await IoTSensor.distinct('location.spaceGuid', {
      'location.spaceGuid': { $exists: true, $ne: null }
    });
    
    const estadisticas = {
      sensores: {
        total: totalSensores,
        activos: sensoresActivos,
        inactivos: totalSensores - sensoresActivos,
        distribucionTipos
      },
      lecturas: {
        ultimaHora: lecturasUltimaHora,
        ultimoDia: lecturasUltimoDia,
        promedioPorHora: Number((lecturasUltimoDia / 24).toFixed(1)),
        promedioPorSensor: sensoresActivos > 0 ? 
          Number((lecturasUltimaHora / sensoresActivos).toFixed(1)) : 0
      },
      sistema: {
        espaciosMonitoreados: espacios.length,
        alertasActivas,
        ultimaActualizacion: ultimaLectura?.timestamp || null,
        estadoGeneral: determinarEstadoSistema(sensoresActivos, lecturasUltimaHora, alertasActivas)
      },
      periodos: Object.keys(READING_LIMITS).map(periodo => ({
        periodo,
        descripcion: READING_LIMITS[periodo].description,
        limiteOptimo: READING_LIMITS[periodo].maxReadings
      }))
    };
    
    return sendSuccess(res, estadisticas);
    
  } catch (error) {
    return handleError(res, error, 'Error obteniendo estadísticas del sistema');
  }
};

// ====== EXPORTS FINALES ======
module.exports = {
  test: exports.test,
  generarReporte: exports.generarReporte,
  generarReporteCompleto: exports.generarReporteCompleto,
  generarReportePersonalizado: exports.generarReportePersonalizado,
  listarReportes: exports.listarReportes,
  descargarReporte: exports.descargarReporte,
  previsualizarReporte: exports.previsualizarReporte,
  eliminarReporte: exports.eliminarReporte,
  limpiarReportesAntiguos: exports.limpiarReportesAntiguos,
  verificarDatos: exports.verificarDatos,
  estadisticasSistema: exports.estadisticasSistema
};