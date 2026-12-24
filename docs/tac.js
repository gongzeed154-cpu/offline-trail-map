// กราฟิกยุทธวิธีบนแผนที่: แนวขั้น (PL) แกนการรุก (AXIS) ที่หมาย (OBJ) พื้นที่ NAI / TAI จุดภูมิประเทศสำคัญ (KT)
// วาดโดยแตะแผนที่ มีจับจุดชิดขอบ ล็อก แก้จุด ย้อนกลับ/ทำซ้ำ · เก็บในเครื่อง และอยู่ในไฟล์ "งาน"
(function (root) {
  var KEY = 'trail_tac_v1', SKEY = 'trail_tac_snap';
  var ctx = null, items = [], undoSt = [], redoSt = [];
  var draw = null; // { type, mode, pts }
  var edit = null; // { id, del } ระหว่างแก้จุด
  var sel = null, tmpType = 'pl', tmpMode = 'poly', marks = [], snapDot = null;

  var TYPES = {
    pl: { name: 'แนวขั้น (PL)', pre: 'PL ', mode: 'line', c: '#111111' },
    axis: { name: 'แกนการรุก (AXIS)', pre: 'AXIS ', mode: 'arrow', c: '#1e63ff' },
    obj: { name: 'ที่หมาย (OBJ)', pre: 'OBJ ', mode: 'area', c: '#111111' },
    nai: { name: 'พื้นที่ NAI', pre: 'NAI ', mode: 'area', c: '#8e24aa', dash: true },
    tai: { name: 'พื้นที่ TAI', pre: 'TAI ', mode: 'area', c: '#e5191b', dash: true },
    air: { name: 'เขต 3 มิติ (อากาศยาน/UAV)', pre: '', mode: 'area', c: '#ff7a00', vol: true },
    kt: { name: 'จุดภูมิประเทศสำคัญ (KT)', pre: 'KT ', mode: 'point', c: '#8d4a0b' },
    line: { name: 'เส้นทั่วไป', pre: '', mode: 'line', c: '#e5191b' },
    area: { name: 'พื้นที่ทั่วไป', pre: '', mode: 'area', c: '#1e63ff' }
  };
  var COLORS = [['#111111', 'ดำ'], ['#1e63ff', 'ฟ้า (ฝ่ายเรา)'], ['#e5191b', 'แดง (ข้าศึก)'], ['#ff7a00', 'ส้ม'], ['#8e24aa', 'ม่วง'], ['#8d4a0b', 'น้ำตาล'], ['#1b7a32', 'เขียว']];

  function $(id) { return document.getElementById(id); }
  function el(tag, css, text) { var e = document.createElement(tag); if (css) e.style.cssText = css; if (text !== undefined) e.textContent = text; return e; }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function uid() { return 'g' + Date.now() + Math.floor(Math.random() * 1000); }
  function byId(id) { return items.filter(function (x) { return x.id === id; })[0] || null; }
  function typeOf(it) { return TYPES[it.type] || TYPES.line; }
  function label(it) { return (typeOf(it).pre + (it.name || '')).trim(); }
  function visible(it) { return it.show !== false && (!root.TrailProj || TrailProj.isVisible(it)); }
  function mine(it) { return !root.TrailProj || TrailProj.active() === (it.proj || 'default'); }
  function isLocked(it) { return !!it.lock || !!(root.TrailLock && TrailLock.locked()); }
  function snapOn() { try { return localStorage.getItem(SKEY) !== '0'; } catch (e) { return true; } }

  /* ---------- เก็บข้อมูล และย้อนกลับ/ทำซ้ำ ---------- */
  function save() { try { localStorage.setItem(KEY, JSON.stringify(items)); } catch (e) { ctx && ctx.toast('บันทึกไม่ได้ (พื้นที่เก็บข้อมูลเต็ม?)'); } }
  function remember() { undoSt.push(JSON.stringify(items)); if (undoSt.length > 60) undoSt.shift(); redoSt = []; }
  function changed() { save(); refresh(); }
  function step(from, to) {
    if (!from.length) { ctx.toast(from === undoSt ? 'ไม่มีอะไรให้ย้อนกลับ' : 'ไม่มีอะไรให้ทำซ้ำ'); return; }
    to.push(JSON.stringify(items)); items = JSON.parse(from.pop());
    if (sel && !byId(sel)) sel = null;
    if (edit && !byId(edit.id)) edit = null;
    changed(); handles(); bar(); rerender();
  }
  function undo() { step(undoSt, redoSt); }
  function redo() { step(redoSt, undoSt); }
  // มีการแก้จากหน้า "งาน" (ลบ/ย้าย/นำเข้า): ล้างประวัติ กันย้อนแล้วของที่ลบทั้งงานกลับมา
  function external() { undoSt = []; redoSt = []; if (edit && !byId(edit.id)) { edit = null; handles(); bar(); } changed(); }

  /* ---------- เรขาคณิต (เมตรรอบจุดอ้างอิง) ---------- */
  function frame(o) {
    var kx = 111320 * Math.cos(o[1] * Math.PI / 180), ky = 110540;
    return { to: function (p) { return [(p[0] - o[0]) * kx, (p[1] - o[1]) * ky]; }, from: function (q) { return [o[0] + q[0] / kx, o[1] + q[1] / ky]; } };
  }
  function lengthM(pts) {
    var f = frame(pts[0]), n = 0;
    for (var i = 1; i < pts.length; i++) { var a = f.to(pts[i - 1]), b = f.to(pts[i]); n += Math.hypot(b[0] - a[0], b[1] - a[1]); }
    return n;
  }
  function circle(c, edge) {
    var f = frame(c), e = f.to(edge), r = Math.hypot(e[0], e[1]), out = [];
    for (var i = 0; i <= 48; i++) { var a = i / 48 * 2 * Math.PI; out.push(f.from([r * Math.cos(a), r * Math.sin(a)])); }
    return out;
  }
  // ลูกศรแกนการรุก: เส้นคู่กว้าง w หัวลูกศรอยู่ที่จุดสุดท้าย ท้ายเปิด
  function arrow(pts, w) {
    var f = frame(pts[0]), p = pts.map(f.to).filter(function (q, i, a) { return !i || Math.hypot(q[0] - a[i - 1][0], q[1] - a[i - 1][1]) > 0.5; });
    if (p.length < 2) return pts.slice();
    var total = 0, i;
    for (i = 1; i < p.length; i++) total += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
    var head = Math.min(w * 1.6, total * 0.6), left = head, neck = null, spine = p.slice(), tip = p[p.length - 1], dir = null;
    while (spine.length > 1) {
      var b = spine.pop(), a = spine[spine.length - 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L > left) { var t = (L - left) / L; neck = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; dir = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; break; }
      left -= L;
    }
    if (!neck) return pts.slice();
    spine.push(neck);
    function side(s) {
      return spine.map(function (q, k) {
        var u = k ? unit(spine[k - 1], q) : null, v = k < spine.length - 1 ? unit(q, spine[k + 1]) : null;
        var n1 = u ? [-u[1], u[0]] : null, n2 = v ? [-v[1], v[0]] : null, n = n1 || n2, m = 1;
        if (n1 && n2) { var sx = n1[0] + n2[0], sy = n1[1] + n2[1], sl = Math.hypot(sx, sy); if (sl > 0.1) { n = [sx / sl, sy / sl]; m = Math.min(2.5, 1 / Math.max(0.2, n[0] * n1[0] + n[1] * n1[1])); } else n = n1; }
        if (k === spine.length - 1) { n = [-dir[1], dir[0]]; m = 1; }
        return [q[0] + s * n[0] * m * w / 2, q[1] + s * n[1] * m * w / 2];
      });
    }
    function unit(a, b) { var dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1; return [dx / d, dy / d]; }
    var nx = -dir[1], ny = dir[0];
    var out = side(1).concat([[neck[0] + nx * w, neck[1] + ny * w], tip, [neck[0] - nx * w, neck[1] - ny * w]], side(-1).reverse());
    return out.map(f.from);
  }
  function heights(it) { return it.lo + '–' + it.hi + ' ม.'; }
  // รูปที่ใช้วาด: { line, area, labels: [จุด], text }
  function shape(it) {
    var t = typeOf(it), p = it.pts, o = { line: null, area: false, labels: [], text: (label(it) + (t.vol ? ' (' + heights(it) + ')' : '')).trim() };
    if (t.mode === 'point') { o.labels = [p[0]]; return o; }
    if (t.mode === 'area') {
      o.area = true;
      o.line = it.mode === 'circle' ? circle(p[0], p[1]) : p.concat([p[0]]);
      var x = 0, y = 0, n = o.line.length - 1;
      for (var i = 0; i < n; i++) { x += o.line[i][0]; y += o.line[i][1]; }
      o.labels = [[x / n, y / n]];
      return o;
    }
    if (t.mode === 'arrow') {
      o.line = arrow(p, +it.w || 200);
      var k = Math.floor((p.length - 1) / 2);
      o.labels = [[(p[k][0] + p[k + 1][0]) / 2, (p[k][1] + p[k + 1][1]) / 2]];
      return o;
    }
    o.line = p; o.labels = it.type === 'pl' ? [p[0], p[p.length - 1]] : [p[Math.floor(p.length / 2)]];
    return o;
  }

  /* ---------- วาดบนแผนที่ ---------- */
  function fc(f) { return { type: 'FeatureCollection', features: f || [] }; }
  function feat(props, type, coords) { return { type: 'Feature', properties: props, geometry: { type: type, coordinates: coords } }; }
  function ensureLayers() {
    var m = ctx.map();
    if (m.getSource('tac')) return;
    m.addSource('tac', { type: 'geojson', data: fc() });
    m.addSource('tac-draft', { type: 'geojson', data: fc() });
    var geom = function (g) { return ['==', ['geometry-type'], g]; };
    m.addLayer({ id: 'tac-vol', type: 'fill-extrusion', source: 'tac', filter: ['all', geom('Polygon'), ['has', 'hi']], paint: { 'fill-extrusion-color': ['get', 'c'], 'fill-extrusion-base': ['get', 'lo'], 'fill-extrusion-height': ['get', 'hi'], 'fill-extrusion-opacity': 0.35, 'fill-extrusion-vertical-gradient': false } });
    m.addLayer({ id: 'tac-fill', type: 'fill', source: 'tac', filter: geom('Polygon'), paint: { 'fill-color': ['get', 'c'], 'fill-opacity': ['case', ['get', 's'], 0.2, 0.07] } });
    m.addLayer({ id: 'tac-halo', type: 'line', source: 'tac', filter: geom('LineString'), layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': ['case', ['get', 's'], '#ffe100', '#ffffff'], 'line-width': ['case', ['get', 's'], 9, 5.5], 'line-opacity': 0.85 } });
    m.addLayer({ id: 'tac-line', type: 'line', source: 'tac', filter: ['all', geom('LineString'), ['!', ['get', 'd']]], layout: { 'line-join': 'round' }, paint: { 'line-color': ['get', 'c'], 'line-width': 3 } });
    m.addLayer({ id: 'tac-dash', type: 'line', source: 'tac', filter: ['all', geom('LineString'), ['get', 'd']], paint: { 'line-color': ['get', 'c'], 'line-width': 3, 'line-dasharray': [3, 2] } });
    m.addLayer({ id: 'tac-pt', type: 'circle', source: 'tac', filter: geom('Point'), paint: { 'circle-radius': ['case', ['get', 'p'], 7, 0], 'circle-color': ['get', 'c'], 'circle-stroke-color': ['case', ['get', 's'], '#ffe100', '#ffffff'], 'circle-stroke-width': ['case', ['get', 'p'], 3, 0] } });
    m.addLayer({ id: 'tac-label', type: 'symbol', source: 'tac', filter: geom('Point'), layout: { 'text-field': ['get', 'n'], 'text-font': ['Noto Sans Bold'], 'text-size': 14, 'text-offset': ['case', ['get', 'p'], ['literal', [0, 1.2]], ['literal', [0, 0]]], 'text-allow-overlap': true }, paint: { 'text-color': ['get', 'c'], 'text-halo-color': '#ffffff', 'text-halo-width': 2.2 } });
    m.addLayer({ id: 'tac-draft-line', type: 'line', source: 'tac-draft', filter: geom('LineString'), paint: { 'line-color': '#c4501b', 'line-width': 2.5, 'line-dasharray': [2, 1.5] } });
    m.addLayer({ id: 'tac-draft-pt', type: 'circle', source: 'tac-draft', filter: geom('Point'), paint: { 'circle-radius': 6, 'circle-color': '#fff', 'circle-stroke-color': '#c4501b', 'circle-stroke-width': 3 } });
  }
  function refresh() {
    var m = ctx && ctx.map();
    if (!m || !m.getSource('tac')) return;
    var f = [];
    items.filter(visible).forEach(function (it) {
      if (!it.pts || !it.pts.length) return;
      var s = shape(it), c = it.color || typeOf(it).c, on = it.id === sel, pt = typeOf(it).mode === 'point';
      if (s.area) {
        var pr = { id: it.id, c: c, s: on };
        if (typeOf(it).vol) { pr.lo = +it.lo; pr.hi = +it.hi; }
        f.push(feat(pr, 'Polygon', [s.line]));
      }
      if (s.line) f.push(feat({ id: it.id, c: c, s: on, d: !!typeOf(it).dash }, 'LineString', s.line));
      s.labels.forEach(function (q) { if (s.text || pt) f.push(feat({ id: it.id, c: c, s: on, p: pt, n: s.text }, 'Point', q)); });
    });
    m.getSource('tac').setData(fc(f));
  }
  function drawDraft() {
    var m = ctx.map(); if (!m.getSource('tac-draft')) return;
    var f = [];
    if (draw && draw.pts.length) {
      var p = draw.pts;
      if (p.length > 1) f.push(feat({}, 'LineString', draw.mode === 'arrow' ? arrow(p, widthFor(p)) : draw.mode === 'area' && p.length > 2 ? p.concat([p[0]]) : p));
      p.forEach(function (q) { f.push(feat({}, 'Point', q)); });
    }
    m.getSource('tac-draft').setData(fc(f));
  }
  function widthFor(p) { return Math.round(Math.max(30, Math.min(1500, lengthM(p) * 0.08))); }

  /* ---------- จับจุดชิดขอบ ---------- */
  // ดูดเข้าหาจุดมุม (ก่อน) หรือขอบเส้นของกราฟิกอื่น สัญลักษณ์ และหมุด ในระยะไม่กี่พิกเซล
  function snap(ll, skipId) {
    var p = [ll.lng, ll.lat];
    if (!snapOn()) return p;
    var m = ctx.map(), q = m.project(p), best = null, bd = 16, lines = [];
    function point(c) { var s = m.project(c), d = Math.hypot(s.x - q.x, s.y - q.y); if (d < bd) { bd = d; best = c; } }
    items.filter(visible).forEach(function (it) {
      if (it.id === skipId) return;
      var t = typeOf(it);
      if (t.mode === 'point') { point(it.pts[0]); return; }
      var s = shape(it);
      (it.mode === 'circle' || t.mode === 'arrow' ? it.pts : s.line).forEach(point);
      lines.push(s.line);
    });
    if (root.TrailSym) TrailSym.list().forEach(function (s) { point([s.lng, s.lat]); });
    if (root.TrailProj) TrailProj.visiblePins().forEach(function (s) { point([s.lng, s.lat]); });
    if (!best) {
      bd = 12;
      lines.forEach(function (l) {
        for (var i = 1; i < l.length; i++) {
          var a = m.project(l[i - 1]), b = m.project(l[i]), dx = b.x - a.x, dy = b.y - a.y;
          var t = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
          var d = Math.hypot(a.x + dx * t - q.x, a.y + dy * t - q.y);
          if (d < bd) { bd = d; best = [l[i - 1][0] + (l[i][0] - l[i - 1][0]) * t, l[i - 1][1] + (l[i][1] - l[i - 1][1]) * t]; }
        }
      });
    }
    return best ? best.slice() : p;
  }

  /* ---------- วาด ---------- */
  function need(mode) { return mode === 'point' ? 1 : mode === 'area' ? 3 : 2; }
  function startDraw() {
    var t = TYPES[tmpType];
    stopEdit();
    draw = { type: tmpType, mode: t.mode === 'area' && tmpMode === 'circle' ? 'circle' : t.mode, pts: [] };
    sel = null; ctx.closeSheet(); ensureLayers(); refresh(); drawDraft(); bar();
  }
  function cancelDraw() { draw = null; drawDraft(); bar(); }
  function nextName(type) {
    var n = items.filter(function (x) { return x.type === type && mine(x); }).length + 1;
    return TYPES[type].pre || TYPES[type].vol ? String(n) : '';
  }
  function finishDraw() {
    if (!draw) return;
    var circ = draw.mode === 'circle';
    if (draw.pts.length < (circ ? 2 : need(draw.mode))) { ctx.toast('ยังวางจุดไม่พอ'); return; }
    var it = { id: uid(), type: draw.type, mode: draw.mode, name: nextName(draw.type), pts: draw.pts, color: TYPES[draw.type].c, proj: root.TrailProj ? TrailProj.active() : 'default', show: true };
    if (draw.mode === 'arrow') it.w = widthFor(it.pts);
    if (TYPES[it.type].vol) { it.lo = 50; it.hi = 150; it.name = 'UAV ' + it.name; }
    remember(); items.push(it);
    if (root.TrailProj) TrailProj.reveal(it.proj);
    draw = null; sel = it.id; drawDraft(); bar(); changed();
    ctx.openSheet('tac'); // ตั้งชื่อ/สีต่อได้ทันที
  }
  // แตะแผนที่ระหว่างวาดหรือแก้จุด (คืน true = ใช้การแตะนี้แล้ว)
  function handleDraw(e) {
    if (edit) return true;
    if (!draw) return false;
    var p = snap(e.lngLat);
    var last = draw.pts[draw.pts.length - 1];
    if (last && last[0] === p[0] && last[1] === p[1]) return true;
    draw.pts.push(p); drawDraft(); bar();
    if (draw.mode === 'point' || (draw.mode === 'circle' && draw.pts.length === 2)) finishDraw();
    return true;
  }
  // แตะกราฟิกที่มีอยู่ = เปิดหน้าแก้ไข
  function handleSelect(e) {
    var m = ctx.map();
    if (!m.getLayer('tac-line')) return false;
    var r = 10, hit = m.queryRenderedFeatures([[e.point.x - r, e.point.y - r], [e.point.x + r, e.point.y + r]], { layers: ['tac-line', 'tac-dash', 'tac-pt', 'tac-label'] })[0];
    if (!hit || !byId(hit.properties.id)) return false;
    sel = hit.properties.id; refresh(); ctx.openSheet('tac');
    return true;
  }

  /* ---------- แก้จุด ---------- */
  function startEdit(it) {
    if (it.lock) { ctx.toast('รูปนี้ล็อกอยู่ เอาเครื่องหมาย "ล็อก" ออกก่อน'); return; }
    if (isLocked(it)) { ctx.toast('แอปล็อกการขยับอยู่ กดปุ่ม 🔒 ล่างจอเพื่อปลดล็อกก่อน'); return; }
    edit = { id: it.id, del: false }; sel = it.id; ctx.closeSheet(); refresh(); handles(); bar();
  }
  function stopEdit() { if (!edit) return; edit = null; handles(); bar(); }
  function handles() {
    marks.forEach(function (x) { x.remove(); }); marks = [];
    var it = edit && byId(edit.id); if (!it) return;
    var m = ctx.map(), mode = typeOf(it).mode, circ = it.mode === 'circle';
    function mk(pos, mid, i) {
      var d = el('div', 'width:' + (mid ? 18 : 26) + 'px;height:' + (mid ? 18 : 26) + 'px;border-radius:50%;box-sizing:border-box;border:3px solid #c4501b;background:' + (mid ? 'rgba(255,255,255,.65)' : '#fff') + ';touch-action:none;box-shadow:0 1px 4px rgba(0,0,0,.4)');
      d.className = 'tacpt';
      var mk0 = new maplibregl.Marker({ element: d, draggable: true }).setLngLat(pos).addTo(m), started = false;
      mk0.on('dragstart', function () { remember(); if (mid) { it.pts.splice(i, 0, pos.slice()); } started = true; });
      mk0.on('drag', function () {
        var v = snap(mk0.getLngLat(), it.id);
        if (circ && i === 0) { var o = it.pts[0]; it.pts[1] = [it.pts[1][0] + v[0] - o[0], it.pts[1][1] + v[1] - o[1]]; }
        it.pts[i] = v; refresh();
      });
      mk0.on('dragend', function () { changed(); handles(); });
      d.onclick = function (ev) {
        ev.stopPropagation();
        if (!edit || !edit.del || mid || started) return;
        if (circ || it.pts.length <= need(mode)) { ctx.toast('จุดน้อยกว่านี้ไม่ได้ · ถ้าไม่ใช้ให้ลบทั้งรูป'); return; }
        remember(); it.pts.splice(i, 1); changed(); handles();
      };
      marks.push(mk0);
    }
    it.pts.forEach(function (p, i) { mk(p, false, i); });
    if (mode !== 'point' && !circ) {
      var n = mode === 'area' ? it.pts.length : it.pts.length - 1;
      for (var i = 0; i < n; i++) { var a = it.pts[i], b = it.pts[(i + 1) % it.pts.length]; mk([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], true, i + 1); }
    }
  }

  /* ---------- แถบปุ่มระหว่างวาด/แก้ ---------- */
  function barBtn(t, fn, pri) { var x = el('button', 'flex:none;border:0;border-radius:9px;padding:8px 12px;font-size:14px;' + (pri ? 'background:#2e6b3f;color:#fff' : 'background:#e8efe9;color:#2e6b3f'), t); x.type = 'button'; x.onclick = fn; return x; }
  function bar() {
    var b = $('tacbar');
    if (!draw && !edit) { if (b) b.remove(); return; }
    if (!b) { b = el('div', 'position:fixed;left:8px;right:8px;bottom:calc(env(safe-area-inset-bottom) + 132px);z-index:11;background:#fff;border-radius:12px;box-shadow:0 2px 10px rgba(0,0,0,.35);padding:10px;font-size:14px'); b.id = 'tacbar'; document.body.appendChild(b); }
    b.innerHTML = '';
    var it = edit && byId(edit.id), hint;
    if (draw) hint = draw.mode === 'point' ? 'แตะ 1 จุด' : draw.mode === 'circle' ? (draw.pts.length ? 'แตะขอบวง' : 'แตะจุดกลางวง') : draw.mode === 'arrow' ? 'แตะจากจุดเริ่มไปหัวลูกศร แล้วกดเสร็จ' : 'แตะทีละจุด แล้วกดเสร็จ';
    else hint = edit.del ? 'แตะวงกลมใหญ่เพื่อลบจุดนั้น' : 'ลากวงกลมเพื่อย้าย · ลากวงเล็กเพื่อเพิ่มจุด';
    b.appendChild(el('div', 'font-weight:700', (draw ? TYPES[draw.type].name : label(it) || typeOf(it).name) + ' · ' + hint));
    var row = el('div', 'display:flex;gap:6px;margin-top:6px;flex-wrap:wrap');
    if (draw) {
      row.appendChild(barBtn('↶ ลบจุดล่าสุด', function () { draw.pts.pop(); drawDraft(); bar(); }));
      if (draw.mode === 'line' || draw.mode === 'area' || draw.mode === 'arrow') row.appendChild(barBtn('✓ เสร็จ', finishDraw, true));
      row.appendChild(barBtn('✕ ยกเลิก', cancelDraw));
    } else {
      row.appendChild(barBtn('↶ ย้อน', undo)); row.appendChild(barBtn('↷ ทำซ้ำ', redo));
      if (typeOf(it).mode !== 'point' && it.mode !== 'circle') row.appendChild(barBtn(edit.del ? '✓ กำลังลบจุด' : '− ลบจุด', function () { edit.del = !edit.del; bar(); }));
      row.appendChild(barBtn('✓ เสร็จ', stopEdit, true));
    }
    b.appendChild(row);
  }

  /* ---------- แผงเมนู ---------- */
  var body = null;
  function rerender() { if (body && document.contains(body)) renderSheet(body); }
  function field(t, node) { var r = el('div', 'display:flex;align-items:center;gap:8px;margin:6px 0'); r.appendChild(el('label', 'flex:0 0 80px;font-size:14px', t)); r.appendChild(node); return r; }
  function select(opts, cur, fn) {
    var s = el('select', 'flex:1;min-width:0;font-size:16px;padding:8px;border:1px solid #ccc;border-radius:8px;background:#fff');
    opts.forEach(function (o) { var p = el('option', '', o[1]); p.value = o[0]; if (o[0] === cur) p.selected = true; s.appendChild(p); });
    s.onchange = function () { fn(s.value); }; return s;
  }
  function check(t, on, fn) {
    var l = el('label', 'display:flex;align-items:center;gap:8px;margin:6px 0;font-size:15px'), c = el('input', 'width:22px;height:22px;accent-color:#2e6b3f');
    c.type = 'checkbox'; c.checked = on; c.onchange = function () { fn(c.checked); };
    l.appendChild(c); l.appendChild(el('span', '', t)); return l;
  }
  function btnRow(list) { var r = el('div', 'display:flex;gap:8px;flex-wrap:wrap;margin:10px 0'); list.forEach(function (x) { r.appendChild(x); }); return r; }
  function mutate(fn) { remember(); fn(); changed(); }

  function renderSheet(b) {
    body = b; b.innerHTML = '';
    var it = sel && byId(sel);
    b.appendChild(btnRow([barBtn('↶ ย้อนกลับ', undo), barBtn('↷ ทำซ้ำ', redo)]));
    if (it) return renderEdit(b, it);
    b.appendChild(field('ชนิด', select(Object.keys(TYPES).map(function (k) { return [k, TYPES[k].name]; }), tmpType, function (v) { tmpType = v; renderSheet(b); })));
    if (TYPES[tmpType].mode === 'area') b.appendChild(field('รูปร่าง', select([['poly', 'หลายเหลี่ยม (แตะทีละมุม)'], ['circle', 'วงกลม (กลาง → ขอบ)']], tmpMode, function (v) { tmpMode = v; })));
    b.appendChild(btnRow([barBtn('✏ เริ่มวาด', startDraw, true)]));
    b.appendChild(check('จับจุดชิดขอบ (SNAP)', snapOn(), function (v) { try { localStorage.setItem(SKEY, v ? '1' : '0'); } catch (e) { /* ข้าม */ } }));
    var list = items.filter(mine);
    b.appendChild(el('h4', 'margin:12px 0 4px', 'กราฟิกในงานนี้ (' + list.length + ')'));
    if (!list.length) b.appendChild(el('div', 'font-size:13px;color:#777', 'ยังไม่มี · เลือกชนิดแล้วกด "เริ่มวาด" · แตะเส้นบนแผนที่เพื่อแก้ไข'));
    list.forEach(function (x) {
      var r = el('div', 'display:flex;align-items:center;gap:6px;padding:5px 0;border-top:1px solid #f0f0f0');
      var cb = el('input', 'width:22px;height:22px;flex:none;accent-color:#2e6b3f'); cb.type = 'checkbox'; cb.checked = x.show !== false; cb.onchange = function () { mutate(function () { x.show = cb.checked; }); }; r.appendChild(cb);
      r.appendChild(el('span', 'width:12px;height:12px;border-radius:3px;flex:none;background:' + (x.color || typeOf(x).c)));
      r.appendChild(el('div', 'flex:1;min-width:0;font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap', (x.lock ? '🔒 ' : '') + (label(x) || typeOf(x).name)));
      r.appendChild(barBtn('ดู', function () { mutate(function () { x.show = true; }); ctx.closeSheet(); zoomTo(x); }));
      r.appendChild(barBtn('แก้', function () { sel = x.id; refresh(); renderSheet(b); }));
      b.appendChild(r);
    });
  }
  function renderEdit(b, it) {
    var t = typeOf(it);
    b.appendChild(el('div', 'font-weight:700;margin:4px 0', t.name + (t.mode === 'line' || t.mode === 'arrow' ? ' · ยาว ' + fmtLen(lengthM(it.pts)) : '')));
    var nm = el('input', 'flex:1;min-width:0;font-size:16px;padding:8px;border:1px solid #ccc;border-radius:8px'); nm.value = it.name || ''; nm.placeholder = 'เช่น ALPHA, 1';
    nm.onchange = function () { mutate(function () { it.name = nm.value.trim(); }); };
    b.appendChild(field(t.pre ? 'ชื่อ (' + t.pre.trim() + ')' : 'ชื่อ', nm));
    b.appendChild(field('สี', select(COLORS, it.color || t.c, function (v) { mutate(function () { it.color = v; }); })));
    if (t.mode === 'arrow') {
      var w = el('input', nm.style.cssText); w.type = 'number'; w.min = 10; w.step = 10; w.inputMode = 'numeric'; w.value = it.w;
      w.onchange = function () { var v = +w.value; if (v >= 10) mutate(function () { it.w = v; }); };
      b.appendChild(field('กว้าง (ม.)', w));
    }
    if (t.vol) {
      [['lo', 'ล่าง (ม.)'], ['hi', 'บน (ม.)']].forEach(function (k) {
        var h = el('input', nm.style.cssText); h.type = 'number'; h.min = 0; h.step = 10; h.inputMode = 'numeric'; h.value = it[k[0]]; h.dataset.k = k[0];
        h.onchange = function () {
          var v = Math.round(+h.value), lo = k[0] === 'lo' ? v : it.lo, hi = k[0] === 'hi' ? v : it.hi;
          if (h.value === '' || !(lo >= 0 && hi > lo && hi <= 20000)) { ctx.toast('ความสูงบนต้องมากกว่าล่าง (0–20000 ม.)'); h.value = it[k[0]]; return; }
          mutate(function () { it[k[0]] = v; });
        };
        b.appendChild(field(k[1], h));
      });
      b.appendChild(el('div', 'font-size:12px;color:#777', 'ความสูงวัดจากพื้นดิน (ไม่ใช่จากระดับน้ำทะเล)'));
      b.appendChild(btnRow([barBtn('ดูแบบ 3 มิติ', function () { view3d(it); })]));
    }
    b.appendChild(check('ล็อก (กันลากพลาด)', !!it.lock, function (v) { mutate(function () { it.lock = v; }); }));
    b.appendChild(btnRow([
      barBtn('✓ เสร็จ', function () { sel = null; refresh(); ctx.closeSheet(); }, true),
      barBtn('⋮ แก้จุด', function () { startEdit(it); }),
      barBtn('ลบ', function () { if (it.lock) { ctx.toast('รูปนี้ล็อกอยู่ เอาเครื่องหมาย "ล็อก" ออกก่อนลบ'); return; } mutate(function () { items = items.filter(function (x) { return x !== it; }); }); sel = null; renderSheet(b); ctx.toast('ลบแล้ว · กด ↶ เพื่อเอาคืน'); }),
      barBtn('＋ วาดรูปใหม่', function () { sel = null; refresh(); renderSheet(b); })
    ]));
  }
  // เอียงแผนที่ดูความสูง (เปิดภูมิประเทศ 3 มิติให้เอง)
  function view3d(it) {
    ctx.view3d();
    zoomTo(it);
    ctx.map().once('moveend', function () { ctx.map().easeTo({ pitch: 60, duration: 600 }); });
    ctx.toast('ลากสองนิ้วเพื่อหมุนและเอียง · กดปุ่ม 3D เพื่อออกจากมุมมองนี้');
  }
  function fmtLen(m) { return m >= 1000 ? (m / 1000).toFixed(2) + ' กม.' : Math.round(m) + ' ม.'; }
  function zoomTo(it) {
    var s = shape(it), pts = s.line || it.pts, m = ctx.map();
    if (pts.length === 1) { m.easeTo({ center: pts[0], zoom: Math.max(m.getZoom(), 15), duration: 800 }); return; }
    var bb = pts.reduce(function (a, p) { return [Math.min(a[0], p[0]), Math.min(a[1], p[1]), Math.max(a[2], p[0]), Math.max(a[3], p[1])]; }, [180, 90, -180, -90]);
    m.fitBounds([[bb[0], bb[1]], [bb[2], bb[3]]], { padding: 70, maxZoom: 16, duration: 800 });
  }

  /* ---------- เชื่อมกับแอป และ "งาน" ---------- */
  function init(c) {
    ctx = c;
    try { items = JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) { items = []; }
    ensureLayers(); refresh();
    if (root.TrailProj) TrailProj.onChange(refresh);
  }

  root.TrailTac = {
    TYPES: TYPES, init: init, renderSheet: renderSheet, handleDraw: handleDraw, handleSelect: handleSelect,
    reset: function () { sel = null; stopEdit(); refresh(); },
    deselect: function () { if (sel && !edit) { sel = null; refresh(); } },
    active: function () { return !!draw || !!edit; },
    items: function () { return items; }, label: function (x) { return label(x) || typeOf(x).name; },
    commit: external, zoomTo: zoomTo,
    shapeOf: function (it) {
      var s = shape(it), t = typeOf(it);
      return { name: t.name, mode: t.mode, vol: !!t.vol, color: it.color || t.c, line: s.line, area: s.area, labels: s.labels, text: s.text };
    },
    // สำหรับหน้าพิมพ์: รูปที่แสดงอยู่ พร้อมสีและจุดวางชื่อ (พิกัด [lng, lat])
    shapes: function () {
      return items.filter(function (it) { return visible(it) && it.pts && it.pts.length; }).map(function (it) {
        var s = shape(it), t = typeOf(it);
        return { type: it.type, name: t.name, mode: t.mode, color: it.color || t.c, dash: !!t.dash, line: s.line, area: s.area, labels: s.labels, text: s.text };
      });
    },
    removeItem: function (id) { items = items.filter(function (x) { return x.id !== id; }); external(); },
    addRaw: function (arr) { arr.forEach(function (x) { items.push(x); }); external(); }
  };
})(typeof self !== 'undefined' ? self : this);
