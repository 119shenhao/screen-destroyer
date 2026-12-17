# Screen Destroyer 商业化需求：金币、红宝石、武器购买及长期升级

## 2026-12-16 金币奖励反馈
- 五级奖励虫金币飞出时保留现有金币获取声；余额开始增长时复用同一音色一次，取消原独立计数滴声。余额仍在 0.5 秒增长完毕，停留及渐隐规则不变。
- 激励广告真实到账后，商城/解锁弹窗及菜单余额从原余额增长至实际新余额（0.5 秒），同时播放相同金币获取声一次。广告期间后台到账则在返回前台时显示；取消、重复回调和未到账不触发。
- 不修改广告奖励、冷却、防重、钱包结算、武器死亡反馈和内购音效，遵守 SOUND 及后台音频限制。

## 2026-12-15 已确认：首发金币 + 红宝石双货币（最新、优先）

所有者已确认本节产品规则。本节优先于 2026-12-14 及历史方案中“四档金币首发”“首发不实施高级货币”“未来钻石”等冲突描述；旧记录仅供追溯。红宝石（Rubies）替代此前规划中的钻石，不新增第三种货币。本次只登记需求，不修改游戏代码或上架，后续由 Codex 实施。

### 货币与武器
- 金币现有产出、100 初始金币、50 金币激励广告及 10 分钟冷却、奖励虫、可信时间及既有武器金币价格均不变。
- 红宝石初始 0，只能通过真实货币内购获得；不赠送，不通过杀虫、广告、普通奖励、金币兑换获得；不开放两种货币互换。
- 九种付费武器可用任一货币永久解锁，共享同一权益。红宝石价 = 原金币价 × 80%，不混合支付、不自动切换或扣款；机枪和锤子仍免费。已拥有武器不得重复扣款。所有当前价格乘以 80% 均为整数，由统一目录派生，不重复硬编码；未来非整数价格的舍入规则另行确认。
- 红宝石价格：DRILL 144、BOMB 280、FREEZE 120、SAW 160、SHOTGUN 360、FLAMETHROWER 400、ACID 176、LASER 200、TESLA 240；九种合计 2080 红宝石（原 2600 金币）。
- 预留未来使用红宝石升级已拥有武器的扩展能力，本次不做升级、不增加新模式。

### 首发商品与保留商品
| 状态 | 商品 ID（iOS / Android 共用） | 数量 | 美国区目标价 |
| --- | --- | ---: | ---: |
| 首发 | com.hao.screendestroyer.coins.handful | 200 金币 | USD 0.99 |
| 首发 | com.hao.screendestroyer.coins.small_bag | 650 金币 | USD 2.99 |
| 首发 | com.hao.screendestroyer.coins.large_bag | 1200 金币 | USD 4.99 |
| 首发 | com.hao.screendestroyer.rubies.handful | 200 红宝石 | USD 0.99 |
| 首发 | com.hao.screendestroyer.rubies.small_bag | 650 红宝石 | USD 2.99 |
| 首发 | com.hao.screendestroyer.rubies.large_bag | 1200 红宝石 | USD 4.99 |
| 保留、暂停新销售 | com.hao.screendestroyer.coins.chest | 2600 金币 | USD 9.99 |
| 保留、暂停新销售 | com.hao.screendestroyer.unlockall | 全部武器旧权益 | 历史商品 |

- 首发仅 6 款消耗型可重复购买商品；另 2 款保留，共 8 个商品 ID。2600 金币包及旧 unlockall 不显示、不发起新购买或销售报价查询；通过集中开关或可恢复注释停用，保留 ID、配置、原生兼容及已支付/待处理订单恢复、验单和正确到账；不删除旧商品、不清除旧权益。商店后台配置及真实销售状态另行核验，不在本次文档操作中变更。
- 六款均使用原生商店按 ID 返回的本地化价格，缺有效报价禁购，不硬编码美元、不自行换算。商店名称和描述不包含固定数量、价格或折扣；购买界面显示真实数量及价格。

### UI（所有者认可布局）
- 只在现有底部工具菜单展开时提供余额/商城入口，不在战场新增常驻按钮或遮挡；金币与红宝石共用一个商城。沿用现有紫蓝霓虹玻璃风格、现有组件和交互，仅进行必要布局调整，不重做武器列表、游戏界面或手感。
- 商城顶部同时显示两种余额，中部为“金币充值 / 红宝石充值”标签，各自三档；金币用金色、红宝石用红色区分，保留现有关闭入口。删除设计示意图底部三行说明文字，不新增底部说明区。
- 金币页保留现有免费看广告得 50 金币入口及冷却表现；红宝石页不展示广告入口。武器购买弹窗展示武器、两种余额、两种货币价格及独立购买按钮；红宝石标注“省20%”，只指相对该武器金币数的减少。
- 某货币余额不足时不能扣款，提供明确入口直接打开该货币充值标签（可由不足状态按钮触发跳转，不当作支付确认）；金币不足仍可主动选择赚金币。充值或广告到账刷新余额，返回购买弹窗后由玩家主动确认，不自动买武器。取消不扣款。
- UI 全部新增文字接入现有 30 语言体系；保留既有暂停/关闭、音效及屏幕适配行为。示意图是布局参考，武器图和示例数字不作为实际配置。

### 双货币安全与 Codex 验收
- 复用已有 H5 经济管理、H5 唯一钱包、服务端真实验单、幂等订单持久化及 StoreKit / Play 完成交易机制；统一配置映射 SKU → 货币类型与发放量；验单前不发放，验单后原子持久化到账，再完成平台交易。禁止金币订单误发红宝石、反向误发、重复发放或重复扣款。失败、取消、缺报价、断网、重启、待处理交易、退款/撤销按既有机制处理，不丢失已付权益。
- 红宝石余额、价格、交易和权益纳入既有内存及存档保护，不因 NEW、切后台、重启或覆盖安装清零；初始红宝石为 0。以现有受保护钱包为基础兼容新增字段，不清空已存在的金币及武器权益；不得引入明文降级存档。普通武器购买本地结算，不增加逐次服务器请求。不承诺仅靠本地存档实现跨设备/卸载恢复。
- 验收覆盖 6 款活动商品、2 款禁售兼容、双货币独立余额与支付、九种武器价格和统一权益、余额不足与充值返回、广告仅金币、30 语言及布局、订单防重/异常恢复、原生持久化与服务器验单、既有破屏灭虫回归。遵守仓库 L1/L2/L3 规则，默认 L1，额外级别需按当次授权；真实商店配置、母语审校、审核截图及沙盒/真机购买另行验收。仅文档提交不声称已开发或验证。

