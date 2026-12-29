// PSI Live panel, shared by the PowerPoint ribbon pane (mode 'pane'), the browser presenter (mode 'present')
// and the admin page (sign-in helpers only).
// Ribbon pane: sign in with Microsoft, pick a PSI PM Hub course, tick questions, add them to the deck as slides.
// Each added slide carries its own PSI Live slide box, already set to show the right screen.
(function () {
  var root = null, OPTS = { mode: 'pane' };
  var qp = new URLSearchParams(location.search);
  var MOCK = !!qp.get('mock');
  var MS = (window.PSI_CONFIG || {}).MS || {};
  var CONTENT_ADDIN_ID = '7b0c6f3e-5c1d-4d52-9a55-3f0e2a6b8c11';   // the PSI Live slide box (manifest.template.xml <Id>)
  var CONTENT_ADDIN_VERSION = '2.0.0.0';                             // ...and its <Version>
  var WE = 'http://schemas.microsoft.com/office/webextensions/webextension/2010/11';
  var R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  var LS = window.localStorage;
  var K = { ms: 'psil.pane.ms', sess: 'psil.pane.sess', course: 'psil.pane.course', ref: 'psil.pane.boxref.v1' };
  var ST = { ms: null, sess: null, course: null, courses: null, chosen: null, questions: [], sel: {}, filter: 'all', search: '', ddOpen: true };

  function jget(k) { try { return JSON.parse(LS.getItem(k)); } catch (e) { return null; } }
  function jset(k, v) { try { if (v == null) LS.removeItem(k); else LS.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

  // ---------------------------------------------------------------- host: real PowerPoint, or a browser stand-in for testing
  var Host = {
    name: 'browser',
    insert: function (b64) { (window.__inserted = window.__inserted || []).push(b64); return Promise.resolve(); },
    position: function () { return Promise.resolve(window.__mockIndex || 3); },
    deckBytes: function () { return fetch('/__mock/deck.pptx').then(function (r) { if (!r.ok) throw new Error('no mock deck'); return r.arrayBuffer(); }); },
    deckId: function () {
      var k = 'psil.mockpane.deck.' + (qp.get('deck') || 'd'), v = LS.getItem(k);
      if (!v) { v = newDeckId(); LS.setItem(k, v); }
      return Promise.resolve(v);
    },
    tagSet: function (k, v) { LS.setItem('psil.mocktag.' + (qp.get('deck') || 'd'), v); return Promise.resolve(); }
  };
  function newDeckId() { return 'd-' + Array.prototype.map.call((window.crypto || {}).getRandomValues ? crypto.getRandomValues(new Uint8Array(12)) : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(function () { return Math.random() * 256 | 0; }), function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); }
  function officeHost() {
    return {
      name: 'office',
      insert: function (b64) {
        return PowerPoint.run(function (ctx) {
          var opts = { formatting: 'UseDestinationTheme' };
          var go = function () { ctx.presentation.insertSlidesFromBase64(b64, opts); return ctx.sync(); };
          if (!Office.context.requirements.isSetSupported('PowerPointApi', '1.5')) return go();
          var sel = ctx.presentation.getSelectedSlides(); sel.load('items/id');
          return ctx.sync().then(function () { if (sel.items.length) opts.targetSlideId = sel.items[sel.items.length - 1].id; return go(); });
        });
      },
      // 1-based number of the selected slide, so the "done" screen can say where the new slides landed
      position: function () {
        if (!Office.context.requirements.isSetSupported('PowerPointApi', '1.5')) return Promise.resolve(null);
        return PowerPoint.run(function (ctx) {
          var all = ctx.presentation.slides; all.load('items/id');
          var sel = ctx.presentation.getSelectedSlides(); sel.load('items/id');
          return ctx.sync().then(function () {
            if (!sel.items.length) return null;
            var last = sel.items[sel.items.length - 1].id;
            for (var i = 0; i < all.items.length; i++) if (all.items[i].id === last) return i + 1;
            return null;
          });
        }).catch(function () { return null; });
      },
      // this deck's own id, kept in the deck (the pane's settings are saved inside the presentation)
      deckId: function () {
        var S = Office.context.document.settings, v = S.get('deck');
        if (v) return Promise.resolve(v);
        v = newDeckId(); S.set('deck', v);
        return new Promise(function (res) { S.saveAsync(function () { res(v); }); });
      },
      // write the chosen course into the presentation so its slide boxes can read it
      tagSet: function (k, v) {
        if (!Office.context.requirements.isSetSupported('PowerPointApi', '1.3')) return Promise.reject(new Error('tags not supported'));
        return PowerPoint.run(function (ctx) { ctx.presentation.tags.add(k, v); return ctx.sync(); });
      },
      // the whole deck as a .pptx, read once per computer to copy how PowerPoint writes a PSI Live slide box
      deckBytes: function () {
        return new Promise(function (res, rej) {
          Office.context.document.getFileAsync(Office.FileType.Compressed, { sliceSize: 4194304 }, function (r) {
            if (r.status !== Office.AsyncResultStatus.Succeeded) return rej(new Error(r.error.message));
            var f = r.value, n = f.sliceCount, parts = [], got = 0;
            (function next(i) {
              f.getSliceAsync(i, function (s) {
                if (s.status !== Office.AsyncResultStatus.Succeeded) { f.closeAsync(); return rej(new Error(s.error.message)); }
                parts[i] = new Uint8Array(s.value.data); got++;
                if (got === n) {
                  f.closeAsync();
                  var total = parts.reduce(function (a, p) { return a + p.length; }, 0), out = new Uint8Array(total), o = 0;
                  parts.forEach(function (p) { out.set(p, o); o += p.length; });
                  res(out.buffer);
                } else next(i + 1);
              });
            })(0);
          });
        });
      }
    };
  }

  // ---------------------------------------------------------------- Microsoft sign-in (through auth.html)
  function msSignIn(switchAccount) {
    var url = PSIL.pageBase() + 'auth.html?' + (MOCK ? 'mock=1&as=' + encodeURIComponent(qp.get('as') || 'scottj@psipm.com|Scott Johnson') : '') + (switchAccount ? '&switch=1' : '');
    return new Promise(function (res, rej) {
      function take(m) {
        if (!m || m.psilAuth !== 1) return;
        if (!m.ok) return rej(new Error(m.error || 'Sign-in failed.'));
        ST.ms = { token: m.token, exp: m.exp, name: m.name, email: m.email };
        jset(K.ms, ST.ms); res(ST.ms);
      }
      if (Host.name === 'office' && Office.context.ui && Office.context.ui.displayDialogAsync) {
        Office.context.ui.displayDialogAsync(url, { height: 60, width: 30, promptBeforeOpen: false }, function (r) {
          if (r.status !== Office.AsyncResultStatus.Succeeded) return rej(new Error(r.error.message));
          var d = r.value, finished = false;
          d.addEventHandler(Office.EventType.DialogMessageReceived, function (a) {
            finished = true; try { d.close(); } catch (e) {}
            try { take(JSON.parse(a.message)); } catch (e) { rej(new Error('Sign-in returned something unexpected.')); }
          });
          d.addEventHandler(Office.EventType.DialogEventReceived, function () { if (!finished) rej(new Error('The sign-in window was closed.')); });
        });
      } else {
        var w = window.open(url, 'psilauth', 'width=480,height=640');
        if (!w) return rej(new Error('Your browser blocked the sign-in window. Allow pop-ups for this site and try again.'));
        var on = function (e) { if (e.origin !== location.origin || !e.data || e.data.psilAuth !== 1) return; window.removeEventListener('message', on); take(e.data); };
        window.addEventListener('message', on);
      }
    });
  }
  function msToken() {
    if (ST.ms && ST.ms.exp > Date.now() + 120e3) return Promise.resolve(ST.ms);
    return msSignIn(false);
  }

  // ---------------------------------------------------------------- PSI PM Hub courses (SharePoint Courses list, read like the Hub does)
  function graphAll(path) {
    var out = [];
    function step(u, retried) {
      return msToken().then(function (ms) {
        return fetch(u, { headers: { Authorization: 'Bearer ' + ms.token } });
      }).then(function (r) {
        if (r.status === 401 && !retried) { ST.ms = null; jset(K.ms, null); return step(u, true); }
        if (!r.ok) return r.text().then(function (t) { throw new Error('SharePoint said: ' + (t || r.status).toString().slice(0, 200)); });
        return r.json().then(function (d) { out.push.apply(out, d.value || []); return d['@odata.nextLink'] ? step(d['@odata.nextLink'], false) : out; });
      });
    }
    return step('https://graph.microsoft.com/v1.0' + path, false);
  }
  function fieldVal(f, k) { var v = f && f[k]; if (v == null) return ''; return typeof v === 'object' ? (v.Value || v.LookupValue || '') : v; }
  function instructorNames(f) {
    var raw = f ? f.Instructor : null; if (raw == null) return [];
    return (Array.isArray(raw) ? raw : [raw]).map(function (x) { return (x && typeof x === 'object') ? (x.Value || x.LookupValue || '') : x; })
      .map(function (x) { return String(x == null ? '' : x).trim(); }).filter(Boolean);
  }
  function namesMatch(a, b) {   // same rule as the Hub's "My upcoming classes"
    if (!a || !b) return false;
    var A = a.trim().toLowerCase(), B = b.trim().toLowerCase();
    if (A === B) return true;
    var fa = A.split(/\s+/)[0], fb = B.split(/\s+/)[0];
    return A === fb || B === fa || fa === fb;
  }
  function parseDay(v) { var m = String(v || '').slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; }
  function shortDate(d) { return d ? d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '?'; }
  function loadCourses() {
    var src = MOCK ? fetch('/__mock/courses.json').then(function (r) { return r.json(); }).then(function (d) { return d.value; })
                   : graphAll('/sites/' + MS.siteHostname + ',' + MS.siteId + '/lists/' + MS.coursesListId + '/items?expand=fields&$top=500');
    return src.then(function (items) {
      var me = (ST.sess && ST.sess.name) || (ST.ms && ST.ms.name) || '';
      return items.map(function (it) {
        var f = it.fields || {};
        return { label: String(f.Title || '').trim(), type: fieldVal(f, 'CourseType'), partner: fieldVal(f, 'Partner'), status: fieldVal(f, 'Status'),
                 start: parseDay(f.StartDate), end: parseDay(f.EndDate), names: instructorNames(f) };
      }).filter(function (c) {
        if (!c.label || (c.status !== 'Upcoming' && c.status !== 'In Progress')) return false;
        if (ST.sess && ST.sess.leader) return true;
        return c.names.some(function (n) { return namesMatch(n, me); });
      }).sort(function (a, b) {
        if (a.status !== b.status) return a.status === 'In Progress' ? -1 : 1;
        return (a.start ? a.start.getTime() : 9e15) - (b.start ? b.start.getTime() : 9e15);
      });
    });
  }

  // ---------------------------------------------------------------- screens
  var HEAD = '<div class="hd"><img src="logo.png" alt=""><div><h2>PSI Live</h2><div class="t">Live questions for your slides</div></div></div>';
  var MSLOGO = '<svg width="20" height="20" viewBox="0 0 21 21" aria-hidden="true"><rect x="1" y="1" width="9" height="9" fill="#f25022"/><rect x="11" y="1" width="9" height="9" fill="#7fba00"/><rect x="1" y="11" width="9" height="9" fill="#00a4ef"/><rect x="11" y="11" width="9" height="9" fill="#ffb900"/></svg>';
  function paint(html) { root.innerHTML = html; }
  function who() {
    var n = (ST.sess && ST.sess.name) || '', e = (ST.sess && ST.sess.email) || '';
    var ini = n.split(/\s+/).map(function (p) { return p[0] || ''; }).join('').slice(0, 2).toUpperCase();
    return '<div class="who"><div class="av">' + esc(ini) + '</div><div><div class="nm2">' + esc(n) + '</div><div class="t">' + esc(e) + '</div></div><button class="link" data-act="signout">Sign out</button></div>';
  }
  function busy(msg) { paint(HEAD + '<div class="center"><div class="spin"></div><div class="sub">' + esc(msg) + '</div></div>'); }

  function screenSignIn(err) {
    paint(HEAD + '<div class="center"><img class="big" src="logo.png" alt=""><div class="h1">Sign in to PSI Live</div>' +
      '<div class="sub">Use your PSI PM Microsoft account, the same one you use for the PSI PM Hub.</div>' +
      '<button class="pbtn ms" data-act="signin">' + MSLOGO + ' Sign in with Microsoft</button>' +
      '<div class="note">Only PSI PM instructors can sign in.</div>' + (err ? '<div class="perr">' + esc(err) + '</div>' : '') + '</div>');
  }
  function doSignIn(switchAccount) {
    busy('Waiting for Microsoft sign-in…');
    msSignIn(switchAccount).then(function (ms) {
      busy('Checking your PSI Live access…');
      return PSIL.rpc('psil_ms_session', { token: ms.token });
    }).then(function (s) {
      ST.sess = s; jset(K.sess, s); screenCourses();
    }).catch(function (e) { screenSignIn(e.message); });
  }

  function screenCourses(err) {
    busy('Loading your courses from the PSI PM Hub…');
    loadCourses().then(function (list) { ST.courses = list; if (!ST.chosen && list.length) ST.chosen = list[0]; drawCourses(err); })
      .catch(function (e) { ST.courses = []; drawCourses(e.message); });
  }
  function courseLine(c) { return '<span class="ty">' + esc(c.type || 'Course') + '</span>' + (c.partner ? ' · ' + esc(c.partner) : ''); }
  function drawCourses(err) {
    var list = ST.courses || [], c = ST.chosen;
    var body;
    if (!list.length) {
      body = '<div class="empty">No upcoming or in-progress PSI PM Hub classes list you as the instructor.<br>If that looks wrong, your name in the Hub\'s Courses list may not match your Microsoft name.</div>';
    } else {
      var opts = list.map(function (x, i) {
        return '<button class="opt' + (c === x ? ' sel' : '') + '" data-act="pick" data-i="' + i + '"><div class="oc">' + esc(x.label) + '</div>' +
          '<div class="om">' + courseLine(x) + '</div><div class="om2"><span class="st ' + (x.status === 'In Progress' ? 'ip' : 'up') + '">' +
          (x.status === 'In Progress' ? 'In progress' : 'Upcoming') + '</span> ' + shortDate(x.start) + ' – ' + shortDate(x.end) + '</div></button>';
      }).join('');
      body = '<button class="dd' + (ST.ddOpen ? ' open' : '') + '" data-act="dd"><span><b>' + esc(c ? c.label : 'Choose…') + '</b> ' +
        (c ? '<span class="t">· ' + esc(c.type || '') + (c.partner ? ' · ' + esc(c.partner) : '') + '</span>' : '') + '</span><i class="ti ti-chevron-' + (ST.ddOpen ? 'up' : 'down') + '"></i></button>' +
        (ST.ddOpen ? '<div class="ddl">' + opts + '<div class="ddf"><i class="ti ti-info-circle"></i> Your upcoming and in-progress classes from the PSI PM Hub</div></div>' : '');
    }
    paint(HEAD + who() + '<div style="padding:14px 16px 0;flex:1;display:flex;flex-direction:column;min-height:0"><div class="lbl2">Choose your course</div>' + body +
      '<button class="link" style="margin:12px 0 0;align-self:flex-start" data-act="typecode">Enter a course code instead</button>' +
      '<div id="typed"></div>' + (err ? '<div class="perr">' + esc(err) + '</div>' : '') + '</div>' +
      '<div class="ft"><button class="pbtn" data-act="usecourse"' + (c ? '' : ' disabled') + '><i class="ti ti-arrow-right"></i> Use this course</button>' +
      '<div class="note">The first time a PMP or Intro to PM course is used, it starts with its PSI question bank.</div></div>');
  }
  // Which question bank a new course starts with: by the Hub course type, or (in PowerPoint) by the questions the
  // open deck's PSI Live slides use. Unknown types start empty, as before.
  var BANKS = [
    { file: 'bank.json', type: /^\s*pmp\s*$/i, ids: /^pmp-/ },
    { file: 'bank-intro.json', type: /intro|^\s*i?t?pm\s*$|fundamental/i, ids: /^ipm-/ }
  ];
  function seedFor(c) {
    var t = c.type || '', hit = null;
    BANKS.forEach(function (b) { if (!hit && b.type.test(t)) hit = b; });
    var pick = hit ? Promise.resolve(hit) : (root && OPTS.mode === 'pane' && Host.deckBytes ? analyzeDeck().then(function (a) {
      var ids = (a.boxes || []).map(function (x) { return (x.b && x.b.qid) || ''; }), found = null;
      BANKS.forEach(function (b) { if (!found && ids.some(function (id) { return b.ids.test(id); })) found = b; });
      return found;
    }).catch(function () { return null; }) : Promise.resolve(null));
    return pick.then(function (b) { return b ? fetch(b.file).then(function (r) { return r.json(); }).then(function (d) { return d.questions; }) : []; });
  }
  function openCourse(c) {
    busy('Opening ' + c.label + '…');
    seedFor(c).then(function (qs) {
      return PSIL.rpc('psil_ms_course', { sess: ST.sess.sess, label: c.label, title: [c.type, c.partner].filter(Boolean).join(' · ') || c.label, type: c.type || '', seed: qs });
    }).then(function (r) {
      ST.course = { code: r.code, label: r.label, title: r.title, type: r.type || c.type, key: r.hostKey, partner: c.partner || '' };
      ST.questions = r.questions || []; ST.sel = {}; ST.filter = 'all'; ST.search = '';
      jset(K.course, ST.course);
      if (OPTS.mode === 'present') {
        var saved = jget('psil.present.sel.' + ST.course.code) || [];
        ST.questions.forEach(function (q) { if (saved.indexOf(q.id) >= 0) ST.sel[q.id] = true; });
        screenPicker();
      } else screenReady();
    }).catch(function (e) {
      if (/expired/i.test(e.message)) { ST.sess = null; jset(K.sess, null); return screenSignIn(e.message); }
      drawCourses(e.message);
    });
  }

  // Tell this deck's slide boxes which course to run (three ways; the boxes use the first that reaches them).
  function setActive(deckIds) {
    var c = ST.course, rec = { code: c.code, label: c.label, key: c.key, title: c.title, at: Date.now() };
    var map = jget('psil.active.v1') || {};
    deckIds.forEach(function (d) { map[d] = rec; });
    jset('psil.active.v1', map);
    PSIL.saveCourseQuestions(c.code, ST.questions);   // lets the slides draw themselves without waiting for the server
    var jobs = [Host.tagSet('PSIL_COURSE', JSON.stringify(rec)).catch(function () {})];
    deckIds.forEach(function (d) { jobs.push(PSIL.rpc('psil_deck_set', { sess: ST.sess.sess, deck: d, code: c.code }).catch(function () {})); });
    return Promise.all(jobs);
  }
  function range(nums) {
    if (!nums.length) return '';
    nums = nums.slice().sort(function (a, b) { return a - b; });
    var out = [], s0 = nums[0], prev = nums[0];
    for (var i = 1; i <= nums.length; i++) {
      if (nums[i] === prev + 1) { prev = nums[i]; continue; }
      out.push(s0 === prev ? String(s0) : s0 + '–' + prev); s0 = prev = nums[i];
    }
    return out.join(', ');
  }
  // After a course is picked: record it for this deck, then check every PSI Live slide in the deck against the course.
  function screenReady() {
    busy('Getting this deck ready…');
    var an = null;
    Host.deckId().then(function (d) { ST.deck = d; return analyzeDeck().catch(function () { return { boxes: [] }; }); }).then(function (r) {
      an = r;
      var ids = [ST.deck]; r.boxes.forEach(function (x) { if (x.b.deck && ids.indexOf(x.b.deck) < 0) ids.push(x.b.deck); });
      return setActive(ids);
    }).then(function () { drawReady(an.boxes); }).catch(function (e) { drawReady([], e.message); });
  }
  function drawReady(boxes, err) {
    var c = ST.course, pos = {};
    ST.questions.forEach(function (q, i) { pos[q.id] = i + 1; });
    var joins = boxes.filter(function (x) { return x.b.view === 'join'; });
    var qs = boxes.filter(function (x) { return x.b.view === 'question'; });
    var lbs = boxes.filter(function (x) { return x.b.view === 'leaderboard'; });
    var ok = qs.filter(function (x) { return pos[x.b.qid]; }), bad = qs.filter(function (x) { return !pos[x.b.qid]; });
    var okIds = [], badNs = [];
    ok.forEach(function (x) { if (okIds.indexOf(x.b.qid) < 0) okIds.push(x.b.qid); });
    bad.forEach(function (x) { var n = x.b.n || '?'; if (badNs.indexOf(n) < 0) badNs.push(n); });
    var rows = [];
    function row(kind, icon, a, b) { rows.push('<div class="cr ' + kind + '"><i class="ti ti-' + icon + '"></i><div><b>' + a + '</b><div class="t">' + b + '</div></div></div>'); }
    if (joins.length) row('ok', 'check', 'Join screen', 'Slide ' + range(joins.map(function (x) { return x.slideNo; })));
    else if (boxes.length) row('wn', 'alert-triangle', 'No join screen', 'Students can still join with the code; add a join slide so they see the QR code.');
    if (okIds.length) row('ok', 'check', okIds.length + ' question' + (okIds.length === 1 ? '' : 's') + ' with answer slides',
      'Slides ' + range(ok.map(function (x) { return x.slideNo; })) + ' · Q' + range(okIds.map(function (id) { return pos[id]; })));
    if (lbs.length) row('ok', 'check', lbs.length + ' leaderboard' + (lbs.length === 1 ? '' : 's'), 'Slide ' + range(lbs.map(function (x) { return x.slideNo; })));
    if (bad.length) row('wn', 'alert-triangle', 'Q' + badNs.sort(function (a, b) { return a - b; }).join(', Q') + (badNs.length === 1 ? ' is' : ' are') + ' not in this course',
      'Slides ' + range(bad.map(function (x) { return x.slideNo; })) + ' will say so on screen. Pick the matching course, or add those questions in Course questions.');
    else if (okIds.length) row('ok', 'check', 'All ' + okIds.length + ' question' + (okIds.length === 1 ? ' is' : 's are') + ' in this course', 'Timers and explanations come from Course questions');
    var banner;
    if (!boxes.length) banner = '<div class="banner wn"><i class="ti ti-info-circle"></i><div><b>No PSI Live slides in this deck yet</b><div>Add a join slide and question slides below.</div></div></div>';
    else if (bad.length) banner = '<div class="banner wn"><i class="ti ti-alert-triangle"></i><div><b>' + bad.length + ' slide' + (bad.length === 1 ? ' needs' : 's need') + ' attention</b><div>The deck still runs; those slides will say so on screen.</div></div></div>';
    else banner = '<div class="banner ok"><i class="ti ti-circle-check"></i><div><b>Ready to present</b><div>Start the slide show whenever you like.</div></div></div>';
    paint(HEAD + who() + '<div class="course"><div style="min-width:0"><div class="lbl">Running this deck for</div><div class="nm">' + esc([c.type, c.partner].filter(Boolean).join(' · ') || c.title) + '</div>' +
      '<button class="link" style="margin:2px 0 0;padding:0;font-size:11px" data-act="switch">Switch course <i class="ti ti-chevron-down"></i></button></div>' +
      '<div style="text-align:right"><div class="lbl">Join code</div><div class="cd">' + esc(PSIL.fmtCode(c.code, c.label)) + '</div></div></div>' +
      banner + (rows.length ? '<div class="chk">' + rows.join('') + '</div>' : '') + (err ? '<div class="perr" style="margin:10px 14px 0">' + esc(err) + '</div>' : '') +
      '<div style="flex:1"></div><div class="ft"><button class="pbtn' + (boxes.length ? ' ghost' : '') + '" data-act="edit"><i class="ti ti-pencil"></i> Add or change question slides</button>' +
      '<div class="note" style="margin:0">Students scan the QR code on the join slide or type ' + esc(PSIL.fmtCode(c.code, c.label)) + '.</div></div>');
  }

  function visibleQs() {
    var s = ST.search.trim().toLowerCase();
    return ST.questions.map(function (q, i) { return { q: q, n: i + 1 }; }).filter(function (x) {
      if (ST.filter === 'lb' && !x.q.leaderboard) return false;
      if (/^n\d+$/.test(ST.filter) && String(x.q.night) !== ST.filter.slice(1)) return false;
      return !s || x.q.text.toLowerCase().indexOf(s) >= 0 || String(x.n) === s;
    });
  }
  function nSel() { return Object.keys(ST.sel).filter(function (k) { return ST.sel[k]; }).length; }
  function screenPicker(err) {
    var c = ST.course, qs = ST.questions;
    var nights = []; qs.forEach(function (q) { if (q.night != null && nights.indexOf(q.night) < 0) nights.push(q.night); }); nights.sort(function (a, b) { return a - b; });
    var chips = '<button class="chip' + (ST.filter === 'all' ? ' on' : '') + '" data-act="filter" data-f="all">All ' + qs.length + '</button>' +
      nights.map(function (n) { return '<button class="chip' + (ST.filter === 'n' + n ? ' on' : '') + '" data-act="filter" data-f="n' + n + '">Night ' + n + '</button>'; }).join('') +
      (qs.some(function (q) { return q.leaderboard; }) ? '<button class="chip g' + (ST.filter === 'lb' ? ' on' : '') + '" data-act="filter" data-f="lb" title="Leaderboard questions"><i class="ti ti-trophy"></i></button>' : '');
    var count = nSel();
    paint(HEAD + '<div class="course"><div style="min-width:0"><div class="lbl">Course' + (c.type ? ' · ' + esc(c.type) : '') + '</div><div class="nm">' + esc(c.partner || c.title) + '</div>' +
      (OPTS.mode === 'present'
        ? '<button class="link" style="margin:2px 0 0;padding:0;font-size:11px" data-act="switch">Switch course <i class="ti ti-chevron-down"></i></button></div>'
        : '<button class="link" style="margin:2px 0 0;padding:0;font-size:11px" data-act="ready"><i class="ti ti-arrow-left"></i> Back to deck check</button></div>') +
      '<div style="text-align:right"><div class="lbl">Join code</div><div class="cd">' + esc(PSIL.fmtCode(c.code, c.label)) + '</div></div></div>' +
      (qs.length ? '<label class="search"><i class="ti ti-search"></i><input id="q" placeholder="Search ' + qs.length + ' questions" value="' + esc(ST.search) + '" aria-label="Search questions"></label>' +
        '<div class="chips">' + chips + '</div>' +
        '<div class="selrow"><button data-act="selall"><i class="ti ti-square-check"></i> Select all shown</button><span><b>' + count + '</b> selected</span></div>' +
        '<div class="list" id="list"></div>'
        : '<div class="empty" style="flex:1">This course has no questions yet.<br>Add them on the PSI Live admin page under Course questions, then come back.</div>') +
      '<div class="ft">' + (err ? '<div class="perr" style="margin:0">' + err + '</div>' : '') + footer(count) + '</div>');
    drawList();
    var qin = document.getElementById('q');
    if (qin) qin.addEventListener('input', function () { ST.search = qin.value; drawList(); });
  }
  function footer(count) {
    if (OPTS.mode === 'present') {
      return '<div class="flow"><span><i class="ti ti-qrcode"></i> Join</span>→<span><i class="ti ti-help-circle"></i> Question</span>→<span><i class="ti ti-bulb"></i> Answer</span>→<span class="g"><i class="ti ti-trophy"></i> Leaderboard*</span></div>' +
        '<button class="pbtn" data-act="start"' + (count ? '' : ' disabled') + '><i class="ti ti-player-play"></i> ' + startLabel(count) + '</button>' +
        '<div class="note" style="margin:0">Opens the join screen first. Right arrow moves on; the answer shows before the next question. *After flagged questions.</div>';
    }
    return '<div class="flow"><span><i class="ti ti-help-circle"></i> Question</span>→<span><i class="ti ti-bulb"></i> Answer</span>→<span class="g"><i class="ti ti-trophy"></i> Leaderboard*</span></div>' +
      '<button class="pbtn ghost" data-act="addjoin"><i class="ti ti-qrcode"></i> Add join slide</button>' +
      '<button class="pbtn" data-act="addq"' + (count ? '' : ' disabled') + '><i class="ti ti-plus"></i> ' + addLabel(count) + '</button>' +
      '<div class="note" style="margin:0">*Only after questions flagged for a leaderboard. New slides go after the selected slide.</div>';
  }
  function addLabel(n) { return n ? 'Add ' + n + ' question' + (n === 1 ? '' : 's') + ' to this deck' : 'Tick the questions to add'; }
  function startLabel(n) { return n ? 'Start presenting · ' + n + ' question' + (n === 1 ? '' : 's') : 'Tick the questions to present'; }
  function drawList() {
    var el = document.getElementById('list'); if (!el) return;
    var vis = visibleQs();
    el.innerHTML = vis.length ? vis.map(function (x) {
      var on = !!ST.sel[x.q.id];
      return '<button class="pq' + (on ? ' on' : '') + '" data-act="toggle" data-id="' + esc(x.q.id) + '"><div class="num">' + x.n + '</div><div style="flex:1;min-width:0"><div class="qt">' + esc(x.q.text) + '</div>' +
        '<div class="meta"><span><i class="ti ti-clock"></i> ' + x.q.seconds + 's</span>' + (x.q.leaderboard ? '<span class="tr"><i class="ti ti-trophy"></i> Leaderboard after</span>' : '') + '</div></div>' +
        '<div class="ck">' + (on ? '<i class="ti ti-check"></i>' : '') + '</div></button>';
    }).join('') : '<div class="empty">No questions match.</div>';
  }
  function refreshCounts() {
    var count = nSel();
    var b = root.querySelector('[data-act="addq"]');
    if (b) { b.disabled = !count; b.innerHTML = '<i class="ti ti-plus"></i> ' + addLabel(count); }
    var st = root.querySelector('[data-act="start"]');
    if (st) { st.disabled = !count; st.innerHTML = '<i class="ti ti-player-play"></i> ' + startLabel(count); }
    var s = root.querySelector('.selrow b'); if (s) s.textContent = count;
  }

  // ---------------------------------------------------------------- building the slides
  // How a PSI Live slide box is written into a deck. Built in: the slide box add-in as deployed through the Microsoft 365
  // admin center (storeType EXCatalog, id = the add-in's manifest GUID). If PowerPoint has already written a box somewhere
  // (in this deck, or one seen earlier and saved for PSI PM), that exact copy is preferred.
  var BUILT_IN_BOX = {
    ref: '<we:reference xmlns:we="' + WE + '" id="' + CONTENT_ADDIN_ID + '" version="' + CONTENT_ADDIN_VERSION + '" store="EXCatalog" storeType="EXCatalog"/>',
    alt: '', frame: '', builtIn: true
  };
  function getBoxRef() {
    var cached = jget(K.ref);
    if (cached && cached.ref) return Promise.resolve(cached);
    return PSIL.rpc('psil_boxref_get', {}).catch(function () { return null; }).then(function (shared) {
      if (shared && shared.ref) { jset(K.ref, shared); return shared; }
      return analyzeDeck().catch(function () { return {}; }).then(function (an) { return an.box || BUILT_IN_BOX; });
    });
  }
  // Reads the deck file: finds how PowerPoint stores a PSI Live slide box (to copy it), and lists every PSI Live slide in order.
  function analyzeDeck() {
    var P = new DOMParser(), S = new XMLSerializer();
    return Host.deckBytes().then(function (buf) { return JSZip.loadAsync(buf); }).then(function (zip) {
      function txt(n) { return zip.file(n) ? zip.file(n).async('string') : Promise.resolve(''); }
      function relsOf(x) { var d = P.parseFromString(x || '<r/>', 'application/xml'), o = {}; Array.prototype.forEach.call(d.getElementsByTagName('Relationship'), function (r) { o[r.getAttribute('Id')] = r.getAttribute('Target') || ''; }); return o; }
      return Promise.all([txt('ppt/presentation.xml'), txt('ppt/_rels/presentation.xml.rels')]).then(function (t) {
        var pres = P.parseFromString(t[0], 'application/xml'), prels = relsOf(t[1]);
        var order = Array.prototype.map.call(pres.getElementsByTagNameNS(NS_P, 'sldId'), function (e) { return 'ppt/' + prels[e.getAttributeNS(R, 'id')].replace(/^\//, '').replace(/^ppt\//, ''); });
        var boxes = [], pick = null;
        return order.reduce(function (chain, slidePath, idx) {
          return chain.then(function () {
            var relPath = slidePath.replace(/slides\//, 'slides/_rels/') + '.rels';
            return txt(relPath).then(function (rx) {
              var rels = relsOf(rx);
              var wes = Object.keys(rels).filter(function (k) { return /webextensions\/webextension\d+\.xml$/i.test(rels[k]); });
              if (!wes.length) return;
              return Promise.all([txt(slidePath)].concat(wes.map(function (rid) { var tg = rels[rid]; return txt('ppt/webextensions/' + tg.split('/').pop()).then(function (x) { return { rid: rid, part: 'ppt/webextensions/' + tg.split('/').pop(), x: x }; }); }))).then(function (all) {
                var sx = all.shift(), parts = all, sdoc = null;
                // the name PowerPoint gives the box on the slide (a brand-new box has no settings yet, so this is how we know it)
                function frameNamed(rid) {
                  if (!sdoc) sdoc = P.parseFromString(sx || '<x/>', 'application/xml');
                  var refs = sdoc.getElementsByTagNameNS(WE, 'webextensionref');
                  for (var i = 0; i < refs.length; i++) {
                    if (refs[i].getAttributeNS(R, 'id') !== rid) continue;
                    var el = refs[i]; while (el && el.localName !== 'graphicFrame') el = el.parentNode;
                    var nv = el && el.getElementsByTagNameNS(NS_P, 'cNvPr')[0];
                    if (nv && /psi\s*live/i.test((nv.getAttribute('title') || '') + ' ' + (nv.getAttribute('name') || '') + ' ' + (nv.getAttribute('descr') || ''))) return true;
                  }
                  return false;
                }
                parts.forEach(function (it) {
                  var d = P.parseFromString(it.x, 'application/xml');
                  var ref = d.getElementsByTagNameNS(WE, 'reference')[0]; if (!ref) return;
                  var id = (ref.getAttribute('id') || '').replace(/[{}]/g, '').toLowerCase(), props = {};
                  Array.prototype.forEach.call(d.getElementsByTagNameNS(WE, 'property'), function (pp) { try { props[pp.getAttribute('name')] = JSON.parse(pp.getAttribute('value')); } catch (e) {} });
                  var keys = Object.keys(props);
                  var hasOurs = props.course || props.slide || props.debug != null || keys.some(function (k) { return /^b(:|$)/.test(k); });
                  var score = id === CONTENT_ADDIN_ID ? 3 : hasOurs ? 2 : frameNamed(it.rid) ? 1 : 0;
                  if (!score) return;
                  if (props.slide) boxes.push({ slideNo: idx + 1, b: props.slide });
                  if (!pick || score > pick.score) {
                    var alt = d.getElementsByTagNameNS(WE, 'alternateReferences')[0];
                    pick = { score: score, part: it.part, ref: S.serializeToString(ref), alt: alt ? S.serializeToString(alt) : '' };
                  }
                });
              });
            });
          });
        }, Promise.resolve()).then(function () {
          if (!pick) return { box: null, boxes: boxes };
          return findFrame(zip, pick.part).then(function (frame) {
            var box = { ref: pick.ref, alt: pick.alt, frame: frame || '' };
            if (!(jget(K.ref) || {}).ref) {
              jset(K.ref, box);
              // first time anyone's deck shows PSI Live a box: keep it for every computer at PSI PM
              if (ST.sess) PSIL.rpc('psil_boxref_get', {}).then(function (sh) { if (!sh || !sh.ref) return PSIL.rpc('psil_boxref_set', { sess: ST.sess.sess, box: box }); }).catch(function () {});
            }
            return { box: box, boxes: boxes };
          });
        });
      });
    });
  }
  // The exact markup PowerPoint used to place that slide box, so our new slides match it.
  function findFrame(zip, part) {
    var base = part.split('/').pop();
    var rels = Object.keys(zip.files).filter(function (n) { return /^ppt\/slides\/_rels\/slide\d+\.xml\.rels$/i.test(n); });
    var P = new DOMParser(), S = new XMLSerializer();
    return Promise.all(rels.map(function (n) { return zip.file(n).async('string').then(function (x) { return { n: n, x: x }; }); })).then(function (list) {
      var hit = null;
      list.forEach(function (it) {
        if (hit) return;
        var d = P.parseFromString(it.x, 'application/xml');
        Array.prototype.forEach.call(d.getElementsByTagName('Relationship'), function (r) {
          if (!hit && (r.getAttribute('Target') || '').split('/').pop() === base) hit = { slide: it.n.replace('_rels/', '').replace(/\.rels$/, ''), rid: r.getAttribute('Id') };
        });
      });
      if (!hit || !zip.file(hit.slide)) return '';
      return zip.file(hit.slide).async('string').then(function (x) {
        var d = P.parseFromString(x, 'application/xml');
        var refs = d.getElementsByTagNameNS(WE, 'webextensionref'), el = null;
        for (var i = 0; i < refs.length; i++) if (refs[i].getAttributeNS(R, 'id') === hit.rid) el = refs[i];
        if (!el) return '';
        while (el && el.localName !== 'graphicFrame') el = el.parentNode;
        if (!el) return '';
        var top = el;
        if (el.parentNode && el.parentNode.localName === 'Choice' && el.parentNode.parentNode && el.parentNode.parentNode.localName === 'AlternateContent') {
          top = el.parentNode.parentNode;
          Array.prototype.slice.call(top.childNodes).forEach(function (ch) { if (ch.localName === 'Fallback') top.removeChild(ch); });
          el.parentNode.setAttributeNS('http://www.w3.org/2000/xmlns/', 'xmlns:we', WE);
        }
        Array.prototype.slice.call(top.getElementsByTagNameNS('*', 'extLst')).forEach(function (x) { x.parentNode && x.parentNode.removeChild(x); });
        return S.serializeToString(top);
      });
    }).catch(function () { return ''; });
  }

  var NS_A = 'http://schemas.openxmlformats.org/drawingml/2006/main', NS_P = 'http://schemas.openxmlformats.org/presentationml/2006/main';
  function frameXml(box) {
    var full = '<p:xfrm><a:off x="0" y="0"/><a:ext cx="12192000" cy="6858000"/></p:xfrm>';
    if (box.frame) {
      var d = new DOMParser().parseFromString(box.frame, 'application/xml');
      if (!d.getElementsByTagName('parsererror').length) {
        var ref = d.getElementsByTagNameNS(WE, 'webextensionref')[0];
        if (ref) {
          ref.setAttributeNS(R, 'r:id', 'rId2');
          var gf = d.getElementsByTagNameNS(NS_P, 'graphicFrame')[0];
          var x = gf && gf.getElementsByTagNameNS(NS_P, 'xfrm')[0];
          if (x) {
            var off = x.getElementsByTagNameNS(NS_A, 'off')[0], ext = x.getElementsByTagNameNS(NS_A, 'ext')[0];
            if (off) { off.setAttribute('x', '0'); off.setAttribute('y', '0'); }
            if (ext) { ext.setAttribute('cx', '12192000'); ext.setAttribute('cy', '6858000'); }
          }
          var nv = gf && gf.getElementsByTagNameNS(NS_P, 'cNvPr')[0];
          if (nv) { nv.setAttribute('id', '3'); nv.setAttribute('name', 'PSI Live'); }
          return new XMLSerializer().serializeToString(d.documentElement);
        }
      }
    }
    return '<mc:AlternateContent xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"><mc:Choice xmlns:we="' + WE + '" Requires="we">' +
      '<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="3" name="PSI Live" title="PSI Live"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr>' + full +
      '<a:graphic><a:graphicData uri="' + WE + '"><we:webextensionref r:id="rId2"/></a:graphicData></a:graphic></p:graphicFrame></mc:Choice></mc:AlternateContent>';
  }
  function slideXml(sp, box) {
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<p:sld xmlns:a="' + NS_A + '" xmlns:r="' + R + '" xmlns:p="' + NS_P + '">' +
      '<p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="0F2150"/></a:solidFill><a:effectLst/></p:bgPr></p:bg><p:spTree>' +
      '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>' +
      '<p:sp><p:nvSpPr><p:cNvPr id="2" name="PSI Live label"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr>' +
      '<p:spPr><a:xfrm><a:off x="609600" y="2971800"/><a:ext cx="10972800" cy="914400"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr>' +
      '<p:txBody><a:bodyPr wrap="square" anchor="ctr"/><a:lstStyle/><a:p><a:pPr algn="ctr"/><a:r><a:rPr lang="en-US" sz="2800" b="1"><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill></a:rPr>' +
      '<a:t>' + esc(sp.caption) + '</a:t></a:r></a:p></p:txBody></p:sp>' +
      frameXml(box) +
      '</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>';
  }
  function guid() { var u = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (ch) { var r = Math.random() * 16 | 0; return (ch === 'x' ? r : (r & 3 | 8)).toString(16); }); return '{' + u.toUpperCase() + '}'; }
  function prop(name, value) { return '<we:property name="' + name + '" value="' + esc(JSON.stringify(value)) + '"/>'; }
  function weXml(sp, box) {
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<we:webextension xmlns:we="' + WE + '" id="' + guid() + '">' + box.ref + (box.alt || '<we:alternateReferences/>') +
      '<we:properties>' + prop('slide', sp.binding) + '</we:properties><we:bindings/></we:webextension>';
  }
  function buildDeck(specs, box) {
    return fetch('addin/slide-template.pptx').then(function (r) { return r.arrayBuffer(); }).then(function (b) { return JSZip.loadAsync(b); }).then(function (zip) {
      return Promise.all(['[Content_Types].xml', 'ppt/presentation.xml', 'ppt/_rels/presentation.xml.rels'].map(function (n) { return zip.file(n).async('string'); })).then(function (t) {
        var ct = t[0], pres = t[1], prels = t[2], ids = '', ovr = '', rel = '';
        specs.forEach(function (sp, i) {
          var n = i + 1;
          zip.file('ppt/slides/slide' + n + '.xml', slideXml(sp, box));
          zip.file('ppt/slides/_rels/slide' + n + '.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
            '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout7.xml"/>' +
            '<Relationship Id="rId2" Type="http://schemas.microsoft.com/office/2011/relationships/webextension" Target="../webextensions/webextension' + n + '.xml"/></Relationships>');
          zip.file('ppt/webextensions/webextension' + n + '.xml', weXml(sp, box));
          ovr += '<Override PartName="/ppt/slides/slide' + n + '.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>' +
                 '<Override PartName="/ppt/webextensions/webextension' + n + '.xml" ContentType="application/vnd.ms-office.webextension+xml"/>';
          rel += '<Relationship Id="rIdPsil' + n + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide' + n + '.xml"/>';
          ids += '<p:sldId id="' + (256 + i) + '" r:id="rIdPsil' + n + '"/>';
        });
        zip.file('[Content_Types].xml', ct.replace('</Types>', ovr + '</Types>'));
        zip.file('ppt/_rels/presentation.xml.rels', prels.replace('</Relationships>', rel + '</Relationships>'));
        zip.file('ppt/presentation.xml', pres.replace('<p:sldSz', '<p:sldIdLst>' + ids + '</p:sldIdLst><p:sldSz'));
        return zip.generateAsync({ type: 'base64', compression: 'DEFLATE' });
      });
    });
  }
  function specsFor(kind) {
    var D = ST.deck || '';
    if (kind === 'join') return [{ binding: { deck: D, view: 'join' }, caption: 'PSI Live · Join screen', icon: 'qrcode', label: 'Join screen' }];
    var out = [];
    ST.questions.forEach(function (q, i) {
      if (!ST.sel[q.id]) return;
      var n = i + 1;
      out.push({ binding: { deck: D, view: 'question', qid: q.id, n: n }, caption: 'PSI Live · Question ' + n, icon: 'help-circle', label: 'Q' + n + ' question' });
      out.push({ binding: { deck: D, view: 'question', qid: q.id, reveal: true, n: n }, caption: 'PSI Live · Question ' + n + ' answer', icon: 'bulb', label: 'Q' + n + ' answer' });
      if (q.leaderboard) out.push({ binding: { deck: D, view: 'leaderboard' }, caption: 'PSI Live · Leaderboard', icon: 'trophy', label: 'Leaderboard', gold: true });
    });
    return out;
  }
  function addSlides(kind) {
    var specs = specsFor(kind);
    if (!specs.length) return;
    busy('Adding ' + specs.length + ' slide' + (specs.length === 1 ? '' : 's') + '…');
    var at = null;
    Host.deckId().then(function (d) { ST.deck = d; return Host.position(); }).then(function (p) { at = p; return getBoxRef(); }).then(function (box) {
      return buildDeck(specs, box);
    }).then(function (b64) { return Host.insert(b64); }).then(function () {
      screenDone(specs, at);
    }).catch(function (e) {
      screenPicker('Could not add the slides: ' + esc(e.message || e));
    });
  }
  function screenDone(specs, at) {
    var rows = specs.map(function (sp, i) {
      return '<div><i class="ti ti-' + sp.icon + (sp.gold ? ' g' : '') + '"></i> ' + esc(sp.label) + (at ? '<small>slide ' + (at + 1 + i) + '</small>' : '') + '</div>';
    }).join('');
    ST.sel = {};
    paint(HEAD + '<div class="center"><div class="okc"><i class="ti ti-check"></i></div><div class="h1">' + specs.length + ' slide' + (specs.length === 1 ? '' : 's') + ' added</div>' +
      '<div class="sub">They are ready to present. Questions, timers and explanations stay editable in Course questions.</div>' +
      '<div class="added">' + rows + '</div><button class="pbtn" data-act="ready" style="margin-bottom:8px"><i class="ti ti-checklist"></i> Check the deck</button>' +
      '<button class="pbtn ghost" data-act="back"><i class="ti ti-plus"></i> Add more questions</button></div>');
  }

  // ---------------------------------------------------------------- clicks
  function onClick(e) {
    var t = e.target.closest('[data-act]'); if (!t) return;
    var a = t.getAttribute('data-act');
    if (a === 'signin') doSignIn(false);
    else if (a === 'signout') { signOut(); screenSignIn(); }
    else if (a === 'dd') { ST.ddOpen = !ST.ddOpen; drawCourses(); }
    else if (a === 'pick') { ST.chosen = ST.courses[+t.getAttribute('data-i')]; ST.ddOpen = false; drawCourses(); }
    else if (a === 'usecourse') { if (ST.chosen) openCourse(ST.chosen); }
    else if (a === 'typecode') {
      document.getElementById('typed').innerHTML = '<input class="field" id="typedcode" placeholder="Course code, e.g. E26-TTC-P6" style="margin-top:8px"><button class="pbtn ghost" data-act="usetyped">Open this course</button>';
      document.getElementById('typedcode').focus();
    }
    else if (a === 'usetyped') { var v = (document.getElementById('typedcode').value || '').trim(); if (v) openCourse({ label: v.toUpperCase(), type: '', partner: '' }); }
    else if (a === 'switch') { ST.chosen = null; ST.ddOpen = true; screenCourses(); }
    else if (a === 'filter') { ST.filter = t.getAttribute('data-f'); screenPicker(); }
    else if (a === 'toggle') { var id = t.getAttribute('data-id'); ST.sel[id] = !ST.sel[id]; t.classList.toggle('on', !!ST.sel[id]); t.querySelector('.ck').innerHTML = ST.sel[id] ? '<i class="ti ti-check"></i>' : ''; refreshCounts(); }
    else if (a === 'selall') { var vis = visibleQs(), all = vis.every(function (x) { return ST.sel[x.q.id]; }); vis.forEach(function (x) { ST.sel[x.q.id] = !all; }); drawList(); refreshCounts(); }
    else if (a === 'addjoin') addSlides('join');
    else if (a === 'addq') addSlides('q');
    else if (a === 'back' || a === 'edit') screenPicker();
    else if (a === 'ready') screenReady();
    else if (a === 'start') {
      var chosen = ST.questions.filter(function (q) { return ST.sel[q.id]; });
      jset('psil.present.sel.' + ST.course.code, chosen.map(function (q) { return q.id; }));
      if (OPTS.onStart) OPTS.onStart({ course: ST.course, questions: chosen, all: ST.questions });
    }
  }

  // ---------------------------------------------------------------- start
  function start() {
    ST.ms = jget(K.ms); ST.sess = jget(K.sess); ST.course = jget(K.course);
    var sessOk = ST.sess && ST.sess.sess && ST.sess.expires > Date.now() + 300e3;
    if (!sessOk) { ST.sess = null; return screenSignIn(); }
    if (ST.course && ST.course.label) return openCourse({ label: ST.course.label, type: ST.course.type, partner: ST.course.partner });
    screenCourses();
  }
  function signOut() { ST.sess = ST.ms = ST.course = null; ST.chosen = null; jset(K.sess, null); jset(K.ms, null); jset(K.course, null); }
  function validSession() { var s = jget(K.sess); return (s && s.sess && s.expires > Date.now() + 300e3) ? s : null; }

  window.PSIPanel = {
    // el: the element to draw in. o: { mode: 'pane' | 'present', office: true when running inside PowerPoint, onStart(run) }
    mount: function (el, o) {
      root = el; OPTS = o || { mode: 'pane' };
      if (OPTS.office) Host = officeHost();
      root.addEventListener('click', onClick);
      start();
    },
    show: function () { if (ST.course) screenPicker(); else start(); },   // back to the picker (present mode)
    // sign-in helpers for pages with their own screens (admin.html)
    session: validSession,
    signIn: function () {
      return msSignIn(false).then(function (ms) { return PSIL.rpc('psil_ms_session', { token: ms.token }); })
        .then(function (s) { ST.sess = s; jset(K.sess, s); return s; });
    },
    signOut: signOut,
    hubCourses: function () { ST.sess = validSession(); ST.ms = jget(K.ms); return loadCourses(); },
    openHubCourse: function (c) {
      ST.sess = validSession();
      return seedFor(c).then(function (qs) { return PSIL.rpc('psil_ms_course', { sess: ST.sess.sess, label: c.label, title: [c.type, c.partner].filter(Boolean).join(' · ') || c.label, type: c.type || '', seed: qs }); });
    }
  };
})();
