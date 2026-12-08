/** Reverse-geocode coordinates into a readable city/country label. */
export async function reverseGeocode(lat, lng) {
  let name = `${lat.toFixed(2)}, ${lng.toFixed(2)}`;
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`);
    const d = await r.json();
    if (d.address) {
      const city = d.address.suburb || d.address.city || d.address.town || d.address.state || '';
      const cc = d.address.country_code ? d.address.country_code.toUpperCase() : '';
      if (city) name = `${city}${cc ? `, ${cc}` : ''}`;
    }
  } catch {}
  return name;
}

/** Search for a city by name via OpenStreetMap Nominatim. */
export async function searchCity(query) {
  const res = await fetch(
    `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(query)}`
  );
  const data = await res.json();
  if (!data || data.length === 0) return null;
  const place = data[0];
  return {
    name: place.display_name.split(',').slice(0, 2).join(', '),
    lat: parseFloat(place.lat),
    lng: parseFloat(place.lon),
  };
}
