// services/mcpService.js
const axios = require('axios');

class McpService {
  constructor() {
    this.baseUrl = process.env.MCP_API_URL;
  }

  async adjustParameter(modelId, elementId, parameter, value) {
    const response = await axios.post(`${this.baseUrl}/parameters`, {
      modelId,
      elementId,
      parameter,
      value
    });
    return response.data;
  }

  async updateGeometry(modelId, elementId, operations) {
    const response = await axios.patch(`${this.baseUrl}/geometry`, {
      modelId,
      elementId,
      operations
    });
    return response.data;
  }

  async runValidation(modelId, validationType) {
    const response = await axios.get(
      `${this.baseUrl}/validate?modelId=${modelId}&type=${validationType}`
    );
    return response.data;
  }
}

module.exports = new McpService();