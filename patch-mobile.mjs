#!/usr/bin/env node
/* =========================================================================
 *  patch-mobile.mjs —— 给《联东内战》单文件 HTML 套上「手机 App 外壳适配层」
 *
 *  用法：
 *      node tools/patch-mobile.mjs <源 index.html> <输出 www/index.html>
 *
 *  特性：
 *      · 幂等：已打过补丁的文件再跑一次不会重复插入（认 LD-APP-PATCH 标记）
 *      · 不依赖第三方包，Node 18+ 即可
 *      · 只做「容器适配」，不改任何游戏逻辑；数值/规则/文案原样保留
 *
 *  具体改动见 README.md「改了哪 9 处」一节的 ① ~ ⑨。
 * ========================================================================= */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

export const PATCH_MARK = 'LD-APP-PATCH v1';

/* ------------------------------------------------------------------ *
 *  ① 视口 meta：viewport-fit=cover 让网页铺到刘海/状态栏下面，
 *     再用 env(safe-area-inset-*) 把内容顶回来；
 *     user-scalable=no + maximum-scale=1 关掉网页双指缩放（地图自己处理捏合）。
 * ------------------------------------------------------------------ */
const VIEWPORT_TAG =
  '<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">';

/* ------------------------------------------------------------------ *
 *  ② <head> 里追加的 meta / link
 * ------------------------------------------------------------------ */
