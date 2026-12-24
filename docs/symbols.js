// สัญลักษณ์ทางทหารบนแผนที่ (ทหารราบ รถถัง ปืนใหญ่ อากาศยาน ฯลฯ) แบ่งฝ่ายด้วยสีที่เห็นชัด
(function (root) {
  var G = TrailGeo;
  var KEY = 'trail_syms_v1';

  // สีที่ตัดกับแผนที่ (เขียว/น้ำตาลของป่าและภูเขา) เลือกให้แยกกันออกแม้พิมพ์ขาวดำเทา
  // shape/light = กรอบและพื้นแบบมาตรฐาน (ตามแนว MIL-STD-2525 / APP-6)
  var SIDES = [
    { id: 'blue', name: 'ฟ้า · ฝ่ายเรา', c: '#1e63ff', ic: '#ffffff', shape: 'rect', light: '#80e0ff' },
    { id: 'red', name: 'แดง · ข้าศึก', c: '#e5191b', ic: '#ffffff', shape: 'diamond', light: '#ff8080' },
    { id: 'orange', name: 'ส้ม · ฝ่ายร่วม/พันธมิตร', c: '#ff7a00', ic: '#000000', shape: 'rect', light: '#ffc080' },
    { id: 'green', name: 'เขียว · เป็นกลาง', c: '#008a3e', ic: '#ffffff', shape: 'square', light: '#aaffaa' },
    { id: 'magenta', name: 'ม่วงชมพู · ฝ่ายที่สาม/กรรมการ', c: '#d000d8', ic: '#ffffff', shape: 'square', light: '#ffb0ff' },
    { id: 'yellow', name: 'เหลือง · ไม่ทราบฝ่าย', c: '#ffe100', ic: '#000000', shape: 'quatre', light: '#ffff80' },
    { id: 'black', name: 'ดำ · อื่นๆ/เป้าหมาย', c: '#1c1c1c', ic: '#ffffff', shape: 'rect', light: '#d5d5d5' }
  ];
  var SIDE_BY = {};
  SIDES.forEach(function (s) { SIDE_BY[s.id] = s; });

  var GROUPS = [
    ['ดำเนินกลยุทธ์', [['inf', 'ทหารราบ'], ['apc', 'รถเกราะ/ราบยานเกราะ'], ['para', 'ส่งทางอากาศ (ร่ม)'], ['mount', 'ราบภูเขา'], ['marine', 'นาวิกโยธิน'], ['sof', 'รบพิเศษ'], ['tank', 'รถถัง'], ['rcn', 'ลาดตระเวน/ทหารม้า'], ['armrcn', 'ม.ลาดตระเวนยานเกราะ'], ['at', 'ต่อสู้รถถัง']]],
    ['ยิงสนับสนุน', [['art', 'ปืนใหญ่'], ['spart', 'ป.อัตตาจร'], ['rocket', 'จรวดหลายลำกล้อง'], ['mortar', 'เครื่องยิงลูกระเบิด'], ['aa', 'ต่อสู้อากาศยาน'], ['fo', 'ผู้ตรวจการณ์หน้า'], ['radar', 'เรดาร์']]],
    ['สนับสนุนการรบ / ช่วยรบ', [['eng', 'ทหารช่าง'], ['sig', 'สื่อสาร'], ['mi', 'ข่าวกรอง'], ['mp', 'สารวัตรทหาร'], ['cbrn', 'เคมี ชีวะ รังสี'], ['eod', 'เก็บกู้ระเบิด'], ['med', 'แพทย์'], ['sup', 'ส่งกำลังบำรุง'], ['maint', 'ซ่อมบำรุง'], ['trans', 'ขนส่ง']]],
    ['อากาศ / เรือ', [['ac', 'เครื่องบิน'], ['hel', 'ฮ. (เฮลิคอปเตอร์)'], ['avn', 'หน่วยบิน ฮ.'], ['uav', 'อากาศยานไร้คนขับ'], ['boat', 'เรือ']]],
    ['ที่ตั้ง', [['hq', 'ที่บังคับการ'], ['base', 'ที่ตั้ง/ค่ายทหาร'], ['op', 'ที่สังเกตการณ์/ด่าน']]]
  ];
  var TYPES = [];
  GROUPS.forEach(function (g) { g[1].forEach(function (t) { TYPES.push({ id: t[0], name: t[1] }); }); });
  var TYPE_BY = {};
  TYPES.forEach(function (t) { TYPE_BY[t.id] = t; });
  var SIZES = [['', 'ไม่ระบุ'], ['team', 'ชุด (Ø)'], ['squad', 'หมู่ (•)'], ['section', 'ตอน (••)'], ['plt', 'หมวด (•••)'], ['coy', 'กองร้อย (I)'], ['bn', 'กองพัน (II)'], ['rgt', 'กรม (III)'], ['bde', 'กองพลน้อย (X)'], ['div', 'กองพล (XX)'], ['corps', 'กองทัพน้อย (XXX)']];
  var SIZE_MARK = { team: 'o', squad: '.', section: '..', plt: '...', coy: 'I', bn: 'II', rgt: 'III', bde: 'X', div: 'XX', corps: 'XXX' };
  // กรอบ: [ครึ่งกว้าง, ครึ่งสูง, มุมเส้นทแยง x, y, ย่อสัญลักษณ์ข้างใน]
  var FRAME = { rect: [1, .7, 1, .7, 1], square: [.78, .78, .78, .78, .78], diamond: [1.05, 1.05, .525, .525, .7], quatre: [1, 1, .56, .56, .72] };

  var AC_POLY = [[0, -.62], [.1, -.2], [.7, .1], [.7, .2], [.1, .1], [.08, .4], [.28, .52], [.28, .6], [0, .52], [-.28, .6], [-.28, .52], [-.08, .4], [-.1, .1], [-.7, .2], [-.7, .1], [-.1, -.2]];
  var FONT = '"Sarabun","Noto Sans Thai",-apple-system,sans-serif';

  // วาดสัญลักษณ์ที่ตำแหน่ง (cx,cy) กว้าง w พิกเซล พร้อมขนาดหน่วยด้านบนและชื่อด้านล่าง
  // opt.std = กรอบมาตรฐาน (รูปกรอบตามฝ่าย พื้นอ่อน สัญลักษณ์ดำ) ไม่ใส่ = กล่องสีแบบเดิม · opt.size = ขนาดหน่วย
  function draw(c, type, sideId, cx, cy, w, label, opt) {
    opt = opt || {};
    var sd = SIDE_BY[sideId] || SIDES[0];
    var s = w / 2;
    var shape = opt.std ? sd.shape : 'rect', fr = FRAME[shape], hw = fr[0], hh = fr[1], dx = fr[2], dy = fr[3], k = fr[4];
    var ink = opt.std ? '#000000' : sd.ic, fill = opt.std ? sd.light : sd.c;
    function X(u) { return cx + u * s * k; }
    function Y(v) { return cy + v * s * k; }
    function path(pts) { c.beginPath(); pts.forEach(function (p, i) { if (i) c.lineTo(X(p[0]), Y(p[1])); else c.moveTo(X(p[0]), Y(p[1])); }); }
    function line(u1, v1, u2, v2) { path([[u1, v1], [u2, v2]]); c.stroke(); }
    function full(u1, v1, u2, v2) { c.beginPath(); c.moveTo(cx + u1 * s, cy + v1 * s); c.lineTo(cx + u2 * s, cy + v2 * s); c.stroke(); } // เส้นจรดกรอบ
    function cross() { full(-dx, -dy, dx, dy); full(-dx, dy, dx, -dy); }
    function oval(rx, ry) { c.beginPath(); c.ellipse(X(0), Y(0), rx * s * k, ry * s * k, 0, 0, 7); }
    function dot(u, v, r) { c.beginPath(); c.arc(X(u), Y(v), r * s * k, 0, 7); c.fill(); }
    function eng(v) { path([[-.5, v + .35], [-.5, v - .3], [-.3, v - .3], [-.3, v - .1], [.3, v - .1], [.3, v - .3], [.5, v - .3], [.5, v + .35]]); c.stroke(); }
    function word(t) { c.font = '700 ' + (s * k * (t.length > 3 ? .46 : .62)).toFixed(1) + 'px ' + FONT; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, cx, cy + s * .02); }
    function frame() {
      c.beginPath();
      if (shape === 'diamond') { c.moveTo(cx, cy - hh * s); c.lineTo(cx + hw * s, cy); c.lineTo(cx, cy + hh * s); c.lineTo(cx - hw * s, cy); c.closePath(); }
      else if (shape === 'quatre') {
        var a = .5 * s, r = .5 * s;
        c.arc(cx, cy - a, r, Math.PI, 2 * Math.PI); c.arc(cx + a, cy, r, -Math.PI / 2, Math.PI / 2); c.arc(cx, cy + a, r, 0, Math.PI); c.arc(cx - a, cy, r, Math.PI / 2, Math.PI * 1.5); c.closePath();
      } else c.rect(cx - hw * s, cy - hh * s, 2 * hw * s, 2 * hh * s);
    }
    c.save();
    c.lineJoin = 'round'; c.lineCap = 'round';
    // กรอบ: ขอบขาวหนา + พื้นสีฝ่าย + ขอบดำ
    frame();
    c.lineWidth = s * 0.26; c.strokeStyle = '#ffffff'; c.stroke();
    c.fillStyle = fill; c.fill();
    c.lineWidth = s * (opt.std ? 0.1 : 0.08); c.strokeStyle = '#000000'; c.stroke();
    // สัญลักษณ์ในกรอบ
    c.strokeStyle = ink; c.fillStyle = ink; c.lineWidth = s * (opt.std ? 0.11 : 0.13);
    switch (type) {
      case 'inf': cross(); break;
      case 'apc': cross(); oval(.55, .3); c.fillStyle = fill; c.fill(); c.stroke(); break;
      case 'para': cross(); c.beginPath(); c.arc(X(-.17), Y(.44), .17 * s * k, Math.PI, 2 * Math.PI); c.stroke(); c.beginPath(); c.arc(X(.17), Y(.44), .17 * s * k, Math.PI, 2 * Math.PI); c.stroke(); break;
      case 'mount': cross(); path([[-.3, .62], [0, .2], [.3, .62]]); c.closePath(); c.fill(); break;
      case 'marine': cross(); line(0, -.3, 0, .45); line(-.18, -.14, .18, -.14); c.beginPath(); c.arc(X(0), Y(.13), .32 * s * k, .15 * Math.PI, .85 * Math.PI); c.stroke(); break;
      case 'sof': word('SF'); break;
      case 'rcn': full(-dx, dy, dx, -dy); break;
      case 'tank': oval(.62, .34); c.stroke(); break;
      case 'armrcn': oval(.62, .34); c.stroke(); full(-dx, dy, dx, -dy); break;
      case 'at': full(-dx, dy, 0, -hh); full(0, -hh, dx, dy); break;
      case 'art': dot(0, 0, .3); break;
      case 'spart': oval(.66, .4); c.stroke(); dot(0, 0, .22); break;
      case 'rocket': dot(0, .26, .2); path([[-.3, -.02], [0, -.3], [.3, -.02]]); c.stroke(); path([[-.3, -.26], [0, -.54], [.3, -.26]]); c.stroke(); break;
      case 'mortar': c.beginPath(); c.arc(X(0), Y(.3), .16 * s * k, 0, 7); c.stroke(); line(0, .14, 0, -.45); path([[-.18, -.27], [0, -.46], [.18, -.27]]); c.stroke(); break;
      case 'aa': c.beginPath(); c.arc(X(0), Y(.35), .6 * s * k, Math.PI, 2 * Math.PI); c.stroke(); line(-.6, .35, .6, .35); break;
      case 'fo': path([[-.45, .32], [0, -.45], [.45, .32]]); c.closePath(); c.stroke(); dot(0, .07, .11); break;
      case 'radar': c.beginPath(); c.arc(X(.05), Y(-.05), .42 * s * k, .3 * Math.PI, 1.2 * Math.PI); c.stroke(); path([[-.5, .45], [-.1, .1], [.05, -.1], [.45, -.45]]); c.stroke(); break;
      case 'eng': eng(0); break;
      case 'sig': full(-dx, -dy, 0, .14); full(0, .14, 0, -.14); full(0, -.14, dx, dy); break;
      case 'mi': word('MI'); break;
      case 'mp': word('MP'); break;
      case 'cbrn': word('CBRN'); break;
      case 'eod': word('EOD'); break;
      case 'med': full(0, -hh, 0, hh); full(-hw, 0, hw, 0); break;
      case 'sup': full(-dx, dy * .45, dx, dy * .45); break;
      case 'maint': line(-.3, 0, .3, 0); c.beginPath(); c.arc(X(-.52), Y(0), .22 * s * k, -.35 * Math.PI, .35 * Math.PI); c.stroke(); c.beginPath(); c.arc(X(.52), Y(0), .22 * s * k, .65 * Math.PI, 1.35 * Math.PI); c.stroke(); break;
      case 'trans': c.beginPath(); c.arc(X(0), Y(0), .42 * s * k, 0, 7); c.stroke(); line(-.42, 0, .42, 0); line(0, -.42, 0, .42); line(-.3, -.3, .3, .3); line(-.3, .3, .3, -.3); break;
      case 'ac': path(AC_POLY); c.closePath(); c.fill(); break;
      case 'hel':
        line(-.8, -.45, .8, -.45); line(0, -.45, 0, -.2);
        c.beginPath(); c.ellipse(X(-.05), Y(.05), .36 * s * k, .2 * s * k, 0, 0, 7); c.fill();
        line(.3, .0, .8, -.18); line(.8, -.3, .8, -.05);
        break;
      case 'avn': path([[-.6, -.28], [.6, .28], [.6, -.28], [-.6, .28]]); c.closePath(); c.fill(); break;
      case 'uav': path([[-.7, -.3], [0, .02], [.7, -.3], [0, .34]]); c.closePath(); c.fill(); break;
      case 'boat': path([[-.65, 0], [.65, 0], [.4, .32], [-.4, .32]]); c.closePath(); c.fill(); line(0, 0, 0, -.45); line(-.25, -.2, .25, -.2); break;
      case 'hq':
        line(-.5, .55, -.5, -.55);
        path([[-.5, -.55], [.55, -.3], [-.5, -.05]]); c.closePath(); c.fill();
        break;
      case 'base': path([[-.55, .4], [0, -.4], [.55, .4]]); c.closePath(); c.stroke(); line(-.7, .4, .7, .4); break;
      case 'op':
        c.beginPath(); c.arc(X(0), Y(0), .3 * s * k, 0, 7); c.stroke();
        line(-.6, 0, .6, 0); line(0, -.6, 0, .6);
        break;
      default: break;
    }
    var mark = SIZE_MARK[opt.size];
    if (mark) sizeMark(c, mark, cx, cy - hh * s - s * 0.3, s);
    if (label) {
      var fs = Math.max(9, s * 0.7);
      c.font = '700 ' + fs.toFixed(1) + 'px ' + FONT;
      c.textAlign = 'center'; c.textBaseline = 'top';
      c.lineWidth = fs * 0.28; c.strokeStyle = '#ffffff';
      c.strokeText(label, cx, cy + hh * s + s * 0.16);
      c.fillStyle = '#000000';
      c.fillText(label, cx, cy + hh * s + s * 0.16);
    }
    c.restore();
  }
  // เครื่องหมายขนาดหน่วยเหนือกรอบ (วาดเป็นเส้น/จุด ไม่พึ่งฟอนต์)
  function sizeMark(c, mark, cx, y, s) {
    var n = mark.length, step = s * (mark.charAt(0) === 'X' ? 0.46 : 0.28), h = s * 0.19;
    [['#ffffff', s * 0.26, s * 0.08], ['#000000', s * 0.1, 0]].forEach(function (pass) {
      c.strokeStyle = c.fillStyle = pass[0]; c.lineWidth = pass[1];
      for (var i = 0; i < n; i++) {
        var x = cx + (i - (n - 1) / 2) * step, ch = mark.charAt(i);
        c.beginPath();
        if (ch === '.') { c.arc(x, y, s * 0.095 + pass[2], 0, 7); c.fill(); continue; }
        if (ch === 'o') { c.arc(x, y, h * 0.8, 0, 7); c.moveTo(x - h, y + h); c.lineTo(x + h, y - h); }
        else if (ch === 'I') { c.moveTo(x, y - h); c.lineTo(x, y + h); }
        else { c.moveTo(x - h, y - h); c.lineTo(x + h, y + h); c.moveTo(x - h, y + h); c.lineTo(x + h, y - h); }
        c.stroke();
      }
    });
  }

  /* ---------- ข้อมูลและเครื่องหมายบนแผนที่ ---------- */
  var ctx = null;
  var syms = [];
  var markers = {};
  var sel = null;
  var cur = { type: 'inf', side: 'blue', label: '', size: '', std: true };
  var tab = 'sym';
  var coordFmt = 'mgrs';

  function $(id) { return document.getElementById(id); }
  function load() { try { syms = JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) { syms = []; } }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(syms)); } catch (e) { ctx.toast('บันทึกสัญลักษณ์ไม่ได้ (พื้นที่เก็บข้อมูลเต็ม?)'); } }
  function find(id) { return syms.filter(function (s) { return s.id === id; })[0] || null; }

  function elFor(sym) {
    var fresh = sym.std || sym.size, dpr = 2, cw = 130, ch = fresh ? 68 : 48, cy = fresh ? 30 : 15;
    var cv = document.createElement('canvas');
    cv.width = cw * dpr; cv.height = ch * dpr;
    cv.style.width = cw + 'px'; cv.style.height = ch + 'px';
    cv.className = 'symmark';
    var c = cv.getContext('2d');
    c.scale(dpr, dpr);
    draw(c, sym.type, sym.side, cw / 2, cy, 36, sym.label, sym);
    return cv;
  }

  function mount(sym) {
    unmount(sym.id);
    var el = elFor(sym);
    var m = new maplibregl.Marker({ element: el, draggable: !TrailLock.locked(), offset: [0, sym.std || sym.size ? 4 : 9] }).setLngLat([sym.lng, sym.lat]).addTo(ctx.map());
    TrailLock.register(m);
    m.on('dragend', function () {
      var ll = m.getLngLat();
      sym.lat = ll.lat; sym.lng = ll.lng;
      save();
      renderSheet();
    });
    el.addEventListener('click', function (e) {
      e.stopPropagation();
      select(sym.id);
      ctx.showSheet('mil');
    });
    markers[sym.id] = m;
  }
  function unmount(id) { if (markers[id]) { markers[id].remove(); delete markers[id]; } }

  function init(c) {
    ctx = c;
    load();
    refresh();
    TrailProj.onChange(refresh);
  }

  function refresh() {
    syms.forEach(function (s) {
      if (TrailProj.isVisible(s)) { if (!markers[s.id]) mount(s); } else unmount(s.id);
    });
  }

  function select(id) {
    sel = id;
    var s = find(id);
    if (s) { cur.type = s.type; cur.side = s.side; cur.label = s.label || ''; cur.size = s.size || ''; cur.std = !!s.std; }
    tab = 'sym';
  }

  function place(latlng) {
    var s = { id: String(Date.now()) + Math.floor(Math.random() * 1000), type: cur.type, side: cur.side, label: cur.label, size: cur.size, std: cur.std, lat: latlng.lat, lng: latlng.lng, proj: TrailProj.active(), show: true };
    syms.push(s);
    save();
    mount(s);
    sel = s.id;
    return s;
  }

  function visible() { return syms.filter(function (s) { return TrailProj.isVisible(s); }); }

  /* ---------- แผงสัญลักษณ์ / พิมพ์ ---------- */
  var bodyEl = null;
  function renderSheet(body) {
    if (body) bodyEl = body;
    if (!bodyEl || !document.body.contains(bodyEl)) return;
    var h = '<div class="seg"><button id="tabSym" aria-pressed="' + (tab === 'sym') + '">สัญลักษณ์ทหาร</button><button id="tabPrt" aria-pressed="' + (tab === 'prt') + '">พิมพ์แผนที่ฝึก</button></div><div id="milBody"></div>';
    bodyEl.innerHTML = h;
    $('tabSym').onclick = function () { tab = 'sym'; renderSheet(); };
    $('tabPrt').onclick = function () { tab = 'prt'; renderSheet(); };
    if (tab === 'prt') TrailPrint.renderSheet($('milBody')); else renderSymTab($('milBody'));
  }

  function swatch(type, side, w, opt) {
    var cv = document.createElement('canvas');
    opt = opt || {};
    var dpr = 2, cw = w + 8, ch = (opt.std ? Math.round(w * 1.05) : Math.round(w * 0.7)) + (opt.size ? 16 : 8);
    cv.width = cw * dpr; cv.height = ch * dpr; cv.style.width = cw + 'px'; cv.style.height = ch + 'px';
    var c = cv.getContext('2d'); c.scale(dpr, dpr);
    draw(c, type, side, cw / 2, ch / 2 + (opt.size ? 4 : 0), opt.std ? w * 0.94 : w, '', opt);
    return cv;
  }

  function renderSymTab(box) {
    var sel16 = 'flex:1;min-width:0;font-size:16px;padding:8px;border:1px solid #ccc;border-radius:8px;background:#fff';
    function opts(list, v) { return list.map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === v ? ' selected' : '') + '>' + o[1] + '</option>'; }).join(''); }
    var h = '<div style="display:flex;justify-content:center" id="symPrev"></div>' +
      '<div class="field"><label style="flex:0 0 70px">รูปแบบ</label><select id="symStd" style="' + sel16 + '">' + opts([['1', 'มาตรฐาน (กรอบตามฝ่าย)'], ['', 'กล่องสี (แบบเดิม)']], cur.std ? '1' : '') + '</select></div>' +
      '<div class="field"><label style="flex:0 0 70px">ขนาดหน่วย</label><select id="symSize" style="' + sel16 + '">' + opts(SIZES, cur.size) + '</select></div>' +
      '<h4>ชนิด</h4><div id="symTypes"></div>' +
      '<h4>ฝ่าย (สี)</h4><div id="symSides" style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px"></div>' +
      '<div class="field"><label style="flex:0 0 70px">ชื่อ</label><input type="text" id="symLabel" placeholder="เช่น ร้อย.1, ม.1, A" style="flex:1;min-width:0;font-size:16px;padding:8px;border:1px solid #ccc;border-radius:8px"></div>' +
      '<div class="field"><label style="flex:0 0 70px">พิกัด</label><select id="symFmt" style="flex:1;min-width:0;font-size:16px;padding:8px;border:1px solid #ccc;border-radius:8px;background:#fff">' +
      G.FORMATS.map(function (f) { return '<option value="' + f + '"' + (f === coordFmt ? ' selected' : '') + '>' + G.FORMAT_NAMES[f] + '</option>'; }).join('') + '</select></div>' +
      '<div class="field"><input type="text" id="symCoord" style="flex:1;min-width:0;font-size:16px;padding:8px;border:1px solid #ccc;border-radius:8px"><button type="button" class="btn alt" id="symCur" style="flex:none;padding:8px 10px">กลางจอ</button></div>' +
      '<div class="btnrow"><button class="btn" id="symAdd">ปักสัญลักษณ์</button>' +
      (sel ? '<button class="btn alt" id="symUpd">บันทึกที่แก้ไข</button><button class="btn alt" id="symDel">ลบ</button>' : '') + '</div>' +
      '<h4>ที่ปักไว้ (' + syms.length + ')</h4><div id="symList"></div>';
    box.innerHTML = h;

    function again() { cur.label = $('symLabel').value; var sc = bodyEl.scrollTop; renderSymTab(box); bodyEl.scrollTop = sc; }
    $('symPrev').appendChild(swatch(cur.type, cur.side, 56, cur));
    $('symStd').onchange = function () { cur.std = !!this.value; again(); };
    $('symSize').onchange = function () { cur.size = this.value; again(); };
    var tg = $('symTypes');
    GROUPS.forEach(function (g) {
      var cap = document.createElement('div');
      cap.textContent = g[0]; cap.style.cssText = 'font-size:12px;color:#666;margin:8px 0 3px';
      tg.appendChild(cap);
      var grid = document.createElement('div');
      grid.style.cssText = 'display:grid;grid-template-columns:repeat(4,1fr);gap:6px';
      g[1].forEach(function (t) {
        var b = document.createElement('button');
        b.type = 'button'; b.dataset.type = t[0];
        b.style.cssText = 'border:2px solid ' + (cur.type === t[0] ? '#2e6b3f' : '#ddd') + ';background:#fff;border-radius:10px;padding:4px 2px;font-size:11px;line-height:1.2;color:#222';
        b.appendChild(swatch(t[0], cur.side, 40, { std: cur.std }));
        b.appendChild(document.createElement('br'));
        b.appendChild(document.createTextNode(t[1]));
        b.onclick = function () { cur.type = t[0]; again(); };
        grid.appendChild(b);
      });
      tg.appendChild(grid);
    });
    var sg = $('symSides');
    SIDES.forEach(function (s) {
      var b = document.createElement('button');
      b.type = 'button';
      b.style.cssText = 'border:2px solid ' + (cur.side === s.id ? '#000' : '#ddd') + ';background:#fff;border-radius:10px;padding:5px 3px;font-size:11px;line-height:1.2;color:#222;display:flex;align-items:center;gap:5px;text-align:left';
      var dot = document.createElement('span');
      dot.style.cssText = 'flex:none;width:18px;height:18px;border-radius:50%;border:2px solid #000;background:' + (cur.std ? s.light : s.c);
      b.appendChild(dot);
      b.appendChild(document.createTextNode(s.name));
      b.onclick = function () { cur.side = s.id; again(); };
      sg.appendChild(b);
    });
    G.bindCoord($('symCoord'), $('symFmt'), $('symCur'), function () { return ctx.map().getCenter(); }, function (f) { coordFmt = f; });
    $('symLabel').value = cur.label;
    $('symLabel').oninput = function () { cur.label = this.value; };

    $('symAdd').onclick = function () {
      cur.label = $('symLabel').value.trim();
      var txt = $('symCoord').value.trim();
      var ll;
      if (txt) {
        ll = G.parsePoint(txt);
        if (!ll) { ctx.toast('อ่านพิกัดไม่ได้ ตรวจรูปแบบ: ' + G.FORMAT_HINT[coordFmt]); return; }
      } else {
        var c = ctx.map().getCenter();
        ll = { lat: c.lat, lng: c.lng };
      }
      place(ll);
      if (txt) ctx.map().easeTo({ center: [ll.lng, ll.lat], duration: 500 });
      renderSymTab(box);
      ctx.toast('ปักแล้ว ลากสัญลักษณ์เพื่อย้ายตำแหน่งได้');
    };
    if (sel) {
      $('symUpd').onclick = function () {
        var s = find(sel);
        if (!s) return;
        s.type = cur.type; s.side = cur.side; s.size = cur.size; s.std = cur.std; s.label = $('symLabel').value.trim();
        save(); mount(s); renderSymTab(box);
      };
      $('symDel').onclick = function () {
        syms = syms.filter(function (x) { return x.id !== sel; });
        unmount(sel); sel = null; save(); renderSymTab(box);
      };
    }

    var list = $('symList');
    if (!syms.length) list.innerHTML = '<p class="note">ยังไม่มี เลือกชนิดกับฝ่าย แล้วกด "ปักสัญลักษณ์" (ปักที่กากบาทกลางจอ) จากนั้นลากย้ายได้ แตะสัญลักษณ์บนแผนที่เพื่อแก้ไข</p>';
    syms.forEach(function (s) {
      var row = document.createElement('div');
      row.className = 'prow';
      row.style.cssText = 'display:flex;align-items:center;gap:8px' + (s.id === sel ? ';background:#eef6f0' : '');
      row.appendChild(swatch(s.type, s.side, 34, s));
      var tx = document.createElement('div');
      tx.style.cssText = 'flex:1;font-size:13px;line-height:1.35';
      var tname = (TYPE_BY[s.type] || TYPES[0]).name;
      var b = document.createElement('b');
      b.textContent = (s.label || tname);
      tx.appendChild(b);
      tx.appendChild(document.createElement('br'));
      tx.appendChild(document.createTextNode(tname + ' · ' + SIDE_BY[s.side].name.split(' · ')[0] + ' · ' + G.formatPoint(s.lat, s.lng, ctx.prefs.fmt)));
      row.appendChild(tx);
      row.onclick = function () { select(s.id); ctx.map().easeTo({ center: [s.lng, s.lat], duration: 500 }); renderSymTab(box); };
      list.appendChild(row);
    });
    if (syms.length) {
      var del = document.createElement('button');
      del.className = 'btn alt'; del.style.marginTop = '8px'; del.textContent = 'ลบทั้งหมด';
      del.onclick = function () {
        if (!confirm('ลบสัญลักษณ์ทั้งหมด ' + syms.length + ' รายการ?')) return;
        syms.forEach(function (s) { unmount(s.id); });
        syms = []; sel = null; save(); renderSymTab(box);
      };
      list.appendChild(del);
    }
  }

  root.TrailSym = {
    items: function () { return syms; },
    commit: function () { save(); refresh(); },
    removeSym: function (id) { syms = syms.filter(function (x) { return x.id !== id; }); unmount(id); if (sel === id) sel = null; save(); },
    addRaw: function (list) { list.forEach(function (s) { syms.push(s); }); save(); refresh(); },
    init: init, renderSheet: renderSheet, draw: draw, list: visible, SIDES: SIDES, TYPES: TYPES, SIDE_BY: SIDE_BY, select: select };
})(typeof self !== 'undefined' ? self : this);
