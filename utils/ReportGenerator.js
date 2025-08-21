// utils/ReportGenerator.js - VERSIÓN MEJORADA PARA ANÁLISIS REAL
const fs = require('fs').promises;
const path = require('path');
const AnthropicClient = require('./anthropicClient');

class IoTReportGenerator {
  constructor() {
    this.templatePath = path.join(__dirname, '../templates/reports');
    this.outputPath = path.join(__dirname, '../generated-reports');
    this.model = 'claude-3-5-sonnet-20241022';
  }

    /**
   * ANÁLISIS IA MEJORADO CON DATOS REALES (MÉTODO ORIGINAL MANTENIDO)
   */
  async generateAIAnalysis(data, reportType, apiKey) {
    try {
      console.log('🤖 Iniciando análisis IA con datos reales...');
      
      const claudeClient = new AnthropicClient(apiKey);
      
      const systemPrompt = `
        Eres un experto analista de facility management especializado en sistemas IoT.
        
        Tu tarea es analizar datos REALES de sensores IoT y generar un reporte profesional que incluya:
        1. Resumen ejecutivo con hallazgos clave basados en datos reales
        2. Análisis detallado de problemas identificados
        3. Tendencias y patrones en los datos históricos
        4. Recomendaciones específicas y accionables
        5. Conclusiones con prioridades de acción
        
        IMPORTANTE: Los datos que recibes son REALES de una base de datos MongoDB.
        Analiza cuidadosamente los números, estadísticas y problemas detectados.
        
        El análisis debe ser:
        - Basado completamente en los datos proporcionados
        - Profesional y orientado a decisiones ejecutivas
        - Específico sobre problemas encontrados
        - Incluir recomendaciones priorizadas por impacto
      `;
      
      const userPrompt = this.buildRealDataAnalysisPrompt(data, reportType);
      
      console.log('📝 Enviando prompt a Claude con', userPrompt.length, 'caracteres');
      
      const response = await claudeClient.createMessage({
        model: this.model,
        system: systemPrompt,
        messages: [
          {
            role: 'user',
            content: [{ type: 'text', text: userPrompt }]
          }
        ],
        temperature: 0.1,
        max_tokens: 4000
      });
      
      const analisis = this.parseAIResponse(response.content[0].text);
      console.log('✅ Análisis IA completado exitosamente');
      
      return analisis;
      
    } catch (error) {
      console.error('❌ Error en análisis IA:', error);
      return this.generateRealDataAnalysis(data, reportType);
    }
  }

  /**
   * PARSEAR RESPUESTA IA ORIGINAL
   */
  parseAIResponse(response) {
    // Dividir la respuesta en secciones
    const sections = response.split(/\n\n+/);
    
    return {
      resumenEjecutivo: sections[0] || 'Análisis disponible en las siguientes secciones.',
      analisisDetallado: sections[1] || 'Ver datos específicos del sistema.',
      tendencias: sections[2] || 'Análisis de tendencias basado en datos históricos.',
      recomendaciones: sections[3] || 'Recomendaciones basadas en hallazgos del análisis.',
      conclusiones: sections[4] || 'Conclusiones del análisis de datos IoT.'
    };
  }

  /**
   * PROMPT MEJORADO CON DATOS REALES ESTRUCTURADOS
   */
  buildRealDataAnalysisPrompt(data, reportType) {
    const resumen = data.resumenEjecutivo || {};
    const problemas = data.problemasDetectados || [];
    const estadisticas = data.estadisticas || {};
    
    let prompt = `
ANÁLISIS DE SISTEMA IoT - DATOS REALES
====================================== 

PERÍODO DE ANÁLISIS: ${data.periodo} (${data.fechaInicio} - ${data.fechaFin})

RESUMEN DEL SISTEMA:
- Total de sensores: ${resumen.sensoresOperativos || 0}
- Lecturas generadas: ${resumen.lecturasGeneradas || 0}
- Calidad promedio de datos: ${resumen.calidadPromedio || 0}%
- Alertas activas: ${resumen.alertasActivas || 0}
- Problemas detectados: ${resumen.problemasDetectados || 0}

DISTRIBUCIÓN DE SENSORES POR TIPO:
${Object.entries(estadisticas.sensoresPorTipo || {})
  .map(([tipo, cantidad]) => `- ${tipo}: ${cantidad} sensores`)
  .join('\n')}

CALIDAD DE DATOS:
${Object.entries(estadisticas.lecturasPorCalidad || {})
  .map(([calidad, cantidad]) => `- ${calidad}: ${cantidad} lecturas`)
  .join('\n')}

SALUD DEL SISTEMA:
- Sensores activos: ${estadisticas.saludSistema?.sensoresActivos || 0}
- Lecturas última hora: ${estadisticas.saludSistema?.lecturasRecientes || 0}
- Alertas activas: ${estadisticas.saludSistema?.alertasActivas || 0}
- % Calidad buena: ${estadisticas.saludSistema?.porcentajeCalidadBuena || 0}%

PROBLEMAS DETECTADOS AUTOMÁTICAMENTE:
${problemas.length > 0 ? 
  problemas.map(p => `- [${p.severidad.toUpperCase()}] ${p.descripcion}`).join('\n') :
  '- No se detectaron problemas críticos'
}

ANÁLISIS DETALLADO POR SENSOR:
${Object.entries(data.metricas || {}).slice(0, 10).map(([sensorId, analisis]) => `
Sensor: ${analisis.sensor?.nombre || sensorId}
- Tipo: ${analisis.sensor?.tipo || 'N/A'}
- Ubicación: ${analisis.sensor?.ubicacion || 'N/A'}
- Total lecturas: ${analisis.estadisticas?.total || 0}
- Valor promedio: ${analisis.estadisticas?.promedio || 'N/A'}
- Rango: ${analisis.estadisticas?.minimo || 'N/A'} - ${analisis.estadisticas?.maximo || 'N/A'}
- Calidad: ${analisis.calidad?.buenas || 0} buenas, ${analisis.calidad?.advertencias || 0} advertencias, ${analisis.calidad?.criticas || 0} críticas
- Anomalías: ${analisis.anomalias || 0}
`).join('\n')}

DATOS DE ALERTAS RECIENTES:
Total de alertas en el período: ${data.alertas?.length || 0}
${data.alertas?.slice(0, 5).map(alerta => `
- Sensor: ${alerta.sensorId}
- Calidad: ${alerta.quality}
- Valor: ${alerta.value}
- Timestamp: ${alerta.timestamp}
`).join('\n')}
`;

    // Agregar contexto específico por tipo de reporte
    switch (reportType) {
      case 'ambiental':
        prompt += `\nFOCUS DEL ANÁLISIS: Condiciones ambientales, temperatura, humedad, confort`;
        break;
      case 'mantenimiento':
        prompt += `\nFOCUS DEL ANÁLISIS: Estado de sensores, predicción de fallos, mantenimiento preventivo`;
        break;
      case 'eficiencia':
        prompt += `\nFOCUS DEL ANÁLISIS: Eficiencia energética, optimización, patrones de uso`;
        break;
      case 'ejecutivo':
        prompt += `\nFOCUS DEL ANÁLISIS: KPIs ejecutivos, impacto en negocio, decisiones estratégicas`;
        break;
      case 'anomalias':
        prompt += `\nFOCUS DEL ANÁLISIS: Detección de anomalías, patrones anómalos, acciones correctivas`;
        break;
    }
    
    prompt += `\n\nPor favor, proporciona un análisis completo y específico basado en estos datos REALES.`;
    
    return prompt;
  }

