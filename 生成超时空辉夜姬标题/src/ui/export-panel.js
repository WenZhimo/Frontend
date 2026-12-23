((K) => {
  'use strict';

  const { fileName, svgBlob, pngSize, pngBlob } = K.exporter;
  const selected = (name) => document.querySelector('[name="' + name + '"]:checked').value;
  const isIOS =
    /iP(hone|ad|od)/.test(navigator.userAgent) ||
    (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

  function errorMessage(error) {
    return /。$/.test(error.message) ? error.message : '无法保存图片，请减小宽度后重试。';
  }

  function download(blob, name) {
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    try {
      link.href = url;
      link.download = name;
      link.click();
    } finally {
      // 下载由浏览器异步接手，过早回收会令部分浏览器拿不到文件。
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    }
  }

  function createUsageNotice(el, refreshFoot) {
    const notice = el('usage');
    let dismissed = false;
    let timer;

    function scheduleHide() {
      clearTimeout(timer);
      if (!notice.hidden) timer = setTimeout(hide, 8000);
    }

    function show() {
      if (dismissed) return;
      if (notice.hidden) {
        notice.hidden = false;
        el('note').dataset.off = 1;
        refreshFoot();
      }
      scheduleHide();
    }

    function hide() {
      clearTimeout(timer);
      if (notice.hidden) return;
      // 先让页脚恢复布局，再让原位置的副本淡出。
      const rect = notice.getBoundingClientRect();
      const stage = el('stage').getBoundingClientRect();
      const ghost = notice.cloneNode(true);
      notice.hidden = true;
      refreshFoot();
      ghost.removeAttribute('id');
      ghost.removeAttribute('role');
      ghost.setAttribute('aria-hidden', 'true');
      ghost.inert = true;
      ghost.classList.add('gone');
      Object.assign(ghost.style, {
        left: rect.left - stage.left + 'px',
        top: rect.top - stage.top + 'px',
        width: Math.ceil(rect.width) + 'px',
      });
      ghost.onanimationend = () => ghost.remove();
      el('footbar').after(ghost);
    }

    notice.querySelector('.act').onclick = () => {
      dismissed = true;
      hide();
    };
    notice.onmousedown = (event) => {
      if (event.target.closest('.act')) event.preventDefault();
    };
    notice.onmouseenter = notice.onfocusin = () => clearTimeout(timer);
    notice.onmouseleave = notice.onfocusout = (event) => {
      if (!notice.contains(event.relatedTarget)) scheduleHide();
    };
    return { show, hide };
  }

  function canShare(file) {
    try {
      return !!navigator.canShare && navigator.canShare({ files: [file] });
    } catch {
      return false;
    }
  }

  async function share(file) {
    if (!canShare(file)) return 'fail';
    try {
      await navigator.share({ files: [file] });
      return 'ok';
    } catch (error) {
      // 用户主动取消时保留设置，不自动弹出第二个对话框。
      return error.name === 'AbortError' ? 'cancel' : 'fail';
    }
  }

  function dataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
  }

  // iOS 无法直接分享时，可长按 PNG，或把 SVG 改为 PNG 再保存。
  function createSaveDialog(el, finish) {
    const dialog = el('keep');
    const image = el('keep-img');
    const message = el('keep-msg');
    const shareButton = el('keep-share');
    const pngButton = el('keep-png');
    let pending = null;
    let pressed = false;

    async function open(file, request) {
      const isImage = file.type === 'image/png';
      const sharable = canShare(file);
      if (isImage) {
        image.src = await dataUrl(file);
        image.alt = file.name.replace(/\.png$/, '') + ' 的预览图';
        await image.decode();
      }

      pending = { file, request };
      dialog.dataset.bg = request.bg;
      dialog.dataset.ink = request.ink;
      el('keep-title').textContent = isImage ? '长按图片保存' : '保存 SVG';
      const help = document.createElement('span');
      help.textContent = isImage
        ? '长按图片，选择「存储到照片」。'
        : sharable
          ? '点击「通过分享保存」，再选择「存储到文件」。'
          : '当前浏览器不支持分享 SVG。可以改用 PNG，或在 Safari 中重新打开本地文件。';
      el('keep-how').replaceChildren(help);
      el('keep-mat').hidden = !isImage;
      shareButton.hidden = !sharable;
      pngButton.hidden = isImage;
      message.textContent = '';
      if (!dialog.open) {
        pressed = false;
        dialog.showModal();
      }
      el('keep-body').scrollTop = 0;
    }

    shareButton.onclick = async () => {
      const { file } = pending;
      const result = await share(file);
      if (result === 'ok') {
        dialog.close();
        finish();
      } else if (result === 'fail') {
        message.textContent =
          file.type === 'image/png' ? '无法打开分享面板，请长按图片保存。' : '无法打开分享面板，请改用 PNG。';
      }
    };
    pngButton.onclick = async () => {
      if (pngButton.disabled) return;
      pngButton.disabled = true;
      message.textContent = '';
      const { request } = pending;
      try {
        const blob = await pngBlob(request.artwork, request.pixelWidth);
        if (!dialog.open || pending?.request !== request) return;
        const name = fileName('png', request.artwork.title);
        await open(new File([blob], name, { type: 'image/png' }), request);
      } catch (error) {
        message.textContent = errorMessage(error);
      } finally {
        pngButton.disabled = false;
      }
    };
    el('keep-close').onclick = () => dialog.close();
    dialog.onclose = () => {
      pending = null;
      image.removeAttribute('src');
    };
    // 防止刚触发导出的触摸事件继续落到新弹出的对话框上。
    dialog.addEventListener(
      'pointerdown',
      () => {
        pressed = true;
      },
      true
    );
    dialog.addEventListener(
      'click',
      (event) => {
        if (event.detail && !pressed) {
          event.stopPropagation();
          event.preventDefault();
        } else if (event.target === dialog) {
          dialog.close();
        }
      },
      true
    );
    return { open };
  }

  K.createExportPanel = function createExportPanel({
    el,
    narrow,
    press,
    getDocument,
    editor,
    closeTools,
    refreshFoot,
  }) {
    const panel = el('saver');
    const button = el('export');
    const info = el('info');
    const hint = el('subhint');
    const title = el('jp');
    const subtitle = el('en');
    const usage = createUsageNotice(el, refreshFoot);
    const dialog = createSaveDialog(el, finish);
    let closeTimer;

    function setPhase(phase) {
      panel.dataset.state = phase;
      hint.hidden =
        phase === 'idle' ||
        narrow.matches ||
        editor.editedSub ||
        editor.active === subtitle ||
        subtitle.value !== subtitle.defaultValue ||
        title.value.trim() === title.defaultValue;
      button.setAttribute('aria-expanded', phase === 'open');
      const label = {
        idle: '导出',
        open: '保存 ' + selected('format').toUpperCase(),
        busy: '正在导出',
        done: '已保存',
      };
      button.setAttribute('aria-label', label[phase]);
    }

    function close() {
      const phase = panel.dataset.state;
      if (phase !== 'open' && phase !== 'done') return;
      clearTimeout(closeTimer);
      setPhase('idle');
      if (phase === 'done' && narrow.matches) usage.show();
    }

    function finish() {
      setPhase('done');
      if (!narrow.matches) usage.show();
      closeTimer = setTimeout(close, 1700);
    }

    function updateInfo() {
      const background =
        selected('bg') === 'clear' ? '透明背景' : selected('ink') === '2' ? '黑色背景' : '白色背景';
      delete info.dataset.bad;
      if (selected('format') === 'svg') {
        info.textContent = background + ' · 矢量图，可无损缩放';
      } else {
        const { width, height } = pngSize(getDocument(), Number(selected('size')));
        info.textContent = width + ' × ' + height + ' px · ' + background;
      }
    }

    function onInput({ target }) {
      usage.hide();
      if (target.name === 'ink') {
        const value = target.value === '0' ? 'solid' : 'clear';
        const background = panel.querySelector('[name=bg][value="' + value + '"]');
        background.checked = true;
        background.closest('.seg').style.setProperty('--i', value === 'clear' ? 1 : 0);
      }
      const group = target.closest('.seg');
      if (group) {
        if (panel.dataset.state === 'done') {
          clearTimeout(closeTimer);
          setPhase('open');
        }
        const index = [...group.querySelectorAll('input')].findIndex((input) => input.checked);
        group.style.setProperty('--i', index);
        const format = selected('format');
        el('sheet').dataset.format = format;
        panel.querySelector('.go').textContent = '保存 ' + format.toUpperCase();
      }
      if (panel.dataset.state === 'open') setPhase('open');
    }

    hint.onclick = () => {
      editor.editedSub = true;
      close();
      editor.edit(subtitle, 0, subtitle.value.length);
    };

    async function save() {
      // 捕获点击时的状态，异步转换期间继续编辑也不会改变这次导出的内容。
      const request = {
        artwork: getDocument(),
        pixelWidth: Number(selected('size')),
        bg: selected('bg'),
        ink: selected('ink'),
      };
      const format = selected('format');
      const started = performance.now();
      setPhase('busy');
      try {
        const { artwork, pixelWidth } = request;
        const blob = format === 'svg' ? svgBlob(artwork) : await pngBlob(artwork, pixelWidth);
        const name = fileName(format, artwork.title);
        if (isIOS) {
          const type = format === 'svg' ? 'image/svg+xml' : 'image/png';
          const file = new File([blob], name, { type });
          const result = await share(file);
          if (result === 'ok') return finish();
          if (result === 'cancel') return setPhase('open');
          await dialog.open(file, request);
          return setPhase('idle');
        }
        download(blob, name);
        if (!narrow.matches) usage.show();
        const delay = Math.max(0, 620 - (performance.now() - started));
        await new Promise((resolve) => setTimeout(resolve, delay));
        finish();
      } catch (error) {
        setPhase('open');
        info.textContent = errorMessage(error);
        info.dataset.bad = 1;
      }
    }

    press(button, () => {
      if (panel.dataset.state === 'busy' || button.disabled) return;
      if (panel.dataset.state === 'open') return save();
      clearTimeout(closeTimer);
      usage.hide();
      closeTools();
      setPhase('open');
      editor.place();
    });
    return { close, onInput, updateInfo };
  };
})(window.Kaguya);
