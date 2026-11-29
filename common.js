(function () {
  // ---------- tiny DOM helpers ----------
  window.h = function (tag, attrs) {
    var el = document.createElement(tag);
    var a = attrs || {};
    Object.keys(a).forEach(function (k) {
      var v = a[k];
      if (v === false || v == null) return;
      if (k === 'class') el.className = v;
      else if (k === 'style') el.style.cssText = v;
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    });
    var kids = Array.prototype.slice.call(arguments, 2);
    (function add(list) {
      list.forEach(function (kid) {
        if (kid == null || kid === false) return;
        if (Array.isArray(kid)) return add(kid);
        el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
      });
    })(kids);
    return el;
  };
  window.icon = function (name, cls) {
    return window.h('i', { class: 'ti ti-' + name + (cls ? ' ' + cls : ''), 'aria-hidden': 'true' });
  };

  var PSIL = window.PSIL = {};

  // ---------- Supabase RPC ----------
  function cfg() { return window.PSI_CONFIG || {}; }
  function base() { return String(cfg().SUPABASE_URL || '').replace(/\/+$/, ''); }
  function key() { return cfg().SUPABASE_ANON_KEY || ''; }

  PSIL.rpc = function (fn, p, opts) {
    if (!base() || !key()) return Promise.reject(Object.assign(new Error('PSI Live is not set up yet. Add your Supabase URL and key to config.js.'), { app: true }));
    return fetch(base() + '/rest/v1/rpc/' + fn, {
      method: 'POST',
      keepalive: !!(opts && opts.keepalive),
      headers: { apikey: key(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ p: p })
    }).then(function (r) {
      return r.json().catch(function () { return null; }).then(function (j) {
        if (!r.ok) {
          var e = new Error((j && j.message) || ('Request failed (' + r.status + ')'));
          e.app = true; e.status = r.status;
          throw e;
        }
        return j;
      });
    });
  };

  // Realtime nudges: a broadcast tells everyone to refresh now. Polling is the safety net either way.
  var sb = null;
  function subscribe(topics, onNudge, onLive) {
    var chans = [];
    try {
      if (!window.supabase || !window.supabase.createClient || !base()) return function () {};
      sb = sb || window.supabase.createClient(base(), key(), { auth: { persistSession: false, autoRefreshToken: false } });
      topics.forEach(function (t) {
        var ch = sb.channel(t);
        ch.on('broadcast', { event: 'tick' }, onNudge).subscribe(function (st) {
          if (st === 'SUBSCRIBED') onLive(true);
          else if (st === 'CHANNEL_ERROR' || st === 'TIMED_OUT' || st === 'CLOSED') onLive(false);
        });
        chans.push(ch);
      });
    } catch (e) { onLive(false); }
    return function () { chans.forEach(function (ch) { try { sb.removeChannel(ch); } catch (e) {} }); };
  }

  // The big screen (add-in or presenter). claim() returns {view,qid,reveal} when this screen should be showing
  // something right now (that also acts as the heartbeat), or null to just watch.
  PSIL.hostLoop = function (o) {
    var stopped = false, busy = false, again = false, pollT = null, dlT = null, live = false, offset = 0, unsub = null, nudgeT = null;
    function tick() {
      if (stopped) return;
      if (busy) { again = true; return; }
      busy = true;
      var c = o.claim ? o.claim() : null;
      var p = c ? PSIL.rpc('psil_live_set', Object.assign({ code: o.code, key: o.key, src: o.src }, c))
                : PSIL.rpc('psil_host_state', { code: o.code, key: o.key });
      p.then(function (v) {
        if (stopped) return;
        offset = v.now - Date.now();
        o.onState(v, offset);
        clearTimeout(dlT);
        if (v.view === 'question' && v.phase === 'open' && v.deadline) {
          dlT = setTimeout(tick, Math.max(250, v.deadline - (Date.now() + offset) + 400));
        }
      }).catch(function (e) { if (o.onError) o.onError(e); })
        .then(function () { busy = false; if (again) { again = false; tick(); } });
    }
    function loop() { tick(); pollT = setTimeout(loop, live ? 2500 : 1500); }
    unsub = subscribe(['psil-h-' + o.code, 'psil-' + o.code], function () {
      clearTimeout(nudgeT); nudgeT = setTimeout(tick, 60);
    }, function (v) { live = v; });
    loop();
    function release() {
      if (o.src && o.releaseOnLeave) {
        PSIL.rpc('psil_live_set', { code: o.code, key: o.key, src: o.src, view: 'none' }, { keepalive: true }).catch(function () {});
      }
    }
    window.addEventListener('pagehide', release);
    return {
      refresh: tick,
      stop: function () { stopped = true; clearTimeout(pollT); clearTimeout(dlT); clearTimeout(nudgeT); if (unsub) unsub(); window.removeEventListener('pagehide', release); },
      release: release,
      offset: function () { return offset; }
    };
  };

  // A student's phone.
  PSIL.playerLoop = function (o) {
    var stopped = false, busy = false, again = false, pollT = null, dlT = null, live = false, offset = 0, nudgeT = null, unsub = null;
    function tick() {
      if (stopped) return;
      if (busy) { again = true; return; }
      busy = true;
      PSIL.rpc('psil_player_state', { code: o.code, pid: o.pid }).then(function (v) {
        if (stopped) return;
        offset = v.now - Date.now();
        o.onState(v, offset);
        clearTimeout(dlT);
        if (v.tab === 'question' && v.deadline) dlT = setTimeout(tick, Math.max(250, v.deadline - (Date.now() + offset) + 500));
      }).catch(function (e) { if (o.onError) o.onError(e); })
        .then(function () { busy = false; if (again) { again = false; tick(); } });
    }
    function loop() { tick(); pollT = setTimeout(loop, live ? 5000 : 3000); }
    unsub = subscribe(['psil-' + o.code], function () {
      clearTimeout(nudgeT); nudgeT = setTimeout(tick, 80 + Math.random() * 600);
    }, function (v) { live = v; });
    loop();
    return {
      refresh: tick,
      offset: function () { return offset; },
      stop: function () { stopped = true; clearTimeout(pollT); clearTimeout(dlT); clearTimeout(nudgeT); if (unsub) unsub(); }
    };
  };

  // ---------- join links, QR codes ----------
  PSIL.pageBase = function () { return location.origin + location.pathname.replace(/[^\/]*$/, ''); };
  PSIL.joinUrl = function (code) { return PSIL.pageBase() + 'play.html?code=' + code; };
  // What people see on screen: no protocol, no trailing slash (the code is on the screen too).
  PSIL.displayUrl = function () { return (location.host + location.pathname.replace(/[^\/]*$/, '')).replace(/\/$/, ''); };
  PSIL.fmtCode = function (c) { c = String(c || ''); return c.length === 6 ? c.slice(0, 3) + ' ' + c.slice(3) : c; };
  PSIL.qrDataUrl = function (text) {
    var q = window.qrcode(0, 'M');
    q.addData(text); q.make();
    var svg = q.createSvgTag({ cellSize: 4, margin: 4, scalable: true })
      .replace('fill="white"', 'fill="#FFFFFF"').replace(/fill="black"/g, 'fill="#0F2150"');
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  };

  // Shrink text until it fits its box on one line (the join URL has to fit its column).
  PSIL.fit = function (el, maxPx, minPx) {
    var size = maxPx;
    el.style.whiteSpace = 'nowrap';
    el.style.fontSize = size + 'px';
    var box = el.parentElement ? el.parentElement.clientWidth : el.clientWidth;
    while (el.scrollWidth > box && size > (minPx || 8)) { size -= 1; el.style.fontSize = size + 'px'; }
  };

  PSIL.downloadManifest = function () {
    return fetch('addin/manifest.template.xml').then(function (r) { return r.text(); }).then(function (tpl) {
      var root = PSIL.pageBase().replace(/\/$/, '');
      var xml = tpl.replace(/\{\{BASE_URL\}\}/g, root);
      xml = cfg().SUPABASE_URL ? xml.replace(/\{\{SUPABASE_URL\}\}/g, base())
                               : xml.replace(/\s*<AppDomain>\{\{SUPABASE_URL\}\}<\/AppDomain>/, '');
      var a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([xml], { type: 'application/xml' }));
      a.download = 'psi-live-manifest.xml';
      document.body.append(a); a.click(); a.remove();
    });
  };

  // ---------- CSV ----------
  PSIL.parseCsv = function (text) {
    text = String(text).replace(/^﻿/, '');
    var rows = [], row = [], cur = '', q = false, i, ch;
    for (i = 0; i < text.length; i++) {
      ch = text[i];
      if (q) {
        if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; }
        else cur += ch;
      } else if (ch === '"') q = true;
      else if (ch === ',') { row.push(cur); cur = ''; }
      else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        row.push(cur); cur = '';
        if (row.some(function (c) { return c.trim() !== ''; })) rows.push(row);
        row = [];
      } else cur += ch;
    }
    row.push(cur);
    if (row.some(function (c) { return c.trim() !== ''; })) rows.push(row);
    return rows;
  };
  PSIL.csvEscape = function (v) {
    v = String(v == null ? '' : v);
    return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
  };

  // Turns CSV text into questions. Accepts our own export and the original Slido-style sheet
  // (Night, Lesson, Slot, Q, Slide, Question, A-D, "Correct answer").
  PSIL.csvToQuestions = function (text) {
    var rows = PSIL.parseCsv(text);
    if (rows.length < 2) throw new Error('That file has no question rows.');
    var head = rows[0].map(function (c) { return c.trim().toLowerCase(); });
    function col() {
      for (var a = 0; a < arguments.length; a++) { var i = head.indexOf(arguments[a]); if (i >= 0) return i; }
      return -1;
    }
    var cQ = col('question', 'text', 'question text'), cE = col('explanation', 'rationale');
    var cOpt = ['a', 'b', 'c', 'd'].map(function (l) { return col(l, 'option ' + l, 'answer ' + l, 'choice ' + l); });
    var cC = col('correct', 'correct answer', 'answer', 'key'), cS = col('seconds', 'timer', 'time', 'time limit');
    var cL = col('leaderboard', 'show leaderboard', 'leaderboard after'), cD = col('domain');
    var cSlot = col('slot'), cNum = col('q');
    if (cQ < 0 || cOpt[0] < 0 || cOpt[1] < 0 || cC < 0) throw new Error('Could not find the columns. Use Question, A, B, C, D, Correct (and optionally Explanation, Seconds, Leaderboard).');
    var out = [], bad = [];
    rows.slice(1).forEach(function (r, ri) {
      var opts = cOpt.map(function (i) { return i >= 0 ? (r[i] || '').trim() : ''; });
      var clean = opts.filter(function (o) { return o; });
      var raw = (r[cC] || '').trim(), k = -1;
      var m = /^([A-Da-d])(?:[\.\):\s]|$)/.exec(raw);
      if (m) k = 'ABCD'.indexOf(m[1].toUpperCase());
      else if (/^[1-4]$/.test(raw)) k = Number(raw) - 1;
      else k = opts.findIndex(function (o) { return o && o.toLowerCase() === raw.toLowerCase(); });
      var text = (r[cQ] || '').trim();
      if (!text) return;
      if (clean.length < 2 || k < 0 || !opts[k]) { bad.push(ri + 2); return; }
      var lb = false;
      if (cL >= 0) lb = /^(y|yes|true|1|x|✓)/i.test((r[cL] || '').trim());
      else if (cSlot >= 0 && cNum >= 0) lb = /^3$/.test((r[cNum] || '').trim());   // original sheet: last question of each block
      var secs = cS >= 0 ? parseInt(r[cS], 10) : NaN;
      out.push({ text: text, options: clean, correct: opts.slice(0, k).filter(function (o) { return o; }).length,
                 explanation: cE >= 0 ? (r[cE] || '').trim() : '', seconds: isNaN(secs) ? 30 : secs, leaderboard: lb, domain: cD >= 0 ? (r[cD] || '').trim() : '' });
    });
    if (!out.length) throw new Error('No usable questions found. Rows with a missing answer key were skipped' + (bad.length ? ' (rows ' + bad.slice(0, 8).join(', ') + ').' : '.'));
    return { questions: out, skipped: bad };
  };
  PSIL.questionsToCsv = function (qs) {
    var lines = [['Question', 'A', 'B', 'C', 'D', 'Correct', 'Explanation', 'Seconds', 'Leaderboard', 'Domain'].join(',')];
    qs.forEach(function (q) {
      var o = q.options.concat(['', '', '', '']).slice(0, 4);
      lines.push([q.text].concat(o, ['ABCD'[q.correct], q.explanation || '', q.seconds || 30, q.leaderboard ? 'yes' : 'no', q.domain || ''])
        .map(PSIL.csvEscape).join(','));
    });
    return lines.join('\r\n') + '\r\n';
  };

  window.ordinal = function (n) {
    var s = ['th', 'st', 'nd', 'rd'], v = n % 100;
    return n + (s[(v - 20) % 10] || s[v] || s[0]);
  };
  PSIL.fmtMs = function (ms) { return (ms / 1000).toFixed(1) + 's'; };
  PSIL.pct = function (counts, i) {
    var t = (counts || []).reduce(function (a, b) { return a + b; }, 0);
    return t ? Math.round((counts[i] || 0) * 100 / t) : 0;
  };
})();
