// model/bimElementInfo.js
const mongoose = require('mongoose');

// Define schema for BIM element information
const bimElementInfoSchema = new mongoose.Schema({
  // UUID - identificador único universal para el elemento
  elementUuid: {
    type: String,
    index: true,
    unique: true // Garantizar que cada elemento tenga un UUID único
  },
  
  // Reference to the BIM element (mantenemos para compatibilidad)
  modelId: {
    type: String,
    required: true,
    index: true
  },
  localId: {
    type: Number,
    required: true,
    index: true
  },
  
  // Basic element information
  elementName: {
    type: String,
    required: true
  },
  elementType: String,
  category: String,
  
  // Facility management information
  description: String,
  location: String,
  
  // Maintenance information
  installationDate: Date,
  warrantyExpiration: Date,
  lastMaintenanceDate: Date,
  nextMaintenanceDate: Date,
  maintenanceFrequency: String, // e.g., "daily", "weekly", "monthly", "quarterly", "biannual", "annual", "biennial"
  maintenanceInstructions: String,
  
  // Technical specifications
  manufacturer: String,
  model: String,
  serialNumber: String,
  specifications: {
    type: Map,
    of: String
  },
  
  // Cost and procurement information
  cost: Number,
  purchaseDate: Date,
  supplier: String,
  supplierContact: String,
  
  // Files and documents (references to Firebase Storage)
  documents: {
    type: [{
      _id: { 
        type: String,
        required: true
      },
      name: { 
        type: String,
        required: true 
      },
      type: { 
        type: String, 
        default: 'file' 
      },
      url: { 
        type: String,
        required: true 
      },
      uploadDate: { 
        type: Date, 
        default: Date.now 
      },
      description: String
    }],
    default: [] // Inicializa como array vacío
  },
  
  images: {
    type: [{
      _id: { 
        type: String,
        required: true 
      },
      name: { 
        type: String,
        required: true 
      },
      url: { 
        type: String,
        required: true 
      },
      uploadDate: { 
        type: Date, 
        default: Date.now 
      },
      description: String
    }],
    default: [] // Inicializa como array vacío
  },
  
  videos: {
    type: [{
      _id: { 
        type: String,
        required: true 
      },
      name: { 
        type: String,
        required: true 
      },
      url: { 
        type: String,
        required: true 
      },
      uploadDate: { 
        type: Date, 
        default: Date.now 
      },
      description: String
    }],
    default: [] // Inicializa como array vacío
  },
  
  // History of element modifications
  history: {
    type: [{
      _id: { 
        type: String,
        required: true 
      },
      date: {
        type: Date,
        default: Date.now
      },
      action: { 
        type: String,
        enum: ['maintenance', 'repair', 'inspection', 'replacement', 'upgrade', 'other'],
        default: 'maintenance'
      },
      description: { 
        type: String,
        required: true 
      },
      performedBy: String,
      cost: Number,
      notes: String
    }],
    default: [] // Inicializa como array vacío
  },
  
  // Custom attributes for flexibility
  customAttributes: {
    type: Map,
    of: mongoose.Schema.Types.Mixed,
    default: {} // Inicializa como objeto vacío
  },
  
  // Metadata
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  },
  createdBy: String,
  updatedBy: String
}, {
  // Enable automatic timestamps updates
  timestamps: true
});

// Create a compound index for efficient querying by modelId and localId
bimElementInfoSchema.index({ modelId: 1, localId: 1 });

// Virtual para calcular si el mantenimiento está próximo o atrasado
bimElementInfoSchema.virtual('maintenanceStatus').get(function() {
  if (!this.nextMaintenanceDate) return 'noScheduled';
  
  const today = new Date();
  const nextMaintenance = new Date(this.nextMaintenanceDate);
  
  if (nextMaintenance < today) {
    return 'overdue';
  }
  
  // Calcular días hasta el próximo mantenimiento
  const daysUntil = Math.ceil((nextMaintenance - today) / (1000 * 60 * 60 * 24));
  
  if (daysUntil <= 7) {
    return 'upcoming';
  } else if (daysUntil <= 30) {
    return 'planned';
  } else {
    return 'scheduled';
  }
});

// Método para generar el próximo mantenimiento basado en la frecuencia
bimElementInfoSchema.methods.calculateNextMaintenance = function(fromDate = null) {
  if (!this.maintenanceFrequency) return null;
  
  const baseDate = fromDate || this.lastMaintenanceDate || new Date();
  let nextDate = new Date(baseDate);
  
  switch (this.maintenanceFrequency) {
    case 'daily':
      nextDate.setDate(nextDate.getDate() + 1);
      break;
    case 'weekly':
      nextDate.setDate(nextDate.getDate() + 7);
      break;
    case 'monthly':
      nextDate.setMonth(nextDate.getMonth() + 1);
      break;
    case 'quarterly':
      nextDate.setMonth(nextDate.getMonth() + 3);
      break;
    case 'biannual':
      nextDate.setMonth(nextDate.getMonth() + 6);
      break;
    case 'annual':
      nextDate.setFullYear(nextDate.getFullYear() + 1);
      break;
    case 'biennial':
      nextDate.setFullYear(nextDate.getFullYear() + 2);
      break;
    default:
      return null;
  }
  
  return nextDate;
};

// Pre-save hook para asignar automáticamente elementUuid si no existe
bimElementInfoSchema.pre('save', function(next) {
  if (!this.elementUuid) {
    const { v4: uuidv4 } = require('uuid');
    this.elementUuid = uuidv4();
  }
  next();
});

module.exports = mongoose.model('BimElementInfo', bimElementInfoSchema);