// models/maintenanceModel.js
const mongoose = require('mongoose');

const maintenanceSchema = new mongoose.Schema({
  elementId: {
    type: mongoose.Schema.ObjectId,
    ref: 'BimElement',
    required: [true, 'El mantenimiento debe estar asociado a un elemento']
  },
  scheduledDate: {
    type: Date,
    required: [true, 'La fecha de mantenimiento es requerida']
  },
  completedDate: Date,
  status: {
    type: String,
    enum: ['pendiente', 'en progreso', 'completado', 'retrasado'],
    default: 'pendiente'
  },
  type: {
    type: String,
    enum: ['preventivo', 'correctivo', 'predictivo'],
    required: [true, 'El tipo de mantenimiento es requerido']
  },
  description: String,
  assignedTo: {
    type: mongoose.Schema.ObjectId,
    ref: 'User'
  },
  estimatedCost: Number,
  actualCost: Number,
  aiRecommended: {
    type: Boolean,
    default: false
  },
  aiPrediction: {
    failureProbability: Number,
    recommendationDate: Date,
    predictedIssues: [String]
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
}, {
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

const Maintenance = mongoose.model('Maintenance', maintenanceSchema);

module.exports = Maintenance;