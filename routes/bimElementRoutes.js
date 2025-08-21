// bimElementRoutes.js - Rutas para operaciones con elementos BIM
const express = require('express');
const router = express.Router();
const buildingElementController = require('../controller/buildingElementController');
const isAuthenticated = require('../middlewares/isAuthenticated');

// Rutas de filtrado y operaciones por lotes
router.post('/filter', buildingElementController.filterElements);
router.post('/batch/update', isAuthenticated, buildingElementController.batchUpdateElements);
router.patch('/visibility', isAuthenticated, buildingElementController.updateElementsVisibility);

// Rutas para propiedades
router.get('/properties', buildingElementController.getUniquePropertyNames);
router.get('/property/:name/values', buildingElementController.getPropertyValues);

// Rutas para elementos individuales 
router.get('/:id', buildingElementController.getElement);
router.patch('/:id', isAuthenticated, buildingElementController.updateElement);
router.delete('/:id', isAuthenticated, buildingElementController.deleteElement);

// Rutas para extracción y procesamiento de elementos
router.post('/extract/:modelId', buildingElementController.extractModelElements);
router.get('/mappings/:modelId', buildingElementController.getModelIdMappings);
router.post('/viewport/:modelId', buildingElementController.queryElementsByViewport);

module.exports = router;