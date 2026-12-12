# 项目结构与发布边界

## 2026-12-10 当前架构（优先于下方历史记录）

main 已采用单 WebGL2 场景上下文，源自已验收重构提交 83071c9ee669a7080661a360c16346a7b7563bd9。历史 Canvas 混合版完整保留于 canvas-legacy（621a59f19ebe53624ccee89644e25c1eb6f2325d），重构和旧实验分支保留为历史参考。后续正式代码直接在 main 开发，Pages 只构建一次 main，通过 release 单测、Vite 构建及实际游戏浏览器回归才上传成品；发布后核对 exact commit 标记及实际 JS/CSS 可访问性。旧两个预览子路径为轻量重定向，不再单独构建。实验室可用 npm run build:lab 单独构建；普通 build 仅游戏。

原生实现细节见 native-engine-rebuild.md。以下较早条目中的独立 Canvas2D 场景合成、旧分支发布和四级损伤编号为历史设计，不能作为当前实现依据。材质规则以 WEAPON_DAMAGE_RULES.md 与 src/material-layers.ts 为准。

- docs/：可公开的需求、设计与记录。
- src/：TypeScript、样式及游戏实现。按实际需要细分 core、engine、gameplay、effects、input、audio、ui 等模块。
- public/：仅供游戏发布的静态资源。Vite 会原样复制此目录。
- scripts/：构建安全检查与测试；后续工具独立组织。
- dist/：自动生成的成品目录。main 不提交该目录。
- .github/workflows/pages.yml：main 推送后在标准 Ubuntu Runner 执行测试、构建及发布，通过检查才上传 dist/ 到 GitHub Pages。无需 preview-publish 分支或 Cloudflare。

执行分工及验证规范以 [DEVELOPMENT_VALIDATION.md](DEVELOPMENT_VALIDATION.md) 为准：代理环境先做必要快速检查，完整 npm run test:release、npm run build（类型检查、Vite 构建、成品检查）及浏览器回归优先交由现有 GitHub Actions。使用 Node.js 22，提交 package-lock.json 后使用 npm ci。正式移动端发布由用户电脑独立构建。保留相对资源路径、关闭 sourcemap；仍需验证原生壳离线兼容性。

预览地址：https://119shenhao.github.io/screen-destroyer/（首次发布后验收）。

安全检查为文件类型和部分内容标记的防御措施，不保证识别全部秘密或嵌入内容；需要代码审查配合。公开仓库源码、历史以及浏览器运行资源均可被查看，不提交任何敏感资料。noindex 不等同于权限控制。

- src/smg.ts：独立射击局部损伤、武器及粒子渲染、合成音效；main.ts 管理触控生命周期，复用 FaultState 和 BugScene，不改变锤击渲染。

- src/drill.ts / src/drill-audio.ts：钻孔状态、独立损伤层、工具与粒子渲染、缓存循环音频；main 管理触控与音频生命周期。

- src/saw.ts / src/saw-audio.ts：独立切割网格状态和分块缓存绘制、连续轨迹、定向粒子、复用 FireField 与燃烧缓存；main.ts 统一工具输入及音效生命周期。

- src/bomb.ts：独立延时事件队列、炸弹及短时冲击波绘制、缓存合成音效；爆炸复用 Damage 的黑斑、裂纹、彩线及玻璃粒子，跳过电路板开口。

- src/tesla.ts：独立脉冲计时与有界局部损伤网格、缓存静态损伤层、程序电弧与线圈模型、预合成音效；main 管理输入与音频，BugScene 处理电击状态。

- src/extra-weapons.ts：六工具共享有界局部网格、液体/球体状态、独立 Canvas 叠层与 FireField；main.ts 管理输入和音效，BugScene 处理温度与碰撞。

- V0.26.1：extra-weapons 的持久损伤按64基准像素分块更新，动态热/湿/火区集合与静态历史分离；32px火源分组、最多8组，以独立24Hz缓存图层绘制原 FireField。铁球模块移除。

