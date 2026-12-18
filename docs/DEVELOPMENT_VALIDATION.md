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

- 2026-12-18 所有者要求所有游戏 DOM（含动态商城、反馈及其他弹窗、底栏）也禁止系统双击放大镜、选中和长按菜单。参照 CLS 的 sh_touch_magnifier.js，独立统一 DOM guard，仅对邻近的第二次快速触摸取消默认行为并在有效结束时补发一次正常按钮点击；首次触摸和普通滑动保持原生，第二触摸若变为拖动则补偿横/纵向滚动而不点击。原生表单控件、可编辑文本、#screen 独立输入路径保持例外。新增 DOM 快速双击、点击防重、拖动、取消及输入框回归；按第6节执行 L1，浏览器和真机验证须遵循授权。

- H5 统一输入层负责游戏画布 `#screen` 的默认触摸行为隔离：保留非 passive 的 touchstart/touchmove 及对可取消事件的 preventDefault，配合画布限定的 touch-action、文字选中、系统长按菜单和原生手势抑制。保留已有 Pointer Events 攻击事件与音频解锁，不重复触发攻击；不可只在单个武器内补丁式处理。具体实现以现有已验收代码为基线。
- 区分游戏画布和 DOM 的默认手势拦截，禁止全页面无条件拦截、破坏工具栏原生横向滑动、设置/文本输入/其他正常 UI；保留快速连续点击、双击、持续按住、拖动攻击、松手与取消时的正常结算和手感。不得仅以禁用整个 WKWebView 文本交互代替 H5 契约，也不因此要求改动原生工程。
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

2026-12-13 所有者最终批准。本节优先于本文件、其他文档及历史记录中任何要求自动执行浏览器验证的旧描述。默认固定 L1，不允许按风险自动提升。

| 级别 | 验证范围 | 授权 |
| --- | --- | --- |
| L1 | 项目依赖、全量 release 单测（含 TypeScript 类型检查）、正式与开发预览构建、静态成品安全检查、Pages 预览部署、HTTP 线上 exact-SHA 与资源校验。不安装 Playwright、Chromium 或浏览器系统依赖，不启动虚拟浏览器/GPU 探测，不执行浏览器交互、截图或压力测试。 | 默认自动运行 |
| L2 | L1 全部内容 + 安装并启动 Chromium，执行真实生产 smoke（启动、默认武器、图标、触控、开火、NEW、菜单及现有轻量检查）及开发预览 smoke（面板、解锁、重置、模拟奖励）。只做轻度关键功能检查，不执行完整逐武器回归、模拟原生双平台扩展或大规模虫群。 | 必须事先明确授权 |
| L3 | L1 全部内容 + 完整生产浏览器回归、完整开发预览及 iOS/Android 模拟桥回归、DEV 刷虫、逃生、生态、100/150/200 活虫压力及混合长测。保留原有完整覆盖。 | 必须事先明确授权 |

- 日常 push、默认手动触发、未明确勾选授权的手动触发及旧运行 rerun 一律执行 L1；绝不自动安装或启动浏览器。已知风险不改变执行等级。
- scripts/validation-tier.mjs 继续根据与线上基线累计差异给出 L1/L2/L3 风险建议（原内部 light/normal/full 对应）。未知范围、共享核心、测试/CI 变更仍可建议 L3，但不授权执行。发现需要 L2 或 L3 时，AI/Codex/开发人员必须先停下该验证任务，说明等级、原因、具体范围、预计耗时及候选 SHA，向所有者申请并等待明确许可。L2 授权不能执行 L3；一次授权仅适用于该任务、等级及候选 SHA，不自动续用、重跑或升级；不以一般开发授权或沉默代替。适用于本地和 CI。
- Pages CI 硬门禁：只有新的 workflow_dispatch 且明确选择 validation_level=L2 或 L3、owner_approved=true，才允许浏览器安装与运行；完整回归和虫群专项仅 L3 可执行。独立 native-engine benchmark 同样须另获重度授权，并使用其默认关闭的 approve_heavy_validation。工作流摘要记录风险建议及实际执行等级；代理必须先询问，CI 不能代替对话授权。
- L1 成功可部署日常 Pages 试玩预览，但不代表游戏已实际运行验证；不得据此宣称 L2/L3、正式发行或独立阶段技术验收通过。正式发行、RC、阶段验收及依赖步骤仍必须获得所有者许可并在确切 SHA 上 L3 全绿；不得以降低级别规避失败。真机触控、触觉及上架授权不变。各级耗时以实际 CI 记录为准。
- 正式 npm run build 与 npm run build:preview 始终分别执行类型和静态产物检查；前者必须排除开发者面板，后者才是 Pages 发布产物。L2/L3 才验证实际浏览器交互；L3 完整验证模拟原生桥隔离。正式原生不得使用 Pages 开发预览资产。不删减测试、玩法、画质、粒子或虫量。


### 6.1 双构建的目的与环境识别（2026-12-17 所有者确认）

