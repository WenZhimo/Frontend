((K) => {
  'use strict';

  // 触摸操作在 pointerup 处理，过滤随后产生的兼容 click。
  K.createToolbar = function createToolbar({ el, editor, closeExport }) {
    const tools = [...document.querySelectorAll('.tool')],
      saver = el('saver');
    let touched = -Infinity;
    addEventListener(
      'pointerdown',
      (e) => {
        if (e.pointerType !== 'mouse') touched = performance.now();
      },
      true
    );
    const finger = () => performance.now() - touched < 900;

    function press(b, f) {
      let x = 0,
        y = 0,
        id = null,
        done = -1e9;
      b.addEventListener('pointerdown', (e) => {
        if (e.pointerType !== 'mouse' && !b.disabled) {
          id = e.pointerId;
          x = e.clientX;
          y = e.clientY;
        }
      });
      b.addEventListener('pointercancel', () => (id = null));
      b.addEventListener('pointerup', (e) => {
        if (e.pointerId !== id || b.disabled) return;
        id = null;
        if (Math.hypot(e.clientX - x, e.clientY - y) > 16) return;
        done = performance.now();
        editor.active?.blur();
        f();
      });
      b.addEventListener('click', () => {
        if (performance.now() - done > 700) f();
      });
    }

    function close(except) {
      for (const tool of tools) if (tool !== except) fold(tool);
    }
    const fold = (t) => {
      t.classList.remove('on');
      t.querySelector('button').setAttribute('aria-expanded', false);
      t.querySelectorAll('[type=range]').forEach((i) => (i.tabIndex = -1));
    };
    function openTool(t) {
      close(t);
      closeExport();
      t.classList.add('on');
      t.querySelector('button').setAttribute('aria-expanded', true);
      t.querySelectorAll('[type=range]').forEach((i) => (i.tabIndex = 0));
    }
    for (const t of tools) {
      let timer = 0,
        mouse = false;
      t.addEventListener('pointerenter', (e) => {
        if (e.pointerType !== 'mouse' || finger()) return;
        clearTimeout(timer);
        mouse = saver.dataset.state !== 'open';
        if (mouse) openTool(t);
      });
      t.addEventListener('pointerleave', (e) => {
        if (e.pointerType === 'mouse')
          timer = setTimeout(() => {
            mouse = false;
            if (!t.contains(document.activeElement) || !document.activeElement.matches(':focus-visible'))
              fold(t);
          }, 180);
      });
      press(t.querySelector('button'), () => {
        if (mouse) return;
        t.classList.contains('on') ? close() : openTool(t);
      });
      for (const s of t.querySelectorAll('.swatch'))
        press(s, () => {
          const i = s.querySelector('input');
          if (!i.checked) {
            i.checked = true;
            i.dispatchEvent(new Event('input', { bubbles: true }));
          }
        });
      const range = t.querySelector('[type=range]'),
        rail = t.querySelector('.rail'),
        pill = t.querySelector('.pill');
      if (!range) continue;
      const home = range.defaultValue,
        send = (v) => {
          range.value = v;
          range.dispatchEvent(new Event('input', { bubbles: true }));
        };
      const at = (e) => {
        const r = rail.getBoundingClientRect(),
          p =
            r.width > r.height
              ? (e.clientX - r.left - 15) / (r.width - 30)
              : (r.bottom - 15 - e.clientY) / (r.height - 30);
        send(+range.min + (range.max - range.min) * Math.min(1, Math.max(0, p)));
      };
      rail.style.setProperty(
        '--home',
        'calc(14px + (100% - 30px)*' + (home - range.min) / (range.max - range.min) + ')'
      );

      let held = null,
        last = -1e9,
        from = 0;
      pill.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
      pill.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        if (e.timeStamp - last < 320) {
          last = -1e9;
          held = null;
          return send(home);
        }
        last = e.timeStamp;
        from = e.clientX + e.clientY;
        held = e.pointerId;
        pill.setPointerCapture(e.pointerId);
        at(e);
      });
      pill.addEventListener('pointermove', (e) => {
        if (e.pointerId !== held) return;
        if (Math.abs(e.clientX + e.clientY - from) > 8) last = -1e9;
        at(e);
      });
      for (const n of ['pointerup', 'pointercancel']) pill.addEventListener(n, () => (held = null));
      t.addEventListener(
        'wheel',
        (e) => {
          e.preventDefault();
          send(+range.value - (Math.sign(e.deltaY) * (range.max - range.min)) / 40);
        },
        { passive: false }
      );
    }
    const level = () =>
      document.querySelectorAll('.rail').forEach((r) => {
        const i = r.querySelector('input'),
          p = (i.value - i.min) / (i.max - i.min);
        r.style.setProperty('--at', 'calc(30px + (100% - 30px)*' + p + ')');
      });

    function read() {
      return {
        gap: Number(el('gap').value),
        subsize: Number(el('subsize').value),
        ink: Number(document.querySelector('[name=ink]:checked').value),
        solid: document.querySelector('[name=bg]:checked').value === 'solid',
      };
    }
    return { press, close, read, updateSliders: level };
  };
})(window.Kaguya);
