import { FEATURES, ZOOM_SCALES, TILE_SIZE } from './constants.js';
import { getEnabledFeatures } from './controls.js';

export function createStructureLayer(worker, map, getState) {
  const layerGroup = L.layerGroup();
  let currentMarkers = [];
  let debounceTimer = null;
  let activeRequests = new Set();

  // Slime chunk overlay layer
  let slimeLayer = null;

  // Cache for structure results: key → positions array
  const structureCache = new Map();
  const CACHE_MAX = 200;

  function clearMarkers() {
    currentMarkers.forEach(m => layerGroup.removeLayer(m));
    currentMarkers = [];
  }

  function createStructureIcon(featureKey) {
    const f = FEATURES[featureKey];
    if (!f) return null;

    const size = featureKey === 'Spawn_Point' ? 28 : 24;
    const extraClass = featureKey === 'Spawn_Point' ? ' spawn-icon' : '';

    return L.divIcon({
      className: 'structure-marker',
      html: `<div class="structure-icon${extraClass}" style="background:${f.color}" title="${f.name}">
        <span class="structure-emoji">${f.icon}</span>
      </div>`,
      iconSize: [size, size],
      iconAnchor: [size / 2, size / 2],
      popupAnchor: [0, -size / 2 - 2],
    });
  }

  function worldToLatLng(x, z) {
    return L.latLng(-z, x);
  }

  function updateStructures() {
    const state = getState();
    if (!state) return;

    const zoom = map.getZoom();
    const bounds = map.getBounds();
    const enabled = getEnabledFeatures();

    const worldXMin = Math.floor(bounds.getWest());
    const worldXMax = Math.ceil(bounds.getEast());
    const worldZMin = Math.floor(-bounds.getNorth());
    const worldZMax = Math.ceil(-bounds.getSouth());

    clearMarkers();
    activeRequests.clear();

    // Handle slime chunks
    updateSlimeLayer(state, enabled);

    // Get features for current dimension that are enabled and version-compatible
    const dim = state.dimension;
    const featuresToShow = Object.entries(FEATURES).filter(([key, f]) => {
      return f.dim === dim
        && enabled.has(key)
        && f.minVersion <= state.mcVersion
        && !f.special;
    });

    // Calculate region bounds
    const regionSize = 32 * 16;
    const regXMin = Math.floor(worldXMin / regionSize) - 1;
    const regXMax = Math.ceil(worldXMax / regionSize) + 1;
    const regZMin = Math.floor(worldZMin / regionSize) - 1;
    const regZMax = Math.ceil(worldZMax / regionSize) + 1;

    const regionCount = (regXMax - regXMin + 1) * (regZMax - regZMin + 1);
    if (regionCount > 400) return;

    featuresToShow.forEach(([featureKey, feat]) => {
      const cacheKey = `${featureKey}_${state.seed}_${state.mcVersion}_${regXMin}_${regZMin}_${regXMax}_${regZMax}`;

      // Check cache first
      if (structureCache.has(cacheKey)) {
        const positions = structureCache.get(cacheKey);
        const icon = createStructureIcon(featureKey);
        positions.forEach(pos => {
          const marker = L.marker(worldToLatLng(pos.x, pos.z), { icon })
            .bindPopup(`<b>${feat.name}</b><br>X: ${pos.x}, Z: ${pos.z}`);
          layerGroup.addLayer(marker);
          currentMarkers.push(marker);
        });
        return;
      }

      const requestId = `struct_${cacheKey}`;
      activeRequests.add(requestId);

      const handler = (e) => {
        const msg = e.data;
        if (msg.type !== 'structures' || msg.requestId !== requestId) return;
        if (!activeRequests.has(requestId)) return;
        worker.removeEventListener('message', handler);

        // Cache the result
        if (structureCache.size >= CACHE_MAX) {
          const firstKey = structureCache.keys().next().value;
          structureCache.delete(firstKey);
        }
        structureCache.set(cacheKey, msg.positions);

        const icon = createStructureIcon(featureKey);
        msg.positions.forEach(pos => {
          const marker = L.marker(worldToLatLng(pos.x, pos.z), { icon })
            .bindPopup(`<b>${feat.name}</b><br>X: ${pos.x}, Z: ${pos.z}`);
          layerGroup.addLayer(marker);
          currentMarkers.push(marker);
        });
      };

      worker.addEventListener('message', handler);

      const useFast = zoom < 3;
      worker.postMessage({
        type: 'findStructures',
        seed: state.seed,
        mcVersion: state.mcVersion,
        structType: feat.structId,
        regXMin, regZMin, regXMax, regZMax,
        fast: useFast,
        requestId,
      });
    });

    // Special features
    if (dim === 0) {
      if (enabled.has('Spawn_Point')) findSpawn(state);
      if (enabled.has('Stronghold')) findStrongholds(state);
    }
  }

  function findSpawn(state) {
    const cacheKey = `spawn_${state.seed}_${state.mcVersion}`;
    if (structureCache.has(cacheKey)) {
      const pos = structureCache.get(cacheKey);
      const icon = createStructureIcon('Spawn_Point');
      const marker = L.marker(worldToLatLng(pos.x, pos.z), { icon })
        .bindPopup(`<b>World Spawn</b><br>X: ${pos.x}, Z: ${pos.z}`);
      layerGroup.addLayer(marker);
      currentMarkers.push(marker);
      return;
    }

    const handler = (e) => {
      const msg = e.data;
      if (msg.type !== 'spawn' || msg.requestId !== cacheKey) return;
      worker.removeEventListener('message', handler);

      structureCache.set(cacheKey, { x: msg.x, z: msg.z });

      const icon = createStructureIcon('Spawn_Point');
      const marker = L.marker(worldToLatLng(msg.x, msg.z), { icon })
        .bindPopup(`<b>World Spawn</b><br>X: ${msg.x}, Z: ${msg.z}`);
      layerGroup.addLayer(marker);
      currentMarkers.push(marker);
    };

    worker.addEventListener('message', handler);
    worker.postMessage({
      type: 'findSpawn',
      seed: state.seed,
      mcVersion: state.mcVersion,
      requestId: cacheKey,
    });
  }

  function findStrongholds(state) {
    const cacheKey = `strongholds_${state.seed}_${state.mcVersion}`;
    if (structureCache.has(cacheKey)) {
      const positions = structureCache.get(cacheKey);
      const icon = createStructureIcon('Stronghold');
      positions.forEach(pos => {
        const marker = L.marker(worldToLatLng(pos.x, pos.z), { icon })
          .bindPopup(`<b>Stronghold</b><br>X: ${pos.x}, Z: ${pos.z}`);
        layerGroup.addLayer(marker);
        currentMarkers.push(marker);
      });
      return;
    }

    const handler = (e) => {
      const msg = e.data;
      if (msg.type !== 'strongholds' || msg.requestId !== cacheKey) return;
      worker.removeEventListener('message', handler);

      structureCache.set(cacheKey, msg.positions);

      const icon = createStructureIcon('Stronghold');
      msg.positions.forEach(pos => {
        const marker = L.marker(worldToLatLng(pos.x, pos.z), { icon })
          .bindPopup(`<b>Stronghold</b><br>X: ${pos.x}, Z: ${pos.z}`);
        layerGroup.addLayer(marker);
        currentMarkers.push(marker);
      });
    };

    worker.addEventListener('message', handler);
    worker.postMessage({
      type: 'findStrongholds',
      seed: state.seed,
      mcVersion: state.mcVersion,
      count: 128,
      requestId: cacheKey,
    });
  }

  // ── Slime Chunks (batch) ──────────────────────────────
  function updateSlimeLayer(state, enabled) {
    if (slimeLayer) {
      map.removeLayer(slimeLayer);
      slimeLayer = null;
    }

    if (!enabled.has('Slime_Chunk') || state.dimension !== 0) return;

    const zoom = map.getZoom();
    if (zoom < 2) return;

    slimeLayer = L.gridLayer({
      tileSize: TILE_SIZE,
      updateWhenZooming: false,
      updateWhenIdle: true,
    });

    slimeLayer.createTile = function(coords, done) {
      const tile = document.createElement('canvas');
      tile.width = TILE_SIZE;
      tile.height = TILE_SIZE;
      const ctx = tile.getContext('2d');

      const bpp = ZOOM_SCALES[coords.z] || 16;
      const blocksPerTile = TILE_SIZE * bpp;
      const worldX = coords.x * blocksPerTile;
      const worldZ = coords.y * blocksPerTile;

      const chunkXMin = Math.floor(worldX / 16);
      const chunkZMin = Math.floor(worldZ / 16);
      const chunksW = Math.ceil(blocksPerTile / 16);
      const chunksH = chunksW;

      const reqId = `slimebatch_${state.seed}_${chunkXMin}_${chunkZMin}_${chunksW}_${chunksH}`;

      const handler = (e) => {
        const msg = e.data;
        if (msg.type !== 'slimeBatch' || msg.requestId !== reqId) return;
        worker.removeEventListener('message', handler);

        if (msg.error) {
          done(null, tile);
          return;
        }

        const pixelsPerChunk = 16 / bpp;
        ctx.fillStyle = 'rgba(106, 191, 75, 0.35)';

        for (let i = 0; i < msg.result.length; i++) {
          if (msg.result[i]) {
            const cx = i % msg.width;
            const cz = Math.floor(i / msg.width);
            ctx.fillRect(cx * pixelsPerChunk, cz * pixelsPerChunk, pixelsPerChunk, pixelsPerChunk);
          }
        }

        // Grid lines for slime chunks
        if (pixelsPerChunk >= 4) {
          ctx.strokeStyle = 'rgba(106, 191, 75, 0.25)';
          ctx.lineWidth = 0.5;
          for (let i = 0; i < msg.result.length; i++) {
            if (msg.result[i]) {
              const cx = i % msg.width;
              const cz = Math.floor(i / msg.width);
              ctx.strokeRect(cx * pixelsPerChunk, cz * pixelsPerChunk, pixelsPerChunk, pixelsPerChunk);
            }
          }
        }

        done(null, tile);
      };

      worker.addEventListener('message', handler);
      worker.postMessage({
        type: 'checkSlimeBatch',
        seed: state.seed,
        chunkXMin,
        chunkZMin,
        width: chunksW,
        height: chunksH,
        requestId: reqId,
      });

      return tile;
    };

    slimeLayer.addTo(map);
  }

  function scheduleUpdate() {
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(updateStructures, 300);
  }

  return {
    layer: layerGroup,
    update: updateStructures,
    scheduleUpdate,
    clearMarkers,
  };
}
