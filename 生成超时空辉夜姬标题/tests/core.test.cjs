'use strict';

// 仅使用 Node 内置测试工具。用与页面相同的顺序载入资源与核心逻辑。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const scripts = Array.from(html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g), (match) => match[1]);

globalThis.window = {};
for (const src of scripts) {
  if (src === 'src/app.js' || src.startsWith('src/ui/')) continue;
  const moduleValue = require(path.join(root, src));
  if (src === 'vendor/opentype.min.js') globalThis.opentype = moduleValue;
}
const { text, glyphs, exporter } = window.Kaguya;

const originalSite = 'https://cpk-logo-maker.rnarron.workers.dev/';

test('运行资源全部位于项目内，唯一外链为手动打开的原版网址', () => {
  assert.equal(scripts.at(-1), 'src/app.js');
  for (const [, tag, name] of html.matchAll(/<([\w-]+)\b[^>]*?\b(?:src|href)="([^"]+)"/g)) {
    if (tag === 'a' && name === originalSite) continue;
    assert.doesNotMatch(name, /^(?:\/|[a-z]+:)|(?:^|\/)\.\.\//i);
    assert.ok(fs.statSync(path.join(root, name)).isFile(), name);
  }
  assert.match(html, /connect-src 'none'/);
});

test('页首直接标明复刻版、原版网址和著作权', () => {
  const header = html.match(/<header>([\s\S]*?)<\/header>/)[1];
  assert.match(header, /非官方复刻版/);
  assert.ok(header.includes(`href="${originalSite}"`));
  assert.ok(header.includes(`>${originalSite}</a>`));
  assert.match(header, /@rnarr_/);
  assert.match(header, /著作权归原作者及相关权利人所有/);
  assert.match(html, /©コロリド・ツインエンジンパートナーズ/);
});

test('输入统一全半角、假名及播放符号', () => {
  assert.equal(text.normalizeTitle('ﾊﾝｶｸ Ａ１!?'), 'ハンカク A1！？');
  assert.equal(text.normalizeTitle('か\u3099♡\ufe0f'), 'が♡');
  assert.equal(text.normalizeSubtitle('ｍoon ＞ 星光'), 'MOON ▶ 星光');
  assert.equal(text.escapeHtml('<&"'), '&#60;&#38;&#34;');
});

test('含代理对的文本选区和字形索引可以相互转换', () => {
  const value = '月🌙夜';
  assert.deepEqual(text.offsets(value), [0, 1, 3, 4]);
  assert.equal(text.order(value, 3), 2);
});

test('前缀插入和中间替换只移动保留下来的异体字', () => {
  const selected = new Set([0, 2]);
  const remap = (next) => [...text.remapVariants('か月が', next, selected, glyphs.alt)];
  assert.deepEqual(remap('星か月が'), [1, 3]);
  assert.deepEqual(remap('か星星が'), [0, 3]);
  assert.deepEqual(remap('か月'), [0]);
  assert.deepEqual(remap(''), []);
});

test('专用字形、离线补字和缺字可区分，补字不会写入原生字形表', () => {
  const mainKeys = Object.keys(glyphs.main);
  const subKeys = Object.keys(glyphs.sub);
  assert.equal(mainKeys.length, 666);
  assert.deepEqual(glyphs.inspect('超时空辉夜姬！', 'COSMIC PRINCESS ▶ KAGUYA!'), {
    missing: [],
    fallbackLetters: [],
  });
  assert.deepEqual(glyphs.inspect('龙飞🌒龙', '星空🌒'), {
    missing: ['🌒'],
    fallbackLetters: ['龙', '飞'],
  });
  assert.equal(glyphs.hasFontError(), false);
  assert.ok(glyphs.mainGlyph('龙')[0].startsWith('M'));
  assert.ok(glyphs.subGlyph('星')[0].startsWith('M'));
  assert.deepEqual(Object.keys(glyphs.main), mainKeys);
  assert.deepEqual(Object.keys(glyphs.sub), subKeys);
});

test('导出保留矢量原文，并处理 Windows 文件名中的特殊字符', async () => {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg"><path d="M1 1"/></svg>';
  const blob = exporter.svgBlob({ svg });
  assert.ok(blob.type.startsWith('image/svg+xml'));
  assert.equal(await blob.text(), svg);
  assert.equal(exporter.fileName('svg', ' 星/月? '), '星_月_.svg');
});

test('PNG 按比例取整，在创建画布之前拒绝无效和超大尺寸', async () => {
  assert.deepEqual(exporter.pngSize({ width: 5616, height: 1756 }, 8192), { width: 8192, height: 2561 });
  await assert.rejects(exporter.pngBlob({ width: 1, height: 8 }, 8192), /图片过高/);
  await assert.rejects(exporter.pngBlob({ width: 1, height: 2 }, 8192), /图片过高/);
  await assert.rejects(exporter.pngBlob({ width: 0, height: 1 }, 2048), /尺寸无效/);
});
