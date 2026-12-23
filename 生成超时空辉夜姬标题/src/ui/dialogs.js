((K) => {
  'use strict';

  K.bindDialogs = function bindDialogs({ el, editor }) {
    const { main, sub } = K.glyphs;
    const jp = el('jp'),
      en = el('en');
    // 字形表只收录原生字形。把字形插入对应的行，替换该行当前选区。
    function list() {
      const chars = el('chars');
      if (!chars.firstChild) {
        const groups = [
          ['平假名', /[ぁ-ゖ]/],
          ['片假名', /[ァ-ヺー]/],
          ['汉字', /\p{Unified_Ideograph}/u],
          ['字母、数字与符号', /./],
        ];
        const left = new Set(Object.keys(main));
        function group(label, letters, isSub = false) {
          const font = isSub ? sub : main,
            size = isSub ? 2000 : 980,
            base = isSub ? 1340 : 800;
          const grid = document.createElement('div');
          grid.className = 'glyphs';
          for (const c of letters) {
            const g = font[c],
              tile = document.createElement('button');
            tile.type = 'button';
            tile.title = c;
            tile.setAttribute('aria-label', '插入' + (isSub ? '副标题' : '主标题') + '字符 ' + c);
            const x = (g[1] + g[3] - size) / 2;
            tile.innerHTML =
              '<svg aria-hidden="true" viewBox="' +
              x +
              ' 0 ' +
              size +
              ' ' +
              size +
              '"><path fill="#303030" fill-rule="evenodd" transform="translate(0 ' +
              base +
              ') scale(1 -1)" d="' +
              g[0] +
              '"/></svg>';
            tile.onclick = () => {
              const target = isSub ? en : jp;
              if (
                target.value.length - (target.selectionEnd - target.selectionStart) + c.length >
                target.maxLength
              ) {
                el('count').textContent =
                  (isSub ? '副标题' : '主标题') + '已达 ' + target.maxLength + ' 字上限';
                return;
              }
              el('box').close();
              editor.insertCharacter(target, c);
            };
            grid.append(tile);
          }
          const title = document.createElement('h3');
          title.textContent = label + '　' + letters.length + ' 字';
          chars.append(title, grid);
        }
        const tip = document.createElement('p');
        tip.className = 'explain';
        tip.textContent = '点击字形插入对应行。也可直接输入简繁汉字和日文，未收录的字会尝试用内置字体补全。';
        chars.append(tip);
        for (const [name, regex] of groups) {
          const letters = [...left]
            .filter((c) => regex.test(c))
            .sort((a, b) => /[\p{L}\p{N}]/u.test(b) - /[\p{L}\p{N}]/u.test(a));
          letters.forEach((c) => left.delete(c));
          group(name, letters);
        }
        group(
          '副标题 · 输入 > 可插入 ▶',
          Object.keys(sub).filter((c) => c === c.toUpperCase()),
          true
        );
      }
      el('count').textContent = '主标题 ' + Object.keys(main).length + ' 字';
      el('box').showModal();
      chars.scrollTop = 0;
    }
    el('list').onclick = list;
    el('help').onclick = () => {
      el('about').showModal();
      el('about').querySelector('.content').scrollTop = 0;
    };
    el('about-close').onclick = () => el('about').close();
    el('about').onclick = (e) => {
      if (e.target === el('about')) el('about').close();
    };
    el('close').onclick = () => el('box').close();
    el('box').addEventListener('click', (e) => {
      if (e.target === el('box')) el('box').close();
    });
  };
})(window.Kaguya);
