export interface Vec2 {
  x: number;
  z: number;
}

export type SurfaceMaterial = 'stone' | 'building' | 'bridge' | 'metal' | 'wood';

export interface RoadSegment {
  id: string;
  name: string;
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  width: number;
  isBridge?: boolean;
}

export interface BridgeDef {
  id: string;
  name: string;
  zCenter: number;
  halfWidth: number;
  length: number;
}

export interface LandmarkDef {
  id: string;
  name: string;
  subtitle: string;
  fact: string;
  x: number;
  z: number;
  radius: number;
  accent: string;
  structureX: number;
  structureZ: number;
}

export interface ColliderBox {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  height?: number;
  material?: SurfaceMaterial;
}

export interface ColliderCylinder {
  id: string;
  x: number;
  z: number;
  radius: number;
  height?: number;
  material?: SurfaceMaterial;
}

export interface WadaBlock {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  color: string;
  roofColor: string;
  rotY: number;
  hasAwning?: boolean;
  awningColor?: string;
}

export interface ModernTowerBlock {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  glassColor: string;
  accentColor: string;
}

export interface TreeSpot {
  x: number;
  z: number;
  scale: number;
}

export interface PoleSpot {
  x: number;
  z: number;
}

export interface ChaiSpot {
  id: string;
  x: number;
  z: number;
}

export interface PickupSpot {
  id: string;
  label: string;
  x: number;
  z: number;
}

export type VehicleKind =
  | 'auto'
  | 'scooter'
  | 'taxi'
  | 'motorcycle'
  | 'sportscar'
  | 'luxury_sedan'
  | 'luxury_suv'
  | 'tractor'
  | 'tempo'
  | 'bus'
  | 'airport_cart';

export interface ParkedVehicleSpawn {
  id: string;
  kind: VehicleKind;
  label: string;
  x: number;
  z: number;
  heading: number;
}

export interface TrafficLane {
  id: string;
  points: Vec2[];
  speed: number;
  kind: 'auto' | 'bus' | 'scooter' | 'taxi';
}

// Expanded Pune open-world valley with dedicated outer ring districts (~700m × 700m playable arena)
export const WORLD_RADIUS = 350;
export const WORLD_TERRAIN_RADIUS = 560;

/** Mutha River runs North-South along x = -52 */
export const RIVER_CENTER_X = -52;
export const RIVER_HALF_WIDTH = 6.4;

/** 7 stone arched bridges crossing the Mutha River (from Far North Outer Ring to Far South Outer Ring) */
export const BRIDGES: BridgeDef[] = [
  { id: 'bridge-north-ring', name: 'Aundh Outer Bridge', zCenter: -210, halfWidth: 7.0, length: 18 },
  { id: 'bridge-bund', name: 'Bund Garden Bridge', zCenter: -126, halfWidth: 6.6, length: 18 },
  { id: 'bridge-sangam', name: 'Sangam Bridge', zCenter: -56, halfWidth: 6.6, length: 18 },
  { id: 'bridge-lakdi', name: 'Lakdi Pul', zCenter: 12, halfWidth: 7.2, length: 18 },
  { id: 'bridge-mhatre', name: 'Mhatre Bridge', zCenter: 82, halfWidth: 6.6, length: 18 },
  { id: 'bridge-katraj-ring', name: 'Katraj Bypass Bridge', zCenter: 152, halfWidth: 6.6, length: 18 },
  { id: 'bridge-south-ring', name: 'Ambegaon Outer Bridge', zCenter: 212, halfWidth: 7.0, length: 18 },
];

/** Parvati Hill elevated plateau in West-South-West */
export const PARVATI_HILL = {
  centerX: -124,
  centerZ: 46,
  flatRadius: 11.5,
  outerRadius: 22,
  height: 3.2,
  rampStartX: -94,
  rampEndX: -115,
  rampZ: 46,
  rampHalfWidth: 4.8,
};

/** Sinhagad Fort elevated mountain plateau & smooth driving approach in South-West */
export const SINHAGAD_HILL = {
  centerX: -146,
  centerZ: 138,
  flatRadius: 26,
  outerRadius: 42,
  height: 9.8,
  rampStartZ: 88,
  rampEndZ: 118,
  rampX: -136,
  rampHalfWidth: 5.5,
};

export const SPAWN_POINT = {
  x: 0,
  z: 14,
  heading: 0, // facing North (-Z) straight toward Shaniwar Wada Dilli Darwaza
};

export const PARKED_VEHICLES: ParkedVehicleSpawn[] = [
  { id: 'player-auto', kind: 'auto', label: 'MH-12 Auto', x: 0, z: 14, heading: 0 },
  { id: 'player-scooter', kind: 'scooter', label: 'Pune Scooter', x: -6.4, z: 5.8, heading: -0.36 },
  { id: 'player-taxi', kind: 'taxi', label: 'Kali-Peeli Cab', x: 6.4, z: 5.8, heading: 0.36 },
  { id: 'player-motorcycle', kind: 'motorcycle', label: 'Royal Enfield Bullet', x: -13.5, z: 12, heading: -Math.PI / 2 },
  { id: 'player-sportscar', kind: 'sportscar', label: 'City Sports Car', x: 14.5, z: 12, heading: Math.PI / 2 },
  { id: 'player-luxury-sedan', kind: 'luxury_sedan', label: 'Pune Luxury Saloon', x: 22.5, z: 12, heading: Math.PI / 2 },
  { id: 'player-luxury-suv', kind: 'luxury_suv', label: 'Sahyadri Luxury SUV', x: -22.5, z: 12, heading: -Math.PI / 2 },
  { id: 'player-tractor', kind: 'tractor', label: 'Swaraj Farm Tractor', x: -72, z: 82, heading: -Math.PI / 2 },
  { id: 'player-tempo', kind: 'tempo', label: 'Pickup Tempo', x: -164, z: -213, heading: 0 },
  { id: 'player-bus', kind: 'bus', label: 'PMPML City Bus', x: 36, z: -166, heading: Math.PI },
  { id: 'player-airport-cart', kind: 'airport_cart', label: 'Airport Utility Cart', x: 194, z: -215, heading: -Math.PI / 2 },
];

/** Sarasbaug Lotus Pond & Island Temple */
export const SARASBAUG = {
  x: -24,
  z: 48,
  pondRadius: 11.5,
  islandRadius: 4.6,
};

