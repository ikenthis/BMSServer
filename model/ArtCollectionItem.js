const mongoose = require('mongoose');

const ArtCollectionItemSchema = new mongoose.Schema({
  // Información básica
  itemId: {
    type: String,
    required: true,
    unique: true
  },
  name: {
    type: String,
    required: true
  },
  description: {
    type: String
  },
  
  // Tipo de obra
  type: {
    type: String,
    enum: ['Pintura', 'Escultura', 'Libro', 'Manuscrito', 'Fotografía', 'Textil', 'Cerámica', 'Joyería', 'Otro'],
    required: true
  },
  
  // Información de catalogación
  author: {
    type: String
  },
  creationDate: {
    type: String // Para fechas históricas que pueden no ser precisas
  },
  period: {
    type: String // Ej: "Renacimiento", "Barroco", etc.
  },
  technique: {
    type: String
  },
  materials: [{
    type: String
  }],
  dimensions: {
    height: Number,
    width: Number,
    depth: Number,
    diameter: Number,
    weight: Number,
    unit: {
      type: String,
      enum: ['cm', 'm', 'mm', 'kg', 'g'],
      default: 'cm'
    }
  },
  
  // Fechas de gestión
  registrationDate: {
    type: Date,
    default: Date.now
  },
  restaurationSchedule: {
    startDate: Date,
    endDate: Date,
    status: {
      type: String,
      enum: ['Pendiente', 'En proceso', 'Completada', 'Cancelada'],
      default: 'Pendiente'
    }
  },
  lastModified: {
    type: Date,
    default: Date.now
  },
  
  // Datos de ubicación
  spaceGuid: {
    type: String,
    required: true,
    index: true // Indexar para búsquedas rápidas
  },
  spaceId: Number,
  spaceName: String,
  //spaceLongName: String,
  modelId: String,
  position: {
    x: Number,
    y: Number,
    z: Number
  },
  rotation: {
    x: Number,
    y: Number,
    z: Number
  },
  scale: {
    x: {
      type: Number,
      default: 1
    },
    y: {
      type: Number,
      default: 1
    },
    z: {
      type: Number,
      default: 1
    }
  },
  
  // Modelo 3D
  modelUrl: String,
  modelType: {
    type: String,
    enum: ['gltf', 'obj', 'fbx', 'custom'],
    default: 'gltf'
  },
  
  // Imágenes y documentación
  images: [{
    url: String,
    type: {
      type: String,
      enum: ['principal', 'antes', 'después', 'detalle', 'otro'],
      default: 'principal'
    },
    description: String,
    uploadDate: {
      type: Date,
      default: Date.now
    }
  }],
  
  // Documentos relacionados
  documents: [{
    url: String,
    title: String,
    type: {
      type: String,
      enum: ['informe', 'certificado', 'ficha', 'publicación', 'otro'],
      default: 'informe'
    },
    uploadDate: {
      type: Date,
      default: Date.now
    }
  }],
  
  // Estado de conservación
  conservationState: {
    initialState: {
      rating: {
        type: Number,
        min: 1,
        max: 10
      },
      description: String,
      date: Date
    },
    currentState: {
      rating: {
        type: Number,
        min: 1,
        max: 10
      },
      description: String,
      date: Date
    }
  },
  
  // Personas relacionadas con la restauración
  assignedRestorers: [{
    name: String,
    email: String,
    role: String
  }],
  
  // Historial de intervenciones
  interventionHistory: [{
    date: Date,
    description: String,
    technician: String,
    materials: [String],
    notes: String
  }],
  
  // Notas y campos adicionales
  notes: String,
  tags: [String],
  customFields: {
    type: Map,
    of: mongoose.Schema.Types.Mixed
  },
  
  // Visibilidad y control
  isVisible: {
    type: Boolean,
    default: true
  },
  isArchived: {
    type: Boolean,
    default: false
  }
}, { 
  timestamps: true 
});

// Índices para búsquedas comunes
ArtCollectionItemSchema.index({ type: 1 });
ArtCollectionItemSchema.index({ registrationDate: 1 });
ArtCollectionItemSchema.index({ 'restaurationSchedule.status': 1 });

// Método para calcular si hay un retraso en la restauración
ArtCollectionItemSchema.methods.isDelayed = function() {
  if (this.restaurationSchedule.status === 'En proceso' && 
      this.restaurationSchedule.endDate < new Date()) {
    return true;
  }
  return false;
};

// Método para calcular tiempo restante para finalización
ArtCollectionItemSchema.methods.getDaysRemaining = function() {
  if (!this.restaurationSchedule.endDate) return null;
  
  const now = new Date();
  const end = new Date(this.restaurationSchedule.endDate);
  const diffTime = end - now;
  return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
};

module.exports = mongoose.model('ArtCollectionItem', ArtCollectionItemSchema);