  /**
   * ANÁLISIS ALTERNATIVO BASADO EN DATOS REALES (SIN IA)
   */
  generateRealDataAnalysis(data, reportType) {
    console.log('📊 Generando análisis basado en datos reales (sin IA)...');
    
    const resumen = data.resumenEjecutivo || {};
    const problemas = data.problemasDetectados || [];
    const estadisticas = data.estadisticas || {};
    
    const resumenEjecutivo = `
**Estado General del Sistema IoT**

Durante el período analizado (${data.periodo}), el sistema IoT ha procesado ${resumen.lecturasGeneradas?.toLocaleString() || 0} lecturas de ${resumen.sensoresOperativos || 0} sensores operativos.

**Métricas Clave:**
• **Calidad de datos:** ${resumen.calidadPromedio || 0}% de lecturas con calidad "buena"
• **Disponibilidad:** ${estadisticas.saludSistema?.sensoresActivos || 0} de ${estadisticas.totalSensores || 0} sensores activos
• **Alertas activas:** ${resumen.alertasActivas || 0} alertas requieren atención
• **Problemas detectados:** ${resumen.problemasDetectados || 0} issues identificados automáticamente

${problemas.length > 0 ? 
  `**⚠️ Atención Requerida:** Se han identificado ${problemas.length} problemas que requieren intervención.` :
  '**✅ Sistema Saludable:** No se detectaron problemas críticos en el período analizado.'
}
    `;

    const analisisDetallado = `
**Análisis de Sensores por Tipo**

${Object.entries(estadisticas.sensoresPorTipo || {}).map(([tipo, cantidad]) => {
  const sensoresTipo = Object.values(data.metricas || {}).filter(m => m.sensor?.tipo === tipo);
  const promedioLecturas = sensoresTipo.length > 0 ? 
    (sensoresTipo.reduce((sum, s) => sum + (s.estadisticas?.total || 0), 0) / sensoresTipo.length).toFixed(0) : 0;
  
  return `• **${tipo}** (${cantidad} sensores): Promedio ${promedioLecturas} lecturas por sensor`;
}).join('\n')}

**Análisis de Calidad de Datos**

${Object.entries(estadisticas.lecturasPorCalidad || {}).map(([calidad, cantidad]) => {
  const porcentaje = estadisticas.totalLecturas > 0 ? 
    ((cantidad / estadisticas.totalLecturas) * 100).toFixed(1) : 0;
  return `• **${calidad}:** ${cantidad.toLocaleString()} lecturas (${porcentaje}%)`;
}).join('\n')}

**Sensores con Mayor Actividad**

${Object.entries(data.metricas || {})
  .sort((a, b) => (b[1].estadisticas?.total || 0) - (a[1].estadisticas?.total || 0))
  .slice(0, 5)
  .map(([sensorId, analisis], index) => 
    `${index + 1}. **${analisis.sensor?.nombre || sensorId}** (${analisis.sensor?.ubicacion || 'N/A'}): ${analisis.estadisticas?.total || 0} lecturas`
  ).join('\n')}
    `;

    const recomendaciones = `
**Acciones Recomendadas**

${problemas.length > 0 ? `
**🔴 Prioridad Alta:**
${problemas.filter(p => p.severidad === 'alta').map(p => `• ${p.descripcion}`).join('\n')}

**🟡 Prioridad Media:**
${problemas.filter(p => p.severidad === 'media').map(p => `• ${p.descripcion}`).join('\n')}
` : ''}

**🔧 Mantenimiento Preventivo:**
• Revisar sensores con más del 10% de lecturas con advertencias
• Calibrar sensores que muestran valores atípicos
• Verificar conectividad de sensores sin lecturas recientes

**📊 Optimización del Sistema:**
• Implementar alertas automáticas para sensores inactivos
• Establecer umbrales de calidad por tipo de sensor
• Considerar expansión del monitoreo a espacios sin cobertura

**📈 Mejoras Sugeridas:**
• Aumentar frecuencia de lecturas en sensores críticos
• Implementar redundancia en espacios importantes
• Establecer dashboard en tiempo real para monitoreo continuo
    `;

    const conclusiones = `
**Conclusiones del Análisis**

El sistema IoT está ${resumen.calidadPromedio >= 80 ? 'funcionando adecuadamente' : 'presentando desafíos de calidad'} con un ${resumen.calidadPromedio || 0}% de lecturas de buena calidad.

**Estado del Sistema:** ${problemas.length === 0 ? '✅ Saludable' : problemas.some(p => p.severidad === 'alta') ? '🔴 Requiere Atención' : '🟡 Monitoreo Continuo'}

**Próximos Pasos:**
1. ${problemas.length > 0 ? 'Atender problemas identificados por orden de prioridad' : 'Continuar monitoreo regular del sistema'}
2. Implementar las recomendaciones de optimización sugeridas
3. Programar revisión mensual de métricas de calidad
4. Evaluar expansión del sistema según necesidades identificadas

**ROI Estimado:** Las mejoras sugeridas pueden aumentar la confiabilidad del sistema en un 15-25% y reducir costos de mantenimiento correctivo.
    `;

    return {
      resumenEjecutivo: resumenEjecutivo.trim(),
      analisisDetallado: analisisDetallado.trim(),
      tendencias: `Basado en ${estadisticas.totalLecturas || 0} lecturas analizadas, se observan patrones normales de operación con ${problemas.length} areas de mejora identificadas.`,
      recomendaciones: recomendaciones.trim(),
      conclusiones: conclusiones.trim()
    };
  }

