// Minecraft version enum values matching cubiomes biomes.h MCVersion
export const MC_VERSIONS = {
  'B1.7':   1,
  'B1.8':   2,
  '1.0':    3,
  '1.1':    4,
  '1.2':    5,
  '1.3':    6,
  '1.4':    7,
  '1.5':    8,
  '1.6':    9,
  '1.7':   10,
  '1.8':   11,
  '1.9':   12,
  '1.10':  13,
  '1.11':  14,
  '1.12':  15,
  '1.13':  16,
  '1.14':  17,
  '1.15':  18,
  '1.16.1': 19,
  '1.16':  20,
  '1.17':  21,
  '1.18':  22,
  '1.19.2': 23,
  '1.19':  24,
  '1.20':  25,
  '1.21.1': 26,
  '1.21.3': 27,
  '1.21':  28,
};

// Default version
export const DEFAULT_VERSION = '1.21';
export const DEFAULT_SEED = '12345';

// Structure types matching cubiomes finders.h StructureType enum (0-indexed)
// Feature=0, Desert_Pyramid=1, Jungle_Temple=2, Swamp_Hut=3, Igloo=4,
// Village=5, Ocean_Ruin=6, Shipwreck=7, Monument=8, Mansion=9, Outpost=10,
// Ruined_Portal=11, Ruined_Portal_N=12, Ancient_City=13, Treasure=14,
// Mineshaft=15, Desert_Well=16, Geode=17, Fortress=18, Bastion=19,
// End_City=20, End_Gateway=21, End_Island=22, Trail_Ruins=23, Trial_Chambers=24

// All features organized by dimension, including special features (spawn, stronghold, slime)
// 'special' means it's not a standard structure search — handled differently in code
export const FEATURES = {
  // ── Overworld ──────────────────────────────────────────
  Spawn_Point:     { dim: 0,  special: 'spawn',      name: 'Spawn Point',       color: '#f0c040', icon: '🌟', minVersion: 1 },
  Slime_Chunk:     { dim: 0,  special: 'slime',      name: 'Slime Chunk',       color: '#6abf4b', icon: '🟩', minVersion: 1 },
  Stronghold:      { dim: 0,  special: 'stronghold',  name: 'Stronghold',        color: '#4a2a6a', icon: '🏯', minVersion: 3 },
  Village:         { dim: 0,  structId: 5,  name: 'Village',           color: '#8b6914', icon: '🏘️', minVersion: 3 },
  Desert_Pyramid:  { dim: 0,  structId: 1,  name: 'Desert Temple',    color: '#c4a24f', icon: '🏜️', minVersion: 3 },
  Jungle_Temple:   { dim: 0,  structId: 2,  name: 'Jungle Temple',    color: '#3b7a1a', icon: '🌿', minVersion: 3 },
  Swamp_Hut:       { dim: 0,  structId: 3,  name: 'Witch Hut',        color: '#4a6741', icon: '🏚️', minVersion: 3 },
  Igloo:           { dim: 0,  structId: 4,  name: 'Igloo',             color: '#dce8ef', icon: '🧊', minVersion: 12 },
  Ocean_Ruin:      { dim: 0,  structId: 6,  name: 'Ocean Ruin',       color: '#2e7d8a', icon: '🏛️', minVersion: 16 },
  Shipwreck:       { dim: 0,  structId: 7,  name: 'Shipwreck',        color: '#6b4423', icon: '🚢', minVersion: 16 },
  Monument:        { dim: 0,  structId: 8,  name: 'Ocean Monument',   color: '#27a8c4', icon: '🔱', minVersion: 11 },
  Mansion:         { dim: 0,  structId: 9,  name: 'Woodland Mansion',  color: '#5a3921', icon: '🏰', minVersion: 14 },
  Outpost:         { dim: 0,  structId: 10, name: 'Pillager Outpost',  color: '#7a7a7a', icon: '⚔️', minVersion: 17 },
  Ruined_Portal:   { dim: 0,  structId: 11, name: 'Ruined Portal',     color: '#7b3fa0', icon: '🟣', minVersion: 20 },
  Treasure:        { dim: 0,  structId: 14, name: 'Buried Treasure',   color: '#d4a017', icon: '💰', minVersion: 16 },
  Mineshaft:       { dim: 0,  structId: 15, name: 'Mineshaft',         color: '#8b7355', icon: '⛏️', minVersion: 3 },
  Desert_Well:     { dim: 0,  structId: 16, name: 'Desert Well',       color: '#c4b07b', icon: '🕳️', minVersion: 3 },
  Geode:           { dim: 0,  structId: 17, name: 'Amethyst Geode',    color: '#9b59b6', icon: '💎', minVersion: 22 },
  Ancient_City:    { dim: 0,  structId: 13, name: 'Ancient City',      color: '#1a3a4a', icon: '🏚️', minVersion: 23 },
  Trail_Ruins:     { dim: 0,  structId: 23, name: 'Trail Ruins',       color: '#8b6b4a', icon: '🧱', minVersion: 25 },
  Trial_Chambers:  { dim: 0,  structId: 24, name: 'Trial Chambers',    color: '#c47b27', icon: '⚙️', minVersion: 26 },
  // ── Nether ─────────────────────────────────────────────
  Fortress:        { dim: -1, structId: 18, name: 'Nether Fortress',   color: '#4a1a1a', icon: '🔥', minVersion: 3 },
  Bastion:         { dim: -1, structId: 19, name: 'Bastion Remnant',   color: '#2a2a2a', icon: '🏴', minVersion: 20 },
  Ruined_Portal_N: { dim: -1, structId: 12, name: 'Ruined Portal (Nether)', color: '#7b3fa0', icon: '🟣', minVersion: 20 },
  // ── The End ────────────────────────────────────────────
  End_City:        { dim: 1,  structId: 20, name: 'End City',          color: '#dbc86e', icon: '🏙️', minVersion: 12 },
  End_Gateway:     { dim: 1,  structId: 21, name: 'End Gateway',       color: '#2a0a3a', icon: '🌀', minVersion: 12 },
};

// Default enabled features
export const DEFAULT_ENABLED_FEATURES = [
  'Spawn_Point', 'Village', 'Desert_Pyramid', 'Jungle_Temple', 'Swamp_Hut',
  'Monument', 'Igloo', 'Mansion', 'Outpost', 'Stronghold',
  'Fortress', 'Bastion', 'End_City',
];

// Dimensions
export const DIMENSIONS = {
  overworld: 0,
  nether: -1,
  end: 1,
};

// Tile size for Leaflet
export const TILE_SIZE = 256;

// Zoom level to scale mapping
// Each zoom level shows more detail
export const ZOOM_SCALES = {
  0: 64,   // 1px = 64 blocks (far out)
  1: 32,   // 1px = 32 blocks
  2: 16,   // 1px = 16 blocks (chunk level)
  3: 8,    // 1px = 8 blocks
  4: 4,    // 1px = 4 blocks
  5: 1,    // 1px = 1 block (full detail - uses scale 4 biome coords)
};

export const MIN_ZOOM = 0;
export const MAX_ZOOM = 5;
export const DEFAULT_ZOOM = 2;
