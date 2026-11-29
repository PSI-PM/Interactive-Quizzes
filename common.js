(function () {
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

  // ---------- Supabase transport (replaces the old WebSocket server) ----------
  // Same interface as before: connect(onMsg, onStatus) returns { send }. Messages go out as RPC calls,
  // state comes back from the database functions, Realtime broadcasts nudge an immediate refresh,
  // and a slow poll is the safety net (it also lets the database close a block when its timer ends).
  window.connect = function (onMsg, onStatus) {
    var cfg = window.PSI_CONFIG || {};
    var base = String(cfg.SUPABASE_URL || '').replace(/\/+$/, '');
    var key = cfg.SUPABASE_ANON_KEY || '';
    var ctx = null, seq = 0, applied = 0, pollT = null, expiryT = null, nudgeT = null;
    var sb = null, chans = [], live = false, offline = false;

    function rpc(fn, p) {
      return fetch(base + '/rest/v1/rpc/' + fn, {
        method: 'POST',
        headers: { apikey: key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ p: p })
      }).then(function (r) {
        return r.json().catch(function () { return null; }).then(function (j) {
          if (!r.ok) {
            var e = new Error((j && j.message) || ('Request failed (' + r.status + ')'));
            e.app = true;
            throw e;
          }
          if (offline) { offline = false; onStatus('open'); }
          return j;
        });
      });
    }

    function stop() {
      clearTimeout(pollT); clearTimeout(expiryT); clearTimeout(nudgeT);
      chans.forEach(function (ch) { try { sb.removeChannel(ch); } catch (e) {} });
      chans = []; live = false; ctx = null;
    }

    function emit(view, my) {
      if (my < applied) return;
      applied = my;
      onMsg({ t: 'state', v: view });
      clearTimeout(expiryT);
      if (view.phase === 'open' && view.timer && !view.timer.paused) {
        var ms = view.timer.deadline - (Date.now() + (view.now - Date.now())) + 450;
        expiryT = setTimeout(fetchState, Math.max(300, ms));
      }
    }

    function fail(e, fromPoll) {
      if (e && e.app) {
        onMsg({ t: 'error', message: e.message });
        if (fromPoll) stop();
      } else if (!offline) {
        offline = true; onStatus('closed');
      }
    }

    function fetchState() {
      if (!ctx) return;
      var my = ++seq, c = ctx;
      rpc(c.role === 'host' ? 'psi_host_state' : 'psi_player_state', c.args)
        .then(function (v) { if (ctx === c) emit(v, my); })
        .catch(function (e) { fail(e, true); });
    }

    function schedulePoll() {
      clearTimeout(pollT);
      if (!ctx) return;
      var host = ctx.role === 'host';
      var ms = live ? (host ? 3000 : 5000) : (host ? 2000 : 3000);
      pollT = setTimeout(function () { fetchState(); schedulePoll(); }, ms);
    }

    function subscribe() {
      if (!ctx || !window.supabase || !window.supabase.createClient) return;
      try {
        sb = sb || window.supabase.createClient(base, key, { auth: { persistSession: false, autoRefreshToken: false } });
        var code = ctx.args.code, topics = ['psi-' + code];
        if (ctx.role === 'host') topics.push('psi-h-' + code);
        topics.forEach(function (t) {
          var ch = sb.channel(t);
          ch.on('broadcast', { event: 'tick' }, function () {
            clearTimeout(nudgeT);
            nudgeT = setTimeout(fetchState, ctx && ctx.role === 'host' ? 80 : 80 + Math.random() * 500);
          }).subscribe(function (st) {
            if (st === 'SUBSCRIBED') live = true;
            else if (st === 'CHANNEL_ERROR' || st === 'TIMED_OUT' || st === 'CLOSED') live = false;
          });
          chans.push(ch);
        });
      } catch (e) { live = false; }
    }

    function attach(c) {
      stop();
      ctx = c;
      subscribe();
      schedulePoll();
    }

    var api = {
      send: function (o) {
        if (!base || !key) {
          onMsg({ t: 'error', message: 'PSI Live is not set up yet. Add your Supabase URL and key to config.js.' });
          return;
        }
        var t = o.t;
        if (t === 'create') {
          var p = {}; Object.keys(o).forEach(function (k) { if (k !== 't') p[k] = o[k]; });
          rpc('psi_create', p).then(function (r) {
            onMsg({ t: 'created', code: r.code, hostKey: r.hostKey });
            attach({ role: 'host', args: { code: r.code, key: r.hostKey } });
            fetchState();
          }).catch(function (e) { fail(e, false); });
        } else if (t === 'hostJoin') {
          attach({ role: 'host', args: { code: String(o.code), key: o.hostKey } });
          fetchState();
        } else if (t === 'join') {
          rpc('psi_join', { code: o.code, name: o.name, avatar: o.avatar, pid: o.pid }).then(function (r) {
            onMsg({ t: 'joined', pid: r.pid, code: r.code });
            attach({ role: 'player', args: { code: r.code, pid: r.pid } });
            emit(r.v, ++seq);
          }).catch(function (e) { fail(e, false); });
        } else if (ctx) {
          var my = ++seq, c = ctx, args = { code: c.args.code, m: o };
          if (c.role === 'host') args.key = c.args.key; else args.pid = c.args.pid;
          rpc(c.role === 'host' ? 'psi_host_act' : 'psi_player_act', args)
            .then(function (v) { if (ctx === c) emit(v, my); })
            .catch(function (e) { fail(e, false); });
        }
      }
    };
    setTimeout(function () { onStatus('open'); }, 0);
    return api;
  };

  // ---------- join links, QR codes, add-in manifest (all client-side, so any static host works) ----------
  window.pageBase = function () { return location.origin + location.pathname.replace(/[^\/]*$/, ''); };
  window.joinUrl = function (code) { return window.pageBase() + 'play.html?code=' + code; };
  window.qrDataUrl = function (text) {
    var q = window.qrcode(0, 'M');
    q.addData(text); q.make();
    var svg = q.createSvgTag({ cellSize: 4, margin: 8, scalable: true })
      .replace('fill="white"', 'fill="#FFFFFF"').replace(/fill="black"/g, 'fill="#0F2150"');
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  };
  window.downloadManifest = function () {
    return fetch('addin/manifest.template.xml').then(function (r) { return r.text(); }).then(function (tpl) {
      var cfg = window.PSI_CONFIG || {};
      var base = window.pageBase().replace(/\/$/, '');
      var xml = tpl.replace(/\{\{BASE_URL\}\}/g, base);
      xml = cfg.SUPABASE_URL ? xml.replace(/\{\{SUPABASE_URL\}\}/g, String(cfg.SUPABASE_URL).replace(/\/+$/, ''))
                             : xml.replace(/\s*<AppDomain>\{\{SUPABASE_URL\}\}<\/AppDomain>/, '');
      var a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([xml], { type: 'application/xml' }));
      a.download = 'psi-live-manifest.xml';
      document.body.append(a); a.click(); a.remove();
    });
  };

  window.ordinal = function (n) {
    var s = ['th', 'st', 'nd', 'rd'], v = n % 100;
    return n + (s[(v - 20) % 10] || s[v] || s[0]);
  };

  var NS = 'http://www.w3.org/2000/svg';
  function sv(name, attrs) {
    var e = document.createElementNS(NS, name);
    Object.keys(attrs).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    return e;
  }

  // Winding trail with a position marker. f is 0..1.
  window.trailSVG = function (f) {
    var pts = [[30, 200], [135, 165], [35, 125], [135, 85], [35, 45], [130, 15]];
    var seg = [], total = 0, i;
    for (i = 1; i < pts.length; i++) {
      var d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      seg.push(d); total += d;
    }
    var target = Math.max(0, Math.min(1, f)) * total, acc = 0, cur = pts[0], done = [pts[0]];
    for (i = 1; i < pts.length; i++) {
      if (acc + seg[i - 1] >= target) {
        var r = seg[i - 1] ? (target - acc) / seg[i - 1] : 0;
        cur = [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * r, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * r];
        done.push(cur);
        break;
      }
      acc += seg[i - 1];
      done.push(pts[i]);
      cur = pts[i];
    }
    var str = function (p) { return p.map(function (x) { return x.join(','); }).join(' '); };
    var line = { fill: 'none', 'stroke-width': 7, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
    var svg = sv('svg', { viewBox: '0 0 170 215', width: '100%', role: 'img', 'aria-label': 'Trail progress' });
    svg.style.maxHeight = '220px';
    svg.append(
      sv('polyline', Object.assign({ points: str(pts), stroke: '#1F3C85' }, line)),
      sv('polyline', Object.assign({ points: str(done), stroke: '#E0B85C' }, line)),
      sv('circle', { cx: pts[0][0], cy: pts[0][1], r: 8, fill: '#E0B85C' }),
      sv('circle', { cx: pts[pts.length - 1][0], cy: pts[pts.length - 1][1], r: 9, fill: '#14306E', stroke: '#E0B85C', 'stroke-width': 2 }),
      sv('circle', { cx: cur[0], cy: cur[1], r: 12, fill: 'none', stroke: '#4F8DF5', 'stroke-width': 2 }),
      sv('circle', { cx: cur[0], cy: cur[1], r: 6, fill: '#4F8DF5' })
    );
    return svg;
  };

  // Horizontal strip for the projector: one token per player, positioned by correct answers.
  window.trailStrip = function (positions, total) {
    var W = 600, H = 70, x0 = 20, x1 = 580;
    var svg = sv('svg', { viewBox: '0 0 ' + W + ' ' + H, width: '100%', role: 'img', 'aria-label': 'Class progress on the trail' });
    svg.append(
      sv('line', { x1: x0, y1: 44, x2: x1, y2: 44, stroke: '#1F3C85', 'stroke-width': 7, 'stroke-linecap': 'round' }),
      sv('circle', { cx: x0, cy: 44, r: 8, fill: '#E0B85C' }),
      sv('circle', { cx: x1, cy: 44, r: 9, fill: '#14306E', stroke: '#E0B85C', 'stroke-width': 2 })
    );
    var stack = {};
    positions.forEach(function (c) {
      var f = total ? Math.min(1, c / total) : 0;
      var x = x0 + f * (x1 - x0);
      var n = stack[c] = (stack[c] || 0) + 1;
      var row = (n - 1) % 4, col = Math.floor((n - 1) / 4);
      svg.append(sv('circle', { cx: x + col * 9, cy: 30 - row * 9 + (row > 1 ? 0 : 0), r: 5, fill: '#4F8DF5' }));
    });
    return svg;
  };
})();
