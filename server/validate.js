/**
 * Server-side input validation
 * Mirrors client-side rules but enforced on the server.
 */

const RE_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const RE_PASSWORD = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?`~]).{8,}$/;

function sanitize(v, maxLen) {
  if (typeof v !== 'string') return '';
  return v.trim().slice(0, maxLen);
}

const validators = {
  // Auth
  email(v) {
    if (!v || typeof v !== 'string' || !RE_EMAIL.test(v.trim())) return 'Invalid email address';
    return null;
  },
  password(v) {
    if (!v || typeof v !== 'string' || !RE_PASSWORD.test(v)) return 'Password must be at least 8 characters with uppercase, lowercase, digits and special characters';
    return null;
  },
  username(v) {
    if (!v || typeof v !== 'string') return 'Username is required';
    const s = v.trim();
    if (s.length < 5 || s.length > 30) return 'Display name must be 5-30 characters';
    return null;
  },

  // Items
  title(v) {
    if (!v || typeof v !== 'string') return 'Title is required';
    const s = v.trim();
    if (s.length < 2 || s.length > 80) return 'Title must be 2-80 characters';
    return null;
  },
  description(v) {
    if (typeof v === 'string' && v.length > 1000) return 'Description max 1000 characters';
    return null;
  },
  price(v) {
    if (!v || typeof v !== 'string' || !v.trim()) return 'Price is required';
    return null;
  },
  quantity(v) {
    const n = parseInt(v, 10);
    if (isNaN(n) || n < 1 || n > 999) return 'Quantity must be 1-999';
    return null;
  },
  type(v) {
    if (!v || typeof v !== 'string') return 'Type is required';
    return null;
  },
  city(v) {
    if (typeof v === 'string' && v.length > 100) return 'City name too long';
    return null;
  },
  address(v) {
    if (typeof v === 'string' && v.length > 200) return 'Address too long';
    return null;
  },
  payMethod(v) {
    if (typeof v === 'string' && v.length > 100) return 'Payment method too long';
    return null;
  },

  // Reviews
  rating(v) {
    const n = parseInt(v, 10);
    if (isNaN(n) || n < 1 || n > 5) return 'Rating must be 1-5';
    return null;
  },
  reviewComment(v) {
    if (typeof v === 'string' && v.length > 500) return 'Comment max 500 characters';
    return null;
  },

  // Profile
  bio(v) {
    if (typeof v === 'string' && v.length > 300) return 'Bio max 300 characters';
    return null;
  },
  region(v) {
    if (typeof v === 'string' && v.length > 50) return 'Region name too long';
    return null;
  },
  fb(v) { if (typeof v === 'string' && v.length > 200) return 'FB link too long'; return null; },
  line(v) { if (typeof v === 'string' && v.length > 100) return 'Line ID too long'; return null; },
  ig(v) { if (typeof v === 'string' && v.length > 100) return 'IG handle too long'; return null; },
  tg(v) { if (typeof v === 'string' && v.length > 100) return 'TG handle too long'; return null; },

  // Generic
  series(v) { if (typeof v === 'string' && v.length > 50) return 'Series name too long'; return null; },
  character(v) { if (typeof v === 'string' && v.length > 50) return 'Character name too long'; return null; },
};

/**
 * Run validation rules on a value. Returns first error or null.
 */
function check(value, ...rules) {
  for (const rule of rules) {
    if (typeof rule === 'function') {
      const err = rule(value);
      if (err) return err;
    }
  }
  return null;
}

/**
 * Express middleware: validate request body fields.
 * Usage: app.post('/route', validateBody({ email: 'email', password: 'password' }), handler)
 * Only validates fields present in req.body — skipped fields pass through.
 */
function validateBody(schema) {
  return (req, res, next) => {
    const errors = {};
    for (const [field, ruleNames] of Object.entries(schema)) {
      // Skip fields not provided in the body (partial update friendly)
      if (!(field in req.body)) continue;
      const rules = (Array.isArray(ruleNames) ? ruleNames : [ruleNames])
        .map(r => validators[r])
        .filter(Boolean);
      if (rules.length === 0) continue;
      const err = check(req.body[field], ...rules);
      if (err) errors[field] = err;
    }
    if (Object.keys(errors).length > 0) {
      return res.status(400).json({ error: 'Validation failed', fields: errors });
    }
    next();
  };
}

/**
 * Escape SQL LIKE wildcards in user input to prevent wildcard injection.
 * Escapes % → \%, _ → \_, \ → \\.
 * Must be used with ESCAPE '\' clause in SQLite, or the default escape works in SQLite LIKE.
 */
function escapeLike(str) {
  if (typeof str !== 'string') return '';
  return str.replace(/[%_\\]/g, '\\$&');
}

module.exports = { validateBody, validators, check, sanitize, escapeLike };