export const ROADS: RoadSegment[] = [
  // 7 Major East-West Avenues (including North & South Outer Ring Boulevards)
  { id: 'north-outer-ring', name: 'Airport–Chakan Outer Blvd', x1: -254, z1: -210, x2: 248, z2: -210, width: 14 },
  { id: 'hinjewadi-kp', name: 'Baner–Koregaon Rd', x1: -252, z1: -126, x2: 238, z2: -126, width: 13 },
  { id: 'kp-blvd', name: 'Koregaon Park Blvd', x1: -252, z1: -56, x2: 238, z2: -56, width: 13 },
  { id: 'laxmi', name: 'Laxmi–Camp Road', x1: -252, z1: 12, x2: 238, z2: 12, width: 14 },
  { id: 'swargate-rd', name: 'Swargate–Sinhagad Rd', x1: -252, z1: 82, x2: 238, z2: 82, width: 13 },
  { id: 'south-ring', name: 'Katraj Ring Rd', x1: -96, z1: 152, x2: 238, z2: 152, width: 13 },
  { id: 'south-outer-ring', name: 'Ambegaon Outer Ring', x1: -248, z1: 212, x2: 238, z2: 212, width: 14 },

  // Bridge deck labels for minimap
  { id: 'b-north-ring', name: 'Aundh Outer Bridge', x1: -62, z1: -210, x2: -42, z2: -210, width: 14.0, isBridge: true },
  { id: 'b-bund', name: 'Bund Garden Bridge', x1: -62, z1: -126, x2: -42, z2: -126, width: 13.2, isBridge: true },
  { id: 'b-sangam', name: 'Sangam Bridge', x1: -62, z1: -56, x2: -42, z2: -56, width: 13.2, isBridge: true },
  { id: 'b-lakdi', name: 'Lakdi Pul', x1: -62, z1: 12, x2: -42, z2: 12, width: 14.4, isBridge: true },
  { id: 'b-mhatre', name: 'Mhatre Bridge', x1: -62, z1: 82, x2: -42, z2: 82, width: 13.2, isBridge: true },
  { id: 'b-katraj', name: 'Katraj Bypass Bridge', x1: -62, z1: 152, x2: -42, z2: 152, width: 13.2, isBridge: true },
  { id: 'b-south-ring', name: 'Ambegaon Outer Bridge', x1: -62, z1: 212, x2: -42, z2: 212, width: 14.0, isBridge: true },

  // 9 Major North-South Avenues (extending out to Outer Ring)
  { id: 'west-outer-ave', name: 'West Ring Expressway', x1: -246, z1: -218, x2: -246, z2: 218, width: 14 },
  { id: 'hinjewadi-ave', name: 'Hinjewadi Expressway', x1: -148, z1: -216, x2: -148, z2: -46, width: 13 },
  { id: 'fc-road', name: 'Fergusson College Rd', x1: -88, z1: -216, x2: -88, z2: 218, width: 13 },
  { id: 'wada-west', name: 'Wada West Rd', x1: -24, z1: -62, x2: -24, z2: 18, width: 10 },
  { id: 'wada-east', name: 'Wada East Rd', x1: 24, z1: -62, x2: 24, z2: 18, width: 10 },
  { id: 'shivaji-north', name: 'Shivajinagar Bus Ave', x1: 0, z1: -216, x2: 0, z2: -120, width: 13 },
  { id: 'shivaji', name: 'Shivaji–Swargate Rd', x1: 0, z1: 12, x2: 0, z2: 218, width: 13 },
  { id: 'station-rd', name: 'Railway Station Rd', x1: 68, z1: -216, x2: 68, z2: 218, width: 13 },
  { id: 'camp-east', name: 'MG Road · KP Avenue', x1: 136, z1: -216, x2: 136, z2: 218, width: 13 },
  { id: 'east-outer-ave', name: 'East Outer Ring Rd', x1: 232, z1: -218, x2: 232, z2: 218, width: 14 },
];

/** 24 Iconic Pune Landmarks across the expanded open world */
export const LANDMARKS: LandmarkDef[] = [
  {
    id: 'shaniwar-wada',
    name: 'Shaniwar Wada',
    subtitle: 'Old City · 1732 (Enterable)',
    fact: 'Drive or walk right through Dilli Darwaza into the Peshwa lotus fountain courtyard.',
    x: 0,
    z: -18.5,
    radius: 5.4,
    accent: '#e07a24',
    structureX: 0,
    structureZ: -24,
  },
  {
    id: 'lakdi-pul',
    name: 'Lakdi Pul',
    subtitle: 'Mutha River Crossing',
    fact: 'Historic arched bridge connecting the old peths with Deccan Gymkhana.',
    x: -52,
    z: 12,
    radius: 6.6,
    accent: '#2a9d8f',
    structureX: -52,
    structureZ: 12,
  },
  {
    id: 'fc-gate',
    name: 'FC Road Gate',
    subtitle: 'Deccan · Est. 1885',
    fact: 'Gothic stone gateway welcoming students along Pune’s liveliest promenade.',
    x: -102,
    z: 12,
    radius: 6.2,
    accent: '#c85a32',
    structureX: -114,
    structureZ: 12,
  },
  {
    id: 'parvati-hill',
    name: 'Parvati Hill',
    subtitle: 'Deccan South Lookout',
    fact: 'Hilltop Maratha temple overlooking the Mutha River valley.',
    x: -120,
    z: 46,
    radius: 6.4,
    accent: '#e9c46a',
    structureX: -130,
    structureZ: 46,
  },
  {
    id: 'dagdusheth',
    name: 'Dagdusheth Mandir',
    subtitle: 'Budhwar Peth (Enterable)',
    fact: 'Step inside the glowing Sabhamandap to darshan the golden Ganpati idol.',
    x: 34,
    z: 36.2,
    radius: 4.8,
    accent: '#f5b800',
    structureX: 34,
    structureZ: 38,
  },
  {
    id: 'aga-khan',
    name: 'Aga Khan Palace',
    subtitle: 'Kalyani Nagar · 1892',
    fact: 'Graceful Italianate arches framed by serene lawns and reflecting pools.',
    x: 102,
    z: -16,
    radius: 6.8,
    accent: '#d4a373',
    structureX: 102,
    structureZ: -40,
  },
  {
    id: 'railway-station',
    name: 'Pune Junction & Camp',
    subtitle: 'Central Station · 1925',
    fact: 'Heritage clock-tower station linking the bustling arcades of Camp.',
    x: 104,
    z: 30,
    radius: 6.8,
    accent: '#b92622',
    structureX: 104,
    structureZ: 50,
  },
  {
    id: 'koregaon-park',
    name: 'Koregaon Park & Osho',
    subtitle: 'North-East Gardens',
    fact: 'Shaded banyan and bamboo avenues surrounding tranquil white pavilions.',
    x: 168,
    z: -88,
    radius: 6.8,
    accent: '#34d399',
    structureX: 174,
    structureZ: -104,
  },
  {
    id: 'swargate-sarasbaug',
    name: 'Swargate & Sarasbaug',
    subtitle: 'South Hub & Lotus Pond',
    fact: 'Bustling PMPML bus terminal beside the iconic Ganpati pond garden.',
    x: 22,
    z: 98,
    radius: 6.8,
    accent: '#fb923c',
    structureX: 32,
    structureZ: 118,
  },
  {
    id: 'hinjewadi-it',
    name: 'Hinjewadi IT Park',
    subtitle: 'North-West Tech Hub',
    fact: 'Glass towers and wide boulevards powering Pune’s modern tech skyline.',
    x: -162,
    z: -104,
    radius: 7.0,
    accent: '#38bdf8',
    structureX: -176,
    structureZ: -96,
  },
  {
    id: 'sinhagad-fort',
    name: 'Sinhagad Fort',
    subtitle: 'Sahyadri Ridge (Enterable)',
    fact: 'Pass through Pune Darwaza to inspect the Maratha cannon and Tanaji Samadhi.',
    x: -148,
    z: 139,
    radius: 5.4,
    accent: '#f97316',
    structureX: -148,
    structureZ: 141,
  },
  {
    id: 'pataleshwar',
    name: 'Pataleshwar Cave Mandir',
    subtitle: 'JM Road · 8th Century (Enterable)',
    fact: 'Hand-carved basalt cave sanctuary and circular Nandi pavilion off JM Road.',
    x: -71,
    z: -9,
    radius: 4.6,
    accent: '#d97706',
    structureX: -71,
    structureZ: -8,
  },
  {
    id: 'lal-mahal',
    name: 'Lal Mahal',
    subtitle: 'Kasba Peth · 1630 (Enterable)',
    fact: 'Iconic red-brick Maratha mansion courtyard where young Shivaji grew up.',
    x: 43.5,
    z: -72,
    radius: 4.6,
    accent: '#dc2626',
    structureX: 47,
    structureZ: -72,
  },
  {
    id: 'vishrambaug',
    name: 'Vishrambaug Wada',
    subtitle: 'Sadashiv Peth · 1807 (Enterable)',
    fact: 'Three-storey teakwood Peshwa wada famous for its carved Meghadambari balcony.',
    x: 19,
    z: 58,
    radius: 4.8,
    accent: '#b45309',
    structureX: 21,
    structureZ: 58,
  },
  {
    id: 'katraj-lake',
    name: 'Katraj Lake & Peshwa Arch',
    subtitle: 'South Promenade · 1750',
    fact: 'Historic gravity-fed stone reservoir framed by stepped lakeside ghats.',
    x: 66,
    z: 175,
    radius: 5.4,
    accent: '#0ea5e9',
    structureX: 66,
    structureZ: 186,
  },
  // --- 9 NEW PUNE PLACES ---
  {
    id: 'cricket-maidan',
    name: 'Nehru Cricket Maidan',
    subtitle: 'South-East Stadium (Enterable)',
    fact: 'Lush oval turf wicket surrounded by floodlit Pune cricket stands.',
    x: 162,
    z: 118,
    radius: 6.8,
    accent: '#22c55e',
    structureX: 186,
    structureZ: 118,
  },
  {
    id: 'big-garden',
    name: 'Empress Botanical Garden',
    subtitle: 'East Promenade Park',
    fact: 'Expansive manicured lawns, central lotus fountain, pergolas, and banyan groves.',
    x: 176,
    z: -22,
    radius: 6.6,
    accent: '#16a34a',
    structureX: 196,
    structureZ: -22,
  },
  {
    id: 'city-school',
    name: 'Pune Heritage School',
    subtitle: 'North-West Campus',
    fact: 'Red-brick clock gable schoolhouse with assembly ground and sports court.',
    x: -117,
    z: -178,
    radius: 6.2,
    accent: '#eab308',
    structureX: -117,
    structureZ: -194,
  },
  {
    id: 'main-bus-stand',
    name: 'Shivajinagar Bus Stand',
    subtitle: 'North Central Transit Hub',
    fact: 'Grand multi-bay PMPML terminal serving express routes across Pune.',
    x: 36,
    z: -175,
    radius: 6.8,
    accent: '#dc2626',
    structureX: 36,
    structureZ: -188,
  },
  {
    id: 'zoo-park',
    name: 'Katraj Zoo Park',
    subtitle: 'South-East Safari Sanctuary',
    fact: 'Woodland trails, spotted deer paddock, elephant pavilion, and lake watchtower.',
    x: 158,
    z: 182,
    radius: 6.8,
    accent: '#65a30d',
    structureX: 186,
    structureZ: 182,
  },
  {
    id: 'pune-airport',
    name: 'Pune Lohegaon Airport',
    subtitle: 'Far North-East Terminal & Runway',
    fact: 'Glass departure concourse, ATC tower, runway 09/27, and parked airliner.',
    x: 180,
    z: -214,
    radius: 7.4,
    accent: '#0284c7',
    structureX: 184,
    structureZ: -242,
  },
  {
    id: 'grocery-store',
    name: 'Deccan Kirana & Grocery',
    subtitle: 'FC Road Fresh Mart',
    fact: 'Vibrant neighborhood store stocked with Alphonso mangoes, grains, and spices.',
    x: -118,
    z: -26,
    radius: 5.2,
    accent: '#ea580c',
    structureX: -130,
    structureZ: -26,
  },
  {
    id: 'super-market',
    name: 'MG City Super Market',
    subtitle: 'East Camp Shopping Plaza',
    fact: 'Multi-aisle glass department plaza with covered canopy and parking bays.',
    x: 184,
    z: 46,
    radius: 6.2,
    accent: '#0d9488',
    structureX: 204,
    structureZ: 46,
  },
  {
    id: 'big-factory',
    name: 'Chakan Auto Factory',
    subtitle: 'Far North-West Industrial Belt',
    fact: 'Saw-tooth assembly sheds, twin smokestacks, silos, and cargo loading docks.',
    x: -186,
    z: -218,
    radius: 7.4,
    accent: '#64748b',
    structureX: -186,
    structureZ: -252,
  },
];

