/* manil.app — interactions. Hand-written; no frameworks, no trackers. */
(function () {
  'use strict';

  var d = document, html = d.documentElement;
  var $ = function (s, c) { return (c || d).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || d).querySelectorAll(s)); };
  var mq = function (q) { return window.matchMedia ? matchMedia(q) : { matches: false }; };
  var onChange = function (m, fn) {
    if (m.addEventListener) m.addEventListener('change', fn); else if (m.addListener) m.addListener(fn);
  };
  var reduce = mq('(prefers-reduced-motion: reduce)');
  var css = function (name) { return getComputedStyle(html).getPropertyValue(name).trim(); };

  /* ---------- theme ---------- */
  var themeBtn = $('.theme-btn');
  function stored() { try { return localStorage.getItem('theme'); } catch (e) { return null; } }
  function setTheme(t, save) {
    html.setAttribute('data-theme', t);
    if (save) { try { localStorage.setItem('theme', t); } catch (e) { /* private mode */ } }
    if (themeBtn) themeBtn.setAttribute('aria-label', t === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
    $$('meta[name="theme-color"]').forEach(function (m) { m.setAttribute('content', css('--paper') || (t === 'dark' ? '#0B0B0C' : '#F5F5F3')); });
    d.dispatchEvent(new CustomEvent('themechange'));
  }
  setTheme(html.getAttribute('data-theme') === 'dark' ? 'dark' : 'light', false);
  if (themeBtn) themeBtn.addEventListener('click', function () {
    setTheme(html.getAttribute('data-theme') === 'dark' ? 'light' : 'dark', true);
  });
  onChange(mq('(prefers-color-scheme: dark)'), function (e) {
    if (stored() !== 'light' && stored() !== 'dark') setTheme(e.matches ? 'dark' : 'light', false);
  });

  /* ---------- the mark draws itself: once on load, again on hover ---------- */
  var mark = $('.brand-mark'), brand = $('.brand');
  function drawMark() {
    if (!mark || reduce.matches || mark.classList.contains('is-drawing')) return;
    mark.classList.add('is-drawing');
  }
  if (mark) {
    mark.addEventListener('animationend', function (e) {
      if (e.animationName === 'mk-draw') mark.classList.remove('is-drawing');
    });
    if (brand) brand.addEventListener('mouseenter', drawMark);
    drawMark();
  }

  /* ---------- header: scrolled state, mobile menu, scrollspy ---------- */
  var header = $('.site-header');
  var menuBtn = $('.menu-btn');
  if (header) {
    var onScroll = function () { header.classList.toggle('scrolled', window.scrollY > 8); };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }
  function setMenu(open) {
    if (!header || !menuBtn) return;
    header.classList.toggle('menu-open', open);
    menuBtn.setAttribute('aria-expanded', String(open));
    menuBtn.textContent = open ? 'Close' : 'Menu';
    html.classList.toggle('no-scroll', open);
  }
  if (menuBtn) {
    menuBtn.addEventListener('click', function () {
      var open = !header.classList.contains('menu-open');
      setMenu(open);
      if (open) { var first = $('.site-nav a'); if (first) first.focus({ preventScroll: true }); }
    });
    $$('.site-nav a').forEach(function (a) { a.addEventListener('click', function () { setMenu(false); }); });
    d.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && header.classList.contains('menu-open')) { setMenu(false); menuBtn.focus(); }
    });
    onChange(mq('(min-width: 900px)'), function (e) { if (e.matches) setMenu(false); });
  }

  var navLinks = $$('.site-nav a[href^="#"]');
  if (navLinks.length && 'IntersectionObserver' in window) {
    var byId = {};
    navLinks.forEach(function (a) { byId[a.getAttribute('href').slice(1)] = a; });
    var spy = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        navLinks.forEach(function (a) { a.classList.remove('is-active'); });
        if (byId[e.target.id]) byId[e.target.id].classList.add('is-active');
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    ['top'].concat(Object.keys(byId)).forEach(function (id) { var el = d.getElementById(id); if (el) spy.observe(el); });
  }

  /* ---------- reveal on scroll ---------- */
  if ('IntersectionObserver' in window && !reduce.matches) {
    html.classList.add('reveal-ready');
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.01 });
    $$('[data-reveal]').forEach(function (el) { io.observe(el); });
  }

  /* ---------- publications: the single source of truth ---------- */
  var list = $('.papers-list');
  var papers = list ? $$('.paper', list) : [];
  var tagsOf = function (p) { return (p.getAttribute('data-tags') || '').split(/\s+/); };
  var citesOf = function (p) { return +p.getAttribute('data-cites') || 0; };
  papers.forEach(function (p, i) { p._i = i; });

  var cites = papers.map(citesOf);
  var total = cites.reduce(function (a, b) { return a + b; }, 0);
  var ranked = cites.slice().sort(function (a, b) { return b - a; });
  var h = 0; while (h < ranked.length && ranked[h] >= h + 1) h++;
  var i10 = cites.filter(function (c) { return c >= 10; }).length;
  if (papers.length) {
    var setStat = function (k, v) { $$('[data-stat="' + k + '"]').forEach(function (el) { el.textContent = String(v); }); };
    setStat('citations', total); setStat('h', h); setStat('papers', papers.length);
  }

  /* filter + sort */
  if (list && papers.length) {
    var state = { filter: 'all', sort: 'year' };
    var status = $('[data-papers-status]');
    var chips = $$('.chip[data-filter]');
    var sorts = $$('.sort [data-sort]');
    var labelOf = function (f) { var c = $('.chip[data-filter="' + f + '"]'); return c ? c.firstChild.textContent.trim() : f; };
    var byYear = function (a, b) { return (+b.dataset.year - +a.dataset.year) || (a._i - b._i); };
    var byCites = function (a, b) { return (citesOf(b) - citesOf(a)) || (+b.dataset.year - +a.dataset.year) || (a._i - b._i); };

    chips.forEach(function (c) {
      var f = c.getAttribute('data-filter');
      var n = f === 'all' ? papers.length : papers.filter(function (p) { return tagsOf(p).indexOf(f) > -1; }).length;
      var count = $('.c', c); if (count) count.textContent = n;
      c.addEventListener('click', function () {
        state.filter = f;
        chips.forEach(function (x) { x.setAttribute('aria-pressed', String(x === c)); });
        apply(true);
      });
    });
    sorts.forEach(function (b) {
      b.addEventListener('click', function () {
        state.sort = b.getAttribute('data-sort');
        sorts.forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
        apply(true);
      });
    });

    var apply = function (animate) {
      var order = papers.slice().sort(state.sort === 'cites' ? byCites : byYear);
      var prevYear = null, shown = 0;
      order.forEach(function (p) {
        list.appendChild(p);
        var ok = state.filter === 'all' || tagsOf(p).indexOf(state.filter) > -1;
        p.hidden = !ok;
        p.classList.remove('enter');
        if (!ok) return;
        shown++;
        p.classList.toggle('dup-year', state.sort === 'year' && p.dataset.year === prevYear);
        prevYear = p.dataset.year;
        if (animate && !reduce.matches) {
          void p.offsetWidth;
          p.style.animationDelay = Math.min(shown, 12) * 35 + 'ms';
          p.classList.add('enter');
        }
      });
      if (status && animate) {
        status.textContent = 'Showing ' + shown + (shown === 1 ? ' publication' : ' publications') +
          (state.filter === 'all' ? '' : ' tagged ' + labelOf(state.filter)) +
          ', ' + (state.sort === 'cites' ? 'most cited first.' : 'newest first.');
      }
    };
    apply(false);
  }

  /* ---------- citations-per-year chart (built from its own table) ---------- */
  var NS = 'http://www.w3.org/2000/svg';
  function el(name, attrs, parent) {
    var n = d.createElementNS(NS, name);
    for (var k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  }
  var perYear = [];
  var chart = $('[data-chart]');
  if (chart) {
    perYear = $$('tbody tr', chart).map(function (tr) {
      return { k: tr.cells[0].textContent.trim(), v: +tr.cells[1].textContent.trim() || 0, note: tr.getAttribute('data-note') || '' };
    });
    if (perYear.length) buildChart(chart, perYear);
  }

  function buildChart(fig, rows) {
    var W = 360, H = 196, L = 30, R = 4, T = 24, B = 26, pw = W - L - R, ph = H - T - B;
    var max = Math.max.apply(null, rows.map(function (r) { return r.v; })) || 1;
    var steps = [1, 2, 5, 10, 20, 25, 40, 50, 100, 200, 250, 500, 1000, 2000, 5000];
    var step = steps[steps.length - 1];
    for (var s = 0; s < steps.length; s++) if (Math.ceil(max / steps[s]) <= 2) { step = steps[s]; break; }
    var top = Math.ceil(max / step) * step;
    var y = function (v) { return T + ph - v / top * ph; };
    var band = pw / rows.length, bw = Math.min(20, band * 0.44);

    var svg = el('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'chart-svg', role: 'group', 'aria-label': 'Bar chart: Google Scholar citations per year' });
    for (var t = 0; t <= top; t += step) {
      el('line', { x1: L, x2: W - R, y1: y(t), y2: y(t), class: t === 0 ? 'axis' : 'grid' }, svg);
      var tl = el('text', { x: L - 8, y: y(t) + 3.5, 'text-anchor': 'end', class: 'tick' }, svg);
      tl.textContent = String(t);
    }

    var tip = d.createElement('div');
    tip.className = 'chart-tip';
    tip.setAttribute('aria-hidden', 'true');
    fig.appendChild(tip);

    rows.forEach(function (r, i) {
      var last = i === rows.length - 1;
      var cx = L + band * (i + 0.5), x0 = cx - bw / 2, x1 = cx + bw / 2, yb = y(0), yt = y(r.v);
      var g = el('g', { class: 'bar' + (last ? ' em' : ''), tabindex: '0', role: 'img',
        'aria-label': r.k + ': ' + r.v + (r.v === 1 ? ' citation' : ' citations') + (r.note ? ' (' + r.note + ')' : '') }, svg);
      el('rect', { class: 'hit', x: cx - band / 2, y: T, width: band, height: ph + B }, g);
      if (r.v > 0) {
        var rad = Math.min(4, yb - yt, bw / 2);
        el('path', { d: 'M' + x0 + ',' + yb + 'V' + (yt + rad) + 'A' + rad + ',' + rad + ' 0 0 1 ' + (x0 + rad) + ',' + yt +
          'H' + (x1 - rad) + 'A' + rad + ',' + rad + ' 0 0 1 ' + x1 + ',' + (yt + rad) + 'V' + yb + 'Z' }, g);
      }
      var xl = el('text', { x: cx, y: H - 7, 'text-anchor': 'middle', class: 'tick' }, g);
      xl.textContent = r.k;
      if (last) {
        var vl = el('text', { x: cx, y: yt - 8, 'text-anchor': 'middle', class: 'val' }, g);
        vl.textContent = String(r.v);
      }
      var show = function () {
        var bar = g.querySelector('path') || g.querySelector('.hit');
        var bb = bar.getBoundingClientRect(), fb = fig.getBoundingClientRect();
        tip.textContent = '';
        var strong = d.createElement('strong');
        strong.textContent = String(r.v);
        tip.appendChild(strong);
        tip.appendChild(d.createTextNode((r.v === 1 ? ' citation · ' : ' citations · ') + r.k + (r.note ? ', ' + r.note : '')));
        tip.style.left = (bb.left + bb.width / 2 - fb.left) + 'px';
        tip.style.top = (bb.top - fb.top - (last ? 16 : 0)) + 'px';
        tip.classList.add('on');
      };
      var hide = function () { tip.classList.remove('on'); };
      g.addEventListener('pointerenter', show);
      g.addEventListener('pointerleave', hide);
      g.addEventListener('focus', show);
      g.addEventListener('blur', hide);
    });

    var cap = $('figcaption', fig);
    if (cap && cap.nextSibling) fig.insertBefore(svg, cap.nextSibling); else fig.appendChild(svg);
  }

  /* ---------- citation ticker ---------- */
  var track = $('[data-ticker]');
  if (track && papers.length) {
    var items = [];
    var ytd = perYear.length ? perYear[perYear.length - 1].v : 0;
    items.push({ b: 'Citations', v: String(total), dl: ytd ? '▲ ' + ytd + ' YTD' : '' });
    items.push({ b: 'h-index', v: String(h) });
    items.push({ b: 'i10-index', v: String(i10) });
    papers.slice().sort(function (a, b) { return citesOf(b) - citesOf(a) || a._i - b._i; }).forEach(function (p) {
      var sym = p.getAttribute('data-sym');
      if (!sym) return;
      var c = citesOf(p);
      items.push({ b: '$' + sym, sym: true, v: c ? String(c) : (p.getAttribute('data-tick') || '—'), dl: c ? '▲' : '' });
    });
    items.push({ m: 'Not investment advice' });
    items.push({ b: 'Source', v: 'Google Scholar, ' + (track.getAttribute('data-asof') || '') });

    var group = d.createElement('div');
    group.className = 'ticker-group';
    items.forEach(function (it) {
      var tk = d.createElement('span'); tk.className = 'tk';
      if (it.m) { var m = d.createElement('span'); m.className = 'm'; m.textContent = it.m; tk.appendChild(m); }
      else {
        var b = d.createElement('b'); b.textContent = it.b; if (it.sym) b.className = 'sym'; tk.appendChild(b);
        var v = d.createElement('span'); v.className = 'v'; v.textContent = it.v; tk.appendChild(v);
        if (it.dl) { var dl = d.createElement('span'); dl.className = 'd'; dl.textContent = it.dl; tk.appendChild(dl); }
      }
      group.appendChild(tk);
    });
    track.textContent = '';
    track.appendChild(group);
    var twin = group.cloneNode(true);
    twin.setAttribute('aria-hidden', 'true');
    track.appendChild(twin);
    // a wide screen needs more copies to never show a gap
    var need = Math.ceil((window.innerWidth * 2) / Math.max(1, group.scrollWidth));
    for (var c2 = 2; c2 < Math.min(need, 6) * 2; c2++) {
      var more = group.cloneNode(true); more.setAttribute('aria-hidden', 'true'); track.appendChild(more);
    }
    if (track.children.length % 2) { var pad = group.cloneNode(true); pad.setAttribute('aria-hidden', 'true'); track.appendChild(pad); }
    // constant reading speed (~40px/s) whatever the screen width
    var pace = function () {
      var half = group.scrollWidth * track.children.length / 2;
      if (half > 0) track.style.animationDuration = Math.round(half / 40) + 's';
    };
    pace();
    if (d.fonts && d.fonts.ready) d.fonts.ready.then(pace);
  }

  /* ---------- Fig. 01 — the hero attractor ---------- */
  var canvas = $('.hero-canvas');
  var hero = $('.hero');
  if (canvas && hero && window.Chaos && canvas.getContext) {
    var tEl = $('[data-t]'), sEl = $('[data-spread]');
    var spark = $('.spark'), poly = spark && $('polyline', spark), dot = spark && $('circle', spark);
    // scientific notation with a real <sup> (mono fonts rarely carry superscript digits)
    var sci = function (node, v) {
      node.textContent = '';
      if (!(v > 0)) { node.textContent = '0'; return; }
      if (v >= 1) { node.textContent = v.toFixed(v >= 10 ? 1 : 2); return; }
      var e = Math.floor(Math.log(v) / Math.LN10), m = v / Math.pow(10, e);
      if (m >= 9.95) { m = 1; e++; }
      node.appendChild(d.createTextNode(m.toFixed(1) + '×10'));
      var sup = d.createElement('sup');
      sup.textContent = String(e).replace('-', '−');
      node.appendChild(sup);
    };
    var readout = function (f) {
      if (tEl) tEl.textContent = f.t.toFixed(2);
      if (sEl) sci(sEl, f.spread());
      if (!poly) return;
      var hh = f.hist, span = Math.max(32, f.t), pts = [], lx = 0, ly = 0;
      for (var i = 0; i < hh.length; i += 4) {
        lx = hh[i] / span * 120;
        ly = 26 - (Math.max(-6.5, Math.min(1.5, hh[i + 1])) + 6.5) / 8 * 24;
        pts.push(lx.toFixed(1) + ',' + ly.toFixed(1));
      }
      poly.setAttribute('points', pts.join(' '));
      dot.setAttribute('cx', lx.toFixed(1)); dot.setAttribute('cy', ly.toFixed(1));
    };
    var eyebrow = $('.eyebrow', hero), inner = $('.hero-inner', hero), row = $('.hero-row', hero);
    // Motion: plays by default; starts paused when the visitor's system asks for reduced
    // motion; an explicit Play/Pause choice wins and is remembered.
    var savedMotion = function () { try { return localStorage.getItem('motion'); } catch (e) { return null; } };
    var paused = savedMotion() === 'off' || (savedMotion() !== 'on' && reduce.matches);
    var heroVisible = true;
    var field = new window.Chaos(canvas, {
      still: paused,
      onTick: readout,
      place: function (w, hgt) {
        var hb = hero.getBoundingClientRect();
        if (w >= 900 && inner) {
          // Desktop: the figure owns columns 8–12 of the grid and the headline keeps to 1–7,
          // so the two never touch. Vertically it hangs from the eyebrow line to the rule.
          var cs = getComputedStyle(inner), ib = inner.getBoundingClientRect();
          var left = ib.left - hb.left + parseFloat(cs.paddingLeft);
          var right = ib.right - hb.left - parseFloat(cs.paddingRight);
          var gap = row ? parseFloat(getComputedStyle(row).columnGap) || 24 : 24;
          var x0 = left + 7 * ((right - left - 11 * gap) / 12 + gap);
          var top = parseFloat(cs.paddingTop) || 100;
          var bottom = (row ? row.getBoundingClientRect().top - hb.top : hgt * 0.8) - 36;
          var s = Math.max(3, Math.min((right - x0) / 56, (bottom - top) / 52));
          return { x: (x0 + right) / 2, y: (top + bottom) / 2, s: s };
        }
        // small screens: reserve a band under the eyebrow so the figure never sits on the type
        var room = Math.min(w * 0.8, window.innerHeight * 0.42, 460);
        hero.style.setProperty('--room', Math.round(room) + 'px');
        var below = eyebrow ? eyebrow.getBoundingClientRect().bottom - hb.top : 100;
        return { x: w * 0.5, y: below + 14 + room / 2, s: Math.min(w * 0.9 / 54, room * 1.02 / 56) };
      }
    });
    var paint = function () { field.setColors(css('--ink'), css('--accent')); };
    paint();
    d.addEventListener('themechange', paint);
    // the web fonts change where the headline and the rule sit: measure again once they land
    if (d.fonts && d.fonts.ready) d.fonts.ready.then(function () { field.resize(); });

    var flapBtn = $('[data-flap]');
    if (flapBtn) flapBtn.addEventListener('click', function () { field.flap(); });
    var motionBtn = $('[data-motion-toggle]');
    var showMotion = function () {
      if (!motionBtn) return;
      motionBtn.textContent = paused ? 'Play' : 'Pause';
      motionBtn.setAttribute('aria-label', paused ? 'Play the animation' : 'Pause the animation');
    };
    var setPaused = function (p, save) {
      paused = p;
      field.still = p;
      if (p) field.stop(); else if (heroVisible) field.start();
      showMotion();
      if (save) { try { localStorage.setItem('motion', p ? 'off' : 'on'); } catch (e) { /* private mode */ } }
    };
    showMotion();
    if (motionBtn) motionBtn.addEventListener('click', function () { setPaused(!paused, true); });
    hero.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse') return;
      var r = hero.getBoundingClientRect();
      field.pointer((e.clientX - r.left) / r.width * 2 - 1, (e.clientY - r.top) / r.height * 2 - 1);
    });
    hero.addEventListener('pointerleave', function () { field.pointer(0, 0); });
    hero.addEventListener('click', function (e) {
      if (e.target.closest('a, button, .fig')) return;
      if (window.getSelection && String(window.getSelection())) return;
      var r = canvas.getBoundingClientRect();
      field.flapAt(e.clientX - r.left, e.clientY - r.top);
    });

    if ('ResizeObserver' in window) new ResizeObserver(function () { field.resize(); }).observe(canvas);
    else window.addEventListener('resize', function () { field.resize(); });

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
          heroVisible = e.isIntersecting;
          if (heroVisible && !paused) field.start(); else field.stop();
        });
      }).observe(hero);
    } else if (!paused) field.start();
    onChange(reduce, function (e) {
      if (savedMotion() !== 'on' && savedMotion() !== 'off') setPaused(e.matches, false);
    });
  }

  /* ---------- for the curious ---------- */
  try {
    console.log('%cMANIL SHRESTHA MODELS CHAOS.*', 'font: 800 26px Archivo, "Helvetica Neue", Arial, sans-serif; letter-spacing: -1px; color: #DC143C;');
    console.log('%c*Past performance of models is not indicative of future chaos.\nReading the source? Say hi on LinkedIn: linkedin.com/in/manil-shrestha', 'font: 12px ui-monospace, monospace; color: #888; line-height: 1.6;');
  } catch (e) { /* no console */ }
})();
