// routes/spaceScheduleRoutes.js
const express = require('express');
const router = express.Router();
const spaceScheduleController = require('../controller/spaceScheduleController');

/**
 * Rutas para la gestión de programaciones de espacios
 * Ruta base: /api/space-schedule
 */

// Obtener todas las programaciones
router.get('/', spaceScheduleController.getAllSchedules);

// Obtener programaciones por rango de fechas
router.get('/date-range', spaceScheduleController.getSchedulesByDateRange);

// Verificar conflictos
router.post('/check-conflicts', spaceScheduleController.checkConflicts);

// Obtener programaciones por estado de aprobación
router.get('/approval/:status', spaceScheduleController.getSchedulesByApprovalStatus);

// Obtener programaciones por espacio
router.get('/space/:spaceGuid', spaceScheduleController.getSchedulesBySpace);

// Crear una nueva programación
router.post('/', spaceScheduleController.createSchedule);

// Obtener una programación por ID
router.get('/:scheduleId', spaceScheduleController.getScheduleById);

// Actualizar una programación
router.put('/:scheduleId', spaceScheduleController.updateSchedule);

// Eliminar una programación
router.delete('/:scheduleId', spaceScheduleController.deleteSchedule);

// Actualizar el estado de aprobación
router.patch('/:scheduleId/approval', spaceScheduleController.updateApprovalStatus);

module.exports = router;