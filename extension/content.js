/* VH SHOP · Send to overlay — Chrome extension (v1.3.1)
   Wakes up only on a Vrich page that shows the stock list (.monitor-item rows, same reader as VHM's bookmarklet).
   v1.3: the code typed in the Vrich search wins when the search shows more than one code (4D also shows 14D);
         other matches → pick list · colour names drop product words (POWER BANK សរ → សរ) ·
         stock on stream updates by itself when Vrich numbers change (sold-out colours/sizes leave the card).
   v1.3.1: numbers with commas (QTY 1,554) read again · ⚖ weight boxes on the card (one per size in stock, or one for the item),
           typed by staff, remembered per code in kv/vhshop_w:{CODE}, sent as item.weights {size: text}.
   When the Vrich search leaves ONE code on the page (or the code typed exactly), a card pops up:
     photo (if saved on Prep) · price · colours in stock · label + position · Send (Ctrl+Enter, Alt+1..5 = position)
   The VH SHOP button bottom-right opens what is on stream now: remove a card, Refresh stock.
   Writes only kv/vhshop_overlay_pics and kv/vhshop_overlay_text (Firebase vhm-catalog). Never touches VHM's live_* keys. */
(function () {
  'use strict';
  if (window.__vhshopExt) return; window.__vhshopExt = true;

  var API = 'https://firestore.googleapis.com/v1/projects/vhm-catalog/databases/(default)/documents/kv/';
  var AK = '?key=AIzaSyDDQp5_gvuRdX0flKQ3gm3zXJM_SXWUJSE';
  var LABELS = ['កងដៃ','កន្សែង','កម្រាល','កម្រាលជូតជើង','កម្រាលពូក','កាបូប','កែវទឹក','ក្រវិល','ក្រែម','ខោលើខ្លួន','ខោលើដៃ','ខោខាងក្រោយ','ខោADMIN','ខោលីអូស្រី','ខោលីអូប្រុស','ខោលីអូក្មេងស្រី','ខោលីអូក្មេងប្រុស','ខ្សែក','ខ្សែដៃ','ខ្សែក្រវ៉ាត់','ចិញ្ជៀន','ឈុតលើខ្លួន','ឈុតលើដៃ','ឈុតADMIN','ឈុតខាងក្រោយ','រ៉ូបលើខ្លួន','រ៉ូបលើដៃ','រ៉ូបខាងក្រោយ','រ៉ូបADMIN','ស្បែកជើង','ស្រោមជើង','ស្រោមជើងក្មេង','សំពត់លើខ្លួន','សំពត់លើដៃ','សំពត់ខាងក្រោយ','សំពត់ADMIN','អាវលើខ្លួន','អាវលើដៃ','អាវខាងក្រោយ','អាវADMIN','អៀមលើខ្លួន','អៀមលើដៃ','អៀមខាងក្រោយ','អៀមADMIN'];
  var POS = ['លើខ្លួន','លើដៃ','ខាងក្រោយ','ADMIN'];
  var ORDER = ['auto'].concat(POS);
  var POS_COLOR = { auto:'#F08DB0', 'លើខ្លួន':'#7FB2FF', 'លើដៃ':'#FFC94D', 'ខាងក្រោយ':'#5FD39A', 'ADMIN':'#C9A6F4' };
  var CLOTH = ['អាវ','ខោ','សំពត់','រ៉ូប','ឈុត','អៀម'];
  var TYPEW = /^(អាវ|ខោ|ឈុត|ស្បែកជើង|មួក|ខ្សែក្រវ៉ាត់|ខ្សែ|វ៉ែនតា|ម៉ាស់|កាបូប|ស្រោម|សំពត់|រ៉ូប|អៀម)/;
  var SIZEW = /^(XXS|XS|S|M|L|XL|XXL|XXXL|[2-6]XL|F|FREE|FS|OS|\d{2,3}(\.\d)?(CM)?)$/i;

  /* ---------- wake up only on a Vrich stock page ---------- */
  function looksLikeVrich() { return !!document.querySelector('.monitor-item') || (/vrich/i.test(location.hostname) && !!document.querySelector('tr, .monitor-item')); }
  if (looksLikeVrich()) start();
  else {
    var waitObs = new MutationObserver(function () { if (looksLikeVrich()) { waitObs.disconnect(); start(); } });
    waitObs.observe(document.documentElement, { childList: true, subtree: true });
    setTimeout(function () { waitObs.disconnect(); }, 60000);
  }

  function start() {
    /* ---------- helpers ---------- */
    function esc(t) { return String(t == null ? '' : t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
    function norm(s) { return String(s || '').trim().toUpperCase().replace(/\s+/g, ''); }
    function baseOf(l) { l = l || ''; for (var i = 0; i < POS.length; i++) { var p = POS[i]; if (l.length > p.length && l.slice(-p.length) === p) return l.slice(0, -p.length); } return l; }
    function withPos(l, p) { if (!p || p === 'auto') return l; var b = baseOf(l); return CLOTH.indexOf(b) >= 0 ? b + p : l; }
    function getDoc(k) {
      return fetch(API + encodeURIComponent(k) + AK).then(function (r) {
        if (r.status === 404) return { data: null, time: null };
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json().then(function (j) {
          var v = j && j.fields && j.fields.data && j.fields.data.stringValue, d = null;
          try { d = v ? JSON.parse(v) : null; } catch (e) {}
          return { data: d, time: (j && j.updateTime) || null };
        });
      });
    }
    function get(k) { return getDoc(k).then(function (x) { return x.data; }); }
    function put(k, obj, time, isNew) {
      var pre = time ? '&currentDocument.updateTime=' + encodeURIComponent(time) : isNew ? '&currentDocument.exists=false' : '';
      return fetch(API + encodeURIComponent(k) + AK + pre, { method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fields: { data: { stringValue: JSON.stringify(obj) }, updatedAt: { timestampValue: new Date().toISOString() } } }) })
        .then(function (r) { if (!r.ok) { var e = new Error('HTTP ' + r.status); e.status = r.status; throw e; } });
    }
    /* read → change → write, but only if nobody (host, another tab/PC) wrote in between; else read again (3 tries, then plain write).
       fn returns false = nothing to change → no write. */
    function mutate(k, fn, tries) {
      tries = tries || 0;
      return getDoc(k).then(function (d) {
        var o = d.data || { items: [] }; o.items = o.items || [];
        if (fn(o) === false) return false;
        var guard = tries < 3;
        return put(k, o, guard ? d.time : null, guard && !d.time).then(function () { return true; }, function (e) {
          if (guard && (e.status === 400 || e.status === 409 || e.status === 412)) return mutate(k, fn, tries + 1);
          throw e;
        });
      });
    }

    /* ---------- read the Vrich page (same rules as VHM's "Send to overlay") ---------- */
    function parseRow(code, tokens) {
      code = String(code || '').trim().toUpperCase(); tokens = (tokens || []).slice(); var tokens0 = tokens.slice();
      var z = '';
      if (tokens.length && SIZEW.test(tokens[tokens.length - 1])) z = tokens.pop().toUpperCase().replace(/(\d)CM$/, '$1');
      // size written inside the code: trousers AW32 → AW + 32, shoes 14D36 → 14D + 36
      var sized = /^(ខោ|ស្បែកជើង|ស្រោមជើង)/;
      var pants = tokens.some(function (t) { return sized.test(t); });
      var cut = !z && code.match(/^([A-Z0-9][A-Z0-9-]*?[A-Z])(2[4-9]|3\d|4[0-6])$/);
      var other = tokens.some(function (t) { return TYPEW.test(t) && !sized.test(t); });
      if (cut && !other && (pants || cut[1].replace(/[^A-Z]/g, '').length >= 2)) { code = cut[1]; z = cut[2]; }
      var type = (tokens0.filter(function (t) { return TYPEW.test(t); })[0] || '').match(TYPEW);
      return { code: code, t: tokens, z: z, type: type ? type[1] : '' };
    }
    /* colour from the words after the code: the first word is the product name (old rule); then English product words
       are dropped too when every row of the code has them (POWER BANK សរ / POWER BANK ខ្មៅ) or a Khmer colour follows */
    var LATIN = /^[A-Za-z][A-Za-z&-]*$/, KHMER = /[\u1780-\u17FF]/;
    function colourOf(t, all) {
      var rest = t.length > 1 ? t.slice(1) : t.slice();
      while (rest.length > 1 && LATIN.test(rest[0])) {
        var pos = t.length - rest.length, w = rest[0];
        var shared = all.length > 1 && all.every(function (a) { return a.length > pos + 1 && a[pos] === w; });
        var khmerAfter = rest.slice(1).some(function (x) { return KHMER.test(x); });
        if (!shared && !khmerAfter) break;
        rest.shift();
      }
      return rest.filter(function (x) { return !TYPEW.test(x); }).join(' ');
    }
    /* every row seen on this page since it opened, so a search that shows part of a code (4D37) never drops the rest */
    var MEM = {};
    function remember(row, price, remain, first) {
      var m = MEM[row.code] || (MEM[row.code] = { price: price, type: row.type, names: [] });
      if (first) m.price = price;
      if (!m.type && row.type) m.type = row.type;
      var key = row.t.join(' '), n = null;
      m.names.forEach(function (x) { if (x.key === key) n = x; });
      if (!n) { n = { key: key, t: row.t, zs: [], sz: {} }; m.names.push(n); }
      if (!(row.z in n.sz)) n.zs.push(row.z);
      n.sz[row.z] = remain;
    }
    function buildCode(c) {
      var m = MEM[c]; if (!m) return null;
      var all = m.names.map(function (n) { return n.t; });
      var e = { code: c, price: m.price, type: m.type, colors: [], rows: [], sold: [] };
      m.names.forEach(function (n) {
        var name = colourOf(n.t, all), col = null;
        e.colors.forEach(function (x) { if (x.c === name) col = x; });
        if (!col) { col = { c: name, sizes: [] }; e.colors.push(col); }
        n.zs.forEach(function (z) {
          var s = null; col.sizes.forEach(function (y) { if (y.z === z) s = y; });
          if (s) s.remain += n.sz[z]; else col.sizes.push({ z: z, remain: n.sz[z] });
        });
      });
      e.colors.forEach(function (col) {
        var inS = col.sizes.filter(function (s) { return s.remain > 0; });
        if (!inS.length) { if (col.c) e.sold.push(col.c); return; }
        var zs = inS.map(function (s) { return s.z; }).filter(Boolean);
        e.rows.push(((col.c ? col.c + ' ' : '') + zs.join(' ')).trim());
      });
      if (e.rows.length && e.rows.every(function (r) { return r.indexOf(' ') < 0 && !SIZEW.test(r); })) e.rows = [e.rows.join(' ')];   // colours only → one line
      else if (e.rows.length && e.rows.every(function (r) { return r.split(' ').every(function (w) { return SIZEW.test(w); }); })) e.rows = [e.rows.join(' ')];   // sizes only → one line
      return e;
    }
    function visible(el) { return el.style.display !== 'none' && el.getAttribute('hide') !== '1' && el.offsetParent !== null; }
    function readPage() {
      var lines = [];
      document.querySelectorAll('.monitor-item:not(.dummy)').forEach(function (li) {
        if (!visible(li)) return;
        var code = li.querySelector('.code'), price = li.querySelector('.price'), qty = li.querySelector('.quantity'), remain = li.querySelector('.remain');
        if (!code || !remain) return;
        lines.push([code.innerText, price ? price.innerText : '', qty ? qty.innerText : '', remain.innerText].join(' ').replace(/\s+/g, ' ').trim());
      });
      if (!lines.length) {   // Vrich Sale page: a table — Product · Price · QTY · Sold/Remain
        document.querySelectorAll('tr').forEach(function (tr) {
          if (tr.offsetParent === null || tr.style.display === 'none' || host.contains(tr)) return;
          var t = tr.innerText.replace(/\s+/g, ' ').trim();
          if (/\d+\s*\/\s*[\d,]+\s*$/.test(t) && /^[A-Za-z0-9]/.test(t)) lines.push(t);
        });
      }
      // Vrich writes big numbers with commas (QTY 1,554 · 873 / 1,204): take the commas out or the row is skipped (v1.3.1)
      lines = lines.map(function (l) { return l.replace(/(\d),(?=\d{3}(?!\d))/g, '$1'); });
      var raw = lines.join('\n'), re = /([\s\S]+?)\s*(\d+(?:\.\d+)?)\s+(\d+)\s+(\d+)\s*\/\s*(\d+)/g, m, codes = {}, order = [], seen = {};
      while ((m = re.exec(raw)) !== null) {
        var ls = m[1].split('\n').map(function (l) { return l.trim(); }).filter(Boolean);
        var line = (ls.length ? ls[ls.length - 1] : '').replace(/^\*+\s*/, '').replace(/!/g, '').trim();
        if (!line) continue;
        var parts = line.split(/\s+/), rawCode = parts.shift(); if (!rawCode) continue;
        var row = parseRow(rawCode, parts), code = row.code, first = !seen[code];
        if (first) { seen[code] = 1; order.push(code); }
        remember(row, m[2], parseInt(m[5], 10), first);
      }
      order.forEach(function (k) { codes[k] = buildCode(k); });
      return { codes: codes, order: order };
    }

    /* ---------- state ---------- */
    var TXT = {}, INDEX = {}, THUMB = {}, page = { codes: {}, order: [] }, lastPos = 'auto', labels = {}, dismissed = {}, current = null, drawerOpen = false;
    var searchEl = null, picked = null, pickedFor = null, pickOff = null, autoOn = true;
    var WTS = {}, wLoaded = {};   // ⚖ weights typed per code: { CODE: { size: '60-70kg' } } ('' = the whole item)
    function wKey(c) { return 'vhshop_w:' + c.replace(/\//g, '-'); }
    function loadW(c) {
      if (wLoaded[c]) return; wLoaded[c] = 1;
      get(wKey(c)).then(function (d) { if (d && d.w) { WTS[c] = Object.assign({}, d.w, WTS[c] || {}); paint(); } }).catch(function () { delete wLoaded[c]; });
    }
    function sizesOf(e) {   // sizes still in stock, in Vrich order
      var out = [];
      e.colors.forEach(function (col) { col.sizes.forEach(function (z) { if (z.z && z.remain > 0 && out.indexOf(z.z) < 0) out.push(z.z); }); });
      return out;
    }
    function cleanW(c) {
      var w = WTS[c] || {}, o = {}, n = 0;
      Object.keys(w).forEach(function (z) { var v = String(w[z] || '').trim(); if (v) { o[z] = v; n++; } });
      return n ? o : null;
    }
    try { chrome.storage.local.get(['vhshopPos', 'vhshopAuto'], function (r) { if (r && r.vhshopPos) { lastPos = r.vhshopPos; paint(); } if (r && r.vhshopAuto === false) autoOn = false; }); } catch (e) {}
    function savePos() { try { chrome.storage.local.set({ vhshopPos: lastPos }); } catch (e) {} }
    function loadIndex() { return get('vhshop_index').then(function (d) { INDEX = (d && d.codes) || {}; paint(); }).catch(function () {}); }
    loadIndex(); setInterval(loadIndex, 60000);
    try { fetch(chrome.runtime.getURL('txt.json')).then(function (r) { return r.json(); }).then(function (j) { TXT = j || {}; paint(); }).catch(function () {}); } catch (e) {}
    /* label before a position is added: Prep label → txt label → the type word on the Vrich row (អាវ, ខោ …) */
    function baseLabel(c) { var ix = INDEX[c], t = TXT[c], e = page.codes[c]; return (ix && ix.desc) || (t && t[1]) || (e && e.type) || ''; }
    function thumbFor(c) {
      if (THUMB[c] !== undefined) return;
      THUMB[c] = null;
      get('vhshop_code:' + c.replace(/\//g, '-')).then(function (r) {
        if (!r || !r.photos || !r.photos.length) { THUMB[c] = ''; return; }
        return get('vhshop_img:' + c.replace(/\//g, '-') + ':' + r.photos[0].id).then(function (im) { THUMB[c] = (im && im.img) || ''; paint(); });
      }).catch(function () { delete THUMB[c]; });
    }

    /* ---------- UI (shadow DOM, so Vrich's styles can't break it) ---------- */
    var host = document.createElement('div'); host.id = 'vhshop-ext';
    host.style.cssText = 'position:fixed;right:16px;top:0;bottom:0;width:0;z-index:2147483000';
    document.documentElement.appendChild(host);
    var root = host.attachShadow({ mode: 'open' });
    root.innerHTML = '<style>' +
      ':host{all:initial}*{box-sizing:border-box;font-family:"Kantumruy Pro","Noto Sans Khmer","Khmer OS",system-ui,sans-serif}' +
      '.pop{position:fixed;right:16px;top:70px;width:400px;background:#1B1518;color:#fff;border:1px solid #3A2F35;border-radius:16px;box-shadow:0 16px 40px rgba(20,8,14,.4);padding:14px;display:flex;flex-direction:column;gap:10px}' +
      '.hd{display:flex;align-items:center;gap:10px}.hd img{width:56px;height:56px;border-radius:10px;object-fit:cover;background:#fff;flex:none}' +
      '.code{font:700 26px/1 Poppins,sans-serif}.pr{font:700 20px Poppins,sans-serif;color:#E8C98F}' +
      '.tag{font-size:12px;font-weight:700;border-radius:999px;padding:2px 10px}.pic{background:#F08DB0;color:#3A0F22}.txt{background:#7FB2FF;color:#0E2240}' +
      '.sub{font-size:12px;color:#BDB0B6}.x{margin-left:auto;width:34px;height:34px;border-radius:8px;border:1px solid #4A3C43;background:transparent;color:#BDB0B6;font-size:15px;cursor:pointer;flex:none}' +
      '.rows{display:flex;flex-wrap:wrap;gap:4px}.rows span{font-size:14px;background:#2B2227;border-radius:6px;padding:2px 8px}.sold{font-size:12px;color:#FFD98A}' +
      '.sec{display:flex;flex-direction:column;gap:6px;border-top:1px solid #3A2F35;padding-top:10px}' +
      'input{height:42px;border-radius:8px;border:1px solid #4A3C43;background:#120E10;color:#fff;font-size:17px;padding:0 12px;width:100%}' +
      '.chips{display:flex;flex-wrap:wrap;gap:5px}.chip{height:34px;border-radius:999px;background:transparent;font-size:13px;font-weight:700;padding:0 11px;cursor:pointer}' +
      '.chip small{font-size:10px;opacity:.7;margin-left:3px}' +
      '.send{height:50px;border:0;border-radius:10px;background:#8A2F52;color:#fff;font-size:16px;font-weight:700;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:10px}' +
      '.send kbd{font:600 11px system-ui;background:rgba(255,255,255,.18);border-radius:4px;padding:2px 6px}.send:disabled{opacity:.6;cursor:wait}' +
      '.dock{position:fixed;right:16px;bottom:16px;width:400px;display:flex;flex-direction:column;gap:8px;align-items:stretch;pointer-events:none}.dock>*{pointer-events:auto}' +
      '.toast{font-size:14px;border-radius:10px;padding:9px 12px;box-shadow:0 8px 20px rgba(0,0,0,.25)}.ok{background:#1F3A2C;color:#B6F0CF}.warn{background:#4A3A12;color:#FFD98A}.bad{background:#4A1F22;color:#FFB4B4}' +
      '.drawer{background:#1B1518;color:#fff;border:1px solid #3A2F35;border-radius:14px;padding:12px;display:flex;flex-direction:column;gap:8px;max-height:60vh;overflow:auto;box-shadow:0 12px 30px rgba(20,8,14,.35)}' +
      '.it{display:flex;align-items:center;gap:8px;background:#251D21;border-radius:8px;padding:4px 6px 4px 10px}.it b{font:700 15px Poppins,sans-serif;min-width:56px}.it span{font-size:13px;color:#BDB0B6;flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
      '.lbl{font-size:12px;font-weight:700;letter-spacing:.06em}.ref{margin-left:auto;height:34px;border-radius:8px;border:0;background:#3A3F6B;color:#fff;font-size:13px;font-weight:600;padding:0 12px;cursor:pointer}' +
      '.pill{align-self:flex-end;height:44px;border-radius:999px;border:1px solid #3A2F35;background:#1B1518;color:#fff;font-size:14px;font-weight:600;padding:0 16px;display:flex;align-items:center;gap:8px;cursor:pointer;box-shadow:0 8px 20px rgba(20,8,14,.3)}' +
      '.pill i{width:9px;height:9px;border-radius:5px;background:#5FD39A;display:inline-block}.pill b{font-family:Poppins,sans-serif;color:#F08DB0}' +
      '.pick{display:flex;flex-wrap:wrap;gap:6px}.pk{height:40px;border-radius:8px;border:1px solid #4A3C43;background:#251D21;color:#fff;font:600 15px Poppins,sans-serif;padding:0 12px;cursor:pointer;display:flex;align-items:center;gap:6px}' +
      '.pk span{color:#E8C98F;font-size:13px}.pk.sm{height:30px;font-size:13px;padding:0 9px}.also{display:flex;flex-wrap:wrap;align-items:center;gap:5px}' +
      '.wts{display:grid;grid-template-columns:1fr 1fr;gap:6px}.wt{display:flex;align-items:center;gap:6px;min-width:0}' +
      '.wt span{min-width:40px;font:700 14px Poppins,sans-serif;color:#E8C98F}.wt input{height:36px;font-size:15px;min-width:0}.wts.one{grid-template-columns:1fr}' +
      '.auto{display:flex;align-items:center;gap:6px;font-size:13px;color:#BDB0B6;cursor:pointer}.auto input{width:18px;height:18px;padding:0}' +
      'button:focus-visible,input:focus-visible{outline:2px solid #F08DB0;outline-offset:2px}.hide{display:none!important}' +
      '</style>' +
      '<datalist id="lbls">' + LABELS.map(function (l) { return '<option value="' + esc(l) + '">'; }).join('') + '</datalist>' +
      '<div class="pop hide" id="pop"></div>' +
      '<div class="dock"><div class="toast hide" id="toast"></div><div class="drawer hide" id="drawer"></div>' +
      '<button type="button" class="pill" id="pill"><i></i><b>VH SHOP</b><span id="pillText">overlay</span></button></div>';
    var $ = function (id) { return root.getElementById(id); };
    var tT = null;
    function toast(kind, t) { var e = $('toast'); e.className = 'toast ' + kind; e.textContent = t; clearTimeout(tT); tT = setTimeout(function () { e.className = 'toast hide'; }, 6000); }

    /* ---------- the pop-up card ---------- */
    function labelFor(c) { if (labels[c] !== undefined) return labels[c]; return withPos(baseLabel(c), lastPos); }
    function choose(c) { picked = c; pickedFor = searchText(); if (current && current !== c) delete dismissed[current]; current = c; delete dismissed[c]; paint(); }
    function paintPick(pop) {   // the search shows several codes and none is exactly the one typed: pick one
      var s = searchText(), list = page.order.slice(0, 12);
      pop.dataset.code = ''; pop.dataset.mode = 'pick';
      pop.innerHTML = '<div class="hd"><span class="sub" style="flex:1">' + page.order.length + ' codes match “' + esc(s) + '” · pick one to send</span>' +
        '<button type="button" class="x" id="close" aria-label="Hide the pick list">✕</button></div>' +
        '<div class="pick">' + list.map(function (c) { var e = page.codes[c]; return '<button type="button" class="pk" data-c="' + esc(c) + '"><b>' + esc(c) + '</b><span>' + esc(e.price) + '$</span></button>'; }).join('') + '</div>' +
        (page.order.length > list.length ? '<span class="sub">+ ' + (page.order.length - list.length) + ' more · type more of the code</span>' : '');
      pop.querySelectorAll('.pk').forEach(function (b) { b.onclick = function () { choose(b.getAttribute('data-c')); }; });
      $('close').onclick = function () { pickOff = s; paint(); };
      pop.classList.remove('hide');
    }
    function paint() {
      var pop = $('pop');
      if (!current) {
        var s = searchText();
        if (s && page.order.length > 1 && pickOff !== s) paintPick(pop); else pop.classList.add('hide');
        return;
      }
      if (dismissed[current]) { pop.classList.add('hide'); return; }
      var c = current, e = page.codes[c]; if (!e) { pop.classList.add('hide'); return; }
      pop.dataset.mode = 'card';
      var ix = INDEX[c], pic = !!(ix && ix.n > 0), base = baseLabel(c), cloth = CLOTH.indexOf(baseOf(base)) >= 0;
      if (pic) thumbFor(c);
      var custom = labels[c] !== undefined, lab = labelFor(c);
      var act = root.activeElement, focused = act && act.tagName === 'INPUT' && pop.contains(act);
      loadW(c);
      if (focused && pop.dataset.code === c) { renderChips(c, custom); setSendText(c, lab); return; }   // don't redraw while typing
      pop.dataset.code = c;
      pop.innerHTML =
        '<div class="hd">' + (pic && THUMB[c] ? '<img alt="" src="' + THUMB[c] + '">' : '') +
        '<div style="display:flex;flex-direction:column;gap:4px;min-width:0;flex:1"><div style="display:flex;align-items:baseline;gap:10px;flex-wrap:wrap">' +
        '<span class="code">' + esc(c) + '</span><span class="pr">' + esc(e.price) + '$</span><span class="tag ' + (pic ? 'pic">picture · ' + ix.n : 'txt">text') + '</span></div>' +
        '<span class="sub">' + (pic ? (ix.status === 'រួចរាល់' ? 'photos from Prep' : 'photos from Prep · ត្រូវការព័ត៌មាន') : 'គ្មានរូប · no photos, shows as a text card') + '</span></div>' +
        '<button type="button" class="x" id="close" aria-label="Hide this card for ' + esc(c) + '">✕</button></div>' +
        '<div class="rows">' + (e.rows.length ? e.rows.map(function (r) { return '<span>' + esc(r) + '</span>'; }).join('') : '<span>all sold out</span>') +
        (e.sold.length ? '<span class="sold" style="background:none">sold out: ' + esc(e.sold.join(', ')) + '</span>' : '') + '</div>' +
        '<div class="sec"><label class="sub" for="lab">Product label on stream</label><input id="lab" list="lbls" placeholder="pick or type">' +
        '<div class="chips" id="chips"></div></div>' +
        weightHtml(c, e) +
        '<button type="button" class="send" id="send"><span id="sendText"></span><kbd>Ctrl + Enter</kbd></button>' +
        (page.order.length > 1 ? '<div class="also"><span class="sub">Also on this page:</span>' + page.order.filter(function (x) { return x !== c; }).slice(0, 10).map(function (x) {
          return '<button type="button" class="pk sm" data-c="' + esc(x) + '">' + esc(x) + '</button>'; }).join('') + '</div>' : '');
      pop.querySelectorAll('.wt input').forEach(function (w) {
        w.addEventListener('input', function () { (WTS[c] = WTS[c] || {})[w.getAttribute('data-z')] = w.value; });
        w.addEventListener('keydown', function (ev) { if ((ev.ctrlKey || ev.metaKey) && ev.key === 'Enter') { ev.preventDefault(); send(c); } ev.stopPropagation(); });
      });
      pop.querySelectorAll('.also .pk').forEach(function (b) { b.onclick = function () { choose(b.getAttribute('data-c')); }; });
      var inp = $('lab'); inp.value = lab;
      inp.addEventListener('input', function () { labels[c] = inp.value; renderChips(c, true); setSendText(c, inp.value); });
      inp.addEventListener('keydown', function (ev) { if ((ev.ctrlKey || ev.metaKey) && ev.key === 'Enter') { ev.preventDefault(); send(c); } ev.stopPropagation(); });
      $('close').onclick = function () { dismissed[c] = 1; paint(); };
      $('send').onclick = function () { send(c); };
      renderChips(c, custom); setSendText(c, lab);
      $('chips').classList.toggle('hide', !cloth);
      pop.classList.remove('hide');
    }
    function weightHtml(c, e) {
      var zs = sizesOf(e), wv = WTS[c] || {}, list = zs.length ? zs : [''];
      return '<div class="sec"><span class="sub">⚖ Weight on stream (optional) · e.g. ' + (zs.length ? '60-70kg' : '500g') + '</span>' +
        '<div class="wts' + (zs.length ? '' : ' one') + '">' + list.map(function (z) {
          return '<label class="wt"><span>' + (z ? esc(z) : '⚖') + '</span><input data-z="' + esc(z) + '" value="' + esc(wv[z] || '') + '" placeholder="' + (z ? '60-70kg' : '500g') + '" aria-label="Weight' + (z ? ' for ' + esc(z) : '') + '"></label>';
        }).join('') + '</div></div>';
    }
    function setSendText(c, lab) { var s = $('sendText'); if (s) s.textContent = 'Send ' + c + (lab ? ' as ' + lab : ''); }
    function renderChips(c, custom) {
      var box = $('chips'); if (!box) return; box.innerHTML = '';
      ORDER.forEach(function (p, i) {
        var on = !custom && lastPos === p, col = POS_COLOR[p], b = document.createElement('button');
        b.type = 'button'; b.className = 'chip'; b.innerHTML = esc(p === 'auto' ? 'Auto' : p) + '<small>Alt+' + (i + 1) + '</small>';
        b.style.cssText = 'border:1px solid ' + col + ';background:' + (on ? col : 'transparent') + ';color:' + (on ? '#1A1216' : col);
        b.setAttribute('aria-pressed', on);
        b.onclick = function () { setPos(c, p); };
        box.appendChild(b);
      });
    }
    function setPos(c, p) { lastPos = p; savePos(); delete labels[c]; var i = $('lab'); if (i) i.value = labelFor(c); renderChips(c, false); setSendText(c, labelFor(c)); }

    /* ---------- send ---------- */
    var sending = false;
    function send(c) {
      if (sending) return;
      var e = page.codes[c]; if (!e) return;
      sending = true; var btn = $('send'); if (btn) btn.disabled = true;
      loadIndex().then(function () {
        var ix = INDEX[c], pic = !!(ix && ix.n > 0), base = baseLabel(c);
        var lab = String(labelFor(c) || '').trim(); if (lab === base && ((ix && ix.desc) || TXT[c])) lab = '';
        var item = { code: c, label: lab, price: e.price, rows: e.rows, sold: e.sold, at: new Date().toISOString() };
        var wts = cleanW(c); if (wts) item.weights = wts;
        if (wts || WTS[c]) put(wKey(c), { code: c, w: wts || {}, at: item.at }).catch(function () {});   // remember for next time
        var dropped = null;
        return mutate('vhshop_overlay_pics', function (o) {
          o.items = o.items.filter(function (x) { return norm(x.code) !== c; });
          if (pic) { o.items.unshift(item); if (o.items.length > 3) dropped = o.items.pop().code; }
        }).then(function () {
          return mutate('vhshop_overlay_text', function (o) {
            o.items = o.items.filter(function (x) { return norm(x.code) !== c; });
            if (!pic) o.items.unshift(item);
          });
        }).then(function () {
          dismissed[c] = 1; paint();
          var l = lab || base;
          toast(e.rows.length ? 'ok' : 'warn', '✓ ' + c + ' → ' + (pic ? 'picture card' : 'text card') + (l ? ' · ' + l : '') + '.' +
            (dropped ? ' ' + dropped + ' moved off (max 3).' : '') + (e.rows.length ? '' : ' Every colour is sold out.'));
          if (drawerOpen) openDrawer();
          refreshPill();
        });
      }).catch(function (err) { toast('bad', 'Not sent: ' + err.message + '. Check the internet and try again.'); })
        .then(function () { sending = false; var b = $('send'); if (b) b.disabled = false; });
    }

    /* ---------- on-stream drawer ---------- */
    function refreshPill() {
      return Promise.all([get('vhshop_overlay_pics'), get('vhshop_overlay_text')]).then(function (r) {
        var p = (r[0] && r[0].items) || [], t = (r[1] && r[1].items) || [];
        $('pillText').textContent = p.length + ' picture · ' + t.length + ' text';
        return { pics: p, texts: t };
      }).catch(function () { $('pillText').textContent = 'offline?'; return null; });
    }
    function openDrawer() {
      var d = $('drawer'); d.classList.remove('hide'); drawerOpen = true;
      d.innerHTML = '<span class="sub">Loading…</span>';
      refreshPill().then(function (r) {
        if (!r) { d.innerHTML = '<span class="sub">Cannot reach Firebase.</span>'; return; }
        var row = function (key) { return function (x) {
          return '<div class="it"><b>' + esc(x.code) + '</b><span>' + esc((x.label ? x.label + ' · ' : '') + ((x.rows || []).join(' / ') || '') +
            (x.weights ? ' · ⚖ ' + Object.keys(x.weights).map(function (z) { return (z ? z + ' ' : '') + x.weights[z]; }).join(', ') : '')) + '</span>' +
            '<button type="button" class="x" data-key="' + key + '" data-code="' + esc(x.code) + '" aria-label="Remove ' + esc(x.code) + '">✕</button></div>'; }; };
        d.innerHTML = '<div style="display:flex;align-items:center;gap:8px"><b style="font-size:14px">On stream now</b><button type="button" class="ref" id="ref">Refresh stock</button></div>' +
          '<label class="auto"><input type="checkbox" id="auto"' + (autoOn ? ' checked' : '') + '>Update stock on stream by itself when Vrich numbers change</label>' +
          '<span class="lbl" style="color:#F08DB0">PICTURE CARDS · ' + r.pics.length + ' / 3</span>' + r.pics.map(row('vhshop_overlay_pics')).join('') +
          '<span class="lbl" style="color:#7FB2FF">TEXT CARDS · ' + r.texts.length + '</span>' + r.texts.map(row('vhshop_overlay_text')).join('') +
          (!r.pics.length && !r.texts.length ? '<span class="sub">Nothing on stream yet.</span>' : '');
        d.querySelectorAll('.it .x').forEach(function (b) {
          b.onclick = function () {
            var c = b.getAttribute('data-code');
            mutate(b.getAttribute('data-key'), function (o) { o.items = o.items.filter(function (x) { return norm(x.code) !== norm(c); }); })
              .then(function () { toast('ok', c + ' removed from stream.'); openDrawer(); }).catch(function (e) { toast('bad', 'Not removed: ' + e.message); });
          };
        });
        $('ref').onclick = refreshStock;
        $('auto').onchange = function () { autoOn = this.checked; try { chrome.storage.local.set({ vhshopAuto: autoOn }); } catch (e) {} if (autoOn) { SIG = {}; scan(); } };
      });
    }
    function refreshStock() {
      var pg = readPage(), n = 0, gone = [];
      var upd = function (o) { o.items.forEach(function (x) { var e = pg.codes[norm(x.code)]; if (!e) return; n++; x.rows = e.rows; x.sold = e.sold; x.price = e.price; if (!e.rows.length) gone.push(x.code); }); };
      mutate('vhshop_overlay_pics', upd).then(function () { return mutate('vhshop_overlay_text', upd); }).then(function () {
        toast(gone.length ? 'warn' : 'ok', n ? 'Refreshed ' + n + ' card' + (n > 1 ? 's' : '') + ' from this page.' + (gone.length ? ' Sold out now: ' + gone.join(', ') + '.' : '')
                                               : 'None of the codes on stream are on this page. Clear the Vrich search to refresh them all.');
        openDrawer();
      }).catch(function (e) { toast('bad', 'Not refreshed: ' + e.message); });
    }
    $('pill').onclick = function () { if (drawerOpen) { $('drawer').classList.add('hide'); drawerOpen = false; } else openDrawer(); };
    refreshPill();

    /* ---------- save each code's colour list for the Prep page (only when it changed) ---------- */
    var VCC = {}, vcQ = [], vcBusy = false, vcSaveT = null;
    /* v1.3: new cache key, so v1.2 colour lists like "BANK សរ" are written fresh */
    try { chrome.storage.local.get(['vhshopVC2'], function (r) { if (r && r.vhshopVC2) VCC = r.vhshopVC2; }); } catch (e) {}
    function queueColors(pg) {
      pg.order.forEach(function (c) {
        var seen = pg.codes[c].colors.map(function (x) { return x.c; }).filter(Boolean);
        if (!seen.length) return;
        var all = (VCC[c] || []).slice();
        seen.forEach(function (x) { if (all.indexOf(x) < 0) all.push(x); });   // keep colours seen before too
        if (VCC[c] && VCC[c].join('|') === all.join('|')) return;
        if (!vcQ.some(function (q) { return q.c === c; })) vcQ.push({ c: c, colors: all });
      });
      pump();
    }
    function pump() {
      if (vcBusy || !vcQ.length) return;
      vcBusy = true; var q = vcQ.shift();
      put('vhshop_vc:' + q.c.replace(/\//g, '-'), { code: q.c, colors: q.colors, at: new Date().toISOString() })
        .then(function () { VCC[q.c] = q.colors; clearTimeout(vcSaveT); vcSaveT = setTimeout(function () { try { chrome.storage.local.set({ vhshopVC2: VCC }); } catch (e) {} }, 1000); })
        .catch(function () {})
        .then(function () { vcBusy = false; setTimeout(pump, 150); });
    }

    /* ---------- watch the Vrich page ---------- */
    var scanT = null;
    function searchText() {
      if (!searchEl || !document.contains(searchEl)) return '';
      var v = norm(searchEl.value); return /^\d{1,2}\/\d{1,2}\/\d{2,4}$/.test(v) ? '' : v;
    }
    /* which code the card is for: the only one on the page, the one picked, or the one typed exactly (4D → 4D, not 14D; 4D37 → 4D) */
    function pickCode() {
      var o = page.order; if (!o.length) return null; if (o.length === 1) return o[0];
      var s = searchText();
      if (picked && pickedFor === s && o.indexOf(picked) >= 0) return picked;
      if (!s) return null;
      if (o.indexOf(s) >= 0) return s;
      var hit = o.filter(function (c) { return s.indexOf(c) === 0 && /^(2[4-9]|3\d|4[0-6])$/.test(s.slice(c.length)); });
      return hit.length === 1 ? hit[0] : null;
    }
    function scan() {
      page = readPage();
      queueColors(page);
      watchStock();
      var one = pickCode();
      if (one !== current) { if (current) delete dismissed[current]; current = one; }
      paint();
      $('pillText').title = page.order.length > 1 && !current ? 'Search one code in Vrich to pop up its card' : '';
    }

    /* ---------- stock on stream follows Vrich: when this page's numbers for a code on stream change, its card's colours update ---------- */
    var SIG = {}, pushQ = {}, pushT = null, pushing = false;
    function watchStock() {
      page.order.forEach(function (c) { var e = page.codes[c], s = JSON.stringify([e.rows, e.sold]); if (SIG[c] !== s) { SIG[c] = s; if (autoOn) pushQ[c] = 1; } });
      if (autoOn && Object.keys(pushQ).length) { clearTimeout(pushT); pushT = setTimeout(pushStock, 1500); }
    }
    function pushStock() {
      if (pushing) { clearTimeout(pushT); pushT = setTimeout(pushStock, 1000); return; }
      var codes = Object.keys(pushQ); pushQ = {};
      if (!codes.length || !autoOn) return;
      pushing = true; var news = {};
      var upd = function (o) {
        var hit = false;
        o.items.forEach(function (x) {
          var c = norm(x.code); if (codes.indexOf(c) < 0) return;
          var e = buildCode(c); if (!e) return;
          if (JSON.stringify([x.rows || null, x.sold || null]) === JSON.stringify([e.rows, e.sold])) return;
          x.rows = e.rows; x.sold = e.sold; x.stockAt = new Date().toISOString(); hit = true;
          news[c] = e.rows.length ? e.rows.join(' / ') : 'អស់ស្តុក · sold out';
        });
        return hit;
      };
      mutate('vhshop_overlay_pics', upd).then(function () { return mutate('vhshop_overlay_text', upd); }).then(function () {
        var ks = Object.keys(news); if (!ks.length) return;
        var out = ks.filter(function (k) { return /^អស់/.test(news[k]); });
        toast(out.length ? 'warn' : 'ok', '↻ Stock on stream updated — ' + ks.map(function (k) { return k + ': ' + news[k]; }).join(' · ') +
          (out.length ? '. Press VH SHOP → ✕ to take ' + out.join(', ') + ' off.' : ''));
        if (drawerOpen) openDrawer(); else refreshPill();
      }).catch(function (err) {
        codes.forEach(function (c) { pushQ[c] = 1; });
        toast('bad', 'Stock on stream not updated: ' + err.message + '. Trying again in 10 s.');
        clearTimeout(pushT); pushT = setTimeout(pushStock, 10000);
      }).then(function () { pushing = false; });
    }
    new MutationObserver(function (muts) {
      for (var i = 0; i < muts.length; i++) if (host.contains(muts[i].target) || muts[i].target === host) return;
      clearTimeout(scanT); scanT = setTimeout(scan, 250);
    }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class', 'hide'], characterData: true });
    document.addEventListener('input', function (ev) {
      var t = ev.target;
      if (t && t.tagName === 'INPUT' && !host.contains(t) && /^(text|search|)$/i.test(t.type || '')) { searchEl = t; picked = null; }   // the Vrich search box
      clearTimeout(scanT); scanT = setTimeout(scan, 250);
    }, true);
    searchEl = Array.prototype.filter.call(document.querySelectorAll('input[type=search],input[type=text],input:not([type])'), function (i) {
      return /search|ស្វែងរក|code/i.test((i.placeholder || '') + ' ' + (i.name || '') + ' ' + (i.id || '') + ' ' + (i.className || ''));
    })[0] || null;
    scan();

    /* keyboard: Ctrl+Enter sends, Alt+1..5 picks the position (only while the card is showing) */
    document.addEventListener('keydown', function (ev) {
      if (!current || dismissed[current] || $('pop').classList.contains('hide') || $('pop').dataset.mode !== 'card') return;
      if ((ev.ctrlKey || ev.metaKey) && ev.key === 'Enter') { ev.preventDefault(); ev.stopPropagation(); send(current); }
      else if (ev.altKey && /^[1-5]$/.test(ev.key)) { ev.preventDefault(); setPos(current, ORDER[+ev.key - 1]); }
    }, true);
  }
})();
