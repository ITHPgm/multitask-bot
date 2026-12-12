export function qrImageUrl(value) {
  const text = String(value || '').trim();
  if (!text || text.length > 1800) throw new Error('Send QR text or a URL up to 1,800 characters.');
  return `https://api.qrserver.com/v1/create-qr-code/?size=640x640&format=png&data=${encodeURIComponent(text)}`;
}
