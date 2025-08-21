// controller/spaceManagementController.js
const { getAnthropicApiKey } = require('../middlewares/anthropicMiddleware');
const SpaceManagementAgent = require('../utils/SpaceManagementAgent');
const SpaceSchedule = require('../model/spaceSchedule');
const ArtCollectionItem = require('../model/ArtCollectionItem');
const BimElementInfo = require('../model/bimElementInfo');

// Instancia del agente de gestión de espacios
const spaceAgent = new SpaceManagementAgent();

// Helpers comunes
const handleError = (res, error, customMessage = null) => {
  console.error('Error en controlador de espacios:', error);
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
      message: 'Agente de Gestión de Espacios IPCE funcionando correctamente',
      apiKeyConfigured: !!apiKey,
      simulationMode: req.simulationMode || false,
      features: [
        'Análisis de ocupación de espacios',
        'Detección de conflictos de programación',
        'Coordinación con restauraciones',
        'Evaluación de riesgos patrimoniales',
        'Optimización de calendarios',
        'Métricas de productividad',
        'Recomendaciones de conservación'
      ]
    });
  } catch (error) {
    return handleError(res, error, 'Error en test del sistema');
  }
};

// Procesar consulta dinámica
exports.procesarConsultaDinamica = async (req, res) => {
  try {
    const { query } = req.body;
    
    if (!query || typeof query !== 'string' || query.trim().length === 0) {
      return res.status(400).json({
        status: 'error',
        message: 'La consulta es requerida y debe ser un texto válido',
        timestamp: new Date().toISOString()
      });
    }
    
    console.log('🏛️ Consulta sobre espacios recibida:', query.substring(0, 100) + '...');
    
    const apiKey = getAnthropicApiKey(req);
    
    if (req.simulationMode || !apiKey) {
      console.log('⚠️ Modo simulación activado');
      
      try {
        const [totalEspacios, totalActividades, totalObras] = await Promise.all([
          BimElementInfo.countDocuments({ category: 'Spaces' }),
          SpaceSchedule.countDocuments(),
          ArtCollectionItem.countDocuments()
        ]);
        
        return sendSimulationResponse(res, {
          resultado: `[SIMULACIÓN] Análisis para: "${query.substring(0, 50)}..."\n\nDatos disponibles:\n- Total de espacios: ${totalEspacios}\n- Actividades programadas: ${totalActividades}\n- Obras en colección: ${totalObras}\n\nPara análisis completo con IA, configura la API key de Claude.`,
          datosAnalizados: {
            espaciosConsultados: totalEspacios,
            actividadesAnalizadas: totalActividades,
            obrasEnRestauracion: totalObras,
            modo: 'simulacion'
          }
        });
      } catch (dbError) {
        console.warn('Error al acceder a la base de datos:', dbError.message);
        return sendSimulationResponse(res, {
          resultado: `[SIMULACIÓN] Respuesta para: "${query.substring(0, 50)}...". Para respuestas reales con análisis de datos, configura la API key de Claude y verifica la conexión a MongoDB.`,
          datosAnalizados: {
            modo: 'simulacion_sin_db'
          }
        });
      }
    }
    
    const resultado = await spaceAgent.processQueryWithData(query, apiKey);
    
    return res.status(200).json({
      ...resultado,
      timestamp: new Date().toISOString()
    });
    
  } catch (error) {
    return handleError(res, error, 'Error al procesar la consulta dinámica');
  }
};

// Análisis de ocupación de espacios
exports.analizarOcupacionEspacios = async (req, res) => {
  try {
    const { periodo = 'mes' } = req.query;
    const apiKey = getAnthropicApiKey(req);
    
    if (req.simulationMode || !apiKey) {
      // Análisis básico sin IA
      const hoy = new Date();
      const fechaInicio = new Date(hoy);
      
      // Ajustar fecha según periodo
      switch (periodo) {
        case 'semana':
          fechaInicio.setDate(hoy.getDate() - 7);
          break;
        case 'mes':
          fechaInicio.setMonth(hoy.getMonth() - 1);
          break;
        case 'trimestre':
          fechaInicio.setMonth(hoy.getMonth() - 3);
          break;
        case 'año':
          fechaInicio.setFullYear(hoy.getFullYear() - 1);
          break;
      }
      
      const [espacios, actividades] = await Promise.all([
        BimElementInfo.find({ category: 'Spaces' })
          .select('elementName elementUuid location')
          .limit(20)
          .lean(),
        SpaceSchedule.find({
          startDate: { $gte: fechaInicio, $lte: hoy }
        })
          .select('spaceGuid spaceName startDate endDate activityType')
          .lean()
      ]);
      
      // Calcular métricas básicas
      const ocupacionPorEspacio = {};
      espacios.forEach(espacio => {
        const actividadesEspacio = actividades.filter(
          act => act.spaceGuid === espacio.elementUuid
        );
        ocupacionPorEspacio[espacio.elementName] = {
          totalActividades: actividadesEspacio.length,
          tipos: [...new Set(actividadesEspacio.map(a => a.activityType))]
        };
      });
      
      const espaciosOrdenados = Object.entries(ocupacionPorEspacio)
        .sort((a, b) => b[1].totalActividades - a[1].totalActividades);
      
      return sendSimulationResponse(res, {
        resultado: `[DATOS REALES] Análisis de ocupación para ${periodo}`,
        periodo,
        totalEspacios: espacios.length,
        totalActividades: actividades.length,
        espaciosMasUsados: espaciosOrdenados.slice(0, 5),
        espaciosMenosUsados: espaciosOrdenados.filter(([_, data]) => data.totalActividades === 0),
        distribucionPorTipo: actividades.reduce((acc, act) => {
          acc[act.activityType] = (acc[act.activityType] || 0) + 1;
          return acc;
        }, {})
      });
    }
    
    const resultado = await spaceAgent.analizarOcupacionEspacios(periodo, apiKey);
    return res.status(200).json({
      ...resultado,
      timestamp: new Date().toISOString()
    });
    
  } catch (error) {
    return handleError(res, error, 'Error al analizar ocupación de espacios');
  }
};

