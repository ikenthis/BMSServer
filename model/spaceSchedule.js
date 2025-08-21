// models/SpaceSchedule.js
const mongoose = require('mongoose');

/**
 * Esquema de Mongoose para las reservas de espacios
 */
const spaceScheduleSchema = new mongoose.Schema({
  scheduleId: {
    type: String,
    required: true,
    unique: true,
    index: true
  },
  title: {
    type: String,
    required: true,
    trim: true
  },
  description: {
    type: String,
    trim: true
  },
  activityType: {
    type: String,
    required: true
  },
  startDate: {
    type: Date,
    required: true
  },
  endDate: {
    type: Date,
    required: true
  },
  startTime: {
    type: String
  },
  endTime: {
    type: String
  },
  allDay: {
    type: Boolean,
    default: false
  },
  responsible: {
    name: {
      type: String,
      required: true,
      trim: true
    },
    email: {
      type: String,
      required: true,
      trim: true
    },
    department: {
      type: String,
      trim: true
    },
    phone: {
      type: String,
      trim: true
    }
  },
  participants: [{
    name: {
      type: String,
      required: true,
      trim: true
    },
    email: {
      type: String,
      required: true,
      trim: true
    },
    role: {
      type: String,
      trim: true
    },
    _id: false
  }],
  resources: [{
    name: {
      type: String,
      required: true,
      trim: true
    },
    quantity: {
      type: Number,
      default: 1,
      min: 1
    },
    type: {
      type: String
    },
    _id: false
  }],
  status: {
    type: String,
    default: 'Programada'
  },
  priority: {
    type: String,
    default: 'Media'
  },
  requiresSpecialAccess: {
    type: Boolean,
    default: false
  },
  specialAccessDetails: {
    type: String,
    trim: true
  },
  requiresConservationReview: {
    type: Boolean,
    default: false
  },
  conservationNotes: {
    type: String,
    trim: true
  },
  spaceGuid: {
    type: String,
    required: true,
    index: true
  },
  spaceId: {
    type: Number,
    required: true
  },
  spaceName: {
    type: String,
    required: true,
    trim: true
  },
  modelId: {
    type: String,
    required: true
  },
  recurrence: {
    isRecurring: {
      type: Boolean,
      default: false
    },
    pattern: {
      type: String,
      default: 'Diaria'
    },
    interval: {
      type: Number,
      default: 1,
      min: 1
    },
    weekDays: [{
      type: String
    }],
    endAfterOccurrences: {
      type: Number,
      min: 0
    },
    endByDate: {
      type: Date
    }
  },
  approvalStatus: {
    type: String,
    default: 'Pendiente'
  },
  approvedBy: {
    type: String,
    trim: true
  },
  approvalDate: {
    type: Date
  },
  documents: [{
    name: {
      type: String,
      required: true,
      trim: true
    },
    url: {
      type: String,
      required: true,
      trim: true
    },
    type: {
      type: String,
      default: 'Otros'
    },
    _id: false
  }],
  tags: [{
    type: String,
    trim: true
  }],
  notes: {
    type: String,
    trim: true
  },
  relatedActivities: [{
    type: String,
    trim: true
  }],
  impactAssessment: {
    environmentalImpact: {
      type: String,
      trim: true
    },
    heritageImpact: {
      type: String,
      trim: true
    },
    visitorImpact: {
      type: String,
      trim: true
    },
    mitigationMeasures: {
      type: String,
      trim: true
    }
  },
  securityRequirements: {
    type: String,
    trim: true
  },
  accessibilityRequirements: {
    type: String,
    trim: true
  },
  estimatedAttendance: {
    type: Number,
    default: 0,
    min: 0
  },
  createdBy: {
    type: mongoose.Schema.ObjectId,
    ref: 'User'
  }
}, {
  timestamps: true
});

// Índices para optimizar búsquedas comunes
spaceScheduleSchema.index({ spaceGuid: 1, startDate: 1, endDate: 1 });
spaceScheduleSchema.index({ startDate: 1, endDate: 1 });
spaceScheduleSchema.index({ 'responsible.email': 1 });
spaceScheduleSchema.index({ status: 1 });
spaceScheduleSchema.index({ approvalStatus: 1 });

