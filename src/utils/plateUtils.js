/**
 * Pure plate normalization, match-key, color-swatch, and PII-safe label helpers
 * for the valet scanner disambiguation flow.
 */

export function normalizePlateKey(value) {
  return String(value || '')
    .trim()
    .toUpperCase()
    .replace(/[\s\-–—._/]+/g, '');
}

export function buildCarMatchKey(car) {
  if (!car || typeof car !== 'object') return '';
  const idPart = String(car.id || '').trim();
  const customerPart = String(car.customerId || '').trim();
  const platePart = normalizePlateKey(car.licensePlate);
  const makePart = String(car.make || '').trim().toUpperCase();
  const modelPart = String(car.model || '').trim().toUpperCase();
  const colorPart = String(car.color || '').trim().toUpperCase();
  return `${idPart}_${customerPart}_${platePart}_${makePart}_${modelPart}_${colorPart}`;
}

/**
 * Returns a privacy-minimized owner label (first name + optional last initial)
 * for disambiguating duplicate plates/passes without exposing PII.
 * Returns "" if the raw string looks like an email, phone number (6+ digits),
 * or generic placeholder ("Guest").
 */
export function formatSafeGuestLabel(ownerName) {
  const raw = String(ownerName || '').trim();
  if (!raw) return '';
  if (raw.includes('@')) return '';
  const digitCount = (raw.match(/\d/g) || []).length;
  if (digitCount >= 6) return '';

  const parts = raw.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '';

  const first = parts[0];
  if (parts.length === 1 && first.toLowerCase() === 'guest') return '';
  if (parts.length === 1) return first.slice(0, 24);

  const lastInitial = parts[parts.length - 1].charAt(0);
  return lastInitial ? `${first.slice(0, 20)} ${lastInitial}.` : first.slice(0, 24);
}

export function formatVehicleTitle(car, fallbackLabel = 'Vehicle') {
  const make = String(car?.make || '').trim();
  const model = String(car?.model || '').trim();
  const joined = `${make} ${model}`.trim();
  return joined || fallbackLabel;
}

export function getCarColorHex(colorName = '') {
  const c = String(colorName || '').toLowerCase();
  if (!c) return '#64748b';
  if (c.includes('white') || c.includes('pearl') || c.includes('ivory') || c.includes('לבן') || c.includes('أبيض')) return '#f8fafc';
  if (c.includes('black') || c.includes('obsidian') || c.includes('שחור') || c.includes('أسود')) return '#1e293b';
  if (c.includes('silver') || c.includes('chrome') || c.includes('כסף') || c.includes('فضي')) return '#cbd5e1';
  if (c.includes('gray') || c.includes('grey') || c.includes('graphite') || c.includes('אפור') || c.includes('رمادي')) return '#64748b';
  if (c.includes('red') || c.includes('burgundy') || c.includes('maroon') || c.includes('crimson') || c.includes('אדום') || c.includes('أحمر')) return '#ef4444';
  if (c.includes('blue') || c.includes('navy') || c.includes('כחול') || c.includes('أزرق')) return '#3b82f6';
  if (c.includes('green') || c.includes('emerald') || c.includes('ירוק') || c.includes('أخضر')) return '#10b981';
  if (c.includes('gold') || c.includes('bronze') || c.includes('beige') || c.includes('champagne') || c.includes('זהב') || c.includes('ذهبي')) return '#eab308';
  if (c.includes('yellow') || c.includes('צהוב') || c.includes('أصفر')) return '#facc15';
  if (c.includes('orange') || c.includes('כתום') || c.includes('برتقالي')) return '#f97316';
  if (c.includes('brown') || c.includes('חום') || c.includes('بني')) return '#92400e';
  if (c.includes('purple') || c.includes('violet') || c.includes('סגול') || c.includes('بنفسجي')) return '#8b5cf6';
  return '#10b981';
}

/**
 * Resolves whether a matched vehicle is currently parked either per the
 * backend `lookupGuestPass` snapshot OR live active tickets at the current venue
 * (catching multi-valet race conditions while the disambiguation modal is open).
 */
export function resolveCarParkedStatus(car, precheckedMap = {}, liveVenueTickets = []) {
  if (!car) return null;

  const targetPlate = normalizePlateKey(car.licensePlate);
  const targetMake = String(car.make || '').trim().toUpperCase();
  const targetModel = String(car.model || '').trim().toUpperCase();

  // 1. Live same-venue tickets take freshest precedence
  if (Array.isArray(liveVenueTickets) && liveVenueTickets.length > 0 && targetPlate) {
    const liveHit = liveVenueTickets.find((tk) => {
      if (!tk || tk.status === 'retrieved') return false;
      const tkPlate = normalizePlateKey(tk.vehicle?.licensePlate || tk.plateKey);
      if (!tkPlate || tkPlate !== targetPlate) return false;

      const tkMake = String(tk.vehicle?.make || '').trim().toUpperCase();
      const tkModel = String(tk.vehicle?.model || '').trim().toUpperCase();
      if (tkMake && targetMake && tkMake !== targetMake) return false;
      if (tkModel && targetModel && tkModel !== targetModel) return false;

      return true;
    });

    if (liveHit) {
      return {
        isSameVenue: true,
        spot: liveHit.parkingSpot || 'Draft'
      };
    }
  }

  // 2. Fallback to backend lookup snapshot
  const key = buildCarMatchKey(car);
  return car.alreadyParked || precheckedMap[key] || null;
}