### 红宝石 30 语言内购文案（90 组）
每行三种商品名称和一个该语言通用描述，描述分别用于三个 SKU。游戏 locale 与 Apple locale 沿用金币表，Google Play 实际 locale 和 Apple API 枚举须在配置前核验；名称 2–30 字符、描述不超过 45 字符。本稿已检查 Unicode 码点长度，未做母语人工审校或平台实际字段校验。首发金币文案继续沿用下方原表前三档（90 组），第四档文案仅保留；首发合计 180 组。

| 游戏 locale | Apple locale（待核验） | 一把红宝石 | 一小袋红宝石 | 一大袋红宝石 | 通用描述 |
| --- | --- | --- | --- | --- | --- |
| en | en-US | Handful of Rubies | Small Bag of Rubies | Large Bag of Rubies | Rubies to permanently unlock weapons. |
| zh-Hans | zh-Hans | 一把红宝石 | 一小袋红宝石 | 一大袋红宝石 | 用于永久解锁武器的红宝石。 |
| zh-Hant | zh-Hant | 一把紅寶石 | 一小袋紅寶石 | 一大袋紅寶石 | 用於永久解鎖武器的紅寶石。 |
| ja | ja | ひと握りのルビー | 小袋のルビー | 大袋のルビー | 武器の永久アンロックに使えるルビー。 |
| ko | ko | 한 줌의 루비 | 작은 루비 주머니 | 큰 루비 주머니 | 무기를 영구 해제하는 데 사용하는 루비. |
| es-MX | es-MX | Puñado de rubíes | Bolsa pequeña de rubíes | Bolsa grande de rubíes | Rubíes para desbloquear armas para siempre. |
| pt-BR | pt-BR | Punhado de rubis | Saco pequeno de rubis | Saco grande de rubis | Rubis para desbloquear armas para sempre. |
| fr | fr-FR | Poignée de rubis | Petit sac de rubis | Grand sac de rubis | Rubis pour débloquer des armes à vie. |
| de | de-DE | Handvoll Rubine | Kleiner Rubinbeutel | Großer Rubinbeutel | Rubine zum dauerhaften Waffenfreischalten. |
| ru | ru | Горсть рубинов | Малый мешок рубинов | Большой мешок рубинов | Рубины для вечной разблокировки оружия. |
| it | it | Manciata di rubini | Sacchetto di rubini | Sacco grande di rubini | Rubini per sbloccare armi per sempre. |
| tr | tr | Bir avuç yakut | Küçük yakut kesesi | Büyük yakut kesesi | Kalıcı silah kilidi açmak için yakut. |
| id | id | Segenggam rubi | Kantong rubi kecil | Kantong rubi besar | Rubi untuk membuka senjata secara permanen. |
| vi | vi | Một nắm hồng ngọc | Túi hồng ngọc nhỏ | Túi hồng ngọc lớn | Hồng ngọc để mở khóa vũ khí vĩnh viễn. |
| th | th | ทับทิมหนึ่งกำมือ | ทับทิมถุงเล็ก | ทับทิมถุงใหญ่ | ทับทิมสำหรับปลดล็อกอาวุธถาวร |
| hi | hi | मुट्ठी भर माणिक | माणिक की छोटी थैली | माणिक की बड़ी थैली | हथियार स्थायी रूप से खोलने के लिए माणिक। |
| ar | ar-SA | حفنة من الياقوت الأحمر | كيس ياقوت أحمر صغير | كيس ياقوت أحمر كبير | ياقوت أحمر لفتح الأسلحة بشكل دائم. |
| pl | pl | Garść rubinów | Mały worek rubinów | Duży worek rubinów | Rubiny do trwałego odblokowania broni. |
| nl | nl-NL | Handvol robijnen | Kleine zak robijnen | Grote zak robijnen | Robijnen om wapens blijvend vrij te spelen. |
| uk | uk | Жменя рубінів | Малий мішок рубінів | Великий мішок рубінів | Рубіни для постійного розблокування зброї. |
| ms | ms | Segenggam delima | Beg delima kecil | Beg delima besar | Delima untuk membuka senjata secara kekal. |
| sv | sv | En handfull rubiner | Liten rubinpåse | Stor rubinpåse | Rubiner för att låsa upp vapen permanent. |
| da | da | En håndfuld rubiner | Lille rubinpose | Stor rubinpose | Rubiner til permanent oplåsning af våben. |
| nb | no | En håndfull rubiner | Liten rubinpose | Stor rubinpose | Rubiner for å låse opp våpen permanent. |
| fi | fi | Kourallinen rubiineja | Pieni rubiinipussi | Suuri rubiinipussi | Rubiineja aseiden pysyvään avaamiseen. |
| cs | cs | Hrst rubínů | Malý váček rubínů | Velký váček rubínů | Rubíny k trvalému odemčení zbraní. |
| ro | ro | Un pumn de rubine | Săculeț mic cu rubine | Săculeț mare cu rubine | Rubine pentru a debloca definitiv arme. |
| hu | hu | Maréknyi rubin | Kis zsák rubin | Nagy zsák rubin | Rubinok fegyverek végleges feloldásához. |
| el | el | Μια χούφτα ρουμπίνια | Μικρό σακούλι με ρουμπίνια | Μεγάλο σακούλι με ρουμπίνια | Ρουμπίνια για μόνιμο ξεκλείδωμα όπλων. |
| he | he | חופן אבני אודם | שקית קטנה של אבני אודם | שקית גדולה של אבני אודם | אבני אודם לפתיחת כלי נשק לצמיתות. |

## 2026-12-14 已确认方向与实施范围（与 12-15 冲突时以最新节为准）

本节为所有者确认的下一版商业化需求，替代下方历史武器解锁方案的产品规则；当前仅记录需求，不代表已实现或已发布，也不自动启动开发。首发经济系统与现有破屏灭虫玩法独立，所有未来模式共用钱包、商品目录、交易及永久权益；不为未来模式提前实现具体玩法。

