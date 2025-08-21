// utils/anthropicClient.js
const axios = require('axios');

/**
 * Cliente básico para interactuar con la API de Anthropic (Claude)
 */
class AnthropicClient {
  constructor(apiKey) {
    if (!apiKey) {
      throw new Error('API key de Anthropic requerida');
    }
    
    this.apiKey = apiKey;
    this.baseUrl = 'https://api.anthropic.com';
    this.apiVersion = '2023-06-01';
  }
  
  /**
   * Crear un mensaje utilizando Claude
   * @param {Object} params - Parámetros para la creación de mensajes
   * @returns {Promise<Object>} - Respuesta de Claude
   */
  async createMessage(params) {
    try {
      console.log('🔄 Enviando consulta a Claude API');
      
      const response = await axios({
        method: 'POST',
        url: `${this.baseUrl}/v1/messages`,
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': this.apiKey,
          'anthropic-version': this.apiVersion
        },
        data: params
      });
      
      console.log('✓ Respuesta recibida de Claude API');
      return response.data;
    } catch (error) {
      console.error('✗ Error al llamar a la API de Claude:', error.message);
      
      if (error.response) {
        const errorData = error.response.data;
        throw new Error(`Error en la API de Claude (${error.response.status}): ${errorData.error?.message || JSON.stringify(errorData)}`);
      } else if (error.request) {
        throw new Error('No se recibió respuesta de la API de Claude');
      } else {
        throw new Error(`Error al configurar la petición a Claude: ${error.message}`);
      }
    }
  }
}

module.exports = AnthropicClient;