const HEAD_BLOCK = `<!-- LD-APP-PATCH v1 · 手机外壳适配层（由 tools/patch-mobile.mjs 生成，勿手改） -->
<meta name="theme-color" content="#0a0e13">
<meta name="color-scheme" content="dark">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="联东内战">
<meta name="format-detection" content="telephone=no">
<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" href="icons/icon-192.png" sizes="192x192">
<link rel="apple-touch-icon" href="icons/icon-192.png">

/* ------------------------------------------------------------------ *
 *  ③ 追加样式表：安全区 / 动态视口 / 触控热区 / 弹层 / 桥接层 UI
 *     放在原 <style> 之后 → 同优先级时后写的生效，无需 !important
 * ------------------------------------------------------------------ */
<style id="ld-app-css">
/* ---------- 移动端基础行为 ---------- */
html,body{
  -webkit-text-size-adjust:100%;text-size-adjust:100%;
  overscroll-behavior:none;              /* 关掉 iOS 橡皮筋回弹 / Android 下拉刷新 */
  touch-action:manipulation;             /* 去掉双击缩放与 300ms 点击延迟 */
  -webkit-tap-highlight-color:transparent;
}
body{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}  /* 长按不再弹“复制/全选” */
textarea,input,[contenteditable]{-webkit-user-select:text;user-select:text;-webkit-touch-callout:default}
img{-webkit-user-drag:none}

/* ---------- 安全区变量（Capacitor 8 SystemBars: insetsHandling=css 时 env() 一定有值） ---------- */
:root{
  --sat:env(safe-area-inset-top,0px);
  --sab:env(safe-area-inset-bottom,0px);
  --sal:env(safe-area-inset-left,0px);
  --sar:env(safe-area-inset-right,0px);
}

/* ---------- 高度：100vh → 100dvh（地址栏/手势条伸缩时不再被截掉半截） ---------- */
#app{
  height:100vh;height:100dvh;
  grid-template-rows:calc(52px + var(--sat)) calc(clamp(300px,54vh,700px) + 50px) minmax(0,1fr);
  padding-left:var(--sal);padding-right:var(--sar);padding-bottom:var(--sab);
}
#topbar{padding-top:var(--sat)}
#start,#popup{padding:calc(18px + var(--sat)) calc(18px + var(--sar)) calc(18px + var(--sab)) calc(18px + var(--sal))}
.menucard{padding-bottom:calc(10px + var(--sab))}
@supports (height:1dvh){
  .startbox{max-height:96dvh}
  #popupBox{max-height:92dvh}
}
@media (max-width:980px){
  #app{height:auto;min-height:0;grid-template-rows:auto auto auto}
  #topbar{padding-top:calc(var(--sat) + 8px)}
  #mapwrap{height:46vh;height:46dvh}
  #panel{max-height:62vh;max-height:62dvh}
  #mapbtns{flex-direction:row;flex-wrap:wrap;justify-content:flex-end;max-width:62%}
}

/* ---------- 触控热区：按钮/列表项至少 38–46px，拇指点得中 ---------- */
.menubtn{min-height:38px;padding:8px 14px}
.menux{width:34px;height:32px}
.speeds button{min-width:38px;min-height:34px;padding:5px 8px;font-size:11px}
#mapbtns button{min-width:48px;min-height:42px;padding:0 10px;font-size:12.5px}
#tabs button{min-height:40px;padding:9px 14px}
.opt{min-height:46px}
.menu-item{min-height:46px;padding:9px 10px}
.card{padding:11px 12px}
.unit{min-height:40px}
.dec{padding:9px 11px}

/* ---------- 触屏没有 hover：把悬停高亮换成按下反馈 ---------- */
@media (hover:none){
  .card:hover{border-color:var(--line);background:var(--panel)}
  .card.on:hover{border-color:var(--gold);background:#212b36}
  .unit:hover{border-color:var(--line);background:var(--panel)}
  .dec:hover{border-left-color:var(--line2)}
  .opt:hover{border-color:var(--line2);background:#1c2632}
  .dec:active,.card:active,.unit:active,.opt:active,.menu-item:active,.ghostbtn:active{filter:brightness(1.16)}
  .card.on:active,.opt:active{filter:none}
}

/* ---------- 桥接层自己的 UI（提示条 / 存档弹层） ---------- */
#ld-app-toast{position:fixed;left:50%;bottom:calc(78px + var(--sab));transform:translateX(-50%);z-index:120;
  background:rgba(9,13,18,.96);border:1px solid var(--line2);border-radius:9px;padding:8px 16px;font-size:13px;color:var(--tx);
  box-shadow:0 10px 28px rgba(0,0,0,.6);opacity:0;transition:opacity .18s;pointer-events:none;max-width:86vw;text-align:center}
#ld-app-toast.on{opacity:1}
#ld-app-modal{position:fixed;inset:0;z-index:110;display:flex;align-items:center;justify-content:center;
  padding:calc(18px + var(--sat)) calc(18px + var(--sar)) calc(18px + var(--sab)) calc(18px + var(--sal));
  background:rgba(4,7,11,.8);-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px)}
#ld-app-modal .ld-box{width:min(560px,100%);max-height:86dvh;overflow:auto;background:linear-gradient(180deg,#1b2430,#131a22);
  border:1px solid var(--line2);border-radius:14px;padding:16px 18px;box-shadow:0 30px 90px rgba(0,0,0,.7)}
#ld-app-modal h3{margin:0 0 6px;font-family:var(--serif);font-size:18px;color:#f3e8d2;letter-spacing:1px}
#ld-app-modal p{margin:0 0 10px;color:var(--tx2);font-size:12.5px;line-height:1.7}
#ld-app-modal textarea{width:100%;height:34vh;min-height:150px;background:#0e141b;border:1px solid var(--line2);border-radius:8px;
  color:var(--tx);font:12px/1.5 ui-monospace,Menlo,Consolas,monospace;padding:8px 10px;resize:vertical}
#ld-app-modal .ld-row{display:flex;gap:8px;justify-content:flex-end;margin-top:10px;flex-wrap:wrap}
#ld-app-modal .ld-row button{padding:9px 18px;font-size:13px;letter-spacing:1px}
</style>`;

/* ------------------------------------------------------------------ *
 *  ④ 塞进游戏自身脚本里的补丁（改完要重新 base64 编码）
 *     —— 切后台/被系统冻结前的自动存档。
 *     原来只有「每 20 天一次自动存档」+ 手动存档；手机 App 随时会被
 *     Android/iOS 冻结或杀掉，不补这一刀会丢最多 20 天进度。
 * ------------------------------------------------------------------ */