- 金币（普通货币）：通过击杀符合条件的奖励虫、完整观看激励广告及真实货币内购金币包获得，用于购买武器；不通过击打屏幕面积、普通虫击杀或通关直接发放。未来可用于玩法、物种或其他资源包，具体商品另定。
- 钻石（高级货币）：长期规划仅通过真实货币内购获得，用于永久升级已拥有武器。首发不实现钻石购买、武器升级或相关销售入口；金币充值独立于钻石，首发不设金币兑换钻石入口。
- 首发保留既有玩法、11 种武器、23 种生物、30 语言、WebGL2 画质、物理伤害、手感及触觉反馈，不开发新模式。
- 不设体力、弹药消耗或每次使用扣币。购买后的武器永久拥有，所有支持该武器的模式共用权益。

## 一、金币奖励虫

### 资格与来源

- 任何自然出现的五级大虫子（含开局默认五级大虫及贯穿洞口生成的五级大虫）均有机会被分配金币奖励资格；不是每只五级都会掉金币。
- 一级至四级虫、手动放置虫、机械死亡爆出的幼虫均不掉金币；手动放虫只允许一级至四级。未来成长或繁殖不得将手动放置来源变成可刷金币来源。
- 必须由玩家武器造成实际致死结果才发放奖励；虫子之间的捕食、争斗或非玩家致死不发放。按真实伤害来源及死亡事件归因，不能按当前选中武器判断；持续伤害、延迟爆炸等应正确归因。
- 同一实体仅能结算一次；隐藏、钻入、钻出、回归保留身份和奖励资格，不重新抽取；不因切换武器、死亡动画重复或应用恢复重复记账。

### 产出控制

- 普通五级虫按现有刷虫规则继续生成，不限制普通虫数量、不改变原虫潮和洞口机制；奖励分配独立于普通生物生成系统。
- 在合格虫自然生成时，按独立的奖励分配时间窗口、频率、数量额度及同时存活奖励虫上限判断能否标记。超额的五级虫仍按原规则出现，但不掉金币。
- 奖励分配额度在标记时占用，不能因未击杀、NEW、生态死亡或退出立即返还额度；重开、重启应用不重置时间限制。已标记活虫的奖励资格在其生命周期中保持，不因窗口变化而取消；NEW 正常清除场景及未击杀虫，不发放奖励。
- 限制奖励虫分配频率用于控制长期金币流入；同时存活奖励虫上限用于控制积攒后集中击杀的峰值。任意连续 60 秒最多标记 3 只，同时存活的奖励虫最多 2 只，每只由玩家击杀后发放 5 金币；三项集中配置。
- 持久化奖励分配记录与冷却时间，避免重开、切后台及明显时钟回拨绕过限制；实现方案需明确离线能力及本地防篡改边界，不宣称本地记录绝对防作弊。

### 视觉与音效

- 仅奖励虫头顶显示闪烁金色金币图标（原版 18 CSS px、原版光晕和闪烁透明度），随实体移动；绘制于场景渲染层之上，隐藏时随虫隐藏，回归仍显示；不阻挡武器触控。飞行金币尺寸和奖励结算规则不变。
- 玩家击杀后，金币从虫体死亡位置向四周弹出，再自动飞向金币余额位置，播放清脆专属音效（尊重 SOUND 设置），无需手动拾取。
- 余额记账与表现解耦：奖励成功结算后即持久保存，动画中途 NEW、退出或后台不得丢失或重复发放。

## 二、激励广告

- 取消原有逐武器临时解锁广告奖励；完整观看一次且收到真实有效奖励回调后，发放固定金币，可用于任意金币商品。
- 广告由玩家主动选择；金币不足的购买界面可进入赚金币入口；保留无启动、无自动弹窗、无强制插屏广告的原则。
- 两次成功广告奖励之间有冷却间隔，界面显示剩余时间；NEW、后台、重启不能重置。广告资格与冷却由客户端根据可信服务器时间基准及本地持久化记录判定，禁止依赖设备墙钟。失败、取消、未获奖励不发金币；同一请求 ID 重复或过期回调不得重复结算。
- 原生继续负责真实广告展示及可关联的 earned 回调，H5 统一决定奖励规则；正式桥接、广告配置、同意管理和真机验收需在实现阶段完成。开发预览仅模拟，不得触发真实支付或广告。

### 2026-12-14 补充：金币入口、购买金币界面与本地广告冷却（所有者确认）

- 不在主战场右上角或其他区域常驻显示余额，避免遮挡虫子、影响攻击。点击底部小箭头展开现有武器及功能工具菜单后，在该菜单左上角显示金币图标及当前余额；收起菜单时一同隐藏。
- 直接点击金币余额区域打开独立的金币购买界面（付费墙），无需另设加号。金币余额随真实结算刷新，菜单收起不影响奖励入账。
- 付费墙提供多个真实货币内购金币包，清晰展示每档金币数量和商店本地化价格；具体档位及价格见第四节；商品 ID 已确认，两端统一，见第四节。此项替代此前首发不设金币充值的规划；钻石充值及武器升级仍不在首发范围。内购凭证校验、幂等发币与持久化在实施阶段设计。
- 付费墙左上角提供玩家主动点击的“免费看广告拿金币”入口，明确显示本次奖励金币数。可观看时点击才展示激励广告；冷却未结束时显示下一次可观看的倒计时，点击提示还需等待多久，不播放广告。
- 冷却时长为 10 分钟，每次有效广告奖励 50 金币，两项集中配置。首发采用原生 AdMob SDK 有效 earned 回调触发客户端直接发放，H5 统一按固定规则结算。广告请求前本地检查可信时间和冷却，持久化唯一请求 ID；有效奖励到账时原子保存余额、已结算 ID 与下次可观看时间，防止重复回调、重入、重启及 NEW 重置。取消、未获奖励、无广告或加载失败不发币，不开始新的成功奖励冷却；已获得奖励不得仅因广告关闭异常或重启而丢失。所有广告入口共享冷却及同一奖励规则。回前台仅按时间基准有效性决定是否重新同步，不依赖设备墙钟。首发不采用 AdMob 服务端奖励验证（SSV），不新增广告验证服务器、广告 D1 记录、逐广告 HTTP 校验或为广告强制登录；接受客户端回调被高级工具篡改的残余风险。缺乏可信时间时不得绕过本地冷却；普通离线游戏不受影响。
- 金币充值档位、价格与两端统一商品 ID 均已确认。

## 三、金币商品与武器权益

