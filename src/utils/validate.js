/**
 * Centralized validation rules.
 * All patterns support Vietnamese (diacritics), Chinese (CJK), and English.
 */

// ── Generic patterns ──

// Email: standard email regex
const RE_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Password: min 8 chars, must contain at least one uppercase letter, one lowercase letter, one digit, and one special char
const RE_PASSWORD = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?`~]).{8,}$/;

// Username/Display name: 5-30 chars, allows letters (any script), digits, spaces, underscores, hyphens
// Supports Vietnamese (e.g. Trần, Nguyễn), Chinese (e.g. 小明), English
const RE_USERNAME = /^[\p{L}\p{N} _-]{5,30}$/u;

// Check if username has repeated consecutive characters (e.g. "aaa", "111", "あああ")
function hasRepeatedChars(name) {
  if (!name || name.length < 2) return false;
  for (let i = 1; i < name.length; i++) {
    if (name[i] === name[i - 1]) return true;
  }
  return false;
}

// Title: 2-80 chars, must contain at least one letter/digit (not all special chars/spaces)
const RE_TITLE = /^(?=.*[\p{L}\p{N}])[\p{L}\p{N}\p{P}\p{Z}\p{S}]{2,80}$/u;

// Generic text name (series, character): 1-50 chars, must contain at least one non-whitespace char
const RE_NAME = /^[\p{L}\p{N}\p{P}\p{Z}\p{S}]{1,50}$/u;

// ── Social contact patterns ──

// Facebook: accepts fb.me/..., facebook.com/..., or just the username part
const RE_FB = /^(https?:\/\/)?(www\.)?(fb\.me|facebook\.com)\/.+|^[a-zA-Z0-9.]+$/;

// LINE: @ prefix + alphanumeric/underscore/dot, or just the ID without @
const RE_LINE = /^@?[a-zA-Z0-9_.]{3,30}$/;

// Instagram: @username or just username (letters, digits, underscore, dot)
const RE_IG = /^@?[a-zA-Z0-9_.]{1,30}$/;

// Telegram: @username or just username (letters, digits, underscore)
const RE_TG = /^@?[a-zA-Z0-9_]{5,32}$/;

// ── Validation functions ──
// Each returns: { valid: boolean, error?: string }

export function validate(v, rules, tx) {
  for (const rule of rules) {
    const result = rule(v, tx);
    if (result !== true) return { valid: false, error: result };
  }
  return { valid: true };
}

export function validateAll(fields, tx) {
  const errors = {};
  for (const [key, { value, rules }] of Object.entries(fields)) {
    const r = validate(value, rules, tx);
    if (!r.valid) errors[key] = r.error;
  }
  return errors;
}

// ── Rule factories ──

export const required = (v, tx) => {
  if (!v || (typeof v === 'string' && !v.trim())) return tx.valRequired;
  return true;
};

export const isEmail = (v, tx) => {
  if (!v || !RE_EMAIL.test(v)) return tx.valEmail;
  return true;
};

export const isPassword = (v, tx) => {
  if (!v || !RE_PASSWORD.test(v)) return tx.valPassword;
  return true;
};

export const isUsername = (v, tx) => {
  if (!v || !RE_USERNAME.test(v)) return tx.valUsername;
  if (hasRepeatedChars(v)) return tx.valUsernameRepeat;
  return true;
};

export const isConfirmPwd = (pwd) => (v, tx) => {
  if (v !== pwd) return tx.valConfirmPwd;
  return true;
};

export const isTitle = (v, tx) => {
  if (!v || !RE_TITLE.test(v)) return tx.valTitle;
  return true;
};

export const isName = (v, tx) => {
  if (!v || !RE_NAME.test(v)) return tx.valName || 'Invalid format';
  return true;
};

export const isSeries = (v, tx) => {
  if (v && v.length > 50) return tx.valSeries;
  if (v && v.length > 0 && !v.trim()) return tx.valSeries;
  return true;
};

export const isChar = (v, tx) => {
  if (v && v.length > 50) return tx.valChar;
  if (v && v.length > 0 && !v.trim()) return tx.valChar;
  return true;
};

export const maxLen = (max, errKey) => (v, tx) => {
  if (v && v.length > max) return tx[errKey];
  return true;
};

export const isPrice = (v, tx) => {
  if (!v || v.trim() === '') return tx.valRequired;
  const raw = v.trim();
  const n = parseFloat(raw);
  if (isNaN(n) || n < 0) return tx.valPrice;
  // Valid formats: "0", "0.xx", "123", "123.xx" — no leading zeros like "000999"
  if (!/^(0|[1-9]\d{0,9})(\.\d{1,2})?$/.test(raw)) return tx.valPriceFmt || tx.valPrice;
  if (n > 999999999) return tx.valPriceMax;
  return true;
};

export const isQty = (v, tx) => {
  const n = parseInt(v, 10);
  if (isNaN(n) || n < 1 || n > 999) return tx.valQty;
  return true;
};

export const isTag = (v, tx) => {
  if (!v || !v.trim()) return tx.valRequired;
  if (v.trim().length > 20) return tx.valTag;
  return true;
};

export const maxTags = (tags) => (v, tx) => {
  if (tags.length >= 10) return tx.valTag;
  return true;
};

export const isFb = (v, tx) => {
  if (!v || !v.trim()) return true; // optional
  if (!RE_FB.test(v.trim())) return tx.valFb;
  return true;
};

export const isLine = (v, tx) => {
  if (!v || !v.trim()) return true;
  if (!RE_LINE.test(v.trim())) return tx.valLine;
  return true;
};

export const isIg = (v, tx) => {
  if (!v || !v.trim()) return true;
  if (!RE_IG.test(v.trim())) return tx.valIg;
  return true;
};

export const isTg = (v, tx) => {
  if (!v || !v.trim()) return true;
  if (!RE_TG.test(v.trim())) return tx.valTg;
  return true;
};

export const maxSearch = (v, tx) => {
  if (v && v.length > 80) return tx.valSearch;
  return true;
};
