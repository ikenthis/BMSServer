// model/buildingElement.js
const mongoose = require('mongoose');

const buildingElementSchema = new mongoose.Schema({
  modelId: {
    type: String,
    required: [true, 'Un elemento debe pertenecer a un modelo'],
    index: true
  },
  expressId: {
    type: Number,
    required: [true, 'Un elemento debe tener un ID de Express/IFC']
  },
  guid: String,
  name: String,
  type: String,
  category: String,
  level: String,
  properties: {
    type: mongoose.Schema.Types.Mixed,
    default: {}
  },
  propertySets: [
    {
      name: String,
      properties: mongoose.Schema.Types.Mixed
    }
  ],
  // Datos geométricos para ayudar con el raycasting
  geometry: {
    boundingBox: {
      min: { x: Number, y: Number, z: Number },
      max: { x: Number, y: Number, z: Number }
    },
    center: { x: Number, y: Number, z: Number },
    size: { x: Number, y: Number, z: Number },
    volume: Number
  },
  visible: {
    type: Boolean,
    default: true
  },
  created: {
    type: Date,
    default: Date.now
  },
  modified: {
    type: Date,
    default: Date.now
  }
});

// Crear un índice compuesto para asegurar que expressId es único por modelo
buildingElementSchema.index({ modelId: 1, expressId: 1 }, { unique: true });

module.exports = mongoose.model('BuildingElement', buildingElementSchema);