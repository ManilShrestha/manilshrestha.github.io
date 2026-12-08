/*!
 * Fig. 01 — a Lorenz ensemble, integrated live in your browser.
 *
 *   dx/dt = σ(y − x)    dy/dt = x(ρ − z) − y    dz/dt = xy − βz
 *   σ = 10, ρ = 28, β = 8/3, fourth-order Runge–Kutta, Δt = 0.005.
 *
 * A bundle of trajectories is released a hair's width apart (~10⁻⁶) and left
 * to disagree. Fully deterministic, still impossible to predict.
 */
(function (root) {
  'use strict';

  var SIGMA = 10, RHO = 28, BETA = 8 / 3, DT = 0.005, ZC = 24, TAU = Math.PI * 2;

  /* One RK4 step, in place, for the 3-vector stored at s[i..i+2]. */
  function rk4(s, i) {
    var h = DT, x = s[i], y = s[i + 1], z = s[i + 2];
    var ax = SIGMA * (y - x), ay = x * (RHO - z) - y, az = x * y - BETA * z;
    var x1 = x + 0.5 * h * ax, y1 = y + 0.5 * h * ay, z1 = z + 0.5 * h * az;
    var bx = SIGMA * (y1 - x1), by = x1 * (RHO - z1) - y1, bz = x1 * y1 - BETA * z1;
    var x2 = x + 0.5 * h * bx, y2 = y + 0.5 * h * by, z2 = z + 0.5 * h * bz;
    var cx = SIGMA * (y2 - x2), cy = x2 * (RHO - z2) - y2, cz = x2 * y2 - BETA * z2;
    var x3 = x + h * cx, y3 = y + h * cy, z3 = z + h * cz;
    var dx = SIGMA * (y3 - x3), dy = x3 * (RHO - z3) - y3, dz = x3 * y3 - BETA * z3;
    s[i] = x + h / 6 * (ax + 2 * bx + 2 * cx + dx);
    s[i + 1] = y + h / 6 * (ay + 2 * by + 2 * cy + dy);
    s[i + 2] = z + h / 6 * (az + 2 * bz + 2 * cz + dz);
  }

  /* Small seeded PRNG (mulberry32): the same page load draws the same picture. */
  function prng(a) {
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function rmsSpread(s, n) {
    var mx = 0, my = 0, mz = 0, acc = 0, i, dx, dy, dz;
    for (i = 0; i < n; i++) { mx += s[i * 3]; my += s[i * 3 + 1]; mz += s[i * 3 + 2]; }
    mx /= n; my /= n; mz /= n;
    for (i = 0; i < n; i++) {
      dx = s[i * 3] - mx; dy = s[i * 3 + 1] - my; dz = s[i * 3 + 2] - mz;
      acc += dx * dx + dy * dy + dz * dz;
    }
    return Math.sqrt(acc / n);
  }

  function Chaos(canvas, opt) {
    opt = opt || {};
    this.cv = canvas;
    this.cx = canvas.getContext('2d');
    this.n = opt.particles || 48;
    this.len = opt.trail || 170;
    this.eps = opt.eps || 1e-6;
    this.speed = opt.speed || 0.75;          // model time per wall-clock second
    this.preroll = opt.preroll || 0.04;      // spread reached before the first frame
    this.stillSpread = opt.stillSpread || 2.5;
    this.ghostAlpha = opt.ghostAlpha || 0.17;
    this.place = opt.place || function (w, h) {
      return { x: w / 2, y: h / 2, s: Math.min(w / 56, h / 58) };
    };
    this.onTick = opt.onTick || null;
    this.still = !!opt.still;
    this.rand = prng(opt.seed || 20261208);
    this.baseTheta = opt.theta == null ? -0.7 : opt.theta;   // the classic "owl's eyes" view
    this.theta = this.baseTheta;
    this.phi = opt.phi == null ? 0.26 : opt.phi;
    this.tx = 0; this.ty = 0; this.px = 0; this.py = 0;   // pointer parallax: target / current
    this.colors = { ink: '#121211', accent: '#E5481B' };
    this.running = false;
    this.clock = 0; this.acc = 0; this.lastTick = -1;
    this.reveal = this.still || opt.noIntro ? 1 : 0;
    this.flash = null;

    this._ghost(opt.ghost || 9000);
    this.s = new Float64Array(this.n * 3);
    this.tr = new Float32Array(this.n * this.len * 3);
    this.hist = [];
    this.resize(true);
    this._firstSeed();
  }

  /* The faint attractor drawn underneath: one long trajectory. */
  Chaos.prototype._ghost = function (count) {
    var s = new Float64Array([0.1, 0, 0]), g = new Float32Array(count * 3), i;
    for (i = 0; i < 2400; i++) rk4(s, 0);
    for (i = 0; i < count; i++) {
      rk4(s, 0);
      g[i * 3] = s[0]; g[i * 3 + 1] = s[1]; g[i * 3 + 2] = s[2];
    }
    this.g = g; this.gn = count;
    this.gp = new Float32Array(count * 2);
  };

  /* Pick a starting point whose bundle splits a few seconds after load, so
     first-time visitors actually see the divergence instead of waiting for it. */
  Chaos.prototype._firstSeed = function () {
    if (this.still) { this.flap(); return; }
    var probe = new Float64Array(18), best = -1, bestErr = Infinity, tries, idx, p, r, i, k, m, u, a, t0, steps, sp;
    for (tries = 0; tries < 8; tries++) {
      idx = Math.floor(this.gn * (0.12 + 0.8 * this.rand()));
      p = [this.g[idx * 3], this.g[idx * 3 + 1], this.g[idx * 3 + 2]];
      for (i = 0; i < 6; i++) {
        u = this.rand() * 2 - 1; a = this.rand() * TAU; r = Math.sqrt(1 - u * u); m = this.eps * (0.4 + 0.6 * this.rand());
        probe[i * 3] = p[0] + m * r * Math.cos(a); probe[i * 3 + 1] = p[1] + m * r * Math.sin(a); probe[i * 3 + 2] = p[2] + m * u;
      }
      for (steps = 0; steps < 6000 && rmsSpread(probe, 6) < this.preroll; steps++) for (k = 0; k < 18; k += 3) rk4(probe, k);
      t0 = steps;
      for (; steps < t0 + 2400 && (sp = rmsSpread(probe, 6)) < 1.2; steps++) for (k = 0; k < 18; k += 3) rk4(probe, k);
      var err = Math.abs((steps - t0) * DT - 3.2);   // aim: visible split ≈ 3.2 model-time after load
      if (err < bestErr) { bestErr = err; best = idx; }
    }
    this._seedAt(best, false);
  };

  Chaos.prototype._seedAt = function (idx, flash) {
    var g = this.g;
    this.seed([g[idx * 3], g[idx * 3 + 1], g[idx * 3 + 2]], this.still ? this.stillSpread : this.preroll);
    if (flash && !this.still) this.flash = { x: this.gp[idx * 2], y: this.gp[idx * 2 + 1], t: this.clock };
    if (this.still || !this.running) this.draw();
    if (this.onTick) this.onTick(this);
  };

  Chaos.prototype.seed = function (p, preroll) {
    var n = this.n, s = this.s, r = this.rand, i, u, a, k, m, guard = 0;
    for (i = 0; i < n; i++) {
      u = r() * 2 - 1; a = r() * TAU; k = Math.sqrt(1 - u * u); m = this.eps * (0.4 + 0.6 * r());
      s[i * 3] = p[0] + m * k * Math.cos(a);
      s[i * 3 + 1] = p[1] + m * k * Math.sin(a);
      s[i * 3 + 2] = p[2] + m * u;
    }
    this.t = 0; this.head = 0; this.count = 0; this.hist.length = 0; this.lastSample = -1;
    this._record();
    while (preroll > 0 && this.spread() < preroll && guard++ < 9000) this._step();
  };

  Chaos.prototype._step = function () {
    for (var i = 0, n3 = this.n * 3; i < n3; i += 3) rk4(this.s, i);
    this.t += DT;
    this._record();
  };

  Chaos.prototype._record = function () {
    var L = this.len, h = this.head, s = this.s, tr = this.tr, i, o;
    for (i = 0; i < this.n; i++) {
      o = (i * L + h) * 3;
      tr[o] = s[i * 3]; tr[o + 1] = s[i * 3 + 1]; tr[o + 2] = s[i * 3 + 2];
    }
    this.head = (h + 1) % L;
    if (this.count < L) this.count++;
    if (this.lastSample < 0 || this.t - this.lastSample >= 0.05) {
      this.lastSample = this.t;
      this.hist.push(this.t, Math.log(Math.max(this.spread(), 1e-12)) / Math.LN10);
    }
  };

  Chaos.prototype.spread = function () { return rmsSpread(this.s, this.n); };

  /* Re-seed the bundle at a random point on the attractor. */
  Chaos.prototype.flap = function () {
    this._seedAt(Math.floor(this.gn * (0.12 + 0.8 * this.rand())), true);
  };

  /* Re-seed at the point of the attractor nearest to a click (canvas CSS px). */
  Chaos.prototype.flapAt = function (sx, sy) {
    var gp = this.gp, best = 0, bd = Infinity, i, dx, dy, d;
    for (i = 0; i < this.gn; i++) {
      dx = gp[i * 2] - sx; dy = gp[i * 2 + 1] - sy; d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = i; }
    }
    this._seedAt(best, true);
  };

  Chaos.prototype.pointer = function (nx, ny) { this.tx = nx * 0.42; this.ty = ny * 0.14; };

  Chaos.prototype.setColors = function (ink, accent) {
    if (ink) this.colors.ink = ink;
    if (accent) this.colors.accent = accent;
    if (!this.running) this.draw();
  };

  Chaos.prototype.setStill = function (still) {
    this.still = still;
    if (still) { this.stop(); this.reveal = 1; this.flap(); } else { this.start(); }
  };

  Chaos.prototype.resize = function (silent) {
    var r = this.cv.getBoundingClientRect(), d = Math.min(root.devicePixelRatio || 1, 2);
    this.w = Math.max(1, r.width); this.h = Math.max(1, r.height); this.dpr = d;
    this.cv.width = Math.round(this.w * d); this.cv.height = Math.round(this.h * d);
    this.pl = this.place(this.w, this.h);
    if (!silent && !this.running) this.draw();
  };

  Chaos.prototype.draw = function () {
    var c = this.cx, pl = this.pl, S = pl.s, X = pl.x, Y = pl.y;
    var th = this.theta + this.px, ph = this.phi + this.py;
    var ct = Math.cos(th), st = Math.sin(th), cp = Math.cos(ph), sp = Math.sin(ph);
    var g = this.g, gp = this.gp, gn = this.gn, i, x, y, z, yr;

    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.clearRect(0, 0, this.w, this.h);
    c.lineJoin = 'round'; c.lineCap = 'round';

    /* ghost attractor (projected in full: also used to pick click targets) */
    for (i = 0; i < gn; i++) {
      x = g[i * 3]; y = g[i * 3 + 1]; z = g[i * 3 + 2] - ZC;
      yr = x * st + y * ct;
      gp[i * 2] = X + (x * ct - y * st) * S;
      gp[i * 2 + 1] = Y - (z * cp - yr * sp) * S;
    }
    var upto = Math.floor(gn * this.reveal);
    if (upto > 1) {
      c.beginPath(); c.moveTo(gp[0], gp[1]);
      for (i = 1; i < upto; i++) c.lineTo(gp[i * 2], gp[i * 2 + 1]);
      c.globalAlpha = this.ghostAlpha; c.strokeStyle = this.colors.ink; c.lineWidth = 0.7; c.stroke();
    }

    /* ensemble: each trajectory is a comet with a fading tail */
    var n = this.n, L = this.len, cnt = this.count, tr = this.tr, start = (this.head - cnt + L) % L;
    var SEG = 7, per = Math.ceil(cnt / SEG), k, j, a, b, o, px, py;
    /* While the bundle is still one thread (or a thin ribbon), fade each stroke
       so 48 overlapping copies read as one line instead of a solid smear. */
    var spreadPx = this.spread() * S, coh = Math.max(0, Math.min(1, 1 - (spreadPx - 0.5) / 7));
    var open = Math.pow(Math.max(0, Math.min(1, (spreadPx - 0.5) / 90)), 0.6);
    var gain = 2.4 / n + (0.92 - 2.4 / n) * open;
    c.strokeStyle = this.colors.accent; c.lineWidth = 1.05;
    for (k = 0; k < n; k++) {
      for (j = 0; j < SEG; j++) {
        a = j * per; b = Math.min(cnt - 1, (j + 1) * per);
        if (b <= a) continue;
        c.beginPath();
        for (i = a; i <= b; i++) {
          o = (k * L + (start + i) % L) * 3;
          x = tr[o]; y = tr[o + 1]; z = tr[o + 2] - ZC;
          yr = x * st + y * ct;
          px = X + (x * ct - y * st) * S; py = Y - (z * cp - yr * sp) * S;
          if (i === a) c.moveTo(px, py); else c.lineTo(px, py);
        }
        var f = (j + 1) / SEG;
        c.globalAlpha = (0.05 + 0.95 * f * f) * gain;
        c.stroke();
      }
    }

    /* heads */
    var hi = (this.head - 1 + L) % L;
    c.fillStyle = this.colors.ink; c.globalAlpha = 0.35 + 0.65 * (1 - coh);
    for (k = 0; k < n; k++) {
      o = (k * L + hi) * 3; x = tr[o]; y = tr[o + 1]; z = tr[o + 2] - ZC;
      yr = x * st + y * ct;
      px = X + (x * ct - y * st) * S; py = Y - (z * cp - yr * sp) * S;
      c.beginPath(); c.arc(px, py, 1.35, 0, TAU); c.fill();
      if (coh > 0.98) break;   // one head is enough while they still overlap
    }

    /* the ripple left by a click */
    if (this.flash) {
      var e = (this.clock - this.flash.t) / 1.1;
      if (e >= 1 || e < 0) { this.flash = null; } else {
        var ease = 1 - Math.pow(1 - e, 3);
        c.globalAlpha = (1 - e) * 0.9; c.strokeStyle = this.colors.accent; c.lineWidth = 1;
        c.beginPath(); c.arc(this.flash.x, this.flash.y, 3 + 40 * ease, 0, TAU); c.stroke();
        c.globalAlpha = (1 - e) * 0.5;
        c.beginPath(); c.arc(this.flash.x, this.flash.y, 3 + 22 * ease, 0, TAU); c.stroke();
      }
    }
    c.globalAlpha = 1;
  };

  Chaos.prototype.tick = function (dt) {
    this.clock += dt;
    if (this.reveal < 1) this.reveal = Math.min(1, this.reveal + dt / 2.6);
    var ease = Math.min(1, dt * 2.5);
    this.px += (this.tx - this.px) * ease;
    this.py += (this.ty - this.py) * ease;
    this.theta = this.baseTheta + 0.22 * Math.sin(this.clock * 0.09);
    this.acc += dt * this.speed;
    var steps = 0;
    while (this.acc >= DT && steps < 60) { this._step(); this.acc -= DT; steps++; }
    if (this.acc > DT) this.acc = 0;
    if (this.t > 44) this.flap();   // let it run, then release a fresh bundle
    this.draw();
    if (this.onTick && (this.lastTick < 0 || this.clock - this.lastTick > 0.12)) {
      this.lastTick = this.clock; this.onTick(this);
    }
  };

  Chaos.prototype.start = function () {
    if (this.running) return;
    if (this.still) { this.draw(); return; }
    var self = this, last = 0;
    this.running = true;
    function frame(now) {
      if (!self.running) return;
      var dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
      last = now;
      self.tick(dt);
      self.raf = root.requestAnimationFrame(frame);
    }
    this.raf = root.requestAnimationFrame(frame);
  };

  Chaos.prototype.stop = function () {
    this.running = false;
    if (this.raf) root.cancelAnimationFrame(this.raf);
  };

  root.Chaos = Chaos;
})(window);
