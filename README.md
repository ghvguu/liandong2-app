# 联东内战 · 手机 App 外壳（Capacitor 8）

> ⚠️ **完全新手请先看《开始这里.md》**——那份是一步一步照着点的说明；这份是给懂技术的人看的参考文档。

> **一句话结论**：`index.html` 这条游戏**一行逻辑都不用重写**——它零外链、可离线、自带触屏手势与 980px 断点、canvas 已按 DPR 缩放，是"最适合直接套 WebView 壳"的那类网页。要改的是**容器层**，一共 9 处，全部已做完并打包在本目录里。

```
liandong-app/
├── www/                       ← Capacitor 的 webDir，同时也是 PWA 站点根目录
│   ├── index.html             ← 已打好补丁的 V15.R2（原逻辑 0 改动）
│   ├── manifest.webmanifest   ← PWA 用
│   ├── sw.js                  ← PWA 离线缓存（原生壳不注册）
│   └── icons/                 ← 192 / 512 / 512-maskable 图标
├── assets/logo.svg            ← 图标源文件（矢量，@capacitor/assets 直接吃）
├── tools/patch-mobile.mjs     ← 补丁器：以后游戏更新，重跑一次即可
├── capacitor.config.json
├── package.json
└── .github/workflows/android-debug.yml   ← 不用 Android Studio 的云构建
```

---

## 0. 三条路线，先选一条

| 路线 | 产出 | 成本 | 建议 |
|---|---|---|---|
| **Capacitor 8**（本工程） | `.apk` / `.aab` / `.ipa`，真正可下载安装 | Node 22 + JDK 21 + Android Studio Otter；iOS 另需 macOS + Xcode 26 + 99 刀/年 | ✅ 要"手机上能下载的 App"走这条 |
| **PWA** | 浏览器"添加到主屏幕"，离线可玩，有独立图标与全屏 | 0 元，只要有 HTTPS 静态托管 | ✅ 想先给同学玩、不想碰原生工具链走这条（本工程已配好） |
| Cordova / Tauri | 同为 APK | 前者是上一代方案，后者要 Rust 工具链 | ❌ 没理由选 |

两条路线**共用同一个 `www/`**，互不干扰。

---

## 1. 环境（Capacitor 8 的硬门槛，版本不对会直接构建失败）

| 组件 | 要求 |
|---|---|
| Node.js | **22+**（CLI 声明 `engines.node >= 22`） |
| JDK | **21** |
| Android Studio | **Otter 2025.2.1+** |
| Android SDK | `compileSdk / targetSdk 36`，`minSdk 24`，AGP 8.13，Gradle 8.14.3 |
| iOS（可选） | macOS + **Xcode 26+**，部署目标 iOS 15+（默认走 Swift Package Manager） |

> Android 15 起系统强制 edge-to-edge，Android 16 起连"退出"开关都没了；Capacitor 8 目标 SDK 就是 36，所以**刘海/状态栏/手势条的安全区必须自己吃**——见下面改动 ④。

---

## 2. 出 Android APK（5 条命令）

```bash
cd liandong-app
npm install
npx cap add android          # 生成 android/ 原生工程（只需做一次，之后要提交进仓库）
npm run assets               # 可选：用 assets/logo.svg 生成全部图标 + 启动图
npx cap sync                 # 把 www/ 拷进 android/app/src/main/assets/public
npx cap open android         # 打开 Android Studio
```

- **Debug 包**：Android Studio → `Build ▸ Build App Bundle(s) / APK(s) ▸ Build APK(s)`
  产物：`android/app/build/outputs/apk/debug/app-debug.apk`（直接传手机装就行，debug 签名）
  纯命令行等价写法：`cd android && ./gradlew assembleDebug`
- **正式包**：`Build ▸ Generate Signed App Bundle / APK…`（首次要新建 keystore）。
  ⚠️ **keystore 和密码务必存好**——丢了以后就没法用新版本覆盖升级，只能让所有人卸载重装。
- **改中文应用名**（config 里的 `appName` 故意用 ASCII `LianDongCivilWar`，避免 Xcode 工程名/路径带中文在某些环境炸掉）：
  - Android：`android/app/src/main/res/values/strings.xml` → `<string name="app_name">联东内战</string>`
  - iOS：`ios/App/App/Info.plist` → `CFBundleDisplayName`

**没有 Android Studio？** 把整个工程（含 `android/`）推到 GitHub，`.github/workflows/android-debug.yml` 会在每次 push 时自动打 debug APK，到 Actions 页面的 Artifacts 下载。

---

## 3. 改了哪 9 处（游戏逻辑 0 改动）

