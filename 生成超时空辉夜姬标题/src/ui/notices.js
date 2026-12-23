((K) => {
  'use strict';

  const WARN =
    '<svg class="ico" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8.6 3.5a1.6 1.6 0 0 1 2.8 0l6.3 11.2a1.6 1.6 0 0 1-1.4 2.4H3.7a1.6 1.6 0 0 1-1.4-2.4Z"/><path d="M10 8v3.6"/><circle cx="10" cy="14.3" r=".7" fill="currentColor" stroke="none"/></svg>';
  const notice = (pc, sp, kind) =>
    '<div class="fbar is-' +
    kind +
    '">' +
    WARN +
    '<span class="txt"><span class="pc">' +
    pc +
    '</span><span class="sp">' +
    sp +
    '</span></span><button type="button" class="act" data-kind="' +
    kind +
    '">隐藏</button></div>';

  K.createNotices = function createNotices({ el, repaint }) {
    const stage = el('stage');
    let fbHide = '',
      fbKey = '',
      errHide = '',
      errKey = '',
      noted = '';
    function update({ title, subtitle }) {
      const { missing, fallbackLetters: fbs } = K.glyphs.inspect(title, subtitle);
      // 隐藏只针对当前提示中的字符，新增缺字需要再次提醒。
      const keep = (hide, now) => [...hide].filter((c) => now.includes(c)).join('');
      fbKey = fbs.join('');
      errKey = missing.join('');
      fbHide = keep(fbHide, fbs);
      errHide = keep(errHide, missing);
      const showFb = fbs.some((c) => !fbHide.includes(c)),
        showErr = missing.some((c) => !errHide.includes(c));
      let note = '';
      if (showErr) {
        const seen = missing.filter((c) => !/[\u200d\ufe0e\ufe0f]/.test(c));
        const chars = seen.length
          ? '「' + K.text.escapeHtml(seen.slice(0, 4).join('')) + (seen.length > 4 ? '…' : '') + '」'
          : '该组合符号';
        const reason = K.glyphs.hasFontError() ? '本地字体加载失败，' : '';
        note = notice(reason + chars + ' 暂不支持，请替换后导出。', chars + ' 不支持导出', 'err');
      } else if (showFb) {
        note = notice('波浪线标出使用补充字体的字，导出时会自动去掉标记。', '波浪线标记不会导出', 'fb');
      }

      if (note !== noted) el('error').innerHTML = noted = note;
      el('export').disabled = !title.trim() || missing.length > 0;

      return showFb;
    }
    el('error').addEventListener('mousedown', (e) => {
      if (e.target.closest('.act')) e.preventDefault();
    });
    el('error').addEventListener('click', (e) => {
      const x = e.target.closest('.act');
      if (!x) return;
      const b = x.parentNode,
        r = b.getBoundingClientRect(),
        s = stage.getBoundingClientRect();
      if (x.dataset.kind === 'err') errHide = errKey;
      else fbHide = fbKey;
      repaint();

      b.classList.add('gone');
      b.setAttribute('aria-hidden', true);
      b.inert = true;
      Object.assign(b.style, {
        left: r.left - s.left + 'px',
        top: r.top - s.top + 'px',
        width: r.width + 'px',
      });
      b.onanimationend = () => b.remove();
      el('footbar').after(b);
    });

    return { update };
  };
})(window.Kaguya);
