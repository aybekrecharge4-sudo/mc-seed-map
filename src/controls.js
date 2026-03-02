import { MC_VERSIONS, DEFAULT_VERSION, DEFAULT_SEED, DIMENSIONS, FEATURES, DEFAULT_ENABLED_FEATURES } from './constants.js';

// Track which features are enabled
const enabledFeatures = new Set(DEFAULT_ENABLED_FEATURES);

export function getEnabledFeatures() {
  return enabledFeatures;
}

export function createControls(map, onStateChange) {
  const container = document.getElementById('controls');

  // Build feature buttons HTML grouped by current dimension
  function buildFeatureButtons(dim) {
    const entries = Object.entries(FEATURES).filter(([, f]) => f.dim === dim);
    return entries.map(([key, f]) => {
      const active = enabledFeatures.has(key);
      return `<button class="feature-btn${active ? ' active' : ''}" data-feature="${key}"
        style="--feat-color:${f.color};"
        title="${f.name}">
        <span class="feature-dot" style="background:${f.color};"></span>
        <span class="feature-btn-icon">${f.icon}</span>
        <span class="feature-btn-label">${f.name}</span>
      </button>`;
    }).join('');
  }

  container.innerHTML = `
    <div class="controls-header">
      <h2>MC Seed Map</h2>
      <button id="toggle-controls" class="btn-icon" title="Collapse">▼</button>
    </div>
    <div class="controls-body">
      <div class="control-group">
        <label for="seed-input">Seed</label>
        <div class="input-row">
          <input type="text" id="seed-input" placeholder="Enter seed..." value="" />
          <button id="seed-go" class="btn-primary">Go</button>
        </div>
      </div>

      <div class="control-group">
        <label for="version-select">Version</label>
        <select id="version-select"></select>
      </div>

      <div class="control-group">
        <label for="dimension-select">Dimension</label>
        <select id="dimension-select">
          <option value="overworld" selected>Overworld</option>
          <option value="nether">Nether</option>
          <option value="end">The End</option>
        </select>
      </div>

      <div class="control-group">
        <label>Layers</label>
        <div class="layer-toggles">
          <label class="toggle-label">
            <input type="checkbox" id="layer-biomes" checked /> Biomes
          </label>
          <label class="toggle-label">
            <input type="checkbox" id="layer-grid" /> Chunk Grid
          </label>
        </div>
      </div>

      <div class="control-group">
        <div class="features-header">
          <label>Features</label>
          <div class="features-actions">
            <button id="features-select-all" class="btn-link">Select all</button>
            <span class="features-sep">|</span>
            <button id="features-deselect-all" class="btn-link">Deselect all</button>
          </div>
        </div>
        <div id="zoom-warning" class="zoom-warning" style="display:none;">
          Zoom in to show all selected features
        </div>
        <div id="features-grid" class="features-grid">
          ${buildFeatureButtons(0)}
        </div>
      </div>

      <div class="control-group">
        <label>Go To</label>
        <div class="input-row coords-row">
          <input type="number" id="goto-x" placeholder="X" />
          <input type="number" id="goto-z" placeholder="Z" />
          <button id="goto-btn" class="btn-small">Go</button>
        </div>
      </div>

      <div class="control-group coords-display">
        <span id="mouse-coords">X: 0, Z: 0</span>
        <span id="chunk-coords">Chunk: 0, 0</span>
      </div>
    </div>
  `;

  // Populate version dropdown
  const versionSelect = document.getElementById('version-select');
  const versions = Object.keys(MC_VERSIONS).reverse();
  versions.forEach(v => {
    const opt = document.createElement('option');
    opt.value = v;
    opt.textContent = `Java ${v}`;
    if (v === DEFAULT_VERSION) opt.selected = true;
    versionSelect.appendChild(opt);
  });

  // Read state from URL
  const params = new URLSearchParams(window.location.search);
  const urlSeed = params.get('seed') || DEFAULT_SEED;
  const urlVersion = params.get('ver') || DEFAULT_VERSION;
  const urlDim = params.get('dim') || 'overworld';
  const urlX = parseFloat(params.get('x')) || 0;
  const urlZ = parseFloat(params.get('z')) || 0;
  const urlZoom = parseInt(params.get('zoom')) || 2;

  document.getElementById('seed-input').value = urlSeed;
  versionSelect.value = urlVersion;
  document.getElementById('dimension-select').value = urlDim;

  // Set initial map position
  map.setView([-urlZ, urlX], urlZoom);

  // Rebuild feature buttons for the given dimension
  function refreshFeatureButtons(dimStr) {
    const dim = DIMENSIONS[dimStr] ?? 0;
    const grid = document.getElementById('features-grid');
    grid.innerHTML = buildFeatureButtons(dim);
    attachFeatureListeners();
    updateZoomWarning();
  }

  // Initial render for URL dimension
  if (urlDim !== 'overworld') {
    refreshFeatureButtons(urlDim);
  }

  function getState() {
    const seedStr = document.getElementById('seed-input').value.trim() || DEFAULT_SEED;
    const versionStr = versionSelect.value;
    const dimStr = document.getElementById('dimension-select').value;

    let seed;
    if (/^-?\d+$/.test(seedStr)) {
      seed = parseInt(seedStr, 10);
    } else {
      let hash = 0;
      for (let i = 0; i < seedStr.length; i++) {
        hash = ((hash << 5) - hash + seedStr.charCodeAt(i)) | 0;
      }
      seed = hash;
    }

    return {
      seed,
      seedStr,
      mcVersion: MC_VERSIONS[versionStr] || MC_VERSIONS[DEFAULT_VERSION],
      versionStr,
      dimension: DIMENSIONS[dimStr] || 0,
      dimensionStr: dimStr,
    };
  }

  function updateURL() {
    const state = getState();
    const center = map.getCenter();
    const params = new URLSearchParams();
    params.set('seed', state.seedStr);
    params.set('ver', state.versionStr);
    params.set('dim', state.dimensionStr);
    params.set('x', Math.round(center.lng));
    params.set('z', Math.round(-center.lat));
    params.set('zoom', map.getZoom());

    const newURL = `${window.location.pathname}?${params.toString()}`;
    window.history.replaceState(null, '', newURL);
  }

  // ── Feature toggle logic ──────────────────────────────
  function toggleFeature(key) {
    if (enabledFeatures.has(key)) {
      enabledFeatures.delete(key);
    } else {
      enabledFeatures.add(key);
    }
    const btn = document.querySelector(`.feature-btn[data-feature="${key}"]`);
    if (btn) {
      btn.classList.toggle('active', enabledFeatures.has(key));
    }
    document.dispatchEvent(new CustomEvent('featuresChanged', { detail: { enabled: new Set(enabledFeatures) } }));
  }

  function attachFeatureListeners() {
    document.querySelectorAll('.feature-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        toggleFeature(btn.dataset.feature);
      });
    });
  }
  attachFeatureListeners();

  // Select all / Deselect all
  document.getElementById('features-select-all').addEventListener('click', () => {
    const dimStr = document.getElementById('dimension-select').value;
    const dim = DIMENSIONS[dimStr] ?? 0;
    Object.entries(FEATURES).forEach(([key, f]) => {
      if (f.dim === dim) enabledFeatures.add(key);
    });
    refreshFeatureButtons(dimStr);
    document.dispatchEvent(new CustomEvent('featuresChanged', { detail: { enabled: new Set(enabledFeatures) } }));
  });

  document.getElementById('features-deselect-all').addEventListener('click', () => {
    const dimStr = document.getElementById('dimension-select').value;
    const dim = DIMENSIONS[dimStr] ?? 0;
    Object.entries(FEATURES).forEach(([key, f]) => {
      if (f.dim === dim) enabledFeatures.delete(key);
    });
    refreshFeatureButtons(dimStr);
    document.dispatchEvent(new CustomEvent('featuresChanged', { detail: { enabled: new Set(enabledFeatures) } }));
  });

  // Zoom warning
  function updateZoomWarning() {
    const warning = document.getElementById('zoom-warning');
    const zoom = map.getZoom();
    const anyEnabled = [...enabledFeatures].some(k => {
      const f = FEATURES[k];
      return f && f.structId !== undefined;
    });
    // Show warning when zoomed out too far to display structures
    if (anyEnabled && zoom < 1) {
      warning.style.display = 'block';
    } else {
      warning.style.display = 'none';
    }
  }

  // ── Event listeners ────────────────────────────────────
  const triggerChange = () => {
    onStateChange(getState());
    updateURL();
  };

  document.getElementById('seed-go').addEventListener('click', triggerChange);
  document.getElementById('seed-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') triggerChange();
  });
  versionSelect.addEventListener('change', triggerChange);
  document.getElementById('dimension-select').addEventListener('change', (e) => {
    refreshFeatureButtons(e.target.value);
    triggerChange();
  });

  // Layer toggles (biomes + grid only — structures controlled per-feature now)
  document.getElementById('layer-biomes').addEventListener('change', (e) => {
    document.dispatchEvent(new CustomEvent('layerToggle', { detail: { layer: 'biomes', visible: e.target.checked } }));
  });
  document.getElementById('layer-grid').addEventListener('change', (e) => {
    document.dispatchEvent(new CustomEvent('layerToggle', { detail: { layer: 'grid', visible: e.target.checked } }));
  });

  // Go To coordinates
  document.getElementById('goto-btn').addEventListener('click', () => {
    const x = parseInt(document.getElementById('goto-x').value) || 0;
    const z = parseInt(document.getElementById('goto-z').value) || 0;
    map.panTo([-z, x]);
  });

  // Toggle controls collapse
  document.getElementById('toggle-controls').addEventListener('click', () => {
    const body = container.querySelector('.controls-body');
    const btn = document.getElementById('toggle-controls');
    body.classList.toggle('collapsed');
    btn.textContent = body.classList.contains('collapsed') ? '▶' : '▼';
  });

  // Mouse coordinate display
  map.on('mousemove', (e) => {
    const x = Math.round(e.latlng.lng);
    const z = Math.round(-e.latlng.lat);
    document.getElementById('mouse-coords').textContent = `X: ${x}, Z: ${z}`;
    document.getElementById('chunk-coords').textContent = `Chunk: ${Math.floor(x / 16)}, ${Math.floor(z / 16)}`;
  });

  // Update URL + zoom warning on map move
  map.on('moveend', () => {
    updateURL();
    updateZoomWarning();
  });
  map.on('zoomend', updateZoomWarning);

  return { getState, updateURL };
}
