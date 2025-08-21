// controller/enhancedPredictiveController.js
const { getAnthropicApiKey } = require('../middlewares/anthropicMiddleware');
const EnhancedPredictiveAgent = require('../utils/predictiveAgent');
const BimElementInfo = require('../model/bimElementInfo');

// Instancia del agente mejorado
const predictiveAgent = new EnhancedPredictiveAgent();

// Función helper para manejar errores de manera consistente
const handleError = (res, error, customMessage = null) => {
  console.error('Error en controlador:', error);
  return res.status(500).json({
    status: 'error',
    message: customMessage || error.message || 'Error interno del servidor',
    timestamp: new Date().toISOString()
  });
};

// Función helper para respuestas exitosas
const sendSuccess = (res, data, message = null) => {
  return res.status(200).json({
    status: 'success',
    ...(message && { message }),
    ...data,
    timestamp: new Date().toISOString()
  });
};

// Función helper para modo simulación
const sendSimulationResponse = (res, data, message = 'Respuesta en modo simulación') => {
  return res.status(200).json({
    status: 'success',
    message,
    ...data,
    simulacion: true,
    timestamp: new Date().toISOString()
  });
};

// Ruta de prueba
exports.test = (req, res) => {
  try {
    const apiKey = getAnthropicApiKey(req);
    
    return sendSuccess(res, {
      message: 'Enhanced Predictive Agent funcionando correctamente',
      apiKeyConfigured: !!apiKey,
      simulationMode: req.simulationMode || false,
      features: [
        'Análisis dinámico de consultas',
        'Integración completa con MongoDB',
        'Respuestas basadas en datos reales',
        'Análisis de patrones y tendencias',
        'Recomendaciones específicas'
      ]
    });
  } catch (error) {
    return handleError(res, error, 'Error en test del sistema');
  }
};

// Procesar consulta dinámica con análisis de datos
exports.procesarConsultaDinamica = async (req, res) => {
  try {
    const { query } = req.body;
    
    // Validación de entrada
    if (!query || typeof query !== 'string' || query.trim().length === 0) {
      return res.status(400).json({
        status: 'error',
        message: 'La consulta es requerida y debe ser un texto válido',
        timestamp: new Date().toISOString()
      });
    }
    
    console.log('📝 Consulta dinámica recibida:', query.substring(0, 100) + '...');
    
    const apiKey = getAnthropicApiKey(req);
    
    // Modo simulación o sin API key
    if (req.simulationMode || !apiKey) {
      console.log('⚠️ Modo simulación activado');
      
      try {
        // Intentar obtener datos reales de la DB para mostrar en simulación
        const [totalEquipos, equiposVencidos] = await Promise.all([
          BimElementInfo.countDocuments(),
          BimElementInfo.countDocuments({
            nextMaintenanceDate: { $lt: new Date() }
          })
        ]);
        
        return sendSimulationResponse(res, {
          resultado: `[SIMULACIÓN] Análisis para: "${query.substring(0, 50)}..."\n\nDatos disponibles:\n- Total de equipos: ${totalEquipos}\n- Equipos con mantenimiento vencido: ${equiposVencidos}\n\nPara análisis completo con IA, configura la API key de Claude.`,
          datosAnalizados: {
            equiposConsultados: totalEquipos,
            modo: 'simulacion'
          }
        });
      } catch (dbError) {
        console.warn('Error al acceder a la base de datos en modo simulación:', dbError.message);
        return sendSimulationResponse(res, {
          resultado: `[SIMULACIÓN] Respuesta para: "${query.substring(0, 50)}...". Para respuestas reales con análisis de datos, configura la API key de Claude y verifica la conexión a MongoDB.`,
          datosAnalizados: {
            modo: 'simulacion_sin_db'
          }
        });
      }
    }
    
    // Procesar con el agente mejorado
    const resultado = await predictiveAgent.processQueryWithData(query, apiKey);
    
    return res.status(200).json({
      ...resultado,
      timestamp: new Date().toISOString()
    });
    
  } catch (error) {
    return handleError(res, error, 'Error al procesar la consulta dinámica');
  }
};

// Análisis específico de mantenimiento vencido
exports.analizarMantenimientoVencido = async (req, res) => {
  try {
    const apiKey = getAnthropicApiKey(req);
    
    if (req.simulationMode || !apiKey) {
      const equiposVencidos = await BimElementInfo.find({
        nextMaintenanceDate: { $lt: new Date() }
      })
      .select('elementName elementType category location nextMaintenanceDate')
      .limit(10)
      .sort({ nextMaintenanceDate: 1 })
      .lean();
      
      return sendSimulationResponse(res, {
        resultado: `[DATOS REALES] Equipos con mantenimiento vencido: ${equiposVencidos.length}`,
        equipos: equiposVencidos,
        resumen: {
          total: equiposVencidos.length,
          masUrgente: equiposVencidos[0] || null
        }
      });
    }
    
    const resultado = await predictiveAgent.consultarMantenimientoVencido(apiKey);
    return res.status(200).json({
      ...resultado,
      timestamp: new Date().toISOString()
    });
    
  } catch (error) {
    return handleError(res, error, 'Error al analizar mantenimiento vencido');
  }
};

