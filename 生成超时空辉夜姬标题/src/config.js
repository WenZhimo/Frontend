// 仅开放一个应用命名空间。各文件用闭包隔离内部状态。
window.Kaguya = {
  assets: {},
  config: Object.freeze({
    narrowScreen: '(max-width: 700px)', // 与 styles/responsive.css 的断点保持一致
    slant: 0.28,
    resizeDuration: 240,
  }),
};
