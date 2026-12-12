import { createHash, timingSafeEqual } from 'node:crypto';
import { config } from './config.js';

export function cleanText(value, maxLength = config.maxMessageLength) {
  if (typeof value !== 'string') throw new Error('Please send text.');
  const text = value.normalize('NFC').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
  if (!text) throw new Error('Please send some text.');
  if (text.length > maxLength) throw new Error(`Your message must be ${maxLength} characters or fewer.`);
  return text;
}

export function hasSensitiveMaterial(text) {
  const patterns = [
    /\b(?:sk-[A-Za-z0-9_-]{20,}|xox[baprs]-[A-Za-z0-9-]{10,})\b/i,
    /\b(?:password|passcode|private key|secret key)\s*[:=]\s*\S+/i,
    /\b(?:access[_-]?token|refresh[_-]?token|api[_-]?key|authorization|session[_-]?token|client[_-]?secret)\s*[:=]\s*\S+/i,
    /\bbearer\s+[A-Za-z0-9._~+\/-]{16,}/i,
    /\b(?:\d[ -]*?){13,19}\b/,
    /\b(?:cvv|cvc|security code)\s*[:=]\s*\d{3,4}\b/i,
    /[?&](?:access_token|api_key|token|password|secret)=([^&#]{8,})/i,
    /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/
  ];
  return patterns.some(pattern => pattern.test(text));
}

export function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/u.test(email) && email.length <= 254;
}

export function sha256(value) {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

export function verifyAdminPasskey(value) {
  const expected = config.adminPasskeySha256;
  if (!expected) return false;
  const actual = Buffer.from(sha256(value));
  const wanted = Buffer.from(expected);
  return actual.length === wanted.length && timingSafeEqual(actual, wanted);
}

export function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
}
