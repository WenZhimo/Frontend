((K) => {
  'use strict';

  const { main, sub, alt } = K.assets.artwork;
  const { slant: SLANT } = K.config;
  // 转换后的路径单独缓存，避免改变字形表的内容和枚举顺序。
  const mainFb = Object.create(null),
    subFb = Object.create(null);

  // 按需解码补充字体。仅在常规字体没有目标汉字时解析第二份 WOFF。
  const fontCache = new Map();
  const CJK = /[\u02c7\u02d9\u3000-\u303f\u3105-\u312f\ufe30-\ufe6f]|\p{Script=Han}/u;
  function readFont(id) {
    if (!fontCache.has(id)) {
      const source = K.assets[id];
      try {
        const raw = atob(source);
        const bytes = new Uint8Array(raw.length);
        for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
        fontCache.set(id, opentype.parse(bytes.buffer));
      } catch (error) {
        fontCache.set(id, null);
        console.error('本地字体加载失败', id, error);
      }
    }
    return fontCache.get(id);
  }
  function fallback(c) {
    const g = readFont('jp')?.charToGlyph(c);
    if (g?.index) return g;
    if (CJK.test(c)) {
      const h = readFont('cjk')?.charToGlyph(c);
      if (h?.index) return h;
    }
    return null;
  }

  // 补充字形转换到主标题坐标系前，按笔画密度调整粗细并平滑转角。

  // 对每条闭合轮廓做非等距偏移，保持横竖笔画的对比。
  function anisoSubs(subs, vx, hy) {
    if (!vx && !hy) return subs;
    let maxA = 0,
      sign = -1;
    for (const segs of subs) {
      let a = 0;
      for (const s of segs) a += s.p0[0] * s.p1[1] - s.p1[0] * s.p0[1];
      if (Math.abs(a) > maxA) {
        maxA = Math.abs(a);
        sign = a < 0 ? -1 : 1;
      }
    }
    const kOut = sign < 0 ? 1 : -1,
      dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
    const unit = (a, b) => {
      const d = dist(a, b) || 1;
      return [(b[0] - a[0]) / d, (b[1] - a[1]) / d];
    };
    const dIn = (s) => (s.t === 'L' ? unit(s.p0, s.p1) : s.t === 'Q' ? unit(s.c, s.p1) : unit(s.c2, s.p1));
    const dOut = (s) => (s.t === 'L' ? unit(s.p0, s.p1) : s.t === 'Q' ? unit(s.p0, s.c) : unit(s.p0, s.c1));
    const sh = (nx, ny) => [nx * vx, -ny * hy],
      lim = Math.max(Math.abs(vx), Math.abs(hy)) * 2.2;
    return subs.map((segs) => {
      const n = segs.length;
      if (n < 2) return segs;
      const oS = [],
        oE = [];
      for (const s of segs) {
        const u0 = dOut(s),
          u1 = dIn(s);
        oS.push(sh(-u0[1] * kOut, u0[0] * kOut));
        oE.push(sh(-u1[1] * kOut, u1[0] * kOut));
      }
      const vp = [];
      for (let i = 0; i < n; i++) {
        const prev = segs[(i - 1 + n) % n],
          curr = segs[i],
          P = curr.p0,
          u1 = dIn(prev),
          u2 = dOut(curr),
          o1 = oE[(i - 1 + n) % n],
          o2 = oS[i];
        const p1 = [P[0] + o1[0], P[1] + o1[1]],
          p2 = [P[0] + o2[0], P[1] + o2[1]],
          det = u1[0] * u2[1] - u1[1] * u2[0];
        if (Math.abs(det) > 0.15) {
          const t = ((p2[0] - p1[0]) * u2[1] - (p2[1] - p1[1]) * u2[0]) / det,
            cand = [p1[0] + u1[0] * t, p1[1] + u1[1] * t];
          if (dist(P, cand) <= lim) {
            vp.push(cand);
            continue;
          }
        }
        vp.push([(p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2]);
      }
      return segs.map((s, i) => {
        const a = vp[i],
          b = vp[(i + 1) % n];
        if (s.t === 'L') return { t: 'L', p0: a, p1: b };
        if (s.t === 'Q') {
          const u = unit(s.p0, s.p1),
            m = sh(-u[1] * kOut, u[0] * kOut);
          return { t: 'Q', p0: a, c: [s.c[0] + m[0], s.c[1] + m[1]], p1: b };
        }
        return s;
      });
    });
  }
  // 在直线、二次曲线的拐点插入圆角。
  function roundSubs(cmds, r, vx = 0, hy = 0) {
    const subs = [];
    let cur = [],
      sx = 0,
      sy = 0,
      px = 0,
      py = 0;
    for (const m of cmds) {
      if (m.type === 'M') {
        if (cur.length) subs.push(cur);
        cur = [];
        sx = px = m.x;
        sy = py = m.y;
      } else if (m.type === 'L') {
        if (Math.hypot(m.x - px, m.y - py) > 0.5) cur.push({ t: 'L', p0: [px, py], p1: [m.x, m.y] });
        px = m.x;
        py = m.y;
      } else if (m.type === 'Q') {
        if (Math.hypot(m.x - px, m.y - py) > 0.5 || Math.hypot(m.x1 - px, m.y1 - py) > 0.5)
          cur.push({ t: 'Q', p0: [px, py], c: [m.x1, m.y1], p1: [m.x, m.y] });
        px = m.x;
        py = m.y;
      } else if (m.type === 'C') {
        cur.push({ t: 'C', p0: [px, py], c1: [m.x1, m.y1], c2: [m.x2, m.y2], p1: [m.x, m.y] });
        px = m.x;
        py = m.y;
      } else if (m.type === 'Z') {
        if (Math.hypot(sx - px, sy - py) > 0.5) cur.push({ t: 'L', p0: [px, py], p1: [sx, sy] });
        if (cur.length) subs.push(cur);
        cur = [];
      }
    }
    if (cur.length) subs.push(cur);
    const base = anisoSubs(subs, vx, hy);
    const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t],
      dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
    const unit = (a, b) => {
      const d = dist(a, b) || 1;
      return [(b[0] - a[0]) / d, (b[1] - a[1]) / d];
    };
    const dIn = (s) => (s.t === 'L' ? unit(s.p0, s.p1) : s.t === 'Q' ? unit(s.c, s.p1) : unit(s.c2, s.p1));
    const dOut = (s) => (s.t === 'L' ? unit(s.p0, s.p1) : s.t === 'Q' ? unit(s.p0, s.c) : unit(s.p0, s.c1));
    const lIn = (s) => (s.t === 'L' ? dist(s.p0, s.p1) : s.t === 'Q' ? dist(s.c, s.p1) : dist(s.c2, s.p1));
    const lOut = (s) => (s.t === 'L' ? dist(s.p0, s.p1) : s.t === 'Q' ? dist(s.p0, s.c) : dist(s.p0, s.c1));
    const cutEnd = (s, t) =>
      s.t === 'L'
        ? { t: 'L', p0: s.p0, p1: lerp(s.p0, s.p1, 1 - t) }
        : s.t === 'Q'
          ? (() => {
              const k = 1 - t,
                a = lerp(s.p0, s.c, k),
                b = lerp(s.c, s.p1, k);
              return { t: 'Q', p0: s.p0, c: a, p1: lerp(a, b, k) };
            })()
          : s;
    const cutStart = (s, t) =>
      s.t === 'L'
        ? { t: 'L', p0: lerp(s.p0, s.p1, t), p1: s.p1 }
        : s.t === 'Q'
          ? (() => {
              const a = lerp(s.p0, s.c, t),
                b = lerp(s.c, s.p1, t);
              return { t: 'Q', p0: lerp(a, b, t), c: b, p1: s.p1 };
            })()
          : s;
    return base.map((segs) => {
      const n = segs.length;
      if (n < 2) return segs;
      const tO = Array(n).fill(0),
        tI = Array(n).fill(0),
        cor = Array(n).fill(null);
      for (let i = 0; i < n; i++) {
        const prev = segs[(i - 1 + n) % n],
          curr = segs[i];
        if (prev.t === 'C' || curr.t === 'C') continue;
        const u1 = dIn(prev),
          u2 = dOut(curr);
        if (u1[0] * u2[0] + u1[1] * u2[1] < 0.72) {
          const l1 = lIn(prev),
            l2 = lOut(curr),
            rr = Math.min(r, l1 * 0.42, l2 * 0.42);
          if (rr > 1.5) {
            tI[(i - 1 + n) % n] = rr / (l1 || 1);
            tO[i] = rr / (l2 || 1);
            cor[i] = curr.p0;
          }
        }
      }
      const tr = segs.map((s, i) => {
        const a = tO[i],
          b = tI[i];
        if (a > 0 && b > 0 && a + b < 0.96) return cutEnd(cutStart(s, a), b / (1 - a));
        return a > 0 ? cutStart(s, a) : b > 0 ? cutEnd(s, b) : s;
      });
      const out = [];
      for (let i = 0; i < n; i++) {
        if (cor[i]) out.push({ t: 'Q', p0: tr[(i - 1 + n) % n].p1, c: cor[i], p1: tr[i].p0 });
        out.push(tr[i]);
      }
      return out;
    });
  }
  function mainGlyph(c) {
    if (main[c]) return main[c];
    if (mainFb[c] !== undefined) return mainFb[c];
    const g = fallback(c);
    if (!g) return null;

    const cmds = g.path.commands,
      k = Math.max(0.48, Math.min(1, 1 - (cmds.length - 90) / 220));
    const subs = roundSubs(cmds, 22, 0, 19 * k),
      sc = 620 / 920;
    let d = '',
      x1 = Infinity,
      y1 = Infinity,
      x2 = -Infinity,
      y2 = -Infinity;
    const f = ([x, y]) => {
      const yy = (y + 80) * sc + 5,
        xx = x * sc + SLANT * yy;
      if (xx < x1) x1 = xx;
      if (xx > x2) x2 = xx;
      if (yy < y1) y1 = yy;
      if (yy > y2) y2 = yy;
      return Math.round(xx) + ' ' + Math.round(yy);
    };
    for (const segs of subs) {
      if (!segs.length) continue;
      d += 'M' + f(segs[0].p0);
      for (const s of segs)
        d +=
          s.t === 'L'
            ? 'L' + f(s.p1)
            : s.t === 'Q'
              ? 'Q' + f(s.c) + ' ' + f(s.p1)
              : 'C' + f(s.c1) + ' ' + f(s.c2) + ' ' + f(s.p1);
      d += 'Z';
    }
    return (mainFb[c] = d ? [d, Math.round(x1), Math.round(y1), Math.round(x2), Math.round(y2)] : null);
  }
  function subGlyph(c) {
    if (sub[c]) return sub[c];
    if (subFb[c]) return subFb[c];
    const g = fallback(c);
    if (!g) return null;
    const sx = 0.95,
      sy = 0.9,
      tx = (x) => Math.round(x * sx),
      ty = (y) => Math.round((y - 380) * sy + 350);
    let d = '';
    for (const m of g.path.commands) {
      if (m.type === 'M') d += 'M' + tx(m.x) + ' ' + ty(m.y);
      else if (m.type === 'L') d += 'L' + tx(m.x) + ' ' + ty(m.y);
      else if (m.type === 'Q') d += 'Q' + tx(m.x1) + ' ' + ty(m.y1) + ' ' + tx(m.x) + ' ' + ty(m.y);
      else if (m.type === 'C')
        d +=
          'C' + tx(m.x1) + ' ' + ty(m.y1) + ' ' + tx(m.x2) + ' ' + ty(m.y2) + ' ' + tx(m.x) + ' ' + ty(m.y);
      else if (m.type === 'Z') d += 'Z';
    }
    if (!d) return null;
    const bb = g.getBoundingBox();
    return (subFb[c] = [d, tx(bb.x1), ty(bb.y1), tx(bb.x2), ty(bb.y2), 1]);
  }

  function inspect(title, subtitle) {
    const missing = new Set(),
      fallbackLetters = new Set();
    for (const c of title) {
      if (K.text.isBlank(c) || main[c]) continue;
      if (mainGlyph(c)) fallbackLetters.add(c);
      else missing.add(c);
    }
    for (const c of subtitle) {
      if (!K.text.isBlank(c) && !subGlyph(c)) missing.add(c);
    }
    return { missing: [...missing], fallbackLetters: [...fallbackLetters] };
  }
  K.glyphs = {
    main,
    sub,
    alt,
    mainGlyph,
    subGlyph,
    inspect,
    slant: SLANT,
    hasFontError: () => [...fontCache.values()].includes(null),
  };
})(window.Kaguya);
