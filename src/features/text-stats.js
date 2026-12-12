export function textStats(value) {
  const text = String(value || '');
  if (!text.trim()) throw new Error('Send text after the command.');
  if (text.length > 50000) throw new Error('Text must not exceed 50,000 characters.');
  const words = text.trim().split(/\s+/u);
  return {
    words:words.length, characters:[...text].length,
    charactersNoSpaces:[...text.replace(/\s/gu,'')].length,
    lines:text.split(/\r\n|\r|\n/).length,
    sentences:text.split(/[.!?]+(?:\s+|$)/u).filter(v=>v.trim()).length,
    readingMinutes:Math.ceil(words.length/200)
  };
}
