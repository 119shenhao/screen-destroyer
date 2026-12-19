# 正式 V1 存档和设备验收

## 权威数据与提交
每个安装实例只有一个 H5 钱包。src/economy/start.ts 建立一次实例，src/economy/core.ts 串行处理虫子、广告、商店、兑换、退款和解锁。余额动画仅显示。src/profile.ts 接到 src/save.ts 的同一存储协议。交易环境和验单结果随订单保存，不选择文件。Pages、LAN 和内置 H5 在同一应用内共享全部记录。调试入口能接触相同资产，只在可信开发网络使用。正式包只允许内置入口。独立 Web 按浏览器同源隔离，无云同步。身份与存档生命周期独立。

| 记录 | 字段、类型及初值 |
| --- | --- |
| 共同字段 | schemaVersion 为整数 1，revision 为正安全整数，从 1 开始。 |
| profile | balance 100、rubies 0、lastTime 和 adUntil 均为 0，均非负安全整数。owned 为不重复武器 ID 数组，marks 为奖励时间数组，均为空。可选 adRequest/adPaid 为请求 ID，owner 为 UUID，orders 为带平台、环境、凭证和处理状态的订单数组，support 为绑定与已兑 ID 集合。未发生时省略。 |
| outbox | items 默认为空数组，首次入队才写入。包含反馈 ID、请求数据、重试和确认状态，通过 grant_id 与钱包幂等衔接。 |
| settings | language 默认 system，hint 默认 false，icons、sound、vibration 默认 true。合并连续设置变更。 |

资产和去重记录、扣款和武器所有权每组各在一个 profile 中原子写入，确认后才更新内存和通知。系统广告回调日志只暂存 SDK 请求 ID。iOS 支付模块保留 StoreKit 交易归属与结束校验，读取已确认快照，不另存余额。合法非消耗型恢复仍由平台处理。局内状态、照片像素及开发面板临时开关不保存。

## 通用协议与故障
storageProtocol() 返回 1，代表统一桥接能力，与业务 schemaVersion 独立。主框架调用 kv(key, JSON.stringify(request))。键仅小写 ASCII、数字、短横和下划线，共 1–96 字符。get 请求仅含 op，set 另带上次 token 和字符串 value，remove 带 token。返回 {token,value}，旧 Android WebView 返回其 JSON 字符串。仅空 token 和 null 表示从未创建。删除返回新 token 和 null，保护记录禁止以此重新初始化。冲突、超时、桥缺失、无效回包、容量不足均按未确认处理，暂停相关写入并重启重读，禁止切换后端。不得记录明文凭证。

iOS 使用 Application Support、文件保护、原子替换和 SHA-256。Android 使用 noBackupFilesDir、AndroidKeyStore AES-256-GCM、文件名附加认证和 AtomicFile。Web 使用 IndexedDB sd-release 库 records 事务、AES-GCM 和同代标记。Web 密钥同库，不能防御同源恶意脚本。原生串行化，Web 事务比较令牌。每次保留两个同代副本，单份损坏读另一份，整文件截断或两份损坏时停止写入，不回滚旧余额。强杀只保证确认提交。卸载、清应用数据、删站点数据不保证恢复。无云端账本时无法识别外部整体回滚的有效旧文件。

## 升级规范
本次一次性更换稳定存储命名空间。旧测试文件和旧 Keychain 数据不再读取或合并，无启动扫描和反复清理。以后版本保持物理名称，按序追加升级函数，先在副本变换、校验、比较令牌、提交和复读。保留未知字段与原权益，禁止高版本降写、读取异常重置。新增独立业务使用通用记录，涉及资产的关联状态放在 profile。iOS 15.0 为下限，未经授权不得提高。

## 测试报告与剩余验收
Node 覆盖三端协议替身、同一安装换入口、正式 V1 初值、V1→V2→V3 构造迁移、失败及未来版本、未知扩展、临时宠物增查改删、反馈持久化、双币消费、订单和广告重放、并发冲突、单副本损坏、写入中断和桥超时。临时业务仅存在于测试。完整结果以对应提交 Actions 和交付报告为准。

仍需真机覆盖安装、清 WebView 资源缓存、切换来源、低存储、强杀和锁屏、离线重启、旧系统冷启动与触控、WebGL2 全武器、虫群、音频恢复、相册拍照、OpenID、测试设备广告、TestFlight、沙盒交易、验单、兑换和恢复购买。仅编译或测试替身不能证明上述行为。

壁纸使用独立 wallpaper-v1 键，存在有效 JPEG 时启用。长边最多 2048 像素，单键原子替换，恢复默认执行 remove。首帧等待设置与壁纸最多 3.5 秒，失败退回默认，不删除原记录。图标仍由 settings.icons 管理。

壁纸编辑 V2 沿用 wallpaper-v1 单键。兼容 JPEG data URL，编辑后原子保存 {version:2,src,crop:{x,y,z}}，x/y 是图像归一化中心，z 为 cover 的 1–4 倍。新图保留完整构图，长边上限 3200 且最多 600 万像素。低于 detail 目标线性分辨率 50% 提示，低于 25% 加强提示。任何分辨率均可点击完成，保存期间防止重复提交。图标继续使用 settings.icons。