const AUTOSAVE_SNIPPET = `    /* [LD-APP-PATCH v1] 切后台 / 退出前自动存档（手机端会被系统冻结、回收） */
    try {
      var _ldAutoSave = function () { try { autoSave(); } catch (e0) { } };
      document.addEventListener('visibilitychange', function () { if (document.hidden) _ldAutoSave(); });
      window.addEventListener('pagehide', _ldAutoSave);
      window.addEventListener('blur', _ldAutoSave);
    } catch (e0) { }`;

/* ------------------------------------------------------------------ *
 *  ⑤ 桥接脚本：注入在游戏脚本之后、</body> 之前
 *     · Android 返回键 → 关弹窗 / 关菜单 / 开菜单 / 连按两次退出
 *     · 触屏上把「悬浮提示」改成点一下显示、0.9 秒后自动收起
 *     · 系统菜单里多两个按钮：导出存档 / 导入存档（换机、防清数据）
 *     · 浏览器/PWA 环境下注册 Service Worker
 * ------------------------------------------------------------------ */
const BRIDGE_JS = `/* ===== LD-APP-PATCH v1 · 手机外壳桥接层（返回键 / 触摸提示 / 存档导出导入 / PWA 注册） ===== */
(function () {
  'use strict';
  var doc = document;
  var Cap = window.Capacitor || null;
  var isNative = !!(Cap && Cap.isNativePlatform && Cap.isNativePlatform());
  function $(id) { return doc.getElementById(id); }
  function on(el, ev, fn, opt) { if (el && el.addEventListener) el.addEventListener(ev, fn, opt || false); }

  /* ---------- 原生容器：长按不弹菜单、双指不缩放页面 ---------- */
  if (isNative) on(doc, 'contextmenu', function (e) { e.preventDefault(); });
  on(doc, 'gesturestart', function (e) { e.preventDefault(); });   /* iOS Safari 私有手势缩放 */

  /* ---------- 轻提示条 ---------- */
  var tEl = null, tTimer = 0;
  function tip(msg) {
    if (!tEl) { tEl = doc.createElement('div'); tEl.id = 'ld-app-toast'; doc.body.appendChild(tEl); }
    tEl.textContent = msg; tEl.className = 'on';
    clearTimeout(tTimer); tTimer = setTimeout(function () { tEl.className = ''; }, 1900);
  }

  /* ---------- 触屏：悬浮说明改成「点一下出现，0.9 秒后自动收起」 ---------- */
  var touchUI = false;
  try { touchUI = !!(window.matchMedia && window.matchMedia('(hover: none)').matches); } catch (e) { }
  if (touchUI) {
    on(doc, 'touchstart', function () { var h = $('tip'); if (h) h.classList.add('hidden'); }, { passive: true });
    on(doc, 'touchend', function () {
      setTimeout(function () { var h = $('tip'); if (h) h.classList.add('hidden'); }, 900);
    }, { passive: true });
    var hint = $('hint');
    if (hint && hint.textContent && hint.textContent.indexOf('滚轮') >= 0) {
      hint.textContent = '单指拖动平移 · 双指捏合缩放 · 轻点省份查看 · 选中部队后点相邻省份行动';
    }
  }

  /* ---------- 存档导出 / 导入 ---------- */
  var SAVE_KEY = 'liandong_save_v1', AUTO_KEY = 'liandong_autosave_v1';
  function readAny() { try { return localStorage.getItem(SAVE_KEY) || localStorage.getItem(AUTO_KEY) || ''; } catch (e) { return ''; } }
  function validSave(txt) {
    try { var o = JSON.parse(txt); return !!(o && o.factions && o.player && o.factions[o.player]); } catch (e) { return false; }
  }
  function closeModal() { var m = $('ld-app-modal'); if (m && m.parentNode) m.parentNode.removeChild(m); }
  function openModal(title, desc, value, actions) {
    closeModal();
    var m = doc.createElement('div'); m.id = 'ld-app-modal';
    var box = doc.createElement('div'); box.className = 'ld-box';
    var h = doc.createElement('h3'); h.textContent = title;
    var p = doc.createElement('p'); p.textContent = desc;
    var ta = doc.createElement('textarea');
    ta.value = value || ''; ta.spellcheck = false;
    ta.setAttribute('autocapitalize', 'off'); ta.setAttribute('autocorrect', 'off'); ta.setAttribute('autocomplete', 'off');
    var row = doc.createElement('div'); row.className = 'ld-row';
    for (var i = 0; i < actions.length; i++) {
      (function (a) {
        var b = doc.createElement('button');
        b.className = a.ghost ? 'ghostbtn' : 'bigbtn';
        b.textContent = a.label;
        on(b, 'click', function () { a.fn(ta.value); });
        row.appendChild(b);
      })(actions[i]);
    }
    box.appendChild(h); box.appendChild(p); box.appendChild(ta); box.appendChild(row);
    m.appendChild(box); doc.body.appendChild(m);
    return ta;
  }
  function doExport() {
    var menu = $('menuPop'), saveBtn = $('btnSave');
    if (saveBtn && menu && !menu.classList.contains('hidden')) { try { saveBtn.click(); } catch (e) { } }  /* 先让游戏自己存一次最新的 */
    var raw = readAny();
    if (!raw) { tip('没有可导出的存档'); return; }
    var fallback = function () {
      var ta = openModal('导出存档', '长按下面的文本框 → 全选 → 复制，把这段文本存到备忘录或聊天记录里。换手机后用它导入。', raw, [
        { label: '关闭', ghost: true, fn: function () { closeModal(); } }
      ]);
      try { ta.focus(); ta.select(); } catch (e) { }
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(raw).then(function () { tip('存档已复制到剪贴板（' + Math.round(raw.length / 1024) + ' KB）'); }, fallback);
    } else { fallback(); }
  }
  function doImport() {
    openModal('导入存档', '把之前导出的存档文本粘贴到框里（先清空原有内容），点「导入」后立即生效并重新载入。注意：会覆盖当前存档。', '', [
      { label: '取消', ghost: true, fn: function () { closeModal(); } },
      { label: '导入', fn: function (txt) {
          txt = String(txt || '').replace(/^\\s+|\\s+$/g, '');
          if (!validSave(txt)) { tip('不是有效的存档文本'); return; }
          try {
            localStorage.setItem(SAVE_KEY, txt); localStorage.setItem(AUTO_KEY, txt);
            closeModal(); tip('导入成功，正在重新载入…');
            setTimeout(function () { location.reload(); }, 450);
          } catch (e) { tip('写入失败：' + e.message); }
      } }
    ]);
  }
  function injectMenuItems() {
    var card = doc.querySelector('#menuPop .menucard');
    if (!card || $('ldBtnExport')) return;
    var mk = function (id, title, sub) {
      var b = doc.createElement('button'); b.id = id; b.className = 'menu-item';
      var bb = doc.createElement('b'); bb.textContent = title;
      var sp = doc.createElement('span'); sp.textContent = sub;
      b.appendChild(bb); b.appendChild(sp);
      return b;
    };
    var e = mk('ldBtnExport', '导出存档', '复制存档文本，换手机 / 备份用');
    var im = mk('ldBtnImport', '导入存档', '粘贴之前导出的存档文本');
    on(e, 'click', doExport); on(im, 'click', doImport);
    var foot = card.querySelector('.menufoot');
    if (foot && foot.parentNode === card) { card.insertBefore(e, foot); card.insertBefore(im, foot); }
    else { card.appendChild(e); card.appendChild(im); }
  }

  /* ---------- Android 返回键 ---------- */
  var lastBack = 0;
  function exitApp() {
    try {
      var A = Cap && Cap.Plugins && Cap.Plugins.App;
      if (A && A.exitApp) A.exitApp();
      else if (navigator.app && navigator.app.exitApp) navigator.app.exitApp();
    } catch (e) { }
  }
  function handleBack() {
    var popup = $('popup');
    if (popup && !popup.classList.contains('hidden')) {          /* 事件弹窗不能跳：必须做出选择 */
      var box = $('popupBox');
      if (box && box.querySelector('.opt')) { tip('请先在事件里做出选择'); return; }
      var btn = box && box.querySelector('#btnCloseHelp, #btnAgain');
      if (btn) btn.click();
      return;
    }
    var mp = $('menuPop');
    if (mp && !mp.classList.contains('hidden')) { var mc = $('menuClose'); if (mc) mc.click(); return; }
    if ($('ld-app-modal')) { closeModal(); return; }
    var now = Date.now();
    if (now - lastBack < 2000) { exitApp(); return; }            /* 2 秒内再按一次 → 退出 */
    lastBack = now;
    var app = $('app');
    if (app && !app.classList.contains('hidden')) {
      var mb = $('menuBtn');
      if (mb && mp && mp.classList.contains('hidden')) mb.click();
    }
    tip('再按一次返回键退出游戏');
  }
  function bindBack() {
    var A = Cap && Cap.Plugins && Cap.Plugins.App;
    if (A && A.addListener) A.addListener('backButton', function () { handleBack(); });
    on(doc, 'backbutton', function (e) { e.preventDefault(); handleBack(); });   /* Cordova / 老壳兜底 */
  }

  /* ---------- PWA：浏览器里才注册 Service Worker（原生壳里不需要，走本地文件） ---------- */
  if ('serviceWorker' in navigator && !isNative && /^https?:$/.test(location.protocol)) {
    window.addEventListener('load', function () {
      try { navigator.serviceWorker.register('sw.js').catch(function () { }); } catch (e) { }
    });
  }

  function boot() {
    injectMenuItems();
    bindBack();
    try {
      if (isNative && Cap.Plugins && Cap.Plugins.SystemBars && Cap.Plugins.SystemBars.setStyle) {
        Cap.Plugins.SystemBars.setStyle({ style: 'DARK' });   /* 深色背景 + 浅色图标 */
      }
    } catch (e) { }
  }
  if (doc.readyState === 'loading') on(doc, 'DOMContentLoaded', boot); else boot();
})();`;

