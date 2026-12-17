# 四层材质像素遮罩实验（未接入正式游戏）

基线 main 928a8301e2a5957ca6df6fa7529baf3e24055761。目标是验证固定大小的不可逆四层缺失位图，避免历史多边形越积越多。保持现有生产路径、四层材质、伤害规则、虫体、画面及原生壳不变。仅在 scripts 中开发，不引入新依赖或 WebGL 上下文。

## 已实现
- 390×844 逻辑空间，3×采样，8 bit/样本；低四位为玻璃、LCD、背光、主板缺失，0x20 为 LCD 损伤。单调 OR，重叠不重复计贯穿样本。保留清洁玻璃开口与损坏 LCD 的区别。
- 扫描线填充任意简单多边形，64 逻辑单位脏块、固定容量、O(1) 位置查询、增量样本面积、NEW 清理。输入是已经通过现有材质规则的最终轮廓，不能把未裁剪攻击直接写入。
- 确定性合成齐射基准，20/100/300 次，每次 8 个 20 边形；可选真实 MaterialField + ThroughCoverage 对照，相同轮廓和顺序。对照包含精确贯穿计算，像素仅面积统计，不等价功能，不可将时间比宣传为游戏加速倍数。未接入真实武器路径、虫群、GPU、声音或渲染。采样点深度对比不证明亚像素拓扑一致。

## 运行
`node scripts/material-mask-prototype.mjs`（仅原型自检及 CPU 基准）

`npm ci` 后 `node --experimental-strip-types scripts/material-mask-prototype.mjs --compare`（实际多边形引擎对照；非浏览器合成输入）。

## 本次隔离自检
代码执行环境通过 selfTest；以下为单次隔离环境 CPU 测量，毫秒整数计时，不是手机或生产引擎性能，计时包含脏区提取，不含 GPU 或虫体。固定数据和脏块标记合计 2962538 bytes；不含临时扫描线数组和后续 GPU 纹理。当地容器无法解析 github.com，未运行完整仓库依赖、真实多边形对照或构建。

[
  {
    "shots": 20,
    "patches": 160,
    "bytes": 2962538,
    "throughFraction": 0.006889253453234496,
    "totalMs": 89,
    "p95Ms": 6,
    "maxMs": 7
  },
  {
    "shots": 100,
    "patches": 800,
    "bytes": 2962538,
    "throughFraction": 0.027055062718569826,
    "totalMs": 366,
    "p95Ms": 5,
    "maxMs": 6
  },
  {
    "shots": 300,
    "patches": 2400,
    "bytes": 2962538,
    "throughFraction": 0.0390553057614669,
    "totalMs": 1196,
    "p95Ms": 5,
    "maxMs": 7
  }
]

## 迁移阻断
- 现有规范要求最后亚像素残片不能误报 100%，自检故意记录了中心采样会漏掉 0.01 逻辑像素残片的反例。必须用保守边界单元及局部精确几何/等价证明处理，禁止直接以像素比例触发完成。
- 必须保留武器剂量、跨武器命中、边缘裁剪、真实洞口连通性/法线、体型通行、扩洞预演及回滚、屏幕尺寸变化、裂纹和凹痕；像素查询不能直接替代这些接口。比较生产现有脏块缓存的实际 CPU 负载及峰值。
- 下一阶段在现有单一 WebGL2 上下文内试验 R8UI/RED_INTEGER/UNSIGNED_BYTE 或兼容纹理、脏块 texSubImage2D、着色器解码及边缘抗锯齿，不逐帧 GPU 读回，不降低现有画质。先完成 GPU 上传/合成原型，再做同输入截图及实际武器/虫群性能比对。
- L1 依原 CI；L2/L3 和重度浏览器验证需按现有规范对候选 SHA 单独获准；真机另行验收。未获证据前保持正式路径不变。

## 第二阶段：GPU 增量上传 + 精确几何保险（实验）

