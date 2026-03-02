import { createBiomeLayer } from './biome-layer.js';
import { createStructureLayer } from './structure-layer.js';
import { createGridLayer } from './grid-layer.js';
import { createControls } from './controls.js';
import { MIN_ZOOM, MAX_ZOOM, DEFAULT_ZOOM, TILE_SIZE, ZOOM_SCALES } from './constants.js';

// ── State ──────────────────────────────────────────────────────────
let currentState = null;

// ── Worker Setup ───────────────────────────────────────────────────
// BASE_URL is replaced by Vite at build time (e.g. "/" or "/mc-seed-map/")
const worker = new Worker(import.meta.env.BASE_URL + 'workers/worker.js');

// ── Loading Overlay ────────────────────────────────────────────────
const loadingOverlay = document.getElementById('loading-overlay');

function hideLoading() {
  loadingOverlay.classList.add('hidden');
  setTimeout(() => { loadingOverlay.style.display = 'none'; }, 600);
}

// ── Map Setup ──────────────────────────────────────────────────────
const map = L.map('map', {
  crs: L.CRS.Simple,
  minZoom: MIN_ZOOM,
  maxZoom: MAX_ZOOM,
  zoom: DEFAULT_ZOOM,
  center: [0, 0],
  zoomControl: true,
  attributionControl: true,
  preferCanvas: true,
});

map.attributionControl.setPrefix(
  '<a href="https://github.com/Cubitect/cubiomes" target="_blank">cubiomes</a> | ' +
  '<a href="https://leafletjs.com" target="_blank">Leaflet</a>'
);

// ── Layers ─────────────────────────────────────────────────────────
const getState = () => currentState;

const biomeLayer = createBiomeLayer(worker, getState);
const structureManager = createStructureLayer(worker, map, getState);
const GridLayerClass = createGridLayer();
const gridLayer = new GridLayerClass();

// Add default layers
biomeLayer.addTo(map);
structureManager.layer.addTo(map);

// ── Controls ───────────────────────────────────────────────────────
const controls = createControls(map, onStateChange);

function onStateChange(newState) {
  currentState = newState;
  biomeLayer.redraw();
  structureManager.update();
}

// Layer toggle events (biomes + grid only)
document.addEventListener('layerToggle', (e) => {
  const { layer, visible } = e.detail;
  switch (layer) {
    case 'biomes':
      if (visible) biomeLayer.addTo(map);
      else map.removeLayer(biomeLayer);
      break;
    case 'grid':
      if (visible) gridLayer.addTo(map);
      else map.removeLayer(gridLayer);
      break;
  }
});

// Per-feature toggle: re-render structures when features change
document.addEventListener('featuresChanged', () => {
  if (currentState) {
    structureManager.update();
  }
});

// Update structures on map move
map.on('moveend', () => {
  if (currentState) {
    structureManager.scheduleUpdate();
  }
});

// ── Init ───────────────────────────────────────────────────────────
worker.addEventListener('message', function onReady(e) {
  if (e.data.type === 'ready') {
    worker.removeEventListener('message', onReady);
    hideLoading();

    currentState = controls.getState();
    biomeLayer.redraw();
    structureManager.update();
  } else if (e.data.type === 'error') {
    worker.removeEventListener('message', onReady);
    document.querySelector('.loading-text').textContent =
      'Failed to load: ' + e.data.error;
  }
});

worker.postMessage({ type: 'init' });
