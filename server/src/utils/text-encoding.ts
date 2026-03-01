function hasValidMultibyteChars(text: string): boolean {
  for (const ch of text) {
    const cp = ch.codePointAt(0) ?? 0;
    // Emoji and supplementary plane chars only exist in valid UTF-8
    if (cp > 0xFFFF) return true;
  }
  return false;
}

function suspiciousScore(text: string): number {
  let score = 0;

  for (const ch of text) {
    const code = ch.codePointAt(0) ?? 0;
    if (code >= 0x80 && code <= 0x9f) score += 3; // C1 controls usually indicate mojibake
    if (ch === '\u00c3' || ch === '\u00c2' || ch === '\u00e2' || ch === '\u00f0' || ch === '\u00d0' || ch === '\u00d1') score += 1;
    if (ch === '\uFFFD') score += 2;
  }

  return score;
}

function looksSuspicious(text: string): boolean {
  return /[\u0080-\u009f\uFFFD]/.test(text) || /(\u00c3.|\u00c2.|\u00e2.|\u00f0.|\u00d0.|\u00d1.)/.test(text);
}

/**
 * Fixes common UTF-8 -> Latin1 mojibake (e.g. "ð¤" -> "🖤").
 * Returns input unchanged when the text already contains valid multibyte
 * characters (emojis, CJK, etc.) or when conversion does not look safer.
 */
export function normalizeTextEncoding(value: string): string {
  if (!value) return value;

  // If the text already contains valid supplementary-plane chars (emojis),
  // the string is correct UTF-8 — do not attempt re-decoding.
  if (hasValidMultibyteChars(value)) return value;

  if (!looksSuspicious(value)) return value;

  const decoded = Buffer.from(value, 'latin1').toString('utf8');
  if (!decoded || decoded.includes('\uFFFD')) return value;

  return suspiciousScore(decoded) < suspiciousScore(value) ? decoded : value;
}

/**
 * Normalizes upload filenames and removes filesystem-invalid characters.
 */
export function normalizeUploadFilename(value: string): string {
  const decoded = normalizeTextEncoding(value).normalize('NFC').trim();
  const safe = decoded.replace(/[<>:"/\\|?*\u0000-\u001F]/g, '_');
  return safe || 'chat.zip';
}
