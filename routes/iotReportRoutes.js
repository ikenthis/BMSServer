// routes/iotReportRoutes.js
const express = require('express');
const router = express.Router();
const controller = require('../controller/iotReportController');
const anthropicMiddleware = require('../middlewares/anthropicMiddleware');

// Ruta de prueba (sin middleware para testing)
router.get('/test', controller.test);

// Rutas públicas (para descarga y visualización)
router.get('/download/:fileName', controller.descargarReporte);
router.get('/preview/:fileName', controller.previsualizarReporte);



// Aplicar middleware de API key a las demás rutas
router.use(anthropicMiddleware.verifyAnthropicApiKey);

// === GENERACIÓN DE REPORTES ===

// Generar reporte individual
router.post('/generar', controller.generarReporte);

// Generar suite completa de reportes
router.post('/generar-completo', controller.generarReporteCompleto);

// Generar reporte personalizado con consulta IA
router.post('/generar-personalizado', controller.generarReportePersonalizado);

// === GESTIÓN DE REPORTES ===

// Listar reportes disponibles
router.get('/listar', controller.listarReportes);

// Eliminar reporte específico
router.delete('/eliminar/:fileName', controller.eliminarReporte);

// Limpiar reportes antiguos
router.post('/limpiar-antiguos', controller.limpiarReportesAntiguos);

module.exports = router;

// === DOCUMENTACIÓN DE LA API DE REPORTES ===