- V0.26.2：酸液运动与腐蚀解耦；10Hz聚合网格剂量与20px接触组，有限液滴、缓存渐变贴图及20Hz酸痕脏块提交。霰弹枪使用独立原创Canvas长枪绘制，不影响射击状态。

- src/locales/{ui,home,messages}.ts：独立的30语言离线字典；src/i18n.ts 管理系统识别、持久化及 DOM 更新；home.ts 按语言绘制桌面，render.ts 缓存键包含语言；仅语言变更时刷新底层纹理，不清除损伤。

- V0.27.8：dock-neon.ts 静态 SVG 仅布局更新，动画独立 CSS 像素级 Canvas；轮廓遮罩和光斑仅尺寸变化时预渲染，运行时两次贴图、一次 alpha 合成，无实时滤镜和像素读回；收起、后台和减少动态效果偏好时停更。

- V0.27.9：resolution.ts 统一每类画布DPR/像素预算；桌面原生高分辨率纹理及WebGL输出缓存，LCD仅在损伤/背景变化或短闪光时重绘，锤子与碎屑独立；混合高频工具画布保守控制，流光保持CSS像素分辨率。

- V0.27.10：bullet-hole.ts 为两种虚拟射击工具共享的确定性弹孔绘制模块。霰弹枪以独立增量静态高清画布保留命中，避免在其他武器的局部热损伤网格中绘制四方向裂纹。

- V0.27.11：muzzle-flash.ts 共享虚拟枪口闪光绘制，枪身局部坐标系定位，独立参数控制视觉大小与时长。

- src/bug-electric-smoke.ts：电击与热致死共享的世界空间有界烟粒子、缓存烟雾纹理；BugScene 按死亡原因继承尸体烟源，main 以10Hz收集真实燃烧点并按虫体最强接触聚合热伤，独立于烟雾绘制。

- src/weapon-scroll.ts：独立的原生横向滚动增强；ResizeObserver、scroll与菜单可见性事件更新箭头及进度条，仅首次提示短时RAF，非永久动画；不改变武器选择/付费逻辑。

- src/material-surface.ts：基于现有各工具核心几何构建64逻辑像素分块的共享材质深度索引和静态核心覆盖层。深层覆盖浅层，不依赖武器使用/画布创建顺序；只重绘变化块。SMG/霰弹枪、锤/炸弹、电钻、电锯、额外武器查询局部材质，保留独立工具状态和动态渲染。主板核心使用同一屏幕对齐纹理。

- src/penetration.ts：SMG、霰弹、炸弹、电击共享局部穿透能量与逐级核心几何；material-surface.ts 将新核心与原工具阶段合成，按最深材质优先，机械/热/腐蚀/冻结使用各自深度阈值与局部继承；仅阶段变化更新核心缓存。

- 新增武器必须遵守 [WEAPON_DAMAGE_RULES.md](WEAPON_DAMAGE_RULES.md)，复用共享局部材质查询与深度合成，按需接入共享穿透能量或兼容深度模型；不可仅增加独立视觉层而绕过统一材质状态。新增回归覆盖跨武器双向组合、深层遮盖及NEW。

- src/scene-layers.ts：集中注册所有场景 Canvas 的 z-index；游戏隔离堆叠上下文，保持永久伤痕及共享材质核心在动态火焰、虫体、武器、炸弹之后。视口碎屑与固定菜单独立分层；初始化一次，不增加画布或逐帧计算。

- src/bug-burn.ts：虫体附着火焰和余烟独立计时；缓存16帧小尺寸火焰纹理，虫体局部锚点随位置/朝向变化、火焰向上，复用原虫体画布及有界世界烟雾池，不新增场景层。死亡转移剩余计时，持续热伤独立于画面粒子。muzzle-flash.ts 单独提供霰弹枪前向扇形虚拟火光，SMG渲染保持原样。

- src/bug-death.ts：地面终末动画由一次性加权随机状态、解析时间包络及局部肢体姿态组成，BugScene 在落地尸体记录上更新短程位移与角度，原虫体画布绘制腹面/侧翻/六足独立动作。不影响死亡计数或空中物理；复用火焰烟雾与5秒尸体清除。