| # | 位置 | 改了什么 | 为什么 |
|---|---|---|---|
| ① | `<meta name="viewport">` | 加 `viewport-fit=cover, maximum-scale=1, user-scalable=no` | 让网页铺到刘海/状态栏下面（不铺就永远有一圈黑边），同时关掉网页自身的双指缩放（地图自己处理捏合） |
| ② | `<head>` | 追加 `theme-color`、`apple-mobile-web-app-*`、`manifest` 链接、图标链接 | 状态栏/启动底色一致；PWA 可安装 |
| ③ | 追加 `<style id="ld-app-css">` | `overscroll-behavior:none`、`touch-action:manipulation`、`user-select:none`、`-webkit-touch-callout:none`、`-webkit-tap-highlight-color:transparent` | 关掉 iOS 橡皮筋/下拉刷新、300ms 点击延迟、长按弹"复制/全选"、点击灰块 |
| ④ | 同上 | 新增 `--sat/--sab/--sal/--sar` 四个 `env(safe-area-inset-*)` 变量；`#app` 第一行 → `calc(52px + --sat)`；`#topbar` 加 `padding-top:--sat`；`#app` 加 `padding-bottom:--sab`；开始界面/弹窗 `.overlay` 四边加安全区 | 顶栏不再被状态栏/挖孔压住，底部按钮不再被手势条压住 |
| ⑤ | 同上 | `100vh → 100dvh`（带 `@supports` 回退）；`#mapwrap 46dvh`、`#panel 62dvh`、`.startbox 96dvh`、`#popupBox 92dvh` | 地址栏/手势条伸缩时不再把界面截掉半截 |
| ⑥ | 同上 | 触控热区：速度按钮 34px、地图按钮 42px、页签 40px、事件选项 46px、菜单项 46px | 原样式照鼠标做的，手机上 28px 的按钮拇指点不准 |
| ⑦ | 同上 | `@media (hover:none)` 里把 `:hover` 高亮还原 + `:active` 提亮 | 触屏没有 hover，点完会"粘住"高亮状态 |
| ⑧ | **内嵌的 base64 脚本**（解码→改→重新编码） | a) `init()` 里挂 `visibilitychange` / `pagehide` / `blur` → 调 `autoSave()`<br>b) `var dpr = window.devicePixelRatio \|\| 1` → `Math.min(…, 2)` | a) 原来只有"每 20 天自动存一次 + 手动存"，而手机 App 随时会被系统冻结/回收，不补这刀最多丢 20 天进度<br>b) 3× dpr 的 canvas 在手机上纯烧 GPU，封顶 2× 肉眼无差 |
| ⑨ | 追加 `<script id="ld-app-bridge">` | Android 返回键状态机 / 触屏 tooltip 自动收起 / 提示文案去掉"滚轮" / 系统菜单加「导出存档」「导入存档」/ 浏览器环境注册 Service Worker | 详见下一节 |

**返回键状态机**（不处理的话，按一下返回直接退出整个 App）：

```
事件弹窗开着（有 .opt 选项）→ 提示"请先在事件里做出选择"（事件不能跳过，跳了会软锁）
说明/结算弹窗开着           → 关掉它（等价于点 #btnCloseHelp / #btnAgain）
系统菜单开着               → 关掉它
游戏进行中                 → 打开系统菜单 + 提示"再按一次返回键退出"
2 秒内再按一次             → 调 App.exitApp() 退出
```

**存档**：Capacitor WebView 的 `localStorage` 落在应用私有目录，正常杀进程/重启不丢；**卸载 App、清除数据、换手机**会丢。所以系统菜单里多了两个按钮（由桥接层动态插入，不改游戏源码）：
`导出存档`（先替你触发一次游戏自带"保存进度"，再把存档 JSON 复制到剪贴板，失败则弹文本框让你长按复制） / `导入存档`（粘贴 → 校验 → 写入 → 自动重载）。

---

## 4. iOS（可选）

```bash
npx cap add ios
npx cap sync ios
npx cap open ios      # Xcode → Signing & Capabilities 选 Team → 真机运行 / Archive
```

- 免费 Apple ID：**只能自己装，7 天过期**，且要开开发者模式。
- 要发给别人：交 99 刀/年，走 TestFlight（最简单）或 App Store。
- 本工程已配 `ios.contentInset: "never"`、`scrollEnabled: false`，避免 WKWebView 自己加内边距把满屏布局顶乱。

---

## 5. PWA 路线（0 成本，5 分钟）