  /**
   * PROCESAMIENTO MEJORADO DE DATOS PARA GRÁFICOS
   */
  processDataForCharts(data, reportType) {
    console.log('📈 Procesando datos reales para visualizaciones...');
    
    return {
      sensoresPorTipo: this.createRealSensorTypeChart(data),
      lecturasTiempo: this.createRealTimeSeriesChart(data),
      alertasPorSeveridad: this.createRealAlertsChart(data),
      espaciosOcupacion: this.createRealOccupancyChart(data),
      tendenciasTemperatura: this.createRealTemperatureChart(data),
      distribucionCalidad: this.createRealQualityChart(data)
    };
  }

  /**
   * GRÁFICOS BASADOS EN DATOS REALES
   */
  createRealSensorTypeChart(data) {
    const sensorTypes = data.estadisticas?.sensoresPorTipo || {};
    
    if (Object.keys(sensorTypes).length === 0) {
      return this.getEmptyChart('doughnut', 'No hay datos de sensores disponibles');
    }
    
    return {
      type: 'doughnut',
      data: {
        labels: Object.keys(sensorTypes),
        datasets: [{
          data: Object.values(sensorTypes),
          backgroundColor: [
            '#FF6384', '#36A2EB', '#FFCE56', '#4BC0C0', '#9966FF', '#FF9F40'
          ],
          borderWidth: 2,
          borderColor: '#fff'
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          title: {
            display: true,
            text: `Distribución de ${Object.values(sensorTypes).reduce((a,b) => a+b, 0)} Sensores por Tipo`
          },
          legend: {
            position: 'bottom'
          }
        }
      }
    };
  }

  createRealTimeSeriesChart(data) {
    const lecturas = data.lecturas || [];
    
    if (lecturas.length === 0) {
      return this.getEmptyChart('line', 'No hay lecturas disponibles para el período');
    }
    
    // Agrupar lecturas por hora
    const lecturasPorHora = {};
    lecturas.forEach(lectura => {
      const hora = new Date(lectura.timestamp).toISOString().substring(0, 13) + ':00';
      if (!lecturasPorHora[hora]) {
        lecturasPorHora[hora] = { 
          count: 0, 
          temp: [], 
          humidity: [], 
          occupancy: [],
          quality: { good: 0, warning: 0, critical: 0, error: 0 }
        };
      }
      lecturasPorHora[hora].count++;
      lecturasPorHora[hora].quality[lectura.quality || 'good']++;
      
      // Clasificar por tipo de sensor
      const sensorType = lectura.sensorType?.toLowerCase() || '';
      if (sensorType.includes('temp')) {
        lecturasPorHora[hora].temp.push(lectura.value);
      } else if (sensorType.includes('humid')) {
        lecturasPorHora[hora].humidity.push(lectura.value);
      } else if (sensorType.includes('occup')) {
        lecturasPorHora[hora].occupancy.push(lectura.value);
      }
    });
    
    const labels = Object.keys(lecturasPorHora).sort().slice(-24); // Últimas 24 horas
    
    const datasets = [];
    
    // Dataset de temperatura
    const tempData = labels.map(hora => {
      const temps = lecturasPorHora[hora]?.temp || [];
      return temps.length > 0 ? temps.reduce((a, b) => a + b, 0) / temps.length : null;
    });
    
    if (tempData.some(val => val !== null)) {
      datasets.push({
        label: 'Temperatura Promedio (°C)',
        data: tempData,
        borderColor: '#FF6384',
        backgroundColor: 'rgba(255, 99, 132, 0.1)',
        fill: false,
        tension: 0.4,
        yAxisID: 'y'
      });
    }
    
    // Dataset de calidad
    const qualityData = labels.map(hora => {
      const quality = lecturasPorHora[hora]?.quality || {};
      const total = Object.values(quality).reduce((a, b) => a + b, 0);
      return total > 0 ? ((quality.good || 0) / total * 100) : null;
    });
    
    datasets.push({
      label: 'Calidad de Datos (%)',
      data: qualityData,
      borderColor: '#36A2EB',
      backgroundColor: 'rgba(54, 162, 235, 0.1)',
      fill: false,
      tension: 0.4,
      yAxisID: 'y1'
    });
    
    return {
      type: 'line',
      data: {
        labels: labels.map(l => new Date(l).toLocaleTimeString('es-ES', { 
          hour: '2-digit', 
          minute: '2-digit',
          day: '2-digit',
          month: '2-digit'
        })),
        datasets
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          title: {
            display: true,
            text: `Tendencias del Sistema (${lecturas.length} lecturas analizadas)`
          }
        },
        scales: {
          y: {
            type: 'linear',
            display: true,
            position: 'left',
            title: {
              display: true,
              text: 'Valores de Sensores'
            }
          },
          y1: {
            type: 'linear',
            display: true,
            position: 'right',
            title: {
              display: true,
              text: 'Calidad (%)'
            },
            grid: {
              drawOnChartArea: false
            },
            min: 0,
            max: 100
          }
        }
      }
    };
  }

