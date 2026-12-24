// ส่งออกงานเป็น KMZ (Google Earth): สัญลักษณ์เป็นไอคอน กราฟิก เขต 3 มิติ หมุด เส้นทาง สิ่งปลูกสร้าง
// KMZ = ZIP (เก็บแบบไม่บีบอัด) ที่มี doc.kml และรูปไอคอน · ไม่ใช้ไลบรารีเสริม ใช้ออฟไลน์ได้
(function (root) {
  function esc(s) { return String(s === undefined || s === null ? '' : s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  // สี '#rrggbb' → aabbggrr ของ KML
  function kc(hex, a) {
    var m = /^#?([0-9a-f]{6})$/i.exec(String(hex)) || [0, '888888'];
    return (a || 'ff') + m[1].slice(4, 6) + m[1].slice(2, 4) + m[1].slice(0, 2);
  }
  function xy(p, alt) { return p[0].toFixed(6) + ',' + p[1].toFixed(6) + (alt === undefined ? '' : ',' + alt); }
  function coords(pts, alt) { return pts.map(function (p) { return xy(p, alt); }).join(' '); }

  function mark(name, hidden, style, geom, desc) {
    return '<Placemark><name>' + esc(name) + '</name>' + (hidden ? '<visibility>0</visibility>' : '') +
      (desc ? '<description>' + esc(desc) + '</description>' : '') + '<Style>' + style + '</Style>' + geom + '</Placemark>\n';
  }
  function point(p) { return '<Point><coordinates>' + xy(p) + '</coordinates></Point>'; }
  function lineStyle(c, w) { return '<LineStyle><color>' + kc(c) + '</color><width>' + w + '</width></LineStyle>'; }
  function polyStyle(c, a, outline) { return '<PolyStyle><color>' + kc(c, a) + '</color><outline>' + (outline ? 1 : 0) + '</outline></PolyStyle>'; }
  function textStyle(c) { return '<IconStyle><scale>0</scale></IconStyle><LabelStyle><color>' + kc(c) + '</color><scale>1</scale></LabelStyle>'; }
  function dotStyle(c) { return '<IconStyle><color>' + kc(c) + '</color><scale>0.9</scale><Icon><href>icons/dot.png</href></Icon><hotSpot x="0.5" y="0.5" xunits="fraction" yunits="fraction"/></IconStyle>'; }
  function lineGeom(pts) { return '<LineString><tessellate>1</tessellate><coordinates>' + coords(pts) + '</coordinates></LineString>'; }
  function face(ring) { return '<Polygon><altitudeMode>relativeToGround</altitudeMode><outerBoundaryIs><LinearRing><coordinates>' + ring.join(' ') + '</coordinates></LinearRing></outerBoundaryIs></Polygon>'; }
  // ก้อนที่มีความสูงล่าง-บน (ring ปิดแล้ว): ถ้าติดพื้นใช้ extrude ถ้าลอยต้องประกอบ หลังคา พื้น ผนัง
  function prism(ring, lo, hi) {
    if (!(lo > 0)) return '<Polygon><extrude>1</extrude><altitudeMode>relativeToGround</altitudeMode><outerBoundaryIs><LinearRing><coordinates>' + coords(ring, hi) + '</coordinates></LinearRing></outerBoundaryIs></Polygon>';
    var s = '<MultiGeometry>' + face(ring.map(function (p) { return xy(p, hi); })) + face(ring.map(function (p) { return xy(p, lo); }));
    for (var i = 1; i < ring.length; i++) {
      var a = ring[i - 1], b = ring[i];
      s += face([xy(a, lo), xy(b, lo), xy(b, hi), xy(a, hi), xy(a, lo)]);
    }
    return s + '</MultiGeometry>';
  }
  function folder(name, body) { return body ? '<Folder><name>' + esc(name) + '</name>\n' + body + '</Folder>\n' : ''; }

  /* ---------- ไอคอน PNG ---------- */
  function png(cv) {
    var b = atob(cv.toDataURL('image/png').split(',')[1]), u = new Uint8Array(b.length);
    for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
    return u;
  }
  function canvas(n) { var cv = document.createElement('canvas'); cv.width = cv.height = n; return cv; }
  function dotIcon() {
    var cv = canvas(64), c = cv.getContext('2d');
    c.beginPath(); c.arc(32, 32, 18, 0, 7); c.fillStyle = '#fff'; c.fill(); c.lineWidth = 6; c.strokeStyle = '#999'; c.stroke();
    return png(cv);
  }

  /* ---------- KML ---------- */
  function build(d) {
    var files = [], icons = {};
    var syms = (d.symbols || []).map(function (s) {
      var key = [s.type, s.side, s.std ? 's' : 'o', s.size || 'n'].join('-').replace(/[^\w-]/g, '');
      if (!icons[key]) {
        var cv = canvas(128);
        TrailSym.draw(cv.getContext('2d'), s.type, s.side, 64, 64, 64, '', s);
        files.push({ name: 'icons/' + key + '.png', data: png(cv) });
        icons[key] = true;
      }
      var t = TrailSym.TYPES.filter(function (y) { return y.id === s.type; })[0];
      var side = (TrailSym.SIDE_BY[s.side] || TrailSym.SIDES[0]).name.split(' · ')[1];
      return mark(s.label || '', s.show === false,
        '<IconStyle><scale>1.6</scale><Icon><href>icons/' + key + '.png</href></Icon><hotSpot x="0.5" y="0.5" xunits="fraction" yunits="fraction"/></IconStyle>',
        point([s.lng, s.lat]), (t ? t.name : '') + ' · ' + side);
    }).join('');

    var gfx = (d.graphics || []).map(function (it) {
      if (!it.pts || !it.pts.length) return '';
      var g = TrailTac.shapeOf(it), off = it.show === false, c = g.color, s = '';
      if (g.mode === 'point') return mark(g.text, off, dotStyle(c) + '<LabelStyle><color>' + kc(c) + '</color></LabelStyle>', point(g.labels[0]), g.name);
      if (g.vol) s += mark(g.text, off, lineStyle(c, 1) + polyStyle(c, '59', true), prism(g.line, +it.lo, +it.hi), g.name + ' · สูง ' + it.lo + '–' + it.hi + ' ม. จากพื้นดิน');
      else if (g.area) s += mark(g.text, off, lineStyle(c, 3) + polyStyle(c, '22', true), '<Polygon><tessellate>1</tessellate><outerBoundaryIs><LinearRing><coordinates>' + coords(g.line) + '</coordinates></LinearRing></outerBoundaryIs></Polygon>', g.name);
      else s += mark(g.text, off, lineStyle(c, 3), lineGeom(g.line), g.name);
      if (g.text) g.labels.forEach(function (p) { s += mark(g.text, off, textStyle(c), point(p)); });
      return s;
    }).join('');

    var pins = (d.pins || []).map(function (p) { return mark(p.name, p.show === false, dotStyle('#ff8a00'), point([p.lng, p.lat])); }).join('');

    var routes = (d.routes || []).map(function (r) {
      var pts = [];
      (r.legs || []).forEach(function (l, i) { l.pts.forEach(function (p, j) { if (i === 0 || j > 0) pts.push(p); }); });
      var s = pts.length > 1 ? mark(r.name, r.show === false, lineStyle('#7b2cbf', 4), lineGeom(pts)) : '';
      (r.wps || []).forEach(function (w, i) { s += mark(w.name || (r.name + ' ' + (i + 1)), r.show === false, dotStyle('#7b2cbf'), point([w.lng, w.lat])); });
      return s;
    }).join('');

    var structs = (d.structs || []).map(function (it) {
      var list = it.pts && it.pts.length ? TrailStruct.tiers(it) : [];
      return folder(it.name || 'สิ่งปลูกสร้าง', list.map(function (t) {
        return mark(it.name || '', it.show === false, lineStyle(t.c, 1) + polyStyle(t.c, 'ee', true), prism(t.poly.concat([t.poly[0]]), t.base, t.h));
      }).join(''));
    }).join('');

    var kml = '<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document>\n<name>' + esc(d.name) + '</name>\n' +
      folder('สัญลักษณ์', syms) + folder('กราฟิก', gfx) + folder('หมุด', pins) + folder('เส้นทาง', routes) + folder('สิ่งปลูกสร้าง', structs) +
      '</Document></kml>\n';
    if (kml.indexOf('icons/dot.png') >= 0) files.push({ name: 'icons/dot.png', data: dotIcon() });
    files.unshift({ name: 'doc.kml', data: new TextEncoder().encode(kml) });
    return zip(files);
  }

  /* ---------- ZIP (store) ---------- */
  var CRC = [];
  for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; CRC[n] = c >>> 0; }
  function crc32(u) { var c = 0xffffffff; for (var i = 0; i < u.length; i++) c = CRC[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
  function zip(files) {
    var parts = [], dir = [], off = 0, size = 0;
    function head(len, fields) {
      var b = new Uint8Array(len), v = new DataView(b.buffer);
      fields.forEach(function (f) { if (f[2] === 4) v.setUint32(f[0], f[1], true); else v.setUint16(f[0], f[1], true); });
      return b;
    }
    files.forEach(function (f) {
      var name = new TextEncoder().encode(f.name), crc = crc32(f.data), len = f.data.length;
      var lo = head(30, [[0, 0x04034b50, 4], [4, 20], [6, 0x800], [12, 0x21], [14, crc, 4], [18, len, 4], [22, len, 4], [26, name.length]]);
      parts.push(lo, name, f.data);
      dir.push(head(46, [[0, 0x02014b50, 4], [4, 20], [6, 20], [8, 0x800], [14, 0x21], [16, crc, 4], [20, len, 4], [24, len, 4], [28, name.length], [42, off, 4]]), name);
      off += 30 + name.length + len;
    });
    dir.forEach(function (x) { size += x.length; });
    var end = head(22, [[0, 0x06054b50, 4], [8, files.length], [10, files.length], [12, size, 4], [16, off, 4]]);
    return new Blob(parts.concat(dir, [end]), { type: 'application/vnd.google-earth.kmz' });
  }

  root.TrailKmz = { build: build };
})(typeof self !== 'undefined' ? self : this);
