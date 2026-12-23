// 输入只使用排版器的导出结果，不读取页面控件或带编辑标记的预览。
((K) => {
  'use strict';

  const MAX_SIDE = 30000;
  const MAX_PIXELS = 120000000;
  const SAVE_ERROR = '无法保存图片，请减小宽度后重试。';

  function fileName(format, title) {
    return title.trim().replace(/[\\/:*?"<>|]/g, '_') + '.' + format;
  }

  function svgBlob({ svg }) {
    return new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  }

  // 预览面板与实际输出使用同一个取整规则。
  function pngSize({ width, height }, pixelWidth) {
    return { width: pixelWidth, height: Math.round((pixelWidth * height) / width) };
  }

  async function pngBlob(artwork, pixelWidth) {
    const { width, height } = pngSize(artwork, pixelWidth);
    // 在分配画布前检查尺寸，避免特别窄的字形在大尺寸下消耗过多内存。
    if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) {
      throw new Error('图片尺寸无效，请检查标题和输出宽度。');
    }
    if (Math.max(width, height) > MAX_SIDE || width * height > MAX_PIXELS) {
      throw new Error('图片过高，请选择较小的宽度或改用 SVG。');
    }

    const image = new Image();
    const canvas = document.createElement('canvas');
    const url = URL.createObjectURL(svgBlob(artwork));
    try {
      image.src = url;
      await image.decode();
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d');
      if (!context) throw new Error(SAVE_ERROR);
      context.drawImage(image, 0, 0, width, height);
      // 等到编码结束再释放画布。
      return await new Promise((resolve, reject) => {
        canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error(SAVE_ERROR))), 'image/png');
      });
    } finally {
      URL.revokeObjectURL(url);
      canvas.width = 0;
      canvas.height = 0;
    }
  }

  K.exporter = { fileName, svgBlob, pngSize, pngBlob };
})(window.Kaguya);