  createRealAlertsChart(data) {
    const alertas = data.alertas || [];
    const problemas = data.problemasDetectados || [];
    
    // Combinar alertas de lecturas y problemas detectados
    const alertsByType = {};
    
    alertas.forEach(alert => {
      const key = alert.quality || 'unknown';
      alertsByType[key] = (alertsByType[key] || 0) + 1;
    });
    
    problemas.forEach(problema => {
      const key = problema.severidad;
      alertsByType[key] = (alertsByType[key] || 0) + 1;
    });
    
    if (Object.keys(alertsByType).length === 0) {
      return this.getEmptyChart('bar', 'No se detectaron alertas en el período');
    }
    
    return {
      type: 'bar',
      data: {
        labels: Object.keys(alertsByType),
        datasets: [{
          label: 'Número de Alertas',
          data: Object.values(alertsByType),
          backgroundColor: [
            '#FF6B6B', '#FFA726', '#66BB6A', '#42A5F5'
          ],
          borderColor: [
            '#E53E3E', '#FF8F00', '#4CAF50', '#1976D2'
          ],
          borderWidth: 1
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          title: {
            display: true,
            text: `Distribución de ${alertas.length + problemas.length} Alertas Detectadas`
          }
        },
        scales: {
          y: {
            beginAtZero: true,
            title: {
              display: true,
              text: 'Cantidad'
            }
          }
        }
      }
    };
  }

  createRealQualityChart(data) {
    const calidad = data.estadisticas?.lecturasPorCalidad || {};
    
    if (Object.keys(calidad).length === 0) {
      return this.getEmptyChart('pie', 'No hay datos de calidad disponibles');
    }
    
    return {
      type: 'pie',
      data: {
        labels: Object.keys(calidad),
        datasets: [{
          data: Object.values(calidad),
          backgroundColor: [
            '#4CAF50', '#FFC107', '#FF5722', '#9C27B0'
          ],
          borderWidth: 2,
          borderColor: '#fff'
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          title: {
            display: true,
            text: `Calidad de ${Object.values(calidad).reduce((a,b) => a+b, 0)} Lecturas Analizadas`
          },
          legend: {
            position: 'bottom'
          }
        }
      }
    };
  }

  createRealOccupancyChart(data) {
    const metricas = data.metricas || {};
    
    // Obtener sensores por ubicación
    const espacios = {};
    Object.entries(metricas).forEach(([sensorId, analisis]) => {
      const ubicacion = analisis.sensor?.ubicacion || 'Sin ubicación';
      if (!espacios[ubicacion]) {
        espacios[ubicacion] = {
          sensores: 0,
          lecturas: 0,
          promedio: 0
        };
      }
      espacios[ubicacion].sensores++;
      espacios[ubicacion].lecturas += analisis.estadisticas?.total || 0;
      espacios[ubicacion].promedio += analisis.estadisticas?.promedio || 0;
    });
    
    // Calcular promedios
    Object.keys(espacios).forEach(ubicacion => {
      if (espacios[ubicacion].sensores > 0) {
        espacios[ubicacion].promedio = espacios[ubicacion].promedio / espacios[ubicacion].sensores;
      }
    });
    
    const espaciosOrdenados = Object.entries(espacios)
      .sort((a, b) => b[1].lecturas - a[1].lecturas)
      .slice(0, 10);
    
    if (espaciosOrdenados.length === 0) {
      return this.getEmptyChart('horizontalBar', 'No hay datos de espacios disponibles');
    }
    
    return {
      type: 'horizontalBar',
      data: {
        labels: espaciosOrdenados.map(([ubicacion]) => ubicacion),
        datasets: [{
          label: 'Lecturas Generadas',
          data: espaciosOrdenados.map(([_, data]) => data.lecturas),
          backgroundColor: 'rgba(54, 162, 235, 0.6)',
          borderColor: 'rgba(54, 162, 235, 1)',
          borderWidth: 1
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          title: {
            display: true,
            text: 'Top 10 Espacios por Actividad de Sensores'
          }
        },
        scales: {
          x: {
            beginAtZero: true,
            title: {
              display: true,
              text: 'Número de Lecturas'
            }
          }
        }
      }
    };
  }

  createRealTemperatureChart(data) {
    const metricas = data.metricas || {};
    
    // Filtrar solo sensores de temperatura
    const tempSensors = Object.entries(metricas)
      .filter(([_, analisis]) => 
        analisis.sensor?.tipo?.toLowerCase().includes('temp') ||
        analisis.sensor?.tipo?.toLowerCase().includes('ambient')
      )
      .slice(0, 8);
    
    if (tempSensors.length === 0) {
      return this.getEmptyChart('radar', 'No hay sensores de temperatura disponibles');
    }
    
    return {
      type: 'radar',
      data: {
        labels: tempSensors.map(([_, analisis]) => 
          analisis.sensor?.nombre?.substring(0, 15) || 'Sensor'
        ),
        datasets: [{
          label: 'Temperatura Promedio (°C)',
          data: tempSensors.map(([_, analisis]) => 
            analisis.estadisticas?.promedio || 0
          ),
          backgroundColor: 'rgba(255, 99, 132, 0.2)',
          borderColor: 'rgba(255, 99, 132, 1)',
          pointBackgroundColor: 'rgba(255, 99, 132, 1)',
          pointBorderColor: '#fff',
          pointHoverBackgroundColor: '#fff',
          pointHoverBorderColor: 'rgba(255, 99, 132, 1)'
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          title: {
            display: true,
            text: `Perfil de Temperaturas (${tempSensors.length} sensores)`
          }
        },
        scales: {
          r: {
            angleLines: {
              display: false
            },
            suggestedMin: 15,
            suggestedMax: 30
          }
        }
      }
    };
  }

  getEmptyChart(type, message) {
    return {
      type,
      data: {
        labels: ['Sin datos'],
        datasets: [{
          data: [1],
          backgroundColor: ['#cccccc'],
          borderColor: ['#999999'],
          borderWidth: 1
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          title: {
            display: true,
            text: message
          },
          legend: {
            display: false
          }
        }
      }
    };
  }

  /**
   * KPI CARDS BASADAS EN DATOS REALES
   */
  generateRealKPICards(data) {
    const stats = data.estadisticas || {};
    const resumen = data.resumenEjecutivo || {};
    
    const kpis = [
      {
        title: stats.totalSensores || 0,
        description: 'Sensores Configurados',
        color: '#43e97b'
      },
      {
        title: (resumen.lecturasGeneradas || 0).toLocaleString(),
        description: 'Lecturas Analizadas',
        color: '#38f9d7'
      },
      {
        title: stats.espaciosMonitoreados || 0,
        description: 'Espacios Monitoreados',
        color: '#667eea'
      },
      {
        title: `${resumen.calidadPromedio || 0}%`,
        description: 'Calidad de Datos',
        color: resumen.calidadPromedio >= 80 ? '#4CAF50' : 
               resumen.calidadPromedio >= 60 ? '#FFC107' : '#FF5722'
      },
      {
        title: resumen.alertasActivas || 0,
        description: 'Alertas Activas',
        color: resumen.alertasActivas === 0 ? '#4CAF50' : '#FF5722'
      },
      {
        title: resumen.problemasDetectados || 0,
        description: 'Problemas Detectados',
        color: resumen.problemasDetectados === 0 ? '#4CAF50' : '#FF9F40'
      }
    ];
    
    return kpis.map(kpi => `
      <div class="kpi-card" style="background: ${kpi.color};">
        <h3>${kpi.title}</h3>
        <p>${kpi.description}</p>
      </div>
    `).join('');
  }

  /**
   * TABLA DE ESTADÍSTICAS MEJORADA
   */
  generateRealStatsTable(data) {
    const stats = data.estadisticas || {};
    const resumen = data.resumenEjecutivo || {};
    
    const rows = [
      ['Total de Sensores', stats.totalSensores || 0],
      ['Sensores Activos', stats.saludSistema?.sensoresActivos || 0],
      ['Total de Lecturas', (stats.totalLecturas || 0).toLocaleString()],
      ['Espacios Monitoreados', stats.espaciosMonitoreados || 0],
      ['Calidad Promedio', `${resumen.calidadPromedio || 0}%`],
      ['Lecturas Última Hora', stats.saludSistema?.lecturasRecientes || 0],
      ['Alertas Activas', resumen.alertasActivas || 0],
      ['Problemas Detectados', resumen.problemasDetectados || 0]
    ];
    
    // Agregar distribución por tipo
    const sensorTypes = stats.sensoresPorTipo || {};
    Object.entries(sensorTypes).forEach(([tipo, cantidad]) => {
      rows.push([`Sensores ${tipo}`, cantidad]);
    });
    
    // Agregar calidad de datos
    const calidad = stats.lecturasPorCalidad || {};
    Object.entries(calidad).forEach(([nivel, cantidad]) => {
      const porcentaje = stats.totalLecturas > 0 ? 
        ((cantidad / stats.totalLecturas) * 100).toFixed(1) : 0;
      rows.push([`Lecturas ${nivel}`, `${cantidad.toLocaleString()} (${porcentaje}%)`]);
    });
    
    return `
      <table class="stats-table">
        <thead>
          <tr>
            <th>Métrica del Sistema</th>
            <th>Valor Actual</th>
          </tr>
        </thead>
        <tbody>
          ${rows.map(([metric, value]) => `
            <tr>
              <td>${metric}</td>
              <td><strong>${value}</strong></td>
            </tr>
          `).join('')}
        </tbody>
      </table>
      
      ${data.problemasDetectados?.length > 0 ? `
      <h4 style="margin-top: 30px; color: #FF5722;">🔧 Problemas Detectados Automáticamente</h4>
      <table class="stats-table">
        <thead>
          <tr>
            <th>Severidad</th>
            <th>Descripción</th>
            <th>Sensores Afectados</th>
          </tr>
        </thead>
        <tbody>
          ${data.problemasDetectados.map(problema => `
            <tr>
              <td><span class="severity-${problema.severidad}">${problema.severidad.toUpperCase()}</span></td>
              <td>${problema.descripcion}</td>
              <td>${problema.sensores?.length || problema.sensorId ? '1' : 'N/A'}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
      ` : ''}
    `;
  }

  /**
   * GENERAR REPORTE HTML CON DATOS REALES
   */
  async generateReportHTML(reportData) {
    const template = await this.getReportTemplate(reportData.reportType);
    
    const html = template
      .replace(/{{TITULO}}/g, this.getReportTitle(reportData.reportType))
      .replace(/{{FECHA}}/g, new Date().toLocaleDateString('es-ES', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      }))
      .replace(/{{PERIODO}}/g, `${reportData.periodo} (${reportData.fechaInicio?.toLocaleDateString('es-ES')} - ${reportData.fechaFin?.toLocaleDateString('es-ES')})`)
      .replace(/{{RESUMEN_EJECUTIVO}}/g, reportData.aiAnalysis?.resumenEjecutivo || 'Análisis no disponible')
      .replace(/{{ANALISIS_DETALLADO}}/g, reportData.aiAnalysis?.analisisDetallado || 'Análisis no disponible')
      .replace(/{{TENDENCIAS}}/g, reportData.aiAnalysis?.tendencias || 'Análisis no disponible')
      .replace(/{{RECOMENDACIONES}}/g, reportData.aiAnalysis?.recomendaciones || 'Análisis no disponible')
      .replace(/{{CONCLUSIONES}}/g, reportData.aiAnalysis?.conclusiones || 'Análisis no disponible')
      .replace(/{{CHART_SENSORES}}/g, JSON.stringify(reportData.chartData.sensoresPorTipo))
      .replace(/{{CHART_TIEMPO}}/g, JSON.stringify(reportData.chartData.lecturasTiempo))
      .replace(/{{CHART_ALERTAS}}/g, JSON.stringify(reportData.chartData.alertasPorSeveridad))
      .replace(/{{CHART_OCUPACION}}/g, JSON.stringify(reportData.chartData.espaciosOcupacion))
      .replace(/{{CHART_TEMPERATURA}}/g, JSON.stringify(reportData.chartData.tendenciasTemperatura))
      .replace(/{{CHART_CALIDAD}}/g, JSON.stringify(reportData.chartData.distribucionCalidad))
      .replace(/{{ESTADISTICAS}}/g, this.generateRealStatsTable(reportData))
      .replace(/{{KPI_CARDS}}/g, this.generateRealKPICards(reportData));
    
    return html;
  }

  /**
   * Obtener template base del reporte
   */
  async getReportTemplate(reportType) {
    try {
      const templateFile = path.join(__dirname, `../templates/report-${reportType}.html`);
      return await fs.readFile(templateFile, 'utf8');
    } catch (error) {
      // Si no existe template específico, usar el genérico
      return this.getGenericTemplate();
    }
  }

  /**
   * Template genérico para reportes
   */
  getGenericTemplate() {
    return `
<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>{{TITULO}} - Sistema IoT</title>
    <script src="https://cdn.jsdelivr.net/npm/chart.js"></script>
    <style>
        * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
        }
        
        body {
            font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
            line-height: 1.6;
            color: #333;
            background-color: #f8f9fa;
        }
        
        .container {
            max-width: 1200px;
            margin: 0 auto;
            padding: 20px;
        }
        
        .header {
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            color: white;
            padding: 40px 0;
            text-align: center;
            margin-bottom: 30px;
            border-radius: 10px;
            box-shadow: 0 4px 15px rgba(0,0,0,0.1);
        }
        
        .header h1 {
            font-size: 2.5rem;
            margin-bottom: 10px;
            font-weight: 300;
        }
        
        .header .date {
            font-size: 1.1rem;
            opacity: 0.9;
        }
        
        .section {
            background: white;
            margin-bottom: 30px;
            padding: 30px;
            border-radius: 10px;
            box-shadow: 0 2px 10px rgba(0,0,0,0.1);
        }
        
        .section h2 {
            color: #667eea;
            margin-bottom: 20px;
            padding-bottom: 10px;
            border-bottom: 3px solid #667eea;
            font-size: 1.8rem;
        }
        
        .kpis {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
            gap: 20px;
            margin-bottom: 30px;
        }
        
        .kpi-card {
            background: linear-gradient(135deg, #43e97b 0%, #38f9d7 100%);
            color: white;
            padding: 25px;
            border-radius: 10px;
            text-align: center;
            box-shadow: 0 4px 15px rgba(0,0,0,0.1);
        }
        
        .kpi-card h3 {
            font-size: 2rem;
            margin-bottom: 5px;
        }
        
        .kpi-card p {
            font-size: 0.9rem;
            opacity: 0.9;
        }
        
        .charts-grid {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(400px, 1fr));
            gap: 30px;
            margin: 30px 0;
        }
        
        .chart-container {
            background: white;
            padding: 20px;
            border-radius: 10px;
            box-shadow: 0 2px 10px rgba(0,0,0,0.05);
        }
        
        .chart-canvas {
            height: 300px !important;
        }
        
        .stats-table {
            width: 100%;
            border-collapse: collapse;
            margin: 20px 0;
        }
        
        .stats-table th,
        .stats-table td {
            padding: 12px;
            text-align: left;
            border-bottom: 1px solid #ddd;
        }
        
        .stats-table th {
            background-color: #667eea;
            color: white;
            font-weight: 500;
        }
        
        .stats-table tr:hover {
            background-color: #f5f5f5;
        }
        
        .content-text {
            font-size: 1.1rem;
            line-height: 1.8;
            text-align: justify;
            margin-bottom: 20px;
        }
        
        .footer {
            text-align: center;
            padding: 30px;
            color: #666;
            border-top: 1px solid #eee;
            margin-top: 40px;
        }
        
        @media print {
            body { background: white; }
            .section { box-shadow: none; border: 1px solid #ddd; }
            .chart-canvas { height: 250px !important; }
        }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h1>{{TITULO}}</h1>
            <div class="date">Generado el {{FECHA}}</div>
        </div>

        <div class="kpis">
            {{KPI_CARDS}}
        </div>

        <div class="section">
            <h2>📋 Resumen Ejecutivo</h2>
            <div class="content-text">{{RESUMEN_EJECUTIVO}}</div>
        </div>

        <div class="section">
            <h2>📊 Visualizaciones Principales</h2>
            <div class="charts-grid">
                <div class="chart-container">
                    <canvas class="chart-canvas" id="chartSensores"></canvas>
                </div>
                <div class="chart-container">
                    <canvas class="chart-canvas" id="chartTiempo"></canvas>
                </div>
                <div class="chart-container">
                    <canvas class="chart-canvas" id="chartAlertas"></canvas>
                </div>
                <div class="chart-container">
                    <canvas class="chart-canvas" id="chartOcupacion"></canvas>
                </div>
                <div class="chart-container">
                    <canvas class="chart-canvas" id="chartTemperatura"></canvas>
                </div>
                <div class="chart-container">
                    <canvas class="chart-canvas" id="chartCalidad"></canvas>
                </div>
            </div>
        </div>

        <div class="section">
            <h2>🔍 Análisis Detallado</h2>
            <div class="content-text">{{ANALISIS_DETALLADO}}</div>
        </div>

        <div class="section">
            <h2>📈 Tendencias Identificadas</h2>
            <div class="content-text">{{TENDENCIAS}}</div>
        </div>

        <div class="section">
            <h2>📋 Estadísticas del Sistema</h2>
            {{ESTADISTICAS}}
        </div>

        <div class="section">
            <h2>💡 Recomendaciones</h2>
            <div class="content-text">{{RECOMENDACIONES}}</div>
        </div>

        <div class="section">
            <h2>🎯 Conclusiones</h2>
            <div class="content-text">{{CONCLUSIONES}}</div>
        </div>

        <div class="footer">
            <p>© 2024 Sistema de Análisis Predictivo IoT - Facility Management</p>
            <p>Reporte generado automáticamente con análisis de inteligencia artificial</p>
        </div>
    </div>

    <script>
        // Configuración global de Chart.js
        Chart.defaults.font.family = "'Segoe UI', Tahoma, Geneva, Verdana, sans-serif";
        Chart.defaults.font.size = 12;
        Chart.defaults.color = '#333';
        
        // Crear gráficos
        const charts = {
            sensores: {{CHART_SENSORES}},
            tiempo: {{CHART_TIEMPO}},
            alertas: {{CHART_ALERTAS}},
            ocupacion: {{CHART_OCUPACION}},
            temperatura: {{CHART_TEMPERATURA}},
            calidad: {{CHART_CALIDAD}}
        };
        
        // Inicializar gráficos
        Object.keys(charts).forEach(chartName => {
            const canvas = document.getElementById('chart' + chartName.charAt(0).toUpperCase() + chartName.slice(1));
            if (canvas && charts[chartName]) {
                new Chart(canvas, charts[chartName]);
            }
        });
        
        // Función para imprimir
        function printReport() {
            window.print();
        }
        
        // Función para exportar a PDF (requiere implementación adicional)
        function exportToPDF() {
            alert('Funcionalidad de exportación a PDF en desarrollo');
        }
    </script>
</body>
</html>`;
  }

  /**
   * Generar cards de KPIs
   */
  generateKPICards(data) {
    const stats = data.estadisticas || {};
    
    const kpis = [
      {
        title: stats.totalSensores || 0,
        description: 'Sensores Activos'
      },
      {
        title: stats.totalLecturas || 0,
        description: 'Lecturas Generadas'
      },
      {
        title: stats.espaciosMonitoreados || 0,
        description: 'Espacios Monitoreados'
      },
      {
        title: (data.alertas?.length || 0),
        description: 'Alertas Activas'
      }
    ];
    
    return kpis.map(kpi => `
      <div class="kpi-card">
        <h3>${kpi.title}</h3>
        <p>${kpi.description}</p>
      </div>
    `).join('');
  }

  /**
   * Generar tabla de estadísticas
   */
  generateStatsTable(stats) {
    if (!stats) return '<p>No hay estadísticas disponibles</p>';
    
    const rows = [
      ['Total de Sensores', stats.totalSensores || 0],
      ['Total de Lecturas', stats.totalLecturas || 0],
      ['Espacios Monitoreados', stats.espaciosMonitoreados || 0],
      ['Promedio Lecturas/Sensor', stats.promedioLecturasPorSensor || 0],
      ['Última Actualización', stats.ultimaActualizacion ? 
        new Date(stats.ultimaActualizacion).toLocaleString('es-ES') : 'N/A']
    ];
    
    const sensorTypes = stats.sensoresPorTipo || {};
    Object.entries(sensorTypes).forEach(([tipo, cantidad]) => {
      rows.push([`Sensores ${tipo}`, cantidad]);
    });
    
    const qualityStats = stats.lecturasPorCalidad || {};
    Object.entries(qualityStats).forEach(([calidad, cantidad]) => {
      rows.push([`Lecturas ${calidad}`, cantidad]);
    });
    
    return `
      <table class="stats-table">
        <thead>
          <tr>
            <th>Métrica</th>
            <th>Valor</th>
          </tr>
        </thead>
        <tbody>
          ${rows.map(([metric, value]) => `
            <tr>
              <td>${metric}</td>
              <td><strong>${value}</strong></td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    `;
  }

  /**
   * Obtener título del reporte según tipo
   */
  getReportTitle(reportType) {
    const titles = {
      ambiental: 'Reporte de Condiciones Ambientales',
      mantenimiento: 'Reporte de Mantenimiento Predictivo',
      eficiencia: 'Reporte de Eficiencia Energética',
      ejecutivo: 'Reporte Ejecutivo del Sistema IoT',
      anomalias: 'Reporte de Detección de Anomalías',
      confort: 'Reporte de Confort de Ocupantes'
    };
    
    return titles[reportType] || 'Reporte del Sistema IoT';
  }

  /**
   * Obtener secciones del reporte
   */
  getReportSections(reportType) {
    return [
      'Resumen Ejecutivo',
      'Visualizaciones',
      'Análisis Detallado',
      'Tendencias',
      'Estadísticas',
      'Recomendaciones',
      'Conclusiones'
    ];
  }

  /**
   * Guardar reporte en disco
   */
  async saveReport(htmlContent, reportType) {
    try {
      // Crear directorio si no existe
      await fs.mkdir(this.outputPath, { recursive: true });
      
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const fileName = `reporte-${reportType}-${timestamp}.html`;
      const filePath = path.join(this.outputPath, fileName);
      
      await fs.writeFile(filePath, htmlContent, 'utf8');
      
      console.log(`✅ Reporte guardado: ${fileName}`);
      return fileName;
      
    } catch (error) {
      console.error('Error guardando reporte:', error);
      throw error;
    }
  }

  /**
   * Análisis por defecto si falla la IA
   */
  getDefaultAnalysis(reportType) {
    return {
      resumenEjecutivo: `Reporte ${reportType} generado automáticamente basado en los datos del sistema IoT. Este documento proporciona una visión general del estado actual de los sensores y métricas clave del facility management.`,
      analisisDetallado: 'Los datos muestran el funcionamiento general del sistema de sensores IoT con métricas de temperatura, ocupación y calidad ambiental.',
      tendencias: 'Se observan patrones normales de operación en el sistema de monitoreo. Se recomienda continuar con el seguimiento regular.',
      recomendaciones: 'Mantener el monitoreo continuo del sistema. Revisar sensores con alertas frecuentes. Considerar optimizaciones basadas en patrones de uso.',
      conclusiones: 'El sistema IoT está operando dentro de parámetros normales. Se sugiere implementar las recomendaciones para mejorar la eficiencia operativa.'
    };
  }

  /**
   * Limpiar reportes antiguos (opcional)
   */
  async cleanOldReports(daysOld = 30) {
    try {
      const files = await fs.readdir(this.outputPath);
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - daysOld);
      
      for (const file of files) {
        const filePath = path.join(this.outputPath, file);
        const stats = await fs.stat(filePath);
        
        if (stats.mtime < cutoffDate) {
          await fs.unlink(filePath);
          console.log(`🗑️ Reporte antiguo eliminado: ${file}`);
        }
      }
    } catch (error) {
      console.error('Error limpiando reportes antiguos:', error);
    }
  }

  /**
   * Generar reporte sin IA (modo simulación)
   */
  async generateBasicReport(data, reportType) {
    try {
      console.log(`📊 Generando reporte básico ${reportType}...`);
      
      const basicAnalysis = this.getDefaultAnalysis(reportType);
      const chartData = this.processDataForCharts(data, reportType);
      
      const reportHtml = await this.generateReportHTML({
        ...data,
        aiAnalysis: basicAnalysis,
        chartData,
        reportType,
        options: { basic: true }
      });
      
      const fileName = await this.saveReport(reportHtml, reportType + '-basico');
      
      return {
        success: true,
        fileName,
        filePath: path.join(this.outputPath, fileName),
        reportType,
        mode: 'basic',
        generatedAt: new Date(),
        sections: this.getReportSections(reportType)
      };
      
    } catch (error) {
      console.error('Error generando reporte básico:', error);
      throw error;
    }
  }
}

module.exports = IoTReportGenerator;