/** Modern Hinjewadi, Baner, Kharadi WTC & Koregaon Park skyscrapers (rendered & collided from exact same specs) */
export const IT_TOWERS: ModernTowerBlock[] = [
  { x: -182, z: -158, w: 18, d: 16, h: 40, glassColor: '#3b6a8c', accentColor: '#e2e8f0' },
  { x: -116, z: -154, w: 18, d: 16, h: 36, glassColor: '#2c5b7d', accentColor: '#cbd5e1' },
  { x: -182, z: -92, w: 16, d: 22, h: 46, glassColor: '#285675', accentColor: '#94a3b8' },
  { x: -116, z: -92, w: 16, d: 18, h: 28, glassColor: '#3f7699', accentColor: '#f1f5f9' },
  { x: -182, z: -32, w: 15, d: 14, h: 24, glassColor: '#346180', accentColor: '#e2e8f0' },
  // Mega skyscrapers (tiered setback + rooftop helipad + beacon spire)
  { x: -214, z: -158, w: 18, d: 18, h: 52, glassColor: '#1e4b6e', accentColor: '#e2e8f0' },
  { x: -214, z: -92, w: 18, d: 18, h: 44, glassColor: '#255a7c', accentColor: '#cbd5e1' },
  { x: -214, z: -22, w: 18, d: 18, h: 42, glassColor: '#2d637d', accentColor: '#f8fafc' },
  { x: -182, z: -188, w: 18, d: 16, h: 48, glassColor: '#1d445f', accentColor: '#cbd5e1' },
  { x: 206, z: -154, w: 18, d: 18, h: 56, glassColor: '#1c4f6b', accentColor: '#f1f5f9' },
  { x: 214, z: -92, w: 16, d: 16, h: 48, glassColor: '#2a5f7a', accentColor: '#e2e8f0' },
];

