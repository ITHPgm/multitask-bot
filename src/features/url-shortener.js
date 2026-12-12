export async function shortenUrl(value) {
  let url;
  try { url = new URL(String(value || '').trim()); } catch { throw new Error('Send a complete URL starting with https:// or http://.'); }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw new Error('Only public HTTP or HTTPS URLs are supported.');
  const response = await fetch(`https://is.gd/create.php?format=simple&url=${encodeURIComponent(url.toString())}`, { signal: AbortSignal.timeout(12000) });
  const text = (await response.text()).trim();
  let result;
  try { result = new URL(text); } catch {}
  if (!response.ok || !result || !['http:', 'https:'].includes(result.protocol)) throw new Error('The URL shortener did not return a valid link.');
  return result.toString();
}
