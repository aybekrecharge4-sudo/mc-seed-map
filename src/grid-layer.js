import { TILE_SIZE, ZOOM_SCALES } from './constants.js';

// Chunk grid overlay (16x16 block grid lines)
export function createGridLayer() {
  return L.GridLayer.extend({
    options: {
      tileSize: TILE_SIZE,
      opacity: 0.3,
      zIndex: 10,
    },

    createTile(coords) {
      const tile = document.createElement('canvas');
      tile.width = TILE_SIZE;
      tile.height = TILE_SIZE;
      const ctx = tile.getContext('2d');

      const zoom = coords.z;
      const scale = ZOOM_SCALES[zoom] || 16;
      const blocksPerTile = TILE_SIZE * scale;
      const chunkSize = 16; // blocks per chunk

      // Only show grid when zoomed in enough
      if (scale > 16) return tile;

      const pixelsPerChunk = chunkSize / scale;

      if (pixelsPerChunk < 4) return tile; // too dense to show

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
      ctx.lineWidth = 1;

      // Calculate starting offset within tile
      const worldX = coords.x * blocksPerTile;
      const worldZ = coords.y * blocksPerTile;
      const offsetX = ((worldX % chunkSize) + chunkSize) % chunkSize;
      const offsetZ = ((worldZ % chunkSize) + chunkSize) % chunkSize;
      const startPxX = -offsetX / scale;
      const startPxZ = -offsetZ / scale;

      // Vertical lines (X boundaries)
      for (let px = startPxX; px <= TILE_SIZE; px += pixelsPerChunk) {
        if (px < 0) continue;
        ctx.beginPath();
        ctx.moveTo(Math.round(px) + 0.5, 0);
        ctx.lineTo(Math.round(px) + 0.5, TILE_SIZE);
        ctx.stroke();
      }

      // Horizontal lines (Z boundaries)
      for (let py = startPxZ; py <= TILE_SIZE; py += pixelsPerChunk) {
        if (py < 0) continue;
        ctx.beginPath();
        ctx.moveTo(0, Math.round(py) + 0.5);
        ctx.lineTo(TILE_SIZE, Math.round(py) + 0.5);
        ctx.stroke();
      }

      // Region boundaries (32 chunks = 512 blocks) - thicker lines
      const regionSize = 512;
      const pixelsPerRegion = regionSize / scale;

      if (pixelsPerRegion >= 8) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
        ctx.lineWidth = 2;

        const regOffsetX = ((worldX % regionSize) + regionSize) % regionSize;
        const regOffsetZ = ((worldZ % regionSize) + regionSize) % regionSize;
        const regStartPxX = -regOffsetX / scale;
        const regStartPxZ = -regOffsetZ / scale;

        for (let px = regStartPxX; px <= TILE_SIZE; px += pixelsPerRegion) {
          if (px < 0) continue;
          ctx.beginPath();
          ctx.moveTo(Math.round(px) + 0.5, 0);
          ctx.lineTo(Math.round(px) + 0.5, TILE_SIZE);
          ctx.stroke();
        }

        for (let py = regStartPxZ; py <= TILE_SIZE; py += pixelsPerRegion) {
          if (py < 0) continue;
          ctx.beginPath();
          ctx.moveTo(0, Math.round(py) + 0.5);
          ctx.lineTo(TILE_SIZE, Math.round(py) + 0.5);
          ctx.stroke();
        }
      }

      return tile;
    },
  });
}