/** Traditional Pune wada buildings, homes & Camp market shops inside safe city blocks */
export const WADA_BLOCKS: WadaBlock[] = [
  // Old City East block (x: 34..56, z: -42..0)
  { x: 40, z: -38, w: 12, d: 10, h: 7.0, color: '#d7b48c', roofColor: '#9c4a32', rotY: 0, hasAwning: true, awningColor: '#c85a32' },
  { x: 48, z: -18, w: 12, d: 9, h: 6.2, color: '#cfa176', roofColor: '#8d3f2b', rotY: -Math.PI / 2, hasAwning: true, awningColor: '#2a9d8f' },
  { x: 44, z: -2, w: 11, d: 8, h: 7.5, color: '#c9a68b', roofColor: '#994b34', rotY: 0, hasAwning: true, awningColor: '#e07a24' },

  // North of KP Blvd Old City (z: -108..-74)
  { x: -20, z: -86, w: 12, d: 9, h: 7.0, color: '#d4b38e', roofColor: '#964732', rotY: 0 },
  { x: 4, z: -92, w: 14, d: 10, h: 7.5, color: '#c9a282', roofColor: '#853c28', rotY: Math.PI },
  { x: 34, z: -92, w: 12, d: 9, h: 6.8, color: '#d1ac8a', roofColor: '#9d4c35', rotY: 0 },
  { x: 96, z: -92, w: 14, d: 10, h: 8.2, color: '#d9c2a6', roofColor: '#8a402c', rotY: Math.PI },
  { x: 118, z: -92, w: 12, d: 10, h: 7.4, color: '#ccaa89', roofColor: '#994732', rotY: Math.PI },

  // North of Baner-KP Rd (z: -162..-142)
  { x: -18, z: -152, w: 14, d: 10, h: 7.5, color: '#d8c0a2', roofColor: '#8e4430', rotY: 0 },
  { x: 24, z: -152, w: 14, d: 10, h: 8.0, color: '#c49d7d', roofColor: '#7d3a27', rotY: 0 },
  { x: 98, z: -150, w: 15, d: 11, h: 7.5, color: '#d5b794', roofColor: '#8a3e2a', rotY: 0 },
  { x: 164, z: -150, w: 14, d: 10, h: 6.5, color: '#dec3a3', roofColor: '#a34f34', rotY: 0, hasAwning: true, awningColor: '#15803d' },

  // Camp & MG Road market arcades (East, x: 88..122 & 152..172)
  { x: 98, z: 104, w: 14, d: 9, h: 7.0, color: '#d7b38e', roofColor: '#914430', rotY: 0, hasAwning: true, awningColor: '#d97706' },
  { x: 116, z: 122, w: 12, d: 10, h: 8.0, color: '#c8a384', roofColor: '#7f3c2a', rotY: -Math.PI / 2, hasAwning: true, awningColor: '#b91c1c' },
  { x: 160, z: -24, w: 12, d: 9, h: 6.5, color: '#d2b08d', roofColor: '#8c412d', rotY: -Math.PI / 2, hasAwning: true, awningColor: '#2a9d8f' },
  { x: 160, z: 36, w: 12, d: 10, h: 7.2, color: '#dac1a3', roofColor: '#873f2c', rotY: -Math.PI / 2, hasAwning: true, awningColor: '#c2410c' },
  { x: 160, z: 60, w: 12, d: 9, h: 6.4, color: '#cead8d', roofColor: '#944530', rotY: Math.PI, hasAwning: true, awningColor: '#d97706' },

  // Deccan & FC Road charming riverside cafés (between x=-80 and river=-61)
  { x: -72, z: -92, w: 8, d: 11, h: 5.5, color: '#dec3a3', roofColor: '#a34f34', rotY: -Math.PI / 2, hasAwning: true, awningColor: '#d97706' },
  { x: -72, z: -32, w: 8, d: 10, h: 5.8, color: '#cfa987', roofColor: '#8f432f', rotY: -Math.PI / 2, hasAwning: true, awningColor: '#15803d' },
  { x: -72, z: 46, w: 8, d: 11, h: 5.6, color: '#d6b492', roofColor: '#9b4a33', rotY: -Math.PI / 2, hasAwning: true, awningColor: '#c2410c' },
  { x: -72, z: 114, w: 8, d: 10, h: 6.0, color: '#d7b48c', roofColor: '#9c4a32', rotY: -Math.PI / 2, hasAwning: true, awningColor: '#2a9d8f' },

  // South & Outer suburbs surrounding homes
  { x: 46, z: 60, w: 11, d: 8, h: 6.2, color: '#d5b794', roofColor: '#8a3e2a', rotY: Math.PI, hasAwning: true, awningColor: '#e07a24' },
  { x: -24, z: 118, w: 14, d: 10, h: 7.4, color: '#c4a487', roofColor: '#91422e', rotY: Math.PI / 2 },
  { x: -24, z: 174, w: 13, d: 9, h: 6.8, color: '#d1ac8a', roofColor: '#8d3f2b', rotY: 0 },
  { x: 26, z: 174, w: 14, d: 9, h: 7.2, color: '#c9a68b', roofColor: '#964732', rotY: 0 },
  { x: 102, z: 174, w: 15, d: 10, h: 7.5, color: '#d8c0a2', roofColor: '#8e4430', rotY: 0 },
  { x: 104, z: -188, w: 14, d: 10, h: 7.5, color: '#d7b38e', roofColor: '#914430', rotY: 0, hasAwning: true, awningColor: '#0f766e' },
  { x: 186, z: -178, w: 15, d: 11, h: 7.8, color: '#dec3a3', roofColor: '#8e4430', rotY: 0 },
  { x: -206, z: 42, w: 14, d: 11, h: 7.2, color: '#cfa176', roofColor: '#994b34', rotY: Math.PI / 2 },
];

/** Exact river bank wall segments (generated once for BOTH rendering and physics!) */
export interface WallSegment {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  height: number;
}

export const RIVER_WALLS: WallSegment[] = (() => {
  const walls: WallSegment[] = [];
  const halfThick = 0.65;
  const sorted = [...BRIDGES].sort((a, b) => a.zCenter - b.zCenter);
  const zMin = -340;
  const zMax = 340;

  const ranges: [number, number][] = [];
  let cursor = zMin;
  for (const b of sorted) {
    ranges.push([cursor, b.zCenter - b.halfWidth - 0.35]);
    cursor = b.zCenter + b.halfWidth + 0.35;
  }
  ranges.push([cursor, zMax]);

  for (const side of [-1, 1]) {
    const cx = RIVER_CENTER_X + side * (RIVER_HALF_WIDTH + halfThick);
    ranges.forEach(([zs, ze], idx) => {
      if (ze <= zs) return;
      walls.push({
        id: `river-wall-${side > 0 ? 'e' : 'w'}-${idx}`,
        minX: cx - halfThick,
        maxX: cx + halfThick,
        minZ: zs,
        maxZ: ze,
        height: 1.35,
      });
    });
  }
  return walls;
})();

/** Exact street lamp pole positions (placed cleanly off road edges, with solid cylinder colliders!) */
export const LAMP_POLES: PoleSpot[] = [
  // Central Laxmi Rd / Shaniwar Chowk
  { x: -10, z: 4 }, { x: 10, z: 4 }, { x: -10, z: 20 }, { x: 10, z: 20 },
  { x: -10, z: -4 }, { x: 10, z: -4 },
  { x: 34, z: 3 }, { x: 56, z: 3 }, { x: 82, z: 3 }, { x: 118, z: 3 }, { x: 152, z: 3 }, { x: 208, z: 3 },
  { x: -34, z: 3 }, { x: -72, z: 3 }, { x: -104, z: 3 }, { x: -190, z: 3 },
  // KP Blvd
  { x: -32, z: -48 }, { x: 16, z: -48 }, { x: 56, z: -48 }, { x: 118, z: -48 }, { x: 156, z: -48 }, { x: 210, z: -48 },
  // Baner–KP Rd
  { x: -120, z: -118 }, { x: -72, z: -118 }, { x: -18, z: -118 }, { x: 42, z: -118 }, { x: 108, z: -118 }, { x: 160, z: -118 },
  // Outer North Ring Blvd
  { x: -200, z: -201 }, { x: -115, z: -201 }, { x: -15, z: -201 }, { x: 50, z: -201 }, { x: 118, z: -201 }, { x: 205, z: -201 },
  // Shivaji / Swargate Rd & South Outer Ring
  { x: -9, z: 42 }, { x: 9, z: 42 }, { x: -9, z: 68 }, { x: 9, z: 68 },
  { x: -9, z: 106 }, { x: 9, z: 106 }, { x: -9, z: 138 }, { x: 9, z: 138 },
  { x: -16, z: 203 }, { x: 46, z: 203 }, { x: 116, z: 203 }, { x: 185, z: 203 },
  // Station Rd & MG Rd
  { x: 59, z: -26 }, { x: 59, z: 48 }, { x: 59, z: 114 },
  { x: 127, z: -26 }, { x: 127, z: 48 }, { x: 127, z: 114 },
];