上一候选 eaca20b4c9e5dccd21ac3e57925f8f7a78584693 L1 [通过](https://github.com/119shenhao/screen-destroyer/actions/runs/50000989192)。本次新增脚本内 R8UI 整数纹理、NEAREST、单纹理固定存储、脏块 texSubImage2D，利用 UNPACK_ROW_LENGTH/SKIP 直接上传原数组、不复制整张纹理；保存恢复 unpack/PBO/texture binding，失败保留脏块并可重试，NEW 全量清理。GL helper 接受外部上下文，不为生产新增上下文。诊断着色器与手动 lab 不等于正式美术合成，不含抗锯齿、材质纹理、裂纹或 GPU 实测。

隔离 JavaScript 模拟 GL 自检通过：单块 36864 B、整张 2962440 B、边缘块 648 B、跨缝失败重试 4 块；这只是逻辑上传字节，不是 GPU 时间或实机带宽。新增 release 单测覆盖失败恢复、精确判定保险，并加入真实 MaterialField/ThroughCoverage 的 0.02 逻辑像素残片及假连通回归。后者及完整 release/build 待候选 L1；本地容器无法解析 GitHub，未安装整仓依赖。真实 GL 编译、绘制、截图、性能及浏览器 lab 未运行（需依规范另行授权）。

清场、实际洞口、出入虫和扩洞仍由原精确几何系统负责。ExactMaskGuard 仅为实验对照，不替换任何生产入口；保留精确计算因此不能声称已消除其成本。纯像素误判残片/连通性风险未从算法根本消除。下一步需要有界的边界精确表示、真实 CPU 对照和授权后的 GPU/视觉测试；未完成不切换正式路径。

手动实验入口（仅在授权浏览器测试后使用）：Vite 开发服务器 /scripts/material-mask-gpu-lab.html。Node mock 测试：node --test scripts/material-mask-gpu.test.mjs；真实几何：node --experimental-strip-types --test scripts/material-mask-exact.test.mjs。

## 第三阶段：剩余材质精确轮廓（独立原型）

第二候选 d4d1311ab7fcf987ae5e54c49bd732a5bbabf3b1 的 L1 [通过](https://github.com/119shenhao/screen-destroyer/actions/runs/50001623122)。以 64 逻辑单位瓦片保存当前实体多边形，每次对剩余实体做 difference；几何结果为空才认定瓦片贯穿，完整空瓦片后续直接跳过。仅保存当前轮廓，不保存历史切口引用；边界顶点仍可能增长，不保证几何总内存固定。批次先计算再提交，失败无部分修改。只接受已判定合法的贯穿轮廓，未接入四层材质、实际武器、渲染、虫子或生产 ThroughCoverage。

隔离 JS 环境直接执行项目锁定的 polygon-clipping 0.15.7 上游 UMD，精确矩形反例、亚像素残片、内部岛、空块跳过、重置与失败保护自检：{"sliver":"pass","island":"pass","emptySkip":"pass","reset":"pass","failedBatch":"pass"}。CPU 合成基准与同库增量已破坏区域并集参考实现（并非完整生产引擎）如下；计时为隔离环境整数毫秒单次结果，非真机、非浏览器、非帧率或正式引擎加速比。随机浮点轮廓按 XOR 检查，任何非空差异或运算异常如实保留，不以面积阈值掩盖；两种运算顺序不能保证浮点完全相同。

```json
[
  {
    "batches": 20,
    "saturated": false,
    "remainingMs": 179,
    "unionMs": 237,
    "remainingCalls": 79,
    "unionCalls": 310,
    "skipped": 0,
    "remainingVertices": 252,
    "referenceHistoryCount": 231,
    "remainingArea": 6497.635299621006,
    "unionArea": 6497.635299621004,
    "mismatchedTiles": 0,
    "maxDeltaArea": 0,
    "errors": []
  },
  {
    "batches": 100,
    "saturated": false,
    "remainingMs": 712,
    "unionMs": 1052,
    "remainingCalls": 390,
    "unionCalls": 1545,
    "skipped": 0,
    "remainingVertices": 176,
    "referenceHistoryCount": 1155,
    "remainingArea": 5025.344364996344,
    "unionArea": 5025.344364996344,
    "mismatchedTiles": 0,
    "maxDeltaArea": 0,
    "errors": []
  },
  {
    "batches": 300,
    "saturated": false,
    "remainingMs": 1799,
    "unionMs": 2921,
    "remainingCalls": 1159,
    "unionCalls": 4515,
    "skipped": 0,
    "remainingVertices": 205,
    "referenceHistoryCount": 3358,
    "remainingArea": 4541.4269096425705,
    "unionArea": 4541.4269096425705,
    "mismatchedTiles": 0,
    "maxDeltaArea": 0,
    "errors": []
  },
  {
    "batches": 300,
    "saturated": true,
    "remainingMs": 14,
    "unionMs": 2187,
    "remainingCalls": 4,
    "unionCalls": 4519,
    "skipped": 3346,
    "remainingVertices": 0,
    "referenceHistoryCount": 3362,
    "remainingArea": 0,
    "unionArea": 0,
    "mismatchedTiles": 0,
    "maxDeltaArea": 0,
    "errors": []
  }
]
```

运行：`node scripts/material-remaining-benchmark.mjs`；新增 release tests 包含真实 MaterialField/ThroughCoverage 狭缝和最后切口对照，待 exact-SHA L1。随机轮廓完整拓扑等价、洞口法线及身份、扩洞预演、尺寸变化、四层与视觉尚未通过；本轮不更换正式引擎。精确性指现有库的数值几何，不是数学任意精度。即便合成基准较快也须另获 L3/真机验证再决定迁移。

## 第四阶段 A/B 实际游戏接入（预览候选）

第三候选 ac1bbbfb4ac527134cb16ec138b71b3f67dd1b75 L1 [通过](https://github.com/119shenhao/screen-destroyer/actions/runs/50002859200)。在原 ThroughCoverage 中增加实验分支：已证明旧切口均保留时，完整空块跳过裁剪；其他增长块从剩余材质做差集并重建洞口轮廓；几何异常回落原算法，非增长/替换和初始构建沿用原路径。维持既有洞口/扩洞规则与试切复制语义，保留历史引用用于替换判定，因此并未实现全系统固定内存，也未接入前两阶段的 GPU 遮罩/像素渲染。后者仍需正式美术及实际验证。

开发预览设置 → 开发者面板 → 破坏算法（原算法/新算法实验）。默认原算法，不写存档，刷新页面恢复默认，NEW 保留当前会话选择并清除本局。可运行时切换，建议每次从 NEW 开始做相同虫量、武器、攻击位置和次数的对照。性能监测显示当前模式、FPS、P95、洞口 CPU 时间等，并在切换/NEW 清除采样窗口。正式构建无开关，继续使用原算法。未修改原生壳、伤害、渲染、音效和商业化。

新增 release 单测覆盖实际 ThroughCoverage 的狭缝/合并、已空跳过、删除/替换、切换、尺寸、重置和拒绝试切；尚未在完整仓库运行，待此候选 L1。浏览器、实际视觉、洞口等级与真机长测仍需候选 SHA 专项授权及验收。此候选只是实际游戏贯穿几何 A/B，不是整个像素 GPU 新引擎已迁移；不得宣称性能改善已在真机成立。

## 第五阶段：真机长帧定位（仅诊断）

第四候选 3a9b8c7132455c646685596f43eee6d4bc6844b8 L1 已通过（50003775381）。所有者真机截图显示实验算法，最长帧 3524ms，其中输入 3463ms、材质 3450ms、洞口 0ms、绘制提交 1ms；Clip 重试/备用累计计数最高 25/1。该数据不等同单次裁剪耗时或 GPU 时间。材质 hit/flush 内具体热点仍未确认。

新增 opt-in 有界同步 CPU profiler，开发者性能监测打开才采样；嵌套范围为整次霰弹齐射、单弹材质命中、sync、查询、凹痕、剂量、flush、生成、commit、候选筛选、去重遮罩、暴露裁剪、轮廓拆分及首轮/重试/备用裁剪。保留最长齐射子项累计及全局单项峰值和数量，候选访问/命中、遮罩多边形与顶点、轮廓输出数量只为峰值生成说明。子项与父项是 inclusive，不能相加当总时间。关闭监测、NEW 或算法切换清除采样；不落盘、不联网、不改伤害、材质裁剪算法、音画和原生。若同步操作永久不返回，HUD 无法刷新，仍需单独 watchdog/持久故障记录。新增 profiler 单元测试；完整 L1 待候选验证，浏览器/真机尚未复测。下一次出现长帧且恢复后，请截取 HUD 下方新增的峰值行，确定热点后再优化。

## 第六阶段：暴露材质局部裁剪（候选）

真机版本 3ecb060：最长帧 8693ms、整次齐射 8502ms、单弹 8487ms、暴露裁剪 8485ms、首轮裁剪 6616ms（嵌套累计；最慢暴露裁剪输入 19 多边形/554 顶点）。图上全局累计调用次数不是该次齐射调用次数。虫子受击关联尚未证实。

共享 material-mask 暴露计算缓存不可变闭合轮廓；无孔简单轮廓在严格边界分离并确认包含时直接返回本次完整攻击轮廓，否则使用已有数值裁剪。复杂遮罩（>=8 多边形或 >=240 顶点）按分配律先逐个求局部交集，再平衡合并；异常回落原整体交集。保留原来的浮点库和既有整数异常恢复，不新增采样近似、顶点丢弃或伤害阈值；不保证不同运算顺序位级相同，不保证单次同步运算硬时限。所有武器共用该优化，贯穿 A/B 开关及正式默认不变。新增密集轮廓、凹口、0.02 狭缝和 NEW 对照单测，HUD 单独显示霰弹虫子受击峰值。没有调整虫数、弹数、音画、原生壳、经济或存档。待 exact-SHA L1、真机对照与后续按授权的 L2/L3；暂不宣称卡顿根治或正式发行验收。