// Detectar conflictos entre actividades
exports.detectarConflictosActividades = async (req, res) => {
  try {
    const apiKey = getAnthropicApiKey(req);
    
    if (req.simulationMode || !apiKey) {
      // Detección básica de conflictos
      const proximasActividades = await SpaceSchedule.find({
        startDate: { $gte: new Date() }
      })
        .sort({ startDate: 1 })
        .limit(50)
        .lean();
      
      const conflictos = [];
      const actividadesPorEspacio = {};
      
      // Agrupar por espacio
      proximasActividades.forEach(act => {
        if (!actividadesPorEspacio[act.spaceGuid]) {
          actividadesPorEspacio[act.spaceGuid] = [];
        }
        actividadesPorEspacio[act.spaceGuid].push(act);
      });
      
      // Detectar superposiciones
      for (const [spaceGuid, acts] of Object.entries(actividadesPorEspacio)) {
        for (let i = 0; i < acts.length - 1; i++) {
          for (let j = i + 1; j < acts.length; j++) {
            const act1 = acts[i];
            const act2 = acts[j];
            
            if (new Date(act1.endDate) > new Date(act2.startDate) &&
                new Date(act1.startDate) < new Date(act2.endDate)) {
              conflictos.push({
                tipo: 'superposicion_temporal',
                espacio: act1.spaceName,
                conflicto: {
                  actividad1: act1.title,
                  actividad2: act2.title,
                  fecha1: act1.startDate,
                  fecha2: act2.startDate
                }
              });
            }
          }
        }
      }
      
      // Verificar conflictos con obras
      const obrasEnProceso = await ArtCollectionItem.find({
        'restaurationSchedule.status': 'En proceso'
      })
        .select('spaceGuid name restaurationSchedule')
        .lean();
      
      obrasEnProceso.forEach(obra => {
        const actividadesConflicto = proximasActividades.filter(
          act => act.spaceGuid === obra.spaceGuid
        );
        
        if (actividadesConflicto.length > 0) {
          conflictos.push({
            tipo: 'actividad_con_restauracion',
            espacio: actividadesConflicto[0].spaceName,
            obra: obra.name,
            actividades: actividadesConflicto.map(a => a.title)
          });
        }
      });
      
      return sendSimulationResponse(res, {
        resultado: '[ANÁLISIS BÁSICO] Conflictos detectados',
        totalConflictos: conflictos.length,
        conflictos: conflictos.slice(0, 10),
        resumen: {
          superposiciones: conflictos.filter(c => c.tipo === 'superposicion_temporal').length,
          conflictosConObras: conflictos.filter(c => c.tipo === 'actividad_con_restauracion').length
        }
      });
    }
    
    const resultado = await spaceAgent.detectarConflictosActividades(apiKey);
    return res.status(200).json({
      ...resultado,
      timestamp: new Date().toISOString()
    });
    
  } catch (error) {
    return handleError(res, error, 'Error al detectar conflictos');
  }
};

