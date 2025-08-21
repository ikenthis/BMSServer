// controller/iotPredictiveController.js
const { getAnthropicApiKey } = require('../middlewares/anthropicMiddleware');
const IoTPredictiveAgent = require('../utils/IoTPredictiveAgent');
const SensorReading = require('../model/SensorReading');
const IoTSensor = require('../model/iotSensor');
const BimElementInfo = require('../model/bimElementInfo');

// Instancia del agente predictivo IoT
const iotAgent = new IoTPredictiveAgent();

// Helpers comunes
const handleError = (res, error, customMessage = null) => {
  console.error('Error en controlador IoT predictivo:', error);
  return res.status(500).json({
    status: 'error',
    message: customMessage || error.message || 'Error interno del servidor',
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

const sendSimulationResponse = (res, data, message = 'Respuesta en modo simulación') => {
  return res.status(200).json({
    status: 'success',
    message,
    ...data,
    simulacion: true,
    timestamp: new Date().toISOString()
  });
};

// Test del sistema
exports.test = (req, res) => {
  try {
    const apiKey = getAnthropicApiKey(req);
    
    return sendSuccess(res, {
      message: 'Agente Predictivo IoT funcionando correctamente',
      apiKeyConfigured: !!apiKey,
      simulationMode: req.simulationMode || false,
      features: [
        'Análisis predictivo de sensores',
        'Detección de anomalías',
        'Optimización energética',
        'Predicción de mantenimiento',
        'Análisis de confort',
        'Reportes ambientales',
        'Dashboard ejecutivo con KPIs'
      ]
    });
  } catch (error) {
    return handleError(res, error, 'Error en test del sistema IoT');
  }
};

// Procesar consulta dinámica IoT
exports.procesarConsultaIoT = async (req, res) => {
  try {
    const { query } = req.body;
    
    if (!query || typeof query !== 'string' || query.trim().length === 0) {
      return res.status(400).json({
        status: 'error',
        message: 'La consulta es requerida y debe ser un texto válido',
        timestamp: new Date().toISOString()
      });
    }
    
    console.log('🌡️ Consulta IoT recibida:', query.substring(0, 100) + '...');
    
    const apiKey = getAnthropicApiKey(req);
    
    if (req.simulationMode || !apiKey) {
      console.log('⚠️ Modo simulación activado para IoT');
      
      try {
        const [totalSensores, totalLecturas, ultimasLecturas] = await Promise.all([
          IoTSensor.countDocuments({ isActive: true }),
          SensorReading.countDocuments(),
          SensorReading.find()
            .sort({ timestamp: -1 })
            .limit(10)
            .lean()
        ]);
        
        return sendSimulationResponse(res, {
          analisis: `[SIMULACIÓN] Análisis para: "${query.substring(0, 50)}..."\n\nDatos disponibles:\n- Total de sensores activos: ${totalSensores}\n- Lecturas históricas: ${totalLecturas}\n- Última actualización: ${ultimasLecturas[0]?.timestamp || 'No disponible'}\n\nPara análisis completo con IA predictiva, configura la API key de Claude.`,
          datosAnalizados: {
            sensoresConsultados: totalSensores,
            lecturasAnalizadas: totalLecturas,
            ultimaActualizacion: ultimasLecturas[0]?.timestamp,
            modo: 'simulacion'
          },
          metricas: {
            sensoresActivos: totalSensores,
            promedioLecturasDiarias: Math.round(totalLecturas / 30) || 0,
            cobertura: totalSensores > 0 ? 'Parcial' : 'Sin datos'
          }
        });
      } catch (dbError) {
        console.warn('Error al acceder a la base de datos IoT:', dbError.message);
        return sendSimulationResponse(res, {
          analisis: `[SIMULACIÓN] Respuesta para: "${query.substring(0, 50)}...". Para análisis real con datos de sensores, configura la API key de Claude y verifica la conexión a MongoDB.`,
          datosAnalizados: {
            modo: 'simulacion_sin_db'
          }
        });
      }
    }
    
    const resultado = await iotAgent.processIoTQuery(query, apiKey);
    
    return res.status(200).json({
      ...resultado,
      timestamp: new Date().toISOString()
    });
    
  } catch (error) {
    return handleError(res, error, 'Error al procesar la consulta IoT');
  }
};

// Generar reporte ambiental
exports.generarReporteAmbiental = async (req, res) => {
  try {
    const { periodo = 'dia' } = req.query;
    const apiKey = getAnthropicApiKey(req);
    
    if (req.simulationMode || !apiKey) {
      // Generar reporte básico sin IA
      const hoy = new Date();
      const fechaInicio = new Date(hoy);
      
      switch (periodo) {
        case 'hora':
          fechaInicio.setHours(hoy.getHours() - 1);
          break;
        case 'dia':
          fechaInicio.setDate(hoy.getDate() - 1);
          break;
        case 'semana':
          fechaInicio.setDate(hoy.getDate() - 7);
          break;
        case 'mes':
          fechaInicio.setMonth(hoy.getMonth() - 1);
          break;
      }
      
      const [sensores, lecturas] = await Promise.all([
        IoTSensor.find({ isActive: true, type: { $in: ['temperature', 'occupancy'] } })
          .select('sensorId name type location')
          .lean(),
        SensorReading.find({
          timestamp: { $gte: fechaInicio, $lte: hoy }
        })
          .select('sensorId value unit quality timestamp sensorType')
          .lean()
      ]);
      
      // Calcular estadísticas básicas
      const estadisticas = {
        periodo,
        totalSensores: sensores.length,
        totalLecturas: lecturas.length,
        promediosPorTipo: {},
        alertas: [],
        tendencias: {}
      };
      
      // Agrupar por tipo de sensor
      const tiposSensor = [...new Set(sensores.map(s => s.type))];
      tiposSensor.forEach(tipo => {
        const lecturasTipo = lecturas.filter(l => 
          sensores.find(s => s.sensorId === l.sensorId && s.type === tipo)
        );
        
        if (lecturasTipo.length > 0) {
          const valores = lecturasTipo.map(l => l.value);
          estadisticas.promediosPorTipo[tipo] = {
            promedio: (valores.reduce((a, b) => a + b, 0) / valores.length).toFixed(2),
            maximo: Math.max(...valores),
            minimo: Math.min(...valores),
            lecturas: lecturassTipo.length,
            unidad: lecturassTipo[0]?.unit || ''
          };
        }
      });
      
      // Detectar alertas básicas
      const lecturasProblematicas = lecturas.filter(l => 
        l.quality === 'warning' || l.quality === 'critical'
      );
      
      estadisticas.alertas = lecturasProblematicas.map(l => ({
        sensor: sensores.find(s => s.sensorId === l.sensorId)?.name || l.sensorId,
        tipo: l.sensorType,
        valor: l.value,
        calidad: l.quality,
        timestamp: l.timestamp
      })).slice(0, 10);
      
      return sendSimulationResponse(res, {
        reporte: `[REPORTE BÁSICO] Estado ambiental ${periodo}`,
        estadisticas,
        recomendaciones: [
          lecturas.length === 0 ? 'No hay datos suficientes para análisis' : null,
          estadisticas.alertas.length > 0 ? `Se detectaron ${estadisticas.alertas.length} alertas` : null,
          'Para análisis predictivo completo, configura la API de Claude'
        ].filter(Boolean)
      });
    }
    
    const resultado = await iotAgent.generarReporteAmbiental(periodo, apiKey);
    return res.status(200).json({
      ...resultado,
      timestamp: new Date().toISOString()
    });
    
  } catch (error) {
    return handleError(res, error, 'Error al generar reporte ambiental');
  }
};

// Detectar anomalías
exports.detectarAnomalias = async (req, res) => {
  try {
    const { tipoSensor, periodo = 'dia' } = req.query;
    const apiKey = getAnthropicApiKey(req);
    
    if (req.simulationMode || !apiKey) {
      const hoy = new Date();
      const fechaInicio = new Date(hoy);
      fechaInicio.setDate(hoy.getDate() - (periodo === 'semana' ? 7 : 1));
      
      const filtros = {
        timestamp: { $gte: fechaInicio, $lte: hoy }
      };
      
      if (tipoSensor) {
        filtros.sensorType = tipoSensor;
      }
      
      const [lecturas, sensores] = await Promise.all([
        SensorReading.find(filtros).lean(),
        IoTSensor.find({ 
          isActive: true,
          ...(tipoSensor && { type: tipoSensor })
        }).lean()
      ]);
      
      // Detectar anomalías básicas
      const anomalias = [];
      
      // Agrupar por sensor
      const lecturasPorSensor = {};
      lecturas.forEach(lectura => {
        if (!lecturasPorSensor[lectura.sensorId]) {
          lecturasPorSensor[lectura.sensorId] = [];
        }
        lecturasPorSensor[lectura.sensorId].push(lectura);
      });
      
      // Analizar cada sensor
      Object.entries(lecturasPorSensor).forEach(([sensorId, sensorLecturas]) => {
        const sensor = sensores.find(s => s.sensorId === sensorId);
        const valores = sensorLecturas.map(l => l.value);
        
        if (valores.length > 5) {
          const promedio = valores.reduce((a, b) => a + b, 0) / valores.length;
          const max = Math.max(...valores);
          const min = Math.min(...valores);
          
          // Detectar valores extremos
          valores.forEach((valor, index) => {
            const lectura = sensorLecturas[index];
            const desviacion = Math.abs(valor - promedio) / promedio * 100;
            
            if (desviacion > 20) { // >20% de desviación
              anomalias.push({
                sensorId,
                sensorName: sensor?.name || sensorId,
                tipo: 'valor_extremo',
                valor,
                promedio: promedio.toFixed(2),
                desviacion: desviacion.toFixed(1) + '%',
                timestamp: lectura.timestamp,
                severidad: desviacion > 50 ? 'alta' : 'media'
              });
            }
          });
          
          // Detectar sensores inactivos
          const ultimaLectura = Math.max(...sensorLecturas.map(l => new Date(l.timestamp).getTime()));
          const horasSinDatos = (Date.now() - ultimaLectura) / (1000 * 60 * 60);
          
          if (horasSinDatos > 2) {
            anomalias.push({
              sensorId,
              sensorName: sensor?.name || sensorId,
              tipo: 'sensor_inactivo',
              horasSinDatos: horasSinDatos.toFixed(1),
              ultimaLectura: new Date(ultimaLectura),
              severidad: horasSinDatos > 24 ? 'alta' : 'media'
            });
          }
        }
      });
      
      // Detectar problemas de calidad
      const lecturasProblematicas = lecturas.filter(l => 
        l.quality === 'critical' || l.quality === 'error'
      );
      
      const problemasPorSensor = {};
      lecturasProblematicas.forEach(lectura => {
        if (!problemasPorSensor[lectura.sensorId]) {
          problemasPorSensor[lectura.sensorId] = 0;
        }
        problemasPorSensor[lectura.sensorId]++;
      });
      
      Object.entries(problemasPorSensor).forEach(([sensorId, count]) => {
        const sensor = sensores.find(s => s.sensorId === sensorId);
        const totalLecturas = lecturasPorSensor[sensorId]?.length || 0;
        const porcentajeProblemas = (count / totalLecturas * 100).toFixed(1);
        
        if (count > 5 || porcentajeProblemas > 10) {
          anomalias.push({
            sensorId,
            sensorName: sensor?.name || sensorId,
            tipo: 'calidad_degradada',
            lecturasProblematicas: count,
            totalLecturas,
            porcentaje: porcentajeProblemas + '%',
            severidad: porcentajeProblemas > 20 ? 'alta' : 'media'
          });
        }
      });
      
      return sendSimulationResponse(res, {
        deteccion: '[DETECCIÓN BÁSICA] Anomalías identificadas',
        totalAnomalias: anomalias.length,
        anomalias: anomalias.slice(0, 20),
        resumen: {
          valoresExtremos: anomalias.filter(a => a.tipo === 'valor_extremo').length,
          sensoresInactivos: anomalias.filter(a => a.tipo === 'sensor_inactivo').length,
          problemasCalidad: anomalias.filter(a => a.tipo === 'calidad_degradada').length
        },
        sensoresAnalizados: Object.keys(lecturasPorSensor).length
      });
    }
    
    const resultado = await iotAgent.detectarAnomalias(tipoSensor, apiKey);
    return res.status(200).json({
      ...resultado,
      timestamp: new Date().toISOString()
    });
    
  } catch (error) {
    return handleError(res, error, 'Error al detectar anomalías');
  }
};

// Analizar eficiencia energética
exports.analizarEficienciaEnergetica = async (req, res) => {
  try {
    const apiKey = getAnthropicApiKey(req);
    
    if (req.simulationMode || !apiKey) {
      const hoy = new Date();
      const ayer = new Date(hoy.getTime() - 24 * 60 * 60 * 1000);
      
      const [sensoresTemp, sensoresOcup, lecturasTemp, lecturasOcup] = await Promise.all([
        IoTSensor.find({ isActive: true, type: 'temperature' }).lean(),
        IoTSensor.find({ isActive: true, type: 'occupancy' }).lean(),
        SensorReading.find({
          sensorType: 'temperature',
          timestamp: { $gte: ayer }
        }).lean(),
        SensorReading.find({
          sensorType: 'occupancy', 
          timestamp: { $gte: ayer }
        }).lean()
      ]);
      
      // Análisis básico de eficiencia
      const analisisEficiencia = {
        temperatura: {
          sensores: sensoresTemp.length,
          lecturas: lecturasTemp.length,
          promedioGeneral: lecturasTemp.length > 0 ?
            (lecturasTemp.reduce((sum, l) => sum + l.value, 0) / lecturasTemp.length).toFixed(1) : 0,
          rangoOptimo: '20-24°C',
          espaciosFueraRango: 0
        },
        ocupacion: {
          sensores: sensoresOcup.length,
          lecturas: lecturasOcup.length,
          ocupacionPromedio: lecturasOcup.length > 0 ?
            (lecturasOcup.reduce((sum, l) => sum + l.value, 0) / lecturasOcup.length).toFixed(1) : 0,
          picos: lecturasOcup.filter(l => l.value > 80).length
        }
      };
      
      // Calcular espacios fuera de rango térmico
      const espaciosConTemp = {};
      lecturasTemp.forEach(lectura => {
        const sensorId = lectura.sensorId;
        if (!espaciosConTemp[sensorId]) {
          espaciosConTemp[sensorId] = [];
        }
        espaciosConTemp[sensorId].push(lectura.value);
      });
      
      Object.values(espaciosConTemp).forEach(temperaturas => {
        const promedio = temperaturas.reduce((a, b) => a + b, 0) / temperaturas.length;
        if (promedio < 20 || promedio > 24) {
          analisisEficiencia.temperatura.espaciosFueraRango++;
        }
      });
      
      const recomendaciones = [
        analisisEficiencia.temperatura.espaciosFueraRango > 0 ? 
          `${analisisEficiencia.temperatura.espaciosFueraRango} espacios fuera del rango térmico óptimo` : null,
        analisisEficiencia.ocupacion.picos > 0 ?
          `Detectados ${analisisEficiencia.ocupacion.picos} picos de ocupación` : null,
        'Implementar control automático de HVAC basado en ocupación',
        'Establecer horarios de climatización según patrones de uso'
      ].filter(Boolean);
      
      return sendSimulationResponse(res, {
        eficiencia: '[ANÁLISIS BÁSICO] Eficiencia energética',
        analisis: analisisEficiencia,
        recomendaciones,
        potencialAhorro: 'Estimado 15-25% con optimizaciones sugeridas'
      });
    }
    
    const resultado = await iotAgent.analizarEficienciaEnergetica(apiKey);
    return res.status(200).json({
      ...resultado,
      timestamp: new Date().toISOString()
    });
    
  } catch (error) {
    return handleError(res, error, 'Error al analizar eficiencia energética');
  }
};

// Generar predicciones de mantenimiento
exports.generarPrediccionesMantenimiento = async (req, res) => {
  try {
    const apiKey = getAnthropicApiKey(req);
    
    if (req.simulationMode || !apiKey) {
      const [sensores, alertasRecientes] = await Promise.all([
        IoTSensor.find({ isActive: true }).lean(),
        SensorReading.find({
          quality: { $in: ['warning', 'critical', 'error'] },
          timestamp: { $gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) }
        }).lean()
      ]);
      
      // Análisis básico de mantenimiento
      const sensoresConProblemas = {};
      alertasRecientes.forEach(alerta => {
        if (!sensoresConProblemas[alerta.sensorId]) {
          sensoresConProblemas[alerta.sensorId] = {
            count: 0,
            ultimoProblema: null,
            tipos: new Set()
          };
        }
        sensoresConProblemas[alerta.sensorId].count++;
        sensoresConProblemas[alerta.sensorId].ultimoProblema = alerta.timestamp;
        sensoresConProblemas[alerta.sensorId].tipos.add(alerta.quality);
      });
      
      const predicciones = Object.entries(sensoresConProblemas)
        .map(([sensorId, datos]) => {
          const sensor = sensores.find(s => s.sensorId === sensorId);
          let prioridad = 'baja';
          let tiempoEstimado = '1-3 meses';
          
          if (datos.count > 10) {
            prioridad = 'alta';
            tiempoEstimado = '1-2 semanas';
          } else if (datos.count > 5) {
            prioridad = 'media';
            tiempoEstimado = '2-4 semanas';
          }
          
          return {
            sensorId,
            sensorName: sensor?.name || sensorId,
            ubicacion: sensor?.location?.spaceName || 'No definida',
            alertasUltimaSemana: datos.count,
            tiposProblema: Array.from(datos.tipos),
            prioridadMantenimiento: prioridad,
            tiempoEstimado,
            accionRecomendada: datos.count > 10 ? 'Revisión inmediata' : 'Monitoreo continuo'
          };
        })
        .sort((a, b) => b.alertasUltimaSemana - a.alertasUltimaSemana);
      
      const resumen = {
        sensoresAnalizados: sensores.length,
        sensoresConProblemas: Object.keys(sensoresConProblemas).length,
        prioridadAlta: predicciones.filter(p => p.prioridadMantenimiento === 'alta').length,
        prioridadMedia: predicciones.filter(p => p.prioridadMantenimiento === 'media').length
      };
      
      return sendSimulationResponse(res, {
        predicciones: '[PREDICCIÓN BÁSICA] Mantenimiento preventivo',
        resumen,
        sensoresRiesgo: predicciones.slice(0, 10),
        recomendaciones: [
          'Programar inspección de sensores con alta frecuencia de alertas',
          'Verificar calibración de sensores con lecturas inconsistentes',
          'Considerar reemplazo de sensores con más de 2 años de uso intensivo'
        ]
      });
    }
    
    const resultado = await iotAgent.generarPrediccionesMantenimiento(apiKey);
    return res.status(200).json({
      ...resultado,
      timestamp: new Date().toISOString()
    });
    
  } catch (error) {
    return handleError(res, error, 'Error al generar predicciones de mantenimiento');
  }
};

// Analizar confort de ocupantes
exports.analizarConfortOcupantes = async (req, res) => {
  try {
    const apiKey = getAnthropicApiKey(req);
    
    if (req.simulationMode || !apiKey) {
      const hoy = new Date();
      const inicioDia = new Date(hoy);
      inicioDia.setHours(0, 0, 0, 0);
      
      const [lecturasTemp, lecturasOcup] = await Promise.all([
        SensorReading.find({
          sensorType: 'temperature',
          timestamp: { $gte: inicioDia }
        }).lean(),
        SensorReading.find({
          sensorType: 'occupancy',
          timestamp: { $gte: inicioDia }
        }).lean()
      ]);
      
      // Análisis de confort por espacio
      const espaciosConfort = {};
      
      // Procesar temperaturas
      lecturasTemp.forEach(lectura => {
        const spaceKey = lectura.location?.spaceName || lectura.sensorId;
        if (!espaciosConfort[spaceKey]) {
          espaciosConfort[spaceKey] = {
            temperaturas: [],
            ocupacion: [],
            confort: 'no_evaluado'
          };
        }
        espaciosConfort[spaceKey].temperaturas.push(lectura.value);
      });
      
      // Procesar ocupación
      lecturasOcup.forEach(lectura => {
        const spaceKey = lectura.location?.spaceName || lectura.sensorId;
        if (!espaciosConfort[spaceKey]) {
          espaciosConfort[spaceKey] = {
            temperaturas: [],
            ocupacion: [],
            confort: 'no_evaluado'
          };
        }
        espaciosConfort[spaceKey].ocupacion.push(lectura.value);
      });
      
      // Evaluar confort
      const evaluacionConfort = Object.entries(espaciosConfort).map(([espacio, datos]) => {
        let nivelConfort = 'bueno';
        const problemas = [];
        
        if (datos.temperaturas.length > 0) {
          const tempPromedio = datos.temperaturas.reduce((a, b) => a + b, 0) / datos.temperaturas.length;
          const tempMin = Math.min(...datos.temperaturas);
          const tempMax = Math.max(...datos.temperaturas);
          
          if (tempPromedio < 20 || tempPromedio > 24) {
            nivelConfort = 'deficiente';
            problemas.push(`Temperatura promedio ${tempPromedio.toFixed(1)}°C fuera del rango confortable`);
          }
          
          if (tempMax - tempMin > 4) {
            nivelConfort = nivelConfort === 'bueno' ? 'regular' : nivelConfort;
            problemas.push(`Variación térmica excesiva: ${(tempMax - tempMin).toFixed(1)}°C`);
          }
        }
        
        if (datos.ocupacion.length > 0) {
          const ocupPromedio = datos.ocupacion.reduce((a, b) => a + b, 0) / datos.ocupacion.length;
          const ocupMax = Math.max(...datos.ocupacion);
          
          if (ocupMax > 85) {
            nivelConfort = nivelConfort === 'bueno' ? 'regular' : nivelConfort;
            problemas.push(`Sobreocupación detectada: ${ocupMax}%`);
          }
        }
        
        return {
          espacio,
          nivelConfort,
          temperatura: {
            promedio: datos.temperaturas.length > 0 ?
              (datos.temperaturas.reduce((a, b) => a + b, 0) / datos.temperaturas.length).toFixed(1) : 'N/A',
            rango: datos.temperaturas.length > 0 ?
              `${Math.min(...datos.temperaturas).toFixed(1)} - ${Math.max(...datos.temperaturas).toFixed(1)}°C` : 'N/A'
          },
          ocupacion: {
            promedio: datos.ocupacion.length > 0 ?
              (datos.ocupacion.reduce((a, b) => a + b, 0) / datos.ocupacion.length).toFixed(1) + '%' : 'N/A',
            maximo: datos.ocupacion.length > 0 ? Math.max(...datos.ocupacion) + '%' : 'N/A'
          },
          problemas
        };
      });
      
      const resumenConfort = {
        espaciosEvaluados: evaluacionConfort.length,
        confortBueno: evaluacionConfort.filter(e => e.nivelConfort === 'bueno').length,
        confortRegular: evaluacionConfort.filter(e => e.nivelConfort === 'regular').length,
        confortDeficiente: evaluacionConfort.filter(e => e.nivelConfort === 'deficiente').length
      };
      
      return sendSimulationResponse(res, {
        confort: '[ANÁLISIS BÁSICO] Confort de ocupantes',
        resumen: resumenConfort,
        evaluacionPorEspacio: evaluacionConfort.slice(0, 10),
        recomendaciones: [
          resumenConfort.confortDeficiente > 0 ? 
            `${resumenConfort.confortDeficiente} espacios requieren ajustes inmediatos` : null,
          'Ajustar termostatos según patrones de ocupación',
          'Implementar ventilación automática en espacios con alta ocupación',
          'Considerar sistemas de climatización por zonas'
        ].filter(Boolean)
      });
    }
    
    const resultado = await iotAgent.analizarConfortOcupantes(apiKey);
    return res.status(200).json({
      ...resultado,
      timestamp: new Date().toISOString()
    });
    
  } catch (error) {
    return handleError(res, error, 'Error al analizar confort de ocupantes');
  }
};

// Generar dashboard ejecutivo
exports.generarDashboardExecutivo = async (req, res) => {
  try {
    const { periodo = 'semana' } = req.query;
    const apiKey = getAnthropicApiKey(req);
    
    if (req.simulationMode || !apiKey) {
      const hoy = new Date();
      const fechaInicio = new Date(hoy);
      
      switch (periodo) {
        case 'dia':
          fechaInicio.setDate(hoy.getDate() - 1);
          break;
        case 'semana':
          fechaInicio.setDate(hoy.getDate() - 7);
          break;
        case 'mes':
          fechaInicio.setMonth(hoy.getMonth() - 1);
          break;
      }
      
      const [sensores, lecturas, alertas] = await Promise.all([
        IoTSensor.find({ isActive: true }).lean(),
        SensorReading.find({
          timestamp: { $gte: fechaInicio }
        }).limit(1000).lean(),
        SensorReading.find({
          quality: { $in: ['warning', 'critical'] },
          timestamp: { $gte: fechaInicio }
        }).lean()
      ]);
      
      // KPIs principales
      const kpis = {
        sensoresActivos: sensores.length,
        lecturasGeneradas: lecturas.length,
        tasaDisponibilidad: lecturas.length > 0 ? 
          ((lecturas.filter(l => l.quality === 'good').length / lecturas.length) * 100).toFixed(1) + '%' : '0%',
        alertasGeneradas: alertas.length,
        espaciosMonitoreados: new Set(sensores.map(s => s.location?.spaceGuid).filter(Boolean)).size
      };
      
      // Métricas por tipo de sensor
      const metricasPorTipo = {};
      ['temperature', 'occupancy'].forEach(tipo => {
        const sensoresTipo = sensores.filter(s => s.type === tipo);
        const lecturasTipo = lecturas.filter(l => 
          sensoresTipo.some(s => s.sensorId === l.sensorId)
        );
        
        if (lecturasTipo.length > 0) {
          const valores = lecturasTipo.map(l => l.value);
          metricasPorTipo[tipo] = {
            sensores: sensoresTipo.length,
            lecturas: lecturasTipo.length,
            promedio: (valores.reduce((a, b) => a + b, 0) / valores.length).toFixed(2),
            maximo: Math.max(...valores),
            minimo: Math.min(...valores),
            unidad: lecturasTipo[0]?.unit || ''
          };
        }
      });
      
      // Top alertas por sensor
      const alertasPorSensor = {};
      alertas.forEach(alerta => {
        if (!alertasPorSensor[alerta.sensorId]) {
          alertasPorSensor[alerta.sensorId] = 0;
        }
        alertasPorSensor[alerta.sensorId]++;
      });
      
      const topAlertas = Object.entries(alertasPorSensor)
        .map(([sensorId, count]) => {
          const sensor = sensores.find(s => s.sensorId === sensorId);
          return {
            sensor: sensor?.name || sensorId,
            ubicacion: sensor?.location?.spaceName || 'No definida',
            alertas: count
          };
        })
        .sort((a, b) => b.alertas - a.alertas)
        .slice(0, 5);
      
      const dashboard = {
        periodo,
        fechaGeneracion: hoy,
        kpis,
        metricasPorTipo,
        topAlertas,
        tendencias: {
          lecturasDiarias: Math.round(lecturas.length / 7),
          alertasDiarias: Math.round(alertas.length / 7),
          disponibilidadPromedio: kpis.tasaDisponibilidad
        },
        recomendacionesEjecutivas: [
          kpis.sensoresActivos < 10 ? 'Considerar expansión de la red de sensores' : null,
          alertas.length > 50 ? 'Revisar configuración de umbrales de alertas' : null,
          'Implementar dashboard en tiempo real para monitoreo continuo',
          'Establecer KPIs mensuales para facility management'
        ].filter(Boolean)
      };
      
      return sendSimulationResponse(res, {
        dashboard: '[DASHBOARD EJECUTIVO] KPIs del sistema IoT',
        ...dashboard
      });
    }
    
    const resultado = await iotAgent.generarDashboardExecutivo(periodo, apiKey);
    return res.status(200).json({
      ...resultado,
      timestamp: new Date().toISOString()
    });
    
  } catch (error) {
    return handleError(res, error, 'Error al generar dashboard ejecutivo');
  }
};

// Obtener métricas en tiempo real
exports.obtenerMetricasRealTime = async (req, res) => {
  try {
    const hoy = new Date();
    const hace5Min = new Date(hoy.getTime() - 5 * 60 * 1000);
    
    const [sensoresActivos, lecturasRecientes, alertasActivas] = await Promise.all([
      IoTSensor.countDocuments({ isActive: true, status: 'active' }),
      SensorReading.find({
        timestamp: { $gte: hace5Min }
      }).lean(),
      SensorReading.find({
        quality: { $in: ['warning', 'critical'] },
        timestamp: { $gte: new Date(hoy.getTime() - 60 * 60 * 1000) }
      }).lean()
    ]);
    
    // Calcular métricas en tiempo real
    const metricas = {
      timestamp: hoy,
      sensores: {
        activos: sensoresActivos,
        reportando: new Set(lecturasRecientes.map(l => l.sensorId)).size,
        desconectados: Math.max(0, sensoresActivos - new Set(lecturasRecientes.map(l => l.sensorId)).size)
      },
      lecturas: {
        ultimos5Min: lecturasRecientes.length,
        ratePorMinuto: (lecturasRecientes.length / 5).toFixed(1),
        calidadBuena: lecturasRecientes.filter(l => l.quality === 'good').length,
        conProblemas: lecturasRecientes.filter(l => l.quality !== 'good').length
      },
      alertas: {
        activasUltimaHora: alertasActivas.length,
        criticas: alertasActivas.filter(a => a.quality === 'critical').length,
        advertencias: alertasActivas.filter(a => a.quality === 'warning').length
      },
      estado: {
        sistemaOperativo: lecturasRecientes.length > 0,
        nivelServicio: lecturasRecientes.length > sensoresActivos * 0.8 ? 'Óptimo' : 
                       lecturasRecientes.length > sensoresActivos * 0.6 ? 'Bueno' : 'Degradado'
      }
    };
    
    // Agregar datos por tipo de sensor si hay lecturas
    if (lecturasRecientes.length > 0) {
      metricas.porTipo = {};
      const tipos = [...new Set(lecturasRecientes.map(l => l.sensorType))];
      
      tipos.forEach(tipo => {
        const lecturasTipo = lecturasRecientes.filter(l => l.sensorType === tipo);
        const valores = lecturasTipo.map(l => l.value);
        
        metricas.porTipo[tipo] = {
          lecturas: lecturasTipo.length,
          promedio: valores.length > 0 ? (valores.reduce((a, b) => a + b, 0) / valores.length).toFixed(2) : null,
          unidad: lecturasTipo[0]?.unit || ''
        };
      });
    }
    
    return sendSuccess(res, {
      data: metricas,
      message: 'Métricas en tiempo real del sistema IoT'
    });
    
  } catch (error) {
    return handleError(res, error, 'Error al obtener métricas en tiempo real');
  }
};

// Exportar datos para análisis externo
exports.exportarDatosAnalisis = async (req, res) => {
  try {
    const { formato = 'json', periodo = 'dia', tipoSensor } = req.query;
    
    const hoy = new Date();
    const fechaInicio = new Date(hoy);
    
    switch (periodo) {
      case 'hora':
        fechaInicio.setHours(hoy.getHours() - 1);
        break;
      case 'dia':
        fechaInicio.setDate(hoy.getDate() - 1);
        break;
      case 'semana':
        fechaInicio.setDate(hoy.getDate() - 7);
        break;
    }
    
    const filtros = {
      timestamp: { $gte: fechaInicio, $lte: hoy }
    };
    
    if (tipoSensor) {
      filtros.sensorType = tipoSensor;
    }
    
    const [sensores, lecturas] = await Promise.all([
      IoTSensor.find({ 
        isActive: true,
        ...(tipoSensor && { type: tipoSensor })
      }).lean(),
      SensorReading.find(filtros)
        .sort({ timestamp: 1 })
        .limit(10000)
        .lean()
    ]);
    
    const datosExportacion = {
      metadatos: {
        fechaExportacion: hoy,
        periodo,
        tipoSensor: tipoSensor || 'todos',
        totalSensores: sensores.length,
        totalLecturas: lecturas.length
      },
      sensores: sensores.map(s => ({
        id: s.sensorId,
        nombre: s.name,
        tipo: s.type,
        ubicacion: s.location,
        estado: s.status
      })),
      lecturas: lecturas.map(l => ({
        sensorId: l.sensorId,
        timestamp: l.timestamp,
        valor: l.value,
        unidad: l.unit,
        calidad: l.quality,
        ubicacion: l.location
      }))
    };
    
    if (formato === 'csv') {
      // Generar CSV
      const csvHeader = 'SensorID,Timestamp,Valor,Unidad,Calidad,Espacio\n';
      const csvData = lecturas.map(l => 
        `${l.sensorId},${l.timestamp.toISOString()},${l.value},${l.unit},${l.quality},"${l.location?.spaceName || ''}"`
      ).join('\n');
      
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="iot_data_${periodo}_${Date.now()}.csv"`);
      return res.send(csvHeader + csvData);
    }
    
    return sendSuccess(res, {
      data: datosExportacion,
      message: `Datos IoT exportados para ${periodo}`
    });
    
  } catch (error) {
    return handleError(res, error, 'Error al exportar datos');
  }
};

module.exports = {
  test: exports.test,
  procesarConsultaIoT: exports.procesarConsultaIoT,
  generarReporteAmbiental: exports.generarReporteAmbiental,
  detectarAnomalias: exports.detectarAnomalias,
  analizarEficienciaEnergetica: exports.analizarEficienciaEnergetica,
  generarPrediccionesMantenimiento: exports.generarPrediccionesMantenimiento,
  analizarConfortOcupantes: exports.analizarConfortOcupantes,
  generarDashboardExecutivo: exports.generarDashboardExecutivo,
  obtenerMetricasRealTime: exports.obtenerMetricasRealTime,
  exportarDatosAnalisis: exports.exportarDatosAnalisis
};