// models/bimModel.js - Esquema para los modelos BIM
const mongoose = require('mongoose');

const bimModelSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Un modelo debe tener un nombre'],
    trim: true
  },
  description: {
    type: String,
    trim: true
  },
  fileName: {
    type: String,
    required: [true, 'Un modelo debe tener un nombre de archivo']
  },
  fileType: {
    type: String
  },
  fileSize: {
    type: Number
  },
  fileUrl: {
    type: String,
    required: [true, 'Un modelo debe tener una URL de archivo']
  },
  firebasePath: {
    type: String
  },
  uploadDate: {
    type: Date,
    default: Date.now
  },
  lastModified: {
    type: Date,
    default: Date.now
  },
  categories: [String],
  owner: {
    type: mongoose.Schema.ObjectId,
    ref: 'User'
  },
  projectId: {
    type: mongoose.Schema.ObjectId,
    ref: 'Project'
  },
  metadata: {
    type: Object,
    default: {}
  },
  storageType: {
    type: String,
    enum: ['local', 'firebase', 's3'],
    default: 'local'
  },
  status: {
    type: String,
    enum: ['active', 'archived', 'deleted'],
    default: 'active'
  },
  uploadedBy: {
    type: String,
    default: 'anonymous'
  },
  // Para compatibilidad con sistemas que usan createdAt
  createdAt: {
    type: Date,
    default: Date.now
  }
}, {
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Índices para mejorar el rendimiento de las búsquedas
bimModelSchema.index({ name: 1 });
bimModelSchema.index({ status: 1, createdAt: -1 });
bimModelSchema.index({ owner: 1 });
bimModelSchema.index({ projectId: 1 });

// Middleware para asegurar que createdAt siempre coincida con uploadDate
bimModelSchema.pre('save', function(next) {
  if (this.isNew) {
    this.createdAt = this.uploadDate;
  }
  next();
});

// Virtuals: elementos asociados
bimModelSchema.virtual('elements', {
  ref: 'BuildingElement',
  foreignField: 'modelId',
  localField: '_id'
});

// Método para verificar si el modelo está en Firebase
bimModelSchema.methods.isStoredInFirebase = function() {
  return this.storageType === 'firebase' && (this.firebasePath || (this.fileUrl && this.fileUrl.includes('firebase')));
};

// Método para obtener la ruta del archivo en Firebase
bimModelSchema.methods.getFirebasePath = function() {
  if (this.firebasePath) {
    return this.firebasePath;
  }
  
  if (this.fileUrl && this.fileUrl.includes('firebase')) {
    try {
      const urlObj = new URL(this.fileUrl);
      const pathMatch = urlObj.pathname.match(/\/o\/([^?]+)/);
      if (pathMatch && pathMatch[1]) {
        return decodeURIComponent(pathMatch[1]);
      }
    } catch (error) {
      console.error('Error al analizar URL de Firebase:', error);
    }
  }
  
  if (this.fileName) {
    return `uploads/${this.fileName}`;
  }
  
  return null;
};

// Método estático para encontrar modelos activos
bimModelSchema.statics.findActive = function() {
  return this.find({ status: 'active' });
};

// Método estático para encontrar el modelo más reciente
bimModelSchema.statics.findLatest = function() {
  return this.findOne({ status: 'active' }).sort({ createdAt: -1 });
};

// Crear el modelo
const BimModel = mongoose.model('BimModel', bimModelSchema);

module.exports = BimModel;