- 同一个 main 源码、同一个候选 SHA，使用 `package.json` 的两条构建命令产生不同成品，不是两套源代码、两个 Git 分支或两套运行服务器。
- `npm run build`：Vite 默认 production 模式，正式发行成品必须排除开发者面板及其测试入口；执行类型检查、资源和成品安全检查，包括 `scripts/check-developer-artifact.mjs`。用于正式原生包内置 H5 的构建依据，日常 CI 中构建仅用于验证，不等于正式发行或上架。
- `npm run build:preview`：使用 `vite build --mode developer-preview`，包含开发者面板及受限测试功能，并执行对应的类型与成品检查；通过门禁后仅该预览 dist/ 发布到 GitHub Pages，供开发试玩。
- 开发者模式判断统一由 `src/build-mode.ts` 提供：`isDeveloperBuild()` 公共函数与供构建期静态裁剪使用的 `__SD_DEVELOPER_BUILD__` 字面量共享 `vite.config.ts` 的唯一判断（与 Vite DEV 或 MODE 为 developer-preview 的原语义一致）。本地 `npm run dev` 也是开发者模式；访问 URL、IP、设备、原生壳或成品存放位置不决定开发者模式。把同一已编译成品复制到其他位置不会改变其模式。正式构建应从源码重新执行正式命令，不能把 Pages 预览成品直接作为正式包。
- L1 对同一候选 SHA 分别执行两个构建，是为了同时防止正式构建回归、开发者功能泄漏进正式包，以及预览构建回归；不是重复发布。两者任一失败均不得绕过门禁发布。保留既有 release 单测、资源安全检查及 Pages exact-SHA 校验，L2/L3 与正式发行仍按原授权规则执行。


## 7. main 单主分支开发与发行规范（2026-12-16 所有者批准，长期强制）

适用于 H5、iOS、Android 三个工程。与旧的日常分支管理描述冲突时，以本节为准，其他质量与授权门禁不变。

1. main 是唯一常规开发和集成分支。普通功能、缺陷、UI、内购、广告等均从最新 main 开始，快速检查后以小批量、可回退提交直接更新 main；不另建日常开发、功能、预发或发行分支，不要求重复 PR/合并。CI 失败应修复或安全回退，不绕过门禁。
2. 仅重大引擎/架构重构可能连续多天不可运行，或需并行试验不同技术方案时，说明原因并获得所有者明确同意后方可使用短期分支。保留既有历史及备份分支；未经明确授权不得删除分支、改写历史。
3. Git 分支与运行环境独立。GitHub Pages 是通过验证的日常试玩预览，局域网是本地开发，原生测试壳可按既有安全入口规则选择内置、Pages 或局域网 H5。苹果真实交易环境由 StoreKit/验单结果决定，沙盒与正式交易标明环境、共用一个钱包；开发使用官方测试广告，正式使用获准商业广告，不以自造模拟成功替代真实支付/广告流程。正式安装包仍使用经验证的内置生产 H5，不能使用远程预览资源。
4. 保持 CI-first、精确 SHA 和原生编译门禁。main 日常 H5 提交默认只执行 L1，通过后自动发布 Pages 并核对线上版本；L2/L3 必须依第6节事先获准。不能将 CI 成功等同于真机验收。失败不得发布失败产物。
5. 正式发行须完成既有完整验证、真机验收与所有者批准；记录 H5/iOS/Android 实际发行涉及的精确 SHA、内置或子模块 H5 版本、App 版本及 build，并用不可移动的 Git Tag 固定相应发行快照。main 可继续开发，无需长期发行分支。App Store / Google Play 提交仍需单独明确授权，不自动上架。

## 正式存档 V1 与唯一钱包（2026-12-17，优先于旧规则）

仅用 main 开发和发布。每个安装实例或独立 Web 同源作用域只有一个钱包，所有货币由 H5 统一管理。禁止按开发、生产、测试、加载地址或业务另建钱包，原生不得维护独立余额。支付环境随交易记录，保留验单、奖励核验、幂等与恢复购买。三端共用同一业务结构，底层独立，原生存储只读写通用不透明数据，禁止解释业务字段或新增业务专用接口。新业务原则上只改 H5。

正式起点为 schemaVersion=1。上线前测试档不导入。从 V1 起永久兼容全部已发布结构，逐版迁移并验证资产和权益，保留未知字段。读写异常、迁移失败或未来版本不得清空、覆盖或重新初始化。iOS 最低 15.0，未经所有者确认不得提高。详见 docs/SAVE.md。

## 8. 已授权 L3 的间接自动启动（2026-12-17，所有者确认长期强制）

GitHub连接器无直接workflow_dispatch并不意味着必须由所有者手动启动。复用已验证的一次性dispatch流程：[历史50017759811](https://github.com/119shenhao/screen-destroyer/actions/runs/50017759811) 与 [腐蚀50042257364](https://github.com/119shenhao/screen-destroyer/actions/runs/50042257364)，后者实际触发 [L3 50042445412](https://github.com/119shenhao/screen-destroyer/actions/runs/50042445412)。参照 `.github/workflows/acid-l3-one-shot-20261217.yml`，经本次明确授权后创建单次helper，绑定仓库、owner、main、前置SHA、精确提交消息、路径及run_attempt=1，权限仅contents:read/actions:write。轮询本次候选精确SHA的默认push L1，失败/取消/main改变即停止；L1成功且main仍是该SHA时通过 `gh workflow run pages.yml --ref main -f validation_level=L3 -f owner_approved=true` 发出真正的新workflow_dispatch。随后核查实际L3 run ID、SHA、结果，而非把dispatch成功视为L3成功。L1默认及原workflow授权门禁不变；绝不自动升级、长期触发或复用旧授权，不能通过rerun规避。不得为了文档/无授权变更触发L3。无直接API时优先该已验证方式，除非实际失败才解释阻碍或请求人工操作。
