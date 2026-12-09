# 武器解锁开发任务（H5 与原生契约）
- 仅锤子、SMG 免费；BUGS 是辅助功能，不锁定。其余武器点击后展示明确的自愿激励广告入口、永久解锁、取消。无启动/结算/自动插屏广告。
- 广告奖励只授权指定武器，保留至游戏页面运行结束。NEW、切后台不清除。取消、失败、无奖励不授权。
- 一次性非消耗商品暂定 ID `com.hao.screendestroyer.unlockall`，商店美国区初始 $0.99，实际 UI 仅显示商店返回 localizedPrice，不写死、不换算、无跨启动价格缓存。启动异步预取，不阻塞正常游戏；失败退避重试、联网及重开窗口重试。没有价格禁止购买。
- 永久权益由原生确认与持久化，启动读取、恢复购买、购买成功刷新，不由 H5 自行写入；真实支付、广告与退款验证待原生和商店测试。
- Android 计划使用 jsbridge_android：isAllWeaponsOwned():boolean、isBillingReady():boolean、queryProductPrices()、purchaseUnlockAll()、restoreUnlockAll()、prepareRewardedAd()、showRewardedAd(weapon,requestId)。回调均 JSON 字符串：fromAndroid_GooglePlayProductsInfo({products:[{productId,localizedPrice}]}), fromAndroid_GooglePlayResult({code:0/1/2}), fromAndroid_UnlockAllRestoreResult({success:"1"/"0",code}), fromAndroid_RewardedResult({weapon,requestId,earned:boolean})。广告在关闭后回传是否真实获得奖励，必须关联请求 ID，不得因单纯关闭而授权。fromAndroid_BillingReady() 在支付服务就绪时调用。原生需要在首次查询、恢复、失败/取消时可靠回调；广告不得自动展示。
- H5 无原生桥的公开预览保持全武器自由试玩，避免阻断既有自动化。原生版本应接齐接口后再发布。当前阶段只改 H5，不构建 APK、不修改 Android/iOS。iOS 桥接另行实现。
- 验收：30语言、独立解锁、重启重锁、NEW不重锁、拒绝错误商品或缺失价格、未获奖励不解锁、同一请求防重入；CI 执行既有 release test/build；真实广告/商店在原生阶段验收。

- iOS implements the same Bridge methods on `window.jsbridge_ios`, synchronously injected before H5 starts. Equivalent JSON-string callbacks: `fromiOS_ProductPrice`, `fromiOS_PurchaseResult`, `fromiOS_RestoreResult`, `fromiOS_RewardedResult`, `fromiOS_BillingReady`. Native updates cached ownership before callbacks; vibration uses `jsbridge_ios.vibrate(ms)` and honors the H5 setting. Browser and Android behavior remain unchanged.