// Optimizar calendario de actividades
exports.optimizarCalendarioActividades = async (req, res) => {
  try {
    const { tipo, periodo = 'trimestre' } = req.query;
    const apiKey = getAnthropicApiKey(req);
    
    if (req.simulationMode || !apiKey) {
      const hoy = new Date();
      const fechaFin = new Date(hoy);
      
      // Ajustar periodo
      switch (periodo) {
        case 'mes':
          fechaFin.setMonth(hoy.getMonth() + 1);
          break;
        case 'trimestre':
          fechaFin.setMonth(hoy.getMonth() + 3);
          break;
        case 'semestre':
          fechaFin.setMonth(hoy.getMonth() + 6);
          break;
        case 'año':
          fechaFin.setFullYear(hoy.getFullYear() + 1);
          break;
      }
      
      const filtros = {
        startDate: { $gte: hoy, $lte: fechaFin }
      };
      
      if (tipo) {
        filtros.activityType = tipo;
      }
      
      const actividades = await SpaceSchedule.find(filtros)
        .sort({ startDate: 1 })
        .lean();
      
      // Análisis básico de distribución
      const distribucionPorMes = {};
      const distribucionPorEspacio = {};
      
      actividades.forEach(act => {
        const mes = new Date(act.startDate).toISOString().substring(0, 7);
        distribucionPorMes[mes] = (distribucionPorMes[mes] || 0) + 1;
        distribucionPorEspacio[act.spaceName] = (distribucionPorEspacio[act.spaceName] || 0) + 1;
      });
      
      const sugerencias = [
        'Distribuir actividades formativas en horarios de menor afluencia',
        'Evitar programar visitas durante trabajos de restauración intensivos',
        'Agrupar actividades similares para optimizar recursos',
        'Considerar rotación de espacios para mantenimiento preventivo'
      ];
      
      return sendSimulationResponse(res, {
        resultado: `[OPTIMIZACIÓN BÁSICA] Calendario ${tipo || 'general'} para ${periodo}`,
        totalActividades: actividades.length,
        distribucionPorMes,
        espaciosMasSolicitados: Object.entries(distribucionPorEspacio)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 5),
        sugerencias,
        periodo,
        tipo: tipo || 'todas'
      });
    }
    
    const resultado = await spaceAgent.optimizarCalendarioActividades(tipo, periodo, apiKey);
    return res.status(200).json({
      ...resultado,
      timestamp: new Date().toISOString()
    });
    
  } catch (error) {
    return handleError(res, error, 'Error al optimizar calendario');
  }
};

// Evaluar riesgos para el patrimonio
exports.evaluarRiesgosPatrimonio = async (req, res) => {
  try {
    const apiKey = getAnthropicApiKey(req);
    
    if (req.simulationMode || !apiKey) {
      const [obrasEnRiesgo, actividadesAltoImpacto, espaciosCriticos] = await Promise.all([
        ArtCollectionItem.find({
          $or: [
            { 'conservationState.currentState.rating': { $lte: 5 } },
            { 'restaurationSchedule.status': 'En proceso' }
          ]
        })
          .select('name type conservationState spaceName')
          .limit(10)
          .lean(),
        
        SpaceSchedule.find({
          $or: [
            { requiresConservationReview: true },
            { estimatedAttendance: { $gte: 50 } }
          ]
        })
          .select('title spaceName startDate estimatedAttendance impactAssessment')
          .limit(10)
          .lean(),
        
        BimElementInfo.find({
          category: 'Spaces',
          'customProperties.riskLevel': { $in: ['alto', 'crítico'] }
        })
          .select('elementName location customProperties')
          .lean()
      ]);
      
      const riesgosIdentificados = {
        obrasVulnerables: obrasEnRiesgo.filter(o => o.conservationState?.currentState?.rating <= 5),
        actividadesRiesgo: actividadesAltoImpacto,
        espaciosCriticos: espaciosCriticos.length,
        
        categorias: {
          conservacion: obrasEnRiesgo.length,
          ambiental: actividadesAltoImpacto.filter(a => a.impactAssessment?.environmentalImpact).length,
          seguridad: actividadesAltoImpacto.filter(a => a.estimatedAttendance >= 100).length,
          operacional: espaciosCriticos.length
        }
      };
      
      const recomendacionesUrgentes = [
        obrasEnRiesgo.length > 0 ? 'Revisar condiciones ambientales de obras vulnerables' : null,
        actividadesAltoImpacto.length > 5 ? 'Redistribuir actividades de alto impacto' : null,
        'Implementar monitoreo continuo de condiciones ambientales',
        'Establecer protocolos de emergencia para obras críticas'
      ].filter(Boolean);
      
      return sendSimulationResponse(res, {
        resultado: '[EVALUACIÓN DE RIESGOS] Análisis básico del patrimonio',
        riesgosIdentificados,
        recomendacionesUrgentes,
        prioridad: obrasEnRiesgo.length > 5 ? 'ALTA' : 'MEDIA'
      });
    }
    
    const resultado = await spaceAgent.evaluarRiesgosPatrimonio(apiKey);
    return res.status(200).json({
      ...resultado,
      timestamp: new Date().toISOString()
    });
    
  } catch (error) {
    return handleError(res, error, 'Error al evaluar riesgos');
  }
};

