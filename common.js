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
  // Icons are drawn inline (Tabler outline set), so they never depend on an icon font file loading.
  var ICONS = {"arrow-down":"<path d=\"M12 5l0 14\"/><path d=\"M18 13l-6 6\"/><path d=\"M6 13l6 6\"/>","arrow-left":"<path d=\"M5 12l14 0\"/><path d=\"M5 12l6 6\"/><path d=\"M5 12l6 -6\"/>","arrow-right":"<path d=\"M5 12l14 0\"/><path d=\"M13 18l6 -6\"/><path d=\"M13 6l6 6\"/>","arrow-up":"<path d=\"M12 5l0 14\"/><path d=\"M18 11l-6 -6\"/><path d=\"M6 11l6 -6\"/>","check":"<path d=\"M5 12l5 5l10 -10\"/>","clock":"<path d=\"M3 12a9 9 0 1 0 18 0a9 9 0 0 0 -18 0\"/><path d=\"M12 7v5l3 3\"/>","copy":"<path d=\"M7 7m0 2.667a2.667 2.667 0 0 1 2.667 -2.667h8.666a2.667 2.667 0 0 1 2.667 2.667v8.666a2.667 2.667 0 0 1 -2.667 2.667h-8.666a2.667 2.667 0 0 1 -2.667 -2.667z\"/><path d=\"M4.012 16.737a2.005 2.005 0 0 1 -1.012 -1.737v-10c0 -1.1 .9 -2 2 -2h10c.75 0 1.158 .385 1.5 1\"/>","device-floppy":"<path d=\"M6 4h10l4 4v10a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2v-12a2 2 0 0 1 2 -2\"/><path d=\"M12 14m-2 0a2 2 0 1 0 4 0a2 2 0 1 0 -4 0\"/><path d=\"M14 4l0 4l-6 0l0 -4\"/>","download":"<path d=\"M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2 -2v-2\"/><path d=\"M7 11l5 5l5 -5\"/><path d=\"M12 4l0 12\"/>","list-check":"<path d=\"M3.5 5.5l1.5 1.5l2.5 -2.5\"/><path d=\"M3.5 11.5l1.5 1.5l2.5 -2.5\"/><path d=\"M3.5 17.5l1.5 1.5l2.5 -2.5\"/><path d=\"M11 6l9 0\"/><path d=\"M11 12l9 0\"/><path d=\"M11 18l9 0\"/>","lock":"<path d=\"M5 13a2 2 0 0 1 2 -2h10a2 2 0 0 1 2 2v6a2 2 0 0 1 -2 2h-10a2 2 0 0 1 -2 -2v-6z\"/><path d=\"M11 16a1 1 0 1 0 2 0a1 1 0 0 0 -2 0\"/><path d=\"M8 11v-4a4 4 0 1 1 8 0v4\"/>","maximize":"<path d=\"M4 8v-2a2 2 0 0 1 2 -2h2\"/><path d=\"M4 16v2a2 2 0 0 0 2 2h2\"/><path d=\"M16 4h2a2 2 0 0 1 2 2v2\"/><path d=\"M16 20h2a2 2 0 0 0 2 -2v-2\"/>","plus":"<path d=\"M12 5l0 14\"/><path d=\"M5 12l14 0\"/>","trash":"<path d=\"M4 7l16 0\"/><path d=\"M10 11l0 6\"/><path d=\"M14 11l0 6\"/><path d=\"M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2 -2l1 -12\"/><path d=\"M9 7v-3a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v3\"/>","trophy":"<path d=\"M8 21l8 0\"/><path d=\"M12 17l0 4\"/><path d=\"M7 4l10 0\"/><path d=\"M17 4v8a5 5 0 0 1 -10 0v-8\"/><path d=\"M5 9m-2 0a2 2 0 1 0 4 0a2 2 0 1 0 -4 0\"/><path d=\"M19 9m-2 0a2 2 0 1 0 4 0a2 2 0 1 0 -4 0\"/>","upload":"<path d=\"M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2 -2v-2\"/><path d=\"M7 9l5 -5l5 5\"/><path d=\"M12 4l0 12\"/>","user":"<path d=\"M8 7a4 4 0 1 0 8 0a4 4 0 0 0 -8 0\"/><path d=\"M6 21v-2a4 4 0 0 1 4 -4h4a4 4 0 0 1 4 4v2\"/>","users":"<path d=\"M9 7m-4 0a4 4 0 1 0 8 0a4 4 0 1 0 -8 0\"/><path d=\"M3 21v-2a4 4 0 0 1 4 -4h4a4 4 0 0 1 4 4v2\"/><path d=\"M16 3.13a4 4 0 0 1 0 7.75\"/><path d=\"M21 21v-2a4 4 0 0 0 -3 -3.85\"/>","alert-triangle":"<path d=\"M12 9v4\"/><path d=\"M10.363 3.591l-8.106 13.534a1.914 1.914 0 0 0 1.636 2.871h16.214a1.914 1.914 0 0 0 1.636 -2.87l-8.106 -13.536a1.914 1.914 0 0 0 -3.274 0z\"/><path d=\"M12 16h.01\"/>","bulb":"<path d=\"M3 12h1m8 -9v1m8 8h1m-15.4 -6.4l.7 .7m12.1 -.7l-.7 .7\"/><path d=\"M9 16a5 5 0 1 1 6 0a3.5 3.5 0 0 0 -1 3a2 2 0 0 1 -4 0a3.5 3.5 0 0 0 -1 -3\"/><path d=\"M9.7 17l4.6 0\"/>","checklist":"<path d=\"M9.615 20h-2.615a2 2 0 0 1 -2 -2v-12a2 2 0 0 1 2 -2h8a2 2 0 0 1 2 2v8\"/><path d=\"M14 19l2 2l4 -4\"/><path d=\"M9 8h4\"/><path d=\"M9 12h2\"/>","chevron-down":"<path d=\"M6 9l6 6l6 -6\"/>","chevron-up":"<path d=\"M6 15l6 -6l6 6\"/>","circle-check":"<path d=\"M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0 -18 0\"/><path d=\"M9 12l2 2l4 -4\"/>","help-circle":"<path d=\"M3 12a9 9 0 1 0 18 0a9 9 0 0 0 -18 0\"/><path d=\"M12 16v.01\"/><path d=\"M12 13a2 2 0 0 0 .914 -3.782a1.98 1.98 0 0 0 -2.414 .483\"/>","info-circle":"<path d=\"M3 12a9 9 0 1 0 18 0a9 9 0 0 0 -18 0\"/><path d=\"M12 9h.01\"/><path d=\"M11 12h1v4h1\"/>","pencil":"<path d=\"M4 20h4l10.5 -10.5a2.828 2.828 0 1 0 -4 -4l-10.5 10.5v4\"/><path d=\"M13.5 6.5l4 4\"/>","player-play":"<path d=\"M7 4v16l13 -8z\"/>","qrcode":"<path d=\"M4 4m0 1a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v4a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1z\"/><path d=\"M7 17l0 .01\"/><path d=\"M14 4m0 1a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v4a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1z\"/><path d=\"M7 7l0 .01\"/><path d=\"M4 14m0 1a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v4a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1z\"/><path d=\"M17 7l0 .01\"/><path d=\"M14 14l3 0\"/><path d=\"M20 14l0 .01\"/><path d=\"M14 14l0 3\"/><path d=\"M14 20l3 0\"/><path d=\"M17 17l3 0\"/><path d=\"M20 17l0 3\"/>","search":"<path d=\"M10 10m-7 0a7 7 0 1 0 14 0a7 7 0 1 0 -14 0\"/><path d=\"M21 21l-6 -6\"/>","square-check":"<path d=\"M3 3m0 2a2 2 0 0 1 2 -2h14a2 2 0 0 1 2 2v14a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2z\"/><path d=\"M9 12l2 2l4 -4\"/>"};
  var FILLED = { 'trophy-filled': '<path d="M17 3a1 1 0 0 1 .993 .883l.007 .117v2.17a3 3 0 1 1 0 5.659v.171a6.002 6.002 0 0 1 -5 5.917v2.083h3a1 1 0 0 1 .117 1.993l-.117 .007h-8a1 1 0 0 1 -.117 -1.993l.117 -.007h3v-2.083a6.002 6.002 0 0 1 -4.996 -5.692l-.004 -.225v-.171a3 3 0 0 1 -3.996 -2.653l-.003 -.176l.005 -.176a3 3 0 0 1 3.995 -2.654l-.001 -2.17a1 1 0 0 1 1 -1h10zm-12 5a1 1 0 1 0 0 2a1 1 0 0 0 0 -2zm14 0a1 1 0 1 0 0 2a1 1 0 0 0 0 -2z"/>' };
  // Pages that write icons as HTML (<i class="ti ti-name">) get them swapped for the inline picture as they appear.
  function swapOne(el) {
    var m = /(?:^|\s)ti-([a-z0-9-]+)/.exec(el.className);
    if (!m || !el.parentNode) return;
    var svg = window.icon(m[1]);
    svg.setAttribute('class', el.className);
    if (el.getAttribute('style')) svg.setAttribute('style', el.getAttribute('style'));
    el.parentNode.replaceChild(svg, el);
  }
  function swapIcons(root) {
    if (root.matches && root.matches('i.ti')) { swapOne(root); return; }
    var list = root.querySelectorAll ? root.querySelectorAll('i.ti') : [];
    for (var k = 0; k < list.length; k++) swapOne(list[k]);
  }
  if (typeof MutationObserver !== 'undefined') {
    var startSwap = function () {
      swapIcons(document);
      new MutationObserver(function (muts) {
        for (var k = 0; k < muts.length; k++) {
          for (var j = 0; j < muts[k].addedNodes.length; j++) {
            var nd = muts[k].addedNodes[j];
            if (nd.nodeType !== 1) continue;
            swapIcons(nd);
          }
        }
      }).observe(document.documentElement, { childList: true, subtree: true });
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', startSwap); else startSwap();
  }
  window.icon = function (name, cls) {
    var wrap = document.createElement('span');
    wrap.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + (ICONS[name] || '') + '</svg>';
    var svg = wrap.firstChild;
    if (FILLED[name]) { svg.innerHTML = FILLED[name]; svg.setAttribute('fill', 'currentColor'); svg.setAttribute('stroke', 'none'); }
    svg.setAttribute('class', 'ti ti-' + name + (cls ? ' ' + cls : ''));
    return svg;
  };

  var PSIL = window.PSIL = {};

  // ---------- Supabase RPC ----------
  function cfg() { return window.PSI_CONFIG || {}; }
  function base() { return String(cfg().SUPABASE_URL || '').replace(/\/+$/, ''); }
  function key() { return cfg().SUPABASE_ANON_KEY || ''; }

  PSIL.rpc = function (fn, p, opts) {
    if (!base() || !key()) return Promise.reject(Object.assign(new Error('PSI Live is not set up yet. Add your Supabase URL and key to config.js.'), { app: true }));
    // A request that never answers must not freeze a screen: give up after 5 seconds so the next poll can try again.
    var ctl = (!(opts && opts.keepalive) && window.AbortController) ? new AbortController() : null;
    var timer = ctl ? setTimeout(function () { ctl.abort(); }, 5000) : null;
    return fetch(base() + '/rest/v1/rpc/' + fn, {
      method: 'POST',
      keepalive: !!(opts && opts.keepalive),
      signal: ctl ? ctl.signal : undefined,
      headers: { apikey: key(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ p: p })
    }).finally(function () { if (timer) clearTimeout(timer); }).then(function (r) {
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
  var sb = null, SB_BASE = (document.currentScript && document.currentScript.src || '').replace(/[^\/]*$/, '');
  var sbWaiters = null;
  // The realtime library is big (220 KB). Load it after the first screen is up; polling covers the gap.
  function withSupabase(cb) {
    if (window.supabase && window.supabase.createClient) return cb();
    if (sbWaiters) { sbWaiters.push(cb); return; }
    sbWaiters = [cb];
    var el = document.createElement('script');
    el.src = SB_BASE + 'vendor/supabase.js';
    el.onload = el.onerror = function () { var w = sbWaiters; sbWaiters = null; w.forEach(function (f) { f(); }); };
    document.head.append(el);
  }
  function subscribe(topics, onNudge, onLive) {
    var chans = [], cancelled = false;
    withSupabase(function () {
      if (cancelled) return;
      try {
        if (!window.supabase || !window.supabase.createClient || !base()) return;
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
    });
    return function () { cancelled = true; chans.forEach(function (ch) { try { sb.removeChannel(ch); } catch (e) {} }); };
  }

  // ---------- question text kept on this computer, so a slide can draw itself before the server answers ----------
  // The ribbon pane saves the course's questions here when the instructor picks the course.
  function lsGet(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  PSIL.saveCourseQuestions = function (code, qs) {
    if (!code || !qs || !qs.length) return;
    var all = lsGet('psil.cq.v1') || {};
    all[code] = { at: Date.now(), full: true, total: qs.length, q: {} };
    qs.forEach(function (q, i) {
      all[code].q[q.id] = { n: i + 1, text: q.text, options: q.options, seconds: q.seconds, correct: q.correct, explanation: q.explanation };
    });
    Object.keys(all).sort(function (a, b) { return all[b].at - all[a].at; }).slice(4).forEach(function (k) { delete all[k]; });
    lsSet('psil.cq.v1', all);
  };
  PSIL.savedQuestion = function (code, qid) {
    var c = (lsGet('psil.cq.v1') || {})[code], q = c && c.q[qid];
    return q ? Object.assign({ total: c.total }, q) : null;
  };
  // Remember what the server really showed whenever it differs from the saved copy (a question edited since).
  PSIL.learnQuestion = function (code, st) {
    if (!st || st.view !== 'question' || !st.q) return;
    var all = lsGet('psil.cq.v1') || {}, c = all[code];
    if (!c) return;
    var old = c.q[st.qid] || {}, nw = Object.assign({}, old, { n: st.qn, text: st.q.text, options: st.q.options, seconds: st.q.seconds });
    if (st.phase === 'answer') { nw.correct = st.q.correct; nw.explanation = st.q.explanation; }
    if (JSON.stringify(old) === JSON.stringify(nw) && c.total === st.qtotal) return;
    c.q[st.qid] = nw; c.total = st.qtotal;
    lsSet('psil.cq.v1', all);
  };
  // No saved copy (the pane ran on another computer): use the standard question bank for wording this course still uses.
  // The bank's answer key is left out on purpose, because this course's key may have been edited.
  PSIL.warmQuestions = function (code, key) {
    var have = (lsGet('psil.cq.v1') || {})[code];
    if (have && (have.full || Date.now() - have.at < 3600e3)) return Promise.resolve(false);
    function bank(f) { return fetch(f).then(function (r) { return r.json(); }).then(function (j) { return j.questions || j; }).catch(function () { return []; }); }
    return Promise.all([PSIL.rpc('psil_host_questions', { code: code, key: key }), bank('bank.json'), bank('bank-intro.json')]).then(function (r) {
      var by = {}, all = lsGet('psil.cq.v1') || {}, prev = (all[code] || { q: {} }).q, out = {};
      if (all[code] && all[code].full) return false;
      r[1].concat(r[2]).forEach(function (q) { by[q.id] = q; });
      r[0].questions.forEach(function (q) {
        var b = by[q.id];
        if (prev[q.id] && prev[q.id].text === q.text) out[q.id] = Object.assign({}, prev[q.id], { n: q.n, seconds: q.seconds });
        else if (b && b.text === q.text) out[q.id] = { n: q.n, text: q.text, options: b.options, seconds: q.seconds };
      });
      all[code] = { at: Date.now(), total: r[0].questions.length, q: out };
      lsSet('psil.cq.v1', all);
      return true;
    }).catch(function () { return false; });
  };

  // The big screen (add-in or presenter). claim() returns {view,qid,reveal} when this screen should be showing
  // something right now (that also acts as the heartbeat), or null to just watch.
  PSIL.hostLoop = function (o) {
    var stopped = false, busy = false, again = false, pollT = null, dlT = null, live = false, offset = 0, unsub = null, nudgeT = null;
    var busySince = 0, lastNow = 0;
    function tick() {
      if (stopped) return;
      // If the previous call has not answered in over a second, ask again in parallel instead of waiting.
      // (These calls are safe to repeat: asking for the same screen twice changes nothing.)
      if (busy && Date.now() - busySince > 1200) busy = false;
      if (busy) { again = true; return; }
      busy = true; busySince = Date.now();
      var c = o.claim ? o.claim() : null;
      var p = c ? PSIL.rpc('psil_live_set', Object.assign({ code: o.code, key: o.key, src: o.src }, c))
                : PSIL.rpc('psil_host_state', { code: o.code, key: o.key });
      p.then(function (v) {
        if (stopped) return;
        // Calls can overlap when the slide changes; a slower, older answer must not undo a newer one.
        if (v.now && v.now < lastNow) return;
        lastNow = v.now || lastNow;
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
    function wake() { if (document.visibilityState !== 'hidden') tick(); }
    window.addEventListener('pagehide', release);
    document.addEventListener('visibilitychange', wake);
    return {
      refresh: tick,
      now: function () { busy = false; tick(); },     // the slide just changed: do not wait for a call already under way
      stop: function () { stopped = true; clearTimeout(pollT); clearTimeout(dlT); clearTimeout(nudgeT); if (unsub) unsub(); window.removeEventListener('pagehide', release); document.removeEventListener('visibilitychange', wake); },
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
  // Course codes are letters and digits; capitals, dashes and spaces don't matter ("e26-ttc-p6" = "E26TTCP6").
  PSIL.normCode = function (c) { return String(c || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 40); };
  // How a code is shown: a Hub course keeps its own spelling (E26-TTC-P6); an old 6-digit code is spaced (483 916).
  PSIL.fmtCode = function (c, label) {
    if (label && PSIL.normCode(label) === PSIL.normCode(c) && label !== c) return label;
    c = String(c || ''); return /^\d{6}$/.test(c) ? c.slice(0, 3) + ' ' + c.slice(3) : c;
  };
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

  PSIL.downloadManifest = function (template, filename) {
    return fetch(template || 'addin/manifest.template.xml').then(function (r) { return r.text(); }).then(function (tpl) {
      var root = PSIL.pageBase().replace(/\/$/, '');
      var origin = location.origin;
      var xml = tpl.replace(/<AppDomain>\{\{BASE_ORIGIN\}\}<\/AppDomain>/, '<AppDomain>' + origin + '</AppDomain>').replace(/\{\{BASE_URL\}\}/g, root);
      xml = cfg().SUPABASE_URL ? xml.replace(/\{\{SUPABASE_URL\}\}/g, base())
                               : xml.replace(/\s*<AppDomain>\{\{SUPABASE_URL\}\}<\/AppDomain>/, '');
      var a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([xml], { type: 'application/xml' }));
      a.download = filename || 'psi-live-manifest.xml';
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
