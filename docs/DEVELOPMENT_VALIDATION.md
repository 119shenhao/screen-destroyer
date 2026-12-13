# 长期开发与自动化验证规范（节省 AI 额度）

2026-12-12 所有者批准。适用于 Screen Destroyer 所有后续 H5 开发任务，包括 Phase 0～6、后续新模式、日常功能、缺陷修复、性能优化及发布验收。本文是开发执行分工与验证流程的权威规范，不替代具体玩法及技术架构要求。

## 1. 职责与资源分工

- ChatGPT 工作模式、Codex 或其他开发代理主要负责源码审计、架构设计、代码和自动化测试编写、审查、错误定位、修复及结果验收。
- 优先使用本公开仓库的 GitHub Actions 官方标准 Ubuntu Runner 执行完整类型检查、单元测试、构建、成品检查、真实浏览器回归、专项压力测试及自动化截图/报告。GitHub Runner 的执行是独立计算资源，不调用 AI 模型；代理提交、读取结果及诊断仍可能消耗 AI 额度。不承诺具体节省比例或任何账号的实际额度。
- 遵循原有 Node.js 22、锁文件、Vite、TypeScript erasableSyntaxOnly、Node test runner、Playwright、Chromium 和原生 WebGL2 测试体系；不得引入重复工作流或自建 Runner 仅为完成这些工作。
- 原生 Android/iOS 正式打包、真机触控/音效/硬件 GPU 性能、商店发行及最终体验验收仍依照项目既有边界由所有者或经单独授权的流程完成。软件 WebGL2 不能替代真机。

## 2. 每次代码开发的固定流程

1. 阅读 AGENTS.md、当前任务、相关权威文档及最新实际代码。先检查已有实现、测试脚本、CI 结果及未完成任务，只读取本次必要的文件和日志；避免重复整仓扫描、重复生成长规划或重复实现现有工具。
2. 完成一个有实际价值、可测试、可回退的阶段或合理变更批次；同步新增/更新相关回归测试。不要为每个小编辑触发一次完整 CI，也不要把全部 Phase 0～6 合并为一个未经验证的巨型提交。
3. 提交前做快速检查：审阅 diff、路径、冲突、敏感信息、配置和类型；若有可用 Node 22 环境，运行 npm run typecheck 及针对受影响模块的测试。只有确实需要诊断、无法使用 CI、或能明显减少失败往返时，在代理工作环境运行完整 npm run check:precommit 或特定浏览器场景。若无法执行快速检查，明确记录并交由 CI 验证。此条调整原来默认在代理环境重复完整 precommit 的执行位置，不删除任何验证内容。
4. 提交可追踪候选检查点，使用既有 GitHub Actions 验证 exact commit SHA。每次预览门禁必须包含 npm run test:release（先 typecheck）、npm run build（含成品安全检查）、实际生产浏览器分级验证；阶段及正式发布必须执行第6节完整门禁。不得把尚未通过 CI 的候选提交描述为已验收。
5. 优先读取 Actions 的运行状态、作业/步骤结论及结构化摘要；只有失败或证据不足时读取相关错误段、必要 artifact、截图及性能数据。不高频轮询，不反复读取全部成功日志，不重复执行同一 SHA 已经通过且证据仍有效的完整检查。必要时用工作环境支持的有限等待或后续恢复机制；没有等待能力则如实记录 pending 与恢复点，不假装任务已完成。
6. CI 失败时先区分实际代码缺陷、测试缺陷、环境故障或并发取消。针对根因修复并验证新 SHA；禁止删减测试、跳过类型/资产检查、降画质或修改玩法以蒙混通过。非代码的环境故障可以重试同一 SHA。不能使用其他提交的绿色状态代替当前提交。
7. 验收通过后核实实际工作流结论、需要的预览及 exact-commit 线上标记。记录阶段、提交、工作流链接、测试项目/结果、未验证项、性能对照和下一步，再继续下一已授权阶段。不得在必要验收仍 pending、失败、取消或缺少证据时宣称通过或进入依赖该阶段的后续开发。
8. 如果额度、会话或权限限制中断，留下可恢复 Git 检查点及 docs/TASKS.md 进度；恢复时先读取记录、实际 HEAD 与最新 CI 结果，继续尚未完成的工作。不得承诺代理会在会话结束后自行继续运行。

## 3. 现行自动化入口与 Phase 0 缺口