1. 把 `www/` 整个目录丢到任意 HTTPS 静态托管（GitHub Pages / Cloudflare Pages / Vercel / 自己的服务器）。
2. 手机浏览器打开 → 菜单 → 「添加到主屏幕」。之后桌面有独立图标、全屏无地址栏、断网可玩（`sw.js` 缓存优先）。
3. 更新游戏：替换 `index.html` → **把 `www/sw.js` 的 `VERSION` 改一下**（`v15r2-1` → `v15r2-2`），否则用户端会一直吃旧缓存。

本地试跑：`npm run serve:pwa` → 手机和电脑同一 Wi-Fi，访问 `http://<电脑IP>:5173`（注意：`localhost` 以外没有 HTTPS 时 Service Worker 不生效，属正常）。

---

## 6. 游戏本体更新了怎么办

```bash
node tools/patch-mobile.mjs ~/Downloads/index_V15R3.html www/index.html
npx cap sync
```

- 补丁器是**幂等**的（认 `LD-APP-PATCH v1` 标记，打过就不再动）；只按锚点匹配：`<meta name="viewport">`、`</head>`、`</body>`、内嵌脚本里的 `applyHints();\n    bind();` 和 `var dpr = window.devicePixelRatio || 1;`。
- 找不到锚点就原样跳过并在统计里少记一笔，**不会把文件改坏**；跑完看它打印的「改动统计」就知道哪几处生效了。
- 换版本后顺手把 `www/sw.js` 的 `VERSION` +1、`package.json` 的 `version` +1（Android 覆盖安装要求 versionCode 递增，Capacitor 会读 `version` 生成）。

---

## 7. 分发与合规（比技术更容易卡住的地方）

- **自用 / 同学群**：GitHub Release 挂 APK，发链接。微信里点 APK 会被拦，提示"用浏览器打开"即可；小米/华为要允许"安装未知来源应用"。
- **国内应用商店**：要软著（或电子版权）、**工信部 App 备案**、隐私政策链接 + 各厂商自家审核。以本作"校园内战 / 学生武装 / 意识形态"的题材，**内容审核大概率过不了**，别在这上面花时间，自分发是最优解。
- **Google Play**：Capacitor 8 的 targetSdk 36 已满足现行要求；需要隐私政策 + 内容分级问卷（战争策略类一般 T）。上架前用 `.aab` 而不是 `.apk`。
- 游戏**完全不含联网代码**（0 个外链请求、0 个 `fetch`），隐私政策里"不收集任何数据"这句话是站得住的——这是它上架审核里最有利的一点。

---

## 8. 排错表

| 现象 | 原因 | 处理 |
|---|---|---|
| 白屏 | 在浏览器里直接双击 `index.html`（`file://` 下 `localStorage`/SW 受限） | 开发请 `npm run serve:pwa`；装进 App 后无此问题 |
| 返回键直接退出 | 没装 `@capacitor/app` | `npm i @capacitor/app@^8 && npx cap sync` |
| 顶栏被状态栏压住 / 底部被手势条压住 | `SystemBars.insetsHandling` 没生效，`env()` 全是 0 | 确认 `capacitor.config.json` 的 `plugins.SystemBars` 还在，且 viewport 带 `viewport-fit=cover` |
| 画面被键盘顶起来 | 本作没有输入框，正常不会触发 | 若以后加了输入框，用 `env(safe-area-inset-bottom)` 已覆盖 |
| 存档没了 | 卸载/清数据/换机 | 系统菜单 →「导出存档」→ 新机「导入存档」 |
| 宋体变成黑体 | Android 没有 Songti SC，`--serif` 回落到系统默认 | 想要原味：子集化 `Noto Serif SC`（woff2，常用字约 1–2MB）放进 `www/fonts/` 并加 `@font-face` |
| 低端机发烫 | 2× dpr 的 canvas + 450ms 一帧 | 把补丁器里的 `2` 改成 `1.5` 重打一次补丁 |

---

## 9. 还可以再做（本次未做，按需加）

- **锁竖屏**：`android/app/src/main/AndroidManifest.xml` 的 `<activity>` 加 `android:screenOrientation="portrait"`；iOS 在 `Info.plist` 的 `UISupportedInterfaceOrientations` 只留 Portrait。（本作竖屏布局已做好，横屏也能跑，只是地图区域偏矮）
- **沉浸式全屏**：`Cap.Plugins.SystemBars.hide()`（隐藏状态栏，更像"游戏"）
- **存档再稳一层**：`@capacitor/preferences` 双写，或把导出按钮改成 `@capacitor/share` 走系统分享
- **图标/启动图**：已给 `assets/logo.svg`，`npm run assets` 一条命令生成全套
- **桌面版**：同一份 `www/` 用 Tauri / Electron 再套一层就是 Windows 版
