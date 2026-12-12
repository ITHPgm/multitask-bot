const descriptions = {0:'Clear sky',1:'Mainly clear',2:'Partly cloudy',3:'Overcast',45:'Fog',48:'Rime fog',51:'Light drizzle',53:'Drizzle',55:'Dense drizzle',61:'Slight rain',63:'Rain',65:'Heavy rain',71:'Slight snow',73:'Snow',75:'Heavy snow',80:'Rain showers',81:'Rain showers',82:'Heavy rain showers',95:'Thunderstorm',96:'Thunderstorm with hail',99:'Heavy thunderstorm with hail'};
async function getJson(url, label) {
  const response = await fetch(url, { signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw new Error(`${label} failed (${response.status}).`);
  return response.json();
}
export async function weatherFor(place) {
  const query = String(place || '').trim();
  if (!query || query.length > 100) throw new Error('Usage: /weather Ibadan, Nigeria');
  const geoUrl = new URL('https://geocoding-api.open-meteo.com/v1/search');
  geoUrl.search = new URLSearchParams({name:query,count:'1',language:'en',format:'json'});
  const geo = await getJson(geoUrl, 'Location search');
  const found = geo.results?.[0];
  if (!found) throw new Error('Location not found. Add the country name.');
  const forecastUrl = new URL('https://api.open-meteo.com/v1/forecast');
  forecastUrl.search = new URLSearchParams({latitude:String(found.latitude),longitude:String(found.longitude),current:'temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m',timezone:'auto'});
  const forecast = await getJson(forecastUrl, 'Weather service');
  const c = forecast.current;
  if (!c) throw new Error('Current weather data is unavailable.');
  return {
    place:[found.name,found.admin1,found.country].filter(Boolean).join(', '),
    description:descriptions[c.weather_code] || 'Current conditions',
    temperature:c.temperature_2m, feelsLike:c.apparent_temperature,
    humidity:c.relative_humidity_2m, wind:c.wind_speed_10m,
    unit:forecast.current_units?.temperature_2m || '°C',
    windUnit:forecast.current_units?.wind_speed_10m || 'km/h',
    localTime:c.time, timezone:forecast.timezone
  };
}
