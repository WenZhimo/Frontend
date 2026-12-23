((K) => {
  'use strict';

  // 标点、全角字符和符号变体统一到自绘字形所用的码位。
  const SAME = {
    '~': '〜',
    '～': '〜',
    '−': '－',
    '⋯': '…',
    '･': '・',
    '￥': '¥',
    '‐': '-',
    '‑': '-',
    µ: 'μ',
    '’': "'",
    '‘': "'",
    '＇': "'",
    '“': '"',
    '”': '"',
    '〝': '"',
    '〟': '"',
    '＂': '"',
    '!': '！',
    '?': '？',
    '(': '（',
    ')': '）',
    '+': '＋',
    '=': '＝',
    '＃': '#',
    '＄': '$',
    '％': '%',
    '＆': '&',
    '＊': '*',
    '，': ',',
    '．': '.',
    '／': '/',
    '０': '0',
    '１': '1',
    '２': '2',
    '３': '3',
    '４': '4',
    '５': '5',
    '６': '6',
    '７': '7',
    '８': '8',
    '９': '9',
    '：': ':',
    '；': ';',
    '＜': '<',
    '＞': '>',
    '＠': '@',
    Ａ: 'A',
    Ｂ: 'B',
    Ｃ: 'C',
    Ｄ: 'D',
    Ｅ: 'E',
    Ｆ: 'F',
    Ｇ: 'G',
    Ｈ: 'H',
    Ｉ: 'I',
    Ｊ: 'J',
    Ｋ: 'K',
    Ｌ: 'L',
    Ｍ: 'M',
    Ｎ: 'N',
    Ｏ: 'O',
    Ｐ: 'P',
    Ｑ: 'Q',
    Ｒ: 'R',
    Ｓ: 'S',
    Ｔ: 'T',
    Ｕ: 'U',
    Ｖ: 'V',
    Ｗ: 'W',
    Ｘ: 'X',
    Ｙ: 'Y',
    Ｚ: 'Z',
    '［': '[',
    '＼': '\\',
    '］': ']',
    '＾': '^',
    '＿': '_',
    '｀': '`',
    ａ: 'a',
    ｂ: 'b',
    ｃ: 'c',
    ｄ: 'd',
    ｅ: 'e',
    ｆ: 'f',
    ｇ: 'g',
    ｈ: 'h',
    ｉ: 'i',
    ｊ: 'j',
    ｋ: 'k',
    ｌ: 'l',
    ｍ: 'm',
    ｎ: 'n',
    ｏ: 'o',
    ｐ: 'p',
    ｑ: 'q',
    ｒ: 'r',
    ｓ: 's',
    ｔ: 't',
    ｕ: 'u',
    ｖ: 'v',
    ｗ: 'w',
    ｘ: 'x',
    ｙ: 'y',
    ｚ: 'z',
    '｛': '{',
    '｜': '|',
    '｝': '}',
  };
  const normalizeTitle = (value) =>
    [
      ...value
        .normalize('NFC')
        .replace(/[｡-ﾟ]+/g, (s) => s.normalize('NFKC'))
        .replace(/([♥★☆♡♪↑↓←→])[\ufe0e\ufe0f]/g, '$1'),
    ]
      .map((c) => SAME[c] || c)
      .join('');
  const normalizeSubtitle = (value) => value.normalize('NFKC').toUpperCase().replace(/>/g, '▶');

  const escapeHtml = (c) => c.replace(/[&<>"']/g, (s) => '&#' + s.charCodeAt(0) + ';');
  const isBlank = (c) => /\s/.test(c);

  // 选区使用 UTF-16 偏移，排版按 Unicode 码点计数。
  const offsets = (t) => {
    const a = [0];
    for (const c of t) a.push(a[a.length - 1] + c.length);
    return a;
  };
  const order = (t, i) => {
    const a = offsets(t);
    let n = a.findIndex((v) => v >= i);
    return n < 0 ? a.length - 1 : n;
  };

  // 编辑中保留未变动的前后缀对应的异体字选择。
  function remapVariants(previous, next, selected, alternatives) {
    const before = [...previous],
      after = [...next];
    let left = 0,
      right = 0;
    const common = Math.min(before.length, after.length);
    while (left < common && before[left] === after[left]) left++;
    while (right < common - left && before[before.length - 1 - right] === after[after.length - 1 - right])
      right++;
    const result = new Set();
    for (const old of selected) {
      const index = old < left ? old : old >= before.length - right ? old + after.length - before.length : -1;
      if (index >= 0 && alternatives[after[index]]) result.add(index);
    }
    return result;
  }

  K.text = { normalizeTitle, normalizeSubtitle, escapeHtml, isBlank, offsets, order, remapVariants };
})(window.Kaguya);