/** Rain trees placed cleanly inside blocks/parks (never on roads!), with solid trunk colliders */
export const CITY_TREES: TreeSpot[] = [
  // Old City & Wada
  { x: -17, z: -26, scale: 1.15 }, { x: 17, z: -26, scale: 1.15 },
  { x: 34, z: -20, scale: 1.2 }, { x: 52, z: -36, scale: 1.1 },
  // Around Sarasbaug garden park
  { x: -12, z: 34, scale: 1.15 }, { x: -38, z: 34, scale: 1.2 },
  { x: -12, z: 62, scale: 1.2 }, { x: -38, z: 62, scale: 1.15 },
  // Aga Khan lawns
  { x: 84, z: -38, scale: 1.25 }, { x: 120, z: -38, scale: 1.25 },
  { x: 84, z: -22, scale: 1.1 }, { x: 120, z: -22, scale: 1.15 },
  // Koregaon Park & Osho lush shaded lanes!
  { x: 152, z: -74, scale: 1.35 }, { x: 156, z: -110, scale: 1.3 },
  { x: 186, z: -72, scale: 1.35 }, { x: 192, z: -102, scale: 1.4 },
  { x: 154, z: -138, scale: 1.25 }, { x: 184, z: -138, scale: 1.3 },
  // Empress Big Garden groves
  { x: 182, z: -40, scale: 1.3 }, { x: 214, z: -40, scale: 1.35 },
  { x: 182, z: -4, scale: 1.25 }, { x: 214, z: -4, scale: 1.3 },
  // Katraj Zoo Park woodland trees
  { x: 154, z: 164, scale: 1.25 }, { x: 216, z: 164, scale: 1.3 },
  { x: 154, z: 198, scale: 1.25 }, { x: 216, z: 198, scale: 1.3 },
  // Hinjewadi IT green campus islands
  { x: -134, z: -74, scale: 1.15 }, { x: -164, z: -74, scale: 1.15 },
  { x: -134, z: -140, scale: 1.15 }, { x: -164, z: -140, scale: 1.15 },
  // Deccan / FC Road promenade
  { x: -102, z: -34, scale: 1.2 }, { x: -102, z: -12, scale: 1.1 },
  { x: -102, z: 30, scale: 1.15 }, { x: -102, z: 64, scale: 1.2 },
  { x: -102, z: 102, scale: 1.15 },
  // Camp & Railway area
  { x: 82, z: 28, scale: 1.15 }, { x: 124, z: 28, scale: 1.15 },
  { x: 150, z: 26, scale: 1.2 }, { x: 150, z: 98, scale: 1.25 },
  // Outer city greenery & Katraj lakeside
  { x: -34, z: -102, scale: 1.2 }, { x: 18, z: -104, scale: 1.25 },
  { x: 46, z: -140, scale: 1.2 }, { x: -34, z: 104, scale: 1.2 },
  { x: -34, z: 136, scale: 1.2 }, { x: 52, z: 136, scale: 1.25 },
  { x: 84, z: 136, scale: 1.2 },
  { x: 50, z: 186, scale: 1.2 }, { x: 82, z: 186, scale: 1.2 },
  { x: -210, z: -68, scale: 1.25 }, { x: -210, z: 100, scale: 1.3 },
];

/**
 * Exact authoritative Box Colliders — single source of truth shared by renderer & physics.
 * Enterable monuments & stadiums leave wide 4.2m–10m portals!
 */
