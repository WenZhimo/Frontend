// 预览与导出共用同一份排版，光标和提示线只在预览中显示。
((K) => {
  'use strict';

  const { main, alt, mainGlyph, subGlyph, slant } = K.glyphs;
  const { escapeHtml, isBlank } = K.text;
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const BASELINE = 700;
  const SAMPLE_STEP = 4;
  const ROW_COUNT = 300;
  const contours = new WeakMap();
  const gradientStops = [
    'e6645e',
    'ff8477',
    'ffb69e',
    'ffce9c',
    'ffdf91',
    'ffe789',
    'd9eb72',
    'a2e677',
    '79d39e',
    '5fcaaf',
    '38c0c2',
  ]
    .map((hex, index) => `<stop offset="${index / 10}" stop-color="#${hex}"/>`)
    .join('');

  // 字形为 [路径, 左, 下, 右, 上]。按 1:4 扫描实际轮廓，允许斜体字相互穿插。
  function scanContour(glyph) {
    if (contours.has(glyph)) return contours.get(glyph);
    const [path, left, , right] = glyph;
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil((right - left) / SAMPLE_STEP) + 2;
    canvas.height = ROW_COUNT;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(1 / SAMPLE_STEP, 0, 0, -1 / SAMPLE_STEP, -left / SAMPLE_STEP, 230);
    ctx.fill(new Path2D(path));
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    const rows = [];
    for (let y = 0; y < canvas.height; y++) {
      let start = Infinity;
      let end = -Infinity;
      for (let x = 0; x < canvas.width; x++) {
        if (pixels[4 * (y * canvas.width + x) + 3]) {
          start = Math.min(start, SAMPLE_STEP * x);
          end = SAMPLE_STEP * (x + 1);
        }
      }
      if (end >= 0) rows.push([y, start, end]);
    }
    contours.set(glyph, rows);
    return rows;
  }

  function glyphPath([path, left], x) {
    return `<path transform="translate(${x - left} ${BASELINE}) scale(1 -1)" d="${path}"/>`;
  }

  // 缺失字形仍占位，使输入时光标位置和字符一一对应。
  function frame(width, tilt) {
    const outline = `M${5 * tilt} 5H${width + 5 * tilt}L${width + 565 * tilt} 565H${565 * tilt}Z`;
    const inset =
      `M${9 + 14 * tilt} 14L${9 + 556 * tilt} 556` +
      `H${width - 9 + 556 * tilt}L${width - 9 + 14 * tilt} 14Z`;
    return [outline + inset, 5 * tilt, 5, width + 565 * tilt, 565];
  }
  const titleFrame = frame(470, slant);
  const subtitleFrame = frame(560, 0);

  function missingGlyph(char, glyph, x, fontSize) {
    const center = x + (glyph[3] - glyph[1]) / 2;
    return (
      `<g fill="#d0574f">${glyphPath(glyph, x)}` +
      `<text x="${center}" y="415" font-size="${fontSize}" text-anchor="middle" dominant-baseline="central" ` +
      `font-family="sans-serif">${escapeHtml(char)}</text></g>`
    );
  }

  function wave(from, to) {
    const count = Math.max(2, Math.round((to - from) / 46));
    const step = (to - from) / count;
    let d = `M${from.toFixed(1)} 718`;
    for (let i = 0; i < count; i++) {
      const center = (from + (i + 0.5) * step).toFixed(1);
      const end = (from + (i + 1) * step).toFixed(1);
      d += ` Q${center} ${718 + (i % 2 ? 11 : -11)} ${end} 718`;
    }
    return `<path fill="none" stroke="#e05a52" stroke-width="13" stroke-linecap="round" opacity=".9" d="${d}"/>`;
  }

  function underlines(lines, altHover) {
    // 共享可切换字形的边界，确保悬停区域与分隔后的下划线一致。
    for (let i = 1; i < lines.length; i++) {
      const previous = lines[i - 1];
      const next = lines[i];
      if (next.from - previous.to < 36) {
        const middle = (previous.to + next.from) / 2;
        previous.to = middle - 18;
        next.from = middle + 18;
      }
    }
    return lines
      .map(({ c, i, from, to }) => {
        if (!c) return wave(from, to);
        const active = i === altHover ? ' on' : '';
        return `<path class="altline${active}" data-i="${i}" d="M${from.toFixed(1)} 718 H${to.toFixed(1)}"/>`;
      })
      .join('');
  }

  // 每次排版只需计算一次圆形字距在各行上的水平分量。
  function gapProfile(gap) {
    const offsets = [];
    for (let dy = 0; dy <= gap; dy += SAMPLE_STEP) {
      offsets.push(Math.sqrt(gap * gap - dy * dy));
    }
    return offsets;
  }

  // 扩张字形的右轮廓，得到各扫描行下一个字能放入的最左位置。
  function advanceEdge(edge, rows, x, offsets) {
    const radius = offsets.length - 1;
    for (const [y, , right] of rows) {
      for (let offset = -radius; offset <= radius; offset++) {
        const row = y + offset;
        if (row < 0 || row >= edge.length) continue;
        edge[row] = Math.max(edge[row], x + right + offsets[Math.abs(offset)]);
      }
    }
  }

  function layoutTitle(title, { gap, altAt = new Set(), showAlt = false, showWave = true, altHover = -1 }) {
    const edge = Array(ROW_COUNT).fill(-Infinity);
    const offsets = gapProfile(gap);
    const cells = [];
    const alts = [];
    const lines = [];
    let body = '',
      notes = '';
    let width = 0,
      top = 0,
      bottom = BASELINE;
    let barrier = 0,
      previousWidth = 0,
      space = 0,
      pen = 0;
    for (const char of title) {
      const index = cells.length;
      if (isBlank(char)) {
        const step = width ? 220 : 0;
        space += step;
        cells.push([pen, pen + step]);
        pen += step;
        continue;
      }
      if (space) {
        width += space;
        barrier = width;
        space = 0;
      }
      const useAlt = Boolean(alt[char] && altAt.has(index));
      const glyph = useAlt ? alt[char] : mainGlyph(char) || titleFrame;
      const glyphWidth = glyph[3] - glyph[1];
      const rows = scanContour(glyph);
      let x = Math.max(barrier, width - Math.min(previousWidth, glyphWidth) * 0.56);
      for (const [y, left] of rows) x = Math.max(x, edge[y] - left);
      x = Math.ceil(x);
      advanceEdge(edge, rows, x, offsets);
      if (glyph === titleFrame) notes += missingGlyph(char, glyph, x, 300);
      else body += glyphPath(glyph, x);

      // 将斜体轮廓投影到基线，用于文字选区、光标和提示线。
      let from = Infinity,
        to = -Infinity;
      for (const [y, left, right] of rows) {
        const origin = x - slant * (915 - SAMPLE_STEP * y);
        from = Math.min(from, origin + left);
        to = Math.max(to, origin + right);
      }
      if (!main[char] && glyph !== titleFrame) {
        if (showWave) lines.push({ from: from + 16, to: to - 16 });
      } else if (showAlt && alt[char]) {
        const variant = { i: index, c: char, from: from + 16, to: to - 16, on: useAlt };
        alts.push(variant);
        lines.push(variant);
      }
      cells.push([from, to]);
      pen = to;
      previousWidth = glyphWidth;
      width = Math.max(width, x + glyphWidth);
      top = Math.min(top, BASELINE - glyph[4]);
      bottom = Math.max(bottom, BASELINE - glyph[2]);
    }
    notes += underlines(lines, altHover);
    return { body, notes, cells, alts, width, top, bottom };
  }

  function caretStops(cells, pad) {
    if (!cells.length) return [];
    return [
      cells[0][0] - pad,
      ...cells.slice(1).map((cell, i) => (cells[i][1] + cell[0]) / 2),
      cells[cells.length - 1][1] + pad,
    ];
  }

  // x 按标题宽度归一化，y 按汉字高度归一化。短标题使用更平缓的色带。
  function ribbon(width, inset) {
    const at = (d, ...points) =>
      points.map((v, i) => (i % 2 ? 75 + 620 * v + d : width * v).toFixed(1)).join(' ');
    if (width < 1150) {
      return (
        `M${at(inset, 0, 0.58)} Q${at(inset, 0.46, 0.52, 0.82, -0.05)} H${width}` +
        ` V${75 + 620 * 0.46 - inset} Q${at(-inset, 0.54, 0.52, 0.18, 1.08)} H0 Z`
      );
    }
    return (
      `M${at(inset, 0, 0.38)} C${at(inset, 0.06, 0.48, 0.11, 0.7, 0.17, 0.7)}` +
      ` S${at(inset, 0.315, 0.6, 0.385, 0.47, 0.5, 0.235, 0.58, 0.05, 0.64, -0.2, 0.7, -0.4)}` +
      ` H${width} V${75 + 620 * 0.58 - inset} C${at(-inset, 0.93, 0.38, 0.85, 0.215, 0.72, 0.215)}` +
      ` S${at(-inset, 0.585, 0.27, 0.535, 0.36, 0.36, 0.72, 0.25, 1.3)} H0 Z`
    );
  }

  function paintTitle({ width, body }, color, multicolor) {
    const letters = `<g fill="${color}">${body}</g>`;
    if (!multicolor) return letters;
    // 只让底色与彩带相交 2 个单位，避免边缘露黑或接缝透底。
    return (
      `<defs><clipPath id="rest"><path clip-rule="evenodd" d="M-99 -999H${width + 99}V1999H-99Z` +
      `${ribbon(width, 2)}"/></clipPath></defs>` +
      `<g clip-path="url(#rest)">${letters}</g>` +
      `<defs><linearGradient id="rain" gradientUnits="userSpaceOnUse" x2="${width}">${gradientStops}</linearGradient>` +
      `<clipPath id="title">${body}</clipPath></defs><path clip-path="url(#title)" fill="url(#rain)" d="${ribbon(width, 0)}"/>`
    );
  }

  function layoutSubtitle({ subtitle, subsize, ink }, { width, bottom }, color) {
    // 播放符号两侧使用窄空格；首尾空格只影响光标位置。
    const text = subtitle.replace(/\s*▶\s*/g, (group) => group.replace(/\s/g, '\t'));
    const cells = [];
    const tracking = 1260;
    let line = '',
      notes = '';
    let pen = 0,
      lineWidth = 0;
    for (const char of text) {
      if (isBlank(char)) {
        const step = char === '\t' ? 550 : 1500;
        if (!lineWidth) cells.push([0, 0]);
        else {
          cells.push([pen - tracking, pen - tracking + step]);
          pen += step;
        }
        continue;
      }
      const glyph = subGlyph(char) || subtitleFrame;
      const start = pen;
      if (glyph === subtitleFrame) {
        notes += missingGlyph(char, glyph, pen, 420);
      } else if (char === '▶') {
        line += `<g fill-rule="evenodd" fill="${ink ? color : '#e9645f'}">${glyphPath(glyph, pen)}</g>`;
      } else {
        line += glyphPath(glyph, pen);
      }
      pen += char === '▶' ? 1880 : glyph[3] - glyph[1];
      cells.push([start, pen]);
      lineWidth = pen;
      pen += tracking;
    }
    const boost = width > 3200 ? Math.min(2.1, Math.pow(width / 3200, 0.72)) : 1;
    const size = (0.0445 * boost * subsize) / 100;
    const scale = lineWidth ? Math.min(size, (width * 0.92) / lineWidth) : size;
    const left = (width - lineWidth * scale) / 2;
    const y = bottom + 48 + 590 * scale;
    const transform = ` transform="translate(${left} ${y}) scale(${scale})">`;
    return {
      body: line && `<g fill="${color}"${transform}${line}</g>`,
      notes: notes && `<g${transform}${notes}</g>`,
      bottom: lineWidth ? bottom + (48 + 1880 * scale) : bottom,
      geometry: {
        b: cells.length ? caretStops(cells, 260).map((x) => left + x * scale) : [width / 2],
        y0: y,
        y1: y + 700 * scale,
        slant: 0,
        x0: left,
        x1: left + lineWidth * scale,
      },
    };
  }

  function render(options) {
    const { title, ink, solid } = options;
    const empty = !title.trim();
    const color = ink === 2 ? '#fff' : '#303030';
    const primary = layoutTitle(empty ? '超时空辉夜姬！' : title, options);
    const secondary = layoutSubtitle(options, primary, color);
    const logo = paintTitle(primary, empty ? '#8080904d' : color, !ink && !empty) + secondary.body;

    // 透明导出只保留字形四周的小边距；实色背景附加留白。预览宽度独立计算。
    const contentWidth = Math.ceil(primary.width + 72);
    const contentHeight = Math.ceil(secondary.bottom - primary.top + 64);
    const mx = solid ? Math.min(480, Math.round(Math.max(260, contentWidth * 0.11))) : 0;
    const width = contentWidth + 2 * mx;
    const my = solid ? Math.round(Math.max(220, contentHeight * 0.34, (width / 3.2 - contentHeight) / 2)) : 0;
    const height = contentHeight + 2 * my;
    const exportBox = [-36 - mx, primary.top - 32 - my, width, height];
    const padding = Math.max(0, (1900 - contentWidth) / 2);
    const box = [-36 - padding, primary.top - 32, contentWidth + 2 * padding, contentHeight];
    const backgroundColor = ink === 2 ? '#1d1d1f' : '#ffffff';
    const background = solid
      ? `<rect x="${exportBox[0]}" y="${exportBox[1]}" width="${width}" height="${height}" fill="${backgroundColor}"/>`
      : '';
    return {
      svg:
        `<svg xmlns="${SVG_NS}" width="${width}" height="${height}" viewBox="${exportBox.join(' ')}">` +
        `${background}${logo}</svg>`,
      preview: `<svg xmlns="${SVG_NS}" viewBox="${box.join(' ')}">${logo}${primary.notes}${secondary.notes}</svg>`,
      box,
      geo: {
        jp: {
          b: empty ? [primary.cells[0][0] - 14] : caretStops(primary.cells, 20),
          y0: 75,
          y1: 695,
          slant,
          x0: 0,
          x1: primary.width,
        },
        en: secondary.geometry,
        alt: primary.alts,
      },
      width,
      height,
    };
  }

  function wordmark(text) {
    const { top, width, bottom, body } = layoutTitle(text, { gap: 100 });
    return `<svg viewBox="0 ${top} ${width} ${bottom - top}" fill="currentColor" aria-hidden="true">${body}</svg>`;
  }

  K.renderer = { render, wordmark };
})(window.Kaguya);
