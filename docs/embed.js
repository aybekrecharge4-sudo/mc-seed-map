(function() {
  'use strict';

  /* --- Config --- */
  var BASE = 'https://aybekrecharge4-sudo.github.io/mc-seed-map/';
  var WASM_BASE = BASE + 'workers/';
  var LEAFLET_CSS = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
  var LEAFLET_JS = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';

  /* --- DOM check --- */
  var app = document.getElementById('mc-seed-map-app');
  if (!app) {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', arguments.callee);
    }
    return;
  }

  function getEl(id) { return document.getElementById(id); }
  function setStatus(msg) { console.log('[MCSeedMap] ' + msg); var el = getEl('mc-loading-text'); if (el) el.textContent = msg; }
  function setError(msg) { console.error('[MCSeedMap] ' + msg); var el = getEl('mc-loading-text'); if (el) { el.textContent = msg; el.style.color = '#ff6b6b'; } }

  setStatus('Script loaded...');

  /* --- Hide SEO-only content (crawlers see it, users see the interactive tool) --- */
  var seoContent = getEl('mc-seo-content');
  if (seoContent) seoContent.style.display = 'none';

  /* --- iframe fallback --- */
  function switchToIframe(reason) {
    console.warn('[MCSeedMap] Switching to iframe: ' + reason);
    var p = new URLSearchParams(window.location.search);
    var seed = p.get('seed') || '12345';
    var ver = p.get('ver') || '1.21';
    var src = BASE + '?seed=' + encodeURIComponent(seed) + '&ver=' + encodeURIComponent(ver);
    app.innerHTML = '<iframe src="' + src + '" style="width:100%;height:100%;border:none;border-radius:8px;" loading="lazy" sandbox="allow-scripts allow-same-origin"></iframe>';
  }

  /* --- Load CSS --- */
  var cssLink = document.createElement('link');
  cssLink.rel = 'stylesheet';
  cssLink.href = BASE + 'embed.css';
  document.head.appendChild(cssLink);

  /* --- Load Leaflet --- */
  function loadLeaflet(cb) {
    if (typeof L !== 'undefined') { setStatus('Leaflet already present.'); cb(); return; }
    setStatus('Loading map library...');
    var css = document.createElement('link');
    css.rel = 'stylesheet'; css.href = LEAFLET_CSS;
    document.head.appendChild(css);
    var js = document.createElement('script');
    js.src = LEAFLET_JS;
    js.onload = function() { setStatus('Map library loaded.'); cb(); };
    js.onerror = function() { setError('Map library failed.'); switchToIframe('leaflet-blocked'); };
    document.head.appendChild(js);
  }

  /* --- Create worker (fetch api.js, bundle as blob) --- */
  function createWorker() {
    setStatus('Downloading WASM engine...');
    return fetch(WASM_BASE + 'api.js').then(function(resp) {
      if (!resp.ok) throw new Error('api.js HTTP ' + resp.status);
      return resp.text();
    }).then(function(apiCode) {
      setStatus('Building worker...');
      var workerSrc = [
        '/* Emscripten glue */',
        apiCode,
        '',
        '/* Worker */',
        'var Module = null;',
        'function toBigInt(val) { if (typeof val === "bigint") return val; return BigInt(Math.trunc(val)); }',
        '',
        'async function initWasm() {',
        '  Module = await createModule({ locateFile: function(path) { return "' + WASM_BASE + '" + path; } });',
        '  Module._init_colors();',
        '}',
        '',
        'function handleGenerateBiomeImage(data) {',
        '  var ptr = Module._generate_biome_image(toBigInt(data.seed), data.mcVersion, data.dim, data.x, data.z, data.width, data.height, data.scale);',
        '  if (!ptr) return { type: "biomeImage", requestId: data.requestId, error: "Generation failed" };',
        '  var size = data.width * data.height * 4;',
        '  var pixels = new Uint8ClampedArray(Module.HEAPU8.buffer, ptr, size).slice();',
        '  Module._free_memory(ptr);',
        '  return { type: "biomeImage", requestId: data.requestId, pixels: pixels, width: data.width, height: data.height };',
        '}',
        '',
        'function handleFindStructures(data) {',
        '  var count = data.fast ? Module._find_structures_fast(toBigInt(data.seed), data.mcVersion, data.structType, data.regXMin, data.regZMin, data.regXMax, data.regZMax) : Module._find_structures(toBigInt(data.seed), data.mcVersion, data.structType, data.regXMin, data.regZMin, data.regXMax, data.regZMax);',
        '  var positions = [];',
        '  for (var i = 0; i < count; i++) { positions.push({ x: Module._get_structure_x(i), z: Module._get_structure_z(i) }); }',
        '  return { type: "structures", requestId: data.requestId, positions: positions };',
        '}',
        '',
        'function handleFindSpawn(data) {',
        '  return { type: "spawn", requestId: data.requestId, x: Module._get_spawn_x(toBigInt(data.seed), data.mcVersion), z: Module._get_spawn_z(toBigInt(data.seed), data.mcVersion) };',
        '}',
        '',
        'function handleFindStrongholds(data) {',
        '  var found = Module._find_strongholds(toBigInt(data.seed), data.mcVersion, data.count || 3);',
        '  var positions = [];',
        '  for (var i = 0; i < found; i++) { positions.push({ x: Module._get_stronghold_x(i), z: Module._get_stronghold_z(i) }); }',
        '  return { type: "strongholds", requestId: data.requestId, positions: positions };',
        '}',
        '',
        'function handleCheckSlimeBatch(data) {',
        '  var ptr = Module._check_slime_batch(toBigInt(data.seed), data.chunkXMin, data.chunkZMin, data.width, data.height);',
        '  if (!ptr) return { type: "slimeBatch", requestId: data.requestId, error: "Batch failed" };',
        '  var total = data.width * data.height;',
        '  var result = new Uint8Array(Module.HEAPU8.buffer, ptr, total).slice();',
        '  return { type: "slimeBatch", requestId: data.requestId, result: result, width: data.width, height: data.height };',
        '}',
        '',
        'var initPromise = null;',
        'self.onmessage = function(e) {',
        '  var data = e.data;',
        '  if (data.type === "init") {',
        '    if (!initPromise) initPromise = initWasm();',
        '    initPromise.then(function() { self.postMessage({ type: "ready" }); })',
        '    .catch(function(err) { self.postMessage({ type: "error", error: String(err) }); });',
        '    return;',
        '  }',
        '  function run() {',
        '    var result;',
        '    try {',
        '      switch (data.type) {',
        '        case "generateBiomeImage": result = handleGenerateBiomeImage(data); break;',
        '        case "findStructures": result = handleFindStructures(data); break;',
        '        case "findSpawn": result = handleFindSpawn(data); break;',
        '        case "findStrongholds": result = handleFindStrongholds(data); break;',
        '        case "checkSlimeBatch": result = handleCheckSlimeBatch(data); break;',
        '        default: result = { type: "error", error: "Unknown: " + data.type };',
        '      }',
        '    } catch(err) { result = { type: "error", requestId: data.requestId, error: String(err) }; }',
        '    self.postMessage(result);',
        '  }',
        '  if (!Module) { if (!initPromise) initPromise = initWasm(); initPromise.then(run); } else { run(); }',
        '};'
      ].join('\n');

      setStatus('Creating worker...');
      var blob = new Blob([workerSrc], { type: 'application/javascript' });
      return new Worker(URL.createObjectURL(blob));
    });
  }

  /* --- Constants --- */
  var MC_VERSIONS = {'B1.7':1,'B1.8':2,'1.0':3,'1.1':4,'1.2':5,'1.3':6,'1.4':7,'1.5':8,'1.6':9,'1.7':10,'1.8':11,'1.9':12,'1.10':13,'1.11':14,'1.12':15,'1.13':16,'1.14':17,'1.15':18,'1.16.1':19,'1.16':20,'1.17':21,'1.18':22,'1.19.2':23,'1.19':24,'1.20':25,'1.21.1':26,'1.21.3':27,'1.21':28};
  var DV = '1.21';
  var DS = '12345';
  var FEATURES = {
    Spawn_Point:  {dim:0, special:'spawn',      name:'Spawn Point',            color:'#f0c040', icon:'\uD83C\uDF1F', minVersion:1},
    Slime_Chunk:  {dim:0, special:'slime',       name:'Slime Chunk',            color:'#6abf4b', icon:'\uD83D\uDFE9', minVersion:1},
    Stronghold:   {dim:0, special:'stronghold',  name:'Stronghold',             color:'#4a2a6a', icon:'\uD83C\uDFEF', minVersion:3},
    Village:      {dim:0, structId:5,  name:'Village',              color:'#8b6914', icon:'\uD83C\uDFD8\uFE0F', minVersion:3},
    Desert_Pyramid:{dim:0, structId:1, name:'Desert Temple',         color:'#c4a24f', icon:'\uD83C\uDFDC\uFE0F', minVersion:3},
    Jungle_Temple:{dim:0, structId:2,  name:'Jungle Temple',        color:'#3b7a1a', icon:'\uD83C\uDF3F', minVersion:3},
    Swamp_Hut:    {dim:0, structId:3,  name:'Witch Hut',            color:'#4a6741', icon:'\uD83C\uDFDA\uFE0F', minVersion:3},
    Igloo:        {dim:0, structId:4,  name:'Igloo',                color:'#dce8ef', icon:'\uD83E\uDDCA', minVersion:12},
    Ocean_Ruin:   {dim:0, structId:6,  name:'Ocean Ruin',           color:'#2e7d8a', icon:'\uD83C\uDFDB\uFE0F', minVersion:16},
    Shipwreck:    {dim:0, structId:7,  name:'Shipwreck',            color:'#6b4423', icon:'\uD83D\uDEA2', minVersion:16},
    Monument:     {dim:0, structId:8,  name:'Ocean Monument',       color:'#27a8c4', icon:'\uD83D\uDD31', minVersion:11},
    Mansion:      {dim:0, structId:9,  name:'Woodland Mansion',     color:'#5a3921', icon:'\uD83C\uDFF0', minVersion:14},
    Outpost:      {dim:0, structId:10, name:'Pillager Outpost',     color:'#7a7a7a', icon:'\u2694\uFE0F', minVersion:17},
    Ruined_Portal:{dim:0, structId:11, name:'Ruined Portal',        color:'#7b3fa0', icon:'\uD83D\uDFE3', minVersion:20},
    Treasure:     {dim:0, structId:14, name:'Buried Treasure',      color:'#d4a017', icon:'\uD83D\uDCB0', minVersion:16},
    Mineshaft:    {dim:0, structId:15, name:'Mineshaft',            color:'#8b7355', icon:'\u26CF\uFE0F', minVersion:3},
    Desert_Well:  {dim:0, structId:16, name:'Desert Well',          color:'#c4b07b', icon:'\uD83D\uDD73\uFE0F', minVersion:3},
    Geode:        {dim:0, structId:17, name:'Amethyst Geode',       color:'#9b59b6', icon:'\uD83D\uDC8E', minVersion:22},
    Ancient_City: {dim:0, structId:13, name:'Ancient City',         color:'#1a3a4a', icon:'\uD83C\uDFDA\uFE0F', minVersion:23},
    Trail_Ruins:  {dim:0, structId:23, name:'Trail Ruins',          color:'#8b6b4a', icon:'\uD83E\uDDF1', minVersion:25},
    Trial_Chambers:{dim:0, structId:24,name:'Trial Chambers',       color:'#c47b27', icon:'\u2699\uFE0F', minVersion:26},
    Fortress:     {dim:-1, structId:18, name:'Nether Fortress',     color:'#4a1a1a', icon:'\uD83D\uDD25', minVersion:3},
    Bastion:      {dim:-1, structId:19, name:'Bastion Remnant',     color:'#2a2a2a', icon:'\uD83C\uDFF4', minVersion:20},
    Ruined_Portal_N:{dim:-1, structId:12, name:'Ruined Portal (Nether)', color:'#7b3fa0', icon:'\uD83D\uDFE3', minVersion:20},
    End_City:     {dim:1, structId:20, name:'End City',             color:'#dbc86e', icon:'\uD83C\uDFD9\uFE0F', minVersion:12},
    End_Gateway:  {dim:1, structId:21, name:'End Gateway',          color:'#2a0a3a', icon:'\uD83C\uDF00', minVersion:12}
  };
  var DEFAULT_ENABLED = ['Spawn_Point','Village','Desert_Pyramid','Jungle_Temple','Swamp_Hut','Monument','Igloo','Mansion','Outpost','Stronghold','Fortress','Bastion','End_City'];
  var DIMS = {overworld:0, nether:-1, end:1};
  var TS = 256;
  var ZS = {0:64, 1:32, 2:16, 3:8, 4:4, 5:1};
  var ef = {};
  DEFAULT_ENABLED.forEach(function(k) { ef[k] = true; });

  /* --- Biome Layer --- */
  function createBiomeLayer(worker, getState) {
    var pending = new Map();
    var BL = L.GridLayer.extend({
      options: { tileSize: TS, updateWhenZooming: false, updateWhenIdle: true, keepBuffer: 2 },
      createTile: function(coords, done) {
        var canvas = document.createElement('canvas');
        canvas.width = TS; canvas.height = TS;
        var ctx = canvas.getContext('2d');
        ctx.fillStyle = '#1a1a2e'; ctx.fillRect(0, 0, TS, TS);
        var st = getState();
        if (!st) { done(null, canvas); return canvas; }
        var bpp = ZS[coords.z] || 16;
        var bpt = TS * bpp;
        var wx = coords.x * bpt, wz = coords.y * bpt;
        var cs;
        if (bpp >= 64) cs = 256;
        else if (bpp >= 16) cs = 64;
        else if (bpp >= 4) cs = 16;
        else cs = 4;
        var gw = Math.ceil(bpt / cs), gh = gw;
        var gx = Math.floor(wx / cs), gz = Math.floor(wz / cs);
        var rid = 't_' + coords.z + '_' + coords.x + '_' + coords.y + '_' + st.seed + '_' + st.mcVersion + '_' + st.dimension;
        if (pending.has(rid)) worker.removeEventListener('message', pending.get(rid));
        var handler = function(e) {
          var m = e.data;
          if (m.type !== 'biomeImage' || m.requestId !== rid) return;
          worker.removeEventListener('message', handler);
          pending.delete(rid);
          if (m.error) { done(new Error(m.error), canvas); return; }
          try {
            var imgData = new ImageData(new Uint8ClampedArray(m.pixels), m.width, m.height);
            var tc = document.createElement('canvas');
            tc.width = m.width; tc.height = m.height;
            tc.getContext('2d').putImageData(imgData, 0, 0);
            ctx.imageSmoothingEnabled = false;
            ctx.clearRect(0, 0, TS, TS);
            ctx.drawImage(tc, 0, 0, TS, TS);
          } catch(x) {}
          done(null, canvas);
        };
        pending.set(rid, handler);
        worker.addEventListener('message', handler);
        worker.postMessage({ type: 'generateBiomeImage', seed: st.seed, mcVersion: st.mcVersion, dim: st.dimension, x: gx, z: gz, width: gw, height: gh, scale: cs, requestId: rid });
        return canvas;
      }
    });
    return new BL();
  }

  /* --- Structure Layer --- */
  function createStructureLayer(worker, map, getState) {
    var lg = L.layerGroup(), markers = [], debounce = null, activeReqs = new Set(), slimeLayer = null, cache = new Map();

    function clearMarkers() { markers.forEach(function(m) { lg.removeLayer(m); }); markers = []; }
    function toLatLng(x, z) { return L.latLng(-z, x); }

    function makeIcon(key) {
      var f = FEATURES[key]; if (!f) return null;
      var sz = key === 'Spawn_Point' ? 28 : 24;
      var extra = key === 'Spawn_Point' ? ' mc-sp' : '';
      return L.divIcon({
        className: 'mc-sm',
        html: '<div class="mc-si' + extra + '" style="background:' + f.color + '" title="' + f.name + '"><span class="mc-se">' + f.icon + '</span></div>',
        iconSize: [sz, sz], iconAnchor: [sz/2, sz/2], popupAnchor: [0, -sz/2 - 2]
      });
    }

    function update() {
      var st = getState(); if (!st) return;
      var z = map.getZoom(), b = map.getBounds();
      var x1 = Math.floor(b.getWest()), x2 = Math.ceil(b.getEast());
      var z1 = Math.floor(-b.getNorth()), z2 = Math.ceil(-b.getSouth());
      clearMarkers(); activeReqs.clear(); updateSlime(st);
      var dim = st.dimension;
      var structs = Object.keys(FEATURES).filter(function(k) {
        var f = FEATURES[k];
        return f.dim === dim && ef[k] && f.minVersion <= st.mcVersion && !f.special;
      });
      var rs = 512;
      var rx1 = Math.floor(x1/rs)-1, rx2 = Math.ceil(x2/rs)+1;
      var rz1 = Math.floor(z1/rs)-1, rz2 = Math.ceil(z2/rs)+1;
      if ((rx2-rx1+1)*(rz2-rz1+1) > 400) return;

      structs.forEach(function(k) {
        var ft = FEATURES[k];
        var ck = k + '_' + st.seed + '_' + st.mcVersion + '_' + rx1 + '_' + rz1 + '_' + rx2 + '_' + rz2;
        if (cache.has(ck)) {
          var ps = cache.get(ck), ic = makeIcon(k);
          ps.forEach(function(p) {
            var m = L.marker(toLatLng(p.x, p.z), {icon: ic}).bindPopup('<b>' + ft.name + '</b><br>X: ' + p.x + ', Z: ' + p.z);
            lg.addLayer(m); markers.push(m);
          });
          return;
        }
        var rid = 's_' + ck; activeReqs.add(rid);
        var h = function(e) {
          var msg = e.data;
          if (msg.type !== 'structures' || msg.requestId !== rid || !activeReqs.has(rid)) return;
          worker.removeEventListener('message', h);
          if (cache.size >= 200) cache.delete(cache.keys().next().value);
          cache.set(ck, msg.positions);
          var ic = makeIcon(k);
          msg.positions.forEach(function(p) {
            var m = L.marker(toLatLng(p.x, p.z), {icon: ic}).bindPopup('<b>' + ft.name + '</b><br>X: ' + p.x + ', Z: ' + p.z);
            lg.addLayer(m); markers.push(m);
          });
        };
        worker.addEventListener('message', h);
        worker.postMessage({ type: 'findStructures', seed: st.seed, mcVersion: st.mcVersion, structType: ft.structId, regXMin: rx1, regZMin: rz1, regXMax: rx2, regZMax: rz2, fast: z < 3, requestId: rid });
      });

      if (dim === 0) {
        if (ef.Spawn_Point) findSpawn(st);
        if (ef.Stronghold) findStrongholds(st);
      }
    }

    function findSpawn(st) {
      var ck = 'sp_' + st.seed + '_' + st.mcVersion;
      if (cache.has(ck)) {
        var p = cache.get(ck), ic = makeIcon('Spawn_Point');
        var m = L.marker(toLatLng(p.x, p.z), {icon: ic}).bindPopup('<b>World Spawn</b><br>X: ' + p.x + ', Z: ' + p.z);
        lg.addLayer(m); markers.push(m); return;
      }
      var h = function(e) {
        var msg = e.data;
        if (msg.type !== 'spawn' || msg.requestId !== ck) return;
        worker.removeEventListener('message', h);
        cache.set(ck, {x: msg.x, z: msg.z});
        var ic = makeIcon('Spawn_Point');
        var m = L.marker(toLatLng(msg.x, msg.z), {icon: ic}).bindPopup('<b>World Spawn</b><br>X: ' + msg.x + ', Z: ' + msg.z);
        lg.addLayer(m); markers.push(m);
      };
      worker.addEventListener('message', h);
      worker.postMessage({ type: 'findSpawn', seed: st.seed, mcVersion: st.mcVersion, requestId: ck });
    }

    function findStrongholds(st) {
      var ck = 'sh_' + st.seed + '_' + st.mcVersion;
      if (cache.has(ck)) {
        var ps = cache.get(ck), ic = makeIcon('Stronghold');
        ps.forEach(function(p) {
          var m = L.marker(toLatLng(p.x, p.z), {icon: ic}).bindPopup('<b>Stronghold</b><br>X: ' + p.x + ', Z: ' + p.z);
          lg.addLayer(m); markers.push(m);
        });
        return;
      }
      var h = function(e) {
        var msg = e.data;
        if (msg.type !== 'strongholds' || msg.requestId !== ck) return;
        worker.removeEventListener('message', h);
        cache.set(ck, msg.positions);
        var ic = makeIcon('Stronghold');
        msg.positions.forEach(function(p) {
          var m = L.marker(toLatLng(p.x, p.z), {icon: ic}).bindPopup('<b>Stronghold</b><br>X: ' + p.x + ', Z: ' + p.z);
          lg.addLayer(m); markers.push(m);
        });
      };
      worker.addEventListener('message', h);
      worker.postMessage({ type: 'findStrongholds', seed: st.seed, mcVersion: st.mcVersion, count: 128, requestId: ck });
    }

    function updateSlime(st) {
      if (slimeLayer) { map.removeLayer(slimeLayer); slimeLayer = null; }
      if (!ef.Slime_Chunk || st.dimension !== 0 || map.getZoom() < 2) return;
      slimeLayer = L.gridLayer({ tileSize: TS, updateWhenZooming: false, updateWhenIdle: true });
      slimeLayer.createTile = function(c, done) {
        var t = document.createElement('canvas'); t.width = TS; t.height = TS;
        var ctx = t.getContext('2d');
        var bpp = ZS[c.z] || 16, bpt = TS * bpp;
        var wx = c.x * bpt, wz = c.y * bpt;
        var cx = Math.floor(wx / 16), cz = Math.floor(wz / 16);
        var cw = Math.ceil(bpt / 16), ch = cw;
        var rid = 'sb_' + st.seed + '_' + cx + '_' + cz + '_' + cw + '_' + ch;
        var h = function(e) {
          var msg = e.data;
          if (msg.type !== 'slimeBatch' || msg.requestId !== rid) return;
          worker.removeEventListener('message', h);
          if (msg.error) { done(null, t); return; }
          var ppc = 16 / bpp;
          ctx.fillStyle = 'rgba(106,191,75,0.35)';
          for (var i = 0; i < msg.result.length; i++) {
            if (msg.result[i]) {
              ctx.fillRect((i % msg.width) * ppc, Math.floor(i / msg.width) * ppc, ppc, ppc);
            }
          }
          if (ppc >= 4) {
            ctx.strokeStyle = 'rgba(106,191,75,0.25)'; ctx.lineWidth = 0.5;
            for (var j = 0; j < msg.result.length; j++) {
              if (msg.result[j]) {
                ctx.strokeRect((j % msg.width) * ppc, Math.floor(j / msg.width) * ppc, ppc, ppc);
              }
            }
          }
          done(null, t);
        };
        worker.addEventListener('message', h);
        worker.postMessage({ type: 'checkSlimeBatch', seed: st.seed, chunkXMin: cx, chunkZMin: cz, width: cw, height: ch, requestId: rid });
        return t;
      };
      slimeLayer.addTo(map);
    }

    function scheduleUpdate() {
      if (debounce) clearTimeout(debounce);
      debounce = setTimeout(update, 300);
    }

    return { layer: lg, update: update, scheduleUpdate: scheduleUpdate };
  }

  /* --- Grid Layer --- */
  function createGridLayer() {
    return L.GridLayer.extend({
      options: { tileSize: TS, opacity: 0.3, zIndex: 10 },
      createTile: function(c) {
        var t = document.createElement('canvas'); t.width = TS; t.height = TS;
        var ctx = t.getContext('2d');
        var sc = ZS[c.z] || 16;
        if (sc > 16) return t;
        var bpt = TS * sc, ppc = 16 / sc;
        if (ppc < 4) return t;
        ctx.strokeStyle = 'rgba(255,255,255,0.15)'; ctx.lineWidth = 1;
        var wx = c.x * bpt, wz = c.y * bpt;
        var ox = ((wx % 16) + 16) % 16, oz = ((wz % 16) + 16) % 16;
        for (var px = -ox/sc; px <= TS; px += ppc) {
          if (px < 0) continue;
          ctx.beginPath(); ctx.moveTo(Math.round(px)+0.5, 0); ctx.lineTo(Math.round(px)+0.5, TS); ctx.stroke();
        }
        for (var py = -oz/sc; py <= TS; py += ppc) {
          if (py < 0) continue;
          ctx.beginPath(); ctx.moveTo(0, Math.round(py)+0.5); ctx.lineTo(TS, Math.round(py)+0.5); ctx.stroke();
        }
        var ppr = 512 / sc;
        if (ppr >= 8) {
          ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 2;
          var rox = ((wx % 512) + 512) % 512, roz = ((wz % 512) + 512) % 512;
          for (var rpx = -rox/sc; rpx <= TS; rpx += ppr) {
            if (rpx < 0) continue;
            ctx.beginPath(); ctx.moveTo(Math.round(rpx)+0.5, 0); ctx.lineTo(Math.round(rpx)+0.5, TS); ctx.stroke();
          }
          for (var rpy = -roz/sc; rpy <= TS; rpy += ppr) {
            if (rpy < 0) continue;
            ctx.beginPath(); ctx.moveTo(0, Math.round(rpy)+0.5); ctx.lineTo(TS, Math.round(rpy)+0.5); ctx.stroke();
          }
        }
        return t;
      }
    });
  }

  /* --- Controls --- */
  function setupControls(map, onStateChange) {
    var ct = getEl('mc-controls');

    function buildButtons(dim) {
      return Object.keys(FEATURES).filter(function(k) { return FEATURES[k].dim === dim; }).map(function(k) {
        var f = FEATURES[k], active = ef[k];
        return '<button class="mc-fb' + (active ? ' mc-active' : '') + '" data-feature="' + k + '" style="--mc-fc:' + f.color + ';" title="' + f.name + '"><span class="mc-fd" style="background:' + f.color + ';"></span><span class="mc-fi">' + f.icon + '</span><span class="mc-fl">' + f.name + '</span></button>';
      }).join('');
    }

    ct.innerHTML = '<div class="mc-controls-header"><h2>MC Seed Map</h2><button id="mc-toggle" class="mc-btn-i" title="Collapse">\u25BC</button></div>' +
      '<div class="mc-controls-body">' +
      '<div class="mc-cg"><label for="mc-seed">Seed</label><div class="mc-ir"><input type="text" id="mc-seed" placeholder="Enter seed" value="" /><button id="mc-go" class="mc-btn-p">Go</button></div></div>' +
      '<div class="mc-cg"><label for="mc-ver">Version</label><select id="mc-ver"></select></div>' +
      '<div class="mc-cg"><label for="mc-dim">Dimension</label><select id="mc-dim"><option value="overworld" selected>Overworld</option><option value="nether">Nether</option><option value="end">The End</option></select></div>' +
      '<div class="mc-cg"><label>Layers</label><div class="mc-lt"><label class="mc-tl"><input type="checkbox" id="mc-lb" checked /> Biomes</label><label class="mc-tl"><input type="checkbox" id="mc-lg" /> Chunk Grid</label></div></div>' +
      '<div class="mc-cg"><div class="mc-fh"><label>Features</label><div class="mc-fa"><button id="mc-sa" class="mc-bl">Select all</button><span class="mc-fs">|</span><button id="mc-da" class="mc-bl">Deselect all</button></div></div><div id="mc-zw" class="mc-zw" style="display:none;">Zoom in to show all selected features</div><div id="mc-fgrid" class="mc-fg">' + buildButtons(0) + '</div></div>' +
      '<div class="mc-cg"><label>Go To</label><div class="mc-ir mc-cr"><input type="number" id="mc-gx" placeholder="X" /><input type="number" id="mc-gz" placeholder="Z" /><button id="mc-gbtn" class="mc-btn-s">Go</button></div></div>' +
      '<div class="mc-cg mc-cd"><span id="mc-mc">X: 0, Z: 0</span><span id="mc-cc">Chunk: 0, 0</span></div>' +
      '</div>';

    var verSelect = getEl('mc-ver');
    Object.keys(MC_VERSIONS).reverse().forEach(function(v) {
      var o = document.createElement('option');
      o.value = v; o.textContent = 'Java ' + v;
      if (v === DV) o.selected = true;
      verSelect.appendChild(o);
    });

    var params = new URLSearchParams(window.location.search);
    getEl('mc-seed').value = params.get('seed') || DS;
    verSelect.value = params.get('ver') || DV;
    getEl('mc-dim').value = params.get('dim') || 'overworld';
    var ux = parseFloat(params.get('x')) || 0;
    var uz = parseFloat(params.get('z')) || 0;
    var uzoom = parseInt(params.get('zoom')) || 2;
    map.setView([-uz, ux], uzoom);

    function refreshButtons(dimStr) {
      getEl('mc-fgrid').innerHTML = buildButtons(DIMS[dimStr] || 0);
      attachButtonListeners();
    }
    if ((params.get('dim') || 'overworld') !== 'overworld') refreshButtons(params.get('dim'));

    function getState() {
      var seedStr = getEl('mc-seed').value.trim() || DS;
      var seedNum;
      if (/^-?\d+$/.test(seedStr)) {
        seedNum = parseInt(seedStr, 10);
      } else {
        var hash = 0;
        for (var i = 0; i < seedStr.length; i++) {
          hash = (hash * 32) - hash + seedStr.charCodeAt(i) | 0;
        }
        seedNum = hash;
      }
      var vv = verSelect.value;
      var dd = getEl('mc-dim').value;
      return { seed: seedNum, seedStr: seedStr, mcVersion: MC_VERSIONS[vv] || MC_VERSIONS[DV], versionStr: vv, dimension: DIMS[dd] || 0, dimensionStr: dd };
    }

    function toggleFeature(k) {
      ef[k] = !ef[k];
      var btn = document.querySelector('.mc-fb[data-feature="' + k + '"]');
      if (btn) btn.classList.toggle('mc-active', !!ef[k]);
      document.dispatchEvent(new CustomEvent('mcFeatChanged'));
    }

    function attachButtonListeners() {
      document.querySelectorAll('.mc-fb').forEach(function(b) {
        b.addEventListener('click', function() { toggleFeature(b.dataset.feature); });
      });
    }
    attachButtonListeners();

    getEl('mc-sa').addEventListener('click', function() {
      var d = getEl('mc-dim').value, dm = DIMS[d] || 0;
      Object.keys(FEATURES).forEach(function(k) { if (FEATURES[k].dim === dm) ef[k] = true; });
      refreshButtons(d);
      document.dispatchEvent(new CustomEvent('mcFeatChanged'));
    });
    getEl('mc-da').addEventListener('click', function() {
      var d = getEl('mc-dim').value, dm = DIMS[d] || 0;
      Object.keys(FEATURES).forEach(function(k) { if (FEATURES[k].dim === dm) ef[k] = false; });
      refreshButtons(d);
      document.dispatchEvent(new CustomEvent('mcFeatChanged'));
    });

    var triggerChange = function() { onStateChange(getState()); };
    getEl('mc-go').addEventListener('click', triggerChange);
    getEl('mc-seed').addEventListener('keydown', function(e) { if (e.key === 'Enter') triggerChange(); });
    verSelect.addEventListener('change', triggerChange);
    getEl('mc-dim').addEventListener('change', function(e) { refreshButtons(e.target.value); triggerChange(); });

    getEl('mc-lb').addEventListener('change', function(e) {
      document.dispatchEvent(new CustomEvent('mcLayerToggle', { detail: { layer: 'biomes', visible: e.target.checked } }));
    });
    getEl('mc-lg').addEventListener('change', function(e) {
      document.dispatchEvent(new CustomEvent('mcLayerToggle', { detail: { layer: 'grid', visible: e.target.checked } }));
    });
    getEl('mc-gbtn').addEventListener('click', function() {
      map.panTo([-(parseInt(getEl('mc-gz').value) || 0), parseInt(getEl('mc-gx').value) || 0]);
    });
    getEl('mc-toggle').addEventListener('click', function() {
      var body = ct.querySelector('.mc-controls-body');
      body.classList.toggle('mc-collapsed');
      getEl('mc-toggle').textContent = body.classList.contains('mc-collapsed') ? '\u25B6' : '\u25BC';
    });
    map.on('mousemove', function(e) {
      var x = Math.round(e.latlng.lng), z = Math.round(-e.latlng.lat);
      getEl('mc-mc').textContent = 'X: ' + x + ', Z: ' + z;
      getEl('mc-cc').textContent = 'Chunk: ' + Math.floor(x/16) + ', ' + Math.floor(z/16);
    });

    function updateZoomWarning() {
      var w = getEl('mc-zw');
      var any = Object.keys(ef).some(function(k) { return ef[k] && FEATURES[k] && FEATURES[k].structId !== undefined; });
      w.style.display = (any && map.getZoom() < 1) ? 'block' : 'none';
    }
    map.on('moveend', updateZoomWarning);
    map.on('zoomend', updateZoomWarning);

    return { getState: getState };
  }

  /* --- Boot --- */
  loadLeaflet(function() {
    try {
      setStatus('Setting up map...');
      var curState = null;

      var theMap = L.map('mc-map', {
        crs: L.CRS.Simple, minZoom: 0, maxZoom: 5, zoom: 2, center: [0, 0],
        zoomControl: true, attributionControl: true, preferCanvas: true
      });
      theMap.attributionControl.setPrefix('<a href="https://github.com/Cubitect/cubiomes" target="_blank">cubiomes</a> | <a href="https://leafletjs.com" target="_blank">Leaflet</a>');

      setStatus('Loading WASM engine...');

      var loadTimeout = setTimeout(function() {
        setError('Loading timed out.');
        switchToIframe('timeout');
      }, 15000);

      createWorker().then(function(worker) {
        setStatus('Initializing WASM...');
        var getState = function() { return curState; };
        var biomeLayer = createBiomeLayer(worker, getState);
        var structMgr = createStructureLayer(worker, theMap, getState);
        var GC = createGridLayer(), gridLayer = new GC();
        biomeLayer.addTo(theMap);
        structMgr.layer.addTo(theMap);

        var controls = setupControls(theMap, function(ns) {
          curState = ns;
          biomeLayer.redraw();
          structMgr.update();
        });

        document.addEventListener('mcLayerToggle', function(e) {
          if (e.detail.layer === 'biomes') { if (e.detail.visible) biomeLayer.addTo(theMap); else theMap.removeLayer(biomeLayer); }
          if (e.detail.layer === 'grid') { if (e.detail.visible) gridLayer.addTo(theMap); else theMap.removeLayer(gridLayer); }
        });
        document.addEventListener('mcFeatChanged', function() { if (curState) structMgr.update(); });
        theMap.on('moveend', function() { if (curState) structMgr.scheduleUpdate(); });

        worker.addEventListener('message', function onReady(e) {
          if (e.data.type === 'ready') {
            clearTimeout(loadTimeout);
            worker.removeEventListener('message', onReady);
            setStatus('Ready!');
            var overlay = getEl('mc-loading-overlay');
            if (overlay) {
              overlay.classList.add('mc-hidden');
              setTimeout(function() { overlay.style.display = 'none'; }, 600);
            }
            curState = controls.getState();
            biomeLayer.redraw();
            structMgr.update();
          } else if (e.data.type === 'error') {
            clearTimeout(loadTimeout);
            worker.removeEventListener('message', onReady);
            setError('Engine error: ' + e.data.error);
            switchToIframe('wasm-error');
          }
        });
        worker.postMessage({ type: 'init' });
      })['catch'](function(err) {
        clearTimeout(loadTimeout);
        setError('Worker failed: ' + err.message);
        switchToIframe(err.message);
      });

    } catch(ex) {
      setError('Init error: ' + ex.message);
      console.error('[MCSeedMap]', ex);
      switchToIframe('init-exception');
    }
  });

})();
