// The big screen: join slide, question slide, answer slide, leaderboard. Used by the PowerPoint add-in and by present.html.
// It draws a fixed 1280 x 720 stage and scales it to fit whatever window or slide it lives in.
(function () {
  var NS = 'http://www.w3.org/2000/svg';
  var CIRC = 2 * Math.PI * 32;

  window.PSIScreen = {
    // opts: { root, code, controls: { reveal: fn } | null, match: fn(state) -> bool | null }
    mount: function (opts) {
      var root = opts.root, code = opts.code, label = opts.label || null;
      document.documentElement.classList.add('screen');
      var stage = h('div', { class: 'stage' });
      var box = h('div', { class: 'stagebox' }, stage);
      root.append(box);
      function fitStage() {
        var s = Math.min(window.innerWidth / 1280, window.innerHeight / 720);
        stage.style.transform = 'scale(' + s + ')';
      }
      window.addEventListener('resize', fitStage);
      fitStage();

      var sig = '', refs = {}, cur = null, offset = 0, joinUrlText = PSIL.displayUrl(), qrUrl = null;

      function qr() { if (!qrUrl) qrUrl = PSIL.qrDataUrl(PSIL.joinUrl(code)); return qrUrl; }

      function joinCol() {
        var ju = h('span', { class: 'ju' }, joinUrlText);
        var col = h('div', { class: 'joincol' },
          h('div', { class: 'jrow' },
            h('img', { class: 'qrs', src: qr(), alt: 'QR code to join' }),
            h('div', { class: 'jt' },
              h('div', { class: 'jl' }, 'Join with code'),
              h('div', { class: 'jc' }, PSIL.fmtCode(code, label)))),
          h('div', { class: 'juwrap' }, ju));
        col.fitTarget = ju;
        return col;
      }
      function fitJoin(col, max) {
        if (!col || !col.fitTarget) return;
        // the URL has to fit its column on one line, so the font shrinks until it does
        var el = col.fitTarget;
        el.style.whiteSpace = 'nowrap'; el.style.display = 'inline-block';
        var size = max;
        el.style.fontSize = size + 'px';
        var avail = el.parentElement.clientWidth || 268;
        while (el.scrollWidth > avail && size > 8) { size -= 1; el.style.fontSize = size + 'px'; }
        // a letters course code (E26-TTC-P6) stays on one line next to the QR code
        var jc = col.querySelector('.jc'), row = col.querySelector('.jrow'), qr = col.querySelector('.qrs');
        if (jc && row) {
          jc.style.whiteSpace = 'nowrap'; jc.style.display = 'inline-block';
          var room = row.clientWidth - (qr ? qr.offsetWidth : 0) - 16;
          var cs = parseFloat(getComputedStyle(jc).fontSize) || 26;
          while (jc.scrollWidth > room && cs > 11) { cs -= 1; jc.style.fontSize = cs + 'px'; }
        }
      }

      function ring(secs) {
        var svg = document.createElementNS(NS, 'svg');
        svg.setAttribute('viewBox', '0 0 74 74');
        var bg = document.createElementNS(NS, 'circle');
        ['cx', 'cy'].forEach(function (a) { bg.setAttribute(a, 37); });
        bg.setAttribute('r', 32); bg.setAttribute('fill', 'none'); bg.setAttribute('stroke', '#1F3C85'); bg.setAttribute('stroke-width', 7);
        var fg = document.createElementNS(NS, 'circle');
        ['cx', 'cy'].forEach(function (a) { fg.setAttribute(a, 37); });
        fg.setAttribute('r', 32); fg.setAttribute('fill', 'none'); fg.setAttribute('stroke', '#E0B85C'); fg.setAttribute('stroke-width', 7);
        fg.setAttribute('stroke-linecap', 'round'); fg.setAttribute('stroke-dasharray', CIRC); fg.setAttribute('stroke-dashoffset', 0);
        svg.append(bg, fg);
        var n = h('div', { class: 'n' }, String(secs));
        var wrap = h('div', { class: 'ring' }, svg, n);
        wrap.fg = fg; wrap.n = n;
        return wrap;
      }

      function center(big, small) {
        stage.className = 'stage';
        stage.replaceChildren(h('div', { class: 'center-msg' }, h('img', { src: 'logo.png', alt: '' }), h('div', { class: 'big' }, big), small ? h('div', null, small) : null));
        refs = {};
      }

      function buildJoin(s) {
        var col = h('div', { class: 'jbig' },
          h('img', { class: 'qrb', src: qr(), alt: 'QR code to join' }),
          h('div', { class: 'info' },
            h('div', { class: 'jl' }, 'Scan the code or go to'),
            h('span', { class: 'ju' }, joinUrlText),
            h('div', { class: 'jl' }, 'and enter code'),
            h('div', { class: 'jc' }, PSIL.fmtCode(code, label))));
        var cnt = h('span', null, String(s.joined));
        var chip = h('div', { class: 'chip2 gold' }, icon('users'), cnt, h('small', null, 'joined'));
        var names = h('div', { class: 'names' });
        stage.replaceChildren(
          h('div', { class: 'toprow', style: 'justify-content:flex-end' }, h('div', { class: 'rt' }, chip)),
          col,
          h('div', { class: 'jtitle' }, s.title),
          names);
        var ju = col.querySelector('.ju');
        ju.style.whiteSpace = 'nowrap';
        var size = 34; ju.style.fontSize = size + 'px';
        var avail = col.querySelector('.info').clientWidth || 520;
        while (ju.scrollWidth > avail && size > 12) { size -= 1; ju.style.fontSize = size + 'px'; }
        // a long course code (e.g. a study-group name) shrinks to fit instead of wrapping
        var jc = col.querySelector('.jc');
        jc.style.whiteSpace = 'nowrap'; jc.style.display = 'inline-block';
        var cs = parseFloat(getComputedStyle(jc).fontSize) || 64;
        while (jc.scrollWidth > avail && cs > 30) { cs -= 2; jc.style.fontSize = cs + 'px'; }
        if (jc.scrollWidth > avail) {   // a long name (study group): two lines instead of tiny text
          jc.style.whiteSpace = 'normal'; jc.style.display = 'block'; jc.style.lineHeight = '1.1'; jc.style.textWrap = 'balance';
          cs = 40; jc.style.fontSize = cs + 'px';
          while (jc.scrollHeight > cs * 2.5 && cs > 20) { cs -= 2; jc.style.fontSize = cs + 'px'; }
        }
        refs = { cnt: cnt, names: names, shown: [] };
      }
      function updateJoin(s) {
        refs.cnt.textContent = s.joined;
        var list = s.players || [];
        var ok = refs.shown.length <= list.length && refs.shown.every(function (n, i) { return list[i] === n; });
        if (!ok) { refs.names.replaceChildren(); refs.shown = []; }
        for (var i = refs.shown.length; i < list.length; i++) {
          refs.names.append(h('span', { class: 'nm' }, list[i]));
          refs.shown.push(list[i]);
        }
      }

      function topRow(s, answering) {
        var left = h('div', { class: 'qlabel' }, h('img', { src: 'logo.png', alt: '' }), 'Question ' + s.qn + ' of ' + s.qtotal);
        var ans = h('span', null, String(s.answered || 0));
        var chip = h('div', { class: 'chip2' }, icon('check'), ans, h('small', null, 'answered'));
        var r = null, rt = h('div', { class: 'rt' });
        if (answering) { r = ring(s.q.seconds); rt.append(r); }
        else rt.append(h('div', { class: 'chip2 gold' }, "Time's up"));
        rt.append(chip);
        return { el: h('div', { class: 'toprow' }, left, rt), ans: ans, ring: r };
      }

      function buildQuestion(s) {
        var tr = topRow(s, true);
        var qt = h('div', { class: 'qtext' + (s.q.text.length > 120 ? ' long' : '') }, s.q.text);
        var fills = [], pcs = [];
        // long answer choices get a smaller font so they show in full instead of being cut off
        var longOpt = s.q.options.some(function (o) { return String(o).length > 44; });
        var opts = h('div', { class: 'opts' + (longOpt ? ' longopt' : '') }, s.q.options.map(function (o, i) {
          var f = h('div', { class: 'fill', style: 'width:0%' });
          var p = h('div', { class: 'pc' }, '');
          fills.push(f); pcs.push(p);
          return h('div', { class: 'so' }, f, h('div', { class: 'l' }, 'ABCD'[i]), h('div', { class: 'tx' }, o), p);
        }));
        var col = joinCol();
        var timebar = h('div', { class: 'timebar' }, h('i', { style: 'width:100%' }));
        var kids = [tr.el, qt, opts, col, timebar];
        if (ctl && ctl.reveal) {
          kids.push(h('div', { class: 'actions' }, h('button', { onclick: function () { ctl.reveal(); } }, 'Reveal answer')));
        }
        stage.replaceChildren.apply(stage, kids);
        fitJoin(col, 20);
        refs = { ans: tr.ans, ring: tr.ring, fills: fills, pcs: pcs, tb: timebar.firstChild };
      }
      function updateQuestion(s) {
        refs.ans.textContent = s.answered || 0;
        var tot = (s.counts || []).reduce(function (a, b) { return a + b; }, 0);
        refs.fills.forEach(function (f, i) {
          var p = tot ? PSIL.pct(s.counts, i) : 0;
          f.style.width = p + '%';
          refs.pcs[i].textContent = tot ? p + '%' : '';
        });
      }

      function buildAnswer(s) {
        var tr = topRow(s, false);
        var qt = h('div', { class: 'qtext' + (s.q.text.length > 120 ? ' long' : '') }, s.q.text);
        var tot = (s.counts || []).reduce(function (a, b) { return a + b; }, 0);
        var p = tot ? PSIL.pct(s.counts, s.q.correct) : 0;
        var right = s.q.correct == null ? null : h('div', { class: 'so right' },
          h('div', { class: 'fill', style: 'width:' + p + '%' }),
          h('div', { class: 'l' }, 'ABCD'[s.q.correct]),
          h('div', { class: 'tx' }, s.q.options[s.q.correct]),
          h('div', { class: 'pc' }, tot ? p + '%' : ''));
        var area = h('div', { class: 'ansarea', style: 'top:250px' }, right,
          s.q.explanation ? h('div', { class: 'ex' }, h('div', { class: 'lab' }, 'Why'), s.q.explanation) : null);
        var col = joinCol();
        stage.replaceChildren(tr.el, qt, area, col);
        // a three-line question pushes the answer down so the two never touch
        var below = qt.offsetTop + qt.offsetHeight + 18;
        if (below > 250) area.style.top = below + 'px';
        fitJoin(col, 20);
        refs = { ans: tr.ans };
      }

      function buildBoard(s) {
        var lb = s.lb || [];
        var asked = s.asked || 0;
        var head = h('div', { class: 'lbhead' },
          h('div', { class: 'lbbadge' }, icon('trophy-filled')),
          h('div', null, h('h1', null, 'Leaderboard'),
            h('div', { class: 'lbsub' }, s.pending ? '\u00a0' : 'After ' + asked + ' question' + (asked === 1 ? '' : 's'))));
        var join = h('div', { class: 'lbjoin' },
          h('img', { class: 'qrs', src: qr(), alt: 'QR code to join' }),
          h('div', { class: 'jt' }, h('div', { class: 'jl' }, 'Join with code'), h('div', { class: 'jc' }, PSIL.fmtCode(code, label)),
            h('div', { class: 'ju' }, joinUrlText)));
        var kids = [h('div', { class: 'lbglow' }), head, join];
        if (s.pending) {
          // drawn before the scores arrive: heading and join card only
        } else if (!lb.length) {
          kids.push(h('div', { class: 'lbempty' },
            h('div', { class: 'big' }, icon('trophy-filled')),
            h('div', { class: 'hd' }, 'Waiting for the first answers'),
            h('div', { class: 'sb' }, 'Names appear here as students answer. Most correct wins, ties go to the fastest.')));
        } else {
          var place = ['p1', 'p2', 'p3'];
          var cards = lb.slice(0, 3).map(function (r, i) {
            return h('div', { class: 'pcard ' + place[i] },
              i === 0 ? h('div', { class: 'crown' }, crown()) : null,
              h('div', { class: 'medal' }, r.rank),
              h('div', { class: 'pn' }, r.name),
              h('div', { class: 'st' }, h('span', null, icon('check'), ' ', h('b', null, r.correct), ' correct'),
                h('span', null, icon('clock'), ' ' + PSIL.fmtMs(r.ms))));
          });
          // second place on the left, first in the middle, third on the right
          var order = cards.length === 3 ? [cards[1], cards[0], cards[2]] : cards.length === 2 ? [cards[1], cards[0]] : cards;
          kids.push(h('div', { class: 'podium' }, order));
          var rest = lb.slice(3, 9);
          if (rest.length) {
            kids.push(h('div', { class: 'lbrest' }, rest.map(function (r) {
              return h('div', { class: 'rw' }, h('div', { class: 'rk' }, r.rank), h('div', { class: 'pn' }, r.name),
                h('div', { class: 'sc' }, r.correct + ' correct'), h('div', { class: 'tm' }, PSIL.fmtMs(r.ms)));
            })));
          }
          var more = lb.length - 9;
          kids.push(h('div', { class: 'lbfoot' }, (more > 0 ? '+' + more + ' more · ' : '') + 'Most correct wins · ties go to the fastest total time'));
        }
        stage.replaceChildren.apply(stage, kids);
        // a long course code shrinks to stay on one line in the join card
        var jc = join.querySelector('.jc'), cs = 24;
        jc.style.whiteSpace = 'nowrap';
        while (jc.scrollWidth > 300 && cs > 12) { cs -= 1; jc.style.fontSize = cs + 'px'; }
        refs = {};
      }
      function crown() {
        var w = document.createElement('span');
        w.innerHTML = '<svg viewBox="0 0 24 24" width="1em" height="1em" fill="currentColor" aria-hidden="true"><path d="M12 6l4 6l5 -4l-2 10h-14l-2 -10l5 4z"/></svg>';
        return w.firstChild;
      }

      var ctl = opts.controls || null;

      function tickTimer() {
        if (!cur || cur.view !== 'question' || cur.phase !== 'open' || !cur.deadline || !refs.ring) return;
        var total = cur.q.seconds * 1000;
        var left = Math.max(0, cur.deadline - (Date.now() + offset));
        refs.ring.n.textContent = String(Math.ceil(left / 1000));
        refs.ring.fg.setAttribute('stroke-dashoffset', String(CIRC * (1 - left / total)));
        refs.ring.className = 'ring' + (left <= 5000 ? ' low' : '');
        refs.tb.style.width = (left / total * 100) + '%';
      }
      setInterval(tickTimer, 200);

      return {
        stage: stage,
        render: function (s, off) {
          cur = s; offset = off || 0;
          if (s && s.label && s.label !== label) { label = s.label; sig = null; }
          var shown = !opts.match || opts.match(s);
          if (!shown) { if (sig !== 'wait') { sig = 'wait'; center('Loading…'); } return; }
          var key;
          if (s.view === 'join') key = 'join';
          else if (s.view === 'question' && s.q) key = 'q|' + s.phase + '|' + JSON.stringify([s.qid, s.qn, s.qtotal, s.q, s.phase === 'answer' ? s.counts : 0]);
          else if (s.view === 'leaderboard') key = 'lb|' + (s.pending ? 'pending' : JSON.stringify(s.lb) + s.asked);
          else key = 'none';
          if (key !== sig) {
            sig = key;
            if (key === 'join') buildJoin(s);
            else if (key.indexOf('q|') === 0) (s.phase === 'answer' ? buildAnswer : buildQuestion)(s);
            else if (key.indexOf('lb|') === 0) buildBoard(s);
            else center(s.title, 'Back to instruction');
          }
          if (key === 'join') updateJoin(s);
          else if (key.indexOf('q|') === 0) { refs.ans && (refs.ans.textContent = s.answered || 0); if (s.phase === 'open') { updateQuestion(s); tickTimer(); } }
        },
        // Is something other than a message on screen?
        drawn: function () { return !!sig && sig !== 'msg' && sig !== 'wait'; },
        message: function (big, small) { sig = 'msg'; center(big, small); }
      };
    }
  };
})();