export const BOX_COLLIDERS: ColliderBox[] = [
  // 1. Shaniwar Wada — Open 4.8m Dilli Darwaza (x: -2.4..2.4) & walkable courtyard
  { id: 'wada-wall-front-w', minX: -12.6, maxX: -2.4, minZ: -15.6, maxZ: -13.6, height: 8, material: 'stone' },
  { id: 'wada-wall-front-e', minX: 2.4, maxX: 12.6, minZ: -15.6, maxZ: -13.6, height: 8, material: 'stone' },
  { id: 'wada-gate-pier-w', minX: -5.2, maxX: -2.4, minZ: -16.2, maxZ: -11.4, height: 12, material: 'stone' },
  { id: 'wada-gate-pier-e', minX: 2.4, maxX: 5.2, minZ: -16.2, maxZ: -11.4, height: 12, material: 'stone' },
  { id: 'wada-wall-back', minX: -12.6, maxX: 12.6, minZ: -34.4, maxZ: -32.4, height: 8, material: 'stone' },
  { id: 'wada-wall-west', minX: -12.6, maxX: -10.4, minZ: -34.4, maxZ: -13.6, height: 8, material: 'stone' },
  { id: 'wada-wall-east', minX: 10.4, maxX: 12.6, minZ: -34.4, maxZ: -13.6, height: 8, material: 'stone' },
  { id: 'wada-durbar-dais', minX: -6.8, maxX: 6.8, minZ: -32.4, maxZ: -29.8, height: 1.4, material: 'wood' },

  // 2. Dagdusheth Halwai Ganpati Mandir — Open 4.2m North Entrance (x: 31.9..36.1) + Interior Shrine
  { id: 'dag-front-w', minX: 28.0, maxX: 31.9, minZ: 31.6, maxZ: 33.4, height: 7, material: 'stone' },
  { id: 'dag-front-e', minX: 36.1, maxX: 40.0, minZ: 31.6, maxZ: 33.4, height: 7, material: 'stone' },
  { id: 'dag-wall-w', minX: 28.0, maxX: 29.8, minZ: 31.6, maxZ: 44.6, height: 7, material: 'stone' },
  { id: 'dag-wall-e', minX: 38.2, maxX: 40.0, minZ: 31.6, maxZ: 44.6, height: 7, material: 'stone' },
  { id: 'dag-wall-s', minX: 28.0, maxX: 40.0, minZ: 42.6, maxZ: 44.6, height: 7, material: 'stone' },
  { id: 'dag-throne', minX: 32.0, maxX: 36.0, minZ: 40.2, maxZ: 42.6, height: 3.4, material: 'stone' },

  // 3. Aga Khan Palace (palace block + reflecting pool stone rim)
  { id: 'aga-khan-body', minX: 92.0, maxX: 112.0, minZ: -47.0, maxZ: -33.2, height: 13, material: 'stone' },
  { id: 'aga-khan-pool', minX: 98.7, maxX: 105.3, minZ: -34.0, maxZ: -21.8, height: 0.6, material: 'stone' },

  // 4. Fergusson College Gate twin towers & wings + street stall (leaves center road wide open!)
  { id: 'fc-north-wing', minX: -124.2, maxX: -110.8, minZ: -5.2, maxZ: 5.4, height: 12, material: 'stone' },
  { id: 'fc-south-wing', minX: -124.2, maxX: -110.8, minZ: 18.6, maxZ: 29.2, height: 12, material: 'stone' },
  { id: 'fc-stall', minX: -110.5, maxX: -107.0, minZ: 19.6, maxZ: 23.6, height: 3, material: 'wood' },

  // 5. Parvati Hill Temple shrine
  { id: 'parvati-shrine', minX: -133.6, maxX: -126.4, minZ: 42.1, maxZ: 49.9, height: 9, material: 'stone' },

  // 6. Pune Railway Station & Camp facade
  { id: 'station-main', minX: 84, maxX: 124, minZ: 42, maxZ: 58, height: 16, material: 'building' },

  // 7. Koregaon Park & Osho white marble pavilion
  { id: 'osho-pavilion', minX: 165.5, maxX: 182.5, minZ: -112.5, maxZ: -95.5, height: 10, material: 'stone' },

  // 8. Swargate PMPML Bus Depot main terminal building & parked buses
  { id: 'swargate-terminal', minX: 14, maxX: 52, minZ: 122, maxZ: 136, height: 9, material: 'building' },
  { id: 'swargate-bus-park-1', minX: 18, maxX: 28, minZ: 109, maxZ: 113, height: 3.4, material: 'metal' },
  { id: 'swargate-bus-park-2', minX: 36, maxX: 46, minZ: 109, maxZ: 113, height: 3.4, material: 'metal' },

  // 9. Sinhagad Fort — Open 4.8m Pune Darwaza (x: -150.4..-145.6) + Enterable Courtyard + Cannon
  { id: 'sinhagad-front-w', minX: -158.0, maxX: -150.4, minZ: 131.5, maxZ: 134.2, height: 9, material: 'stone' },
  { id: 'sinhagad-front-e', minX: -145.6, maxX: -138.0, minZ: 131.5, maxZ: 134.2, height: 9, material: 'stone' },
  { id: 'sinhagad-wall-w', minX: -158.0, maxX: -155.8, minZ: 131.5, maxZ: 152.5, height: 8, material: 'stone' },
  { id: 'sinhagad-wall-e', minX: -140.2, maxX: -138.0, minZ: 131.5, maxZ: 152.5, height: 8, material: 'stone' },
  { id: 'sinhagad-wall-s', minX: -158.0, maxX: -138.0, minZ: 150.5, maxZ: 152.5, height: 4, material: 'stone' },
  { id: 'sinhagad-cannon', minX: -144.4, maxX: -141.6, minZ: 143.6, maxZ: 147.2, height: 1.8, material: 'metal' },
  { id: 'sinhagad-ramp-rail-w', minX: -142.5, maxX: -141.3, minZ: 88, maxZ: 118, height: 1.5, material: 'bridge' },
  { id: 'sinhagad-ramp-rail-e', minX: -130.7, maxX: -129.5, minZ: 88, maxZ: 118, height: 1.5, material: 'bridge' },

  // 10. Pataleshwar Cave Temple — Enterable Rock-Cut Basalt Sanctuary (open South x: -73.2..-68.8)
  { id: 'pataleshwar-front-w', minX: -78.5, maxX: -73.2, minZ: -6.2, maxZ: -4.5, height: 5.5, material: 'stone' },
  { id: 'pataleshwar-front-e', minX: -68.8, maxX: -63.5, minZ: -6.2, maxZ: -4.5, height: 5.5, material: 'stone' },
  { id: 'pataleshwar-wall-w', minX: -78.5, maxX: -76.5, minZ: -17.5, maxZ: -4.5, height: 5.5, material: 'stone' },
  { id: 'pataleshwar-wall-e', minX: -65.5, maxX: -63.5, minZ: -17.5, maxZ: -4.5, height: 5.5, material: 'stone' },
  { id: 'pataleshwar-wall-n', minX: -78.5, maxX: -63.5, minZ: -17.5, maxZ: -15.5, height: 5.5, material: 'stone' },

  // 11. Lal Mahal — Enterable Red-Brick Courtyard (open West z: -74.2..-69.8)
  { id: 'lal-mahal-front-n', minX: 39.0, maxX: 40.6, minZ: -79.0, maxZ: -74.2, height: 8, material: 'building' },
  { id: 'lal-mahal-front-s', minX: 39.0, maxX: 40.6, minZ: -69.8, maxZ: -65.0, height: 8, material: 'building' },
  { id: 'lal-mahal-wall-n', minX: 39.0, maxX: 55.0, minZ: -79.0, maxZ: -77.2, height: 8, material: 'building' },
  { id: 'lal-mahal-wall-s', minX: 39.0, maxX: 55.0, minZ: -66.8, maxZ: -65.0, height: 8, material: 'building' },
  { id: 'lal-mahal-wall-e', minX: 49.0, maxX: 55.0, minZ: -79.0, maxZ: -65.0, height: 9, material: 'building' },

  // 12. Vishrambaug Wada — Enterable Teak Courtyard (open West z: 55.8..60.2)
  { id: 'vishrambaug-front-n', minX: 14.0, maxX: 15.6, minZ: 52.0, maxZ: 55.8, height: 9, material: 'wood' },
  { id: 'vishrambaug-front-s', minX: 14.0, maxX: 15.6, minZ: 60.2, maxZ: 64.0, height: 9, material: 'wood' },
  { id: 'vishrambaug-wall-n', minX: 14.0, maxX: 28.0, minZ: 52.0, maxZ: 53.8, height: 9, material: 'wood' },
  { id: 'vishrambaug-wall-s', minX: 14.0, maxX: 28.0, minZ: 62.2, maxZ: 64.0, height: 9, material: 'wood' },
  { id: 'vishrambaug-wall-e', minX: 23.6, maxX: 28.0, minZ: 52.0, maxZ: 64.0, height: 9, material: 'wood' },

  // 13. Katraj Heritage Arch twin stone piers (leaves wide 5.4m drive-through x: 63.3..68.7!)
  { id: 'katraj-arch-w', minX: 59.5, maxX: 63.3, minZ: 172.0, maxZ: 175.4, height: 8, material: 'stone' },
  { id: 'katraj-arch-e', minX: 68.7, maxX: 72.5, minZ: 172.0, maxZ: 175.4, height: 8, material: 'stone' },

  // 14. Nehru Cricket Maidan Stadium Stands (open West entrance z: 112..124, South entrance x: 180..192)
  { id: 'cricket-stand-n', minX: 162, maxX: 210, minZ: 92, maxZ: 98, height: 8, material: 'building' },
  { id: 'cricket-stand-e', minX: 206, maxX: 214, minZ: 92, maxZ: 144, height: 8, material: 'building' },
  { id: 'cricket-stand-s-w', minX: 162, maxX: 180, minZ: 138, maxZ: 144, height: 8, material: 'building' },
  { id: 'cricket-stand-s-e', minX: 192, maxX: 214, minZ: 138, maxZ: 144, height: 8, material: 'building' },
  { id: 'cricket-sightscreen', minX: 199, maxX: 202, minZ: 114, maxZ: 122, height: 4.5, material: 'wood' },

  // 15. Heritage School Building (main academic wing & left/right wings)
  { id: 'school-main', minX: -134, maxX: -100, minZ: -201, maxZ: -187, height: 11, material: 'building' },
  { id: 'school-wing-w', minX: -134, maxX: -126, minZ: -187, maxZ: -179, height: 8, material: 'building' },

  // 16. Shivajinagar Main Bus Stand Terminal & Ticket Kiosk
  { id: 'busstand-hall', minX: 18, maxX: 54, minZ: -198, maxZ: -182, height: 9, material: 'building' },
  { id: 'busstand-kiosk', minX: 28, maxX: 44, minZ: -181, maxZ: -178.5, height: 3.5, material: 'metal' },

  // 17. Katraj Zoo Park Enclosures & Gate Pillars (wide West safari gate z: 177..187)
  { id: 'zoo-gate-n', minX: 150, maxX: 154, minZ: 166, maxZ: 177, height: 5, material: 'wood' },
  { id: 'zoo-gate-s', minX: 150, maxX: 154, minZ: 187, maxZ: 198, height: 5, material: 'wood' },
  { id: 'zoo-enclosure-deer', minX: 166, maxX: 186, minZ: 165, maxZ: 175, height: 2.2, material: 'wood' },
  { id: 'zoo-enclosure-tiger', minX: 192, maxX: 214, minZ: 166, maxZ: 186, height: 2.8, material: 'stone' },
  { id: 'zoo-pavilion', minX: 166, maxX: 186, minZ: 190, maxZ: 200, height: 5.5, material: 'wood' },

  // 18. Pune Lohegaon Airport Terminal, ATC Tower & Parked Jetliner
  { id: 'airport-terminal', minX: 156, maxX: 204, minZ: -234, maxZ: -220, height: 11, material: 'building' },
  { id: 'airport-atc', minX: 141, maxX: 149, minZ: -234, maxZ: -224, height: 24, material: 'metal' },
  { id: 'airport-jet-body', minX: 214, maxX: 246, minZ: -242, maxZ: -234, height: 5.5, material: 'metal' },

  // 19. Deccan Kirana & Grocery Store + Crate Display
  { id: 'grocery-shop', minX: -138, maxX: -124, minZ: -34, maxZ: -18, height: 6.5, material: 'building' },

  // 20. MG City Super Market Glass Plaza
  { id: 'supermarket-hall', minX: 192, maxX: 218, minZ: 30, maxZ: 62, height: 9.5, material: 'building' },

  // 21. Big Auto Factory Sheds & Loading Bays
  { id: 'factory-main', minX: -222, maxX: -158, minZ: -272, maxZ: -236, height: 14, material: 'metal' },
  { id: 'factory-office', minX: -218, maxX: -196, minZ: -236, maxZ: -225, height: 7.5, material: 'building' },

  // 22. All 7 Mutha River Bridges — solid North & South stone parapet walls!
  ...BRIDGES.flatMap((b) => {
    const railHalfThick = 0.45;
    const minX = RIVER_CENTER_X - b.length * 0.5 - 0.1;
    const maxX = RIVER_CENTER_X + b.length * 0.5 + 0.1;
    return [
      {
        id: `${b.id}-rail-n`,
        minX,
        maxX,
        minZ: b.zCenter - b.halfWidth - railHalfThick * 1.4,
        maxZ: b.zCenter - b.halfWidth + railHalfThick * 0.6,
        height: 1.2,
        material: 'bridge' as SurfaceMaterial,
      },
      {
        id: `${b.id}-rail-s`,
        minX,
        maxX,
        minZ: b.zCenter + b.halfWidth - railHalfThick * 0.6,
        maxZ: b.zCenter + b.halfWidth + railHalfThick * 1.4,
        height: 1.2,
        material: 'bridge' as SurfaceMaterial,
      },
    ];
  }),

  // 23. Continuous Mutha River stone embankment walls
  ...RIVER_WALLS.map((w) => ({
    id: w.id,
    minX: w.minX,
    maxX: w.maxX,
    minZ: w.minZ,
    maxZ: w.maxZ,
    height: w.height,
    material: 'bridge' as SurfaceMaterial,
  })),

  // 24. All Hinjewadi IT Park glass towers
  ...IT_TOWERS.map((t, i) => ({
    id: `it-tower-${i}`,
    minX: t.x - t.w * 0.5,
    maxX: t.x + t.w * 0.5,
    minZ: t.z - t.d * 0.5,
    maxZ: t.z + t.d * 0.5,
    height: t.h,
    material: 'metal' as SurfaceMaterial,
  })),

  // 25. All Traditional Pune Wada buildings & Camp arcades (includes balcony/plinth overhang!)
  ...WADA_BLOCKS.map((b, i) => {
    const swap = Math.abs(Math.sin(b.rotY)) > 0.7;
    const hw = (swap ? b.d : b.w) * 0.5 + 0.12;
    const hd = (swap ? b.w : b.d) * 0.5 + 0.12;
    return {
      id: `wada-${i}`,
      minX: b.x - hw,
      maxX: b.x + hw,
      minZ: b.z - hd,
      maxZ: b.z + hd,
      height: b.h,
      material: 'building' as SurfaceMaterial,
    };
  }),
];

