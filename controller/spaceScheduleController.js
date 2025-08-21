// controllers/spaceScheduleController.js
const SpaceSchedule = require('../model/spaceSchedule');

/**
 * Controlador para la gestión de programaciones de espacios
 */
const spaceScheduleController = {
  /**
   * Crear una nueva programación de espacio
   * @route POST /api/space-schedule
   */
  createSchedule: async (req, res) => {
    try {
      const scheduleData = req.body;
      
      // Si no hay ID de programación, generar uno
      if (!scheduleData.scheduleId) {
        scheduleData.scheduleId = SpaceSchedule.generateUniqueId();
      }
      
      // Validar fechas
      if (new Date(scheduleData.startDate) > new Date(scheduleData.endDate)) {
        return res.status(400).json({
          status: 'error',
          message: 'La fecha de fin debe ser posterior a la fecha de inicio'
        });
      }
      
      // Validar horas si no es todo el día
      if (!scheduleData.allDay) {
        if (
          scheduleData.startDate === scheduleData.endDate &&
          scheduleData.startTime > scheduleData.endTime
        ) {
          return res.status(400).json({
            status: 'error',
            message: 'La hora de fin debe ser posterior a la hora de inicio'
          });
        }
      }
      
      // Verificar conflictos antes de guardar
      const conflictCheck = await SpaceSchedule.checkConflicts({
        spaceGuid: scheduleData.spaceGuid,
        startDate: scheduleData.startDate,
        endDate: scheduleData.endDate,
        startTime: scheduleData.startTime,
        endTime: scheduleData.endTime,
        allDay: scheduleData.allDay
      });
      
      // Crear nueva programación
      const newSchedule = new SpaceSchedule(scheduleData);
      await newSchedule.save();
      
      return res.status(201).json({
        status: 'success',
        data: {
          schedule: newSchedule,
          conflicts: conflictCheck.hasConflicts ? {
            hasConflicts: true,
            conflictsCount: conflictCheck.conflictsCount
          } : null
        },
        message: 'Programación creada con éxito'
      });
    } catch (error) {
      console.error('Error al crear programación:', error);
      
      // Manejar errores de validación de Mongoose
      if (error.name === 'ValidationError') {
        const validationErrors = Object.values(error.errors).map(err => err.message);
        return res.status(400).json({
          status: 'error',
          message: 'Error de validación',
          errors: validationErrors
        });
      }
      
      // Manejar errores de duplicación
      if (error.code === 11000) {
        return res.status(409).json({
          status: 'error',
          message: 'Ya existe una programación con ese ID'
        });
      }
      
      return res.status(500).json({
        status: 'error',
        message: 'Error al crear la programación',
        error: error.message
      });
    }
  },
  
  /**
   * Actualizar una programación existente
   * @route PUT /api/space-schedule/:scheduleId
   */
  updateSchedule: async (req, res) => {
    try {
      const { scheduleId } = req.params;
      const scheduleData = req.body;
      
      // Validar fechas
      if (new Date(scheduleData.startDate) > new Date(scheduleData.endDate)) {
        return res.status(400).json({
          status: 'error',
          message: 'La fecha de fin debe ser posterior a la fecha de inicio'
        });
      }
      
      // Verificar conflictos antes de actualizar
      const conflictCheck = await SpaceSchedule.checkConflicts({
        spaceGuid: scheduleData.spaceGuid,
        startDate: scheduleData.startDate,
        endDate: scheduleData.endDate,
        startTime: scheduleData.startTime,
        endTime: scheduleData.endTime,
        allDay: scheduleData.allDay,
        excludeId: scheduleId
      });
      
      // Actualizar programación
      const updatedSchedule = await SpaceSchedule.findOneAndUpdate(
        { scheduleId },
        { ...scheduleData, updatedAt: new Date() },
        { new: true, runValidators: true }
      );
      
      if (!updatedSchedule) {
        return res.status(404).json({
          status: 'error',
          message: 'Programación no encontrada'
        });
      }
      
      return res.status(200).json({
        status: 'success',
        data: {
          schedule: updatedSchedule,
          conflicts: conflictCheck.hasConflicts ? {
            hasConflicts: true,
            conflictsCount: conflictCheck.conflictsCount
          } : null
        },
        message: 'Programación actualizada con éxito'
      });
    } catch (error) {
      console.error(`Error al actualizar programación ${req.params.scheduleId}:`, error);
      
      // Manejar errores de validación
      if (error.name === 'ValidationError') {
        const validationErrors = Object.values(error.errors).map(err => err.message);
        return res.status(400).json({
          status: 'error',
          message: 'Error de validación',
          errors: validationErrors
        });
      }
      
      return res.status(500).json({
        status: 'error',
        message: 'Error al actualizar la programación',
        error: error.message
      });
    }
  },
  
  /**
   * Eliminar una programación
   * @route DELETE /api/space-schedule/:scheduleId
   */
  deleteSchedule: async (req, res) => {
    try {
      const { scheduleId } = req.params;
      
      const deletedSchedule = await SpaceSchedule.findOneAndDelete({ scheduleId });
      
      if (!deletedSchedule) {
        return res.status(404).json({
          status: 'error',
          message: 'Programación no encontrada'
        });
      }
      
      return res.status(200).json({
        status: 'success',
        data: {
          deleted: true,
          scheduleId
        },
        message: 'Programación eliminada con éxito'
      });
    } catch (error) {
      console.error(`Error al eliminar programación ${req.params.scheduleId}:`, error);
      
      return res.status(500).json({
        status: 'error',
        message: 'Error al eliminar la programación',
        error: error.message
      });
    }
  },
  
  /**
   * Obtener una programación por ID
   * @route GET /api/space-schedule/:scheduleId
   */
  getScheduleById: async (req, res) => {
    try {
      const { scheduleId } = req.params;
      
      const schedule = await SpaceSchedule.findOne({ scheduleId });
      
      if (!schedule) {
        return res.status(404).json({
          status: 'error',
          message: 'Programación no encontrada'
        });
      }
      
      return res.status(200).json({
        status: 'success',
        data: {
          schedule
        }
      });
    } catch (error) {
      console.error(`Error al obtener programación ${req.params.scheduleId}:`, error);
      
      return res.status(500).json({
        status: 'error',
        message: 'Error al obtener la programación',
        error: error.message
      });
    }
  },
  
  /**
   * Obtener todas las programaciones
   * @route GET /api/space-schedule
   */
  getAllSchedules: async (req, res) => {
    try {
      const schedules = await SpaceSchedule.find().sort({ startDate: 1 });
      
      return res.status(200).json({
        status: 'success',
        data: {
          schedules,
          count: schedules.length
        }
      });
    } catch (error) {
      console.error('Error al obtener todas las programaciones:', error);
      
      return res.status(500).json({
        status: 'error',
        message: 'Error al obtener las programaciones',
        error: error.message
      });
    }
  },
  
  /**
   * Obtener programaciones por espacio
   * @route GET /api/space-schedule/space/:spaceGuid
   */
  getSchedulesBySpace: async (req, res) => {
    try {
      const { spaceGuid } = req.params;
      
      const schedules = await SpaceSchedule.find({ spaceGuid }).sort({ startDate: 1 });
      
      return res.status(200).json({
        status: 'success',
        data: {
          schedules,
          count: schedules.length
        }
      });
    } catch (error) {
      console.error(`Error al obtener programaciones para el espacio ${req.params.spaceGuid}:`, error);
      
      return res.status(500).json({
        status: 'error',
        message: 'Error al obtener las programaciones por espacio',
        error: error.message
      });
    }
  },
  
  /**
   * Verificar conflictos de programación
   * @route POST /api/space-schedule/check-conflicts
   */
  checkConflicts: async (req, res) => {
    try {
      const checkData = req.body;
      
      if (!checkData.spaceGuid || !checkData.startDate || !checkData.endDate) {
        return res.status(400).json({
          status: 'error',
          message: 'Datos incompletos. Debe proporcionar spaceGuid, startDate y endDate'
        });
      }
      
      const conflicts = await SpaceSchedule.checkConflicts(checkData);
      
      return res.status(200).json({
        status: 'success',
        data: conflicts
      });
    } catch (error) {
      console.error('Error al verificar conflictos:', error);
      
      return res.status(500).json({
        status: 'error',
        message: 'Error al verificar conflictos',
        error: error.message
      });
    }
  },
  
  /**
   * Obtener programaciones por rango de fechas
   * @route GET /api/space-schedule/date-range
   */
  getSchedulesByDateRange: async (req, res) => {
    try {
      const { startDate, endDate } = req.query;
      
      if (!startDate || !endDate) {
        return res.status(400).json({
          status: 'error',
          message: 'Debe proporcionar startDate y endDate como parámetros de consulta'
        });
      }
      
      // Convertir a objetos Date
      const start = new Date(startDate);
      const end = new Date(endDate);
      
      if (isNaN(start.getTime()) || isNaN(end.getTime())) {
        return res.status(400).json({
          status: 'error',
          message: 'Las fechas proporcionadas no son válidas'
        });
      }
      
      // Buscar eventos que se solapen con el rango de fechas
      const schedules = await SpaceSchedule.find({
        $or: [
          // Evento comienza durante el rango
          { startDate: { $gte: start, $lte: end } },
          // Evento termina durante el rango
          { endDate: { $gte: start, $lte: end } },
          // Evento abarca todo el rango
          { startDate: { $lte: start }, endDate: { $gte: end } }
        ]
      }).sort({ startDate: 1 });
      
      return res.status(200).json({
        status: 'success',
        data: {
          schedules,
          count: schedules.length
        }
      });
    } catch (error) {
      console.error('Error al obtener programaciones por rango de fechas:', error);
      
      return res.status(500).json({
        status: 'error',
        message: 'Error al obtener las programaciones por rango de fechas',
        error: error.message
      });
    }
  },
  
  /**
   * Obtener programaciones por estado de aprobación
   * @route GET /api/space-schedule/approval/:status
   */
  getSchedulesByApprovalStatus: async (req, res) => {
    try {
      const { status } = req.params;
      
      const schedules = await SpaceSchedule.find({ approvalStatus: status }).sort({ startDate: 1 });
      
      return res.status(200).json({
        status: 'success',
        data: {
          schedules,
          count: schedules.length
        }
      });
    } catch (error) {
      console.error(`Error al obtener programaciones por estado de aprobación ${req.params.status}:`, error);
      
      return res.status(500).json({
        status: 'error',
        message: 'Error al obtener las programaciones por estado de aprobación',
        error: error.message
      });
    }
  },
  
  /**
   * Actualizar el estado de aprobación de una programación
   * @route PATCH /api/space-schedule/:scheduleId/approval
   */
  updateApprovalStatus: async (req, res) => {
    try {
      const { scheduleId } = req.params;
      const { approvalStatus, approvedBy } = req.body;
      
      if (!approvalStatus) {
        return res.status(400).json({
          status: 'error',
          message: 'Debe proporcionar el estado de aprobación'
        });
      }
      
      const updateData = {
        approvalStatus,
        approvedBy: approvedBy || '',
        approvalDate: approvalStatus === 'Aprobada' ? new Date() : null,
        updatedAt: new Date()
      };
      
      const updatedSchedule = await SpaceSchedule.findOneAndUpdate(
        { scheduleId },
        { $set: updateData },
        { new: true }
      );
      
      if (!updatedSchedule) {
        return res.status(404).json({
          status: 'error',
          message: 'Programación no encontrada'
        });
      }
      
      return res.status(200).json({
        status: 'success',
        data: {
          schedule: updatedSchedule
        },
        message: 'Estado de aprobación actualizado con éxito'
      });
    } catch (error) {
      console.error(`Error al actualizar estado de aprobación ${req.params.scheduleId}:`, error);
      
      return res.status(500).json({
        status: 'error',
        message: 'Error al actualizar el estado de aprobación',
        error: error.message
      });
    }
  }
};

module.exports = spaceScheduleController;