- 免费：SMG、HAMMER；BUGS 是免费辅助功能。
- 其余九种武器按独立金币价格购买，余额不足不得扣款；成功购买后原子结算扣币与永久权益。重复点击或已拥有商品不得重复收费。
- 以下为所有者本轮确认的武器定价，由统一商品配置管理，不在各平台或各界面重复硬编码。

| 武器 | 已确认金币价格 |
| --- | ---: |
| SMG 机枪 | 免费 |
| HAMMER 锤子 | 免费 |
| DRILL 电钻 | 180 |
| BOMB 炸弹 | 350 |
| FREEZE 冷冻枪 | 150 |
| SAW 电锯 | 200 |
| SHOTGUN 霰弹枪 | 450 |
| FLAMETHROWER 火焰喷射器 | 500 |
| ACID 腐蚀枪 | 220 |
| LASER 激光枪 | 250 |
| TESLA 特斯拉 | 300 |
| 九种合计 | 2600 |

- 旧版一次性永久解锁全部武器商品 `com.hao.screendestroyer.unlockall`（非消耗型）暂时停用销售功能（2026-12-14 所有者确认）。后续 Codex 实施时仅在 H5 层注释或集中关闭该商品的展示、旧购买入口、报价查询及新购买调用，设置菜单和武器购买弹窗均不得再向玩家展示该旧商品，也不得由 H5 发起旧商品新购买；保留可恢复的旧实现，不删除代码，为未来可能重新启用留余地。
- 此项停用不得修改或删除 iOS/Android 原生旧商品接口、桥接协议、原生购买实现或商品 ID，也不操作 App Store Connect / Google Play 后台下架或删除旧商品。保留旧版已购权益、恢复购买、既有交易回调及兼容处理；不得清除已购状态、重复收费或影响其他广告、武器、游戏功能。已有用户权益及未来新增武器的具体权益口径须遵守既有承诺。新增四档金币商品所需的原生接口扩展属于独立的后续实现范围，不得以此项停用为由删除旧接口。
- 本轮只登记需求，不注释或修改任何实际代码、不执行构建部署或商店变更；待本轮商业化讨论全部结束，再把全部已确认的经济、界面、时间、广告、内购及兼容要求统一整理为一份 Codex 开发任务，由所有者交给 Codex 实施。
- NEW、换模式、退出或正常覆盖安装不清除钱包和已购武器；跨设备同步、卸载后恢复的方案及其限制需明确，不能仅靠本地持久化承诺跨设备恢复。
- 钱包、交易、奖励资格、广告冷却、商品目录、购买权益独立于单局游戏状态，统一管理，具备幂等结算、异常恢复与版本迁移能力。H5 管理产品规则，原生负责必要的持久化、商店和广告能力，两个平台不复制一份独立经济规则。

## 四、已确认经济参数与轻量服务器时间方案（2026-12-14）

| 参数 | 已确认数值 |
| --- | --- |
| 新玩家初始金币 | 100（一次性） |
| 每次激励广告奖励 | 50 金币 |
| 广告成功奖励冷却 | 10 分钟 |
| 奖励虫滚动分配窗口 | 60 秒 |
| 每个滚动窗口最多标记 | 3 只 |
| 每只奖励虫金币数 | 5 |
| 同时存活奖励虫上限 | 2 只 |
| 武器价格 | 见上表，九种合计 2600 金币 |

### 本地经济与可信时间

- 首发采用轻量本地经济系统：奖励虫资格、分配限制、玩家击杀发币及金币购买武器均在本地计算、结算并持久化；不逐虫访问服务器，也不定期上传击杀记录、金币变动或武器购买记录，不为普通游戏过程建立服务端钱包或结算接口。
- 统一时间来源为 Identity Center 的 Cloudflare Workers 正式公共接口 `GET https://idcenter.nbn369.com/api/time`（仓库 119shenhao/identity-center）。返回纯文本 Unix 毫秒时间戳，支持跨域、禁止缓存，不需登录、不访问 D1。不使用 Crime Life Simulator 自建服务器的时间接口，不新增时间服务。该接口于 2026-12-07 通过生产冒烟验收；游戏接入及真机测试尚未完成。
- 时间同步只获取时间。启动时异步获取一次，持续前台游戏每 10 分钟同步一次，回前台仅在时间基准过期或失效时重新获取；共享在途请求，失败退避，不轮询每秒、不因 NEW 重置。客户端以服务器时间加单调时钟经过时间推算，禁用设备墙钟作为奖励计时依据。
- 广告冷却与奖励虫滚动窗口独立计时，共享上述时间基准。广告资格、防重与发放均由客户端按原生 SDK 有效奖励回调和本地可信时间记录处理；不采用广告 SSV。真实付费内购继续独立执行服务端验单；公共时间接口本身不承担广告或支付验单。具体内购身份、服务端适配与原生桥接仍待实施设计。
- 缺乏有效可信时间基准时不新增奖励虫、不绕过广告资格；普通游戏照常运行，已有奖励和余额保留。有效基准在短时断网情况下可用多久、异常恢复细节在实现阶段确认。客户端防篡改不是绝对安全，不为单机灭虫行为增设高频服务器校验。
- 武器购买弹窗显示武器、价格、现有余额、购买武器、看广告赚金币、购买金币及取消；余额不足时禁用购买，不另显示差额；奖励到账后刷新余额，由玩家主动确认购买，不自动扣款。金币商店沿用已确认的紫蓝霓虹玻璃风格，无底部说明区；广告可用时正常显示观看入口，不显示冷却倒计时，冷却时整块灰显但仍可点，显示倒计时并弹出实时剩余等待时间提示，不播放广告。具体充值档位见本节下方；此前示意图中数值不作为商品配置。

### Cloudflare 请求量与成本说明（非游戏逻辑）