/** Exact Cylinder Colliders — rounded fort bastions, fountains, ponds, floodlights, factory silos, lamp poles & trees! */
export const CYLINDER_COLLIDERS: ColliderCylinder[] = [
  // Shaniwar Wada 4 corner round bastions + inner Hazari Karanje lotus fountain
  { id: 'wada-bastion-sw', x: -11.8, z: -14.2, radius: 2.95, height: 9, material: 'stone' },
  { id: 'wada-bastion-se', x: 11.8, z: -14.2, radius: 2.95, height: 9, material: 'stone' },
  { id: 'wada-bastion-nw', x: -11.8, z: -33.8, radius: 2.95, height: 9, material: 'stone' },
  { id: 'wada-bastion-ne', x: 11.8, z: -33.8, radius: 2.95, height: 9, material: 'stone' },
  { id: 'wada-fountain', x: 0, z: -24.5, radius: 2.8, height: 1.4, material: 'stone' },
  // Shaniwar Wada front Dilli Darwaza twin turrets (leave x: -2.4..2.4 wide open!)
  { id: 'wada-turret-w', x: -4.4, z: -12.6, radius: 1.55, height: 12, material: 'stone' },
  { id: 'wada-turret-e', x: 4.4, z: -12.6, radius: 1.55, height: 12, material: 'stone' },

  // Pataleshwar Cave inner Shivling pedestal & outer Nandi Mandapam
  { id: 'pataleshwar-lingam', x: -71, z: -13.0, radius: 1.45, height: 2.2, material: 'stone' },
  { id: 'pataleshwar-nandi', x: -71, z: 0.2, radius: 1.8, height: 4.2, material: 'stone' },

  // Sarasbaug Lotus Pond & Katraj Lake water basins
  { id: 'sarasbaug-pond', x: SARASBAUG.x, z: SARASBAUG.z, radius: SARASBAUG.pondRadius, height: 1.5, material: 'stone' },
  { id: 'katraj-lake-basin', x: 66, z: 192, radius: 11.5, height: 1.4, material: 'stone' },

  // Sinhagad Fort corner bastion & interior Tanaji Samadhi chhatri
  { id: 'sinhagad-bastion', x: -158.0, z: 132.5, radius: 3.2, height: 14, material: 'stone' },
  { id: 'sinhagad-samadhi', x: -152.6, z: 144.0, radius: 1.85, height: 4.2, material: 'stone' },

  // Empress Big Garden central lotus fountain
  { id: 'big-garden-fountain', x: 196, z: -22, radius: 3.6, height: 2.2, material: 'stone' },

  // Cricket Maidan 4 corner floodlight towers
  { id: 'cricket-tower-nw', x: 162, z: 95, radius: 1.15, height: 22, material: 'metal' },
  { id: 'cricket-tower-ne', x: 210, z: 95, radius: 1.15, height: 22, material: 'metal' },
  { id: 'cricket-tower-sw', x: 162, z: 141, radius: 1.15, height: 22, material: 'metal' },
  { id: 'cricket-tower-se', x: 210, z: 141, radius: 1.15, height: 22, material: 'metal' },

  // Zoo Park water hole pond
  { id: 'zoo-pond', x: 202, z: 196, radius: 5.5, height: 1.0, material: 'stone' },

  // Big Factory industrial silos & smokestack base
  { id: 'factory-silo-1', x: -152, z: -242, radius: 3.2, height: 16, material: 'metal' },
  { id: 'factory-silo-2', x: -152, z: -252, radius: 3.2, height: 16, material: 'metal' },

  // Every street lamp pole
  ...LAMP_POLES.map((p, i) => ({
    id: `lamp-${i}`,
    x: p.x,
    z: p.z,
    radius: 0.28,
    height: 5.5,
    material: 'metal' as SurfaceMaterial,
  })),

  // Every city rain-tree trunk
  ...CITY_TREES.map((t, i) => ({
    id: `tree-${i}`,
    x: t.x,
    z: t.z,
    radius: 0.45 * t.scale,
    height: 4.5 * t.scale,
    material: 'wood' as SurfaceMaterial,
  })),
];

