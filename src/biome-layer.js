import { TILE_SIZE, ZOOM_SCALES, MIN_ZOOM } from './constants.js';

// Custom Leaflet GridLayer that renders biome tiles via WASM worker
export function createBiomeLayer(worker, getState) {
  const pendingHandlers = new Map();

  const BiomeLayer = L.GridLayer.extend({
    options: {
      tileSize: TILE_SIZE,
      updateWhenZooming: false,
      updateWhenIdle: true,
      keepBuffer: 2,
    },

    createTile(coords, done) {
      const tile = document.createElement('canvas');
      tile.width = TILE_SIZE;
      tile.height = TILE_SIZE;
      const ctx = tile.getContext('2d');

      // Dark background placeholder
      ctx.fillStyle = '#1a1a2e';
      ctx.fillRect(0, 0, TILE_SIZE, TILE_SIZE);

      const state = getState();
      if (!state) {
        done(null, tile);
        return tile;
      }

      const zoom = coords.z;
      // blocks per pixel at this zoom level
      const bpp = ZOOM_SCALES[zoom] || 16;

      // Total blocks this tile covers
      const blocksPerTile = TILE_SIZE * bpp;

      // World coordinates of this tile's NW corner
      // In CRS.Simple with our setup: lng = worldX, lat = -worldZ
      // Leaflet tile coords: x goes right (worldX+), y goes down (worldZ+)
      const worldX = coords.x * blocksPerTile;
      const worldZ = coords.y * blocksPerTile;

      // Choose cubiomes scale and generation size
      // cubiomes scales: 1 (block), 4 (biome), 16, 64, 256
      // We want to generate exactly TILE_SIZE pixels worth of data when possible
      let cScale, genW, genH;

      if (bpp >= 64) {
        cScale = 256;
        genW = Math.ceil(blocksPerTile / 256);
        genH = genW;
      } else if (bpp >= 16) {
        cScale = 64;
        genW = Math.ceil(blocksPerTile / 64);
        genH = genW;
      } else if (bpp >= 4) {
        cScale = 16;
        genW = Math.ceil(blocksPerTile / 16);
        genH = genW;
      } else {
        cScale = 4;
        genW = Math.ceil(blocksPerTile / 4);
        genH = genW;
      }

      const genX = Math.floor(worldX / cScale);
      const genZ = Math.floor(worldZ / cScale);

      const requestId = `tile_${coords.z}_${coords.x}_${coords.y}_${state.seed}_${state.mcVersion}_${state.dimension}`;

      // Clean up old handler for same requestId if any
      if (pendingHandlers.has(requestId)) {
        worker.removeEventListener('message', pendingHandlers.get(requestId));
      }

      const handler = (e) => {
        const msg = e.data;
        if (msg.type !== 'biomeImage' || msg.requestId !== requestId) return;
        worker.removeEventListener('message', handler);
        pendingHandlers.delete(requestId);

        if (msg.error) {
          done(new Error(msg.error), tile);
          return;
        }

        try {
          const imgData = new ImageData(
            new Uint8ClampedArray(msg.pixels),
            msg.width,
            msg.height
          );

          // Scale the generated image to fill the tile
          const tmpCanvas = document.createElement('canvas');
          tmpCanvas.width = msg.width;
          tmpCanvas.height = msg.height;
          const tmpCtx = tmpCanvas.getContext('2d');
          tmpCtx.putImageData(imgData, 0, 0);

          ctx.imageSmoothingEnabled = false;
          ctx.clearRect(0, 0, TILE_SIZE, TILE_SIZE);
          ctx.drawImage(tmpCanvas, 0, 0, TILE_SIZE, TILE_SIZE);
        } catch (err) {
          // Silently fail - tile will show dark background
        }

        done(null, tile);
      };

      pendingHandlers.set(requestId, handler);
      worker.addEventListener('message', handler);

      worker.postMessage({
        type: 'generateBiomeImage',
        seed: state.seed,
        mcVersion: state.mcVersion,
        dim: state.dimension,
        x: genX,
        z: genZ,
        width: genW,
        height: genH,
        scale: cScale,
        requestId,
      });

      return tile;
    },
  });

  return new BiomeLayer();
}
