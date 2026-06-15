const jwt = require('jsonwebtoken');
const { getOne, runAndSave } = require('./db');

// JWT_SECRET must be set via environment variable in production
const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  console.error('FATAL: JWT_SECRET environment variable is required');
  process.exit(1);
}
const JWT_EXPIRES_IN = '7d';

function generateToken(userId, tokenVersion) {
  return jwt.sign({ userId, tokenVersion }, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
}

function verifyToken(token) {
  return jwt.verify(token, JWT_SECRET);
}

// Revoke all existing tokens for a user by incrementing token_version
function revokeUserTokens(userId) {
  runAndSave('UPDATE users SET token_version = token_version + 1 WHERE id = ?', [userId]);
}

function authMiddleware(req, res, next) {
  // Try to get token from cookie first, then from Authorization header (for API clients)
  let token = null;
  
  // Check cookie (parsed by cookie-parser middleware)
  if (req.cookies && req.cookies['ft_token']) {
    token = req.cookies['ft_token'];
  }
  
  // Fallback to Authorization header (for API clients)
  if (!token) {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.slice(7);
    }
  }
  
  if (!token) {
    return res.status(401).json({ error: 'No token provided' });
  }
  
  try {
    const decoded = verifyToken(token);
    // Check token_version and banned status
    if (decoded.tokenVersion !== undefined) {
      const user = getOne('SELECT token_version, banned FROM users WHERE id = ?', [decoded.userId]);
      if (!user || user.token_version !== decoded.tokenVersion) {
        return res.status(401).json({ error: 'Token expired. Please login again.' });
      }
      if (user.banned) {
        return res.status(403).json({ error: 'Account has been suspended.' });
      }
    }
    req.userId = decoded.userId;
    next();
  } catch (e) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

module.exports = { generateToken, verifyToken, authMiddleware, revokeUserTokens };
