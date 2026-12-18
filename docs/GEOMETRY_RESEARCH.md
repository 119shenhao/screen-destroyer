# Screen Destroyer 底层几何与材质破坏引擎研究成果档案

日期：2026-12-17。本文是跨会话、跨开发代理的长期技术交接入口；原始逐批开发记录见 [MATERIAL_STATE_FIELD.md](MATERIAL_STATE_FIELD.md)。所有数字来自已记录的真机观察或对应的 GitHub Actions 实验，不能将 CPU 结果当作真机帧率。本档案仅记录和整理，不修改运行代码。

## 1. 最新结论与必须继承的决策

- 生产和开发预览的唯一运行时裁剪引擎已改为 **原坐标有界浮点 + 严格整数异常恢复**，代码候选 [93cd10a](https://github.com/119shenhao/screen-destroyer/commit/93cd10a53f8f68227e5f597622d8125d5fd8adcc)。所有者明确要求删除裁剪算法切换开关、不保留旧无界运行出口；如需回退，使用 Git 历史，不在运行时重新引入旧算法。
- 与裁剪引擎不同，材质状态场仍处于独立实验阶段。优先候选为16逻辑像素精确分块；8像素高密度内存退化尚未解决。之前的贯穿剩余算法实验开关属于另一层，不是裁剪引擎开关。
- 最新候选 L1 [50039321188](https://github.com/119shenhao/screen-destroyer/actions/runs/50039321188) 已通过；1800枪 CPU 专项 [50039321038](https://github.com/119shenhao/screen-destroyer/actions/runs/50039321038) **失败**。三组枪数均完成，未见秒级裁剪，但其中一组出现一次严格整数恢复失败。不得宣称全面稳定、已完成正式验收或已解决所有真机卡顿。
- 此次任务曾获所有者 L3 授权，但既有精确 SHA 手动触发门禁仍有效；截至归档时没有看到该候选 L3 实际执行。连接器无直接 workflow_dispatch 能力。文档提交会改变 main SHA，任何后续验收仍以实际测试 SHA 为准，不能借用旧 SHA 通过结果。

## 2. 原始故障与根因

真机 iPhone 12 Pro Max 曾在高密度破坏和虫群场景中出现霰弹枪长卡/退出。记录：最长帧约8693ms，输入8671ms，材质8663ms，齐射8502ms，最慢单弹8487ms，暴露裁剪8485ms，首次裁剪6616ms；239洞、19267材质片，相关 mask 19多边形/554顶点。击中虫子可能是触发条件，但未证明虫体受击为直接根因。

真实几何快照密度实验的独立回放发现19秒病态批次；随后使用同一快照定位索引36528，四个真实操作（8/16像素各 difference、union）可以独立复现。16顶点的小输入也能触发约8秒的单次浮点异常。由此排除“只是多边形太多”的单一解释。旧算法的浮点扫描线数值稳定性问题、默认百万级扫描队列/线段上限，以及旧坐标轴交换再次尝试共同放大延迟。浏览器兼容 VM 实际捕获 too many sweep line segments。尚未逐条证明具体哪一对边导致错误，不能声称已经掌握所有病态输入的数学机制。

公开问题参考（历史调查线索，不等同于本项目独立复现）：[polygon-clipping #95](https://github.com/mfogel/polygon-clipping/issues/95)、[#142](https://github.com/mfogel/polygon-clipping/issues/142)、[#153](https://github.com/mfogel/polygon-clipping/issues/153)、[#173](https://github.com/mfogel/polygon-clipping/issues/173)；[polyclip-ts](https://github.com/luizbarboza/polyclip-ts)。其他开发者的局部原点或精度截断办法已纳入本项目比较，不能仅凭社区建议替换主引擎。

## 3. 实验方法、结果与原始证据索引

| 阶段 | 代码/运行 | 结论 |
|---|---|---|
| 早期真实 WebGL2 | [50012019231](https://github.com/119shenhao/screen-destroyer/actions/runs/50012019231) | 三组共381枪/计划1800；时间受限，最大帧间隔2.78–3.20秒；未达到真机密度，不是性能验收 |
| 首批精确状态场 | ecd0bd2 / [L3 50018006736](https://github.com/119shenhao/screen-destroyer/actions/runs/50018006736) | 96真实形状及约11700点测试，50000次饱和重复写无新增裁剪/顶点；浏览器350/1800枪时间受限 |
| 真实密度 | aeb3e0a / [50022495810](https://github.com/119shenhao/screen-destroyer/actions/runs/50022495810) | 50k真实快照，8/16最长批19.114/19.123秒，回放后RSS2496/2493MiB；32/64高密度及旧全面积部分超时，失败 |
| 病态取证 | 8e43ac8 / [50025446540](https://github.com/119shenhao/screen-destroyer/actions/runs/50025446540) | 四异常定位36528；8像素最长批28.707秒、峰值RSS2559MiB；4096限额全回放仍超100ms，失败 |
| 五算法对照 | a0ab28e / [50027785843](https://github.com/119shenhao/screen-destroyer/actions/runs/50027785843) | 混合512/1024/2048通过；纯整数1e8/1e10淘汰；独立四层面积全部完成 |
| 剩余方案/浏览器预算 | 00138b4 / [50031096123](https://github.com/119shenhao/screen-destroyer/actions/runs/50031096123) | 原坐标有界混合精度通过，8像素RSS271.98MiB超256；局部混合及decimal真实回放中断；无process VM通过 |
| 内存工程化 | 9a34c90 / [50034802113](https://github.com/119shenhao/screen-destroyer/actions/runs/50034802113) | 30组compact通过24，16像素15/15，8像素六组超内存；6组基线及6轮重置均完成，未见点位/面积差异 |
| 游戏接入 | 167d2e9 / [50038168054](https://github.com/119shenhao/screen-destroyer/actions/runs/50038168054) | 同种子两组240枪均完成，相同9236片/120洞/虫状态；候选4888次浮点成功、零旧路径逃逸；184/186模块测试，两项故障注入计数被注入机制抢占 |
| 唯一游戏核 | 93cd10a / [50039321038](https://github.com/119shenhao/screen-destroyer/actions/runs/50039321038) | 三组600枪完成、零轴交换重试；贯穿实验模式一次整数恢复失败，专项红灯；见第8节 |

真实快照由 ExtraState 八弹齐射、MaterialSurface 及剂量产生，390×844逻辑尺寸，无GPU/完整世界；按同序重放已经结算的活跃材质几何，不是重放所有原始攻击或完整历史。每批8个已接受材质片，不是8发弹丸、完整齐射或游戏帧。

| 密度档 | 实际材质片 | 顶点 | 生成枪数 |
|---|---:|---:|---:|
| 5k | 5008 | 38965 | 128 |
| 10k | 10003 | 71765 | 223 |
| 20k | 20072 | 131219 | 371 |
| 30k | 30277 | 185316 | 494 |
| 50k | 50079 | 287397 | 714 |

50k快照 SHA256：`e6b82c2d0250b592c45627c523f33b5593fbb104cc1c0924c09705daa5cca89a`。独立旧模型四层面积（玻璃、液晶、背光、电路板）：257176.05900528844、213606.4693926229、152582.52192348256、67850.17464165723。50k位置 oracle 为8735点。有限位置采样、面积及量化 XOR 不能证明所有边界的数学完全等价。

原始工件链接：
- [密度 17101487082](https://github.com/119shenhao/screen-destroyer/actions/runs/50022495810/artifacts/17101487082)
- [取证 17102167248](https://github.com/119shenhao/screen-destroyer/actions/runs/50025446540/artifacts/17102167248)
- [五算法 17103901729](https://github.com/119shenhao/screen-destroyer/actions/runs/50027785843/artifacts/17103901729)
- [剩余算法 17103269453](https://github.com/119shenhao/screen-destroyer/actions/runs/50031096123/artifacts/17103269453)
- [工程化 17105294985](https://github.com/119shenhao/screen-destroyer/actions/runs/50034802113/artifacts/17105294985)
- [唯一游戏核 17108492343](https://github.com/119shenhao/screen-destroyer/actions/runs/50039321038/artifacts/17108492343)

Actions 工件有保留期限。以上链接是证据定位，不承诺永久下载。四个最关键真实故障的完整输入与预期几何已经永久提交 [scripts/fixtures/material-clip-pathology.json](../scripts/fixtures/material-clip-pathology.json)，不依赖工件。其余大体积快照、日志并未全部复制到 Git；原始实验应在对应历史 SHA 上重现，不能使用新 clip.ts 假装重现旧算法。

## 4. 算法比较和淘汰理由

独立8像素异常 union 默认浮点8156.60ms；16像素约8088.37ms；局部整数单次6.86/7.98ms，最终 JSON 与旧恢复结果一致。4096限额完整回放最大103.88/115.37ms；仍未达到100ms门槛。

| 候选 | 50k最大批次8/16（ms） | 选择 |
|---|---|---|
| Node 混合512 | 56.85/46.57 | 通过，优先保护 |
| Node 混合1024 | 56.13/48.29 | 通过 |
| Node 混合2048 | 55.84/46.12 | 通过 |
| 纯整数1e8 | 未完成 | 1e-9、1e-11细缝丢失，非零环塌缩 |
| 纯整数1e10 | 未完成 | 1e-11细缝丢失，非零环塌缩 |
| 原坐标浏览器有界 | 41.39/34.48 | 精度通过，8像素RSS超标 |
| 局部原点有界混合 | 未完成 | 8/16在2669/5824因整数转换非零环塌缩中止 |
| polyclip-ts 0.16.8 | 未完成 | 8/16在20920/39609栈溢出，RSS340.30/339.65MiB |

不把纯整数全面替代浮点；不再优先投入局部坐标和decimal方案。已验证的原坐标浮点正常路径维持几何精度，极少数异常使用整数恢复。但整数恢复仍有量化风险，非零环塌缩明确报错，不能默默丢弃。四档精度测试：0.02、1e-6、1e-9、1e-11逻辑像素细缝，以及孔洞、孤岛、多层交集。浏览器兼容VM四个真实恢复耗时3.83–11.08ms，结果逐JSON一致；无process不代表真实Safari。

## 5. 现有游戏已应用的代码成果

| 文件 | 用途 |
|---|---|
| [src/clip.ts](../src/clip.ts) | 唯一游戏 union/difference/intersection 入口；一次有界浮点，已知异常严格整数恢复；统计/trace |
| [src/integer-clip.ts](../src/integer-clip.ts) | Clipper整数scanbeam，全局1e8恢复，保留孔/岛及非零绕组，拒绝非零环塌缩 |
| [scripts/prepare-bounded-clip.mjs](../scripts/prepare-bounded-clip.mjs) | 对锁定 polygon-clipping 0.15.7 生成确定性独立有界 ESM，检查补丁锚点 |
| [scripts/prepare-game-clip.mjs](../scripts/prepare-game-clip.mjs) | npm安装/typecheck等生成游戏唯一裁剪模块及类型声明 |
| [scripts/material-clip-budget.test.mjs](../scripts/material-clip-budget.test.mjs) | 四个永久故障、预算及合法复杂输入回归 |
| [src/performance-panel.ts](../src/performance-panel.ts) | HUD裁剪次数、预算触发、整数恢复及最大操作时间 |

预算：输入顶点最多20000；队列及扫描线段限额 min(32768,max(512,2×输入顶点+64))；累计出队事件 min(200000,max(2048,16×输入顶点))；不依赖Node process.env。compact坐标归并索引正常及异常退出清理，避免不必要初始化。取消坐标轴重试、切换开关、旧无界出口。未知错误、超大合法输入、整数失败明确传播并统计，不伪造空几何。单操作是完整结果或抛错；这不是严格毫秒硬时限，不保证整个攻击事务原子回滚。底层现有材料历史模型、武器、画质、虫群、音效及原生壳未改变。

## 6. 尚未接入：下一代精确材质状态场

[src/material-state-field.ts](../src/material-state-field.ts) 保存当前状态而非历史事件：四移除层+四损伤位，各通道空/严格全覆盖/局部真实多边形并集；每次 stamp 原子更新，饱和路径跳过计算，同一旧几何通道共享结果。compact 优化只以保守 bbox 证明“不可能全覆盖”，绝不能按面积或栅格采样宣布全覆盖，不修改顶点。

50k工程化同机三次中位数：

| 指标 | 8基线 | 8compact | 16基线 | 16compact |
|---|---:|---:|---:|---:|
| 完整回放秒 | 23.98 | 20.42 | 28.59 | 24.93 |
| P95批ms | 7.02 | 6.20 | 8.45 | 7.74 |
| P99批ms | 8.85 | 8.06 | 10.92 | 10.23 |
| 最大批ms | 42.60 | 62.82 | 34.22 | 24.68 |
| 峰值RSS MiB | 252.82 | 345.82 | 248.84 | 252.11 |
| 裁剪次数 | 627554 | 477855 | 502822 | 392174 |

8/16减少23.85%/22.01%裁剪。8compact最坏RSS349.16MiB，16compact最坏252.13MiB（接近256），两种最终顶点数分别150086/113079。三轮重置后堆漂移-4.04/+0.13MiB，未见持续泄漏证据，不能排除其他对象或更长时间问题。8像素高RSS与V8分配/GC相关是待验证假设，尚未分离各优化的因果影响。2500分离矩形合法运算38.91ms，不代表任意复杂几何输入安全。

优先16像素候选；8像素内存问题独立处理，禁止用降精度、删片或放宽门槛掩盖。仍需真实游戏双写、非单调替换/尺寸变更、排除源、原剂量、边界规则、跨块拓扑和洞口身份、视觉顺序及GPU适配。状态场不是目前游戏的权威数据源，compact bbox/共享几何优化尚未用于现有游戏。

## 7. 长期工程原则与后续工作

1. P0：先处理第8节严格整数恢复失败，采集真实输入、完整错误栈、调用者、是否改变状态。不得通过吞错、忽略伤害、返回空多边形、恢复旧无界算法来过测试。验证极细缝/孔岛/贯穿，保持计算预算。
2. P0：设计合法超预算输入的精确分区或可中断任务，以及整个伤害结算的事务/版本保护。同步整数恢复也需要限制风险；事件预算非毫秒保证。
3. P0：复测真实CPU压力及全部武器回归，记录失败也保留证据。按明确授权和精确SHA执行L3完整WebGL2及虫群测试；用户目标iPhone 12 Pro Max真机复测。CPU 1800枪不能替代GPU及真机。不要把时间受限当作满枪通过。
4. P1：16像素状态场以相同已接受cut流做影子/双写核对，完成局部继承、四层、孔岛、跨块连通、替换/resize、NEW及剂量适配，再评估成为权威状态。用Git回退而非永久双实现。
5. P1：精确物理与GPU表现分离，局部更新静态遮罩与边缘，保留WebGL2、原画质及随机外观。首次board纹理约13.61MiB只是测量线索，继续确认异步GPU时间及分配回收。
6. P2：Worker异步几何、按预算分配、顺序/世代/事务，防止NEW后旧任务回写；虫群空间索引、最小诊断环形记录及长期压力。
7. 不降低玩法、虫量、粒子、音效、画质和几何精度，不修改钱包/存档或原生壳以规避H5性能。默认L1；L2/L3遵循 [DEVELOPMENT_VALIDATION.md](DEVELOPMENT_VALIDATION.md) 的授权和exact-SHA门禁，正式发行仍需真机及所有者验收。

独立状态场硬门槛：每8材质片批次<100ms、峰值RSS<256MiB、点位零误差、独立面积门槛；P95≤5ms/P99≤10ms/最大≤33.3ms是优化目标而非既成成绩。实际游戏需分别看帧、完整齐射、单次裁剪、输入、GPU及真实内存，不混淆指标。

## 8. 归档时最新未解决结果（93cd10a）

三组600枪真实CPU模块回放，均进程退出0，但专项断言因 recoveryFailures=1 失败。数据来自运行50039321038 job154257062836的SOAK_SUMMARY。

| 模式/种子/初始虫 | 枪数 | 材质片 | 洞 | 最大齐射ms | P95齐射ms | 最大单次裁剪ms | 整数尝试/失败 | 末尾RSS MiB |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| original/22/200 | 600 | 34065 | 608 | 35.80 | 19.34 | 8.58 | 10/0 | 344 |
| original/42/120 | 600 | 37836 | 614 | 30.55 | 18.72 | 7.53 | 11/0 | 338 |
| remaining/42/200 | 600 | 37528 | 589 | 31.56 | 20.32 | 5.74 | 14/1 | 399 |

合计94501次裁剪、35次整数恢复尝试、3次预算异常、1次整数恢复失败，旧轴交换重试0、超预算输入0、未知错误统计0。末尾RSS不是峰值；整枪计算/CPU末尾RSS不可与状态场单片批次/进程峰值门槛直接比较。所有实际枪数达到600，但本轮不等于稳定性通过：剩余贯穿模式的一次恢复失败可能被上层兼容计算捕获，确切触发输入、异常类型和状态一致性待取证；最后的lastReason不是这次失败的独立原始错误记录。不能因三组最终都完成就忽略失败。L1通过不代替本专项、L3或真机。下一位开发代理应从这里继续，不重复算法选型或重新引入旧算法。

## 9. 可复用的实验入口

[scripts/material-state-density.mjs](../scripts/material-state-density.mjs)、[scripts/material-clip-pathology.mjs](../scripts/material-clip-pathology.mjs)、[scripts/material-clip-kernel.mjs](../scripts/material-clip-kernel.mjs)、[scripts/material-clip-next.mjs](../scripts/material-clip-next.mjs)、[scripts/material-engineering.mjs](../scripts/material-engineering.mjs)、[scripts/shotgun-soak-diagnostic.mjs](../scripts/shotgun-soak-diagnostic.mjs)、[scripts/shotgun-browser-soak.mjs](../scripts/shotgun-browser-soak.mjs)。旧科研脚本依赖旧代码及历史工件时，使用其原提交而非直接在新主干执行；不要自动触发重型浏览器实验或重复消耗CI。永久真实故障在当前L1中持续验证。

本档案应在每轮实际实验后追加精确SHA、运行编号、原始证据、通过/失败及下一步，不删除失败历史。研究数据已归档；不是正式发行声明。

## 10. 腐蚀液体专项诊断（新增，尚未执行）

- 2026-12-17 腐蚀液体流动卡顿专项（所有者要求实际Chrome/GitHub Actions）：复用 pages.yml 已授权L3手动门禁，新增 acid-browser-soak.mjs；三组独立真实触控（0/200初始虫，200虫独立profile），22秒持续上半屏扫射、松手7.5秒流动、静置对照；26团原上限、3.5秒寿命与0.1秒剂量批处理不变。记录每阶段RAF P50/P95/P99/最大/长帧、实际模拟秒数、液团/下落团、材质/虫/内存、单次裁剪与失败、WebGL状态；独立CPU profile分解extra.step/材质sync/洞/虫/损伤绘制/液体绘制/host.present（inclusive，不是GPU时间）。至少18团且8下落团，未达到不认定覆盖；实际Chrome SwiftShader不是手机GPU。仅诊断，无玩法/画质/裁剪算法/壳改动。默认L1，不自动执行浏览器；当前GitHub连接器无workflow_dispatch，需在候选SHA手动L3 owner_approved，待数据后定位，不能先宣称已复现或修复。已有整数恢复失败仍需独立取证。

- 2026-12-17 所有者要求长期记录间接L3启动；已写AGENTS/验证规范。旧液体L3 50042445412已实际运行、0初始虫覆盖不足红灯。独立[腐蚀液体研究](ACID_LIQUID_RESEARCH.md)实现重力黏性液滴+GPU融合，对照现有NativeLiquid，开发预览acid-lab.html，30组重复性能与实测截图/可选WebM；不改游戏。候选L1成功后仅本次授权helper触发L3，未验收。

- 2026-12-17 所有者授权本次L3并明确删除“破坏算法”新旧菜单。游戏启动/NEW/正式与预览统一默认剩余材质增量贯穿算法；删除运行时setter及菜单，保留测试专用显式false用于历史对照；非单调替换、resize和异常候选未提交时需准确重建，仍使用唯一有界混合clip核，不回退旧无界扫描。旧版剩余模式1800枪专项的1次整数恢复失败仍未取证，不能因默认切换宣称全绿。保留3组浏览器霰弹压力覆盖（200/200重复/0初始虫），断言新算法及无菜单。e0b36fb L1已通过；本次精确SHA L1后单次授权helper启动L3，先完成黏液独立测试（含500）及全游戏回归；新液体共享renderer尚未接入正式游戏入口，待资格验证，不改伤害。L3失败停止，不自动重跑。

## 11. 2026-12-18 真实异常定位、16px 对照及渲染减负

- 起点 18df1ed，L1 [50288805965](https://github.com/119shenhao/screen-destroyer/actions/runs/50288805965)。复核历史 [50034802113](https://github.com/119shenhao/screen-destroyer/actions/runs/50034802113) 和 [50050312326](https://github.com/119shenhao/screen-destroyer/actions/runs/50050312326)。前者 8px 仍超内存，后者三组实机型视口软件 GPU 喷射峰值 15/15/17 团，后两组截图超时。保留扫射、18/8 门槛和截图，增加真实持续定点触摸并单列扫射峰值。
- 用 Node 22 回放旧 93cd10a remaining / seed 42 / 200 初始虫 / 600 枪，捕获第 529 枪之后 ThroughCoverage.update 对剩余材质做差。43 个输入片段中两条极细环高约 2.13e-14，浮点异常后 1e8 转整数塌缩。旧逻辑在候选提交前丢弃失败的计算，走同核重建。原始参数固化在 scripts/fixtures/remaining-529.json。先试全部分组，旧回放变为 37485 片/592 洞，未采用。仅对超过 8 片且含窄于恢复网格的输入依序每 8 片做差，原始用例无恢复，与逐片计算比对；把该处理移植到 93cd10a 后复测仍为 37528 片/589 洞，恢复失败 1→0。当前主干基线 600 枪 36725 片/566 洞，未自行复现旧错。保留严格异常、4 组旧回归，不代表所有异常均解决。
- MaterialShadow 在 L3 测试按检查点读取真实已接受的当前几何。16px compact 增量追加，删除和替换仅重算受影响块，尺寸变化全量重建，失败不公布半个版本。沿用权威剂量，独立比对几何层、贯穿面积和 NEW。源排除、伤害继承、洞口拓扑和渲染仍用原权威数据。非每帧双算，正式和 Pages 构建不运行镜像。Node 混合回放酸液、3×24 炸弹、8 枪五个检查点零点位差异，贯穿面积差 < 1e-8。批量镜像同步曾超过 500ms，不能放进游戏帧。接替权威状态前还需逐事件、源排除、拓扑、异步预算与真机验证。
- 运行时缓存连续武器精确查询，增删即失效。保持碎片坐标及阴影，省略不可见三角形，逐块复用暂存数组。爆炸保留每次 22 团、20 边烟雾扇面及绘制顺序，实例化。酸液局部合成以不相交水平条带跳过空区，保留逻辑密度场、滤波及折射。未改伤害、寿命、虫量、音效或原生壳。WebContent 终止后的自动恢复与反馈相符，尚无设备终止日志。当前候选 L1、L3 与真机待验。
