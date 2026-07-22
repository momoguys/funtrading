/**
 * Centralized validation rules.
 * All patterns support Vietnamese (diacritics), Chinese (CJK), and English.
 */

// ── Generic patterns ──

// Email: standard email regex
const RE_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Password: min 8 chars, at least one letter or digit (Unicode-aware)
const RE_PASSWORD = /^(?=.*[\p{L}\p{N}]).{8,}$/u;

// Username/Display name: 5-30 chars, allows letters (any script), digits, spaces, underscores, hyphens
// Supports Vietnamese (e.g. Trần, Nguyễn), Chinese (e.g. 小明), English
const RE_USERNAME = /^[\p{L}\p{N} _-]{5,30}$/u;

// Title: 2-80 chars, must contain at least one letter/digit (not all special chars/spaces)
const RE_TITLE = /^(?=.*[\p{L}\p{N}])[\p{L}\p{N}\p{P}\p{Z}\p{S}]{2,80}$/u;

// Generic text name (series, character): 1-50 chars, must contain at least one non-whitespace char
const RE_NAME = /^[\p{L}\p{N}\p{P}\p{Z}\p{S}]{1,50}$/u;

// ── Social contact patterns ──

// Facebook: accepts fb.me/..., facebook.com/..., or just the username part
const RE_FB = /^(https?:\/\/)?(www\.)?(fb\.me|facebook\.com)\/.+|^[a-zA-Z0-9.]+$/;

// Threads: @username or just username (letters, digits, underscore, dot)
const RE_THREADS = /^@?[a-zA-Z0-9_.]{1,30}$/;

// Zalo: phone number (8-15 digits, with or without +/country code) or zalo.me link
const RE_ZALO = /^(https?:\/\/)?(www\.)?zalo\.me\/\d+|^\+?\d{8,15}$/;

// WhatsApp: phone number (8-15 digits, with or without +/country code) or wa.me link
const RE_WHATSAPP = /^(https?:\/\/)?(www\.)?wa\.me\/\d+|^\+?\d{8,15}$/;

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
  // Valid formats: "0", "0.xx", "123", "123.xx" - no leading zeros like "000999"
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

export const isThreads = (v, tx) => {
  if (!v || !v.trim()) return true;
  if (!RE_THREADS.test(v.trim())) return tx.valThreads;
  return true;
};

export const isZalo = (v, tx) => {
  if (!v || !v.trim()) return true;
  if (!RE_ZALO.test(v.trim())) return tx.valZalo;
  return true;
};

export const isWhatsapp = (v, tx) => {
  if (!v || !v.trim()) return true;
  if (!RE_WHATSAPP.test(v.trim())) return tx.valWhatsapp;
  return true;
};

export const maxSearch = (v, tx) => {
  if (v && v.length > 80) return tx.valSearch;
  return true;
};