// Análisis de costos por categoría
exports.analizarCostos = async (req, res) => {
  try {
    const { category } = req.query;
    const apiKey = getAnthropicApiKey(req);
    
    // Validar categoría si se proporciona
    const categoriasValidas = ['HVAC', 'Sensors', 'Electrical', 'Lighting'];
    if (category && !categoriasValidas.includes(category)) {
      return res.status(400).json({
        status: 'error',
        message: `Categoría inválida. Categorías válidas: ${categoriasValidas.join(', ')}`,
        timestamp: new Date().toISOString()
      });
    }
    
    if (req.simulationMode || !apiKey) {
      const filters = category ? { category } : {};
      filters.cost = { $exists: true, $ne: null, $gt: 0 }; // Asegurar que el costo sea válido
      
      const resumenCostos = await BimElementInfo.aggregate([
        { $match: filters },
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
      ]);
      
      const resultado = resumenCostos[0] || { 
        totalInversion: 0, 
        costoPromedio: 0, 
        costoMinimo: 0,
        costoMaximo: 0,
        equipos: 0 
      };
      
      return sendSimulationResponse(res, {
        resultado: `[DATOS REALES] Análisis de costos ${category || 'general'}`,
        resumen: resultado,
        categoria: category || 'todas'
      });
    }
    
    const resultado = await predictiveAgent.analizarCostos(category, apiKey);
    return res.status(200).json({
      ...resultado,
      timestamp: new Date().toISOString()
    });
    
  } catch (error) {
    return handleError(res, error, 'Error al analizar costos');
  }
};

// Generar calendario de mantenimiento
exports.generarCalendarioMantenimiento = async (req, res) => {
  try {
    const { periodo = 'trimestral' } = req.query;
    const apiKey = getAnthropicApiKey(req);
    
    // Validar período
    const periodosValidos = ['mensual', 'trimestral', 'semestral', 'anual'];
    if (!periodosValidos.includes(periodo)) {
      return res.status(400).json({
        status: 'error',
        message: `Período inválido. Períodos válidos: ${periodosValidos.join(', ')}`,
        timestamp: new Date().toISOString()
      });
    }
    
    if (req.simulationMode || !apiKey) {
      const hoy = new Date();
      const fechaLimite = new Date();
      
      // Calcular fecha límite según período
      const mesesPorPeriodo = {
        mensual: 1,
        trimestral: 3,
        semestral: 6,
        anual: 12
      };
      
      fechaLimite.setMonth(hoy.getMonth() + mesesPorPeriodo[periodo]);
      
      const equiposCalendario = await BimElementInfo.find({
        nextMaintenanceDate: { 
          $gte: hoy, 
          $lte: fechaLimite 
        }
      })
      .select('elementName elementType category location nextMaintenanceDate maintenanceFrequency')
      .sort({ nextMaintenanceDate: 1 })
      .limit(50) // Aumentar límite para calendario
      .lean();
      
      // Agrupar por mes para mejor visualización
      const equiposPorMes = {};
      equiposCalendario.forEach(equipo => {
        if (equipo.nextMaintenanceDate) {
          const mes = new Date(equipo.nextMaintenanceDate).toISOString().substring(0, 7);
          if (!equiposPorMes[mes]) equiposPorMes[mes] = [];
          equiposPorMes[mes].push(equipo);
        }
      });
      
      return sendSimulationResponse(res, {
        resultado: `[DATOS REALES] Calendario de mantenimiento ${periodo}`,
        equipos: equiposCalendario,
        equiposPorMes,
        periodo,
        totalEquipos: equiposCalendario.length,
        rangoFechas: {
          inicio: hoy.toISOString().split('T')[0],
          fin: fechaLimite.toISOString().split('T')[0]
        }
      });
    }
    
    const resultado = await predictiveAgent.generarCalendarioMantenimiento(periodo, apiKey);
    return res.status(200).json({
      ...resultado,
      timestamp: new Date().toISOString()
    });
    
  } catch (error) {
    return handleError(res, error, 'Error al generar calendario de mantenimiento');
  }
};

