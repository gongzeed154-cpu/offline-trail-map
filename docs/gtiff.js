// นำเข้า GeoTIFF (แผนที่ระวาง / ภาพถ่ายทางอากาศ / DEM เป็นภาพเทา) แล้ววางตามพิกัดในไฟล์ · ทำในเครื่องทั้งหมด ใช้ออฟไลน์ได้
// รองรับ: WGS84 ละติจูด-ลองจิจูด, Web Mercator, UTM WGS84, UTM/ละติจูด Indian 1975 (แผนที่ไทยรุ่นเก่า), Transverse Mercator ที่กำหนดเอง
// ผลเป็นระเบียนเดียวกับ "แผนที่กระดาษ" (paper.js) จึงซ่อน/แสดง ปรับความโปร่งใส และพิมพ์ได้เหมือนกัน
(function (root) {
  var MAX_SIDE = 4096, D2R = Math.PI / 180;
  var WGS84 = { a: 6378137, f: 1 / 298.257223563 };
  var EVEREST = { a: 6377276.345, f: 1 / 300.8017 }; // Everest 1830 (1937) ใช้กับ Indian 1975
  var lib = null;

  function loadLib() {
    if (root.GeoTIFF) return Promise.resolve(root.GeoTIFF);
    if (lib) return lib;
    lib = new Promise(function (res, rej) {
      var s = document.createElement('script');
      s.src = './lib/geotiff.js';
      s.onload = function () { res(root.GeoTIFF); };
      s.onerror = function () { lib = null; s.remove(); rej(new Error('โหลดตัวอ่าน TIFF ไม่ได้ ต่ออินเทอร์เน็ตแล้วเปิดแอพใหม่หนึ่งครั้ง')); };
      document.head.appendChild(s);
    });
    return lib;
  }

  /* ---------- ระบบพิกัด → WGS84 ---------- */
  // Indian 1975 → WGS84 ค่าของประเทศไทย (EPSG: Indian 1975 to WGS 84 (4), คลาดเคลื่อนราว 3 ม.)
  function indianToWgs(lng, lat) {
    var e2 = EVEREST.f * (2 - EVEREST.f), p = lat * D2R, l = lng * D2R;
    var N = EVEREST.a / Math.sqrt(1 - e2 * Math.sin(p) * Math.sin(p));
    var x = N * Math.cos(p) * Math.cos(l), y = N * Math.cos(p) * Math.sin(l), z = N * (1 - e2) * Math.sin(p);
    var S = D2R / 3600, rx = 0.5 * S, ry = 1.6 * S, rz = -2.8 * S, m = 1 + 2.1e-6;
    var X = 293 + m * (x - rz * y + ry * z), Y = 836 + m * (rz * x + y - rx * z), Z = 318 + m * (-ry * x + rx * y + z);
    var we2 = WGS84.f * (2 - WGS84.f), r = Math.hypot(X, Y), phi = Math.atan2(Z, r * (1 - we2));
    for (var i = 0; i < 5; i++) { var n = WGS84.a / Math.sqrt(1 - we2 * Math.sin(phi) * Math.sin(phi)); phi = Math.atan2(Z + we2 * n * Math.sin(phi), r); }
    return [Math.atan2(Y, X) / D2R, phi / D2R];
  }
  // Transverse Mercator ย้อนกลับ (Snyder) คืน [lng, lat] บนรูปทรงโลกเดียวกัน
  function tmInverse(E, N, t) {
    var a = t.ell.a, e2 = t.ell.f * (2 - t.ell.f), ep = e2 / (1 - e2), e1 = (1 - Math.sqrt(1 - e2)) / (1 + Math.sqrt(1 - e2));
    function arc(p) { return a * ((1 - e2 / 4 - 3 * e2 * e2 / 64 - 5 * e2 * e2 * e2 / 256) * p - (3 * e2 / 8 + 3 * e2 * e2 / 32 + 45 * e2 * e2 * e2 / 1024) * Math.sin(2 * p) + (15 * e2 * e2 / 256 + 45 * e2 * e2 * e2 / 1024) * Math.sin(4 * p) - 35 * e2 * e2 * e2 / 3072 * Math.sin(6 * p)); }
    var M = arc(t.lat0 * D2R) + (N - t.fn) / t.k0, mu = M / (a * (1 - e2 / 4 - 3 * e2 * e2 / 64 - 5 * e2 * e2 * e2 / 256));
    var p1 = mu + (3 * e1 / 2 - 27 * e1 * e1 * e1 / 32) * Math.sin(2 * mu) + (21 * e1 * e1 / 16 - 55 * Math.pow(e1, 4) / 32) * Math.sin(4 * mu) + 151 * e1 * e1 * e1 / 96 * Math.sin(6 * mu) + 1097 * Math.pow(e1, 4) / 512 * Math.sin(8 * mu);
    var s = Math.sin(p1), c = Math.cos(p1), C = ep * c * c, T = Math.tan(p1) * Math.tan(p1);
    var n1 = a / Math.sqrt(1 - e2 * s * s), r1 = a * (1 - e2) / Math.pow(1 - e2 * s * s, 1.5), D = (E - t.fe) / (n1 * t.k0);
    var lat = p1 - n1 * Math.tan(p1) / r1 * (D * D / 2 - (5 + 3 * T + 10 * C - 4 * C * C - 9 * ep) * Math.pow(D, 4) / 24 + (61 + 90 * T + 298 * C + 45 * T * T - 252 * ep - 3 * C * C) * Math.pow(D, 6) / 720);
    var lng = (D - (1 + 2 * T + C) * Math.pow(D, 3) / 6 + (5 - 2 * C + 28 * T - 3 * C * C + 8 * ep + 24 * T * T) * Math.pow(D, 5) / 120) / c;
    return [t.lon0 + lng / D2R, lat / D2R];
  }
  function utm(zone, south, ell) { return { ell: ell, lat0: 0, lon0: zone * 6 - 183, k0: 0.9996, fe: 500000, fn: south ? 1e7 : 0 }; }

  // คืน { name, fn: (x, y) -> [lng, lat] WGS84 }
  function crsByCode(code) {
    var t;
    if (code === 4326 || code === 4269 || code === 4258) return { name: 'WGS84 ละติจูด-ลองจิจูด', fn: function (x, y) { return [x, y]; } };
    if (code === 4240) return { name: 'Indian 1975 ละติจูด-ลองจิจูด', fn: indianToWgs };
    if (code === 3857 || code === 900913) return { name: 'Web Mercator', fn: function (x, y) { return [x / WGS84.a / D2R, Math.atan(Math.sinh(y / WGS84.a)) / D2R]; } };
    if ((code >= 32601 && code <= 32660) || (code >= 32701 && code <= 32760)) {
      var z = code % 100; t = utm(z, code > 32700, WGS84);
      return { name: 'WGS84 UTM ' + z + (code > 32700 ? 'S' : 'N'), fn: function (x, y) { return tmInverse(x, y, t); } };
    }
    if (code === 24047 || code === 24048) {
      t = utm(code - 24000, false, EVEREST);
      return { name: 'Indian 1975 UTM ' + (code - 24000) + 'N', fn: function (x, y) { var p = tmInverse(x, y, t); return indianToWgs(p[0], p[1]); } };
    }
    return null;
  }

  function detectCrs(keys) {
    keys = keys || {};
    var pc = keys.ProjectedCSTypeGeoKey, gc = keys.GeographicTypeGeoKey, indian = gc === 4240 || Math.abs((keys.GeogSemiMajorAxisGeoKey || 0) - EVEREST.a) < 1;
    if (pc && pc !== 32767) return crsByCode(pc);
    if (keys.ProjCoordTransGeoKey === 1) { // Transverse Mercator ที่กำหนดค่าเอง
      var t = { ell: indian ? EVEREST : WGS84, lat0: keys.ProjNatOriginLatGeoKey || 0, lon0: keys.ProjNatOriginLongGeoKey, k0: keys.ProjScaleAtNatOriginGeoKey || 1, fe: keys.ProjFalseEastingGeoKey || 0, fn: keys.ProjFalseNorthingGeoKey || 0 };
      if (typeof t.lon0 !== 'number' || (keys.ProjLinearUnitsGeoKey && keys.ProjLinearUnitsGeoKey !== 9001)) return null;
      return { name: (indian ? 'Indian 1975' : 'WGS84') + ' Transverse Mercator', fn: function (x, y) { var p = tmInverse(x, y, t); return indian ? indianToWgs(p[0], p[1]) : p; } };
    }
    if (keys.ProjectionGeoKey || pc === 32767) return null;
    return gc && gc !== 32767 ? crsByCode(gc) : null;
  }

  /* ---------- อ่านไฟล์ ---------- */
  function tag(img, name) {
    var fd = img.fileDirectory;
    return Promise.resolve(fd.hasTag && !fd.hasTag(name) ? undefined : fd.loadValue(name));
  }
  // แปลงพิกเซล (มุมซ้ายบนของภาพเต็ม = 0,0) เป็นพิกัดในระบบของไฟล์
  function affine(img, keys) {
    return Promise.all([tag(img, 'ModelTransformation'), tag(img, 'ModelTiepoint'), tag(img, 'ModelPixelScale')]).then(function (v) {
      var m = v[0], tie = v[1], sc = v[2], half = keys && keys.GTRasterTypeGeoKey === 2 ? 0.5 : 0; // PixelIsPoint
      if (m && m.length >= 8) return function (c, r) { c -= half; r -= half; return [m[0] * c + m[1] * r + m[3], m[4] * c + m[5] * r + m[7]]; };
      if (tie && tie.length >= 6 && sc && sc.length >= 2) return function (c, r) { return [tie[3] + (c - half - tie[0]) * sc[0], tie[4] - (r - half - tie[1]) * sc[1]]; };
      return null;
    });
  }

  // ย่อภาพลงผืนผ้าใบ ทีละแถบ (ไม่โหลดทั้งภาพเข้าหน่วยความจำ)
  function raster(tiff, full, onStatus) {
    var W = full.getWidth(), H = full.getHeight(), k = Math.min(1, MAX_SIDE / Math.max(W, H));
    var w = Math.max(1, Math.round(W * k)), h = Math.max(1, Math.round(H * k));
    // ถ้าไฟล์มีภาพย่อในตัว (overview) ใช้ภาพเล็กสุดที่ยังละเอียดพอ
    return tiff.getImageCount().then(function (n) {
      var jobs = [];
      for (var i = 1; i < n; i++) jobs.push(tiff.getImage(i));
      return Promise.all(jobs);
    }).then(function (others) {
      var img = full;
      others.forEach(function (o) {
        var sub = o.fileDirectory.getValue('NewSubfileType') || 0, ow = o.getWidth();
        if (!(sub & 4) && ow >= w && ow < img.getWidth() && Math.abs(o.getHeight() / ow - H / W) < 0.02) img = o;
      });
      var sw = img.getWidth(), sh = img.getHeight(), spp = img.getSamplesPerPixel(), bits = img.getBitsPerSample();
      var pi = img.fileDirectory.getValue('PhotometricInterpretation');
      var tileH = img.getTileHeight(), tileW = img.getTileWidth();
      if (tileW * tileH * spp * Math.max(1, bits / 8) > 3e8) throw new Error('ไฟล์นี้บีบอัดเป็นก้อนเดียวใหญ่เกินไปสำหรับมือถือ ให้บันทึกใหม่แบบแบ่งไทล์ (tiled GeoTIFF)');
      var chunk = Math.max(tileH, Math.floor(4e6 / sw / tileH) * tileH) || tileH;
      var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      var ctx = cv.getContext('2d');
      var gray = spp === 1 && pi !== 3, nodata = img.getGDALNoData ? img.getGDALNoData() : null;
      var range = null;

      function stretch() { // ภาพค่าเดียวที่ไม่ใช่ 8 บิต (เช่น DEM): หาช่วงค่าจากภาพย่อ
        if (!gray || bits === 8 || bits === 1) return Promise.resolve();
        var tw = Math.min(512, sw), th = Math.max(1, Math.round(tw * sh / sw));
        if (sw * sh > 4e7) return Promise.reject(new Error('ไฟล์ค่าความสูง/16 บิตใหญ่เกินไป ให้ตัดพื้นที่หรือย่อก่อน'));
        return img.readRasters({ width: tw, height: th }).then(function (r) {
          var d = r[0], lo = Infinity, hi = -Infinity;
          for (var i = 0; i < d.length; i++) { var v = d[i]; if (v === nodata || !isFinite(v) || v < -1e4) continue; if (v < lo) lo = v; if (v > hi) hi = v; }
          range = [lo, Math.max(1e-6, hi - lo)];
        });
      }
      function paint(y0, y1) {
        var win = [0, y0, sw, y1], n = sw * (y1 - y0);
        var out = new ImageData(sw, y1 - y0), d = out.data;
        var job;
        if (gray) {
          job = img.readRasters({ window: win, samples: [0] }).then(function (r) {
            var s = r[0], max = bits === 1 ? 1 : 255;
            for (var i = 0; i < n; i++) {
              var v = s[i], g;
              if (range) g = (v - range[0]) / range[1] * 255; else g = v * 255 / max;
              if (pi === 0) g = 255 - g; // WhiteIsZero
              d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = g;
              d[i * 4 + 3] = v === nodata || (range && (!isFinite(v) || v < -1e4)) ? 0 : 255;
            }
          });
        } else if (pi === 2 && spp >= 3) {
          var ss = spp >= 4 ? [0, 1, 2, 3] : [0, 1, 2];
          job = img.readRasters({ window: win, samples: ss }).then(function (r) {
            var sc = bits > 8 ? 255 / (Math.pow(2, bits) - 1) : 1;
            for (var i = 0; i < n; i++) {
              d[i * 4] = r[0][i] * sc; d[i * 4 + 1] = r[1][i] * sc; d[i * 4 + 2] = r[2][i] * sc;
              d[i * 4 + 3] = ss.length === 4 ? r[3][i] * sc : (nodata !== null && r[0][i] === nodata && r[1][i] === nodata && r[2][i] === nodata ? 0 : 255);
            }
          });
        } else { // จานสี / YCbCr (JPEG) / CMYK
          job = img.readRGB({ window: win, interleave: true }).then(function (s) {
            var sc = bits > 8 && pi !== 3 ? 255 / (Math.pow(2, bits) - 1) : 1;
            var step = Math.round(s.length / n);
            for (var i = 0; i < n; i++) { d[i * 4] = s[i * step] * sc; d[i * 4 + 1] = s[i * step + 1] * sc; d[i * 4 + 2] = s[i * step + 2] * sc; d[i * 4 + 3] = 255; }
          });
        }
        return job.then(function () {
          var tmp = document.createElement('canvas'); tmp.width = sw; tmp.height = y1 - y0;
          tmp.getContext('2d').putImageData(out, 0, 0);
          // ขอบแถบตรงกับพิกเซลเต็มของผลลัพธ์ กันรอยต่อ
          var a = Math.round(y0 * h / sh), b = Math.round(y1 * h / sh);
          if (b > a) ctx.drawImage(tmp, 0, 0, sw, y1 - y0, 0, a, w, b - a);
          tmp.width = tmp.height = 0;
        });
      }
      return stretch().then(function () {
        var p = Promise.resolve();
        for (var y = 0; y < sh; y += chunk) (function (y) {
          p = p.then(function () { onStatus('อ่านภาพ ' + Math.round(y / sh * 100) + '%…'); return paint(y, Math.min(sh, y + chunk)); });
        })(y);
        return p.then(function () { return cv; });
      });
    });
  }

  /* ---------- วางตามพิกัด: ดัดเป็น Web Mercator ด้วยตาข่ายสามเหลี่ยม ---------- */
  function warp(src, toLL, W, H) {
    var G = 16, pts = [], i, j, x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (j = 0; j <= G; j++) for (i = 0; i <= G; i++) {
      var ll = toLL(W * i / G, H * j / G);
      if (!(Math.abs(ll[0]) <= 180 && Math.abs(ll[1]) < 85)) throw new Error('พิกัดในไฟล์อยู่นอกโลก อาจระบุระบบพิกัดผิด ลองเลือกระบบพิกัดเอง');
      var mx = (ll[0] + 180) / 360, s = Math.sin(ll[1] * D2R), my = 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI);
      pts.push([mx, my]); x0 = Math.min(x0, mx); x1 = Math.max(x1, mx); y0 = Math.min(y0, my); y1 = Math.max(y1, my);
    }
    // ความละเอียดใกล้เคียงต้นฉบับ แต่ไม่เกิน MAX_SIDE
    var diag = Math.hypot(pts[pts.length - 1][0] - pts[0][0], pts[pts.length - 1][1] - pts[0][1]);
    var k = Math.min(Math.hypot(src.width, src.height) / diag, MAX_SIDE / Math.max(x1 - x0, y1 - y0));
    var cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.round((x1 - x0) * k)); cv.height = Math.max(1, Math.round((y1 - y0) * k));
    var c = cv.getContext('2d');
    function P(i, j) { var p = pts[j * (G + 1) + i]; return [(p[0] - x0) * k, (p[1] - y0) * k]; }
    function S(i, j) { return [src.width * i / G, src.height * j / G]; }
    function tri(s0, s1, s2, d0, d1, d2) {
      var ux = s1[0] - s0[0], uy = s1[1] - s0[1], vx = s2[0] - s0[0], vy = s2[1] - s0[1], det = ux * vy - vx * uy;
      var a = ((d1[0] - d0[0]) * vy - (d2[0] - d0[0]) * uy) / det, b = ((d1[1] - d0[1]) * vy - (d2[1] - d0[1]) * uy) / det;
      var cc = ((d2[0] - d0[0]) * ux - (d1[0] - d0[0]) * vx) / det, d = ((d2[1] - d0[1]) * ux - (d1[1] - d0[1]) * vx) / det;
      var gx = (d0[0] + d1[0] + d2[0]) / 3, gy = (d0[1] + d1[1] + d2[1]) / 3;
      c.save();
      c.beginPath();
      [d0, d1, d2].forEach(function (p, n) { // ขยายสามเหลี่ยมออกเล็กน้อยกันรอยต่อ
        var dx = p[0] - gx, dy = p[1] - gy, len = Math.hypot(dx, dy) || 1;
        c[n ? 'lineTo' : 'moveTo'](p[0] + dx / len * 0.8, p[1] + dy / len * 0.8);
      });
      c.closePath(); c.clip();
      c.setTransform(a, b, cc, d, d0[0] - a * s0[0] - cc * s0[1], d0[1] - b * s0[0] - d * s0[1]);
      var bx = Math.max(0, Math.floor(Math.min(s0[0], s1[0], s2[0])) - 2), by = Math.max(0, Math.floor(Math.min(s0[1], s1[1], s2[1])) - 2);
      var bw = Math.min(src.width - bx, Math.ceil(src.width / G) + 4), bh = Math.min(src.height - by, Math.ceil(src.height / G) + 4);
      c.drawImage(src, bx, by, bw, bh, bx, by, bw, bh);
      c.restore();
    }
    for (j = 0; j < G; j++) for (i = 0; i < G; i++) {
      tri(S(i, j), S(i + 1, j), S(i, j + 1), P(i, j), P(i + 1, j), P(i, j + 1));
      tri(S(i + 1, j + 1), S(i, j + 1), S(i + 1, j), P(i + 1, j + 1), P(i, j + 1), P(i + 1, j));
    }
    function lng(mx) { return mx * 360 - 180; }
    function lat(my) { return Math.atan(Math.sinh(Math.PI * (1 - 2 * my))) / D2R; }
    var box = { w: lng(x0), e: lng(x0 + cv.width / k), n: lat(y0), s: lat(y0 + cv.height / k) };
    return { canvas: cv, box: box, coords: [[box.w, box.n], [box.e, box.n], [box.e, box.s], [box.w, box.s]] };
  }

  // force = รหัส EPSG ที่ผู้ใช้เลือกเอง (0 = อ่านจากไฟล์) · คืน Promise<ระเบียนแผนที่>
  function read(file, force, onStatus) {
    onStatus = onStatus || function () {};
    var tiff, full, keys;
    onStatus('เปิดไฟล์…');
    return loadLib().then(function (G) { return G.fromBlob(file); })
      .then(function (t) { tiff = t; return tiff.getImage(0); }, function () { throw new Error('เปิดไม่ได้ ไฟล์นี้ไม่ใช่ TIFF'); })
      .then(function (img) { full = img; return full.getGeoKeys(); })
      .then(function (k) { keys = k || {}; return affine(full, keys); })
      .then(function (tr) {
        if (!tr) throw new Error('ไฟล์นี้ไม่มีข้อมูลตำแหน่ง (ไม่ใช่ GeoTIFF) ใช้ "นำเข้าแผนที่กระดาษ" แล้วแตะ 4 มุมแทน');
        var crs = force ? crsByCode(force) : detectCrs(keys);
        if (!crs && !force) {
          var o = tr(0, 0);
          if (!Object.keys(keys).length && Math.abs(o[0]) <= 180 && Math.abs(o[1]) <= 90) crs = crsByCode(4326);
        }
        if (!crs) throw new Error('ไม่รู้จักระบบพิกัดของไฟล์ (' + (keys.ProjectedCSTypeGeoKey || keys.GeographicTypeGeoKey || 'ไม่ระบุ') + ') ลองเลือกระบบพิกัดเองแล้วนำเข้าใหม่');
        return raster(tiff, full, onStatus).then(function (src) {
          var fw = full.getWidth(), fh = full.getHeight();
          onStatus('วางตามพิกัด…');
          var w = warp(src, function (x, y) {
            var m = tr(x / src.width * fw, y / src.height * fh);
            return crs.fn(m[0], m[1]);
          }, src.width, src.height);
          src.width = src.height = 0;
          return new Promise(function (res, rej) {
            w.canvas.toBlob(function (blob) {
              w.canvas.width = w.canvas.height = 0;
              if (!blob) { rej(new Error('สร้างภาพไม่ได้ (หน่วยความจำเครื่องไม่พอ)')); return; }
              res({ id: 'g' + Date.now(), name: file.name.replace(/\.tiff?$/i, ''), blob: blob, coords: w.coords, box: w.box, opacity: 1, on: true, crs: crs.name, scaled: Math.max(fw, fh) > MAX_SIDE });
            }, 'image/png');
          });
        });
      });
  }

  root.TrailGTiff = {
    read: read, crsByCode: crsByCode,
    CHOICES: [[0, 'อ่านจากไฟล์ (ปกติ)'], [32647, 'WGS84 UTM 47N'], [32648, 'WGS84 UTM 48N'], [24047, 'Indian 1975 UTM 47N'], [24048, 'Indian 1975 UTM 48N'], [4326, 'WGS84 ละติจูด-ลองจิจูด']]
  };
})(typeof self !== 'undefined' ? self : this);
