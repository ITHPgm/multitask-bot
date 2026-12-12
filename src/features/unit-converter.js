export function convertUnits(valueInput,fromInput,toInput) {
  const value=Number(valueInput), from=String(fromInput||'').toLowerCase(), to=String(toInput||'').toLowerCase();
  if(!Number.isFinite(value)) throw new Error('Enter a valid number.');
  const groups=[{m:1,km:1000,cm:.01,mi:1609.344,ft:.3048},{kg:1,g:.001,lb:.45359237}];
  let result;
  if(['c','f','k'].includes(from)&&['c','f','k'].includes(to)){
    const c=from==='c'?value:from==='f'?(value-32)*5/9:value-273.15;
    if(c < -273.15) throw new Error('Temperature cannot be below absolute zero.');
    result=to==='c'?c:to==='f'?c*9/5+32:c+273.15;
  } else {
    const group=groups.find(g=>Object.hasOwn(g,from)&&Object.hasOwn(g,to));
    if(!group) throw new Error('Supported units: m/km/cm/mi/ft, kg/g/lb, and c/f/k.');
    result=value*group[from]/group[to];
  }
  return {value,from,to,result:Number(result.toPrecision(12))};
}
