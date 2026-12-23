((K) => {
  'use strict';

  const { normalizeTitle, normalizeSubtitle, order, offsets } = K.text;
  K.createEditor = function createEditor({ el, narrow, repaint, closeMenus }) {
    const jp = el('jp'),
      en = el('en'),
      stage = el('stage');
    const titleText = () => normalizeTitle(jp.value);
    const englishText = () => normalizeSubtitle(en.value);
    const calm = matchMedia('(prefers-reduced-motion:reduce)');
    const pen = document.createElement('canvas').getContext('2d');
    let geo,
      editedTitle = false,
      editedSub = false;
    let active = null,
      composing = null,
      motion = 0;
    // 预览坐标与屏幕坐标之间的双向转换。
    const map = () => {
      const m = el('view').firstChild.getScreenCTM(),
        r = stage.getBoundingClientRect();
      return {
        k: m.a,
        x: (v) => m.a * v + m.e - r.left,
        y: (v) => m.d * v + m.f - r.top,
        u: (v) => (v - m.e) / m.a,
        v: (v) => (v - m.f) / m.d,
      };
    };

    const variants = K.createVariants({ el, narrow, map, repaint });

    function read() {
      const title = titleText();
      return { title, subtitle: englishText(), ...variants.read(title.trim() ? title : '', editedTitle) };
    }

    // 将 SVG 中的字框与输入框、光标和选区对齐。
    function place() {
      if (!geo) return;
      el('marker').disabled = en.value.length - (en.selectionEnd - en.selectionStart) >= en.maxLength;
      if (narrow.matches) {
        for (const b of [jp, en, el('add'), el('marker')]) b.removeAttribute('style');
        for (const id of ['caret', 'sel', 'comp']) el(id).style.display = 'none';
        el('add').hidden = true;
        el('marker').hidden = englishText().includes('▶');
        return;
      }
      const m = map();

      positionFields(m);
      positionSelection(m);
      positionSubtitleControls(m);
      variants.place(m);
    }
    function positionFields(m) {
      for (const t of [jp, en]) {
        const g = geo[t.id],
          pad = t === jp ? 10 : 9,
          lo = m.x(Math.min(g.x0, g.b[0])),
          hi = m.x(Math.max(g.x1, g.b[g.b.length - 1] + g.slant * 620)),
          y0 = m.y(g.y0),
          y1 = m.y(g.y1);
        const wide = Math.max(hi - lo, t === en ? 120 : 60),
          cx = (lo + hi) / 2;
        Object.assign(t.style, {
          left: cx - wide / 2 - pad + 'px',
          width: wide + 2 * pad + 'px',
          top: y0 - pad + 'px',
          height: y1 - y0 + 2 * pad + 'px',
        });
        if (t === active && !composing) {
          pen.font = '16px sans-serif';
          t.style.textIndent =
            m.x(g.b[Math.min(order(t.value, t.selectionStart), g.b.length - 1)]) -
            (cx - wide / 2 - pad) -
            pen.measureText(t.value.slice(0, t.selectionStart)).width +
            'px';
        }
      }
    }
    function positionSelection(m) {
      const g = active && geo[active.id],
        show = (id, x, y, wd, ht, slant) =>
          Object.assign(el(id).style, {
            display: 'block',
            width: wd + 'px',
            height: ht + 'px',
            transform:
              'translate(' +
              x +
              'px,' +
              y +
              'px)' +
              (slant ? ' skewX(' + (-Math.atan(slant) * 180) / Math.PI + 'deg)' : ''),
          });
      for (const id of ['caret', 'sel', 'comp']) if (!g) el(id).style.display = 'none';
      if (g) {
        const last = g.b.length - 1,
          n = (i) => Math.min(order(active.value, i), last),
          a = n(active.selectionStart),
          z = n(active.selectionEnd);
        const extra = active === jp ? 0.035 : 0.28,
          y0 = m.y(g.y0 - (g.y1 - g.y0) * extra),
          y1 = m.y(g.y1 + (g.y1 - g.y0) * extra),
          drop = g.slant * (g.y1 - g.y0) * extra * m.k;
        if (a === z) {
          show('caret', m.x(g.b[a]) - drop - 1, y0, Math.max(2, Math.min(4, m.k * 14)), y1 - y0, g.slant);
          el('sel').style.display = 'none';
        } else {
          show('sel', m.x(g.b[a]) - drop, y0, (g.b[z] - g.b[a]) * m.k, y1 - y0, g.slant);
          el('caret').style.display = 'none';
        }
        if (composing) {
          const s = n(composing.from);
          show('comp', m.x(g.b[s]), m.y(g.y1) + 8, Math.max(0, (g.b[n(composing.to)] - g.b[s]) * m.k), 2);
        } else el('comp').style.display = 'none';
      }
    }
    function positionSubtitleControls(m) {
      const e = geo.en,
        mid = m.x(e.b.length > 1 ? (e.x0 + e.x1) / 2 : e.b[0]),
        put = (b, y) => (b.style.translate = mid - b.offsetWidth / 2 + 'px ' + y + 'px');
      el('add').hidden = !!en.value.trim() || active === en;
      put(el('add'), m.y(e.y0) - 6);
      el('marker').hidden = active !== en;
      put(el('marker'), m.y(e.y1) + 18);

      const hb = el('subhint'),
        hy = m.y(e.y1) + 18,
        sb = el('sheet').getBoundingClientRect(),
        sr = stage.getBoundingClientRect(),
        room = sb.left - sr.left - 12;
      let hx = mid - hb.offsetWidth / 2;
      if (hx + hb.offsetWidth > room && hy + hb.offsetHeight > sb.top - sr.top)
        hx = Math.max(12, room - hb.offsetWidth);
      hb.style.translate = hx + 'px ' + hy + 'px';
    }
    const restart = () => {
      const a = el('caret').getAnimations()[0];
      if (a) a.currentTime = 0;
    };

    const refreshFoot = () => {
      const h = el('footbar').offsetHeight;
      stage.style.setProperty('--foot', h ? h + 18 + 'px' : '0px');
    };

    // 把预览和光标几何作为同一次渲染的结果更新。
    function display({ preview, box, geo: geometry }) {
      const now = el('view').firstChild,
        from = now && now.getAttribute('viewBox').split(' ').map(Number);
      const ab = el('altbtn'),
        was = !ab.hidden && ab.getBoundingClientRect();
      geo = geometry;
      el('view').innerHTML = preview;
      variants.update(geo.alt);
      cancelAnimationFrame(motion);
      refreshFoot();

      if (was && !ab.hidden && !calm.matches) {
        const r = ab.getBoundingClientRect(),
          dx = was.left - r.left,
          dy = was.top - r.top;
        if (Math.abs(dx) + Math.abs(dy) > 2)
          ab.animate(
            { translate: [dx + 'px ' + dy + 'px', '0 0'] },
            { duration: 320, easing: 'cubic-bezier(.2,.8,.2,1)' }
          );
      }
      const to = box,
        s = el('view').firstChild;
      if (!from || calm.matches || from.every((v, i) => Math.abs(v - to[i]) < 1)) return place();
      const t0 = performance.now();
      const step = (t) => {
        const p = Math.min(1, Math.max(0, (t - t0) / K.config.resizeDuration)),
          k = 1 - Math.pow(1 - p, 3);
        s.setAttribute('viewBox', from.map((v, i) => v + (to[i] - v) * k).join(' '));
        place();
        if (p < 1) motion = requestAnimationFrame(step);
      };
      step(t0);
    }

    // 点击和拖动时按字形轮廓查找最接近的光标位置。
    function hit(t, e) {
      const m = map(),
        g = geo[t.id],
        x = m.u(e.clientX) - g.slant * (g.y1 - m.v(e.clientY));
      let n = 0;
      g.b.forEach((v, i) => {
        if (Math.abs(v - x) < Math.abs(g.b[n] - x)) n = i;
      });
      const a = offsets(t.value);
      return a[Math.min(n, a.length - 1)];
    }
    function edit(t, i = t.value.length, j = i) {
      t.focus({ preventScroll: true });
      t.setSelectionRange(Math.min(i, j), Math.max(i, j), j < i ? 'backward' : 'forward');
      place();
      restart();
    }
    for (const t of [jp, en]) {
      let touch = false;
      t.addEventListener('pointerdown', (e) => (touch = e.pointerType === 'touch'));
      t.addEventListener('mousedown', (e) => {
        if (touch || e.button || narrow.matches) return;
        e.preventDefault();
        const i = hit(t, e);
        if (e.detail > 1) return edit(t, 0, t.value.length);
        const from =
          e.shiftKey && active === t
            ? t.selectionDirection === 'backward'
              ? t.selectionEnd
              : t.selectionStart
            : i;
        edit(t, from, i);
        const drag = (v) => edit(t, from, hit(t, v)),
          end = () => {
            removeEventListener('mousemove', drag);
            removeEventListener('mouseup', end);
          };
        addEventListener('mousemove', drag);
        addEventListener('mouseup', end);
      });
      t.addEventListener('click', (e) => {
        if (touch && !narrow.matches) edit(t, hit(t, e));
      });
      t.addEventListener('focus', () => {
        active = t;
        closeMenus();
        place();
        restart();
      });
      t.addEventListener('blur', () => {
        if (active === t) active = null;
        composing = null;
        place();
      });
      t.addEventListener(
        'compositionstart',
        () => (composing = { from: t.selectionStart, to: t.selectionEnd })
      );
      t.addEventListener('compositionupdate', (e) => {
        if (composing) composing.to = composing.from + e.data.length;
      });
      t.addEventListener('compositionend', () => {
        composing = null;
        if (t === jp) editedTitle = true;
        tidy(t);
        repaint();
      });
      t.addEventListener('input', (e) => {
        if (t === jp) {
          editedTitle = true;
          variants.clearHover();
        } else editedSub = true;
        if (!e.isComposing) tidy(t);
        el('note').dataset.off = 1;
        restart();
      });
      t.addEventListener('keydown', (e) => {
        if (e.isComposing || e.keyCode === 229) return;
        if (e.key === 'Escape') t.blur();
        else if (t === jp && (e.key === 'Enter' || e.key === 'ArrowDown')) {
          e.preventDefault();
          edit(en);
        } else if (t === en && e.key === 'ArrowUp') {
          e.preventDefault();
          edit(jp);
        } else if (t === en && e.key === 'Enter') t.blur();
      });
    }

    function tidy(t) {
      const s = t === jp ? titleText() : englishText();
      if (s.length === t.value.length) return;
      const i = t.value.length - t.selectionEnd;
      t.value = s;
      t.setSelectionRange(s.length - i, s.length - i);
    }
    document.addEventListener('selectionchange', () => {
      if (active) place();
    });
    stage.addEventListener('mousedown', (e) => {
      if (e.target !== stage && !el('view').contains(e.target)) return;
      e.preventDefault();
      active ? active.blur() : edit(narrow.matches && en.value && map().v(e.clientY) > geo.en.y0 ? en : jp);
    });
    const hold = (e) => e.preventDefault();
    el('add').onmousedown =
      el('marker').onmousedown =
      el('subhint').onmousedown =
      el('althits').onmousedown =
      el('altbtn').onmousedown =
        hold;
    el('add').onclick = () => edit(en);

    function insertCharacter(target, c) {
      const start = target.selectionStart,
        end = target.selectionEnd;
      if (target.value.length - (end - start) + c.length > target.maxLength) return;
      edit(target, start, end);
      target.setRangeText(c, start, end, 'end');
      target.dispatchEvent(new Event('input', { bubbles: true }));
      restart();
    }
    el('marker').onclick = () => insertCharacter(en, '▶');

    return {
      read,
      display,
      edit,
      place,
      insertCharacter,
      refreshFoot,
      get active() {
        return active;
      },
      get editedSub() {
        return editedSub;
      },
      set editedSub(value) {
        editedSub = value;
      },
    };
  };
})(window.Kaguya);