- .github/workflows/pages.yml：main 推送及手动触发，在标准 Ubuntu 24.04 Runner 使用 Node 22 安装依赖，执行 release tests、build、真实生产 Chromium WebGL2 回归，保存 production-game-results，成功后发布 dist/ 并核对线上 exact commit。沿用现有并发控制及安全门禁。
- package.json：npm run typecheck；npm run test:release；npm run build；npm run check:precommit 是 release tests 与 build 的统一入口。CI 已分别运行前两项完整门禁，不必再重复运行 check:precommit。
- scripts/native-game-regression.mjs：生产预览 4173 的真实游戏回归。
- scripts/infestation-browser.mjs：DEV 4174 环境专项刷虫、虫潮、贯穿、100/150/200 活虫压力测试；已导入 scripts/escape-browser.mjs 的逃生检查。
- **历史 Phase 0 缺口（已接入，现按第6节分级执行）**：原 pages.yml 尚未自动执行独立 infestation-browser 专项入口（escape 检查由其调用）。Phase 0 应优先复用上述脚本，把需要的 DEV 专项回归、压力结果及报告归入现有 Actions 验证流程，确保使用隔离 DEV 服务、同一已安装 Playwright、结果 artifact、服务清理、合理超时和明确失败门禁；不在生产暴露 DEV 调试功能。必要时将专项用例配置为相关阶段必跑；不要重复运行已由 infestation-browser 调用的 escape 检查。实际命令及工作流改动须经过测试后记录，不得提前声称已接入。
- 自动化截图、性能及日志应由测试脚本直接产出，按需保存报告；不默认让 AI 手工逐帧操作、读取大量图片或通过重复浏览器交互完成同一批测试。需要人工观感/手感评审时仍保留对应证据。

## 4. 质量与阶段授权不变

