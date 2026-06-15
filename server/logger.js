/**
 * Simple logger utility to replace console.log/error
 * Provides consistent logging with timestamps and log levels
 */

const LOG_LEVELS = {
  error: 0,
  warn: 1,
  info: 2,
  debug: 3
};

const CURRENT_LOG_LEVEL = process.env.LOG_LEVEL || 'info';

function shouldLog(level) {
  return LOG_LEVELS[level] <= LOG_LEVELS[CURRENT_LOG_LEVEL];
}

function formatMessage(level, message, meta) {
  const timestamp = new Date().toISOString();
  const metaStr = meta ? ` ${JSON.stringify(meta)}` : '';
  return `[${timestamp}] [${level.toUpperCase()}] ${message}${metaStr}`;
}

const logger = {
  error(message, meta) {
    if (shouldLog('error')) {
      console.error(formatMessage('error', message, meta));
    }
  },
  
  warn(message, meta) {
    if (shouldLog('warn')) {
      console.warn(formatMessage('warn', message, meta));
    }
  },
  
  info(message, meta) {
    if (shouldLog('info')) {
      console.log(formatMessage('info', message, meta));
    }
  },
  
  debug(message, meta) {
    if (shouldLog('debug')) {
      console.log(formatMessage('debug', message, meta));
    }
  },
  
  // Alias for backward compatibility
  log(message, meta) {
    this.info(message, meta);
  }
};

module.exports = logger;
