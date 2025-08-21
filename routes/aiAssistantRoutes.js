const express = require('express');
const router = express.Router();
const aiAssistantController = require('../controller/aiAssistantController');
const authMiddleware = require('../middlewares/authMiddleware');

// Aplica el middleware a todas las rutas
router.use(authMiddleware);

// Rutas existentes
router.post('/predict-maintenance', aiAssistantController.predictMaintenance);
router.post('/optimize-space', aiAssistantController.optimizeSpace);
router.post('/detect-anomalies', aiAssistantController.detectAnomalies);
router.post('/query-assistant', aiAssistantController.queryAssistant);
router.post('/analyze-energy', aiAssistantController.analyzeEnergy);
router.post('/execute-action', aiAssistantController.executeAgentAction);

// Nuevas rutas para integración BIM-MCP
router.post('/bim-query', aiAssistantController.queryBimModel);
router.post('/execute-mcp-action', aiAssistantController.executeMcpAction);
router.post('/analyze-model', aiAssistantController.analyzeBimModel);
router.post('/generate-report', aiAssistantController.generateBimReport);

module.exports = router;