export function safeUrl(url, allowedSchemes = ['http:', 'https:']) {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  try {
    const u = new URL(trimmed);
    if (allowedSchemes.includes(u.protocol)) return trimmed;
    return '';
  } catch {
    if (/^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(trimmed)) return '';
    return 'https://' + trimmed;
  }
}

export function safeExternalUrl(url, fallback = '') {
  const safe = safeUrl(url);
  return safe || fallback;
}

export function sanitizeText(str, maxLen) {
  if (str == null) return '';
  const s = String(str)
    .replace(/[<>]/g, (c) => c === '<' ? '&lt;' : '&gt;')
    .replace(/javascript:/gi, '')
    .replace(/on\w+\s*=/gi, '');
  return typeof maxLen === 'number' ? s.slice(0, maxLen) : s;
}