- 正常连续游戏每小时约 6–7 次时间请求；额外启动、恢复、失败重试等另计。按每人每天连续游戏一小时、7 次估算，1000 / 5000 / 10000 日活分别约 7000 / 35000 / 70000 次时间请求/日；不是全账号总用量。
- 按 2026-12-14 核对的 [Cloudflare 官方 Workers 定价](https://developers.cloudflare.com/workers/platform/pricing/)：免费版每日 100000 次请求，账号共享；付费 Standard 每月最低 5 美元，包含 1000 万次请求，超出每百万次 0.30 美元，通常无每日请求数量上限；CPU 及其他服务费用按官方规则另计。
- 首发保持免费套餐及 10 分钟同步周期，观察整个账号实际用量后再决定是否升级，不自动开通付费。时间接口不消耗 D1 读写额度，但消耗 Workers 请求额度。此处仅为容量规划说明，不硬编码套餐额度或价格，不修改游戏逻辑。

### 四档消耗型金币商品（所有者确认）

| 档位 | 中文显示名称 | 内部参考名称（建议） | 固定商品 ID（已确认，iOS/Android 共用） | 当前发放金币 | 美国区目标价 |
| --- | --- | --- | --- | ---: | ---: |
| handful | 一把金币 | Handful of Coins | com.hao.screendestroyer.coins.handful | 200 | USD 0.99 |
| small_bag | 一小袋金币 | Small Bag of Coins | com.hao.screendestroyer.coins.small_bag | 650 | USD 2.99 |
| large_bag | 一大袋金币 | Large Bag of Coins | com.hao.screendestroyer.coins.large_bag | 1200 | USD 4.99 |
| chest | 一箱金币 | Chest of Coins | com.hao.screendestroyer.coins.chest | 2600 | USD 9.99 |

- 首发仅四档，均为可重复购买的 CONSUMABLE。金币发放数量由统一版本化配置管理，商品 ID、商店显示名称及说明均不含金币数量或价格；实际购买前游戏必须明确显示本次准确发放数量和平台返回的本地化价格。数量变化不得误导消费者或绕过平台审核要求；已支付及待处理交易的发放规则需要保持一致并幂等。上述四个商品 ID 已经所有者确认，iOS 与 Android 共用完全相同的 ID 和金币数量配置；创建前只核查商店可用性及已有商品冲突，不擅自改名，遇冲突报告。既有 unlockall 商品的权益迁移规则不变。
- 本地化取价（所有者确认）：沿用两个原生工程既有商店取价机制，扩展查询全部四个消耗型商品，按 productId 返回及匹配各自价格。iOS 使用 StoreKit 的 price 与 priceLocale 生成 localizedPrice；Android 使用 Google Play Billing 的 getFormattedPrice()，并保留实际数值及 currencyCode（如需要）。H5 直接显示各商品商店返回的 localizedPrice，不根据游戏语言或设备地区猜测币种，不硬编码 USD 目标价，不自行换算汇率。启动异步预取，查询失败或商店未就绪时允许重试，不阻塞普通游戏；未获得有效报价的商品禁止购买，不以美元参考价兜底；避免跨启动使用过期报价，商店地区或报价变化时重新查询。两端实际商店商品与真机报价仍待实施及验收。
- App Store Connect API：创建时关联真实 App Apple ID（不是 Bundle ID），提供内部参考名称、productId、CONSUMABLE；随后按当前 API 配置商品版本、本地化 name/description/locale、美国区基准价格与实际 pricePoint ID、销售地区与新增地区策略、审核截图、必要审核备注；推广图片可选。首次内购按苹果要求与适用 App 版本一起提交。价格、地区和审核素材以真实后台及游戏为准，暂不调用写入接口。建议覆盖应用可合法销售地区、新增地区自动销售；具体可售范围待确认。截图须为真实完成后的金币商店/购买流程；审核备注说明金币用途、进入商店方法及交易流程，不包含虚构信息。
- 以现有 src/locales/ui.ts 的 30 个语言为唯一覆盖基准；四档各提供 30 组 name 和 description，共 120 组。下表每个商品单元为“显示名称 / 描述”，不是要将斜线合并上传的单一字段。同一语言的通用用途说明允许四档复用；所有文案均不含实际发放量或价格。英文用 en-US，挪威语 nb 映射 no；其他地域映射见表。使用 API 前核对当前 IAP 版本接口接受的 locale 枚举、字段长度及后台现有记录，遇不支持的代码或冲突应停止报告，不默默跳过语言。显示名称 2–30 字符、说明最多 45 字符，须逐项检查。以下为供后续配置的本地化初稿，提交前进行语言与真机审核；未进行母语人工审校。
- 官方参考：[内购信息及字段限制](https://developer.apple.com/help/app-store-connect/reference/in-app-purchases-and-subscriptions/in-app-purchase-information/)；[支持语言](https://developer.apple.com/help/app-store-connect/reference/app-information/app-store-localizations/)；[内购版本 API](https://developer.apple.com/documentation/appstoreconnectapi/working-with-in-app-purchase-versions)。

| 游戏 locale | App Store locale（待 API 最终核验） | 一把金币 | 一小袋金币 | 一大袋金币 | 一箱金币 |
| --- | --- | --- | --- | --- | --- |
| en | en-US | Handful of Coins / A handful of coins to unlock weapons. | Small Bag of Coins / A small bag of coins to unlock weapons. | Large Bag of Coins / A large bag of coins to unlock weapons. | Chest of Coins / A chest of coins to unlock weapons. |
| zh-Hans | zh-Hans | 一把金币 / 一把用于解锁武器的金币。 | 一小袋金币 / 一小袋用于解锁武器的金币。 | 一大袋金币 / 一大袋用于解锁武器的金币。 | 一箱金币 / 一箱用于解锁武器的金币。 |
| zh-Hant | zh-Hant | 一把金幣 / 一把用於解鎖武器的金幣。 | 一小袋金幣 / 一小袋用於解鎖武器的金幣。 | 一大袋金幣 / 一大袋用於解鎖武器的金幣。 | 一箱金幣 / 一箱用於解鎖武器的金幣。 |
| ja | ja | ひと握りのコイン / 武器のアンロックに使えるコイン。 | 小袋のコイン / 武器のアンロックに使えるコイン。 | 大袋のコイン / 武器のアンロックに使えるコイン。 | 宝箱のコイン / 武器のアンロックに使えるコイン。 |
| ko | ko | 한 줌의 코인 / 무기 잠금 해제에 사용하는 코인입니다. | 작은 코인 주머니 / 무기 잠금 해제에 사용하는 코인입니다. | 큰 코인 주머니 / 무기 잠금 해제에 사용하는 코인입니다. | 코인 상자 / 무기 잠금 해제에 사용하는 코인입니다. |
| es-MX | es-MX | Puñado de monedas / Monedas para desbloquear armas. | Bolsa pequeña de monedas / Monedas para desbloquear armas. | Bolsa grande de monedas / Monedas para desbloquear armas. | Cofre de monedas / Monedas para desbloquear armas. |
| pt-BR | pt-BR | Punhado de moedas / Moedas para desbloquear armas. | Saco pequeno de moedas / Moedas para desbloquear armas. | Saco grande de moedas / Moedas para desbloquear armas. | Baú de moedas / Moedas para desbloquear armas. |
| fr | fr-FR | Poignée de pièces / Pièces pour débloquer des armes. | Petit sac de pièces / Pièces pour débloquer des armes. | Grand sac de pièces / Pièces pour débloquer des armes. | Coffre de pièces / Pièces pour débloquer des armes. |
| de | de-DE | Handvoll Münzen / Münzen zum Freischalten von Waffen. | Kleiner Münzbeutel / Münzen zum Freischalten von Waffen. | Großer Münzbeutel / Münzen zum Freischalten von Waffen. | Münztruhe / Münzen zum Freischalten von Waffen. |
| ru | ru | Горсть монет / Монеты для разблокировки оружия. | Малый мешок монет / Монеты для разблокировки оружия. | Большой мешок монет / Монеты для разблокировки оружия. | Сундук монет / Монеты для разблокировки оружия. |
| it | it | Manciata di monete / Monete per sbloccare armi. | Sacchetto di monete / Monete per sbloccare armi. | Sacco grande di monete / Monete per sbloccare armi. | Forziere di monete / Monete per sbloccare armi. |
| tr | tr | Bir avuç altın / Silahların kilidini açmak için altın. | Küçük altın kesesi / Silahların kilidini açmak için altın. | Büyük altın kesesi / Silahların kilidini açmak için altın. | Altın sandığı / Silahların kilidini açmak için altın. |
| id | id | Segenggam koin / Koin untuk membuka senjata. | Kantong koin kecil / Koin untuk membuka senjata. | Kantong koin besar / Koin untuk membuka senjata. | Peti koin / Koin untuk membuka senjata. |
| vi | vi | Một nắm xu / Xu dùng để mở khóa vũ khí. | Túi xu nhỏ / Xu dùng để mở khóa vũ khí. | Túi xu lớn / Xu dùng để mở khóa vũ khí. | Rương xu / Xu dùng để mở khóa vũ khí. |
| th | th | เหรียญหนึ่งกำมือ / เหรียญสำหรับปลดล็อกอาวุธ | เหรียญถุงเล็ก / เหรียญสำหรับปลดล็อกอาวุธ | เหรียญถุงใหญ่ / เหรียญสำหรับปลดล็อกอาวุธ | เหรียญหนึ่งหีบ / เหรียญสำหรับปลดล็อกอาวุธ |
| hi | hi | मुट्ठी भर सिक्के / हथियार अनलॉक करने के लिए सिक्के। | सिक्कों की छोटी थैली / हथियार अनलॉक करने के लिए सिक्के। | सिक्कों की बड़ी थैली / हथियार अनलॉक करने के लिए सिक्के। | सिक्कों का संदूक / हथियार अनलॉक करने के लिए सिक्के। |
| ar | ar-SA | حفنة من العملات / عملات لفتح الأسلحة. | كيس عملات صغير / عملات لفتح الأسلحة. | كيس عملات كبير / عملات لفتح الأسلحة. | صندوق عملات / عملات لفتح الأسلحة. |
| pl | pl | Garść monet / Monety do odblokowywania broni. | Mały worek monet / Monety do odblokowywania broni. | Duży worek monet / Monety do odblokowywania broni. | Skrzynia monet / Monety do odblokowywania broni. |
| nl | nl-NL | Handvol munten / Munten om wapens vrij te spelen. | Kleine zak munten / Munten om wapens vrij te spelen. | Grote zak munten / Munten om wapens vrij te spelen. | Kist met munten / Munten om wapens vrij te spelen. |
| uk | uk | Жменя монет / Монети для розблокування зброї. | Малий мішок монет / Монети для розблокування зброї. | Великий мішок монет / Монети для розблокування зброї. | Скриня монет / Монети для розблокування зброї. |
| ms | ms | Segenggam syiling / Syiling untuk membuka kunci senjata. | Beg syiling kecil / Syiling untuk membuka kunci senjata. | Beg syiling besar / Syiling untuk membuka kunci senjata. | Peti syiling / Syiling untuk membuka kunci senjata. |
| sv | sv | En handfull mynt / Mynt för att låsa upp vapen. | Liten myntpåse / Mynt för att låsa upp vapen. | Stor myntpåse / Mynt för att låsa upp vapen. | Myntkista / Mynt för att låsa upp vapen. |
| da | da | En håndfuld mønter / Mønter til at låse våben op. | Lille møntpose / Mønter til at låse våben op. | Stor møntpose / Mønter til at låse våben op. | Møntkiste / Mønter til at låse våben op. |
| nb | no | En håndfull mynter / Mynter for å låse opp våpen. | Liten myntpose / Mynter for å låse opp våpen. | Stor myntpose / Mynter for å låse opp våpen. | Myntkiste / Mynter for å låse opp våpen. |
| fi | fi | Kourallinen kolikoita / Kolikoita aseiden avaamiseen. | Pieni kolikkopussi / Kolikoita aseiden avaamiseen. | Suuri kolikkopussi / Kolikoita aseiden avaamiseen. | Kolikkoarkku / Kolikoita aseiden avaamiseen. |
| cs | cs | Hrst mincí / Mince k odemykání zbraní. | Malý váček mincí / Mince k odemykání zbraní. | Velký váček mincí / Mince k odemykání zbraní. | Truhla mincí / Mince k odemykání zbraní. |
| ro | ro | Un pumn de monede / Monede pentru deblocarea armelor. | Săculeț mic cu monede / Monede pentru deblocarea armelor. | Săculeț mare cu monede / Monede pentru deblocarea armelor. | Cufăr cu monede / Monede pentru deblocarea armelor. |
| hu | hu | Maréknyi érme / Érmék fegyverek feloldásához. | Kis zsák érme / Érmék fegyverek feloldásához. | Nagy zsák érme / Érmék fegyverek feloldásához. | Érmés láda / Érmék fegyverek feloldásához. |
| el | el | Μια χούφτα νομίσματα / Νομίσματα για ξεκλείδωμα όπλων. | Μικρό σακούλι νομισμάτων / Νομίσματα για ξεκλείδωμα όπλων. | Μεγάλο σακούλι νομισμάτων / Νομίσματα για ξεκλείδωμα όπλων. | Σεντούκι νομισμάτων / Νομίσματα για ξεκλείδωμα όπλων. |
| he | he | חופן מטבעות / מטבעות לפתיחת כלי נשק. | שקית מטבעות קטנה / מטבעות לפתיחת כלי נשק. | שקית מטבעות גדולה / מטבעות לפתיחת כלי נשק. | תיבת מטבעות / מטבעות לפתיחת כלי נשק. |

## 五、未来钻石与武器升级（不在首发实施范围）

- 钻石只通过真实货币内购获得；不通过广告、击杀、金币兑换或普通游戏奖励获取。
- 已拥有的武器使用钻石永久升级，提升性能（伤害、范围、速度或特殊能力），并增加可辨识的攻击特效、音效、外观及造型变化。
- 基础武器无需付费升级亦具有完整体验及通关能力。等级数量、各级价格、属性及美术方案另行设计；不提前实现或销售未完成内容。

### 经济数据安全与防篡改（2026-12-14 所有者确认）

- 首发建立可复用的统一经济管理及安全数值模块，保护所有经济相关数据，而非仅保护金币余额：货币余额、初始金币、武器及未来商品的价格和已购权益、灭虫与广告奖励量、内购 SKU 对应发放量、奖励虫分配时间窗口/频率/同时存活上限、广告冷却和可信时间记录、奖励资格、订单及已结算标识等。未来钻石和升级系统可复用此机制，不在本次提前实现。
- 采用轻量内存随机编码与完整性校验，降低普通内存修改器直接搜索和修改数值的成功率；避免长时间以明文普通整数存放关键运行状态，UI 仅取得所需展示值；经济配置亦纳入校验，不能由任意模块直接写入。集中管理金币增减、商品购买和奖励/充值结算，不允许旁路。
- 首发存档边界（所有者确认）：游戏尚未正式发布，新经济系统从第一版即使用受保护的全新存档结构。无需兼容、读取、识别、转换或迁移旧版明文金币存档及开发期旧经济数据；不为旧格式保留降级读写通道。首次正常初始化按既定规则一次性发放 100 金币，已初始化存档不得因校验失败被当作新玩家反复发放。此项不影响旧版非消耗型内购接口及已购权益保留要求，也不授权清理其他游戏设置或无关存档。后续正式版本之间的受保护存档升级、覆盖安装、异常恢复及真实订单安全仍须考虑。
- 持久化使用带完整性认证的加密或等效可验证保护，原生密钥优先由 iOS Keychain / Android Keystore 管理，不在公开 H5 硬编码密钥或服务端秘密。余额、永久权益、奖励及交易去重状态需原子保存，考虑损坏、进程中断、覆盖安装和版本迁移。检测异常时不得静默清空真实付费权益或重复发放；恢复/备份细节由 Codex 参照成熟方案设计。禁止仅凭本地加密宣称绝对防作弊或可防高级 Hook、重打包、回滚。
- 保护范围仅限经济相关数据，不对普通虫子坐标、粒子、动画、伤害渲染及其他非经济热路径普遍加密；在必要的经济读取、写入和结算边界校验，不每帧做加解密，不为本地经济增加高频网络请求。验收须检查错误/负数/溢出、改价、改奖励量、篡改冷却、重复回调、存档异常和实际性能。
- 真正付费的四档消耗型商品仍须使用服务端真实验单；Codex 优先参照所有者指定的三个配套成熟项目的服务端、H5、iOS 和 Android 支付/存档实现及测试，不另起炉灶；私有参考项目的具体标识仅在交付任务中提供。核对商品、应用、环境、订单、购买状态及发放量，持久化待处理订单和凭证，验单后原子到账，到账后完成 StoreKit 交易或 Google Play 消费确认；支持断网、退出、重试、重复通知及退款/撤销等异常处理，按平台规则独立验收。参考工程的现有验证不能代替本游戏实测。公共时间接口不作为验单服务；不把普通游戏金币钱包迁移到服务器。

## 六、实现与验收边界

- 此次文档提交不授权实现代码、原生改动、商店配置、部署或上架。后续开发任务须按项目既有 CI-first、L1/L2/L3 授权规范实施。
- 测试覆盖奖励资格、出生来源、五级及普通虫、玩家与生态死亡归因、隐藏回归、重复死亡、时间窗口与存活上限、重开及重启、广告失败/取消/重放、购买扣款原子性、余额不足、已有权益迁移、30 语言、真机广告与恢复能力、奖励表现及既有游戏回归。
- 正式发行前需核验原生钱包持久化、旧购买权益（如有）、实际广告以及覆盖安装；未运行的验证不得宣称已通过。

---

## 历史方案（当前旧版实现，仅供迁移参考）

以下保留旧版契约与原始记录，便于识别现行代码及迁移接口。其临时广告解锁、全部武器内购规则不再作为新经济系统需求。新桥接协议须在实施阶段另行明确。

### 武器解锁开发任务（H5 与原生契约）
- 仅锤子、SMG 免费；BUGS 是辅助功能，不锁定。其余武器点击后展示明确的自愿激励广告入口、永久解锁、取消。无启动/结算/自动插屏广告。
- 广告奖励只授权指定武器，保留至游戏页面运行结束。NEW、切后台不清除。取消、失败、无奖励不授权。
- 一次性非消耗商品暂定 ID `com.hao.screendestroyer.unlockall`，商店美国区初始 $0.99，实际 UI 仅显示商店返回 localizedPrice，不写死、不换算、无跨启动价格缓存。启动异步预取，不阻塞正常游戏；失败退避重试、联网及重开窗口重试。没有价格禁止购买。
- 永久权益由原生确认与持久化，启动读取、恢复购买、购买成功刷新，不由 H5 自行写入；真实支付、广告与退款验证待原生和商店测试。
- Android 计划使用 jsbridge_android：isAllWeaponsOwned():boolean、isBillingReady():boolean、queryProductPrices()、purchaseUnlockAll()、restoreUnlockAll()、prepareRewardedAd()、showRewardedAd(weapon,requestId)。回调均 JSON 字符串：fromAndroid_GooglePlayProductsInfo({products:[{productId,localizedPrice}]}), fromAndroid_GooglePlayResult({code:0/1/2}), fromAndroid_UnlockAllRestoreResult({success:"1"/"0",code}), fromAndroid_RewardedResult({weapon,requestId,earned:boolean})。广告在关闭后回传是否真实获得奖励，必须关联请求 ID，不得因单纯关闭而授权。fromAndroid_BillingReady() 在支付服务就绪时调用。原生需要在首次查询、恢复、失败/取消时可靠回调；广告不得自动展示。
- H5 无原生桥的公开预览保持全武器自由试玩，避免阻断既有自动化。原生版本应接齐接口后再发布。当前阶段只改 H5，不构建 APK、不修改 Android/iOS。iOS 桥接另行实现。
- 验收：30语言、独立解锁、重启重锁、NEW不重锁、拒绝错误商品或缺失价格、未获奖励不解锁、同一请求防重入；CI 执行既有 release test/build；真实广告/商店在原生阶段验收。

- iOS implements the same Bridge methods on `window.jsbridge_ios`, synchronously injected before H5 starts. Equivalent JSON-string callbacks: `fromiOS_ProductPrice`, `fromiOS_PurchaseResult`, `fromiOS_RestoreResult`, `fromiOS_RewardedResult`, `fromiOS_BillingReady`. Native updates cached ownership before callbacks; vibration uses `jsbridge_ios.vibrate(ms)` and honors the H5 setting. Browser and Android behavior remain unchanged.

## 2026-12-15 实施索引
首节为当前基准。src/economy/core.ts 的 packs 包含六项 active 和一项历史补单，rubyPrices 从金币价格派生。scripts/store-copy.mjs 从两张本地化表只导出在售 180 组。开发预览与内置入口共用钱包。上线前核对两端后台、真实取价、验单服务与真机交易，不以预览为支付证明。

## 2026-12-15 击杀奖励临时余额与音效（最新补充）
- 2026-12-15 所有者确认奖励金币反馈：保留符合资格的虫子击杀、原爆金币及自动飞行表现与现有爆金币音效。金币最后飞抵左下角时显示击杀前金币余额，数字用 500ms 连续逐整数增长至真实结算后的余额（如 100→115），增长过程播放同风格、独立的短促金币计数音效并与数字变化同步；从飞抵显示计时 5000ms 后开始淡出，淡出建议 300ms。连续奖励合并未完成的计数并从当前显示值增长至新余额，重新计时；显示或淡出期间点击临时余额仅展开现有底部菜单并播放原菜单点击声，菜单内钱包点击商城的既有行为不变。提示消失后不拦截攻击；非永久 HUD，不新增红宝石提示。音效尊重 SOUND、横屏、后台及暂停，不积压补播；NEW/打开菜单/退出中止临时表现，不取消、不延迟、不重复实际已持久化的奖励。现有金币资格、奖励量、双货币及购买/广告逻辑不变。
本节仅覆盖此前“仅菜单展开时显示余额”中的击杀奖励临时提示例外；商店及菜单仍显示真实余额。


### 2026-12-16 Native commerce integration candidate
Owner approved removal of fake checkout and fake rewarded-ad completion. The development panel remains independent. A preview with an explicitly enabled native testCommerce bridge uses its shared profile; an ordinary browser retains gameplay preview but cannot purchase or earn ad rewards. iOS auto-verifier requests use env=auto only when the native bridge advertises autoEnvironment; server-verified responses must still match the isolated wallet environment. Android fixed-environment verification is unchanged. The source candidate is not evidence of real purchase, service deployment or native ad acceptance.


### Owner decision: reuse existing H2Pay Apple receipt verification
Use the existing online H2Pay form contract from Casino Life Simulator (native StoreKit receipt and transaction ID, stable request_id, bundle_id, product_id, receipt, openid). No server changes. Persist the original receipt until durable credit and StoreKit finalization, reject mismatched environment/transaction or duplicate requests. H2Pay cached results are not a refund recheck API; no periodic refund claim is made for this route. Android transport remains unchanged. Native candidate and actual sandbox purchase must be verified independently.

## 2026-12-16 开发者测试广告冷却开关（所有者确认）

- DEV/developer-preview 的开发者面板增加「跳过广告冷却」按钮，默认关闭，仅当前页面会话有效；重新加载恢复关闭。只在原生测试商务桥明确允许时可开启，独立浏览器及不支持的原生壳不模拟广告奖励。开启后跳过商城倒计时和钱包发起广告的 10 分钟资格限制，但仍需可信时间、真实 AdMob 测试广告 earned 回调、唯一请求、持久化、防重及在途互斥。每次成功仍奖励 50 金币并记录正常冷却截止时间；关闭后立即恢复该截止时间，失败或取消不清除冷却、不发币。已发起的有效测试订单可在重载后恢复。
- 正式 H5 构建必须排除面板及开关，正式包始终执行 10 分钟限制；原生广告配置、内购、统一钱包和正式发行流程不变。iOS Pages/LAN 已有测试商务桥及共享钱包；尚未提供该桥的平台不开启此能力。L1 回归覆盖默认关闭、连续奖励、关闭恢复、无可信时间、失败、防重与正式钱包拒绝绕过；真机广告展示仍需实际验收。

### 2026-12-16 商城充值反馈（所有者确认）
H5 商城状态文字增大、加粗，处理中三个点每300ms按1→2→3循环（减少动态效果偏好下静态）。依真实原生购买回调、服务端验单与钱包持久化区分发起支付、确认支付、发放金币/红宝石、充值成功、取消及失败。仅真实新入账触发对应独立音效与顶部余额500ms增长，重复回调不重播；后台静默。保留全部原生桥协议、商品、验单、订单幂等和交易环境标识及唯一钱包，不修改原生代码。30语言；默认 L1，实际支付及视觉音效待真机验收。

## 正式存档 V1 与唯一钱包（2026-12-17，优先于旧规则）

仅用 main 开发和发布。每个安装实例或独立 Web 同源作用域只有一个钱包，所有货币由 H5 统一管理。禁止按开发、生产、测试、加载地址或业务另建钱包，原生不得维护独立余额。支付环境随交易记录，保留验单、奖励核验、幂等与恢复购买。三端共用同一业务结构，底层独立，原生存储只读写通用不透明数据，禁止解释业务字段或新增业务专用接口。新业务原则上只改 H5。

正式起点为 schemaVersion=1。上线前测试档不导入。从 V1 起永久兼容全部已发布结构，逐版迁移并验证资产和权益，保留未知字段。读写异常、迁移失败或未来版本不得清空、覆盖或重新初始化。iOS 最低 15.0，未经所有者确认不得提高。详见 docs/SAVE.md。
