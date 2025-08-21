const express = require('express');
const artCollectionController = require('../controller/artCollectionController');
const router = express.Router();

// Rutas públicas
router.get('/stats', artCollectionController.getStats);

// Rutas básicas CRUD
router
  .route('/')
  .get(artCollectionController.getAllItems)
  .post(artCollectionController.createItem);

router
  .route('/:id')
  .get(artCollectionController.getItemById)
  .put(artCollectionController.updateItem)
  .delete(artCollectionController.deleteItem);

// Rutas especializadas
router.get('/space/:spaceGuid', artCollectionController.getItemsBySpace);
router.patch('/:id/archive', artCollectionController.toggleArchiveStatus);

module.exports = router;