/* ------------------------------------------------------------------ *
 *  base64 <-> UTF-8（不依赖 Buffer / TextDecoder，Node 与浏览器都能跑）
 * ------------------------------------------------------------------ */
const B64T = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function b64ToUtf8(b64) {
  const bytes = [];
  let buf = 0, bits = 0;
  for (let i = 0; i < b64.length; i++) {
    const c = b64.charAt(i);
    if (c === '=') break;
    const v = B64T.indexOf(c);
    if (v < 0) continue;
    buf = (buf << 6) | v; bits += 6;
    if (bits >= 8) { bits -= 8; bytes.push((buf >> bits) & 255); buf &= (1 << bits) - 1; }
  }
  let out = '', i = 0;
  while (i < bytes.length) {
    const b = bytes[i++];
    if (b < 0x80) out += String.fromCharCode(b);
    else if (b < 0xE0) { const b2 = bytes[i++]; out += String.fromCharCode(((b & 31) << 6) | (b2 & 63)); }
    else if (b < 0xF0) { const b2 = bytes[i++], b3 = bytes[i++]; out += String.fromCharCode(((b & 15) << 12) | ((b2 & 63) << 6) | (b3 & 63)); }
    else {
      const b2 = bytes[i++], b3 = bytes[i++], b4 = bytes[i++];
      let cp = ((b & 7) << 18) | ((b2 & 63) << 12) | ((b3 & 63) << 6) | (b4 & 63);
      cp -= 0x10000;
      out += String.fromCharCode(0xD800 + (cp >> 10), 0xDC00 + (cp & 1023));
    }
  }
  return out;
}