// Generar informe de productividad
exports.generarInformeProductividad = async (req, res) => {
  try {
    const { periodo = 'trimestre' } = req.query;
    const apiKey = getAnthropicApiKey(req);
    
    if (req.simulationMode || !apiKey) {
      const hoy = new Date();
      const fechaInicio = new Date(hoy);
      
      // Calcular fecha de inicio según periodo
      const mesesAtras = {
        mes: 1,
        trimestre: 3,
        semestre: 6,
        año: 12
      };
      
      fechaInicio.setMonth(hoy.getMonth() - (mesesAtras[periodo] || 3));
      
      const [actividadesCompletadas, obrasFinalizadas, espaciosUtilizados] = await Promise.all([
        SpaceSchedule.countDocuments({
          startDate: { $gte: fechaInicio, $lte: hoy },
          status: { $in: ['Completada', 'Finalizada'] }
        }),
        
        ArtCollectionItem.countDocuments({
          'restaurationSchedule.status': 'Completada',
          'restaurationSchedule.endDate': { $gte: fechaInicio, $lte: hoy }
        }),
        
        SpaceSchedule.distinct('spaceGuid', {
          startDate: { $gte: fechaInicio, $lte: hoy }
        })
      ]);
      
      const totalActividades = await SpaceSchedule.countDocuments({
        startDate: { $gte: fechaInicio, $lte: hoy }
      });
      
      const productividad = {
        periodo,
        fechaInicio: fechaInicio.toISOString().split('T')[0],
        fechaFin: hoy.toISOString().split('T')[0],
        
        actividades: {
          completadas: actividadesCompletadas,
          totales: totalActividades,
          tasaCompletitud: totalActividades > 0 ? 
            ((actividadesCompletadas / totalActividades) * 100).toFixed(1) : 0
        },
        
        restauraciones: {
          finalizadas: obrasFinalizadas,
          enProceso: await ArtCollectionItem.countDocuments({
            'restaurationSchedule.status': 'En proceso'
          })
        },
        
        espacios: {
          utilizados: espaciosUtilizados.length,
          tasaOcupacion: `${((espaciosUtilizados.length / 20) * 100).toFixed(1)}%`
        },
        
        indicadoresClave: {
          eficienciaOperativa: actividadesCompletadas > 50 ? 'Alta' : 'Media',
          aprovechamientoEspacios: espaciosUtilizados.length > 10 ? 'Óptimo' : 'Mejorable'
        }
      };
      
      return sendSimulationResponse(res, {
        resultado: `[INFORME BÁSICO] Productividad ${periodo}`,
        productividad,
        recomendaciones: [
          'Mantener registro detallado de tiempos de restauración',
          'Optimizar asignación de espacios según demanda',
          'Implementar KPIs específicos por tipo de actividad'
        ]
      });
    }
    
    const resultado = await spaceAgent.generarInformeProductividad(periodo, apiKey);
    return res.status(200).json({
      ...resultado,
      timestamp: new Date().toISOString()
    });
    
  } catch (error) {
    return handleError(res, error, 'Error al generar informe de productividad');
  }
};

// Estadísticas generales del sistema
exports.obtenerEstadisticasGenerales = async (req, res) => {
  try {
    const hoy = new Date();
    const inicioMes = new Date(hoy.getFullYear(), hoy.getMonth(), 1);
    
    const [
      totalEspacios,
      totalActividades,
      totalObras,
      actividadesDelMes,
      obrasEnProceso,
      tiposActividades,
      estadosRestauracion
    ] = await Promise.all([
      BimElementInfo.countDocuments({ category: 'Spaces' }),
      SpaceSchedule.countDocuments(),
      ArtCollectionItem.countDocuments(),
      SpaceSchedule.countDocuments({
        startDate: { $gte: inicioMes, $lte: hoy }
      }),
      ArtCollectionItem.countDocuments({
        'restaurationSchedule.status': 'En proceso'
      }),
      SpaceSchedule.aggregate([
        { $group: { _id: '$activityType', count: { $sum: 1 } } },
        { $sort: { count: -1 } }
      ]),
      ArtCollectionItem.aggregate([
        { $group: { _id: '$restaurationSchedule.status', count: { $sum: 1 } } }
      ])
    ]);
    
    const estadisticas = {
      resumenGeneral: {
        totalEspacios,
        totalActividades,
        totalObras,
        actividadesEsteMes: actividadesDelMes,
        obrasEnRestauracion: obrasEnProceso
      },
      
      distribucionActividades: tiposActividades.reduce((acc, tipo) => {
        acc[tipo._id || 'Sin tipo'] = tipo.count;
        return acc;
      }, {}),
      
      estadosRestauracion: estadosRestauracion.reduce((acc, estado) => {
        acc[estado._id || 'Sin estado'] = estado.count;
        return acc;
      }, {}),
      
      indicadores: {
        tasaOcupacionMensual: totalEspacios > 0 ? 
          ((actividadesDelMes / (totalEspacios * 30)) * 100).toFixed(1) : 0,
        promedioActividadesPorEspacio: totalEspacios > 0 ? 
          (totalActividades / totalEspacios).toFixed(1) : 0,
        porcentajeObrasEnProceso: totalObras > 0 ? 
          ((obrasEnProceso / totalObras) * 100).toFixed(1) : 0
      },
      
      alertas: {
        espaciosSinActividad: totalEspacios - await SpaceSchedule.distinct('spaceGuid').length,
        obrasRetrasadas: await ArtCollectionItem.countDocuments({
          'restaurationSchedule.status': 'En proceso',
          'restaurationSchedule.endDate': { $lt: hoy }
        })
      }
    };
    
    return sendSuccess(res, {
      data: estadisticas,
      message: 'Estadísticas generales del sistema de gestión de espacios'
    });
    
  } catch (error) {
    return handleError(res, error, 'Error al obtener estadísticas generales');
  }
};

