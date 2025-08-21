// utils/services/dataAggregationService.js
const cron = require('node-cron');
const SensorReading = require('../../model/SensorReading');
const IoTSensor = require('../../model/iotSensor');

/**
 * Service to handle time-series data aggregation and cleanup
 * Implements a tiered storage approach for IoT sensor data
 */
class DataAggregationService {
  constructor() {
    this.isRunning = false;
    this.hourlyAggregationJob = null;
    this.dailyAggregationJob = null;
    this.cleanupJob = null;
    this.aggregationInProgress = false;
  }

  /**
   * Start the data aggregation and cleanup schedule
   * @returns {Boolean} Success status
   */
  start() {
    if (this.isRunning) {
      console.log('⚠️ Data aggregation service already running');
      return false;
    }

    console.log('🚀 Starting data aggregation service...');
    this.isRunning = true;

    // Run hourly aggregation at minute 5 of every hour
    this.hourlyAggregationJob = cron.schedule('5 * * * *', async () => {
      await this.runHourlyAggregation();
    });

    // Run daily aggregation at 3:15 AM every day
    this.dailyAggregationJob = cron.schedule('15 3 * * *', async () => {
      await this.runDailyAggregation();
    });

    // Run cleanup job at 2:30 AM every Sunday
    this.cleanupJob = cron.schedule('30 2 * * 0', async () => {
      await this.runCleanupJob();
    });

    console.log('✅ Data aggregation service started');
    return true;
  }

  /**
   * Stop the data aggregation and cleanup schedule
   * @returns {Boolean} Success status
   */
  stop() {
    if (!this.isRunning) {
      console.log('⚠️ Data aggregation service is not running');
      return false;
    }

    console.log('🛑 Stopping data aggregation service...');

    if (this.hourlyAggregationJob) {
      this.hourlyAggregationJob.stop();
      this.hourlyAggregationJob = null;
    }

    if (this.dailyAggregationJob) {
      this.dailyAggregationJob.stop();
      this.dailyAggregationJob = null;
    }

    if (this.cleanupJob) {
      this.cleanupJob.stop();
      this.cleanupJob = null;
    }

    this.isRunning = false;
    console.log('✅ Data aggregation service stopped');
    return true;
  }

  /**
   * Run hourly data aggregation process
   * Converts raw sensor readings to hourly aggregated data
   * @returns {Object} Aggregation statistics
   */
  async runHourlyAggregation() {
    if (this.aggregationInProgress) {
      console.log('⚠️ Aggregation already in progress, skipping...');
      return null;
    }

    try {
      this.aggregationInProgress = true;
      console.log('⏱️ Running hourly data aggregation...');
      
      // Get yesterday's date for aggregation
      const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
      
      // Get all active sensors
      const sensors = await IoTSensor.find({ isActive: true });
      
      let totalAggregated = 0;
      const results = {};
      
      // Process each sensor
      for (const sensor of sensors) {
        try {
          console.log(`🔄 Aggregating hourly data for sensor ${sensor.sensorId}`);
          const hourlyData = await SensorReading.aggregateHourlyData(sensor.sensorId, yesterday);
          
          results[sensor.sensorId] = hourlyData.length;
          totalAggregated += hourlyData.length;
        } catch (error) {
          console.error(`❌ Error aggregating hourly data for ${sensor.sensorId}:`, error);
          results[sensor.sensorId] = { error: error.message };
        }
      }
      
      console.log(`✅ Hourly aggregation complete. Aggregated ${totalAggregated} hours of data.`);
      return { 
        timestamp: new Date(),
        totalAggregated, 
        details: results 
      };
    } catch (error) {
      console.error('❌ Error in hourly aggregation:', error);
      return { error: error.message };
    } finally {
      this.aggregationInProgress = false;
    }
  }

  /**
   * Run daily data aggregation process
   * Converts hourly aggregated data to daily summaries
   * @returns {Object} Aggregation statistics
   */
  async runDailyAggregation() {
    if (this.aggregationInProgress) {
      console.log('⚠️ Aggregation already in progress, skipping...');
      return null;
    }

    try {
      this.aggregationInProgress = true;
      console.log('📅 Running daily data aggregation...');
      
      // Get date range for aggregation (8-30 days ago)
      const startDate = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      const endDate = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000);
      
      // Get all active sensors
      const sensors = await IoTSensor.find({ isActive: true });
      
      let totalAggregated = 0;
      const results = {};
      
      // Process each sensor
      for (const sensor of sensors) {
        try {
          console.log(`🔄 Aggregating daily data for sensor ${sensor.sensorId}`);
          const dailyData = await SensorReading.aggregateDailyData(
            sensor.sensorId, 
            startDate, 
            endDate
          );
          
          results[sensor.sensorId] = dailyData.length;
          totalAggregated += dailyData.length;
        } catch (error) {
          console.error(`❌ Error aggregating daily data for ${sensor.sensorId}:`, error);
          results[sensor.sensorId] = { error: error.message };
        }
      }
      
      console.log(`✅ Daily aggregation complete. Aggregated ${totalAggregated} days of data.`);
      return { 
        timestamp: new Date(),
        totalAggregated, 
        details: results 
      };
    } catch (error) {
      console.error('❌ Error in daily aggregation:', error);
      return { error: error.message };
    } finally {
      this.aggregationInProgress = false;
    }
  }

  /**
   * Run cleanup process to remove old data based on retention policy
   * @returns {Object} Cleanup statistics
   */
  async runCleanupJob() {
    try {
      console.log('🧹 Running data cleanup job...');
      
      const result = await SensorReading.cleanupOldData();
      
      console.log(`✅ Cleanup complete. Removed ${result.rawDeleted + result.hourlyDeleted + result.dailyDeleted} readings.`);
      return { 
        timestamp: new Date(),
        ...result
      };
    } catch (error) {
      console.error('❌ Error in data cleanup:', error);
      return { error: error.message };
    }
  }

  /**
   * Force immediate aggregation and cleanup
   * Useful for testing or initial data processing
   * @returns {Object} Processing results
   */
  async forceProcessing() {
    const results = {
      timestamp: new Date(),
      hourly: null,
      daily: null,
      cleanup: null
    };

    try {
      results.hourly = await this.runHourlyAggregation();
      results.daily = await this.runDailyAggregation();
      results.cleanup = await this.runCleanupJob();
      
      return results;
    } catch (error) {
      console.error('❌ Error during forced processing:', error);
      return { 
        ...results, 
        error: error.message 
      };
    }
  }

  /**
   * Get aggregation service status
   * @returns {Object} Service status info
   */
  getStatus() {
    return {
      isRunning: this.isRunning,
      aggregationInProgress: this.aggregationInProgress,
      jobs: {
        hourlyAggregation: !!this.hourlyAggregationJob,
        dailyAggregation: !!this.dailyAggregationJob,
        cleanup: !!this.cleanupJob
      }
    };
  }
}

// Singleton instance
module.exports = new DataAggregationService();