- 现有游戏画面、武器外观、界面、操作手感、音效、粒子、虫群规模和已确认规则必须保持；性能优化不等于画质降级。
- 每阶段独立完成代码、测试、构建、实际技术验收、Git 检查点及文档更新。Phase 0～6 技术验收通过后自动推进；Phase 6 后完成首发专项验收，等待所有者试玩及正式发行批准；Phase 7 未授权。
- 正式发布及阶段验收门禁、测试内容、精确 SHA 验证、原生/真机未验收项及敏感资源保护继续有效；日常预览执行第6节分级策略。若现有 CI 能力不足，明确补齐而非绕过。
- 本规范不调整 ChatGPT 订阅、GitHub 计费政策或仓库可见性，不保证某个任务能在单个额度窗口内完成。
- 当所有者发起 Phase 6C 时，沿用上述 CI-first 规范，按 [ARCHITECTURE_V2.md 的 Phase 6C](ARCHITECTURE_V2.md#phase-6c--物种与生态能力扩展) 连续完成子阶段及十九物种首发专项，逐阶段精确 SHA 验收、提交检查点，完成后停止；不授权 Phase 7。仅文档提交不代表功能或发布验收。
- Phase 6D 使用相同 CI-first 规范，阶段范围、测试与停止条件见 [ARCHITECTURE_V2.md](ARCHITECTURE_V2.md#phase-6d--四种生物与群体生态扩展)；仅在所有者发起相应开发任务后实施。所有质量门禁不变。

- Phase 6E adds a first-release gate after verified 6D, only upon explicit owner initiation. Follow CI-first for H5, separate native compile/test gates and actual hardware/subjective acceptance; record three repository SHAs and protocol compatibility. Ubuntu/browser success cannot establish native compilation or physical feedback. See [ARCHITECTURE_V2.md](ARCHITECTURE_V2.md#phase-6e--跨平台触觉反馈引擎). No automatic Phase 7 or store submission.

## 5. iOS 游戏触控防回归（长期强制）

2026-12-13 所有者确认放大镜修复已实际试玩验收通过。以下契约适用于现有与未来所有武器及游戏模式的直接触控区域；不得因重构重新引入系统放大镜。

- H5 统一输入层负责游戏画布 `#screen` 的默认触摸行为隔离：保留非 passive 的 touchstart/touchmove 及对可取消事件的 preventDefault，配合画布限定的 touch-action、文字选中、系统长按菜单和原生手势抑制。保留已有 Pointer Events 攻击事件与音频解锁，不重复触发攻击；不可只在单个武器内补丁式处理。具体实现以现有已验收代码为基线。
- 限定在游戏触控区域，禁止全页面粗暴拦截、破坏工具栏原生横向滑动、设置/文本输入/其他正常 UI；保留快速连续点击、双击、持续按住、拖动攻击、松手与取消时的正常结算和手感。不得仅以禁用整个 WKWebView 文本交互代替 H5 契约，也不因此要求改动原生工程。
- 对涉及输入、武器交互、DOM/CSS、布局、触控区域或原生桥接且可能影响该契约的变更，保留并运行既有生产浏览器触控回归，验证默认行为取消、连续点击、按住/拖动/释放及工具栏可用性；如改变输入行为须新增针对性回归。沿用 CI-first、完整 release tests/build、真实生产浏览器及 exact-SHA 门禁，不删减原测试。
- Chromium 自动化不能证明 iOS 原生放大镜实际消失。上述相关变更后，须安排 iPhone 真机复测双击、长按、连击、连续攻击/拖动以及工具栏正常操作；覆盖实际发布所涉及的 Safari/WKWebView 环境，分别如实记录设备、系统、环境、版本与结论（未知信息不推定）。未复测或未覆盖的环境不得虚报通过，正式发布验收遵守已有门禁。
- 原修复技术证据：e30194fd8476dddb8cbdf2504b0a2349d5c6b86f，[GitHub Actions 49052172575](https://github.com/119shenhao/screen-destroyer/actions/runs/49052172575) 成功。2026-12-13 所有者确认实际试玩放大镜问题已消失、验收通过；此次确认未提供具体测试环境及逐项记录，不推定 Safari/WKWebView 均分别验证，也不替代 Phase 6E 触觉或其他独立真机验收。

## 贯穿洞与主动扩洞技术验收

需求基线 5ea7660。A 代码 3f964457e6af5769971fa52b4bdf3a032e4730e6 的首轮流水线被并发文档提交取消，未计为通过。以下两次实际验收均完成 Node 22 类型检查、release tests、构建及成品检查、生产 Chromium WebGL2、刷虫与逃生专项、部署和线上精确 SHA 与资源检查。

| 阶段 | 实际验收 SHA | Actions | 测试 |
| --- | --- | --- | --- |
| A | 4caa912b9580ab014f9a3f6a2b70bdd46cc16953 | [49055220031](https://github.com/119shenhao/screen-destroyer/actions/runs/49055220031) | 335 通过 |
| B 综合 | 5b80fc8aa2e375f77c1f0d351b3c07730c4d2b9a | [49056475444](https://github.com/119shenhao/screen-destroyer/actions/runs/49056475444) | 339 通过 |

| 活虫 | A FPS | B FPS | A P95 ms | B P95 ms |
| --- | ---: | ---: | ---: | ---: |
| 100 | 11.75 | 12.87 | 216.7 | 183.3 |
| 150 | 4.38 | 5.28 | 333.3 | 383.3 |
| 200 | 4.24 | 5.23 | 333.3 | 300.0 |

三档均达到活虫目标并覆盖并发特效，未报告 GL 错误或上下文丢失。SwiftShader 单次结果存在波动，150 只 P95 上升 50 ms。压力门禁验证运行稳定性，不能据此判断手机流畅度。保留原有渲染质量与虫量。

- A 的开关、概率曲线、半径 5.5 及持续工具各自 0.5 秒窗口见 src/hole-assist.ts。额外本地 Chromium 实测开局等待超过 20 秒后锤击，查询四层均缺失，随后观察到该洞由二级升到三级。
- B 的五级宽度、分档权重、随机时长、并发与封顶、挤压动作和碎屑声效见 src/infestation-config.ts。中值模拟在 20、45、75、115 秒逐级完成。局部试切若会越级或合并则暂缓，保留已移除材质。自动化覆盖显露与遮挡命中、死亡、并洞、玩家跨级、永久封顶与 NEW、完整清场。专项浏览器独立页面仅缩短首次等待，记录 growth-struggle.png、growth-emerged.png 和同身份钻出。保留 23 物种、11 工具、触觉、虫潮、繁殖、逃生、清场、60 秒混合生态及重开回归。
- 试玩待验包括实际手机和 iPad 帧耗时、扩洞可见度与节奏、声音及触觉，iPhone Safari 和 WKWebView 的长按、双击、连续攻击、拖动和工具栏滑动。本轮不代替原生编译与硬件验收。需要回退 B 时以 A 验收提交为对照，保留后续独立变更。

## 6. 分级预览验证

2026-12-13 所有者批准，以缩短日常手机试玩迭代时间。本节优先于旧文档中每次预览均完整压力测试的描述，不降低正式发行和已授权阶段的验收要求。

| 级别 | 自动判定 | 浏览器门禁 | 目标构建耗时（非实测保证） |
| --- | --- | --- | --- |
| light | 已列入白名单的图标、翻译、纯武器按钮重排、普通文档 | 真实生产 WebGL2 启动、默认武器、图标解码、触控防回归、实际开火、NEW、菜单可用性 | 约 30–90 秒 |
| normal | 界面布局、独立武器美术、独立音频、触觉配置及明确列入白名单的模块 | 完整生产浏览器回归 | 约 2–3 分钟 |
| full（风险建议） | 共享主入口、武器伤害、材质、虫群、生态、渲染核心、依赖、工作流/测试变更、未知范围、手动触发 | 日常仅完整生产浏览器；另经所有者明确授权后方可执行 DEV 刷虫/逃生/生态/100、150、200 压力及混合长测 | 经授权完整验证约 5–7 分钟 |

- 所有级别运行全量 release 单测（含类型）、build、成品安全检查、实际生产 Chromium WebGL2 检查、部署和线上 exact-SHA/资源检查。只缩短不相关的浏览器专项，不删除任何测试。纯重排仅指 HTML 内完整按钮不变；默认武器已独立为 src/default-weapon.json，单改此配置可走 light（仅允许免费攻击武器 SMG/HAMMER，release 单测验证）。修改共享 main.ts 或验证脚本仍 full。一般 CSS 走 normal，不猜测为纯视觉。
- scripts/validation-tier.mjs 为自动分类唯一事实源；与当前实际 Pages build-commit 对比累计 diff，校验祖先关系，覆盖之前取消、未部署的改动。无法读取/验证基线、同 SHA 重跑或未知路径默认 full。任何混合改动取最高级别。风险分类与执行授权独立；workflow_dispatch、测试或分类器自身修改仍建议 full，但不自动授权重度任务。
- 正式发行、RC 及阶段独立技术验收必须在确切 SHA 上取得 full 全绿；如需要完整验收，先向所有者说明原因、范围、预计耗时及候选 SHA，并暂停所有依赖该门禁的验收/后续阶段；仅在其明确允许后，使用现有 Pages workflow 的新手动运行并显式勾选 approve_heavy_validation。未获许可不得执行。预览成功不等于正式发行通过。不得将失败的 full 改为轻量来绕过。真机触控、触觉和正式上架授权不变。任务如有额外专项要求继续执行。
- 每次 Actions 摘要记录 tier、基线、理由；报告和线上 SHA 仍需实际核实。CI 策略变更只建议 full；未经明确许可仍跳过重度专项。各级耗时以后以实际记录为准。

开发预览构建隔离：默认 npm run build 产出正式 H5，验证成品无 developer-panel 及其按钮标识；现有生产浏览器先测试此正式成品。Pages 部署之前另外运行 npm run build:preview（developer-preview 模式），执行浏览器及模拟 iOS/Android 原生桥的专属解锁、重置、模拟广告与回调隔离门禁，验证预览不调用真实原生支付/广告接口，正式成品仍使用真实原生桥并无面板，发布该预览而非正式移动端资产。Vite dev 同样具备面板。正式原生只能从验证过的源码执行默认 build，不得打包 Pages 预览产物。两种构建均执行 typecheck 和成品检查；分级不降低已有 release tests 或专项门禁。

### 所有者明确授权门禁（2026-12-13，优先于此前自动 full 的描述）

- 日常 push 预览一律禁止运行重度浏览器专项（含 100/150/200 活虫、混合生态长测、独立性能压力/基准）。保留完整 release 单测、类型、构建、成品检查、真实生产浏览器与开发预览专项、部署及线上 SHA 检查；full 风险的日常预览最多执行 normal 浏览器门禁。普通小规模功能回归不等于重度压力测试。
- 自动判定或人工发现需要重度验证时，AI/Codex/开发人员必须先暂停该重度任务，向所有者请求明确许可并说明原因、测试范围、预计耗时及当前候选；未回复、含糊回应、一般开发授权、以前的许可或手动运行本身均不算许可。许可仅限本次任务及候选 SHA；代码改变、重试或新增重度任务应重新征求许可。禁止代理在本地、CI 或其他执行环境绕过此约束。
- CI 硬门禁：Pages 和独立 native-engine benchmark 的重度部分只允许新 workflow_dispatch 且 approve_heavy_validation 为 true，默认 false；自动 push、无勾选手动运行和旧运行的 rerun 均不能启动重度验证。CI 只能记录需要授权，不能代替代理向所有者询问；代理不得未经许可勾选该选项。日常预览可在其他门禁通过后部署，但不得称为完整验收；正式发行、阶段验收及其依赖步骤仍需 exact-SHA 的授权完整验证成功。不删除任何已有压力测试，不降低玩法、画质或虫量。
