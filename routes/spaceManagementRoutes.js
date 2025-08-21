// routes/spaceManagementRoutes.js
const express = require('express');
const router = express.Router();
const controller = require('../controller/spaceManagementController');
const anthropicMiddleware = require('../middlewares/anthropicMiddleware');

// Ruta de prueba (sin middleware para testing)
router.get('/test', controller.test);

// Aplicar middleware de API key a todas las demás rutas
router.use(anthropicMiddleware.verifyAnthropicApiKey);

// === RUTAS PRINCIPALES ===

// Consulta dinámica principal - acepta cualquier pregunta sobre espacios
router.post('/consulta-dinamica', controller.procesarConsultaDinamica);

// === ANÁLISIS DE ESPACIOS ===

// Análisis de ocupación
router.get('/ocupacion/analisis', controller.analizarOcupacionEspacios);

// Detección de conflictos
router.get('/conflictos/detectar', controller.detectarConflictosActividades);

// Optimización de calendarios
router.get('/calendario/optimizar', controller.optimizarCalendarioActividades);

// === GESTIÓN PATRIMONIAL ===

// Evaluación de riesgos
router.get('/riesgos/evaluar', controller.evaluarRiesgosPatrimonio);

// Distribución de obras
router.get('/obras/distribucion', controller.recomendarDistribucionObras);

// === PRODUCTIVIDAD Y MÉTRICAS ===

// Informe de productividad
router.get('/productividad/informe', controller.generarInformeProductividad);

// Estadísticas generales
router.get('/estadisticas/generales', controller.obtenerEstadisticasGenerales);

// Tendencias de uso
router.get('/tendencias/uso', controller.analizarTendenciasUso);

// === MANTENIMIENTO ===

// Planificación de mantenimiento
router.get('/mantenimiento/planificar', controller.planificarMantenimientoEspacios);

// === BÚSQUEDAS Y CONSULTAS ESPECÍFICAS ===

// Búsqueda de espacios con filtros
router.get('/espacios/buscar', controller.buscarEspacios);

// Análisis específico de un espacio
router.get('/espacios/:spaceGuid/analisis', controller.analizarEspacioEspecifico);

module.exports = router;

// === DOCUMENTACIÓN DE ENDPOINTS ===

/*

=== GUÍA DE USO DE LA API DE GESTIÓN DE ESPACIOS IPCE ===

1. CONSULTA DINÁMICA PRINCIPAL:
   POST /api/space-management/consulta-dinamica
   Body: { "query": "¿Qué espacios tienen mayor ocupación este mes?" }
   
   Ejemplos de consultas:
   - "¿Qué actividades están programadas para la próxima semana?"
   - "Analiza los conflictos entre actividades y restauraciones"
   - "¿Cuáles son los espacios más utilizados para actividades formativas?"
   - "Evalúa los riesgos para las obras en restauración"
   - "Optimiza la distribución de obras en los espacios disponibles"
   - "¿Qué espacios requieren mantenimiento urgente?"
   - "Genera un informe de productividad del último trimestre"

2. ANÁLISIS DE ESPACIOS:
   
   GET /api/space-management/ocupacion/analisis?periodo=mes
   - Analiza ocupación de espacios (periodo: semana, mes, trimestre, año)
   
   GET /api/space-management/conflictos/detectar
   - Detecta conflictos entre actividades y restauraciones
   
   GET /api/space-management/calendario/optimizar?tipo=formativo&periodo=trimestre
   - Optimiza calendario por tipo de actividad y periodo

3. GESTIÓN PATRIMONIAL:
   
   GET /api/space-management/riesgos/evaluar
   - Evalúa riesgos para el patrimonio
   
   GET /api/space-management/obras/distribucion
   - Recomienda distribución óptima de obras

4. PRODUCTIVIDAD:
   
   GET /api/space-management/productividad/informe?periodo=trimestre
   - Genera informe de productividad (periodo: mes, trimestre, semestre, año)
   
   GET /api/space-management/estadisticas/generales
   - Obtiene estadísticas generales del sistema
   
   GET /api/space-management/tendencias/uso?periodo=6meses
   - Analiza tendencias de uso (periodo: 3meses, 6meses, 1año, 2años)

5. MANTENIMIENTO:
   
   GET /api/space-management/mantenimiento/planificar
   - Planifica mantenimiento preventivo de espacios

6. BÚSQUEDAS:
   
   GET /api/space-management/espacios/buscar?search=sala&tipoActividad=exposición&conObras=true
   Parámetros:
   - search: búsqueda por nombre o ubicación
   - tipoActividad: filtrar por tipo de actividad
   - conObras: true/false - espacios con obras
   - disponible: true/false - espacios disponibles ahora
   - limit: número máximo de resultados
   - skip: número de resultados a saltar
   
   GET /api/space-management/espacios/{spaceGuid}/analisis
   - Análisis detallado de un espacio específico

=== TIPOS DE ACTIVIDADES ===
- formativo: Cursos, talleres, capacitaciones
- visita: Visitas guiadas, recorridos
- exposición: Exposiciones temporales o permanentes
- investigación: Trabajos de investigación
- restauración: Actividades de restauración

=== ESTADOS DE RESTAURACIÓN ===
- Pendiente: Programada pero no iniciada
- En proceso: Actualmente en restauración
- Completada: Restauración finalizada
- Cancelada: Restauración cancelada

=== RESPUESTAS ===

Todas las respuestas incluyen:
- status: 'success' o 'error'
- resultado: análisis generado por IA (para consultas dinámicas)
- data: datos estructurados (para endpoints específicos)
- datosAnalizados: metadatos sobre la consulta procesada
- timestamp: fecha y hora de la respuesta

En modo simulación (sin API key):
- simulacion: true
- Los datos de MongoDB son reales, pero sin análisis de IA

=== CASOS DE USO ESPECÍFICOS PARA IPCE ===

1. Coordinación de Actividades con Restauraciones:
   - Detectar conflictos entre visitas y trabajos delicados
   - Optimizar horarios para minimizar interferencias
   - Priorizar seguridad del patrimonio

2. Gestión de Espacios Patrimoniales:
   - Monitorear condiciones ambientales
   - Planificar rotación de obras
   - Optimizar flujo de visitantes

3. Productividad en Restauración:
   - Seguimiento de avance de proyectos
   - Asignación eficiente de espacios de trabajo
   - Coordinación entre equipos

4. Planificación de Exposiciones:
   - Disponibilidad de espacios
   - Requisitos especiales de conservación
   - Impacto en otras actividades

*/