// Buscar espacios con filtros
exports.buscarEspacios = async (req, res) => {
  try {
    const { 
      search, 
      tipoActividad,
      conObras,
      disponible,
      limit = 20,
      skip = 0 
    } = req.query;
    
    const limitNum = Math.min(parseInt(limit) || 20, 100);
    const skipNum = Math.max(parseInt(skip) || 0, 0);
    
    // Obtener espacios base
    const filtrosEspacio = { category: 'Spaces' };
    
    if (search && search.trim()) {
      const searchRegex = new RegExp(search.trim(), 'i');
      filtrosEspacio.$or = [
        { elementName: searchRegex },
        { location: searchRegex }
      ];
    }
    
    const espacios = await BimElementInfo.find(filtrosEspacio)
      .limit(limitNum)
      .skip(skipNum)
      .lean();
    
    // Enriquecer con información adicional
    const espaciosEnriquecidos = await Promise.all(
      espacios.map(async (espacio) => {
        const [actividades, obras] = await Promise.all([
          SpaceSchedule.find({ spaceGuid: espacio.elementUuid })
            .select('title activityType startDate endDate')
            .sort({ startDate: -1 })
            .limit(5)
            .lean(),
          
          ArtCollectionItem.find({ spaceGuid: espacio.elementUuid })
            .select('name type restaurationSchedule')
            .lean()
        ]);
        
        return {
          ...espacio,
          actividadesRecientes: actividades,
          obrasEnEspacio: obras,
          estadisticas: {
            totalActividades: actividades.length,
            totalObras: obras.length,
            obrasEnProceso: obras.filter(o => 
              o.restaurationSchedule?.status === 'En proceso'
            ).length
          }
        };
      })
    );
    
    // Filtrar según criterios adicionales
    let espaciosFiltrados = espaciosEnriquecidos;
    
    if (tipoActividad) {
      espaciosFiltrados = espaciosFiltrados.filter(e => 
        e.actividadesRecientes.some(a => a.activityType === tipoActividad)
      );
    }
    
    if (conObras === 'true') {
      espaciosFiltrados = espaciosFiltrados.filter(e => e.obrasEnEspacio.length > 0);
    }
    
    if (disponible === 'true') {
      const hoy = new Date();
      espaciosFiltrados = espaciosFiltrados.filter(e => 
        !e.actividadesRecientes.some(a => 
          new Date(a.startDate) <= hoy && new Date(a.endDate) >= hoy
        )
      );
    }
    
    const total = await BimElementInfo.countDocuments(filtrosEspacio);
    
    return sendSuccess(res, {
      data: {
        espacios: espaciosFiltrados,
        total,
        limit: limitNum,
        skip: skipNum,
        hasMore: total > (skipNum + espacios.length)
      },
      message: `${espaciosFiltrados.length} espacios encontrados`
    });
    
  } catch (error) {
    return handleError(res, error, 'Error al buscar espacios');
  }
};