- src/assets/icons/：底部菜单独立 256×256 透明 WebP（每个武器/功能按钮一张），通过 index.html 的 img 引用和 Vite 构建资源路径加载；CSS 统一尺寸、留白、按钮状态及适配。禁止图集坐标、动态绘制或截图作为菜单图标。导航箭头等简单控件仍为原有 SVG；此规则不适用于 WebGL2 场景模型或虚拟桌面。见 [DOCK_ICON_STANDARD.md](DOCK_ICON_STANDARD.md)。

- src/engine-native/weapon-art.ts：实战武器外观试验（锤子、SMG），与底部独立 WebP 菜单图标分离。原坐标内绘制精细钢面、木纹、石墨合金和金色点缀，沿用 bakeArt 一次性离屏纹理烘焙与 ModelBatch GPU 实例；不新增实时画布或逐帧纹理生成，不更改武器的作用和时序。此为待试玩确认的美术方向，不自动推广至其他武器。

- src/engine-native/tool-art.ts：其余九种实战武器采用与 weapon-art.ts 同方向的半写实金属材质和独立原创建模纹理。保留既有离屏3倍分辨率烘焙与 GPU ModelBatch 缓存、原部件分离（钻头、链节、闪红/带电状态）、枪口和接触坐标；不增加纹理页需求之外的渲染层，不加入预绘制动态火焰/电弧/喷雾，不改菜单资源或游戏玩法。美术版本由浏览器回归逐武器确认。

- `src/through-coverage.ts` 订阅共享材质场的贯穿脏块。对脏块内的阶段 5 多边形求并集，与实际可破坏矩形做差。没有残余几何才计整块覆盖。跨块连接合并洞口，实际内外材质校验会过滤分块缝和屏幕外缘。纯 CPU 几何计算，无 GPU 读回。
- `src/infestation.ts` 维护局内状态和单一模拟时间出生队列。`src/infestation-config.ts` 集中试玩参数。每帧先应用材料破坏及真实死亡，随后判断首洞和清场，再消费允许出生的任务。Reset 和横屏/后台暂停沿用同一生命周期。
- `src/bug-brood.ts` 只负责机械死亡的幼虫资格和批次计划，落地后交给统一调度。`src/bugs.ts` 的钻出动作复用既有虫体骨骼与受击模型，通过 GPU 实例裁剪及局部线条裁剪逐步显露。


## 2026-12-11 仅竖屏玩法（长期有效）

- 手机与平板仅支持正向竖屏游戏；原生 Android/iOS 壳声明竖屏，H5 不依赖系统锁定。横屏窗口显示本地化旋转提示，禁止触控破坏，保留进入横屏前的竖屏尺寸及持久伤痕，暂停模拟时钟；恢复竖屏继续，不要求 NEW。切换时结束已按住武器，取消尚未命中的锤击及未完成的照片导入；已生效损伤不清除。
- 竖屏可用 CSS 宽度达到 600px 的平板使用六列桌面、宽天气/日历组件及适配底部工具栏；窄屏沿用原四列布局和视觉。保持现有 WebGL2、材质规则及 30 语言。
- 同尺寸旋转返回必须保持命中数、材质及渲染尺寸；不同竖屏窗口尺寸仍沿用原响应式规则，需要真机核验。横屏不是游戏布局，不新增横屏玩法。

## 2026-12-12 — Screen Destroyer 2.0 规划入口

未来多模式总体架构、现有模块复用与重构边界、公共契约、Phase 0～6 连续开发任务、分阶段技术验收与独立破屏灭虫首发候选门槛统一见 [ARCHITECTURE_V2.md](ARCHITECTURE_V2.md)。本文继续记录当前实际实现，2.0 规划不代表已实现。保留现有 WebGL2、画面、武器外观、界面、手感、音效与玩法；逐步迁移，不推倒重做。

## 2.0 Phase 0 接线审计（基线 9e06c0d）

