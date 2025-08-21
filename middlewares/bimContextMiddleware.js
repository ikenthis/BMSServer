// middlewares/bimContextMiddleware.js
const BimModel = require('../model/bimModel');
const BimElement = require('../model/buildingElement');

module.exports = catchAsync(async (req, res, next) => {
  if (req.body.modelId || req.query.modelId) {
    const modelId = req.body.modelId || req.query.modelId;
    
    const [model, elements] = await Promise.all([
      BimModel.findById(modelId),
      BimElement.find({ modelId })
    ]);
    
    if (!model) {
      return next(new AppError('Modelo no encontrado', 404));
    }
    
    req.bimContext = {
      model,
      elements,
      elementCount: elements.length,
      mainTypes: [...new Set(elements.map(el => el.type))]
    };
  }
  
  next();
});