// Obtener estadísticas generales del sistema
exports.obtenerEstadisticasGenerales = async (req, res) => {
  try {
    const hoy = new Date();
    const fechaProxima = new Date();
    fechaProxima.setDate(hoy.getDate() + 30);
    
    // Ejecutar todas las consultas en paralelo para mejor rendimiento
    const [
      totalEquipos,
      categorias,
      tipos,
      fabricantes,
      equiposVencidos,
      equiposProximos,
      equiposProgramados,
      equiposSinProgramar,
      estadisticasPorCategoria,
      estadisticasCostos,
      fabricantesPrincipales
    ] = await Promise.all([
      BimElementInfo.countDocuments(),
      BimElementInfo.distinct('category'),
      BimElementInfo.distinct('elementType'),
      BimElementInfo.distinct('manufacturer'),
      BimElementInfo.countDocuments({
        nextMaintenanceDate: { $lt: hoy }
      }),
      BimElementInfo.countDocuments({
        nextMaintenanceDate: { $gte: hoy, $lte: fechaProxima }
      }),
      BimElementInfo.countDocuments({
        nextMaintenanceDate: { $gt: fechaProxima }
      }),
      BimElementInfo.countDocuments({
        $or: [
          { nextMaintenanceDate: { $exists: false } },
          { nextMaintenanceDate: null }
        ]
      }),
      BimElementInfo.aggregate([
        {
          $group: {
            _id: '$category',
            cantidad: { $sum: 1 },
            conMantenimientoVencido: {
              $sum: {
                $cond: [
                  { $lt: ['$nextMaintenanceDate', hoy] },
                  1,
                  0
                ]
              }
            }
          }
        },
        { $sort: { cantidad: -1 } }
      ]),
      BimElementInfo.aggregate([
        {
          $match: { cost: { $exists: true, $ne: null, $gt: 0 } }
        },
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
      BimElementInfo.aggregate([
        {
          $match: { manufacturer: { $exists: true, $ne: null, $ne: '' } }
        },
        {
          $group: {
            _id: '$manufacturer',
            cantidad: { $sum: 1 }
          }
        },
        { $sort: { cantidad: -1 } },
        { $limit: 10 } // Aumentar a 10 fabricantes principales
      ])
    ]);
    
    const estadisticas = {
      totales: {
        equipos: totalEquipos,
        categorias: categorias.filter(Boolean), // Filtrar valores nulos
        tipos: tipos.filter(Boolean),
        fabricantes: fabricantes.filter(Boolean)
      },
      
      mantenimiento: {
        vencidos: equiposVencidos,
        proximos: equiposProximos,
        programados: equiposProgramados,
        sinProgramar: equiposSinProgramar,
        porcentajes: {
          vencidos: totalEquipos > 0 ? ((equiposVencidos / totalEquipos) * 100).toFixed(1) : 0,
          proximos: totalEquipos > 0 ? ((equiposProximos / totalEquipos) * 100).toFixed(1) : 0,
          programados: totalEquipos > 0 ? ((equiposProgramados / totalEquipos) * 100).toFixed(1) : 0,
          sinProgramar: totalEquipos > 0 ? ((equiposSinProgramar / totalEquipos) * 100).toFixed(1) : 0
        }
      },
      
      porCategoria: estadisticasPorCategoria,
      
      costos: estadisticasCostos[0] || { 
        totalInversion: 0, 
        costoPromedio: 0, 
        costoMinimo: 0,
        costoMaximo: 0,
        equipos: 0 
      },
      
      fabricantesPrincipales,
      
      resumen: {
        alertas: {
          mantenimientoVencido: equiposVencidos > 0,
          mantenimientoProximo: equiposProximos > 0,
          equiposSinProgramar: equiposSinProgramar > 0
        },
        indicadores: {
          saludGeneral: equiposVencidos === 0 ? 'Buena' : equiposVencidos < 5 ? 'Aceptable' : 'Requiere atención',
          coberturaProgramacion: totalEquipos > 0 ? (((totalEquipos - equiposSinProgramar) / totalEquipos) * 100).toFixed(1) : 0
        }
      }
    };
    
    return sendSuccess(res, {
      data: estadisticas,
      message: 'Estadísticas generales obtenidas correctamente'
    });
    
  } catch (error) {
    return handleError(res, error, 'Error al obtener estadísticas generales');
  }
};

// Buscar equipos específicos
exports.buscarEquipos = async (req, res) => {
  try {
    const { 
      search, 
      category, 
      elementType, 
      location, 
      manufacturer,
      maintenanceStatus,
      limit = 20,
      skip = 0 
    } = req.query;
    
    // Validaciones
    const limitNum = Math.min(parseInt(limit) || 20, 100); // Máximo 100 resultados
    const skipNum = Math.max(parseInt(skip) || 0, 0);
    
    // Construir filtros
    const filters = {};
    
    if (search && search.trim()) {
      const searchRegex = new RegExp(search.trim(), 'i');
      filters.$or = [
        { elementName: searchRegex },
        { elementType: searchRegex },
        { location: searchRegex },
        { manufacturer: searchRegex }
      ];
    }
    
    if (category) filters.category = category;
    if (elementType) filters.elementType = elementType;
    if (location && location.trim()) {
      filters.location = { $regex: location.trim(), $options: 'i' };
    }
    if (manufacturer && manufacturer.trim()) {
      filters.manufacturer = { $regex: manufacturer.trim(), $options: 'i' };
    }
    
    // Filtro por estado de mantenimiento
    if (maintenanceStatus) {
      const hoy = new Date();
      const fechaProxima = new Date();
      fechaProxima.setDate(hoy.getDate() + 30);
      
      switch (maintenanceStatus) {
        case 'vencido':
          filters.nextMaintenanceDate = { $lt: hoy };
          break;
        case 'proximo':
          filters.nextMaintenanceDate = { $gte: hoy, $lte: fechaProxima };
          break;
        case 'programado':
          filters.nextMaintenanceDate = { $gt: fechaProxima };
          break;
        case 'sinProgramar':
          filters.$or = [
            { nextMaintenanceDate: { $exists: false } },
            { nextMaintenanceDate: null }
          ];
          break;
        default:
          return res.status(400).json({
            status: 'error',
            message: 'Estado de mantenimiento inválido. Valores válidos: vencido, proximo, programado, sinProgramar',
            timestamp: new Date().toISOString()
          });
      }
    }
    
    // Ejecutar búsqueda y conteo en paralelo
    const [equipos, total] = await Promise.all([
      BimElementInfo.find(filters)
        .limit(limitNum)
        .skip(skipNum)
        .sort({ nextMaintenanceDate: 1, elementName: 1 })
        .lean(),
      BimElementInfo.countDocuments(filters)
    ]);
    
    return sendSuccess(res, {
      data: {
        equipos,
        total,
        limit: limitNum,
        skip: skipNum,
        hasMore: total > (skipNum + equipos.length),
        filtrosAplicados: filters
      },
      message: `${equipos.length} equipos encontrados de ${total} total`
    });
    
  } catch (error) {
    return handleError(res, error, 'Error al buscar equipos');
  }
};

// Análisis de un equipo específico por UUID
exports.analizarEquipoEspecifico = async (req, res) => {
  try {
    const { elementUuid } = req.params;
    
    // Validar UUID
    if (!elementUuid || elementUuid.trim().length === 0) {
      return res.status(400).json({
        status: 'error',
        message: 'UUID del elemento es requerido',
        timestamp: new Date().toISOString()
      });
    }
    
    const apiKey = getAnthropicApiKey(req);
    
    // Buscar el equipo
    const equipo = await BimElementInfo.findOne({ elementUuid: elementUuid.trim() }).lean();
    
    if (!equipo) {
      return res.status(404).json({
        status: 'error',
        message: 'Equipo no encontrado',
        elementUuid,
        timestamp: new Date().toISOString()
      });
    }
    
    if (req.simulationMode || !apiKey) {
      // Análisis básico sin IA
      const hoy = new Date();
      let estadoMantenimiento = 'programado';
      let diasHastaMantenimiento = null;
      
      if (!equipo.nextMaintenanceDate) {
        estadoMantenimiento = 'sinProgramar';
      } else {
        const fechaMantenimiento = new Date(equipo.nextMaintenanceDate);
        diasHastaMantenimiento = Math.ceil((fechaMantenimiento - hoy) / (1000 * 60 * 60 * 24));
        
        if (fechaMantenimiento < hoy) {
          estadoMantenimiento = 'vencido';
        } else if (diasHastaMantenimiento <= 30) {
          estadoMantenimiento = 'proximo';
        }
      }
      
      // Calcular edad del equipo
      let edadEquipo = null;
      if (equipo.installationDate) {
        const fechaInstalacion = new Date(equipo.installationDate);
        edadEquipo = Math.floor((hoy - fechaInstalacion) / (1000 * 60 * 60 * 24 * 365));
      }
      
      return sendSimulationResponse(res, {
        equipo,
        analisis: {
          estadoMantenimiento,
          diasHastaMantenimiento,
          edadEquipo,
          ultimoMantenimiento: equipo.lastMaintenanceDate ? 
            Math.floor((hoy - new Date(equipo.lastMaintenanceDate)) / (1000 * 60 * 60 * 24)) : null,
          garantiaVigente: equipo.warrantyExpiration ? 
            new Date(equipo.warrantyExpiration) > hoy : false
        },
        recomendacionesBasicas: [
          estadoMantenimiento === 'vencido' ? 'Programar mantenimiento urgente' : null,
          estadoMantenimiento === 'proximo' ? 'Preparar mantenimiento próximo' : null,
          edadEquipo && edadEquipo > 10 ? 'Evaluar reemplazo por antigüedad' : null
        ].filter(Boolean)
      }, 'Análisis básico del equipo (sin IA)');
    }
    
    // Crear consulta específica para el equipo
    const query = `Analiza en detalle el equipo "${equipo.elementName}" (${equipo.elementType}) ubicado en ${equipo.location}. 
                   Proporciona recomendaciones específicas de mantenimiento, identifica posibles riesgos y sugiere optimizaciones.`;
    
    const resultado = await predictiveAgent.processQueryWithData(query, apiKey, {
      specificElement: equipo
    });
    
    return sendSuccess(res, {
      equipo,
      ...resultado
    });
    
  } catch (error) {
    return handleError(res, error, 'Error al analizar equipo específico');
  }
};

// Identificar patrones de fallos
exports.identificarPatronesFallos = async (req, res) => {
  try {
    const apiKey = getAnthropicApiKey(req);
    
    if (req.simulationMode || !apiKey) {
      // Análisis básico de patrones sin IA
      const equiposConHistorial = await BimElementInfo.find({
        'history.0': { $exists: true }
      })
      .select('elementName elementType category history manufacturer installationDate')
      .limit(20)
      .lean();
      
      const patronesBasicos = equiposConHistorial.map(equipo => {
        const eventosReparacion = equipo.history.filter(evento => 
          evento.action === 'repair' || evento.action === 'replacement'
        );
        
        const ultimoEvento = equipo.history[equipo.history.length - 1];
        
        return {
          equipo: equipo.elementName,
          tipo: equipo.elementType,
          categoria: equipo.category,
          fabricante: equipo.manufacturer,
          totalEventos: equipo.history.length,
          eventosReparacion: eventosReparacion.length,
          frecuenciaFallos: eventosReparacion.length > 0 ? 
            (eventosReparacion.length / ((new Date() - new Date(equipo.installationDate || new Date('2020-01-01'))) / (1000 * 60 * 60 * 24 * 365))).toFixed(2) : 0,
          ultimoEvento,
          riesgo: eventosReparacion.length > 3 ? 'Alto' : eventosReparacion.length > 1 ? 'Medio' : 'Bajo'
        };
      });
      
      // Agrupar por tipo de equipo
      const patronesPorTipo = {};
      patronesBasicos.forEach(patron => {
        if (!patronesPorTipo[patron.tipo]) {
          patronesPorTipo[patron.tipo] = [];
        }
        patronesPorTipo[patron.tipo].push(patron);
      });
      
      return sendSimulationResponse(res, {
        resultado: '[ANÁLISIS BÁSICO] Patrones identificados en equipos con historial',
        patrones: patronesBasicos,
        patronesPorTipo,
        resumen: {
          equiposAnalizados: equiposConHistorial.length,
          equiposAltoRiesgo: patronesBasicos.filter(p => p.riesgo === 'Alto').length,
          tiposProblematicos: Object.keys(patronesPorTipo).filter(tipo => 
            patronesPorTipo[tipo].some(p => p.riesgo === 'Alto')
          )
        }
      });
    }
    
    const resultado = await predictiveAgent.identificarPatronesFallos(apiKey);
    return res.status(200).json({
      ...resultado,
      timestamp: new Date().toISOString()
    });
    
  } catch (error) {
    return handleError(res, error, 'Error al identificar patrones de fallos');
  }
};

// Recomendaciones de mejoras
exports.recomendarMejoras = async (req, res) => {
  try {
    const apiKey = getAnthropicApiKey(req);
    
    if (req.simulationMode || !apiKey) {
      // Ejecutar análisis en paralelo
      const [
        equiposVencidos,
        equiposAntiguos,
        equiposSinMantenimiento,
        equiposAltoCoste,
        totalEquipos
      ] = await Promise.all([
        BimElementInfo.countDocuments({
          nextMaintenanceDate: { $lt: new Date() }
        }),
        BimElementInfo.countDocuments({
          installationDate: { $lt: new Date('2020-01-01') }
        }),
        BimElementInfo.countDocuments({
          $or: [
            { nextMaintenanceDate: { $exists: false } },
            { nextMaintenanceDate: null }
          ]
        }),
        BimElementInfo.countDocuments({
          cost: { $gt: 10000 }
        }),
        BimElementInfo.countDocuments()
      ]);
      
      const estadisticasBasicas = {
        equiposVencidos,
        equiposAntiguos,
        equiposSinMantenimiento,
        equiposAltoCoste,
        totalEquipos
      };
      
      // Generar recomendaciones basadas en estadísticas
      const recomendaciones = [
        equiposVencidos > 0 ? `Actualizar calendario de mantenimiento para ${equiposVencidos} equipos vencidos` : null,
        equiposAntiguos > 0 ? `Evaluar reemplazo de ${equiposAntiguos} equipos instalados antes de 2020` : null,
        equiposSinMantenimiento > 0 ? `Programar mantenimiento para ${equiposSinMantenimiento} equipos sin programación` : null,
        equiposAltoCoste > 0 ? `Implementar monitoreo especial para ${equiposAltoCoste} equipos de alto valor` : null,
        'Implementar sistema de monitoreo predictivo con IoT',
        'Establecer contratos de mantenimiento preventivo',
        'Crear programa de capacitación para personal técnico'
      ].filter(Boolean);
      
      const prioridades = [
        { nivel: 'Alta', items: equiposVencidos },
        { nivel: 'Media', items: equiposAntiguos + equiposSinMantenimiento },
        { nivel: 'Baja', items: totalEquipos - equiposVencidos - equiposAntiguos - equiposSinMantenimiento }
      ];
      
      return sendSimulationResponse(res, {
        resultado: '[RECOMENDACIONES BÁSICAS] Basadas en análisis estadístico',
        estadisticas: estadisticasBasicas,
        recomendaciones,
        prioridades,
        indicadores: {
          saludGeneral: equiposVencidos === 0 ? 'Buena' : equiposVencidos < 5 ? 'Regular' : 'Crítica',
          porcentajeVencidos: totalEquipos > 0 ? ((equiposVencidos / totalEquipos) * 100).toFixed(1) : 0,
          equiposModernos: totalEquipos - equiposAntiguos,
          coberturaProgramacion: totalEquipos > 0 ? (((totalEquipos - equiposSinMantenimiento) / totalEquipos) * 100).toFixed(1) : 0
        }
      });
    }
    
    const resultado = await predictiveAgent.recomendarMejoras(apiKey);
    return res.status(200).json({
      ...resultado,
      timestamp: new Date().toISOString()
    });
    
  } catch (error) {
    return handleError(res, error, 'Error al generar recomendaciones de mejoras');
  }
};

// Análisis de eficiencia energética
exports.analizarEficienciaEnergetica = async (req, res) => {
  try {
    const apiKey = getAnthropicApiKey(req);
    
    if (req.simulationMode || !apiKey) {
      // Análisis básico de eficiencia energética sin IA
      const [
        equiposHVAC,
        equiposElectricos,
        equiposIluminacion,
        equiposSensores,
        equiposAntiguos,
        totalEquipos
      ] = await Promise.all([
        BimElementInfo.countDocuments({ category: 'HVAC' }),
        BimElementInfo.countDocuments({ category: 'Electrical' }),
        BimElementInfo.countDocuments({ category: 'Lighting' }),
        BimElementInfo.countDocuments({ category: 'Sensors' }),
        BimElementInfo.countDocuments({
          category: { $in: ['HVAC', 'Electrical', 'Lighting'] },
          installationDate: { $lt: new Date('2018-01-01') }
        }),
        BimElementInfo.countDocuments({
          category: { $in: ['HVAC', 'Electrical', 'Lighting'] }
        })
      ]);
      
      // Obtener algunos equipos específicos para análisis
      const equiposEnergeticos = await BimElementInfo.find({
        category: { $in: ['HVAC', 'Electrical', 'Lighting'] },
        $or: [
          { elementType: { $regex: 'LED', $options: 'i' } },
          { elementType: { $regex: 'Chiller', $options: 'i' } },
          { elementType: { $regex: 'Transformer', $options: 'i' } },
          { elementType: { $regex: 'VFD', $options: 'i' } }
        ]
      })
      .select('elementName elementType category specifications cost installationDate')
      .limit(10)
      .lean();
      
      const distribucion = {
        HVAC: equiposHVAC,
        Electrical: equiposElectricos,
        Lighting: equiposIluminacion,
        Sensors: equiposSensores
      };
      
      const recomendacionesEnergeticas = [
        equiposAntiguos > 0 ? `Actualizar ${equiposAntiguos} equipos antiguos (pre-2018) por versiones más eficientes` : null,
        equiposIluminacion > 0 ? 'Migración completa a tecnología LED con controladores DALI' : null,
        equiposHVAC > 0 ? 'Implementar variadores de frecuencia en bombas y ventiladores' : null,
        equiposElectricos > 0 ? 'Instalar sistemas de monitoreo de consumo energético en tiempo real' : null,
        'Optimizar horarios de operación según ocupación',
        'Implementar sistema de gestión energética (EMS)',
        'Considerar integración con energías renovables'
      ].filter(Boolean);
      
      const analisisEficiencia = {
        equiposEficientes: equiposEnergeticos.filter(eq => 
          eq.installationDate && new Date(eq.installationDate) > new Date('2018-01-01')
        ).length,
        equiposIneficientes: equiposEnergeticos.filter(eq => 
          eq.installationDate && new Date(eq.installationDate) <= new Date('2018-01-01')
        ).length,
        tecnologiasModernas: equiposEnergeticos.filter(eq => 
          eq.elementType && (
            eq.elementType.includes('LED') || 
            eq.elementType.includes('VFD') ||
            eq.elementType.includes('Smart')
          )
        ).length
      };
      
      return sendSimulationResponse(res, {
        resultado: '[ANÁLISIS ENERGÉTICO BÁSICO] Evaluación de equipos por categoría',
        distribucion,
        equiposAnalizados: equiposEnergeticos,
        recomendaciones: recomendacionesEnergeticas,
        analisis: analisisEficiencia,
        indicadores: {
          porcentajeModernos: totalEquipos > 0 ? (((totalEquipos - equiposAntiguos) / totalEquipos) * 100).toFixed(1) : 0,
          tecnologiasEficientes: analisisEficiencia.tecnologiasModernas,
          oportunidadesMejora: equiposAntiguos + (equiposIluminacion - analisisEficiencia.tecnologiasModernas)
        }
      });
    }
    
    const query = `Analiza la eficiencia energética de los equipos HVAC, eléctricos e iluminación. 
                   Identifica oportunidades de ahorro energético y recomienda mejoras específicas.`;
    
    const resultado = await predictiveAgent.processQueryWithData(query, apiKey);
    
    return res.status(200).json({
      ...resultado,
      timestamp: new Date().toISOString()
    });
    
  } catch (error) {
    return handleError(res, error, 'Error al analizar eficiencia energética');
  }
};

// Nueva función: Obtener resumen ejecutivo
exports.obtenerResumenEjecutivo = async (req, res) => {
  try {
    const apiKey = getAnthropicApiKey(req);
    
    // Obtener datos clave para el resumen
    const hoy = new Date();
    const [
      totalEquipos,
      equiposVencidos,
      equiposProximos,
      equiposAltoRiesgo,
      inversionTotal,
      categorias
    ] = await Promise.all([
      BimElementInfo.countDocuments(),
      BimElementInfo.countDocuments({
        nextMaintenanceDate: { $lt: hoy }
      }),
      BimElementInfo.countDocuments({
        nextMaintenanceDate: { 
          $gte: hoy, 
          $lte: new Date(hoy.getTime() + 30 * 24 * 60 * 60 * 1000) 
        }
      }),
      BimElementInfo.countDocuments({
        'history.2': { $exists: true } // Equipos con 3+ eventos (potencialmente problemáticos)
      }),
      BimElementInfo.aggregate([
        { $match: { cost: { $exists: true, $ne: null } } },
        { $group: { _id: null, total: { $sum: '$cost' } } }
      ]),
      BimElementInfo.aggregate([
        { $group: { _id: '$category', cantidad: { $sum: 1 } } },
        { $sort: { cantidad: -1 } }
      ])
    ]);
    
    const resumenEjecutivo = {
      alertasCriticas: {
        mantenimientoVencido: equiposVencidos,
        mantenimientoProximo: equiposProximos,
        equiposAltoRiesgo
      },
      indicadoresGenerales: {
        totalEquipos,
        inversionTotal: inversionTotal[0]?.total || 0,
        distribucienCategorias: categorias,
        saludGeneral: equiposVencidos === 0 ? 'Excelente' : 
                     equiposVencidos < 5 ? 'Buena' : 
                     equiposVencidos < 15 ? 'Regular' : 'Crítica'
      },
      accionesRecomendadas: [
        equiposVencidos > 0 ? `Atender ${equiposVencidos} equipos con mantenimiento vencido` : null,
        equiposProximos > 0 ? `Programar ${equiposProximos} mantenimientos próximos` : null,
        equiposAltoRiesgo > 0 ? `Revisar ${equiposAltoRiesgo} equipos de alto riesgo` : null,
        'Optimizar calendario de mantenimiento preventivo',
        'Implementar monitoreo predictivo con IoT'
      ].filter(Boolean)
    };
    
    if (req.simulationMode || !apiKey) {
      return sendSimulationResponse(res, {
        resumenEjecutivo,
        fechaGeneracion: hoy.toISOString(),
        tipoAnalisis: 'Básico (sin IA)'
      }, 'Resumen ejecutivo generado con datos reales');
    }
    
    // Generar resumen con IA
    const query = `Genera un resumen ejecutivo completo basado en los datos del sistema de mantenimiento. 
                   Incluye alertas críticas, indicadores clave y recomendaciones estratégicas.`;
    
    const resultado = await predictiveAgent.processQueryWithData(query, apiKey);
    
    return sendSuccess(res, {
      resumenEjecutivo,
      analisisIA: resultado.resultado,
      fechaGeneracion: hoy.toISOString()
    });
    
  } catch (error) {
    return handleError(res, error, 'Error al generar resumen ejecutivo');
  }
};

// Nueva función: Análisis comparativo
exports.analisisComparativo = async (req, res) => {
  try {
    const { categoria1, categoria2, periodo = '12' } = req.query;
    
    if (!categoria1 || !categoria2) {
      return res.status(400).json({
        status: 'error',
        message: 'Se requieren dos categorías para la comparación',
        timestamp: new Date().toISOString()
      });
    }
    
    const mesesAtras = parseInt(periodo);
    const fechaLimite = new Date();
    fechaLimite.setMonth(fechaLimite.getMonth() - mesesAtras);
    
    // Análisis comparativo entre categorías
    const [datosCategoria1, datosCategoria2] = await Promise.all([
      BimElementInfo.aggregate([
        { $match: { category: categoria1 } },
        {
          $group: {
            _id: null,
            totalEquipos: { $sum: 1 },
            costoPromedio: { $avg: '$cost' },
            equiposVencidos: {
              $sum: {
                $cond: [
                  { $lt: ['$nextMaintenanceDate', new Date()] },
                  1,
                  0
                ]
              }
            },
            equiposRecientes: {
              $sum: {
                $cond: [
                  { $gte: ['$installationDate', fechaLimite] },
                  1,
                  0
                ]
              }
            }
          }
        }
      ]),
      BimElementInfo.aggregate([
        { $match: { category: categoria2 } },
        {
          $group: {
            _id: null,
            totalEquipos: { $sum: 1 },
            costoPromedio: { $avg: '$cost' },
            equiposVencidos: {
              $sum: {
                $cond: [
                  { $lt: ['$nextMaintenanceDate', new Date()] },
                  1,
                  0
                ]
              }
            },
            equiposRecientes: {
              $sum: {
                $cond: [
                  { $gte: ['$installationDate', fechaLimite] },
                  1,
                  0
                ]
              }
            }
          }
        }
      ])
    ]);
    
    const comparacion = {
      categoria1: {
        nombre: categoria1,
        datos: datosCategoria1[0] || { totalEquipos: 0, costoPromedio: 0, equiposVencidos: 0, equiposRecientes: 0 }
      },
      categoria2: {
        nombre: categoria2,
        datos: datosCategoria2[0] || { totalEquipos: 0, costoPromedio: 0, equiposVencidos: 0, equiposRecientes: 0 }
      },
      diferencias: {
        equipos: (datosCategoria1[0]?.totalEquipos || 0) - (datosCategoria2[0]?.totalEquipos || 0),
        costoPromedio: (datosCategoria1[0]?.costoPromedio || 0) - (datosCategoria2[0]?.costoPromedio || 0),
        equiposVencidos: (datosCategoria1[0]?.equiposVencidos || 0) - (datosCategoria2[0]?.equiposVencidos || 0)
      }
    };
    
    return sendSuccess(res, {
      comparacion,
      periodo: `${periodo} meses`,
      fechaAnalisis: new Date().toISOString()
    }, `Análisis comparativo entre ${categoria1} y ${categoria2}`);
    
  } catch (error) {
    return handleError(res, error, 'Error al realizar análisis comparativo');
  }
};

// Exportar todas las funciones
module.exports = {
  test: exports.test,
  procesarConsultaDinamica: exports.procesarConsultaDinamica,
  analizarMantenimientoVencido: exports.analizarMantenimientoVencido,
  analizarCostos: exports.analizarCostos,
  generarCalendarioMantenimiento: exports.generarCalendarioMantenimiento,
  obtenerEstadisticasGenerales: exports.obtenerEstadisticasGenerales,
  buscarEquipos: exports.buscarEquipos,
  analizarEquipoEspecifico: exports.analizarEquipoEspecifico,
  identificarPatronesFallos: exports.identificarPatronesFallos,
  recomendarMejoras: exports.recomendarMejoras,
  analizarEficienciaEnergetica: exports.analizarEficienciaEnergetica,
  obtenerResumenEjecutivo: exports.obtenerResumenEjecutivo,
  analisisComparativo: exports.analisisComparativo
};