// Análisis específico de un espacio
exports.analizarEspacioEspecifico = async (req, res) => {
  try {
    const { spaceGuid } = req.params;
    
    if (!spaceGuid || spaceGuid.trim().length === 0) {
      return res.status(400).json({
        status: 'error',
        message: 'GUID del espacio es requerido',
        timestamp: new Date().toISOString()
      });
    }
    
    const apiKey = getAnthropicApiKey(req);
    
    // Buscar información del espacio
    const [espacio, actividades, obras] = await Promise.all([
      BimElementInfo.findOne({ 
        elementUuid: spaceGuid.trim(),
        category: 'Spaces'
      }).lean(),
      
      SpaceSchedule.find({ spaceGuid: spaceGuid.trim() })
        .sort({ startDate: -1 })
        .lean(),
      
      ArtCollectionItem.find({ spaceGuid: spaceGuid.trim() })
        .lean()
    ]);
    
    if (!espacio) {
      return res.status(404).json({
        status: 'error',
        message: 'Espacio no encontrado',
        spaceGuid,
        timestamp: new Date().toISOString()
      });
    }
    
    if (req.simulationMode || !apiKey) {
      // Análisis básico sin IA
      const hoy = new Date();
      const actividadesProximas = actividades.filter(a => new Date(a.startDate) > hoy);
      const actividadesPasadas = actividades.filter(a => new Date(a.endDate) < hoy);
      
      const analisis = {
        espacio,
        uso: {
          totalActividades: actividades.length,
          actividadesProximas: actividadesProximas.length,
          actividadesCompletadas: actividadesPasadas.length,
          proximaActividad: actividadesProximas[0] || null
        },
        obras: {
          total: obras.length,
          enProceso: obras.filter(o => o.restaurationSchedule?.status === 'En proceso').length,
          completadas: obras.filter(o => o.restaurationSchedule?.status === 'Completada').length
        },
        metricas: {
          tasaOcupacionMensual: (actividades.filter(a => {
            const inicio = new Date(a.startDate);
            return inicio.getMonth() === hoy.getMonth() && 
                   inicio.getFullYear() === hoy.getFullYear();
          }).length / 30 * 100).toFixed(1),
          diversidadUso: [...new Set(actividades.map(a => a.activityType))].length
        }
      };
      
      return sendSimulationResponse(res, {
        analisis,
        recomendaciones: [
          actividadesProximas.length === 0 ? 'Considerar programar más actividades' : null,
          obras.some(o => o.restaurationSchedule?.status === 'En proceso') ? 
            'Coordinar actividades con trabajos de restauración en curso' : null,
          'Evaluar condiciones ambientales para obras presentes'
        ].filter(Boolean)
      }, 'Análisis básico del espacio (sin IA)');
    }
    
    // Crear consulta específica para el espacio
    const query = `Analiza en detalle el espacio "${espacio.elementName}" ubicado en ${espacio.location}. 
                   Evalúa su uso histórico, actividades programadas, obras en restauración y proporciona 
                   recomendaciones para optimizar su gestión considerando la conservación del patrimonio.`;
    
    const resultado = await spaceAgent.processQueryWithData(query, apiKey, {
      specificSpace: espacio,
      activities: actividades,
      artworks: obras
    });
    
    return sendSuccess(res, {
      espacio,
      actividades: actividades.slice(0, 10),
      obras: obras.slice(0, 10),
      ...resultado
    });
    
  } catch (error) {
    return handleError(res, error, 'Error al analizar espacio específico');
  }
};

// Recomendar distribución de obras
exports.recomendarDistribucionObras = async (req, res) => {
  try {
    const apiKey = getAnthropicApiKey(req);
    
    if (req.simulationMode || !apiKey) {
      const [obras, espacios, actividades] = await Promise.all([
        ArtCollectionItem.find()
          .select('name type spaceGuid spaceName restaurationSchedule conservationState')
          .lean(),
        
        BimElementInfo.find({ category: 'Spaces' })
          .select('elementName elementUuid location specifications')
          .lean(),
        
        SpaceSchedule.find({
          startDate: { $gte: new Date() }
        })
          .select('spaceGuid spaceName activityType estimatedAttendance')
          .lean()
      ]);
      
      // Análisis de distribución actual
      const distribucionActual = {};
      obras.forEach(obra => {
        if (!distribucionActual[obra.spaceGuid]) {
          distribucionActual[obra.spaceGuid] = {
            espacioNombre: obra.spaceName,
            obras: [],
            cargaTotal: 0
          };
        }
        distribucionActual[obra.spaceGuid].obras.push({
          nombre: obra.name,
          tipo: obra.type,
          estado: obra.restaurationSchedule?.status
        });
        distribucionActual[obra.spaceGuid].cargaTotal++;
      });
      
      // Identificar espacios sobrecargados y subutilizados
      const espaciosSobrecargados = Object.entries(distribucionActual)
        .filter(([_, data]) => data.cargaTotal > 5)
        .map(([guid, data]) => ({
          guid,
          nombre: data.espacioNombre,
          cantidadObras: data.cargaTotal
        }));
      
      const espaciosDisponibles = espacios.filter(e => 
        !distribucionActual[e.elementUuid] || 
        distribucionActual[e.elementUuid].cargaTotal < 3
      );
      
      const recomendaciones = {
        redistribucion: espaciosSobrecargados.map(e => ({
          espacio: e.nombre,
          accion: `Redistribuir ${e.cantidadObras - 3} obras a otros espacios`,
          prioridad: 'Alta'
        })),
        
        espaciosOptimos: espaciosDisponibles.slice(0, 5).map(e => ({
          nombre: e.elementName,
          ubicacion: e.location,
          capacidadDisponible: 3 - (distribucionActual[e.elementUuid]?.cargaTotal || 0)
        })),
        
        consideraciones: [
          'Agrupar obras por tipo y requisitos de conservación similares',
          'Evitar espacios con alta afluencia de público para obras delicadas',
          'Considerar accesibilidad para equipos de restauración',
          'Mantener condiciones ambientales estables'
        ]
      };
      
      return sendSimulationResponse(res, {
        resultado: '[ANÁLISIS BÁSICO] Distribución de obras en espacios',
        distribucionActual: Object.values(distribucionActual).slice(0, 10),
        espaciosSobrecargados,
        espaciosDisponibles: espaciosDisponibles.length,
        recomendaciones
      });
    }
    
    const resultado = await spaceAgent.recomendarDistribucionObras(apiKey);
    return res.status(200).json({
      ...resultado,
      timestamp: new Date().toISOString()
    });
    
  } catch (error) {
    return handleError(res, error, 'Error al recomendar distribución de obras');
  }
};

