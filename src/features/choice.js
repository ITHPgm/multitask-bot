export function chooseOption(value){
  const options=String(value||'').split(/[|,]/u).map(v=>v.trim()).filter(Boolean);
  if(options.length<2||options.length>20||options.some(v=>v.length>100)) throw new Error('Usage: /choose tea | coffee | water (2–20 options).');
  return options[Math.floor(Math.random()*options.length)];
}