/** Floating cutting chai pickup glasses spread across the expanded avenues & courtyards */
export const CHAI_SPOTS: ChaiSpot[] = [
  { id: 'c1', x: 0, z: 34 },
  { id: 'c2', x: 0, z: 108 },
  { id: 'c3', x: 24, z: -24 },
  { id: 'c4', x: -24, z: -24 },
  { id: 'c5', x: 34, z: 12 },
  { id: 'c6', x: 68, z: 12 },
  { id: 'c7', x: 136, z: 12 },
  { id: 'c8', x: 68, z: -56 },
  { id: 'c9', x: 136, z: -56 },
  { id: 'c10', x: 68, z: -126 },
  { id: 'c11', x: 162, z: -126 },
  { id: 'c12', x: -12, z: -126 },
  { id: 'c13', x: -52, z: -126 },
  { id: 'c14', x: -148, z: -126 },
  { id: 'c15', x: -148, z: -76 },
  { id: 'c16', x: -88, z: -28 },
  { id: 'c17', x: -88, z: 54 },
  { id: 'c18', x: -52, z: 82 },
  { id: 'c19', x: 32, z: 82 },
  { id: 'c20', x: 136, z: 82 },
  { id: 'c21', x: 68, z: 152 },
  { id: 'c22', x: -136, z: 102 },
  { id: 'c23', x: 6.5, z: -22 },
  { id: 'c24', x: -145, z: 137 },
  { id: 'c25', x: -71, z: 4.5 },
  { id: 'c26', x: 66, z: 166 },
  { id: 'c27', x: 184, z: 118 },
  { id: 'c28', x: 186, z: -22 },
  { id: 'c29', x: 166, z: -210 },
  { id: 'c30', x: -186, z: -210 },
  { id: 'c31', x: 162, z: 182 },
  { id: 'c32', x: -108, z: -26 },
];

/** Express ride passenger pickup spots across all districts */
export const PICKUP_SPOTS: PickupSpot[] = [
  { id: 'p-laxmi', label: 'Laxmi Road Corner', x: 14, z: 12 },
  { id: 'p-wada', label: 'Shaniwar Chowk', x: 24, z: -6 },
  { id: 'p-deccan', label: 'Deccan Gymkhana', x: -88, z: -8 },
  { id: 'p-kp', label: 'Koregaon Park Lane', x: 136, z: -56 },
  { id: 'p-station', label: 'Station Circle', x: 68, z: 12 },
  { id: 'p-swargate', label: 'Swargate Square', x: 0, z: 82 },
  { id: 'p-hinjewadi', label: 'Hinjewadi Phase 1', x: -148, z: -126 },
  { id: 'p-camp', label: 'Camp MG Road', x: 136, z: 82 },
  { id: 'p-bund', label: 'Bund Garden Corner', x: 0, z: -126 },
  { id: 'p-sinhagad', label: 'Sinhagad Base Camp', x: -88, z: 82 },
  { id: 'p-katraj', label: 'Katraj Promenade', x: 66, z: 152 },
  { id: 'p-airport', label: 'Lohegaon Airport Gate', x: 168, z: -210 },
  { id: 'p-cricket', label: 'Cricket Maidan Plaza', x: 136, z: 118 },
  { id: 'p-factory', label: 'Chakan Industrial Gate', x: -168, z: -210 },
];

/** Closed traffic loops across the massive Pune road grid */
export const TRAFFIC_LANES: TrafficLane[] = [
  // Old City inner loop
  {
    id: 'lane-auto-old',
    kind: 'auto',
    speed: 8.5,
    points: [
      { x: -21, z: 15 },
      { x: 21, z: 15 },
      { x: 21, z: -53 },
      { x: -21, z: -53 },
    ],
  },
  // Cross-river heritage loop (Lakdi Pul & Sangam Bridge)
  {
    id: 'lane-auto-river',
    kind: 'auto',
    speed: 9.5,
    points: [
      { x: -85, z: 9 },
      { x: 65, z: 9 },
      { x: 65, z: -59 },
      { x: -85, z: -59 },
    ],
  },
  // PMPML Bus: Station — Camp — KP — Airport Ring
  {
    id: 'lane-bus-east',
    kind: 'bus',
    speed: 7.4,
    points: [
      { x: 71, z: 15 },
      { x: 133, z: 15 },
      { x: 133, z: -207 },
      { x: 71, z: -207 },
    ],
  },
  // PMPML Bus: Hinjewadi — Factory Ring — Deccan
  {
    id: 'lane-bus-west',
    kind: 'bus',
    speed: 7.8,
    points: [
      { x: -145, z: -207 },
      { x: -91, z: -207 },
      { x: -91, z: -59 },
      { x: -145, z: -59 },
    ],
  },
  // South Ring Loop: Swargate — Camp — Katraj — FC Rd
  {
    id: 'lane-auto-south',
    kind: 'auto',
    speed: 9.0,
    points: [
      { x: 3, z: 85 },
      { x: 229, z: 85 },
      { x: 229, z: 149 },
      { x: 3, z: 149 },
    ],
  },
  // Cross-city long express auto
  {
    id: 'lane-auto-grand',
    kind: 'auto',
    speed: 10.2,
    points: [
      { x: -85, z: 79 },
      { x: 65, z: 79 },
      { x: 65, z: 15 },
      { x: -85, z: 15 },
    ],
  },
  // Deccan & Old City Scooter loop
  {
    id: 'lane-scooter-fc',
    kind: 'scooter',
    speed: 11.2,
    points: [
      { x: -84, z: -52 },
      { x: -24, z: -52 },
      { x: -24, z: 8 },
      { x: -84, z: 8 },
    ],
  },
  // Station & Camp Kali-Peeli Cab loop
  {
    id: 'lane-taxi-camp',
    kind: 'taxi',
    speed: 11.6,
    points: [
      { x: 72, z: 9 },
      { x: 229, z: 9 },
      { x: 229, z: -53 },
      { x: 72, z: -53 },
    ],
  },
  // Outer Ring Express Bus Loop (Airport -> East Ring -> Zoo/South -> West Ring)
  {
    id: 'lane-bus-outer',
    kind: 'bus',
    speed: 8.6,
    points: [
      { x: 139, z: -207 },
      { x: 229, z: -207 },
      { x: 229, z: 209 },
      { x: 139, z: 209 },
    ],
  },
];
