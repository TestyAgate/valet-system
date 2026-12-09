export const CAR_DATABASE = {
  "Abarth": ["595", "695"], "Acura": ["MDX", "RDX"], "Alfa Romeo": ["Giulia", "Stelvio"],
  "Audi": ["A3", "A4", "Q5", "Q7", "e-tron", "RS6", "R8"], "Bentley": ["Bentayga", "Continental GT", "Flying Spur"],
  "BMW": ["3-Series", "5-Series", "7-Series", "X5", "X7", "M3", "M5"], "Bugatti": ["Chiron"],
  "Cadillac": ["Escalade", "CT5"], "Chevrolet": ["Tahoe", "Corvette"], "Ferrari": ["F8", "Roma", "Purosangue", "SF90"],
  "Ford": ["Mustang", "F-150", "Bronco"], "Honda": ["Accord", "Civic"], "Hyundai": ["Tucson", "Ioniq 5"],
  "Jeep": ["Wrangler", "Grand Cherokee"], "Kia": ["Telluride", "Sportage", "EV6"], "Lamborghini": ["Urus", "Huracan", "Revuelto"],
  "Land Rover": ["Range Rover", "Range Rover Sport", "Defender"], "Lexus": ["RX", "LX", "IS"], "Maserati": ["Levante", "Grecale", "MC20"],
  "McLaren": ["720S", "750S", "Artura"], "Mercedes-Benz": ["C-Class", "E-Class", "S-Class", "G-Class", "GLE", "AMG GT"],
  "Nissan": ["Patrol", "GT-R", "Altima"], "Porsche": ["911", "Taycan", "Panamera", "Macan", "Cayenne"], "Rolls-Royce": ["Cullinan", "Ghost", "Phantom", "Spectre"],
  "SEAT": ["Leon FR", "Ibiza", "Ateca"], "Tesla": ["Model 3", "Model Y", "Model S", "Cybertruck"], "Toyota": ["Land Cruiser", "Camry", "RAV4", "Supra"], "Volvo": ["XC60", "XC90"]
};

export const COUNTRY_CODES = [
  { label: "Israel", value: "+972" },
  { label: "UAE", value: "+971" },
  { label: "USA / Canada", value: "+1" },
  { label: "UK", value: "+44" },
  { label: "Jordan", value: "+962" },
  { label: "Egypt", value: "+20" },
  { label: "Saudi Arabia", value: "+966" },
  { label: "Germany", value: "+49" },
  { label: "France", value: "+33" }
];

export const DEFAULT_PARKING_MAP = [
  { zone: 'VIP Front', spots: Array.from({ length: 12 }, (_, i) => `VIP-${i + 1}`) },
  { zone: 'Zone A', spots: Array.from({ length: 30 }, (_, i) => `A-${i + 1}`) }
];

export const DEFAULT_VENUE_SETTINGS = {
  tier: 2,
  carWashEnabled: true,
  carWashPrice: 25,
  returnLocations: ["Main Entrance", "Sky Address View", "Nearby Restaurant"]
};

export const getZonePrefix = (zoneName) => {
  const trimmed = zoneName.trim();
  if (/^Zone\s+[A-Z0-9]+$/i.test(trimmed)) return trimmed.split(/\s+/)[1].toUpperCase();
  const firstWord = trimmed.split(/\s+/)[0];
  if (firstWord === firstWord.toUpperCase() && firstWord.length > 1) return firstWord;
  return firstWord.charAt(0).toUpperCase();
};