- main.ts 仍接收触控、暂停原因、照片请求和菜单。锤击保留 45ms 定时、真实接触才振动及播放缓存声音，NEW 清定时器并由 GameWorld.guard 校验代次。横屏/后台共用 game-clock 毫秒，武器与预约用秒。左上原点、向右向下，触控归一化，虫体用 CSS px，材质等比宽 390，DPR 仅绘制。锯移动仍排除抖动。
- tick 先处理炸弹、电击、额外工具、连射、钻锯及余火。damage、drill、saw、extra-weapons 和 penetration 仍写各自剂量，MaterialField 分块合成，ThroughCoverage 读脏块并集。Phase 1 应将这些写入改为四层缺失与损伤，优先验证玻璃移除露出完整 LCD、交集与边界，移除旧深度裁决。Phase 2 再区分 shotgun/smg、saw/drill 共享的虫体入口。
- BugScene.advance 管理运动、接地、受伤、逃生和实际死亡。死亡坐标与落地幼虫分别送 GameWorld，settle 在武器几何同步之后消费，ScreenDestructionRules 决定首洞、手动放置和完成。开洞立即重算覆盖再交 Infestation.sync/advance，回调以当前洞边出场；完成事件每代一次。NEW 清队列、击杀和预约，UI 负责重置各表现对象。Phase 3 保留原 ID、空中与局部命中，Phase 4 扩展出口及出生，Phase 5 增加邻域查询。调度随机可注入，其他武器与虫体随机仍需随迁移分离。
- 渲染仍由 NativeScene.present 提交，单 WebGL2、材质瓦片、前景批次不改。DEV timing 仅记录 tick 到结算及其后到提交的 CPU 时间，不含异步 GPU、帧外事件。压力报告按 rAF 采样，粒子为前景实例，上传为静态字节。沿用 native-game-regression 的截图、音画状态与桥接单测，真机触控、震动及听感另验。

## 2.0 Phase 1 实体材质

MaterialField.commit 按实际接触写入，SheetIndex 分别索引玻璃、液晶、背光、主板的缺失轮廓。每次从表面向下移除连续层，因此主板缺失必然包含同处其余三层缺失，ThroughCoverage 可直接裁剪同时移除四层的集合。层面积按需取并集，局部查询合并缺失和损伤。工具保留剂量、接触形状及表现缓存，稳定站点换形保留未覆盖旧轮廓；replace 用于重建与夹具。仅玻璃穿孔与液晶损坏可同为接触层 2，前者由原生合成器从同坐标 LCD 纹理取色，无新增全屏缓冲。SMG/霰弹共享开口与裂边几何。原工具阶段仅用作剂量阈值和表现。旧兼容查询的 drill/saw 排除自身用于维持连续切穿余火。

MaterialDose 绑定到 MaterialField，统一保存接触点各层剩余比例和各响应通道的实际吸收量。以原 THRESHOLDS 相邻阈值之差为层抗性，继续沿用原碰撞范围、伤害单位和上限。换工具继承实际暴露层，不把不同单位直接相加；清空单个表现缓存不会修复实体。接触点以 1/16 逻辑像素归档，轮廓边缘以实际多边形为准。跨尺寸以材质几何重建为准。

## 2.0 Phase 2 统一伤害

BugScene 持有 DamageEngine，生产入口由 main.ts 调用 attack。生物请求使用 CSS 像素，材质请求用 390 宽逻辑坐标。每次响应分配局内序号、世界代次、模拟秒与真实来源。工具负责原定时和轨迹，接触后通过 MaterialDose 进入同一个 resolve，材质吸收与生物响应各执行一次。霰弹仍为范围散射，SMG/锤/钻/锯命中阻挡。strike/field 等仅保留为内部响应器和已有测试入口。死亡报告区分最终原因和原攻击，连续火源分组，落地仍走 groundDeath。捕猎独立死因不触发机械幼虫。

### Phase 3 生物实体
creatures.ts 定义物种抗性、体长、运动及身体布局，BugScene 保留实际个体、编号、死亡与躲藏。前三个区域为感觉、运动和腹部功能区，左右附肢按物种生成。原蟑螂保持原模型和参数。
