# 项目结构与发布边界

- docs/：内部需求、讨论、设计与记录。
- src/：TypeScript、样式及游戏实现。按实际需要细分 core、engine、gameplay、effects、input、audio、ui 等模块。
- public/：仅供游戏发布的静态资源。Vite 会原样复制此目录，不得混入内部资料。
- scripts/：构建安全检查与测试；后续工具独立组织。
- dist/：自动生成的成品目录。main 不提交该目录。
- preview-publish（目标分支）：只包含通过检查的 dist/ 与必要部署配置，不复制 main 的源码和文档。

本地及 AI 执行 npm run build（类型检查、Vite 构建、成品检查）。正式移动端发布由用户电脑独立构建。相对资源路径、关闭 sourcemap；仍需验证原生壳离线兼容性。

目标 Cloudflare 设置：监听 preview-publish，Build command 留空，Deploy command 为 npx wrangler deploy，静态资源目录为 ./dist。此方式仍可能消耗 Workers Builds 部署准备时间。切换前须生成并验收实际成品；切换后验证内部路径不可访问、资源可运行，并配置真正访问控制。不要将 noindex 当作权限保护。

安全检查为文件类型和部分内容标记的防御措施，不保证识别全部秘密或嵌入内容；需要人工或自动代码审查配合。浏览器仍可读取编译后的 JS。