/*
=== GUÍA DE USO DE LA API DE REPORTES IoT ===

1. GENERACIÓN DE REPORTES:
   
   POST /api/iot-reports/generar?tipo=ejecutivo&periodo=semana
   - Genera un reporte individual del tipo especificado
   - Parámetros: tipo (ejecutivo, ambiental, mantenimiento, eficiencia, anomalias, confort)
   - Parámetros: periodo (hora, dia, semana, mes, trimestre)
   
   POST /api/iot-reports/generar-completo?periodo=mes
   - Genera suite completa de reportes (ejecutivo + ambiental + mantenimiento + eficiencia)
   - Ideal para reportes mensuales o trimestrales
   
   POST /api/iot-reports/generar-personalizado
   Body: {
     "consulta": "Analiza la eficiencia energética y patrones de ocupación",
     "periodo": "semana",
     "incluirGraficos": true
   }
   - Genera reporte personalizado basado en consulta de lenguaje natural

2. GESTIÓN DE REPORTES:
   
   GET /api/iot-reports/listar
   - Lista todos los reportes generados con metadata
   - Incluye URLs de descarga, previsualización y eliminación
   
   GET /api/iot-reports/preview/{fileName}
   - Muestra el reporte en el navegador
   - No requiere autenticación (URL pública)
   
   GET /api/iot-reports/download/{fileName}
   - Descarga el archivo HTML del reporte
   - No requiere autenticación (URL pública)
   
   DELETE /api/iot-reports/eliminar/{fileName}
   - Elimina un reporte específico del servidor

3. MANTENIMIENTO:
   
   POST /api/iot-reports/limpiar-antiguos?dias=30
   - Elimina reportes más antiguos que X días
   - Por defecto elimina reportes de más de 30 días

=== TIPOS DE REPORTES DISPONIBLES ===

1. **Ejecutivo** (`ejecutivo`):
   - KPIs principales del sistema IoT
   - Resumen de tendencias y alertas
   - Recomendaciones estratégicas
   - Métricas de rendimiento

2. **Ambiental** (`ambiental`):
   - Condiciones de temperatura y humedad
   - Análisis de confort por espacios
   - Variaciones temporales
   - Cumplimiento de estándares

3. **Mantenimiento** (`mantenimiento`):
   - Estado de sensores y equipos
   - Predicciones de fallos
   - Cronograma de mantenimiento preventivo
   - Análisis de costos operativos

4. **Eficiencia** (`eficiencia`):
   - Optimización energética
   - Patrones de ocupación vs climatización
   - Oportunidades de ahorro
   - ROI de mejoras propuestas

5. **Anomalías** (`anomalias`):
   - Detección de patrones anómalos
   - Sensores con comportamiento irregular
   - Alertas críticas y su impacto
   - Acciones correctivas recomendadas

6. **Confort** (`confort`):
   - Evaluación de condiciones ambientales
   - Análisis de confort por zona
   - Satisfacción estimada de ocupantes
   - Recomendaciones de ajuste

=== ESTRUCTURA DE RESPUESTAS ===

Respuesta de generación exitosa:
{
  "status": "success",
  "reporte": {
    "success": true,
    "fileName": "reporte-ejecutivo-2024-01-15T10-30-00.html",
    "filePath": "/path/to/file",
    "reportType": "ejecutivo",
    "generatedAt": "2024-01-15T10:30:00Z",
    "sections": ["Resumen Ejecutivo", "Visualizaciones", ...]
  },
  "downloadUrl": "/api/iot-reports/download/reporte-ejecutivo-2024-01-15T10-30-00.html",
  "previewUrl": "/api/iot-reports/preview/reporte-ejecutivo-2024-01-15T10-30-00.html",
  "message": "Reporte ejecutivo generado exitosamente"
}

Respuesta de listado:
{
  "status": "success",
  "reportes": [
    {
      "fileName": "reporte-ejecutivo-2024-01-15T10-30-00.html",
      "tipo": "ejecutivo",
      "fechaGeneracion": "2024-01-15T10:30:00Z",
      "tamaño": 1024576,
      "downloadUrl": "/api/iot-reports/download/...",
      "previewUrl": "/api/iot-reports/preview/...",
      "deleteUrl": "/api/iot-reports/delete/..."
    }
  ],
  "total": 25,
  "message": "Lista de reportes obtenida"
}

=== CARACTERÍSTICAS DE LOS REPORTES ===

📊 **Visualizaciones Incluidas**:
- Gráfico de distribución de sensores por tipo (doughnut)
- Series temporales de temperatura y ocupación (line)
- Distribución de alertas por severidad (bar)
- Ranking de espacios por uso (horizontal bar)
- Perfil radar de temperaturas por sensor (radar)
- Calidad de datos por lectura (pie)

🎨 **Diseño Profesional**:
- Template HTML responsivo y moderno
- Paleta de colores corporativa
- Tipografía optimizada para lectura
- Layout adaptado para impresión
- Gráficos interactivos con Chart.js

🤖 **Análisis con IA**:
- Resumen ejecutivo automatizado
- Identificación de tendencias clave
- Recomendaciones específicas y accionables
- Análisis predictivo de mantenimiento
- Conclusiones basadas en datos reales

📱 **Formatos y Compatibilidad**:
- HTML autónomo (sin dependencias externas)
- Optimizado para visualización web
- Compatible con impresión a PDF
- Funciona offline una vez descargado
- Responsive design para móviles

=== CASOS DE USO TÍPICOS ===

1. **Reportes Mensuales para Gerencia**:
   ```javascript
   POST /api/iot-reports/generar-completo?periodo=mes
   ```
   - Suite completa de reportes ejecutivos
   - Ideal para presentaciones mensuales
   - Incluye todos los KPIs relevantes

2. **Análisis de Problemas Específicos**:
   ```javascript
   POST /api/iot-reports/generar-personalizado
   Body: {
     "consulta": "¿Por qué aumentaron las alertas en el último mes?",
     "periodo": "mes"
   }
   ```

3. **Planificación de Mantenimiento**:
   ```javascript
   POST /api/iot-reports/generar?tipo=mantenimiento&periodo=trimestre
   ```

4. **Auditorías de Eficiencia Energética**:
   ```javascript
   POST /api/iot-reports/generar?tipo=eficiencia&periodo=semestre
   ```

=== INTEGRACIÓN CON OTROS SISTEMAS ===

Los reportes se pueden integrar con:
- Sistemas de gestión documental
- Plataformas de BI existentes
- Herramientas de facility management
- Sistemas de notificaciones por email
- Dashboards ejecutivos

=== AUTOMATIZACIÓN RECOMENDADA ===

Para implementar generación automática de reportes:

1. **Cron Jobs** para reportes periódicos:
   ```bash
   # Reporte semanal los lunes a las 8 AM
   0 8 * * 1 curl -X POST "https://tu-api.com/api/iot-reports/generar?tipo=ejecutivo&periodo=semana"
   
   # Reporte mensual el primer día del mes
   0 9 1 * * curl -X POST "https://tu-api.com/api/iot-reports/generar-completo?periodo=mes"
   ```

2. **Webhook** para reportes bajo demanda:
   - Trigger automático cuando se detectan anomalías críticas
   - Generación después de mantenimientos importantes
   - Reportes personalizados según eventos del sistema

3. **Integración con calendario** para reportes programados:
   - Reportes trimestrales antes de reuniones de junta
   - Análisis mensuales para revisiones operativas
   - Reportes anuales para planificación estratégica

=== MEJORES PRÁCTICAS ===

1. **Gestión de Archivos**:
   - Limpiar reportes antiguos regularmente
   - Establecer política de retención (ej: 6 meses)
   - Monitorear espacio en disco utilizado

2. **Nomenclatura**:
   - Los archivos incluyen timestamp automático
   - Formato: `reporte-{tipo}-{fecha-hora}.html`
   - Fácil identificación y ordenamiento

3. **Seguridad**:
   - URLs de descarga y preview son públicas pero no indexables
   - Nombres de archivo incluyen timestamp para evitar colisiones
   - Considerar implementar tokens de acceso temporal

4. **Performance**:
   - Limitar cantidad de datos según el periodo
   - Generar reportes de forma asíncrona para consultas grandes
   - Cachear datos base para múltiples reportes

*/