// วิเคราะห์ภูมิประเทศจากข้อมูลความสูง (DEM): ระบายสีความชัน · แนวสายตา A→B · พื้นที่ที่มองเห็นจากจุดตรวจการณ์ · ส่งออก CSV
// ค่าเป็นค่าประมาณ: จุดความสูงห่างกันราว 30–40 ม. และไม่รวมต้นไม้/อาคาร
(function (root) {
  var G = TrailGeo, C = TrailCommon;
  var Z = C.DEM_MAXZOOM, N = 256 * Math.pow(2, Z);
  var REFR = 0.13, RE = 6371000; // หักเหแสงมาตรฐาน, รัศมีโลก
  var ctx = null, body = null, markers = [], pick = null, res = null, busy = false, note = '';
  var opt = { preset: 'veh', ha: 2, hb: 2, radius: 2, a: null, b: null };
  var SLOPES = {
    veh: { name: 'ยานยนต์ (GO / SLOW-GO / NO-GO)', unit: '%', cls: [[30, null, 'น้อยกว่า 30% ผ่านได้'], [45, [255, 190, 0], '30–45% ผ่านได้ช้า'], [1e9, [220, 30, 30], 'มากกว่า 45% ผ่านไม่ได้']] },
    foot: { name: 'เดินเท้า (องศา)', unit: 'deg', cls: [[15, null, 'ต่ำกว่า 15°'], [25, [255, 214, 0], '15–25° เดินลำบาก'], [35, [255, 122, 0], '25–35° ชันมาก'], [91, [200, 20, 40], 'เกิน 35° ต้องปีน']] }
  };

  function $(id) { return document.getElementById(id); }
  function el(tag, css, text) { var e = document.createElement(tag); if (css) e.style.cssText = css; if (text !== undefined) e.textContent = text; return e; }

  /* ---------- พิกัดพิกเซลของไทล์ (Web Mercator) ---------- */
  function px(lng, lat) {
    var s = Math.sin(lat * Math.PI / 180);
    return [(lng + 180) / 360 * N, (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * N];
  }
  function ll(x, y) { return [x / N * 360 - 180, Math.atan(Math.sinh(Math.PI * (1 - 2 * y / N))) * 180 / Math.PI]; }
  function mpp(lat) { return 40075016.686 * Math.cos(lat * Math.PI / 180) / N; } // เมตรต่อพิกเซล

  // โหลดความสูงในกรอบพิกเซล [x0,y0]-[x1,y1] · ไทล์ขาด = แจ้งผิดพลาด (ไม่เดาความสูง)
  function load(x0, y0, x1, y1) {
    var tx0 = Math.floor(x0 / 256), ty0 = Math.floor(y0 / 256), tx1 = Math.floor(x1 / 256), ty1 = Math.floor(y1 / 256);
    var W = (tx1 - tx0 + 1) * 256, H = (ty1 - ty0 + 1) * 256;
    if (W * H > 256 * 256 * 80) return Promise.reject(new Error('พื้นที่กว้างเกินไป'));
    var cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    var c = cv.getContext('2d', { willReadFrequently: true }), jobs = [];
    for (var ty = ty0; ty <= ty1; ty++) for (var tx = tx0; tx <= tx1; tx++) (function (tx, ty) {
      jobs.push(fetch(C.fillTemplate(C.DEM_TEMPLATE, { z: Z, x: tx, y: ty }))
        .then(function (r) { if (!r.ok) throw 0; return r.blob(); })
        .then(function (b) { return createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); })
        .then(function (bm) { c.drawImage(bm, (tx - tx0) * 256, (ty - ty0) * 256); if (bm.close) bm.close(); }));
    })(tx, ty);
    return Promise.all(jobs).then(function () {
      var d = c.getImageData(0, 0, W, H).data, e = new Float32Array(W * H);
      for (var i = 0; i < W * H; i++) e[i] = d[i * 4] * 256 + d[i * 4 + 1] + d[i * 4 + 2] / 256 - 32768;
      var m = { x: tx0 * 256, y: ty0 * 256, W: W, H: H, e: e };
      // ความสูง ณ พิกเซลโลก (แทรกค่าระหว่างจุด)
      m.at = function (gx, gy) {
        var fx = Math.max(0, Math.min(W - 1.001, gx - m.x - 0.5)), fy = Math.max(0, Math.min(H - 1.001, gy - m.y - 0.5));
        var ix = Math.floor(fx), iy = Math.floor(fy), u = fx - ix, v = fy - iy, k = iy * W + ix;
        return (e[k] * (1 - u) + e[k + 1] * u) * (1 - v) + (e[k + W] * (1 - u) + e[k + W + 1] * u) * v;
      };
      return m;
    }, function () { throw new Error('ไม่มีข้อมูลความสูงของบริเวณนี้ ต้องต่ออินเทอร์เน็ต หรือดาวน์โหลดพื้นที่นี้ไว้ก่อน'); });
  }

  function drop(d) { return d * d / (2 * RE) * (1 - REFR); } // พื้นต่ำลงจากความโค้งโลก

  /* ---------- ชั้นภาพบนแผนที่ ---------- */
  function beforeId(m) {
    var l = m.getStyle().layers;
    for (var i = 0; i < l.length; i++) if (l[i].type === 'symbol') return l[i].id;
    return undefined;
  }
  function overlay(id, cv, x, y, alpha) {
    var m = ctx.map();
    removeLayer(id);
    var coords = [ll(x, y), ll(x + cv.width, y), ll(x + cv.width, y + cv.height), ll(x, y + cv.height)];
    m.addSource(id, { type: 'image', url: cv.toDataURL(), coordinates: coords });
    m.addLayer({ id: id, type: 'raster', source: id, paint: { 'raster-opacity': alpha, 'raster-fade-duration': 0, 'raster-resampling': 'nearest' } }, beforeId(m));
  }
  function removeLayer(id) {
    var m = ctx.map();
    if (m.getLayer(id)) m.removeLayer(id);
    if (m.getSource(id)) m.removeSource(id);
  }
  function setLine(features) {
    var m = ctx.map(), data = { type: 'FeatureCollection', features: features };
    if (m.getSource('los-line')) { m.getSource('los-line').setData(data); return; }
    m.addSource('los-line', { type: 'geojson', data: data });
    m.addLayer({ id: 'los-halo', type: 'line', source: 'los-line', filter: ['==', ['geometry-type'], 'LineString'], paint: { 'line-color': '#fff', 'line-width': 7 } });
    m.addLayer({ id: 'los-seg', type: 'line', source: 'los-line', filter: ['==', ['geometry-type'], 'LineString'], paint: { 'line-color': ['get', 'c'], 'line-width': 3.5 } });
    m.addLayer({ id: 'los-block', type: 'circle', source: 'los-line', filter: ['==', ['geometry-type'], 'Point'], paint: { 'circle-radius': 7, 'circle-color': '#000', 'circle-stroke-color': '#ffe100', 'circle-stroke-width': 3 } });
  }

  /* ---------- ความชันในจอ ---------- */
  function classOf(pct, preset) {
    var p = SLOPES[preset], v = p.unit === 'deg' ? Math.atan(pct / 100) * 180 / Math.PI : pct;
    for (var i = 0; i < p.cls.length; i++) if (v < p.cls[i][0]) return p.cls[i][1];
    return p.cls[p.cls.length - 1][1];
  }
  function slope() {
    var b = ctx.map().getBounds();
    var a = px(b.getWest(), b.getNorth()), z = px(b.getEast(), b.getSouth());
    var w = z[0] - a[0], h = z[1] - a[1];
    if (w > 1600 || h > 2200) return fail('จอนี้กว้างเกินไป ซูมเข้าอีก (ความกว้างไม่เกินราว ' + Math.round(1600 * mpp(ctx.map().getCenter().lat) / 1000) + ' กม.)');
    var x0 = Math.floor(a[0]), y0 = Math.floor(a[1]), W = Math.max(2, Math.ceil(w)), H = Math.max(2, Math.ceil(h)), preset = opt.preset;
    run('คำนวณความชัน…', function () {
      return load(x0 - 2, y0 - 2, x0 + W + 2, y0 + H + 2).then(function (m) {
        var cv = document.createElement('canvas'); cv.width = W; cv.height = H;
        var c = cv.getContext('2d'), img = c.createImageData(W, H), d = img.data;
        for (var y = 0; y < H; y++) {
          var size = mpp(ll(x0, y0 + y)[1]);
          for (var x = 0; x < W; x++) {
            var k = (y0 + y - m.y) * m.W + (x0 + x - m.x), e = m.e, s = m.W;
            var gx = (e[k - s + 1] + 2 * e[k + 1] + e[k + s + 1] - e[k - s - 1] - 2 * e[k - 1] - e[k + s - 1]) / (8 * size);
            var gy = (e[k + s - 1] + 2 * e[k + s] + e[k + s + 1] - e[k - s - 1] - 2 * e[k - s] - e[k - s + 1]) / (8 * size);
            var col = classOf(Math.sqrt(gx * gx + gy * gy) * 100, preset);
            if (col) { var q = (y * W + x) * 4; d[q] = col[0]; d[q + 1] = col[1]; d[q + 2] = col[2]; d[q + 3] = 255; }
          }
        }
        c.putImageData(img, 0, 0);
        overlay('los-slope', cv, x0, y0, 0.55);
        note = 'ระบายความชันแล้ว (เฉพาะพื้นที่ที่อยู่ในจอตอนกด)';
      });
    });
  }

  /* ---------- แนวสายตา A → B ---------- */
  function los() {
    var A = opt.a, B = opt.b;
    if (!A || !B) return fail('เลือกจุด A และ B ก่อน');
    var dist = G.haversine({ lat: A[1], lng: A[0] }, { lat: B[1], lng: B[0] });
    if (dist < 30) return fail('จุด A กับ B ใกล้กันเกินไป');
    if (dist > 30000) return fail('ระยะเกิน 30 กม.');
    var a = px(A[0], A[1]), b = px(B[0], B[1]);
    run('คำนวณแนวสายตา…', function () {
      return load(Math.min(a[0], b[0]) - 2, Math.min(a[1], b[1]) - 2, Math.max(a[0], b[0]) + 2, Math.max(a[1], b[1]) + 2).then(function (m) {
        var n = Math.max(2, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]))), pts = [], i;
        var eye = m.at(a[0], a[1]) + opt.ha, max = -Infinity, at = -1;
        for (i = 0; i <= n; i++) {
          var t = i / n, gx = a[0] + (b[0] - a[0]) * t, gy = a[1] + (b[1] - a[1]) * t, d = dist * t, h = m.at(gx, gy), q = ll(gx, gy);
          var p = { d: d, lng: q[0], lat: q[1], h: h, z: h - drop(d), seen: true };
          if (i) {
            p.seen = (p.z - eye) / d >= max; // พื้นจุดนี้มองเห็นจาก A ไหม
            if (i < n && (p.z - eye) / d > max) { max = (p.z - eye) / d; at = i; }
          }
          pts.push(p);
        }
        var end = pts[n], tslope = (end.z + opt.hb - eye) / dist, ok = tslope >= max;
        res = { pts: pts, dist: dist, ok: ok, block: !ok && at >= 0 ? pts[at] : null, eye: eye, tz: end.z + opt.hb, az: G.gridAzimuth({ lat: A[1], lng: A[0] }, { lat: B[1], lng: B[0] }).az, a: A.slice(), b: B.slice(), ha: opt.ha, hb: opt.hb };
        var feats = [], seg = [[pts[0].lng, pts[0].lat]], cur = true;
        for (i = 1; i <= n; i++) {
          seg.push([pts[i].lng, pts[i].lat]);
          if (pts[i].seen !== cur || i === n) {
            feats.push({ type: 'Feature', properties: { c: cur ? '#1b9e3e' : '#d61f1f' }, geometry: { type: 'LineString', coordinates: seg } });
            seg = [[pts[i].lng, pts[i].lat]]; cur = pts[i].seen;
          }
        }
        if (res.block) feats.push({ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [res.block.lng, res.block.lat] } });
        setLine(feats);
        note = '';
      });
    });
  }

  /* ---------- พื้นที่ที่มองเห็นจาก A ---------- */
  function viewshed() {
    var A = opt.a;
    if (!A) return fail('เลือกจุด A ก่อน');
    var a = px(A[0], A[1]), size = mpp(A[1]), R = Math.ceil(opt.radius * 1000 / size), ha = opt.ha, hb = opt.hb, rad = opt.radius;
    var x0 = Math.floor(a[0]) - R, y0 = Math.floor(a[1]) - R, S = 2 * R + 1;
    run('คำนวณพื้นที่ที่มองเห็น…', function () {
      return load(x0 - 2, y0 - 2, x0 + S + 2, y0 + S + 2).then(function (m) {
        var vis = new Uint8Array(S * S), eye = m.at(a[0], a[1]) + ha, rays = Math.ceil(4 * Math.PI * R);
        for (var r = 0; r < rays; r++) {
          var th = r / rays * 2 * Math.PI, cs = Math.cos(th), sn = Math.sin(th), max = -Infinity;
          for (var s = 0.5; s <= R; s += 0.5) {
            var gx = a[0] + cs * s, gy = a[1] + sn * s, d = s * size, z = m.at(gx, gy) - drop(d);
            var k = (Math.floor(gy) - y0) * S + (Math.floor(gx) - x0);
            if ((z + hb - eye) / d >= max) vis[k] = 2; else if (!vis[k]) vis[k] = 1;
            var g = (z - eye) / d; if (g > max) max = g;
          }
        }
        var cv = document.createElement('canvas'); cv.width = cv.height = S;
        var c = cv.getContext('2d'), img = c.createImageData(S, S), seen = 0, all = 0;
        for (var i = 0; i < S * S; i++) {
          if (!vis[i]) continue;
          all++;
          var q = i * 4;
          if (vis[i] === 2) { seen++; img.data[q] = 30; img.data[q + 1] = 200; img.data[q + 2] = 70; img.data[q + 3] = 190; }
          else { img.data[q] = 40; img.data[q + 1] = 20; img.data[q + 2] = 60; img.data[q + 3] = 110; }
        }
        c.putImageData(img, 0, 0);
        overlay('los-view', cv, x0, y0, 0.65);
        note = 'ในรัศมี ' + rad + ' กม. มองเห็นราว ' + Math.round(seen / Math.max(1, all) * 100) + '% (สีเขียว = เห็น · สีเข้ม = ถูกบัง)';
      });
    });
  }

  function run(msg, job) {
    if (busy) return;
    busy = true; note = msg; rerender();
    job().then(function () { busy = false; rerender(); }, function (e) { busy = false; fail((e && e.message) || 'คำนวณไม่สำเร็จ'); });
  }
  function fail(msg) { note = msg; ctx.toast(msg); rerender(); }

  /* ---------- จุด A / B ---------- */
  function marks() {
    markers.forEach(function (x) { x.remove(); }); markers = [];
    [['a', 'A'], ['b', 'B']].forEach(function (k) {
      var p = opt[k[0]]; if (!p) return;
      var d = el('div', 'width:26px;height:26px;border-radius:50%;background:#111;color:#fff;border:3px solid #ffe100;font:700 14px/20px sans-serif;text-align:center;box-sizing:border-box', k[1]);
      d.className = 'tacpt';
      d.onclick = function (ev) { ev.stopPropagation(); ctx.openSheet('terr'); };
      var mk = new maplibregl.Marker({ element: d }).setLngLat(p).addTo(ctx.map());
      TrailLock.register(mk);
      mk.on('dragend', function () { var q = mk.getLngLat(); opt[k[0]] = [q.lng, q.lat]; clearResult(); rerender(); });
      markers.push(mk);
    });
  }
  function clearResult() { res = null; note = ''; setLine([]); removeLayer('los-view'); }
  function startPick(which) {
    pick = which; ctx.closeSheet();
    var b = $('losbar');
    if (!b) { b = el('div', 'position:fixed;left:8px;right:8px;bottom:calc(env(safe-area-inset-bottom) + 132px);z-index:11;background:#fff;border-radius:12px;box-shadow:0 2px 10px rgba(0,0,0,.35);padding:10px;font-size:14px;display:flex;align-items:center;gap:8px'); b.id = 'losbar'; document.body.appendChild(b); }
    b.innerHTML = '';
    b.appendChild(el('div', 'flex:1;font-weight:700', which === 'a' ? 'แตะจุด A (จุดตรวจการณ์)' : 'แตะจุด B (เป้าหมาย)'));
    b.appendChild(btn('ยกเลิก', endPick));
  }
  function endPick() { pick = null; var b = $('losbar'); if (b) b.remove(); }
  function handleClick(e) {
    if (!pick) return false;
    var k = pick;
    opt[k] = [e.lngLat.lng, e.lngLat.lat];
    endPick(); clearResult(); marks(); ctx.openSheet('terr');
    return true;
  }

  /* ---------- CSV ---------- */
  function csv() {
    var r = res;
    function pos(p) { return '"' + G.formatPoint(p[1], p[0], 'mgrs') + '",' + p[1].toFixed(6) + ',' + p[0].toFixed(6); }
    var out = ['รายงานแนวสายตา (ค่าประมาณจาก DEM ไม่รวมต้นไม้และอาคาร)', 'จุด,MGRS,ละติจูด,ลองจิจูด,สูงจากพื้น (ม.)', 'A,' + pos(r.a) + ',' + r.ha, 'B,' + pos(r.b) + ',' + r.hb,
      'ระยะ (ม.),' + Math.round(r.dist), 'มุมภาคกริด (องศา),' + r.az.toFixed(1), 'ผล,' + (r.ok ? 'มองเห็น' : 'ถูกบัง')];
    if (r.block) out.push('สันที่บังอยู่ที่ระยะ (ม.),' + Math.round(r.block.d));
    out.push('', 'ระยะจาก A (ม.),MGRS,ละติจูด,ลองจิจูด,ความสูงพื้น (ม.),พื้นมองเห็นจาก A');
    var step = Math.max(1, Math.round(r.pts.length / 400));
    r.pts.forEach(function (p, i) {
      if (i % step && i !== r.pts.length - 1) return;
      out.push(Math.round(p.d) + ',' + pos([p.lng, p.lat]) + ',' + Math.round(p.h) + ',' + (p.seen ? 'เห็น' : 'ไม่เห็น'));
    });
    return '\ufeff' + out.join('\r\n') + '\r\n';
  }

  /* ---------- กราฟภาคตัด ---------- */
  function profile(r) {
    var cv = el('canvas', 'width:100%;height:auto;display:block;background:#f6f8f5;border-radius:8px'), W = 600, H = 240;
    cv.width = W; cv.height = H;
    var c = cv.getContext('2d'), L = 84, R = 12, T = 14, B = 34, lo = Infinity, hi = -Infinity;
    r.pts.forEach(function (p) { lo = Math.min(lo, p.z); hi = Math.max(hi, p.z); });
    hi = Math.max(hi, r.eye, r.tz); lo -= 5; hi += 5;
    function X(d) { return L + d / r.dist * (W - L - R); }
    function Y(z) { return T + (hi - z) / (hi - lo) * (H - T - B); }
    c.beginPath(); c.moveTo(X(0), H - B); r.pts.forEach(function (p) { c.lineTo(X(p.d), Y(p.z)); }); c.lineTo(X(r.dist), H - B); c.closePath();
    c.fillStyle = '#c9b48f'; c.fill(); c.strokeStyle = '#7a5a2a'; c.lineWidth = 2; c.stroke();
    c.beginPath(); c.moveTo(X(0), Y(r.eye)); c.lineTo(X(r.dist), Y(r.tz)); c.setLineDash([9, 6]); c.strokeStyle = r.ok ? '#1b9e3e' : '#d61f1f'; c.lineWidth = 3; c.stroke(); c.setLineDash([]);
    if (r.block) { c.beginPath(); c.arc(X(r.block.d), Y(r.block.z), 8, 0, 7); c.fillStyle = '#d61f1f'; c.fill(); }
    c.fillStyle = '#222'; c.font = '20px sans-serif'; c.textAlign = 'right';
    c.fillText(Math.round(hi) + ' ม.', L - 6, T + 16); c.fillText(Math.round(lo) + ' ม.', L - 6, H - B);
    c.textAlign = 'left'; c.fillText('A', L, H - 10); c.textAlign = 'right'; c.fillText('B · ' + fmt(r.dist), W - R, H - 10);
    return cv;
  }
  function fmt(m) { return m >= 1000 ? (m / 1000).toFixed(2) + ' กม.' : Math.round(m) + ' ม.'; }

  /* ---------- แผงเมนู ---------- */
  function btn(t, fn, pri) { var x = el('button', 'flex:none;border:0;border-radius:9px;padding:8px 12px;font-size:14px;' + (pri ? 'background:#2e6b3f;color:#fff' : 'background:#e8efe9;color:#2e6b3f'), t); x.type = 'button'; x.onclick = fn; return x; }
  function row(list) { var r = el('div', 'display:flex;gap:8px;flex-wrap:wrap;margin:8px 0;align-items:center'); list.forEach(function (x) { r.appendChild(x); }); return r; }
  function select(label, opts, cur, fn) {
    var r = el('div', 'display:flex;align-items:center;gap:8px;margin:6px 0');
    r.appendChild(el('label', 'flex:0 0 110px;font-size:14px', label));
    var s = el('select', 'flex:1;min-width:0;font-size:16px;padding:8px;border:1px solid #ccc;border-radius:8px;background:#fff');
    opts.forEach(function (o) { var p = el('option', '', o[1]); p.value = o[0]; if (String(o[0]) === String(cur)) p.selected = true; s.appendChild(p); });
    s.onchange = function () { fn(s.value); }; r.appendChild(s); return r;
  }
  function rerender() { if (body && document.contains(body)) renderSheet(body); }
  function renderSheet(b) {
    body = b; b.innerHTML = '';
    b.appendChild(el('div', 'font-size:12px;color:#8a5a00;background:#fff6df;border-radius:8px;padding:8px', 'ค่าประมาณ: ข้อมูลความสูงห่างกันราว 30–40 ม. ไม่รวมต้นไม้และอาคาร ต้องตรวจกับภูมิประเทศจริง'));
    if (note) b.appendChild(el('div', 'font-size:14px;font-weight:700;margin:8px 0', note));

    b.appendChild(el('h4', 'margin:12px 0 4px', 'ความชัน'));
    b.appendChild(select('เกณฑ์', Object.keys(SLOPES).map(function (k) { return [k, SLOPES[k].name]; }), opt.preset, function (v) { opt.preset = v; removeLayer('los-slope'); rerender(); }));
    var lg = el('div', 'display:flex;gap:10px;flex-wrap:wrap;font-size:12px');
    SLOPES[opt.preset].cls.forEach(function (k) { var s = el('span', 'display:flex;align-items:center;gap:4px'); s.appendChild(el('i', 'width:14px;height:14px;border:1px solid #999;border-radius:3px;background:' + (k[1] ? 'rgb(' + k[1] + ')' : 'transparent'))); s.appendChild(el('span', '', k[2])); lg.appendChild(s); });
    b.appendChild(lg);
    b.appendChild(row([btn('ระบายความชันในจอนี้', slope, true), btn('เอาออก', function () { removeLayer('los-slope'); note = ''; rerender(); })]));

    b.appendChild(el('h4', 'margin:14px 0 4px', 'แนวสายตา และพื้นที่ที่มองเห็น'));
    [['a', 'A จุดตรวจการณ์'], ['b', 'B เป้าหมาย']].forEach(function (k) {
      var p = opt[k[0]];
      var t = el('div', 'flex:1;min-width:0;font-size:13px', k[1] + ': ' + (p ? G.formatPoint(p[1], p[0], ctx.prefs.fmt) : 'ยังไม่เลือก'));
      b.appendChild(row([t, btn('แตะแผนที่', function () { startPick(k[0]); }), btn('กลางจอ', function () { var c = ctx.map().getCenter(); opt[k[0]] = [c.lng, c.lat]; clearResult(); marks(); rerender(); })]));
    });
    var H = [[0, '0 ม.'], [1, '1 ม. (นั่ง/คุกเข่า)'], [2, '2 ม. (ยืน)'], [5, '5 ม.'], [10, '10 ม. (หอ/ต้นไม้)'], [30, '30 ม.'], [100, '100 ม. (อากาศยานต่ำ)']];
    b.appendChild(select('สูงตาที่ A', H, opt.ha, function (v) { opt.ha = +v; clearResult(); rerender(); }));
    b.appendChild(select('สูงเป้าที่ B', H, opt.hb, function (v) { opt.hb = +v; clearResult(); rerender(); }));
    b.appendChild(row([btn('ตรวจแนวสายตา A→B', los, true)]));
    b.appendChild(select('รัศมีมองจาก A', [[1, '1 กม.'], [2, '2 กม.'], [3, '3 กม.'], [5, '5 กม.'], [8, '8 กม.']], opt.radius, function (v) { opt.radius = +v; removeLayer('los-view'); rerender(); }));
    b.appendChild(row([btn('แสดงพื้นที่ที่มองเห็น', viewshed, true)]));

    if (res) {
      b.appendChild(el('div', 'font-size:16px;font-weight:700;margin:10px 0 4px;color:' + (res.ok ? '#1b7a32' : '#c31414'), res.ok ? '✓ A มองเห็น B' : '✕ A มองไม่เห็น B' + (res.block ? ' · ถูกบังโดยสันที่ระยะ ' + fmt(res.block.d) : '')));
      b.appendChild(el('div', 'font-size:13px;margin-bottom:4px', 'ระยะ ' + fmt(res.dist) + ' · มุมภาคกริด ' + res.az.toFixed(1) + '°' + (res.block ? ' · จุดบัง ' + G.formatPoint(res.block.lat, res.block.lng, ctx.prefs.fmt) : '')));
      b.appendChild(profile(res));
      b.appendChild(row([btn('ส่งออก CSV', function () { TrailExport.download({ name: 'los-report.csv', text: csv(), mime: 'text/csv' }); }), btn('ซ่อนแผงดูแผนที่', function () { ctx.closeSheet(); })]));
    }
    b.appendChild(row([btn('ล้างทั้งหมด', function () { opt.a = opt.b = null; clearResult(); removeLayer('los-slope'); marks(); rerender(); })]));
  }

  function init(c) { ctx = c; }

  root.TrailLos = { init: init, renderSheet: renderSheet, handleClick: handleClick, cancelPick: endPick, result: function () { return res; }, csv: csv, state: function () { return opt; } };
})(typeof self !== 'undefined' ? self : this);