// Método para generar un ID único
spaceScheduleSchema.statics.generateUniqueId = function() {
  return `SCH-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 7)}`.toUpperCase();
};

// Middleware pre-save para asignar un scheduleId único si no existe
spaceScheduleSchema.pre('save', async function(next) {
  if (!this.scheduleId) {
    this.scheduleId = this.constructor.generateUniqueId();
  }
  next();
});

// Método para verificar conflictos de programación
spaceScheduleSchema.statics.checkConflicts = async function(checkData) {
  const { spaceGuid, startDate, endDate, startTime, endTime, allDay, excludeId } = checkData;
  
  // Construir la consulta base
  const query = {
    spaceGuid,
    $or: [
      // Caso 1: El evento existente cubre completamente el nuevo evento
      {
        startDate: { $lte: new Date(startDate) },
        endDate: { $gte: new Date(endDate) }
      },
      // Caso 2: El nuevo evento comienza durante un evento existente
      {
        startDate: { $lte: new Date(startDate) },
        endDate: { $gte: new Date(startDate) }
      },
      // Caso 3: El nuevo evento termina durante un evento existente
      {
        startDate: { $lte: new Date(endDate) },
        endDate: { $gte: new Date(endDate) }
      },
      // Caso 4: El nuevo evento cubre completamente un evento existente
      {
        startDate: { $gte: new Date(startDate) },
        endDate: { $lte: new Date(endDate) }
      }
    ]
  };
  
  // Si se proporciona un ID a excluir (en caso de edición)
  if (excludeId) {
    query.scheduleId = { $ne: excludeId };
  }
  
  const conflicts = await this.find(query);
  
  // Si no es un evento de todo el día, filtrar más por conflictos de tiempo
  let timeFilteredConflicts = conflicts;
  if (!allDay) {
    timeFilteredConflicts = conflicts.filter(conflict => {
      // Si el conflicto es un evento de todo el día, es un conflicto
      if (conflict.allDay) return true;
      
      // Verificar superposición de tiempos para el mismo día
      const conflictStartDate = new Date(conflict.startDate);
      const conflictEndDate = new Date(conflict.endDate);
      const newStartDate = new Date(startDate);
      const newEndDate = new Date(endDate);
      
      // Si hay superposición de fechas
      if (!(conflictEndDate < newStartDate || conflictStartDate > newEndDate)) {
        // Para eventos el mismo día, verificar conflictos de tiempo
        if (conflictStartDate.toDateString() === newStartDate.toDateString() ||
            conflictEndDate.toDateString() === newEndDate.toDateString()) {
          
          // Convertir tiempos a minutos para comparación más fácil
          const newStartMinutes = timeToMinutes(startTime);
          const newEndMinutes = timeToMinutes(endTime);
          const conflictStartMinutes = timeToMinutes(conflict.startTime);
          const conflictEndMinutes = timeToMinutes(conflict.endTime);
          
          // Verificar superposición de tiempos
          return (
            (newStartMinutes <= conflictStartMinutes && newEndMinutes > conflictStartMinutes) ||
            (newStartMinutes >= conflictStartMinutes && newStartMinutes < conflictEndMinutes) ||
            (newStartMinutes <= conflictStartMinutes && newEndMinutes >= conflictEndMinutes)
          );
        }
        
        return true; // Para diferentes días con superposición de fechas, es un conflicto
      }
      
      return false; // No hay superposición de fechas, no es un conflicto
    });
  }
  
  return {
    hasConflicts: timeFilteredConflicts.length > 0,
    conflictsCount: timeFilteredConflicts.length,
    conflicts: timeFilteredConflicts
  };
};

// Función auxiliar para convertir tiempo (HH:MM) a minutos
function timeToMinutes(timeStr) {
  if (!timeStr) return 0;
  const [hours, minutes] = timeStr.split(':').map(Number);
  return hours * 60 + minutes;
}

const SpaceSchedule = mongoose.model('SpaceSchedule', spaceScheduleSchema);

module.exports = SpaceSchedule;