export function createSlug(value) {
  const slug=String(value||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');
  if(!slug) throw new Error('Could not create a slug from that text.');
  return slug;
}
