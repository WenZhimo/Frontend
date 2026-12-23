((K) => {
  'use strict';

  const { main, alt, slant: SLANT } = K.glyphs;
  const duo = (c, kind) => {
    const k = 720,
      pic = (g) =>
        '<svg viewBox="' +
        ((g[1] + g[3]) / 2 - k / 2) +
        ' ' +
        (420 - k / 2) +
        ' ' +
        k +
        ' ' +
        k +
        '"><path fill="currentColor" transform="translate(0 700) scale(1 -1)" d="' +
        g[0] +
        '"/></svg>';
    return '<span class="duo ' + kind + '" aria-hidden="true">' + pic(alt[c]) + pic(main[c]) + '</span>';
  };

  K.createVariants = function createVariants({ el, narrow, map, repaint }) {
    const stage = el('stage'),
      jp = el('jp');
    let previous = '',
      altAt = new Set(),
      alts = [];
    let altHover = -1,
      altDrop = 0,
      altAim = null;

    function read(title, edited) {
      if (previous !== title) {
        altAt = K.text.remapVariants(previous, title, altAt, alt);
        previous = title;
      }
      return { altAt, altHover, showAlt: !!title && (edited || altAt.size > 0) };
    }

    function update(items) {
      alts = items;
      const ab = el('altbtn');
      if (alts.length) {
        const cs = [...new Set(alts.map((a) => a.c))],
          key = cs.join('・');
        if (ab.dataset.k !== key) {
          ab.dataset.k = key;
          ab.innerHTML =
            duo(cs[0], 'ico') +
            '<span class="txt duo"><span>切换「' +
            key +
            '」字形</span><span>还原「' +
            key +
            '」字形</span></span><span class="act">切换</span>';
        }
        ab.dataset.on = alts.every((a) => a.on) ? 1 : 0;
      }
      ab.hidden = !alts.length;
    }

    // 将逐字切换按钮锚定在对应字形的顶部。
    function place(m) {
      const ah = el('althits'),
        items = alts,
        key = items.map((a) => a.i + a.c).join();
      if (ah.dataset.k !== key) {
        ah.dataset.k = key;
        ah.innerHTML = items
          .map(
            (a) =>
              '<button type="button" class="althit" data-i="' +
              a.i +
              '"><span>' +
              duo(a.c, '') +
              '<span class="duo"><span>切换字形</span><span>还原字形</span></span></span></button>'
          )
          .join('');
      }
      items.forEach((a, n) => {
        const b = ah.children[n],
          top = 700 - Math.max(main[a.c][4], alt[a.c][4]),
          half = b.offsetWidth / 2 + 10;
        b.dataset.on = a.on ? 1 : 0;
        b.setAttribute('aria-label', '「' + a.c + '」' + (a.on ? '还原字形' : '切换字形'));
        b.classList.toggle('open', a.i === altHover);
        b.style.left =
          Math.max(half, Math.min(stage.clientWidth - half, m.x((a.from + a.to) / 2 + SLANT * (695 - top)))) +
          'px';
        b.style.top = Math.max(8, m.y(top) - 44) + 'px';
      });
    }

    el('althits').onclick = (e) => {
      const b = e.target.closest('.althit');
      if (!b) return;
      const i = +b.dataset.i;
      if (altAt.has(i)) altAt.delete(i);
      else altAt.add(i);
      repaint();
    };

    const showHit = (idx) => {
      clearTimeout(altDrop);
      altDrop = 0;
      if (idx === altHover) return;
      altHover = idx;
      for (const b of el('althits').children) b.classList.toggle('open', +b.dataset.i === idx);
      for (const p of el('view').querySelectorAll('.altline')) p.classList.toggle('on', +p.dataset.i === idx);
    };
    const letterAt = (e) => {
      if (e.target !== jp && e.target !== stage && !el('view').contains(e.target)) return;
      const m = map(),
        y = m.v(e.clientY),
        x = m.u(e.clientX) - SLANT * (695 - y);
      return y < 60 || y > 745 ? null : alts.find((a) => x >= a.from - 8 && x <= a.to + 8);
    };

    // 指针向按钮移动时，在字形和按钮之间保留一个三角形的悬停区域。
    const heading = (e) => {
      const b = altAim && el('althits').querySelector('.open');
      if (!b) return false;
      const r = b.getBoundingClientRect(),
        [x, y] = altAim,
        p = e.clientX,
        t = (y + 6 - e.clientY) / (y + 6 - r.top);
      return t >= 0 && t <= 1 && p >= x - 10 + (r.left - x) * t && p <= x + 10 + (r.right - x) * t;
    };
    stage.addEventListener('mousemove', (e) => {
      if (narrow.matches || e.buttons || !alts.length) return;
      const b = e.target.closest('.althit');
      if (b) return showHit(+b.dataset.i);
      const a = letterAt(e),
        to = a ? a.i : -1;
      if (a && (to === altHover || altHover < 0 || !heading(e))) {
        altAim = [e.clientX, e.clientY];
        return showHit(to);
      }
      if (altHover < 0) return;
      if (heading(e)) {
        clearTimeout(altDrop);
        altDrop = a
          ? setTimeout(() => {
              altAim = [e.clientX, e.clientY];
              showHit(to);
            }, 400)
          : 0;
      } else if (!altDrop) altDrop = setTimeout(() => showHit(-1), 260);
    });
    stage.addEventListener('mouseleave', () => showHit(-1));
    el('altbtn').onclick = () => {
      const items = alts;
      if (!items.length) return;
      const allOn = items.every((a) => a.on);
      for (const a of items) {
        if (allOn) altAt.delete(a.i);
        else altAt.add(a.i);
      }
      repaint();
    };

    return { read, update, place, clearHover: () => showHit(-1) };
  };
})(window.Kaguya);
