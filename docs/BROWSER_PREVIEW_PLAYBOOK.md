# 可复用经验：AI 通过 GitHub Actions 查看真实网页截图

验证日期：2026-12-08。适用范围：H5 游戏、普通网站、论坛等可在浏览器打开的项目。目标：用户只通过聊天即可让 AI 修改代码、验证部署、查看实际画面并迭代，无须用户开电脑或手动上传截图。

## 已实测成功的流程

1. AI 修改代码并提交；GitHub Actions 执行项目原有测试及构建，验证通过后部署到 GitHub Pages（其他项目可保留各自的部署平台）。
2. 独立 browser-preview job 在部署完成后运行，使用 Ubuntu 24.04、Node.js 22、Playwright 1.58.2 和 Chromium。以手机视口 390×844、DPR 1、触摸及移动模式访问实际发布 URL。
3. 检查 HTTP 状态、页面就绪标记、JavaScript 异常、失败请求及资源 HTTP 错误；WebGL 项目额外检查上下文及实际像素读回。GPU 不可用时可使用 ANGLE/SwiftShader 软件渲染。
4. Playwright 生成 PNG；将 PNG Base64 分成 2400 字符的 PREVIEW_PNG_CHUNK 行，使用明确的 BEGIN/END 边界写入 job 日志，另外写入结构化 PREVIEW_REPORT。AI 读取同一次 job 的日志，按顺序拼接并解码为图像，再通过视觉能力查看真实画面，不是根据代码猜测。检查边界、数据完整性和对应 commit/run；避免把脚本回显误当图片数据。
5. PNG 与 report.json 另外通过 Actions Artifacts 保存，当前保留 7 天；不把截图、录屏、dist 或 node_modules 提交到 Git 分支。Artifacts 与日志是独立存储，日志保留期独立配置，可能受平台存储、日志大小及计费政策约束，并非无限免费。
6. AI 根据真实截图和测试报告修改代码，再重复流程。截图只是单帧；需要动画、交互或性能时，另设计测试和验收。

## 经验与优化

- 第一次运行 47966869722：构建和 Pages 部署成功，浏览器安装失败，原因是 ubuntu-latest 已指向 Ubuntu 26.04，而 Playwright 1.58.2 不支持该系统。修复：只将 browser-preview job 固定到 ubuntu-24.04，避免 latest 自动升级导致环境不兼容。
- 其他项目优先探测 Runner 预装 Google Chrome；如果兼容，可以使用 Playwright 驱动预装浏览器、减少安装开销；缺少浏览器时再安装匹配的 Chromium。该优化在本项目尚未复测，不能替代已通过的方案。
- 根据项目选择是否每次提交都截图；不要为文档变更或无关后端变更重复执行重型截图任务。保留必要的部署与测试门禁；浏览器测试应使用与本次构建匹配的发布版本（当前原型尚无严格的发布版本标记比对）。
- 对大型图片或多帧场景，可限制尺寸/张数、分段并验证完整性，避免日志过大；优先探索直接读取 artifact 的方式，但此项目已实际验证的是日志 Base64 回传，不是直接读取 ZIP 图像。
- 公开仓库的运行日志与产物可能公开：只在无敏感信息的页面截图；不得写入密钥、个人资料、私有页面或会话令牌。私有项目需保持权限边界；不要为了截图将私有仓库公开。
- 使用 SwiftShader 只能验证浏览器渲染功能，不能代表真实手机 GPU 性能或 iOS Safari 兼容性。真机性能、正式游戏交互、动画和录屏仍需独立验证。

## 实际验收证据

- 成功运行：https://github.com/119shenhao/screen-destroyer/actions/runs/47967019547
- 成功 commit：bb68f3555bc9b080c6426fac9a5ee0a00ed77376；浏览器 job：147143615587；artifact：16124444994。
- 实现配置：.github/workflows/pages.yml 的 browser-preview job。
- 验收：HTTP 200，390×844，页面显示 Deployment ready · WebGL 2 available，红色 WebGL 像素读回 [255,0,0,255]，errors=[]；PNG 日志 10 段共 23120 字符，已实际还原并查看。画面为深色背景、居中 Development build 标题和兼容性提示。截图与报告压缩后 14624 字节。
- 本次仅验证开发测试页，尚无正式游戏画面。此流程可作为后续项目的通用起点，而非所有项目必须完全照搬的配置。

## 2026-12-10 当前正式流程

main 上的 WebGL2 正式发布改为 build job 内先运行实际游戏浏览器回归并保留截图/报告，只有通过才能部署；verify-live job 检查线上 exact commit 标记和游戏资源。可选的 engine-lab 基准独立手动执行，旧 Canvas 及试验分支不再参与 Pages 构建。上文早期 browser-preview job 属历史验证经验。