// Planificar mantenimiento de espacios
exports.planificarMantenimientoEspacios = async (req, res) => {
  try {
    const apiKey = getAnthropicApiKey(req);
    
    if (req.simulationMode || !apiKey) {
      const [espacios, actividades, obras] = await Promise.all([
        BimElementInfo.find({ category: 'Spaces' })
          .select('elementName elementUuid location lastMaintenanceDate')
          .lean(),
        
        SpaceSchedule.find({
          startDate: { $gte: new Date() }
        })
          .limit(100)
          .lean(),
        
        ArtCollectionItem.find({
          'restaurationSchedule.status': { $in: ['Pendiente', 'En proceso'] }
        })
          .select('spaceGuid spaceName restaurationSchedule')
          .lean()
      ]);
      
      // Calcular prioridades de mantenimiento
      const espaciosConPrioridad = espacios.map(espacio => {
        const actividadesEspacio = actividades.filter(a => a.spaceGuid === espacio.elementUuid);
        const obrasEspacio = obras.filter(o => o.spaceGuid === espacio.elementUuid);
        
        let prioridad = 0;
        
        // Factor 1: Tiempo desde último mantenimiento
        if (espacio.lastMaintenanceDate) {
          const diasDesdeMantenimiento = Math.floor(
            (new Date() - new Date(espacio.lastMaintenanceDate)) / (1000 * 60 * 60 * 24)
          );
          if (diasDesdeMantenimiento > 180) prioridad += 3;
          else if (diasDesdeMantenimiento > 90) prioridad += 2;
          else if (diasDesdeMantenimiento > 30) prioridad += 1;
        } else {
          prioridad += 4; // Sin registro de mantenimiento
        }
        
        // Factor 2: Intensidad de uso
        prioridad += Math.min(actividadesEspacio.length, 3);
        
        // Factor 3: Presencia de obras
        if (obrasEspacio.length > 0) prioridad += 2;
        
        return {
          espacio: espacio.elementName,
          ubicacion: espacio.location,
          prioridad,
          factores: {
            diasSinMantenimiento: espacio.lastMaintenanceDate ? 
              Math.floor((new Date() - new Date(espacio.lastMaintenanceDate)) / (1000 * 60 * 60 * 24)) : 'Sin registro',
            actividadesProgramadas: actividadesEspacio.length,
            obrasPresentes: obrasEspacio.length
          }
        };
      }).sort((a, b) => b.prioridad - a.prioridad);
      
      // Generar calendario sugerido
      const calendarioSugerido = [];
      const fechaInicio = new Date();
      fechaInicio.setDate(fechaInicio.getDate() + 7); // Empezar en una semana
      
      espaciosConPrioridad.slice(0, 10).forEach((esp, index) => {
        const fechaMantenimiento = new Date(fechaInicio);
        fechaMantenimiento.setDate(fechaInicio.getDate() + (index * 7)); // Uno por semana
        
        calendarioSugerido.push({
          espacio: esp.espacio,
          fechaSugerida: fechaMantenimiento.toISOString().split('T')[0],
          prioridad: esp.prioridad > 6 ? 'Urgente' : esp.prioridad > 3 ? 'Alta' : 'Normal',
          duracionEstimada: '4 horas',
          tipo: 'Mantenimiento preventivo'
        });
      });
      
      return sendSimulationResponse(res, {
        resultado: '[PLANIFICACIÓN BÁSICA] Mantenimiento de espacios',
        espaciosPrioritarios: espaciosConPrioridad.slice(0, 10),
        calendarioSugerido,
        resumen: {
          espaciosCriticos: espaciosConPrioridad.filter(e => e.prioridad > 6).length,
          espaciosSinMantenimiento: espacios.filter(e => !e.lastMaintenanceDate).length,
          recomendaciones: [
            'Establecer ventanas de mantenimiento fijas mensuales',
            'Coordinar con calendario de actividades para minimizar interrupciones',
            'Priorizar espacios con obras de alto valor patrimonial',
            'Implementar checklist estandarizado de mantenimiento'
          ]
        }
      });
    }
    
    const resultado = await spaceAgent.planificarMantenimientoEspacios(apiKey);
    return res.status(200).json({
      ...resultado,
      timestamp: new Date().toISOString()
    });
    
  } catch (error) {
    return handleError(res, error, 'Error al planificar mantenimiento');
  }
};

