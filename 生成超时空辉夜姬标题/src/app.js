((K) => {
  'use strict';

  // 页面入口只编排数据流和跨组件事件，各组件管理自己的临时交互状态。
  const el = (id) => document.getElementById(id);
  const narrow = matchMedia(K.config.narrowScreen);
  let currentDocument;

  const editor = K.createEditor({ el, narrow, repaint, closeMenus });
  const notices = K.createNotices({ el, repaint });
  const toolbar = K.createToolbar({ el, editor, closeExport: () => panel.close() });
  const panel = K.createExportPanel({
    el,
    narrow,
    editor,
    press: toolbar.press,
    closeTools: toolbar.close,
    refreshFoot: editor.refreshFoot,
    getDocument: () => currentDocument,
  });
  K.bindDialogs({ el, editor });

  function repaint() {
    const input = editor.read();
    const settings = toolbar.read();
    const showWave = notices.update(input);
    const result = K.renderer.render({ ...input, ...settings, showWave });
    const { svg, width, height } = result;
    // 保存只持有生成时的矢量图，不依赖有光标、提示线的预览 DOM。
    currentDocument = { svg, width, height, title: input.title };
    el('stage').dataset.ink = settings.ink;
    editor.display(result);
    panel.updateInfo();
  }

  function closeMenus() {
    toolbar.close();
    panel.close();
  }
  document.addEventListener('pointerdown', (event) => {
    if (!event.target.closest('.tool,#saver,#subhint')) closeMenus();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !document.querySelector('dialog[open]')) closeMenus();
  });
  document.addEventListener('input', (event) => {
    panel.onInput(event);
    repaint();
    toolbar.updateSliders();
  });

  const observer = new ResizeObserver(() => {
    editor.refreshFoot();
    editor.place();
  });
  for (const id of ['stage', 'view', 'footbar']) observer.observe(el(id));

  const name = el('name');
  name.setAttribute('aria-label', '超时空辉夜姬！标题生成器');
  name.innerHTML = K.renderer.wordmark(name.textContent);
  repaint();
  toolbar.updateSliders();
  if (matchMedia('(hover:hover) and (pointer:fine)').matches) editor.edit(el('jp'));
})(window.Kaguya);