export function utf8ToB64(str) {
  const bytes = [];
  for (let i = 0; i < str.length; i++) {
    let c = str.charCodeAt(i);
    if (c >= 0xD800 && c <= 0xDBFF) { const c2 = str.charCodeAt(++i); c = 0x10000 + ((c - 0xD800) << 10) + (c2 - 0xDC00); }
    if (c < 0x80) bytes.push(c);
    else if (c < 0x800) bytes.push(0xC0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) bytes.push(0xE0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else bytes.push(0xF0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i], b1 = bytes[i + 1], b2 = bytes[i + 2];
    out += B64T.charAt(b0 >> 2) + B64T.charAt(((b0 & 3) << 4) | ((b1 || 0) >> 4));
    out += i + 1 < bytes.length ? B64T.charAt(((b1 & 15) << 2) | ((b2 || 0) >> 6)) : '=';
    out += i + 2 < bytes.length ? B64T.charAt(b2 & 63) : '=';
  }
  return out;
}

/* ------------------------------------------------------------------ *
 *  主函数
 * ------------------------------------------------------------------ */
export function patchHtml(src) {
  if (src.indexOf(PATCH_MARK) >= 0) return { html: src, stats: { already: true } };

  const stats = { viewport: 0, head: 0, scripts: 0, scriptPatches: 0, bridge: 0, markers: 0 };
  let out = src;

  /* 标记 */
  if (/<head[^>]*>/i.test(out)) {
    out = out.replace(/<head([^>]*)>/i, '<head$1>\n<!-- LD-APP-PATCH v1 -->');
    stats.markers = 1;
  }

  /* ① viewport */
  const vpRe = /<meta\s+name=["']viewport["'][^>]*>/i;
  if (vpRe.test(out)) { out = out.replace(vpRe, VIEWPORT_TAG); stats.viewport = 1; }
  else { out = out.replace(/<head([^>]*)>/i, '<head$1>\n' + VIEWPORT_TAG); stats.viewport = 2; }

  /* ②③ head 追加 */
  if (/<\/head>/i.test(out)) { out = out.replace(/<\/head>/i, HEAD_BLOCK + '\n</head>'); stats.head = 1; }

  /* ④ 内嵌 base64 脚本 */
  out = out.replace(/(<script\b[^>]*\bsrc="data:application\/javascript;base64,)([^"]+)("[^>]*>)/g, function (m0, pre, payload, post) {
    stats.scripts++;
    const code = b64ToUtf8(payload);
    let next = code, touched = false;

    /* A. 切后台自动存档：挂在 init() 里 applyHints(); 之后 */
    if (code.indexOf('ld_hints_v1') >= 0 && code.indexOf('[LD-APP-PATCH v1]') < 0) {
      const anchor = '\n    applyHints();\n    bind();';
      if (code.indexOf(anchor) >= 0) {
        next = next.replace(anchor, '\n    applyHints();\n' + AUTOSAVE_SNIPPET + '\n    bind();');
        touched = true; stats.scriptPatches++;
      }
    }

    /* B. 画布采样率封顶 2×（手机上 3× dpr 的 canvas 很吃 GPU） */
    const dprAnchor = 'var dpr = window.devicePixelRatio || 1;';
    if (next.indexOf(dprAnchor) >= 0) {
      next = next.replace(dprAnchor, 'var dpr = Math.min(window.devicePixelRatio || 1, 2); /* [LD-APP-PATCH v1] 采样率封顶 2× */');
      touched = true; stats.scriptPatches++;
    }

    return pre + (touched ? utf8ToB64(next) : payload) + post;
  });

  /* ⑤ 桥接脚本 */
  if (/<\/body>/i.test(out)) {
    out = out.replace(/<\/body>/i, '<script id="ld-app-bridge">\n' + BRIDGE_JS + '\n</script>\n</body>');
    stats.bridge = 1;
  }

  return { html: out, stats: stats };
}

/* ------------------------------------------------------------------ *
 *  CLI
 * ------------------------------------------------------------------ */
const isMain = process.argv[1] && import.meta.url === new URL('file://' + process.argv[1]).href;
if (isMain) {
  const [, , inFile, outFile] = process.argv;
  if (!inFile || !outFile) {
    console.error('用法: node tools/patch-mobile.mjs <源 index.html> <输出 index.html>');
    process.exit(1);
  }
  const src = readFileSync(inFile, 'utf8');
  const { html, stats } = patchHtml(src);
  mkdirSync(dirname(outFile), { recursive: true });
  writeFileSync(outFile, html, 'utf8');
  console.log(stats.already ? '已打过补丁，原样输出：' + outFile : '补丁完成 → ' + outFile);
  console.log('  源文件 ' + src.length + ' 字符 → 输出 ' + html.length + ' 字符');
  if (!stats.already) console.log('  改动统计：' + JSON.stringify(stats));
}
