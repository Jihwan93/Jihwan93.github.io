(function () {
  'use strict';
  var root = document.documentElement, live = root.classList.contains('js');
  var $ = function (s, p) { return (p || document).querySelector(s); };
  var $$ = function (s, p) { return Array.prototype.slice.call((p || document).querySelectorAll(s)); };
  var clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  var ease = function (t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
  /* 캔버스 색. 순서: 연두, 초록, 글자색, 강조, 막대, 바탕 */
  var LIME = 0, GREEN = 1, FORE = 2, NEON = 3, BAR = 4, PAGE = 5;
  var TONE = { dark: ['AED581', '2D9A3F', 'F6FAF2', 'C6FF5E', '2D9A3F', '07130B'], light: ['2D9A3F', '1B5E2A', '07130B', '1B5E2A', '2D9A3F', 'F6FAF2'] };
  Object.keys(TONE).forEach(function (k) { TONE[k] = TONE[k].map(function (h) { return [0, 2, 4].map(function (i) { return parseInt(h.substr(i, 2), 16); }); }); });
  var mode = function () { return root.getAttribute('data-theme') === 'light' ? 'light' : 'dark'; }, tone = TONE[mode()];
  var ink = function (k) { return 'rgb(' + tone[k].map(Math.round).join(',') + ')'; };

  /* 항상 같은 모양이 나오도록 고정된 난수를 쓴다. 장식이며 실제 데이터가 아니다. */
  function rng(s) { return function () { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }
  function fit(cv) {
    var r = cv.getBoundingClientRect(), d = Math.min(window.devicePixelRatio || 1, 2), w = cv.clientWidth, h = cv.clientHeight;
    cv.width = Math.round(w * d); cv.height = Math.round(h * d);
    var c = cv.getContext('2d'); c.setTransform(d, 0, 0, d, 0, 0); return { c: c, w: w, h: h, top: r.top };
  }

  /* ---------- 첫 화면: 흩어진 점 → 군집 → 노선 → 막대 ---------- */
  var hero = (function () {
    var cv = $('.hero-canvas'), h1 = $('.hero h1'), S, P, L, B, raf = 0, t0 = 0, acc = 0, on = false;
    var HOLD = [900, 1100, 1900, 2600], MOVE = 1500, TOTAL = HOLD.reduce(function (a, b) { return a + b + MOVE; }, 0);
    function build() {
      S = fit(cv); var R = rng(20), w = S.w, big = w >= 760, pad = big ? Math.max(40, w * .06) : 22;
      var pill = $('.visits'), top = Math.max(big ? 70 : 34, pill.offsetTop + pill.offsetHeight + 16), /* 방문자 수 아래에서 시작 */ bot = h1.offsetTop + h1.parentNode.offsetTop - (big ? 46 : 26), H = Math.max(48, bot - top), W = w - pad * 2;
      var cols = big ? 14 : 8, thick = big ? 4 : 3, gap = Math.min(big ? 15 : 10.5, W / cols / (thick + 1)), maxRow = Math.max(6, Math.floor(H * .92 / gap));
      var shape = [.3, .46, .38, .6, .5, .74, .64, 1, .42, .56, .35, .7, .82, .95]; if (big) shape = [.24, .36, .3, .48, .4, .58, .5, .44, .66, .56, .78, .7, .88, 1];
      P = []; B = []; var pitch = W / cols, base = top + H;
      for (var i = 0; i < cols; i++) {
        var rows = Math.max(2, Math.round(maxRow * shape[i])), x0 = pad + pitch * i + (pitch - gap * (thick - 1)) / 2;
        B.push({ x: x0 - gap / 2, w: gap * thick, h: rows * gap, hot: shape[i] === 1 });
        for (var r = 0; r < rows; r++) for (var k = 0; k < thick; k++) P.push({ bx: x0 + k * gap, by: base - gap / 2 - r * gap, hot: shape[i] === 1 });
      }
      B.base = base;
      /* 노선 3개 (45도로 꺾임) */
      var u = Math.min(H * .36, W * .24), y = top + H * .5; L = [
        { c: LIME, p: [[pad, y + u * .8], [pad + W * .26, y + u * .8], [pad + W * .26 + u * 1.3, y - u * .5], [pad + W, y - u * .5]] },
        { c: GREEN, p: [[pad, y - u * .9], [pad + W * .3, y - u * .9], [pad + W * .3 + u * 1.7, y + u * .8], [pad + W, y + u * .8]] },
        { c: FORE, p: [[pad + W * .5, top + H], [pad + W * .5, y + u * .3], [pad + W * .5 + u * .7, y - u * .4], [pad + W * .5 + u * .7, top]] }];
      L.forEach(function (l) { l.s = [0]; for (var i = 1; i < l.p.length; i++) l.s.push(l.s[i - 1] + Math.hypot(l.p[i][0] - l.p[i - 1][0], l.p[i][1] - l.p[i - 1][1])); l.len = l.s[l.s.length - 1]; });
      var C = [[.17, .3, LIME], [.45, .72, GREEN], [.6, .2, FORE], [.85, .62, LIME]], n = P.length, order = P.map(function (_, i) { return i; }).sort(function () { return R() - .5; });
      order.forEach(function (id, j) {
        var q = P[id], c = C[j % 4], a = R() * 6.283, d = Math.sqrt(-2 * Math.log(1 - R() * .97)) * Math.min(W * .062, H * .11);
        q.sx = R() * w; q.sy = top + R() * (S.h - top); q.cx = clamp(pad + W * c[0] + Math.cos(a) * d, 6, w - 6); q.cy = Math.max(top, top + H * c[1] + Math.sin(a) * d); q.cc = c[2];
        var l = L[j % 3], f = (Math.floor(j / 3) + .5) / Math.ceil(n / 3) * l.len, s = 1; while (s < l.s.length - 1 && l.s[s] < f) s++;
        var g = (f - l.s[s - 1]) / (l.s[s] - l.s[s - 1]); q.lx = l.p[s - 1][0] + (l.p[s][0] - l.p[s - 1][0]) * g; q.ly = l.p[s - 1][1] + (l.p[s][1] - l.p[s - 1][1]) * g; q.lc = l.c;
        q.dl = R() * .45; q.ph = R() * 6.283;
      });
    }
    /* m: 0 점, 1 군집, 2 노선, 3 막대. p: 다음 단계로 넘어가는 정도 */
    function draw(m, p, time) {
      var c = S.c, n = (m + 1) % 4, K = [['sx', 'sy'], ['cx', 'cy'], ['lx', 'ly'], ['bx', 'by']], rad = S.w >= 760 ? 3 : 2.3, bins = {};
      c.clearRect(0, 0, S.w, S.h);
      var lineA = m === 2 ? 1 - clamp(p * 2.5, 0, 1) : m === 1 ? clamp((p - .55) / .45, 0, 1) : 0, barA = m === 3 ? 1 - clamp(p * 2.5, 0, 1) : m === 2 ? clamp((p - .7) / .3, 0, 1) : 0;
      if (barA > 0) B.forEach(function (b) { c.globalAlpha = barA; c.fillStyle = ink(b.hot ? NEON : BAR); var h = b.h * ease(barA); c.fillRect(b.x, B.base - h, b.w, h); });
      if (lineA > 0) L.forEach(function (l) {
        c.globalAlpha = 1; c.strokeStyle = ink(l.c); c.lineWidth = S.w >= 760 ? 6 : 4.5; c.lineJoin = c.lineCap = 'round'; c.setLineDash([l.len * lineA, l.len + 10]); c.beginPath();
        l.p.forEach(function (q, i) { i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]); }); c.stroke(); c.setLineDash([]);
        if (lineA > .9) l.p.forEach(function (q) { c.globalAlpha = (lineA - .9) * 10; c.beginPath(); c.arc(q[0], q[1], S.w >= 760 ? 9 : 6.5, 0, 6.283); c.fillStyle = ink(PAGE); c.fill(); c.lineWidth = 3; c.stroke(); });
      });
      P.forEach(function (q) {
        var e = ease(clamp((p - q.dl) / .55, 0, 1)), w = .0011 * time + q.ph, k = m === 0 ? 1 - e : n === 0 ? e : 0, j = m === 1 ? 1 - e : n === 1 ? e : 0;
        var x = q[K[m][0]] + (q[K[n][0]] - q[K[m][0]]) * e + Math.sin(w) * (7 * k + 2 * j), y = q[K[m][1]] + (q[K[n][1]] - q[K[m][1]]) * e + Math.cos(w * .8) * (7 * k + 2 * j);
        var s = e > .5 ? n : m, col = s === 0 ? GREEN : s === 1 ? q.cc : s === 2 ? q.lc : q.hot ? NEON : LIME; (bins[col] = bins[col] || []).push(x, y);
      });
      c.globalAlpha = 1 - .75 * barA - (barA ? 0 : .35 * (m === 0 ? 1 - p : m === 3 ? p : 0)); 
      Object.keys(bins).forEach(function (k) { var a = bins[k]; c.fillStyle = ink(k); c.beginPath(); for (var i = 0; i < a.length; i += 2) { c.moveTo(a[i] + rad, a[i + 1]); c.arc(a[i], a[i + 1], rad, 0, 6.283); } c.fill(); });
      c.globalAlpha = 1;
    }
    function at(t) { t %= TOTAL; for (var i = 0; i < 4; i++) { if (t < HOLD[i]) return [i, 0]; t -= HOLD[i]; if (t < MOVE) return [i, t / MOVE]; t -= MOVE; } return [0, 0]; }
    function tick(now) { if (!on) return; if (t0) acc += Math.min(now - t0, 50); t0 = now; var s = at(acc); draw(s[0], s[1], acc); raf = requestAnimationFrame(tick); }
    function play(v) { if (v === on) return; on = v; cancelAnimationFrame(raf); t0 = 0; if (v) raf = requestAnimationFrame(tick); }
    return { build: build, still: function () { draw(3, 0, 0); }, paint: function () { if (!live) draw(3, 0, 0); else if (!on) { var s = at(acc); draw(s[0], s[1], acc); } }, play: play, seek: function (t) { acc = t; var s = at(t); draw(s[0], s[1], t); } };
  })();

  /* ---------- About: 섞인 점이 종류별로 정리된다 ---------- */
  var field = (function () {
    var cv = $('.about-canvas'), S, D;
    return {
      build: function () {
        S = fit(cv); var R = rng(7), big = S.w >= 760, g = big ? 34 : 26, nx = Math.max(4, Math.floor(S.w / g)), ny = Math.max(3, Math.floor(S.h / g)), n = nx * ny, ox = 6, oy = S.h - (ny - 1) * g - 8; D = [];
        for (var i = 0; i < n; i++) { var row = Math.floor(i / nx), f = i / n; D.push({ x: ox + (i % nx) * (S.w - 12) / (nx - 1), y: oy + row * g, u: 6 + R() * (S.w - 12), v: 6 + R() * (S.h - 12), d: R() * .4, c: f < .2 ? FORE : f < .56 ? GREEN : LIME, r: big ? 6 : 4.6 }); }
        D.sort(function (a, b) { return a.c - b.c; });
      },
      draw: function (p) {
        if (!S) return; var c = S.c, last = -1; c.clearRect(0, 0, S.w, S.h);
        D.forEach(function (q) { var e = ease(clamp((p - q.d) / .6, 0, 1)), x = q.u + (q.x - q.u) * e, y = q.v + (q.y - q.v) * e; if (last !== q.c) { if (last >= 0) c.fill(); c.beginPath(); c.fillStyle = ink(last = q.c); } c.moveTo(x + q.r, y); c.arc(x, y, q.r, 0, 6.283); }); c.fill();
      }
    };
  })();

  /* ---------- 카운트업 ---------- */
  function count(b) {
    var to = +b.getAttribute('data-to'), dec = (b.getAttribute('data-to').split('.')[1] || '').length, s = 0; clearTimeout(b._t);
    b._id = (b._id || 0) + 1; var id = b._id, show = function (v) { b.textContent = v.toFixed(dec).replace(/^\d+/, function (n) { return n.replace(/\B(?=(\d{3})+$)/g, ','); }); }, end = function () { show(to); }; b._t = setTimeout(function () { b._id++; end(); }, 1700);
    requestAnimationFrame(function f(now) { if (id !== b._id) return; s = s || now; var t = clamp((now - s) / 1200, 0, 1); show(to * (1 - Math.pow(1 - t, 4))); if (t < 1) requestAnimationFrame(f); else end(); });
  }

  /* ---------- 카드 펼치기 ---------- */
  var slots = $$('.slot'), cards = $$('.card');
  if (live) cards.forEach(function (card, i) {
    var btn = $('.more', card); btn.setAttribute('aria-expanded', 'false');
    card.addEventListener('click', function (e) {
      if (e.target.closest('a')) return; var sel = window.getSelection && String(window.getSelection()); if (sel && !e.target.closest('button')) return;
      var o = card.classList.toggle('open'); btn.setAttribute('aria-expanded', String(o)); if (o) { $$('[data-to]', card).forEach(count); bring(i); }
    });
  });

  /* ---------- 태그 띠: 끊김 없이 이어지도록 복제하고, 누르면 멈춘다 ---------- */
  if (live) {
    $$('.band').forEach(function (b) { var ul = $('ul', b), n = Math.ceil(Math.max(window.innerWidth, 1600) / ul.offsetWidth) + 1; for (var i = 0; i < n; i++) { var c = ul.cloneNode(true); c.setAttribute('aria-hidden', 'true'); b.appendChild(c); } });
    $('.bands').addEventListener('click', function () { this.classList.toggle('pause'); });
  }

  /* ---------- 글자가 진해지는 About 문장 ---------- */
  var words = [];
  if (live) { var p = $('.about-text'), txt = p.textContent.trim().split(/\s+/); p.textContent = ''; txt.forEach(function (w, i) { var s = document.createElement('span'); s.className = 'w'; s.textContent = w; if (i) p.appendChild(document.createTextNode(' ')); p.appendChild(s); words.push(s); }); }

  /* ---------- 스크롤 ---------- */
  var about = $('.about'), title = $('.work .big'), dock = $('.dock'), dots = $$('.dock a'), secs = [$('#home'), $('#about'), $('#work'), $('#contact')], M = {}, busy = false, cur = -1;
  function pageTop(el) { var y = 0; while (el) { y += el.offsetTop; el = el.offsetParent; } return y; }
  function measure() {
    M.vh = window.innerHeight; M.sec = secs.map(pageTop); M.about = [M.sec[1], about.offsetHeight - $('.about-pin').offsetHeight];
    if (live) {
      /* 주소창이 접혀도 흔들리지 않도록 첫 화면 높이(svh)를 기준으로 카드 고정 위치와 간격을 정한다 */
      var H = $('.hero').offsetHeight, end = H - (M.vh - dock.getBoundingClientRect().top) - 12, tall = Math.max.apply(null, cards.map(function (c) { return c.offsetHeight; }));
      var base = Math.max(12, (end - 10 * (slots.length - 1) - tall) / 2 + 6);
      var tb = $('.theme'), pt = parseFloat(getComputedStyle(cards[0]).paddingTop);
      base = Math.max(base, Math.min(tb.offsetTop + tb.offsetHeight + 8, end - 10 * (slots.length - 1) - tall)); /* 자리가 있으면 카드를 화면 모드 버튼 아래에 고정한다 */
      M.fade = base - parseFloat(getComputedStyle($('.stack')).marginTop) - title.offsetHeight < 4; /* 카드 위로 제목이 반쯤 잘려 보이면 흐리게 지운다 */
      slots.forEach(function (s, i) { var h = cards[i].offsetHeight, top = Math.round(Math.min(base + 10 * i, end - h)); s._t = top; s.style.top = top + 'px'; $('.more', s).style.top = Math.max(0, tb.offsetTop + tb.offsetHeight + 6 - top - pt) + 'px'; s.style.paddingBottom = Math.max(26, H - top - h) + 'px'; s._h = s.offsetHeight; });
    }
  }
  /* 펼친 카드를 화면에 고정되는 위치로 옮겨 제목부터 숫자까지 메뉴 위에 보이게 한다 */
  function bring(i) {
    var y = pageTop($('.stack')) - slots[i]._t; for (var j = 0; j < i; j++) y += slots[j]._h;
    if (Math.abs(y - window.pageYOffset) > 3) window.scrollTo({ top: y, behavior: 'smooth' });
  }
  function frame() {
    busy = false; var y = window.pageYOffset, i, k = 0;
    if (live) {
      var p = clamp((y - M.about[0] + M.vh * .25) / (M.about[1] + M.vh * .1), 0, 1);
      if (p !== M.p) { M.p = p; for (i = 0; i < words.length; i++) words[i].style.opacity = clamp(p * (words.length + 2) - i, .14, 1); field.draw(p); }
      var tr = title.getBoundingClientRect(), to = M.fade ? clamp((tr.top - 2) / 14, 0, 1) : 1; if (to !== M.to) { M.to = to; title.style.opacity = to; }
      for (i = 0; i < slots.length - 1; i++) { var a = slots[i].getBoundingClientRect(), b = slots[i + 1].getBoundingClientRect(), o = clamp((a.bottom - b.top) / a.height, 0, 1); if (o !== slots[i]._o) { slots[i]._o = o; cards[i].style.transform = o ? 'scale(' + (1 - o * .07).toFixed(4) + ')' : ''; } }
    }
    for (i = 0; i < 4; i++) if (y + M.vh * .5 >= M.sec[i]) k = i; if (y + M.vh >= document.documentElement.scrollHeight - 4) k = 3;
    if (k !== cur) { cur = k; dots.forEach(function (d, j) { d.classList.toggle('on', j === k); if (j === k) d.setAttribute('aria-current', 'true'); else d.removeAttribute('aria-current'); }); $('.dock-on').style.transform = 'translateX(' + dots[k].offsetWidth * k + 'px)'; dock.classList.add('ready'); }
  }
  function onScroll() { if (!busy) { busy = true; requestAnimationFrame(frame); } }
  function layout() { hero.build(); field.build(); measure(); M.p = -1; if (!live) { hero.still(); field.draw(1); } frame(); }
  window.addEventListener('scroll', onScroll, { passive: true });
  var lastW = window.innerWidth, lastH = window.innerHeight, rt;
  window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { var w = window.innerWidth, h = window.innerHeight; if (w !== lastW || Math.abs(h - lastH) > 130) { lastW = w; lastH = h; layout(); } else { measure(); onScroll(); } }, 160); });

  /* ---------- 등장 ---------- */
  if (live) {
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (!e.isIntersecting) return; io.unobserve(e.target); e.target.classList.add('in'); $$('[data-to]', e.target).forEach(count); }); }, { threshold: .3 });
    cards.concat($$('.cert-list li'), $$('.meet')).forEach(function (el) { io.observe(el); });
    var vis = true; new IntersectionObserver(function (es) { vis = es[es.length - 1].isIntersecting; hero.play(vis && !document.hidden && M.go); }, { threshold: 0 }).observe($('.hero'));
    document.addEventListener('visibilitychange', function () { hero.play(vis && !document.hidden && M.go); });
  }

  /* ---------- 화면 모드 ---------- 색만 바꾸므로 스크롤, 펼친 카드, 숫자는 그대로다. */
  (function () {
    var b = $('.theme'), raf = 0, tm;
    function label() { b.setAttribute('aria-label', mode() === 'light' ? '다크 모드로 전환' : '라이트 모드로 전환'); }
    function paint() { hero.paint(); field.draw(live ? Math.max(M.p, 0) : 1); }
    b.addEventListener('click', function () {
      var t = mode() === 'light' ? 'dark' : 'light', from = tone, to = TONE[t], s = 0;
      root.classList.add('theming'); clearTimeout(tm); tm = setTimeout(function () { root.classList.remove('theming'); }, 420);
      root.setAttribute('data-theme', t); label(); try { localStorage.setItem('theme', t); } catch (e) {}
      $('meta[name="theme-color"]').content = t === 'light' ? '#F6FAF2' : '#07130B'; $('meta[name="color-scheme"]').content = t === 'light' ? 'only light' : 'dark';
      cancelAnimationFrame(raf); if (!live) { tone = to; paint(); return; }
      raf = requestAnimationFrame(function f(now) {
        s = s || now; var k = clamp((now - s) / 300, 0, 1); tone = k === 1 ? to : from.map(function (c, i) { return c.map(function (v, j) { return v + (to[i][j] - v) * k; }); });
        paint(); if (k < 1) raf = requestAnimationFrame(f);
      });
    });
    label(); b.hidden = false;
  })();

  /* ---------- 이메일 복사 ---------- */
  var toastT; function say(m) { var t = $('.toast'); t.textContent = m; clearTimeout(toastT); toastT = setTimeout(function () { t.textContent = ''; }, 2600); }
  function oldCopy(v) { var a = document.createElement('textarea'), ok = false; a.value = v; a.readOnly = true; a.style.cssText = 'position:fixed;top:0;left:0;opacity:0;font-size:16px'; document.body.appendChild(a); a.select(); a.setSelectionRange(0, v.length); try { ok = document.execCommand('copy'); } catch (e) {} document.body.removeChild(a); return ok; }
  $('.mail').addEventListener('click', function () {
    var v = this.getAttribute('data-mail'), yes = function () { say('이메일 주소를 복사했습니다.'); }, no = function () { oldCopy(v) ? yes() : say('주소를 길게 눌러 복사해 주세요.'); };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(v).then(yes, no); else no();
  });

  /* ---------- 방문자 수 (GoatCounter) ----------
     방문을 한국 날짜별 주소(/day/2026-01-01)로 기록해 '오늘'이 한국 시간 자정에 바뀐다. 못 불러오면 '-'로 둔다. */
  (function () {
    var GC = 'https://jihwan93.goatcounter.com/', shown = '';
    function day() { return new Date(Date.now() + 324e5).toISOString().slice(0, 10); }
    if (location.hostname === 'jihwan93.github.io') {
      window.goatcounter = { path: function () { return '/day/' + day(); } };
      var s = document.createElement('script'); s.async = true; s.src = 'https://gc.zgo.at/count.v5.js'; s.crossOrigin = 'anonymous';
      s.integrity = 'sha384-atnOLvQb9t+jTSipvd75X2yginT4PjVbqDdlJAmxMm+wYElFmeR6EmLP5bYeoRVQ'; s.setAttribute('data-goatcounter', GC + 'count');
      /* 내 방문 제외 주소를 새로고침해도 다시 켜지지 않게 주소 끝을 지운다 */
      s.onload = function () { if (location.hash === '#toggle-goatcounter') history.replaceState(null, '', location.pathname); };
      document.body.appendChild(s);
    }
    /* GoatCounter는 같은 주소의 응답을 몇 시간씩 저장한다. 10분마다 시작 날짜를 하루씩 바꿔 새 값을 받고, 같은 10분 안에서는 같은 주소를 쓴다.
       시작 날짜는 모두 첫 방문(2026-12-23)보다 앞이라 합계에서 빠지는 방문이 없고, 같은 날짜는 30일 뒤에야 다시 쓴다. */
    function slot() { return Math.floor(Date.now() / 6e5); }
    function since(n) { return new Date(Date.UTC(2026, 11, 21) - n % 4320 * 864e5).toISOString().slice(0, 10); }
    function get(path, from) {
      return fetch(GC + 'counter/' + encodeURIComponent(path) + '.json?start=' + from).then(function (r) {
        if (!r.ok && !(r.status === 404 && path !== 'TOTAL')) throw 0;   /* 기록이 없는 날짜는 404와 함께 0을 준다 */
        return r.json();
      }).then(function (j) { var n = String(j.count).replace(/[^\d]/g, ''); if (!n) throw 0; return +n; });
    }
    function put(b, n) { if (b.textContent !== '-' && +b.getAttribute('data-to') === n) return; b.setAttribute('data-to', n); if (live) count(b); else b.textContent = n.toLocaleString('ko-KR'); }
    function load() {
      var d = day(), n = slot(), key = d + n, from = since(n); if (shown === key || !window.fetch) return; shown = key;
      Promise.all([get('/day/' + d, from), get('TOTAL', from)]).then(function (v) {
        (function wait() { if (!M.go) return setTimeout(wait, 60);   /* 로딩 화면이 걷힌 뒤 카운트업 */
          put($('#v-day'), v[0]); put($('#v-all'), v[1]); })();
      }).catch(function () { shown = ''; [$('#v-day'), $('#v-all')].forEach(function (b) { clearTimeout(b._t); b._id = (b._id || 0) + 1; b.textContent = '-'; }); });
    }
    function midnight() { setTimeout(function () { load(); midnight(); }, 864e5 - (Date.now() + 324e5) % 864e5 + 1000); }
    load();
    document.addEventListener('visibilitychange', function () { if (!document.hidden) load(); }); midnight();
  })();

  /* ---------- 시작 ---------- */
  function go() { M.go = true; root.classList.add('go'); if (live) hero.play(!document.hidden); }
  layout(); window.__ready = true; window.__hero = hero;
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(layout);
  window.addEventListener('load', function () { measure(); onScroll(); });
  if (root.classList.contains('loading')) {
    var num = $('#load-num'), bar = $('#load-bar'), s0 = 0; try { localStorage.setItem('visited', '1'); } catch (e) {}
    var done = false, fin = function () { if (done) return; done = true; num.textContent = '100'; bar.style.transform = 'none'; root.classList.add('loaded'); setTimeout(go, 180); setTimeout(function () { root.classList.remove('loading', 'loaded'); }, 620); };
    requestAnimationFrame(function f(now) { s0 = s0 || now; var t = clamp((now - s0) / 850, 0, 1), e = 1 - Math.pow(1 - t, 2.2); num.textContent = Math.round(e * 100); bar.style.transform = 'scaleX(' + e + ')'; if (t < 1) requestAnimationFrame(f); else fin(); }); setTimeout(fin, 1500);
  } else go();
})();
