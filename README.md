# Screen Destroyer · 屏幕破坏者

移动端 H5 屏幕破坏游戏。TypeScript + Vite + 原生 WebGL2；Node.js 22 只用于构建。

正式版与以后日常开发：`main`。正式地址：https://119shenhao.github.io/screen-destroyer/

历史备份：`canvas-legacy` 完整保留切换前 Canvas 混合渲染正式版；`webgl2-engine-rebuild` 保留已验收的重构开发快照；`webgl2-experiment` 保留早期实验。不再从这些分支构建日常正式发布。旧 /native-engine/ 和 /webgl2/ 链接跳转到正式首页。

本地开发：安装依赖后执行 npm run dev；发布验证执行 npm run test:release 和 npm run build。可选实验室：npm run build:lab。仅通过完整单测、构建和实际游戏浏览器验收的 main dist 才发布 Pages。