// Análisis de tendencias de uso
exports.analizarTendenciasUso = async (req, res) => {
  try {
    const { periodo = '6meses' } = req.query;
    
    const mesesAnalisis = {
      '3meses': 3,
      '6meses': 6,
      '1año': 12,
      '2años': 24
    }[periodo] || 6;
    
    const fechaInicio = new Date();
    fechaInicio.setMonth(fechaInicio.getMonth() - mesesAnalisis);
    
    // Obtener datos históricos
    const [actividadesHistoricas, obrasHistoricas] = await Promise.all([
      SpaceSchedule.find({
        startDate: { $gte: fechaInicio }
      })
        .select('activityType spaceName spaceGuid startDate estimatedAttendance')
        .lean(),
      
      ArtCollectionItem.find({
        'restaurationSchedule.startDate': { $gte: fechaInicio }
      })
        .select('type spaceGuid restaurationSchedule')
        .lean()
    ]);
    
    // Análisis por mes
    const tendenciasPorMes = {};
    
    actividadesHistoricas.forEach(actividad => {
      const mes = new Date(actividad.startDate).toISOString().substring(0, 7);
      if (!tendenciasPorMes[mes]) {
        tendenciasPorMes[mes] = {
          actividades: 0,
          asistenciaTotal: 0,
          tiposActividad: {}
        };
      }
      
      tendenciasPorMes[mes].actividades++;
      tendenciasPorMes[mes].asistenciaTotal += actividad.estimatedAttendance || 0;
      
      if (!tendenciasPorMes[mes].tiposActividad[actividad.activityType]) {
        tendenciasPorMes[mes].tiposActividad[actividad.activityType] = 0;
      }
      tendenciasPorMes[mes].tiposActividad[actividad.activityType]++;
    });
    
    // Espacios más utilizados
    const usoEspacios = {};
    actividadesHistoricas.forEach(actividad => {
      if (!usoEspacios[actividad.spaceName]) {
        usoEspacios[actividad.spaceName] = 0;
      }
      usoEspacios[actividad.spaceName]++;
    });
    
    const espaciosMasUsados = Object.entries(usoEspacios)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10);
    
    // Identificar patrones
    const meses = Object.keys(tendenciasPorMes).sort();
    const tendenciaActividades = meses.map(mes => tendenciasPorMes[mes].actividades);
    const promedioActividades = tendenciaActividades.reduce((a, b) => a + b, 0) / tendenciaActividades.length;
    
    const tendencias = {
      periodo: `Últimos ${mesesAnalisis} meses`,
      resumen: {
        totalActividades: actividadesHistoricas.length,
        promedioMensual: promedioActividades.toFixed(1),
        mesesAnalizados: meses.length
      },
      
      evolucionMensual: meses.map(mes => ({
        mes,
        actividades: tendenciasPorMes[mes].actividades,
        asistenciaPromedio: tendenciasPorMes[mes].actividades > 0 ?
          (tendenciasPorMes[mes].asistenciaTotal / tendenciasPorMes[mes].actividades).toFixed(0) : 0
      })),
      
      espaciosMasUtilizados: espaciosMasUsados,
      
      patronesIdentificados: {
        tendenciaGeneral: tendenciaActividades[tendenciaActividades.length - 1] > promedioActividades ? 
          'Creciente' : 'Decreciente',
        mesConMasActividad: meses.reduce((max, mes) => 
          tendenciasPorMes[mes].actividades > tendenciasPorMes[max].actividades ? mes : max
        ),
        tipoActividadPredominante: Object.entries(
          actividadesHistoricas.reduce((acc, act) => {
            acc[act.activityType] = (acc[act.activityType] || 0) + 1;
            return acc;
          }, {})
        ).sort((a, b) => b[1] - a[1])[0]?.[0] || 'No definido'
      },
      
      proyecciones: {
        proximosMeses: 'Basado en tendencias, se esperan ' + 
          Math.round(promedioActividades * 1.1) + ' actividades mensuales',
        espaciosRecomendados: espaciosMasUsados.slice(0, 3).map(([nombre]) => nombre)
      }
    };
    
    return sendSuccess(res, {
      data: tendencias,
      message: 'Análisis de tendencias de uso completado'
    });
    
  } catch (error) {
    return handleError(res, error, 'Error al analizar tendencias');
  }
};

// Exportar todas las funciones
module.exports = {
  test: exports.test,
  procesarConsultaDinamica: exports.procesarConsultaDinamica,
  analizarOcupacionEspacios: exports.analizarOcupacionEspacios,
  detectarConflictosActividades: exports.detectarConflictosActividades,
  optimizarCalendarioActividades: exports.optimizarCalendarioActividades,
  evaluarRiesgosPatrimonio: exports.evaluarRiesgosPatrimonio,
  generarInformeProductividad: exports.generarInformeProductividad,
  obtenerEstadisticasGenerales: exports.obtenerEstadisticasGenerales,
  buscarEspacios: exports.buscarEspacios,
  analizarEspacioEspecifico: exports.analizarEspacioEspecifico,
  recomendarDistribucionObras: exports.recomendarDistribucionObras,
  planificarMantenimientoEspacios: exports.planificarMantenimientoEspacios,
  analizarTendenciasUso: exports.analizarTendenciasUso
};