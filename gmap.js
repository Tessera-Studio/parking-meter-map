/* Google マップ（ネイティブ・iPhone）の試作（docs/google-maps.md）
   config.js に googleMapsKey（iOS 用の API キー）があり、iPhone のアプリで開いたときだけ使う。
   それ以外（ブラウザ・Android・キーなし）は、これまでの地図（Leaflet＋MapLibre）のまま。
   app.js からは Leaflet の地図と同じ形（getZoom・setView・flyToBounds・on など）で使えるようにし、
   線・Pマーク・行き先・車の印を描くところだけを、ここの関数（drawZones・setDest・setCar）に置き換える。
   ネイティブの地図は、見えている範囲（上の部品・カード・詳細に隠れていないところ）を padding にするので、
   カメラの中心がそのまま「見えている範囲のまん中」になる（app.js の offset() は 0）。 */
(function () {
  const CFG = window.PMM_CONFIG || {};
  const cap = window.Capacitor;
  const G = {
    on: !!(CFG.googleMapsKey && window.CapGoogleMap && cap && cap.getPlatform && cap.getPlatform() === 'ios'),
  };
  window.GMap = G;
  if (!G.on) return;

  const CRS = L.CRS.EPSG3857;
  // 印の画像（tools/map-icons/make.mjs で作る）。大きさ・基準点は pt
  const ICON = {
    p: a => ({ iconUrl: `img/map/p-${a}.png`, iconSize: { width: 22, height: 22 }, iconAnchor: { x: 11, y: 11 } }),
    sel: a => ({ iconUrl: `img/map/psel-${a}.png`, iconSize: { width: 40, height: 46 }, iconAnchor: { x: 20, y: 44 } }),
    dest: { iconUrl: 'img/map/dest.png', iconSize: { width: 38, height: 38 }, iconAnchor: { x: 19, y: 19 } },
    car: { iconUrl: 'img/map/car.png', iconSize: { width: 42, height: 46 }, iconAnchor: { x: 21, y: 44 } },
  };
  // 地図の配色：区間の線とPマークが目立つよう、お店・施設のアイコンを消し、道路の黄色・橙をやめる
  const STYLES = [
    { featureType: 'poi', elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
    { featureType: 'poi.business', stylers: [{ visibility: 'off' }] },
    { featureType: 'road', elementType: 'geometry.fill', stylers: [{ color: '#ffffff' }] },
    { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#dcdcd8' }] },
    { featureType: 'road.highway', elementType: 'geometry.fill', stylers: [{ color: '#f1f0ec' }] },
    { featureType: 'road', elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
    { featureType: 'landscape', elementType: 'geometry', stylers: [{ color: '#f2f1ee' }] },
  ];

  let native = null, ready = null;
  // ネイティブへの呼び出しは、地図ができてから順番に（前の呼び出しが終わってから次へ）
  let chain = Promise.resolve();
  const run = fn => (chain = chain.then(() => ready).then(() => fn(native)).catch(e => console.warn('GMap', e)));

  /* ---------- Leaflet の地図と同じ形の入れ物 ---------- */
  G.create = function (el, center, zoom, opt) {
    document.body.classList.add('gmap');
    el.hidden = false;
    const ev = { dragstart: [], moveend: [] };
    const fire = k => ev[k].forEach(f => f());
    const W = () => window.innerWidth, H = () => window.innerHeight;
    const cam = { c: L.latLng(center), z: zoom };
    let padKey = '';

    const m = {
      on(k, f) { (ev[k] = ev[k] || []).push(f); return m; },
      getZoom: () => cam.z,
      getCenter: () => cam.c,
      project: (ll, z = cam.z) => CRS.latLngToPoint(L.latLng(ll), z),
      unproject: (p, z = cam.z) => CRS.pointToLatLng(L.point(p), z),
      // 画面の座標：カメラの中心は、見えている範囲のまん中にある
      latLngToContainerPoint(ll) {
        const r = opt.region();
        return m.project(ll).subtract(m.project(cam.c)).add(L.point((r.l + r.r) / 2, (r.t + r.b) / 2));
      },
      containerPointToLatLng(p) {
        const r = opt.region();
        return m.unproject(m.project(cam.c).add(L.point(p)).subtract(L.point((r.l + r.r) / 2, (r.t + r.b) / 2)));
      },
      getBounds: () => L.latLngBounds(m.containerPointToLatLng([0, H()]), m.containerPointToLatLng([W(), 0])),
      setView(c, z = cam.z, o = {}) { return move(c, z, !!o.animate); },
      flyTo(c, z = cam.z) { return move(c, z, true); },
      panTo(c) { return move(c, cam.z, true); },
      // 区間がまるごと入る大きさ（余白は Leaflet と同じ paddingTopLeft・paddingBottomRight）
      flyToBounds(b, o = {}) {
        const tl = L.point(o.paddingTopLeft || [0, 0]), br = L.point(o.paddingBottomRight || [0, 0]);
        const w = Math.max(40, W() - tl.x - br.x), h = Math.max(40, H() - tl.y - br.y);
        const s = CRS.latLngToPoint(b.getNorthEast(), 0).subtract(CRS.latLngToPoint(b.getSouthWest(), 0));
        const z = Math.min(o.maxZoom || 21, Math.log2(Math.min(w / Math.max(Math.abs(s.x), 1e-9), h / Math.max(Math.abs(s.y), 1e-9))));
        return move(b.getCenter(), z, true);
      },
      // 見えている範囲が変わったら（詳細を開いた・閉じたなど）、地図の padding を合わせる
      syncPadding() {
        const r = opt.region();
        const p = { top: Math.round(r.t), left: Math.round(r.l), right: Math.round(W() - r.r), bottom: Math.round(H() - r.b) };
        const k = JSON.stringify(p);
        if (k === padKey) return;
        padKey = k;
        run(n => n.setPadding(p));
      },
    };
    function move(c, z, animate) {
      m.syncPadding();
      cam.c = L.latLng(c);
      cam.z = z;
      run(n => n.setCamera({ coordinate: { lat: cam.c.lat, lng: cam.c.lng }, zoom: z, animate }));
      return m;
    }

    ready = window.CapGoogleMap.create({
      id: 'pmm-map',
      element: el,
      apiKey: CFG.googleMapsKey,
      config: { center: { lat: cam.c.lat, lng: cam.c.lng }, zoom, minZoom: 6, maxZoom: 21, styles: STYLES },
    }).then(async n => {
      native = n;
      await n.enableCurrentLocation(true).catch(() => {}); // 現在地は地図の青い点（位置情報を許可していれば）
      await n.setOnCameraMoveStartedListener(d => { if (d.isGesture) fire('dragstart'); });
      await n.setOnCameraIdleListener(d => { cam.c = L.latLng(d.latitude, d.longitude); cam.z = d.zoom; fire('moveend'); });
      await n.setOnPolylineClickListener(d => pick(d.tag));
      await n.setOnMarkerClickListener(d => pick(markerZone.get(String(d.markerId))));
      return n;
    });
    window.addEventListener('resize', () => m.syncPadding());
    G.map = m;
    G.pickZone = opt.pick;
    m.syncPadding();
    return m;
  };
  const pick = id => { if (id && G.pickZone) G.pickZone(id); };

  /* ---------- 区間の線とPマーク ---------- */
  // 区間ごとに、描いた見た目（key）と、ネイティブの線・印の ID を覚えておき、変わった区間だけ描き直す
  const drawn = new Map();      // 区間の id → { key, lines: [ID], marker: ID|null }
  const markerZone = new Map(); // 印の ID → 区間の id
  let want = null, busy = false;

  // items は app.js の draw() が作る並び（{ z, a, sel, rank }）。o = { small, allP, col }
  G.drawZones = function (items, o) {
    if (G.map) G.map.syncPadding(); // カードの高さが変わったときなど、見えている範囲を合わせ直す
    want = { items, o };
    if (!busy) flush();
  };
  async function flush() {
    busy = true;
    while (want) {
      const { items, o } = want;
      want = null;
      await ready.catch(() => null);
      if (!native) break;
      await apply(items, o).catch(e => console.warn('GMap draw', e));
    }
    busy = false;
  }
  async function apply(items, o) {
    const next = new Map();
    items.forEach(it => next.set(it.z.id, it));
    const delLines = [], delMarks = [], addLines = [], addMarks = [];
    drawn.forEach((d, id) => {
      const it = next.get(id);
      if (it && keyOf(it, o) === d.key) return;
      delLines.push(...d.lines);
      if (d.marker) { delMarks.push(d.marker); markerZone.delete(d.marker); }
      drawn.delete(id);
    });
    next.forEach((it, id) => {
      if (drawn.has(id)) return;
      const lines = linesOf(it, o);
      const marker = it.sel || o.allP ? { coordinate: { lat: it.z.center[0], lng: it.z.center[1] }, zIndex: it.rank * 10 + (it.sel ? 100 : 0), ...(it.sel ? ICON.sel(it.a) : ICON.p(it.a)) } : null;
      addLines.push({ id, lines });
      if (marker) addMarks.push({ id, marker });
      drawn.set(id, { key: keyOf(it, o), lines: [], marker: null });
    });
    if (delLines.length) await native.removePolylines(delLines.map(String));
    if (delMarks.length) await native.removeMarkers(delMarks.map(String));
    const flat = addLines.flatMap(x => x.lines);
    if (flat.length) {
      const ids = await native.addPolylines(flat);
      let k = 0;
      addLines.forEach(x => { const d = drawn.get(x.id); if (d) d.lines = ids.slice(k, k + x.lines.length); k += x.lines.length; });
    }
    if (addMarks.length) {
      const ids = await native.addMarkers(addMarks.map(x => x.marker));
      addMarks.forEach((x, i) => { const d = drawn.get(x.id); if (d) { d.marker = String(ids[i]); markerZone.set(String(ids[i]), x.id); } });
    }
  }
  const keyOf = (it, o) => `${it.a}|${it.sel ? 1 : 0}|${o.small ? 1 : 0}|${it.sel || o.allP ? 1 : 0}`;
  // 線の見え方。Google マップは下地の情報が多いので、Leaflet の地図より強弱をはっきりさせる：
  // 緑（使える）は白い縁を付けて太く。赤（時間外）・グレー（時間不明）は細く・半透明にして、緑より目立たせない。
  // ネイティブの線は破線にできないので、時間不明は赤よりさらに細く薄く
  function linesOf({ z, a, sel, rank }, o) {
    const c = a === 'ok' ? o.col.ok : a === 'no' ? o.col.no : o.col.off;
    const out = [];
    z.lines.forEach(l => {
      if (l.length < 2) return;
      const path = l.map(([lat, lng]) => ({ lat, lng }));
      const line = (color, w, k, op = 1) => out.push({ path, strokeColor: color, strokeWeight: w, strokeOpacity: op, zIndex: rank * 10 + k, clickable: true, tag: z.id });
      if (sel) { line(o.col.edge, 12, 1); line(o.col.pick, 8, 2); }
      else if (a === 'ok') { line('#FFFFFF', o.small ? 7 : 11, 1); line(c, o.small ? 4 : 7, 2); }
      else if (a === 'no') line(c, o.small ? 1.5 : 3, 2, .55);
      else line(c, o.small ? 1.5 : 2.5, 2, .6);
      // 細い線でも押しやすいよう、見えない太い線を重ねる
      line(c, 18, 0, .01);
    });
    return out;
  }

  /* ---------- 行き先・車の印 ---------- */
  let destIds = null, carId = null;
  G.setDest = function (d, r, ink) {
    run(async n => {
      if (destIds) { await n.removeCircles(destIds.circles); await n.removeMarkers(destIds.markers); destIds = null; }
      if (!d) return;
      const c = { lat: d.lat, lng: d.lng };
      const circles = await n.addCircles([{ center: c, radius: r, strokeColor: ink, strokeOpacity: .7, strokeWeight: 2, fillColor: ink, fillOpacity: .04, clickable: false }]);
      const markers = await n.addMarkers([{ coordinate: c, zIndex: 6000, ...ICON.dest }]);
      destIds = { circles: circles.map(String), markers: markers.map(String) };
    });
  };
  G.setCar = function (ll) {
    run(async n => {
      if (carId) { await n.removeMarker(carId); carId = null; }
      if (ll) carId = String(await n.addMarker({ coordinate: { lat: ll[0], lng: ll[1] }, zIndex: 5500, ...ICON.car }));
    });
  };
})();
