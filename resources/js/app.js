/* 锦囊 / Quiver · 界面与交互
   主操作是「找回并复制」，不是浏览。所以搜索常驻、列表只给摘要、
   详情页顶部永远是两个复制按钮。 */
(function () {
  'use strict';

  const NL = window.Neutralino;
  const SY = window.SY;
  const V = SY.Vault;
  const S = SY.Search;
  const esc = S.escapeHTML;
  const $ = (sel, root) => (root || document).querySelector(sel);

  /* ───────── 名字跟着界面语言走 ─────────
     设置里有个「界面语言」开关，目前只换名字：品牌、窗口标题、导出文件名里的「锦囊」
     换成「Quiver」，其余文案一个字不动（整套界面做双语是以后的事）。
     默认中文；配置没读到、或者里面是别的值，也按中文算。 */
  const APP_NAMES = { zh: '锦囊', en: 'Quiver' };
  function lang() { return (V.config && V.config.lang) === 'en' ? 'en' : 'zh'; }
  function appName() { return APP_NAMES[lang()]; }

  /* 切语言只动名字，而且尽量就地换：品牌、窗口标题、横幅、详情里那几句、设置页脚注。
     不重画浮层（会把刚敲的字冲掉）；正在编辑的详情也不碰，等保存或重开再换。 */
  async function applyLang() {
    const name = appName();
    document.title = name;
    try { await NL.window.setTitle(name); } catch (e) { /* 替身里没有窗口标题 */ }
    const brand = document.querySelector('.brand-name');
    if (brand) brand.textContent = name;
    renderBanners();
    if (!state.editing && !state.dirty) renderDetail();
    if (state.pane === 'save') renderSave();
    if (state.overlay && state.overlay.type === 'settings') paintAiFoot();
    document.querySelectorAll('#overlay-slot [data-act="set-lang"]').forEach((b) => {
      const on = b.dataset.lang === lang();
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    });
  }

  /* ───────── 图标 ───────── */
  const I = {
    brand: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 4h10a4 4 0 0 1 4 4v12H9a4 4 0 0 1-4-4z"/><path d="M9 20a4 4 0 0 1 0-8h10"/></svg>',
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.6-3.6"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></svg>',
    star: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3.6 2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 17l-5.2 2.8 1-5.9L3.5 9.8l5.9-.8z"/></svg>',
    starFill: '<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="m12 3.6 2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 17l-5.2 2.8 1-5.9L3.5 9.8l5.9-.8z"/></svg>',
    inbox: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 13h5l1.5 3h5L16 13h5"/><path d="M5 5h14l2 8v5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-5z"/></svg>',
    clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
    archive: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="4.5" rx="1"/><path d="M5 8.5V19a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8.5M10 13h4"/></svg>',
    trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M6 7l1 12a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-12"/></svg>',
    layers: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/></svg>',
    folder: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7a1 1 0 0 1 1-1h5l2 2.5h8a1 1 0 0 1 1 1V18a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/></svg>',
    tag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12.5V4a1 1 0 0 1 1-1h8.5l9 9-9.5 9.5z"/><circle cx="7.5" cy="7.5" r="1.2"/></svg>',
    filter: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5h16l-6.3 7.4V19l-3.4-1.9v-4.7z"/></svg>',
    chevron: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="m9 6 6 6-6 6"/></svg>',
    menu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h11"/></svg>',
    settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3H9a1.6 1.6 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8V9a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1z"/></svg>',
    copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/></svg>',
    edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9a2.1 2.1 0 0 0-3-3L5 17z"/><path d="M14.5 6.5 17.5 9.5"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
    alert: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4 2.8 19a1 1 0 0 0 .9 1.5h16.6a1 1 0 0 0 .9-1.5z"/><path d="M12 10v4M12 17.2v.1"/></svg>',
    lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="4.5" y="10.5" width="15" height="9.5" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/></svg>',
    x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    note: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M5 4h14v11l-5 5H5z"/><path d="M19 15h-5v5"/></svg>',
    history: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1"/><path d="M3.5 4.5V9H8"/><path d="M12 7.5V12l3 2"/></svg>',
    spark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M18 6l-2.5 2.5M8.5 15.5 6 18"/></svg>',
    download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11M7.5 11 12 15.5 16.5 11M4.5 19.5h15"/></svg>',
    upload: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15.5V4M7.5 8.5 12 4l4.5 4.5M4.5 19.5h15"/></svg>',
    /* 存：往里放；取：往外拿。托盘 + 箭头，和模式开关上的两个字是一对。 */
    in: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v10.5"/><path d="M8 11l4 4 4-4"/><path d="M4.5 16v2.2A1.8 1.8 0 0 0 6.3 20h11.4a1.8 1.8 0 0 0 1.8-1.8V16"/></svg>',
    out: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 14.5V4"/><path d="M8 8l4-4 4 4"/><path d="M4.5 16v2.2A1.8 1.8 0 0 0 6.3 20h11.4a1.8 1.8 0 0 0 1.8-1.8V16"/></svg>',
    /* 剪贴板：存模式里「读取剪贴板」那颗按钮。 */
    clip: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M9 4.5H7a1.5 1.5 0 0 0-1.5 1.5v13A1.5 1.5 0 0 0 7 20.5h10a1.5 1.5 0 0 0 1.5-1.5V6A1.5 1.5 0 0 0 17 4.5h-2"/><rect x="9" y="3" width="6" height="3.4" rx="1"/></svg>',
    folderOpen: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7a1 1 0 0 1 1-1h5l2 2.5h8a1 1 0 0 1 1 1V10"/><path d="m3 19 2.2-7.2a1 1 0 0 1 1-.8H21l-2.2 7.2a1 1 0 0 1-1 .8H4a1 1 0 0 1-1-1z"/></svg>',
    undo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9h10a5 5 0 0 1 0 10h-3"/><path d="M8 5 4 9l4 4"/></svg>',
    file: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h8l5 5v12a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z"/><path d="M14 3v5h5"/></svg>',
    book: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 21a2 2 0 0 1 2-2h13"/></svg>',
    eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/></svg>',
    command: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6a3 3 0 1 0-3 3h12a3 3 0 1 0-3-3v12a3 3 0 1 0 3-3H6a3 3 0 1 0 3 3z"/></svg>',
    arrowUp: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M6 11l6-6 6 6"/></svg>',
    arrowDown: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M6 13l6 6 6-6"/></svg>',
    list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6h11M9 12h11M9 18h11"/><path d="M4.5 6h.01M4.5 12h.01M4.5 18h.01"/></svg>',
    bookmark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M6 4h12v17l-6-4.5L6 21z"/></svg>',
  };

  /* ───────── 状态 ───────── */
  const state = {
    ready: false,
    loading: true,
    /* 现在在哪个模式：use = 取（找、看、挑、复制），save = 存（粘进来就行）。
       注意别和下面那个 mode 混了——那个说的是「这一轮搜索结果是怎么来的」。 */
    pane: 'use',
    capDraft: '',      // 存模式输入框里的草稿：重画时不能把人家打到一半的字弄丢
    view: 'all',
    query: '',
    sortBy: 'relevance',
    results: [],
    loose: false,
    mode: 'strict',    // strict / loose / fuzzy：这一轮结果是怎么来的，界面上要如实说
    pinyinHits: 0,     // 有几条是靠拼音首字母命中的
    selectedId: null,
    tab: 'distilled',
    editing: false,
    draft: null,
    editHash: null,   // 开始编辑那一刻的文件指纹，保存时用它判断有没有被别人改过
    dirty: false,
    varValues: {},
    varsOpen: {},      // 条目 id → 变量面板是不是摊开的；没记录过就按「填过值就摊开」算
    filterOpen: false, // 列表头上的筛选弹层
    filterText: '',    // 筛选弹层里那个「找集合或标签」的输入框
    viewsOpen: false,  // 顶栏「更多」那个下拉是不是开着
    segSel: {},        // 「条目 id|页签」→ 挑中的句子编号（升序）；换条目不清空，回来还在
    segText: {},       // 同一键对应的正文原文：正文一变，旧的挑句就作废
    units: {},         // 「条目 id|页签」→ { text, list }：拆好的句子，渲染和复制都用这一份
    showDiff: false,
    versions: null,
    banners: [],
    overlay: null,
    listLimit: 120,
    flashIds: new Set(),
    pending: new Set(), // 正在等 AI 整理的条目 id：列表里标「整理中…」，整理完或失败就摘掉
    aiModels: [],       // 「测试连接」列出来的模型
    aiStatus: '',       // 设置页里那一行结果
    hiddenNew: 0,
    scrollList: 0,
    scrollDetail: 0,
    checked: new Set(),  // 批量勾选的条目 id；换视图就清空，换搜索词不清
    checkAnchor: null,   // Shift 区间选择的锚点
    tagMgr: null,        // 标签管理弹窗的界面状态
    lastOp: null,        // 最近一次批量改动：撤销和重试都靠它
    weak: [],            // 「可能相关」那一组：严格命中非空时，宽松命中另起一组，不混进主结果
    weakOpen: false,     // 「可能相关」里折叠起来的那部分有没有展开
    renderMore: {},      // 「条目 id|页签」→ 长文已经额外渲染到第几段
    editArmed: null,     // 超长条目点过「仍然编辑」的 id：这一条不再拦
    editGuard: null,     // 正在等用户确认「仍然编辑」的条目 id
    hits: null,          // 详情正文里当前的命中：{ key, sig, index, total }
    hitsOther: null,     // 当前页签里没有、另一个页签里有：{ which, count }
    hitAt: {},           // 「条目|页签|词」→ 上次停在第几处，回来还在
    findOpen: false,     // 详情里的查找条
    findText: '',
    findFocusWanted: false,
    outlineOpen: false,  // 窄窗口下目录是不是摊开的
    lastRenderedId: null,
    ctx: null,           // 当前套用的情境 id
    ctxPrev: null,       // 套用之前的状态：再点一次同一个情境就退回去
    segExtra: {},       // 「条目 id|页签」→ 用鼠标划出来的几句原文：句子编号挑不到「半句」，它能
    segAnchor: {},      // 「条目 id|页签」→ 上一次点的是第几句：Shift 连选以它为起点
  };

  const bannerActions = new Map();
  let bannerSeq = 0;
  let hitBarSig = '';
  let outlineResizeBound = false;
  /* 当前这份目录的「标出当前这一节」函数。放在外面是因为有两个时机要再跑一次它：
     窗口拉大拉小（目录在「一条」和「侧轨」之间换形态，滚动条换了主人）、
     以及窄栏里把目录展开的那一下（展开前列表是 display:none，量不出位置）。 */
  let outlineMark = null;
  /* 目录里「刚点过去的那一节」。目录跳到文末那几节时，正文不够长、滚不到顶，
     按位置算出来的「当前这一节」会停在上一节——点了 73 却亮着 72.1，像是没跳过去。
     所以跳的那一下先把点的那一节钉住，等用户自己再滚（滚轮 / 触摸 / 按键 / 之后的滚动）再交还给位置。 */
  let outlinePin = null;

  /* ───────── 保存的收尾 ─────────
     坏文件被「修好保存」时，vault 会给它补一个真 ULID，并把它从「待修复」里摘掉。
     界面这边要跟着搬两样东西：选中项和已填的变量值（否则详情会突然空掉、填好的变量会丢）。
     如果当时正停在「待修复」视图，还要切回「全部条目」——否则修好的那条从列表里消失了，
     右边却还挂着它的详情，看起来像把文件弄丢了。 */
  const _vaultSave = V.save.bind(V);
  V.save = async (item, opts) => {
    const beforeId = item && item.id;
    const wasBroken = !!(item && item.broken);
    const res = await _vaultSave(item, opts);
    if (res && res.ok && beforeId && item.id !== beforeId) {
      if (state.selectedId === beforeId) state.selectedId = item.id;
      if (state.varValues[beforeId]) {
        state.varValues[item.id] = state.varValues[beforeId];
        delete state.varValues[beforeId];
      }
      dropSeg(beforeId);
    }
    if (res && res.ok && wasBroken) {
      if (state.view === 'broken') state.view = 'all';
      toast('已修好，这条回到「全部条目」');
    }
    return res;
  };

  /* ───────── 小工具 ───────── */
  function fmtTime(iso) {
    if (!iso) return '';
    const t = Date.parse(iso);
    if (!t) return '';
    const d = Math.floor((Date.now() - t) / 1000);
    if (d < 60) return '刚刚';
    if (d < 3600) return Math.floor(d / 60) + ' 分钟前';
    if (d < 86400) return Math.floor(d / 3600) + ' 小时前';
    if (d < 86400 * 7) return Math.floor(d / 86400) + ' 天前';
    const dt = new Date(t);
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  }
  function fmtDate(iso) {
    if (!iso) return '';
    const dt = new Date(Date.parse(iso));
    if (isNaN(dt)) return '';
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  }
  /* 千分位。不用 toLocaleString：不同运行时给的分隔符不一样，而「长文 · 52,340 字」是要写进截图和文档的。 */
  function fmtCount(n) {
    return String(Math.round(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  /* doc = 文稿：AI 给的长篇输出、方案、报告。它和 prompt 的用法完全不同——
     提示词是整条复制去用，文稿是「挑几句 / 挑一节」去用，所以类型上要分得开。 */
  const TYPE_LABEL = { prompt: '提示词', note: '笔记', doc: '文稿', link: '链接', snippet: '片段', idea: '想法' };

  function varsOf(text) {
    const out = [];
    const re = /\{\{\s*([^\s{}]+)\s*\}\}/g;
    let m;
    while ((m = re.exec(text || ''))) if (!out.includes(m[1])) out.push(m[1]);
    return out;
  }
  function applyVars(text, values) {
    return String(text || '').replace(/\{\{\s*([^\s{}]+)\s*\}\}/g, (all, name) => {
      const v = values[name];
      return v && String(v).trim() ? String(v).trim() : all;
    });
  }

  /* ───────── 内置变量 ─────────
     日期 / 时间 / 星期这类东西不该让用户每次去填：复制的那一刻现算。
     {{剪贴板}} 不在这里——它只在用户点了「读取剪贴板」之后才有值，
     锦囊不会悄悄去读剪贴板（隐私口径：什么离开本机要说清楚，剪贴板虽然不出本机，也不该在不知情时被读）。 */
  function builtinValues() {
    const d = new Date();
    const p2 = (n) => String(n).padStart(2, '0');
    const date = `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
    const time = `${p2(d.getHours())}:${p2(d.getMinutes())}`;
    return {
      '日期': date,
      '时间': time,
      '日期时间': `${date} ${time}`,
      '星期': ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'][d.getDay()],
    };
  }
  function valuesFor(item) {
    return Object.assign(builtinValues(), state.varValues[item.id] || {});
  }
  /* 原始稿里也有 {{变量}}，但它不该看起来「能填」——那是原文的一部分，不是提炼稿里的表单。
     渲染原始稿时传这个哨兵：占位符原样显示成普通文字。 */
  const PLAIN_VARS = { __plain: true };
  function varTokenHTML(name, v, plain) {
    if (plain) return esc('{{' + name + '}}');
    const built = S.isBuiltinVar(name);
    const tip = !built ? '' : (name === '剪贴板' ? ' title="点上面的「读取剪贴板」才会填"' : ' title="内置变量：复制时按当时的时间填"');
    if (v && String(v).trim()) return `<span class="var-token filled${built ? ' builtin' : ''}"${tip}>${esc(String(v).trim())}</span>`;
    return `<span class="var-token empty${built ? ' builtin' : ''}"${tip}>{{${esc(name)}}}</span>`;
  }
  function renderTokens(text, values) {
    const src = String(text || '');
    const plain = !!(values && values.__plain);
    const re = /\{\{\s*([^\s{}]+)\s*\}\}/g;
    let out = '', last = 0, m;
    while ((m = re.exec(src))) {
      out += esc(src.slice(last, m.index));
      out += varTokenHTML(m[1], values[m[1]], plain);
      last = m.index + m[0].length;
    }
    out += esc(src.slice(last));
    return out;
  }

  /* 提炼稿是 Markdown，但变量占位符要保持可交互，所以不用通用渲染器，自己按行解析：
     标题 / 列表（可嵌套）/ 引用 / 分隔线 / 围栏代码块 / 段落（保留作者自己的换行）。
     渲染拆成两层：renderLines 负责「一段行 → HTML」，splitBlocks 负责「整篇 → 段」。
     这样详情页可以把每一段变成能单独挑出来复制的东西——「只复用其中几句」是复用里最常见的一档。 */

  function renderInline(src, values) {
    const plain = !!(values && values.__plain);
    const re = /(`+)([^\n]*?)\1|\{\{\s*([^\s{}]+)\s*\}\}|\*\*([^*\n]+)\*\*|\*([^*\n]+)\*|\[([^\]\n]+)\]\((https?:\/\/[^)\s]+)\)/g;
    let out = '', last = 0, m;
    while ((m = re.exec(src))) {
      out += esc(src.slice(last, m.index));
      if (m[1]) out += `<code>${esc(m[2])}</code>`;
      else if (m[3]) out += varTokenHTML(m[3], values && values[m[3]], plain);
      else if (m[4]) out += `<strong>${esc(m[4])}</strong>`;
      else if (m[5]) out += `<em>${esc(m[5])}</em>`;
      else out += `<a href="${esc(m[7])}" target="_blank" rel="noreferrer noopener">${esc(m[6])}</a>`;
      last = m.index + m[0].length;
    }
    return out + esc(src.slice(last));
  }

  /* 行级判断和「整篇 → 段 → 句」都只有一份实现（units.js）：界面按它渲染、按它编号，
     AI 拿到的也是同一份编号，两边说的「第 3 句」才是同一句。 */
  const U = SY.Units;
  const isFence = U.isFence;
  const isHeading = U.isHeading;
  const isHr = U.isHr;
  const isQuote = U.isQuote;
  const listItem = U.listItem;
  const isBlockStart = U.isBlockStart;

  /* 表格：AI 给的方案里几乎必有，以前这里只当普通段落，一屏竖线原样糊在眼前。
     认「表头行 + 分隔行」这一对才算表格——单看一行竖线会把正文里带竖线的话误判成表格。 */
  const TABLE_ROW = U.TABLE_ROW;
  const TABLE_SEP = U.TABLE_SEP;
  const isTableAt = U.isTableAt;
  function tableCells(line) {
    return String(line).trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
  }
  function renderTableHTML(head, rows, values) {
    const th = head.map((c) => `<th>${renderInline(c, values)}</th>`).join('');
    const body = rows
      .map((r) => `<tr>${head.map((_, k) => `<td>${renderInline(r[k] || '', values)}</td>`).join('')}</tr>`)
      .join('');
    return `<div class="table-wrap"><table><thead><tr>${th}</tr></thead><tbody>${body}</tbody></table></div>`;
  }

  function renderListHTML(items, values) {
    let i = 0;
    const build = (indent, start) => {
      const ordered = items[i] && items[i].ordered;
      /* 挑出来的单条常是「第 3 条」，编号得保住，不然粘出去就从 1 开始了 */
      let s = ordered ? `<ol${start && start > 1 ? ` start="${start}"` : ''}>` : '<ul>';
      while (i < items.length && items[i].indent >= indent) {
        if (items[i].indent > indent) { s += `<li>${build(items[i].indent)}</li>`; continue; }
        const it = items[i++];
        let inner = renderInline(it.text, values).replace(/\n/g, '<br>');
        if (i < items.length && items[i].indent > indent) inner += build(items[i].indent);
        s += `<li>${inner}</li>`;
      }
      return s + (ordered ? '</ol>' : '</ul>');
    };
    return items.length ? build(items[0].indent, items[0].num) : '';
  }

  /* 一段行 → HTML。out 是调用方给的数组，方便逐段拼。 */
  function renderLines(lines, values, out) {
    let i = 0;
    while (i < lines.length) {
      const line = lines[i];
      if (!line.trim()) { i++; continue; }

      const fence = line.match(/^\s*(`{3,}|~{3,})\s*([\w+-]*)\s*$/);
      if (fence) {
        const mark = fence[1][0];
        const close = new RegExp('^\\s*' + mark + '{' + fence[1].length + ',}\\s*$');
        const body = [];
        i++;
        while (i < lines.length && !close.test(lines[i])) { body.push(lines[i]); i++; }
        if (i < lines.length) i++; // 吃掉收尾的围栏
        out.push(`<figure class="code-block"><figcaption><span class="lang">${esc(fence[2] || '代码')}</span></figcaption><pre><code>${renderTokens(body.join('\n'), values)}</code></pre></figure>`);
        continue;
      }

      const h = line.match(/^(#{1,6})\s+(.*)$/);
      if (h) {
        const lvl = Math.min(h[1].length, 4);
        out.push(`<h${lvl}>${renderInline(h[2], values)}</h${lvl}>`);
        i++; continue;
      }

      if (isHr(line)) { out.push('<hr>'); i++; continue; }

      if (isQuote(line)) {
        const buf = [];
        while (i < lines.length && isQuote(lines[i])) { buf.push(lines[i].replace(/^\s*>\s?/, '')); i++; }
        out.push(`<blockquote>${renderInline(buf.join('\n'), values).replace(/\n/g, '<br>')}</blockquote>`);
        continue;
      }

      if (listItem(line)) {
        const items = [];
        while (i < lines.length) {
          const m = listItem(lines[i]);
          if (m) {
            items.push({ indent: m[1].replace(/\t/g, '  ').length, ordered: /\d/.test(m[2]), num: parseInt(m[2], 10) || 1, text: m[3] });
            i++; continue;
          }
          if (lines[i].trim() && /^\s{2,}/.test(lines[i]) && items.length) {
            items[items.length - 1].text += '\n' + lines[i].trim();
            i++; continue;
          }
          break;
        }
        out.push(renderListHTML(items, values));
        continue;
      }

      if (isTableAt(lines, i)) {
        const head = tableCells(lines[i]);
        i += 2;
        const rows = [];
        while (i < lines.length && TABLE_ROW.test(lines[i])) { rows.push(tableCells(lines[i])); i++; }
        out.push(renderTableHTML(head, rows, values));
        continue;
      }

      const buf = [];
      while (i < lines.length && lines[i].trim() && !isBlockStart(lines[i]) && !isHr(lines[i]) && !isTableAt(lines, i)) { buf.push(lines[i]); i++; }
      out.push(`<p>${renderInline(buf.join('\n'), values).replace(/\n/g, '<br>')}</p>`);
    }
    return out;
  }

  function renderMarkdown(text, values) {
    return renderLines(String(text || '').replace(/\r\n?/g, '\n').split('\n'), values, []).join('');
  }

  /* 整篇 → 段。粒度按「用户想单独复用的最小单位」来定：
     一段话、一串列表（连同子项和续行）、一个代码块、一段引用、一个标题。
     分隔线没有内容，直接丢掉；标题不并进后面的段落——想连标题一起用就多挑一句，
     复制出来照样是对的。实现和 AI 用的是同一份（units.js）。 */
  function splitBlocks(text) { return U.blocks(text); }

  function stripMarkdown(s) {
    return String(s)
      .replace(/^#{1,6}\s+/gm, '')
      .replace(/\*\*(.+?)\*\*/g, '$1')
      .replace(/(^|\s)\*(.+?)\*(?=\s|$)/g, '$1$2')
      .replace(/`{1,3}([^`]*)`{1,3}/g, '$1')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/^\s*>\s?/gm, '')
      .trim();
  }

  /* ───────── 挑句：只想复用其中几句 ─────────
     粒度是「句」，不是「段」：一段话按句切，列表按条目切，标题 / 引用 / 表格 / 代码整块算一句。
     选中按「条目 id + 页签」记：提炼版和原始稿各挑各的，切走再回来还在。
     正文一变（改完保存、退回版本、AI 补了提炼稿）就自动作废——否则编号会指到别的内容上去。 */
  function segKey(id, which) { return id + '|' + which; }
  function textOf(item, which) { return which === 'raw' ? (item.raw || '') : (item.distilled || ''); }
  /* 换行统一成 \n 之后的正文：句子编号（start / end）是在这一份上量的，切原文必须用同一份。 */
  function normText(item, which) { return String(textOf(item, which)).replace(/\r\n?/g, '\n'); }
  /* 原始稿也按 Markdown 切段、也渲染成 Markdown：长文（AI 给的方案、报告）本来就该有标题、
     列表和「整节」可挑。字一个不改——复制永远是原文，只是「看」的时候像篇文章。 */
  function blocksFor(item, which) {
    return splitBlocks(textOf(item, which));
  }
  /* 拆好的句子（带整篇下标）：渲染、挑句、复制、发 AI 都用这一份，正文不变就不重拆。
     界面点亮的编号和发给模型的编号是同一个 n——所以模型说「3–6 是一组」，亮起来的就是那几句。 */
  function unitsFor(item, which) {
    const key = segKey(item.id, which);
    const text = normText(item, which);
    const hit = state.units[key];
    if (hit && hit.text === text) return hit;
    return (state.units[key] = { text, list: U.units(text) });
  }
  function activeWhich() { return state.tab === 'raw' ? 'raw' : 'distilled'; }
  function segStore(item, which) {
    const key = segKey(item.id, which);
    const text = textOf(item, which);
    if (state.segText[key] !== text) {
      state.segText[key] = text;
      state.segSel[key] = [];
      state.segExtra[key] = [];
      state.segAnchor[key] = null;
    }
    return state.segSel[key] || (state.segSel[key] = []);
  }
  /* 鼠标划出来的几句：句子编号挑不到「半句」，它能。 */
  function extraStore(item, which) {
    segStore(item, which);   // 顺带做「正文变了就作废」
    const key = segKey(item.id, which);
    return state.segExtra[key] || (state.segExtra[key] = []);
  }
  /* 挑中的句子按正文顺序合并成「连着的一截」：连着的三句就是原文里的那一截，
     中间没挑的句子不会混进来。复制、存为提炼版都以「截」为单位。 */
  function pickedRuns(item, which) {
    const list = unitsFor(item, which).list;
    const runs = [];
    for (const n of segStore(item, which)) {
      const u = list[n];
      if (!u) continue;
      const last = runs[runs.length - 1];
      if (last && last.to === n - 1) { last.to = n; last.units.push(u); }
      else runs.push({ from: n, to: n, units: [u] });
    }
    return runs;
  }
  function pickedCount(item, which) { return pickedRuns(item, which).length + extraStore(item, which).length; }
  function dropSeg(id) {
    for (const which of ['distilled', 'raw']) {
      const key = segKey(id, which);
      delete state.segSel[key];
      delete state.segText[key];
      delete state.segExtra[key];
      delete state.segAnchor[key];
      delete state.renderMore[key];
      delete state.units[key];
    }
  }
  /* 点一句 = 挑 / 放这一句；按住 Shift 点另一句 = 从上一次点的那个编号一路挑到这里。
     长文里「这一节的四句我都要」是一下子的事。 */
  function toggleUnit(item, which, n, shift) {
    const list = unitsFor(item, which).list;
    if (!(n >= 0) || n >= list.length) return;
    const sel = segStore(item, which);
    const key = segKey(item.id, which);
    const anchor = state.segAnchor[key];
    if (shift && anchor !== null && anchor !== undefined && anchor !== n) {
      const lo = Math.min(anchor, n), hi = Math.max(anchor, n);
      for (let k = lo; k <= hi; k++) if (sel.indexOf(k) < 0) sel.push(k);
    } else {
      const at = sel.indexOf(n);
      if (at >= 0) sel.splice(at, 1);
      else sel.push(n);
    }
    sel.sort((a, b) => a - b);
    state.segAnchor[key] = n;
    /* Shift 连选时浏览器会顺手把两处之间的文字也选上，那不是用户想要的：
       选区一出现就浮出「挑出所选」，半屏被涂成一片。收掉。 */
    if (shift) {
      const s = window.getSelection ? window.getSelection() : null;
      if (s && s.removeAllRanges) s.removeAllRanges();
      hidePickPop();
    }
    refreshSegUI();
  }
  /* 段落左边的圆点：整段一起挑 / 一起放。 */
  function pickBlock(item, which, bi) {
    const mine = unitsFor(item, which).list.filter((u) => u.bi === bi).map((u) => u.n);
    if (!mine.length) return;
    const sel = segStore(item, which);
    const allOn = mine.every((n) => sel.indexOf(n) >= 0);
    for (const n of mine) {
      const at = sel.indexOf(n);
      if (allOn) { if (at >= 0) sel.splice(at, 1); }
      else if (at < 0) sel.push(n);
    }
    sel.sort((a, b) => a - b);
    state.segAnchor[segKey(item.id, which)] = mine[0];
    refreshSegUI();
  }
  /* 标题上的「挑这节」：把这一节（到下一个同级标题为止）整节挑出来。 */
  function pickSection(item, which, bi) {
    const blocks = blocksFor(item, which);
    if (!blocks[bi] || blocks[bi].kind !== 'heading') return;
    const end = sectionEnd(blocks, bi);
    const sel = segStore(item, which);
    let first = -1;
    for (const u of unitsFor(item, which).list) {
      if (u.bi < bi || u.bi >= end) continue;
      if (first < 0) first = u.n;
      if (sel.indexOf(u.n) < 0) sel.push(u.n);
    }
    if (first < 0) return;
    sel.sort((a, b) => a - b);
    state.segAnchor[segKey(item.id, which)] = first;
    refreshSegUI();
  }
  function addExtra(item, which, text) {
    const t = String(text || '').replace(/[ \t]+\n/g, '\n').trim();
    if (!t) return false;
    const list = extraStore(item, which);
    if (list.some((x) => x === t)) return false;
    list.push(t);
    refreshSegUI();
    return true;
  }
  function dropExtra(item, which, i) {
    const list = extraStore(item, which);
    if (i < 0 || i >= list.length) return;
    list.splice(i, 1);
    refreshSegUI();
  }
  function clearSeg(item, which) {
    const sel = segStore(item, which);
    const extra = extraStore(item, which);
    if (!sel.length && !extra.length) return;
    sel.length = 0;
    extra.length = 0;
    state.segAnchor[segKey(item.id, which)] = null;
    refreshSegUI();
  }
  /* 一截挑出来的东西复制出去长什么样：同一段里的几句拼回原文那一截（一字不改），
     跨段的按段落分开，中间空一行。 */
  function runText(text, run, mode, values, which) {
    const parts = [];
    let i = 0;
    while (i < run.units.length) {
      const first = run.units[i];
      let j = i;
      while (j + 1 < run.units.length && run.units[j + 1].bi === first.bi) j++;
      const slice = text.slice(first.start, run.units[j].end);
      parts.push(blockCopyText({ kind: first.kind, text: slice, code: first.kind === 'code' ? first.code : '' }, mode, values, which));
      i = j + 1;
    }
    return parts.join('\n\n');
  }
  /* 挑出来的东西按正文顺序排好：一截一截的原文字，鼠标划出来的句子跟在后面。
     复制、存为提炼版都用这一份。存的时候不填变量——存的是模板，{{变量}} 要留着。 */
  function pickedTexts(item, which) {
    const text = normText(item, which);
    const runs = pickedRuns(item, which).map((r) => runText(text, r, 'md', {}, which));
    return runs.concat(extraStore(item, which)).map((t) => String(t || '').trim()).filter(Boolean);
  }

  /* 一段复制出去该长什么样：Markdown 原样；纯文本去掉记号，代码块只给代码不给围栏。
     原始稿永远原样——那是用户当时真正说的话。 */
  function blockCopyText(b, mode, values, which) {
    if (which === 'raw') return b.text;
    const filled = applyVars(b.text, values);
    if (mode === 'md') return filled;
    if (b.kind === 'code') return applyVars(b.code || '', values);
    return stripMarkdown(filled);
  }

  /* 挑句的提示放在正文下面，不放在正文上面：它是「还能这么用」，不该把第一段挤到屏幕外。
     只教最要紧的一步（点句子），剩下的等底栏出来自己看得见——原来那两行把圆点、整节、存成提炼稿
     全说了一遍，反而像说明书。 */
  function segHintHTML(item, which) {
    if (state.editing) return '';
    if (unitsFor(item, which).list.length < 2) return '';
    return `<div class="seg-hint">${I.spark}<span>只想用其中几句？点句子就能挑出来；点左边的圆点挑整段。</span></div>`;
  }

  function segBarHTML(item, which) {
    const list = unitsFor(item, which).list;
    const sel = segStore(item, which);
    const extra = extraStore(item, which);
    if (!sel.length && !extra.length) return '';
    const n = pickedRuns(item, which).length + extra.length;
    const chars = sel.reduce((s, i) => s + (list[i] ? charsOf(list[i].text) : 0), 0)
      + extra.reduce((s, t) => s + charsOf(t), 0);
    const chips = extra.map((t, i) => `<button class="sb-chip" data-act="drop-extra" data-i="${i}" title="点一下去掉这一句" aria-label="去掉这一句">「${esc(t.length > 16 ? t.slice(0, 16) + '…' : t)}」${I.x}</button>`).join('');
    const canWrite = !V.readOnly && !item.trashed;
    return `<div class="seg-bar" role="status">
      <span class="sb-count">已选 <b>${n}</b> 处 · ${sel.length} 句 · 约 ${chars} 字</span>
      ${chips ? `<span class="sb-chips">${chips}</span>` : ''}
      <span class="spacer"></span>
      <button class="btn sm ghost" data-act="clear-seg">清空</button>
      <button class="btn sm" data-act="copy-sel-md">${I.copy}<span>复制 Markdown</span></button>
      <button class="btn sm primary" data-act="copy-sel">${I.copy}<span>复制所选</span></button>
      ${canWrite ? `<button class="btn sm tint" data-act="save-picked" title="把挑出来的这些原样存成这条的提炼版（旧版本留在「版本」里，原始稿不动）">${I.check}<span>存为提炼版</span></button>` : ''}
    </div>`;
  }

  /* 一句 → 行内 HTML（去掉外层 <p>，好让同一段里的几句连成一段话）。
     句末的空白要原样补回去：句子切分时空白跟在前一句后面，渲染时它被丢掉了，
     不补的话英文两句之间就没有空格了（原始稿按 pre-wrap 排，缺了换行也会粘成一行）。 */
  function unitInlineHTML(u, values) {
    const t = String(u.text || '');
    const html = renderLines(t.split('\n'), values, []).join('');
    const inner = html.replace(/^<p>/, '').replace(/<\/p>$/, '');
    const tail = t.match(/\s+$/);
    return inner + (tail ? esc(tail[0]) : '');
  }

  /* 一段 → HTML。段里只有一句就整块可点；有好几句就逐句可点（句子还是连着排的）。
     标题段多两个按钮：整节复制、整节挑出来——长文里最常复用的单位其实是「一节」。 */
  function blockHTML(which, b, bi, units, values, sel) {
    const vals = which === 'raw' ? PLAIN_VARS : values;
    const mine = units.filter((u) => u.bi === bi);
    const isOn = (u) => sel.indexOf(u.n) >= 0;
    const all = mine.length > 0 && mine.every(isOn);
    const some = mine.some(isOn);
    const cls = `blk-body${which === 'raw' ? ' raw' : ''}`;
    let body;
    if (mine.length <= 1) {
      const u = mine[0];
      body = u
        ? `<div class="${cls} unit block${all ? ' sel' : ''}" data-act="toggle-unit" data-u="${u.n}">${renderLines(b.lines, vals, []).join('')}</div>`
        : `<div class="${cls}">${renderLines(b.lines, vals, []).join('')}</div>`;
    } else if (b.kind === 'para') {
      /* 一段话拆成几句：几句还得连着排成一段，不然每句一个 <p> 就成了另一篇东西 */
      body = `<div class="${cls}"><p>${mine.map((u) => `<span class="unit${isOn(u) ? ' sel' : ''}" data-act="toggle-unit" data-u="${u.n}">${unitInlineHTML(u, vals)}</span>`).join('')}</p></div>`;
    } else {
      body = `<div class="${cls}">${mine.map((u) => `<div class="unit block${isOn(u) ? ' sel' : ''}" data-act="toggle-unit" data-u="${u.n}">${renderLines(String(u.text || '').split('\n'), vals, []).join('')}</div>`).join('')}</div>`;
    }
    const sec = b.kind === 'heading'
      ? `<span class="blk-sec">
          <button class="bs-btn" data-act="pick-section" data-seg="${bi}" title="把这一节整节挑出来（到下一个同级标题为止）" aria-label="挑出这一节">${I.plus}<span>挑这节</span></button>
          <button class="bs-btn" data-act="copy-section" data-seg="${bi}" title="复制这一节（到下一个同级标题为止）" aria-label="复制这一节">${I.copy}<span>整节</span></button>
        </span>`
      : '';
    return `<div class="blk${all ? ' sel' : (some ? ' part' : '')}${sec ? ' has-sec' : ''}" data-seg="${bi}">
      <button class="blk-num" data-act="pick-block" data-seg="${bi}" aria-pressed="${all}" aria-label="挑出这一段" title="${mine.length > 1 ? `挑出这一整段（${mine.length} 句）` : '挑出这一段'}">${all ? '✓' : (some ? '–' : '·')}</button>
      ${body}
      ${sec}
      <button class="blk-copy" data-act="copy-seg" data-seg="${bi}" title="只复制这一段" aria-label="只复制这一段">${I.copy}</button>
    </div>`;
  }

  /* ───────── 长文：先渲染前面一段 ─────────
     几万字的正文一次性铺开，详情页会明显卡一下（这就是「点开就卡」那个老问题的根）。
     做法是分批渲染：第一次只给前面若干段，点「继续显示后面 N 段」再往下加。
     复制永远是整篇——分批只影响「看」，不影响「用」，免得用户以为复制会丢东西。 */
  const RENDER_CAP = 50000;    // 正文超过这么多字才分批
  const RENDER_FIRST = 40;     // 第一次最多渲染这么多段
  const RENDER_CHARS = 12000;  // 或者这么多字，先到先算
  const RENDER_STEP = 40;      // 每点一次「继续显示」再加这么多段
  const RAW_HINT_AT = 5000;   // 新建弹窗里超过这么多字就提示「这篇很长」

  function charsOf(text) { return String(text || '').replace(/\s+/g, '').length; }

  function renderedCount(item, which, blocks) {
    const key = segKey(item.id, which);
    const saved = state.renderMore[key];
    if (saved) return Math.min(blocks.length, saved);
    if (charsOf(textOf(item, which)) <= RENDER_CAP) return blocks.length;
    let n = 0, chars = 0;
    while (n < blocks.length && n < RENDER_FIRST && chars < RENDER_CHARS) { chars += charsOf(blocks[n].text); n++; }
    return Math.max(1, n);
  }

  /* 详情页正文：只有一段、而且那一段只有一句时不加任何按钮（没必要给唯一的一句加东西）；
     其它情况一律逐句可挑。 */
  function proseInnerHTML(item, values, which) {
    const blocks = blocksFor(item, which);
    const units = unitsFor(item, which).list;
    if (blocks.length < 2 && units.length < 2) {
      return which === 'raw' ? renderMarkdown(item.raw || '', PLAIN_VARS) : renderMarkdown(item.distilled || '', values);
    }
    const sel = segStore(item, which);
    const n = renderedCount(item, which, blocks);
    let html = blocks.slice(0, n).map((b, i) => blockHTML(which, b, i, units, values, sel)).join('');
    if (n < blocks.length) {
      const rest = blocks.slice(n);
      const restChars = rest.reduce((s, b) => s + charsOf(b.text), 0);
      html += `<div class="more-blocks">
        <button class="btn" data-act="render-more" data-which="${which}">继续显示后面 ${rest.length} 段（约 ${restChars} 字）</button>
        <span class="mb-note">这篇太长，先只渲染了前面 ${n} 段。复制不受影响——复制永远是整篇。</span>
      </div>`;
    }
    return html;
  }

  /* 「一节」= 这个标题，连同它下面直到下一个同级（或更高级）标题之前的全部段落。 */
  function sectionEnd(blocks, i) {
    const lvl = blocks[i].level || 1;
    let j = i + 1;
    while (j < blocks.length) {
      const b = blocks[j];
      if (b.kind === 'heading' && (b.level || 1) <= lvl) break;
      j++;
    }
    return j;
  }

  async function copySection(item, which, i) {
    const blocks = blocksFor(item, which);
    if (!blocks[i] || blocks[i].kind !== 'heading') return;
    const end = sectionEnd(blocks, i);
    const text = blocks.slice(i, end).map((b) => blockCopyText(b, 'text', valuesFor(item), which)).join('\n\n');
    if (!(await writeClipboard(text))) return;
    await markUsed(item);
    renderList(); renderDetail();
    toast(`已复制这一节（${end - i} 段）`);
  }

  /* ───────── AI 推荐的分组 ─────────
     「这附近的几句是一组」由模型给（ai.js 的 groups，编号和界面用的是同一份句子编号），
     界面只负责把它摆出来、让人一键挑上。
     没连模型、或者这条还没轮到整理，就退一步按小标题分组——但得如实写「按小标题分」，
     不能假装是 AI 觉得。 */
  function sigOf(text) {
    const s = String(text || '');
    let h = 5381;
    for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return (h >>> 0).toString(36) + '.' + s.length;
  }
  function aiGroupsOf(item) {
    const g = item && item.aiGroups;
    if (!Array.isArray(g) || !g.length) return [];
    if (!item.aiSig || item.aiSig !== sigOf(item.raw)) return [];   // 正文改过了，旧的推荐作废
    return g.filter((x) => x && Number.isFinite(x.from) && Number.isFinite(x.to)
      && x.to > x.from && String(x.label || '').trim());
  }
  /* 组名是模型给的，它常把标题原样抄回来（「# 检索评测」），摆到界面上之前先擦掉记号。
     存着的那份不动：那是它当时说的话，界面只负责好看。 */
  function groupLabel(g, max) {
    const s = String(g.label || '').replace(/^#{1,6}\s*/, '').replace(/\s+/g, ' ').trim();
    return max && s.length > max ? s.slice(0, max) + '…' : s;
  }
  function groupUnits(item, which, from, to) {
    const list = unitsFor(item, which).list;
    const us = list.slice(Math.max(0, from), Math.min(list.length, to + 1));
    return us.length ? { from: us[0].n, to: us[us.length - 1].n, units: us } : null;
  }
  function pickGroup(item, which, from, to) {
    const run = groupUnits(item, which, from, to);
    if (!run) return;
    const sel = segStore(item, which);
    for (const u of run.units) if (sel.indexOf(u.n) < 0) sel.push(u.n);
    sel.sort((a, b) => a - b);
    state.segAnchor[segKey(item.id, which)] = run.from;
    refreshSegUI();
    toast(`已挑上这一组（${run.units.length} 句），在下面复制或存成提炼稿`);
  }
  async function copyGroup(item, which, from, to) {
    const run = groupUnits(item, which, from, to);
    if (!run) return;
    const text = runText(normText(item, which), run, 'text', valuesFor(item), which);
    if (!(await writeClipboard(text))) return;
    await markUsed(item);
    renderList(); renderDetail();
    toast(`已复制这一组（${run.units.length} 句）`);
  }

  function aiGroupsHTML(item, which) {
    if (state.editing || which !== 'raw') return '';
    const list = unitsFor(item, which).list;
    if (list.length < 4) return '';
    let groups = aiGroupsOf(item).filter((g) => list[g.from] && list[g.to]);
    let title = 'AI 推荐的分组';
    let sub = '点「挑出来」把这几句挑上，再在下面复制或存成提炼稿';
    if (!groups.length) {
      const blocks = blocksFor(item, which);
      const heads = [];
      blocks.forEach((b, i) => { if (b.kind === 'heading') heads.push(i); });
      if (heads.length < 2) return '';
      groups = heads.map((bi) => {
        const end = sectionEnd(blocks, bi);
        const us = list.filter((u) => u.bi >= bi && u.bi < end);
        if (us.length < 2) return null;
        const label = String(blocks[bi].text || '').replace(/^#{1,6}\s*/, '').replace(/\s+/g, ' ').trim();
        return { label: label.length > 16 ? label.slice(0, 16) + '…' : label, from: us[0].n, to: us[us.length - 1].n };
      }).filter(Boolean).slice(0, 8);
      if (groups.length < 2) return '';
      title = '按小标题分的组';
      sub = aiReady()
        ? '这条还没轮到 AI 整理，先按小标题分；整理完这里会换成按意思分的组'
        : '没连模型，所以先按小标题分；在设置里连上模型之后，这里会换成按意思分的组';
    }
    const cards = groups.map((g) => {
      const us = list.slice(g.from, g.to + 1);
      if (us.length < 2) return '';
      const chars = us.reduce((s, u) => s + charsOf(u.text), 0);
      const head = String(us[0].text || '').replace(/\s+/g, ' ').trim();
      return `<div class="ag-card">
        <div class="ag-top"><span class="ag-label">${esc(groupLabel(g))}</span><span class="ag-meta">第 ${g.from + 1}–${g.to + 1} 句 · ${us.length} 句 · 约 ${chars} 字</span></div>
        <div class="ag-preview">${esc(head.length > 54 ? head.slice(0, 54) + '…' : head)}</div>
        <div class="ag-acts">
          <button class="btn sm" data-act="group-pick" data-from="${g.from}" data-to="${g.to}">${I.plus}<span>挑出来</span></button>
          <button class="btn sm" data-act="group-copy" data-from="${g.from}" data-to="${g.to}">${I.copy}<span>复制这组</span></button>
        </div>
      </div>`;
    }).join('');
    if (!cards) return '';
    return `<div class="ai-groups">
      <div class="ag-head">${I.spark}<span class="ag-title">${title}</span><span class="ag-sub">${sub}</span></div>
      <div class="ag-list">${cards}</div>
    </div>`;
  }

  /* 提炼版是默认页，而分组是按原始稿的句子编号算的，所以卡片只画在原始稿那一页。
     结果是：长文存进来、AI 也整理完了，人打开看到的还是那份短提炼稿，
     「AI 帮我把附近几句并成了一组」这件事根本看不见——那正是当初最想要的功能。
     这一条窄带只做一件事：如实说原始稿里有几组、叫什么，点一下过去看。
     不在这里直接挑：挑句是按页签记的，在提炼版这一页挑原始稿的句子会挑错东西。 */
  function aiGroupsBridgeHTML(item) {
    if (state.editing) return '';
    const raw = String(item.raw || '').trim();
    /* 两边是同一篇时「去看」跳过去还是它，不如不说 */
    if (!raw || raw === String(item.distilled || '').trim()) return '';
    const list = unitsFor(item, 'raw').list;
    if (list.length < 4) return '';
    const groups = aiGroupsOf(item).filter((g) => list[g.from] && list[g.to] && g.to > g.from);
    if (!groups.length) return '';
    const names = groups.slice(0, 3).map((g) => esc(groupLabel(g, 16))).join(' · ');
    const how = groups.length === 1 ? '一组' : `${groups.length} 组`;
    const tail = groups.length > 3 ? ` 等 ${groups.length} 组` : '';
    return `<div class="ai-bridge">${I.spark}
      <span class="ab-text">AI 在原始稿里挑出了 <b>${how}</b>相近的句子：${names}${tail}</span>
      <button class="link-btn" data-act="go-raw-groups">去看原始稿</button>
    </div>`;
  }

  /* 挑了句子之后，详情页多一条底栏（已选几处 / 复制 / 存为提炼稿）。
     底栏是另画在正文下面的，这里只负责给容器挂个 class，样式靠它。 */
  function syncSegHint() {
    const el = $('#detail');
    if (!el) { document.body.classList.remove('has-segbar'); return; }
    const item = selected();
    const on = !!item && !state.editing && state.tab !== 'versions' && pickedCount(item, activeWhich()) > 0;
    el.classList.toggle('has-seg', on);
    /* 底栏在的时候提示要往上挪：它俩都在右下角，提示会正好盖住「复制所选」。 */
    document.body.classList.toggle('has-segbar', on);
  }

  /* 挑句只改 class 和底栏，不重画正文：重画会把选中的文字、焦点和滚动位置一起弄丢。 */
  function refreshSegUI() {
    const item = selected();
    if (!item) return;
    const which = activeWhich();
    const list = unitsFor(item, which).list;
    const sel = segStore(item, which);
    const prose = $('#d-prose');
    if (prose) {
      prose.querySelectorAll('.unit[data-u]').forEach((el) => {
        el.classList.toggle('sel', sel.indexOf(Number(el.dataset.u)) >= 0);
      });
      /* 段落的圆点：整段都挑上了是 ✓，挑了一半是 –，没挑是 · */
      const byBlock = new Map();
      for (const u of list) {
        const rec = byBlock.get(u.bi) || { total: 0, on: 0 };
        rec.total++;
        if (sel.indexOf(u.n) >= 0) rec.on++;
        byBlock.set(u.bi, rec);
      }
      prose.querySelectorAll('.blk').forEach((el) => {
        const rec = byBlock.get(Number(el.dataset.seg)) || { total: 0, on: 0 };
        const all = rec.total > 0 && rec.on === rec.total;
        const some = rec.on > 0;
        el.classList.toggle('sel', all);
        el.classList.toggle('part', !all && some);
        const num = el.querySelector('.blk-num');
        if (num) {
          num.textContent = all ? '✓' : (some ? '–' : '·');
          num.setAttribute('aria-pressed', all ? 'true' : 'false');
        }
      });
    }
    const slot = $('#seg-bar-slot');
    if (slot) slot.innerHTML = segBarHTML(item, which);
    syncSegHint();
  }

  /* ───────── 鼠标划选：划出来的几句也算「挑」 ─────────
     段落编号只能整段挑；可有时候要的就是半段里的一句。
     划选之后在选区下面浮一个小按钮，点一下把这句收进底栏——
     和整段挑出来的东西排在一起，复制、存为提炼版都带上它。 */
  let pickPop = null;
  let pickText = '';

  function hidePickPop() {
    if (pickPop) pickPop.hidden = true;
    pickText = '';
  }

  function showPickPop() {
    const item = selected();
    if (!item || state.editing || state.tab === 'versions' || state.overlay) { hidePickPop(); return; }
    const sel = window.getSelection ? window.getSelection() : null;
    const clean = sel ? String(sel.toString() || '').replace(/[ \t]+\n/g, '\n').trim() : '';
    if (clean.length < 2 || !sel || !sel.rangeCount) { hidePickPop(); return; }
    const prose = $('#d-prose');
    if (!prose) { hidePickPop(); return; }
    const range = sel.getRangeAt(0);
    if (!prose.contains(range.commonAncestorContainer)) { hidePickPop(); return; }
    if (!pickPop) {
      pickPop = document.createElement('div');
      pickPop.id = 'pick-pop';
      pickPop.hidden = true;
      pickPop.innerHTML = `<button class="pp-btn" data-act="pick-sel">${I.plus}<span>挑出所选</span></button>`;
      /* mousedown 不许默认：默认动作会把刚划的选区清掉，一点下去等于什么都没选。 */
      pickPop.addEventListener('mousedown', (ev) => ev.preventDefault());
      document.body.appendChild(pickPop);
    }
    const rect = range.getBoundingClientRect();
    pickText = clean;
    pickPop.hidden = false;
    const w = pickPop.offsetWidth || 120;
    const x = Math.min(window.innerWidth - w - 12, Math.max(12, rect.left + rect.width / 2 - w / 2));
    const y = Math.min(window.innerHeight - 52, rect.bottom + 8);
    pickPop.style.left = Math.round(x) + 'px';
    pickPop.style.top = Math.round(y) + 'px';
  }

  function toast(text, action) {
    const box = $('#toasts');
    const el = document.createElement('div');
    el.className = 'toast';
    el.innerHTML = `${I.check}<span>${esc(text)}</span>`;
    const acts = Array.isArray(action) ? action : (action ? [action] : []);
    for (const a of acts) {
      const b = document.createElement('button');
      b.className = 't-act';
      b.textContent = a.label;
      /* 先把提示摘掉再执行：动作里可能要弹别的浮层，留着一条旧提示会叠在上面。 */
      b.onclick = () => { el.remove(); a.run(); };
      el.appendChild(b);
    }
    box.appendChild(el);
    announce(text);
    setTimeout(() => {
      el.classList.add('out');
      setTimeout(() => el.remove(), 200);
    }, acts.length ? 6000 : 2600);
  }
  function announce(text) { const sr = $('#sr'); if (sr) sr.textContent = text; }
  /* 批量改动的提示一次只留最新的一条：旧的那条里还挂着「撤销」，而撤销永远只撤最近一次，
     留着它等于给了一个会撤错东西的按钮。 */
  function toastOp(text, action) {
    const box = $('#toasts');
    if (box) box.querySelectorAll('.toast.op').forEach((el) => el.remove());
    toast(text, action);
    const last = box && box.lastElementChild;
    if (last) last.classList.add('op');
  }

  function pushBanner(b) {
    const id = 'b' + (++bannerSeq);
    /* key 必须一起存进 banner 对象：去重和 dropBanner 都靠它。
       之前只把 key 留在入参里，存进去的对象没有 key，结果同一条横幅会被反复堆叠
       （只读模式下多点两次收藏就出现两条），换库之后也消不掉。 */
    const banner = { id, key: b.key || null, kind: b.kind || 'info', text: b.text, sticky: !!b.sticky, actions: b.actions || [] };
    bannerActions.set(id, banner.actions);
    const i = b.key ? state.banners.findIndex((x) => x.key === b.key) : -1;
    if (i >= 0) {
      const old = state.banners[i].id;
      state.banners[i] = banner;
      if (old !== id) bannerActions.delete(old);
    } else {
      state.banners.push(banner);
    }
    renderBanners();
    return id;
  }
  function dropBanner(key) {
    const before = state.banners.length;
    state.banners = state.banners.filter((b) => b.key !== key);
    if (state.banners.length !== before) renderBanners();
  }

  /* 只读横幅要跟着「当前这个库能不能写」走，不能只在启动时判断一次：
     权限变了（杀软放行、U 盘重新挂上）之后得能撤掉。
     库的位置是固定的（exe 旁边），所以这里没有「换一个文件夹」可给，只给「重试」。 */
  function syncReadOnlyBanner() {
    if (!V.readOnly) { dropBanner('readonly'); return; }
    const actions = [{ label: '重试', run: async () => {
      V.readOnly = !(await V.probeWritable());
      syncReadOnlyBanner();
      if (!V.readOnly) toast('可以写了');
    } }];
    /* 程序旁边写不进去时，光有「重试」是条死路：给一条能走通的路。 */
    if (V.config.vaultMode !== 'docs') actions.push({ label: '改用文档目录', run: () => switchVaultTo('docs') });
    pushBanner({
      key: 'readonly', kind: 'readonly', sticky: true,
      text: () => `只读模式：${appName()}现在没法保存（库文件夹不可写）。浏览和复制仍然可用。`,
      actions,
    });
  }

  /* ───────── 数据视图 ───────── */
  function poolFor(view) {
    const live = V.items;
    if (view === 'trash') return V.trashed;
    if (view === 'broken') return V.broken;
    if (view === 'starred') return live.filter((i) => i.starred && !i.archived);
    if (view === 'inbox') return live.filter((i) => i.needsReview && !i.archived);
    if (view === 'archived') return live.filter((i) => i.archived);
    if (view === 'recent') return live.filter((i) => !i.archived && i.lastUsedAt);
    if (view.startsWith('collection:')) {
      const c = view.slice(11);
      return live.filter((i) => !i.archived && (i.collection || '未分类') === c);
    }
    if (view.startsWith('tag:')) {
      const t = view.slice(4);
      return live.filter((i) => !i.archived && (i.tags || []).includes(t));
    }
    return live.filter((i) => !i.archived);
  }

  function viewTitle() {
    const v = state.view;
    if (v === 'all') return '全部条目';
    if (v === 'starred') return '收藏';
    if (v === 'recent') return '最近使用';
    if (v === 'inbox') return '收件箱';
    if (v === 'archived') return '已归档';
    if (v === 'trash') return '回收站';
    if (v === 'broken') return '待修复';
    if (v.startsWith('collection:')) return v.slice(11);
    if (v.startsWith('tag:')) return '#' + v.slice(4);
    return '条目';
  }

  function recompute(keepSelection) {
    pruneChecked();
    const pool = poolFor(state.view);
    const r = S.run(pool, state.query, state.sortBy);
    const before = state.selectedId;
    state.results = r.results;
    state.weak = r.weak || [];
    state.loose = r.loose;
    state.mode = r.mode || 'strict';
    state.pinyinHits = r.pinyinHits || 0;
    /* 「可能相关」不是主结果：选中项只在主结果里找。
       但主结果空了、只有「可能相关」时，详情页不该一片空白——那就退到可能相关里挑第一条。 */
    const selectable = state.results.length ? state.results : state.weak;
    if (!keepSelection) {
      if (!selectable.length) state.selectedId = null; // 列表空了，右边就别留着一条不相干的
      else if (!selectable.some((x) => x.item.id === state.selectedId)) state.selectedId = selectable[0].item.id;
    }
    if (state.selectedId !== before) state.versions = null; // 换了一条，版本列表要重新读
    /* 情境是「视图 + 搜索 + 排序」三样一起存下来的。只要其中一样被改动了，
       眼前的状态就不再是那个情境了——把高亮摘掉，别让侧栏骗人说「你还在这个情境里」。 */
    if (state.ctx) {
      const c = ctxById(state.ctx);
      if (!c || c.view !== state.view || c.query !== state.query || (c.sortBy || 'relevance') !== state.sortBy) {
        state.ctx = null;
        state.ctxPrev = null;
      }
    }
    /* 统计只认「换了一个查询」这一下。recompute 会被保存、切视图、文件变动反复调用，
       如果每次都记，同一个词会被记成几十次，「搜不到的比例」直接失真。 */
    const q = state.query.trim();
    if (q) {
      if (q !== state.lastSearchQuery) {
        state.lastSearchQuery = q;
        V.recordSearch(state.query, state.results.length > 0);
      }
    } else {
      state.lastSearchQuery = '';
    }
  }

  function itemById(id) {
    if (!id) return null;
    return V.items.find((i) => i.id === id)
      || V.trashed.find((i) => i.id === id)
      || V.broken.find((i) => i.id === id)
      || null;
  }
  function selected() { return itemById(state.selectedId); }

  function collections() {
    const map = new Map();
    for (const it of V.items) {
      const c = it.collection || '未分类';
      map.set(c, (map.get(c) || 0) + 1);
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-CN'));
  }
  function tagCounts() {
    const map = new Map();
    for (const it of V.items) {
      if (it.archived) continue;
      for (const t of it.tags || []) map.set(t, (map.get(t) || 0) + 1);
    }
    return Array.from(map.entries()).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-CN'));
  }

  /* 标签治理要看到「全部」：归档的条目身上也带着标签，改名 / 合并 / 摘除都得把它们算进去。
     否则改完之后归档区里还留着旧名字，按标签一筛，「这个标签」还是它——治理就白做了。 */
  function allTagCounts() {
    const map = new Map();
    for (const it of V.items) {
      for (const t of it.tags || []) map.set(t, (map.get(t) || 0) + 1);
    }
    return Array.from(map.entries()).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-CN'));
  }
  /* 库里已经存在的同名标签（不区分大小写）。改名撞上它，意思就是「并进去」，
     而不是再造一个只有大小写不同的孪生标签——筛选和搜索都是按小写比对的，那样两个永远分不开。 */
  function findTag(name) {
    const n = String(name || '');
    if (!n) return null;
    const all = allTagCounts().map(([t]) => t);
    return all.find((t) => t === n) || all.find((t) => t.toLowerCase() === n.toLowerCase()) || null;
  }

  /* ───────── 情境 ─────────
     一个情境 = 名字 + 查询串 + 排序 + 视图。它不是文件夹：条目一条都不动，
     换个情境只是换一组筛选条件（「写论文」时看到的和「周报」时看到的不是同一批）。 */
  function ctxById(id) { return (V.contexts || []).find((c) => c.id === id) || null; }
  function ctxTitle(c) {
    return `视图：${viewTitleOf(c.view)} · 搜索：${c.query && c.query.trim() ? c.query.trim() : '不限'} · ${SORT_LABEL[c.sortBy || 'relevance'] || '按相关度'}`;
  }
  function viewTitleOf(v) {
    if (!v || v === 'all') return '全部条目';
    if (v === 'starred') return '收藏';
    if (v === 'recent') return '最近使用';
    if (v === 'inbox') return '收件箱';
    if (v === 'archived') return '已归档';
    if (v === 'trash') return '回收站';
    if (v === 'broken') return '待修复';
    if (v.startsWith('collection:')) return v.slice(11);
    if (v.startsWith('tag:')) return '#' + v.slice(4);
    return '条目';
  }
  const SORT_LABEL = { relevance: '按相关度', recent: '按最近使用', created: '按创建时间', title: '按标题', used: '按复用次数' };

  /* ───────── 长度与变量筛选 ─────────
     「这条有多长」是选东西时很实际的一条标准：想找一句短提示词，和想找一篇长模板，
     用的不是同一种挑法。计数按「未归档的条目」算，和标签、类型那两组口径一致。 */
  const IS_ROWS = [['short', '短（120 字以内）'], ['mid', '中等（121–800 字）'], ['long', '长文（800 字以上）'], ['vars', '有变量要填'], ['distilled', '有提炼版']];
  const IS_ALL = IS_ROWS.concat([['starred', '已收藏'], ['review', '待复核'], ['unarchived', '未归档'], ['archived', '已归档']]);
  const IS_LABEL = IS_ALL.reduce((m, [k, v]) => { m[k] = v; return m; }, {});

  function isRowCounts() {
    const live = V.items.filter((i) => !i.archived);
    const c = { short: 0, mid: 0, long: 0, vars: 0, distilled: 0, starred: 0, review: 0, unarchived: live.length, archived: V.items.length - live.length };
    for (const it of live) {
      c[S.lenClass(it)] += 1;
      if (S.userVars(it.distilled || '').length) c.vars += 1;
      if ((it.distilled || '').trim()) c.distilled += 1;
      if (it.starred) c.starred += 1;
      if (it.needsReview) c.review += 1;
    }
    return c;
  }

  /* ───────── 情境：存 / 套用 / 删除 ─────────
     弹窗里先把「会存下什么」原样摆出来（视图 / 搜索 / 排序），别让用户猜。
     存的是条件，条目一条都不动——这一点也写在弹窗里。 */
  function ctxSaveHTML() {
    const q = state.query.trim();
    return `<div class="overlay" data-act="overlay-bg">
      <div class="modal ctx" style="max-width:460px" role="dialog" aria-label="存成情境">
        <div class="m-head"><h3>存成情境</h3><span class="spacer"></span>
          <button class="icon-btn" data-act="close-overlay" aria-label="关闭">${I.x}</button></div>
        <div class="m-body">
          <div class="field">
            <label for="ctx-name">名字<span class="sub">写你什么时候会用到它</span></label>
            <input class="input" id="ctx-name" maxlength="40" placeholder="例如：写论文 / 周报 / 翻译" autocomplete="off" spellcheck="false">
            <div class="field-hint" id="ctx-hint" hidden></div>
          </div>
          <div class="ctx-preview">
            <div class="cp-row"><span class="cp-k">视图</span><span class="cp-v">${esc(viewTitleOf(state.view))}</span></div>
            <div class="cp-row"><span class="cp-k">搜索</span><span class="cp-v">${q ? `<code>${esc(q)}</code>` : '不限'}</span></div>
            <div class="cp-row"><span class="cp-k">排序</span><span class="cp-v">${esc(SORT_LABEL[state.sortBy] || '按相关度')}</span></div>
          </div>
        </div>
        <div class="m-foot"><span class="note">情境只记住这组条件，条目一条都不会动。</span><span class="spacer"></span>
          <button class="btn" data-act="close-overlay">取消</button>
          <button class="btn primary" data-act="ctx-save-go">${I.bookmark}<span>存下来</span></button></div>
      </div></div>`;
  }

  function bindCtxSave() {
    const input = $('#ctx-name');
    if (!input) return;
    input.focus();
    const hint = $('#ctx-hint');
    const paint = () => {
      if (!hint) return;
      const name = input.value.trim();
      const dup = !!name && (V.contexts || []).some((c) => c.name === name);
      hint.hidden = !dup;
      hint.textContent = dup ? '已经有同名情境了，存下去会覆盖它。' : '';
    };
    input.addEventListener('input', paint);
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); saveContext(input.value); } });
    paint();
  }

  async function saveContext(rawName) {
    const name = String(rawName || '').trim().slice(0, 40);
    if (!name) {
      const hint = $('#ctx-hint');
      if (hint) { hint.hidden = false; hint.textContent = '先起个名字'; }
      const input = $('#ctx-name');
      if (input) input.focus();
      return;
    }
    if (V.readOnly) { closeOverlay(); toast('只读模式下存不了情境'); return; }
    const before = (V.contexts || []).slice();
    const at = before.findIndex((c) => c.name === name);
    const entry = {
      id: at >= 0 ? before[at].id : SY.util.ulid(),   // 覆盖同名：id 不变，顺序也不变
      name,
      query: state.query.trim(),
      sortBy: state.sortBy,
      view: state.view,
      createdAt: at >= 0 ? before[at].createdAt : SY.util.nowISO(),
    };
    const next = at >= 0 ? before.map((c, i) => (i === at ? entry : c)) : before.concat([entry]);
    V.contexts = next;
    const ok = await V.saveContexts();
    if (!ok) {
      V.contexts = before;
      toast('情境没存下来：写不进库');
      return;
    }
    closeOverlay();
    /* 查询串按存下来的那份对齐（去掉了首尾空格），不然下一次重算会判定「和情境不一致」把它清掉。 */
    state.query = entry.query;
    const input = $('#search-input');
    if (input) input.value = state.query;
    const box = $('#search-box');
    if (box) box.classList.toggle('has-value', !!state.query);
    state.ctx = entry.id;
    state.ctxPrev = null;
    renderViews(); renderList();
    toast(at >= 0 ? `已更新情境「${name}」` : `已存成情境「${name}」`);
  }

  function applyContext(id) {
    const c = ctxById(id);
    if (!c) return;
    guardUnsaved(() => {
      /* 再点一次已生效的情境＝退出：回到套用之前的那组条件。
         没有「之前」可回（刚存完就点）就退回默认。 */
      if (state.ctx === id) {
        const prev = state.ctxPrev || { view: 'all', query: '', sortBy: 'relevance' };
        state.ctx = null; state.ctxPrev = null;
        state.view = prev.view; state.query = prev.query; state.sortBy = prev.sortBy;
      } else {
        state.ctxPrev = { view: state.view, query: state.query, sortBy: state.sortBy };
        state.ctx = id;
        state.view = c.view || 'all'; state.query = c.query || ''; state.sortBy = c.sortBy || 'relevance';
      }
      if (searchTimer) { clearTimeout(searchTimer); searchTimer = null; }
      const input = $('#search-input');
      if (input) input.value = state.query;
      const box = $('#search-box');
      if (box) box.classList.toggle('has-value', !!state.query);
      state.listLimit = 120;
      state.weakOpen = false;
      clearChecked();
      acClose();
      recompute();
      renderViews(); renderList(); renderDetail();
    });
  }

  function deleteContext(id) {
    const c = ctxById(id);
    if (!c) return;
    openOverlay({
      type: 'confirm',
      title: `删除情境「${c.name}」？`,
      text: '只删这个情境本身，库里的一条条内容都不会动。',
      buttons: [
        { label: '取消', run: () => closeOverlay() },
        { label: '删除', kind: 'danger', run: async () => {
          const before = (V.contexts || []).slice();
          V.contexts = before.filter((x) => x.id !== id);
          if (state.ctx === id) { state.ctx = null; state.ctxPrev = null; }
          const ok = await V.saveContexts();
          closeOverlay();
          if (!ok) {
            V.contexts = before;
            renderViews(); renderList();
            toast('情境没删掉：写不进库');
            return;
          }
          renderViews(); renderList();
          toast(`已删除情境「${c.name}」`, { label: '撤销', run: async () => {
            const kept = (V.contexts || []).slice();
            V.contexts = before;
            const ok2 = await V.saveContexts();
            if (!ok2) V.contexts = kept;
            renderViews(); renderList();
            toast(ok2 ? '已恢复' : '没恢复成：写不进库');
          } });
        } },
      ],
    });
  }

  /* 手改过 contexts.json 的话，条目可能没 id：补一个再悄悄存回去。
     不补的话「套用 / 删除」都认不出是哪一条。 */
  function normalizeContexts() {
    const list = V.contexts || [];
    let dirty = false;
    for (const c of list) {
      if (!c.id) { c.id = SY.util.ulid(); dirty = true; }
    }
    if (dirty) Promise.resolve(V.saveContexts()).catch(() => {});
  }

  /* 换了库之后，这一轮新加的「跟着条目 / 跟着库走」的状态都得清掉：
     情境是那个库的；渲染进度、命中位置、查找条、编辑授权是那条条目的。 */
  function resetDetailState() {
    /* 套着情境换库：查询串和视图也是跟着情境来的。新库一打开就带着上一个库的筛选，
       等于让用户对着一个陌生的空列表发呆——所以整套退回默认。 */
    if (state.ctx) {
      state.view = 'all'; state.query = ''; state.sortBy = 'relevance';
      const input = $('#search-input');
      if (input) input.value = '';
      const box = $('#search-box');
      if (box) box.classList.remove('has-value');
    }
    state.ctx = null; state.ctxPrev = null;
    state.renderMore = {};
    state.hits = null; state.hitAt = {}; hitBarSig = '';
    state.findOpen = false; state.findText = ''; state.findFocusWanted = false;
    state.editGuard = null; state.editArmed = null;
    state.outlineOpen = false;
    state.lastRenderedId = null;
    state.weak = []; state.weakOpen = false;
    state.listLimit = 120;
    acClose();
  }

  /* ───────── 搜索框 ─────────
     120ms 的防抖：几十条规模下每敲一个字重排一次也毫无压力，
     「几秒内找到」靠的就是别让人等。 */
  let searchTimer = null;

  function applyQuery(value, opts) {
    state.query = value;
    state.listLimit = 120;
    state.weakOpen = false;
    const box = $('#search-box');
    if (box) box.classList.toggle('has-value', !!value);
    /* 打字的时候候选框要留着（它就是给打字用的）；程序改查询（点筛选、清空、套情境）一律收掉。 */
    if (!(opts && opts.typing)) acClose();
    recompute();
    renderList();
    renderDetail();
  }
  function flushSearch() {
    if (searchTimer) { clearTimeout(searchTimer); searchTimer = null; }
    const input = $('#search-input');
    if (input && input.value !== state.query) applyQuery(input.value);
  }
  function clearQuery() {
    if (searchTimer) { clearTimeout(searchTimer); searchTimer = null; }
    const input = $('#search-input');
    if (input) input.value = '';
    applyQuery('');
  }

  /* ───────── 作用域令牌的输入提示 ─────────
     令牌（tag: / collection: / type: / is:）是给「记得语法的人」用的；记不得的人靠这个候选框：
     敲到 tag: 后面就弹出库里有哪些标签、各有多少条。数字键那种「记住了才快」的东西同理——
     语法越多越没人记得住，所以提示必须跟着输入走。 */
  const AC_RE = /(?:^|\s)(tag|collection|type|is)[:：]([^\s]*)$/i;
  const ac = { open: false, rows: [], index: 0, key: '', part: '', start: 0 };

  function acQuery(value) {
    const m = AC_RE.exec(String(value || ''));
    if (!m) return null;
    const lead = m[0].length - (m[1].length + 1 + m[2].length);
    return { key: m[1].toLowerCase(), part: m[2], start: m.index + lead };
  }
  function acCandidates(key, part) {
    const needle = String(part || '').toLowerCase();
    const hit = (label, val) => !needle
      || String(label).toLowerCase().includes(needle)
      || String(val).toLowerCase().includes(needle);
    let rows = [];
    if (key === 'tag') rows = tagCounts().filter(([t]) => hit(t, t)).map(([t, n]) => ({ val: t, label: t, n }));
    else if (key === 'collection') rows = collections().filter(([c]) => !/\s/.test(c)).filter(([c]) => hit(c, c)).map(([c, n]) => ({ val: c, label: c, n }));
    else if (key === 'type') {
      rows = Object.keys(TYPE_LABEL)
        .map((t) => ({ val: t, label: TYPE_LABEL[t], n: V.items.filter((i) => !i.archived && i.type === t).length }))
        .filter((r) => r.n > 0)
        .filter((r) => hit(r.label, r.val));
    } else if (key === 'is') {
      const counts = isRowCounts();
      rows = IS_ALL.map(([val, label]) => ({ val, label, n: counts[val] || 0 })).filter((r) => hit(r.label, r.val));
    }
    return rows.slice(0, 8);
  }
  function acRender() {
    const box = $('#search-box');
    if (!box) return;
    let pop = $('#s-ac');
    if (!ac.open || !ac.rows.length) { if (pop) pop.remove(); ac.open = false; return; }
    if (!pop) {
      pop = document.createElement('div');
      pop.id = 's-ac';
      pop.setAttribute('role', 'listbox');
      /* 点候选时别让输入框失焦：失焦会触发 blur → 候选框被收掉，click 就落空了 */
      pop.addEventListener('mousedown', (e) => e.preventDefault());
      box.appendChild(pop);
    }
    pop.innerHTML = ac.rows.map((r, i) => `
      <button class="ac-row${i === ac.index ? ' on' : ''}" role="option" aria-selected="${i === ac.index}" data-act="ac-pick" data-i="${i}" tabindex="-1">
        <span class="ac-val">${esc(ac.key + ':' + r.val)}</span>
        <span class="ac-label">${esc(r.label)}</span>
        <span class="ac-n">${r.n}</span>
      </button>`).join('');
  }
  function acUpdate(value) {
    const q = acQuery(value);
    if (!q) { acClose(); return; }
    ac.key = q.key; ac.part = q.part; ac.start = q.start;
    ac.rows = acCandidates(q.key, q.part);
    ac.index = Math.min(ac.index, Math.max(0, ac.rows.length - 1));
    if (!ac.rows.length) { ac.index = 0; ac.open = false; } else ac.open = true;
    acRender();
  }
  function acClose() {
    if (!ac.open && !ac.rows.length) return;
    ac.open = false; ac.rows = []; ac.index = 0;
    acRender();
  }
  function acPick(i) {
    const r = ac.rows[i];
    const input = $('#search-input');
    if (!r || !input) return;
    const v = input.value;
    const end = ac.start + ac.key.length + 1 + ac.part.length;
    const next = v.slice(0, ac.start) + ac.key + ':' + r.val + ' ' + v.slice(end);
    input.value = next;
    acClose();
    applyQuery(next);
    input.focus();
  }

  /* ───────── 渲染：顶栏（骨架只搭一次） ─────────
     左：品牌 + 去哪儿（四个常用视图直接摆着，其余收在「更多」里）；中：搜索；右：AI 状态、设置、存一条。
     骨架只搭一次，视图那一截（#views）每次重画——搜索框里的光标不能被重画打断。 */
  function renderToolbar() {
    $('#toolbar').innerHTML = `
      <div class="brand">
        <span class="brand-mark">${I.brand}</span>
        <span class="brand-name">${esc(appName())}</span>
        <span class="brand-sub" id="vault-hint"></span>
      </div>
      <div class="mode-sw" id="mode-sw" role="radiogroup" aria-label="模式">
        <span class="mode-thumb" aria-hidden="true"></span>
        <button class="mode-btn" role="radio" aria-checked="false" tabindex="-1" data-act="set-pane" data-pane="save" title="存：把东西放进来">${I.in}<span>存</span></button>
        <button class="mode-btn" role="radio" aria-checked="true" tabindex="-1" data-act="set-pane" data-pane="use" title="取：找出来用">${I.out}<span>取</span></button>
      </div>
      <div class="search" id="search-box">
        ${I.search.replace('<svg', '<svg class="s-icon"')}
        <input id="search-input" type="text" placeholder="用日常说法搜：干什么用的、给谁用" autocomplete="off" spellcheck="false" aria-label="搜索" title="直接敲拼音首字母也行（论文 → lw）">
        <button class="clear" data-act="clear-query" aria-label="清空搜索">${I.x}</button>
      </div>
      <div class="toolbar-right">
        <button class="ai-entry off" data-act="open-settings" id="ai-entry" title="设置里填接口地址和模型，存进去的条目就会在后台自动整理"></button>
        <button class="icon-btn" data-act="open-settings" aria-label="设置" title="设置">${I.settings}</button>
        <button class="btn primary xl" data-act="new-item" id="btn-new" title="存一条：把内容粘进来就行，标题、标签、集合都不用填">${I.plus}<span>存一条</span></button>
      </div>`;
    /* 「去哪儿」那一排现在在列表头上（见 renderList），顶栏只留模式开关。 */
    applyPane();
    paintAiEntry();

    /* 模式开关是个 radiogroup：左右 / 上下方向键在两段之间换，和列表的上下移动不打架
       （这里把事件吃掉，不让它冒到全局的「方向键换条目」上）。 */
    $('#mode-sw').addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight' && e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
      e.preventDefault();
      e.stopPropagation();
      const next = state.pane === 'save' ? 'use' : 'save';
      setPane(next, { noFocus: true });
      const b = $(`#mode-sw [data-pane="${next}"]`);
      if (b) b.focus({ preventScroll: true });
    });

    const input = $('#search-input');
    input.addEventListener('compositionstart', () => { input._composing = true; });
    input.addEventListener('compositionend', () => { input._composing = false; onInput(); });
    input.addEventListener('input', () => { if (!input._composing) onInput(); });
    input.addEventListener('blur', () => { setTimeout(acClose, 150); });
    /* 搜索框里就能上下选：找东西的时候手不离键盘。
       方向键换条目（焦点还在框里，可以接着打字），回车把焦点交回去。
       候选框开着的时候，上下和回车归候选框——不然「选候选」和「选条目」会打架。 */
    input.addEventListener('keydown', (e) => {
      if (ac.open) {
        const n = ac.rows.length;
        if (e.key === 'ArrowDown') { e.preventDefault(); if (n) { ac.index = (ac.index + 1) % n; acRender(); } return; }
        if (e.key === 'ArrowUp') { e.preventDefault(); if (n) { ac.index = (ac.index - 1 + n) % n; acRender(); } return; }
        if ((e.key === 'Tab' || e.key === 'Enter') && n) { e.preventDefault(); acPick(ac.index); return; }
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); acClose(); return; }
      }
      if (e.key === 'ArrowDown') { e.preventDefault(); flushSearch(); moveSelection(1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); flushSearch(); moveSelection(-1); }
      else if (e.key === 'Enter') { e.preventDefault(); flushSearch(); input.blur(); }
    });
    function onInput() {
      acUpdate(input.value);
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => { searchTimer = null; applyQuery(input.value, { typing: true }); }, 120);
    }
  }

  /* ───────── 焦点别丢 ─────────
     整块重画会把焦点所在的按钮一起换掉：键盘用户按完回车，焦点就掉回 body，得从头 Tab 一遍。
     记下「焦点刚才在哪个控件上」（标签 + 它的全部 data-* + 它是第几个），
     重画完如果焦点真的丢了（掉到了 body 上），再放回同一个控件。
     代码自己另外挪过焦点（打开弹窗、把光标放进输入框、把焦点交给新的按钮）就不动它；
     同一种控件的个数变了就认不准是哪一个（比如多渲染了一批段），宁可不动。 */
  function cssEsc(s) {
    const str = String(s);
    return window.CSS && CSS.escape ? CSS.escape(str) : str.replace(/["\\]/g, '\\$&');
  }
  function focusSig(el) {
    if (!el || el === document.body || !el.dataset || !el.dataset.act) return null;
    const parts = [el.tagName.toLowerCase()];
    for (const k of Object.keys(el.dataset)) {
      parts.push(`[data-${k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())}="${cssEsc(el.dataset[k])}"]`);
    }
    const sel = parts.join('');
    const all = document.querySelectorAll(sel);
    for (let i = 0; i < all.length; i++) if (all[i] === el) return { sel, idx: i, count: all.length };
    return null;
  }
  function focusSigIn(container) {
    const a = document.activeElement;
    return container && a && container.contains(a) ? focusSig(a) : null;
  }
  function restoreFocus(sig) {
    if (!sig) return;
    const a = document.activeElement;
    if (a && a !== document.body && document.contains(a)) return;
    const all = document.querySelectorAll(sig.sel);
    if (all.length !== sig.count) return;
    const t = all[sig.idx];
    /* preventScroll：把焦点还回去不等于「带用户去看那个按钮」。
       少了它，浏览器会顺手把按钮滚进视野——读到第三十节时点一下复制，人就被弹回开头。 */
    if (t && typeof t.focus === 'function') t.focus({ preventScroll: true });
  }

  /* ───────── 渲染：状态条 ───────── */
  function renderBanners() {
    const slot = $('#status-slot');
    if (!state.banners.length) { slot.innerHTML = ''; return; }
    slot.innerHTML = state.banners.map((b) => `
      <div class="banner ${b.kind}" role="status">
        ${b.kind === 'danger' || b.kind === 'warn' ? I.alert : (b.kind === 'readonly' ? I.lock : I.spark)}
        <span class="b-text">${esc(typeof b.text === 'function' ? b.text() : b.text)}</span>
        <span class="b-actions">
          ${(b.actions || []).map((a, i) => `<button class="btn sm" data-act="banner" data-id="${b.id}" data-i="${i}">${esc(a.label)}</button>`).join('')}
          ${b.sticky ? '' : `<button class="btn sm ghost" data-act="banner-close" data-id="${b.id}" aria-label="关闭">${I.x}</button>`}
        </span>
      </div>`).join('');
  }

  /* ───────── 渲染：去哪儿（顶栏那一排视图） ─────────
     四个常用视图直接摆在顶栏；情境、集合、已归档、回收站收在「更多」里。
     标签不在这里——它是筛选条件，不是位置，交给列表头上的「筛选」。 */
  function renderViews() {
    const box = $('#views');
    if (!box) return;
    const keep = focusSigIn(box);
    const live = V.items;
    const counts = {
      all: live.filter((i) => !i.archived).length,
      starred: live.filter((i) => i.starred && !i.archived).length,
      recent: live.filter((i) => !i.archived && i.lastUsedAt).length,
      inbox: live.filter((i) => i.needsReview && !i.archived).length,
      archived: live.filter((i) => i.archived).length,
      trash: V.trashed.length,
      broken: V.broken.length,
    };
    /* 这一排现在是列表头上的分段控件（见 renderList），地方窄：图标撤掉，只留两个字。 */
    const VIEW_SHORT = { all: '全部', inbox: '收件箱', starred: '收藏', recent: '最近' };
    const chip = (view, label, count, dot) => `
      <button class="view-chip${state.view === view ? ' active' : ''}" data-act="nav" data-view="${esc(view)}" title="${esc(label)}">
        <span class="vc-t">${esc(VIEW_SHORT[view] || label)}</span>${dot ? '<span class="vc-dot" title="需要复核"></span>' : ''}${count ? `<span class="vc-n">${count}</span>` : ''}
      </button>`;
    const row = (view, icon, label, count, dot) => `
      <button class="v-row${state.view === view ? ' active' : ''}" data-act="nav" data-view="${esc(view)}">
        ${icon}<span class="v-name">${esc(label)}</span>${dot ? '<span class="vc-dot" title="需要修复"></span>' : ''}<span class="v-count">${count}</span>
      </button>`;

    const colsAll = collections();
    const ctxs = V.contexts || [];
    /* 「更多」这颗：当前视图就在下拉里时，直接写它是什么（集合名 / 回收站…），省得再点开看一眼。 */
    const inMore = ['all', 'inbox', 'starred', 'recent'].indexOf(state.view) < 0;
    const moreIcon = state.view === 'trash' ? I.trash
      : state.view === 'archived' ? I.archive
        : state.view === 'broken' ? I.alert
          : state.view.indexOf('tag:') === 0 ? I.tag
            : I.folder;

    box.innerHTML = `
      ${chip('all', '全部条目', counts.all)}
      ${chip('inbox', '收件箱', counts.inbox, counts.inbox > 0)}
      ${chip('starred', '收藏', counts.starred)}
      ${chip('recent', '最近使用', counts.recent)}
      <div class="views-more">
        <button class="view-chip more${state.viewsOpen ? ' on' : ''}${inMore ? ' in' : ''}" data-act="toggle-views" aria-expanded="${state.viewsOpen}" title="情境、集合、已归档、回收站">
          ${moreIcon}<span class="vc-t">${esc(inMore ? viewTitle() : '更多')}</span>${I.chevron.replace('<svg', '<svg class="vc-chev"')}
        </button>
        ${state.viewsOpen ? `
        <div class="v-pop">
          ${ctxs.length ? `<div class="v-sec">
            <div class="v-label">情境</div>
            ${ctxs.map((c) => `
              <div class="ctx-row">
                <button class="v-row${state.ctx === c.id ? ' active' : ''}" data-act="apply-ctx" data-id="${esc(c.id)}" title="${esc(ctxTitle(c))}">
                  ${I.bookmark}<span class="v-name">${esc(c.name)}</span>
                </button>
                <button class="ctx-x" data-act="del-ctx" data-id="${esc(c.id)}" aria-label="删除情境「${esc(c.name)}」" title="删除这个情境">${I.x}</button>
              </div>`).join('')}
          </div>` : ''}
          <div class="v-sec">
            <div class="v-label">集合</div>
            ${colsAll.length ? colsAll.map(([c, n]) => row('collection:' + c, I.folder, c, n)).join('')
              : '<div class="v-empty">还没有集合。条目被 AI 分到哪个集合，就算哪个。</div>'}
          </div>
          <div class="v-sec">
            <div class="v-label">其他</div>
            ${row('archived', I.archive, '已归档', counts.archived)}
            ${row('trash', I.trash, '回收站', counts.trash)}
            ${counts.broken ? row('broken', I.alert, '待修复', counts.broken, true) : ''}
          </div>
          <div class="v-foot">
            <button class="v-row" data-act="open-folder">${I.folderOpen}<span class="v-name">打开库文件夹</span></button>
            <div class="vault-path" id="vault-path" title="点击复制路径">${esc(V.root || '—')}</div>
          </div>
        </div>` : ''}
      </div>`;
    paintAiEntry();
    restoreFocus(keep);
  }

  function closeViews() {
    if (!state.viewsOpen) return;
    state.viewsOpen = false;
    renderViews();
  }

  /* ───────── 渲染：列表 ───────── */
  const WEAK_PEEK = 3;   // 「可能相关」先露这么多条，其余折起来

  function activeFilters() {
    const q = S.parse(state.query);
    const chips = [];
    for (const t of q.tag) chips.push({ kind: 'tag', label: '标签：' + t, remove: `tag:${t}` });
    for (const c of q.collection) chips.push({ kind: 'collection', label: '集合：' + c, remove: `collection:${c}` });
    for (const t of q.type) chips.push({ kind: 'type', label: '类型：' + (TYPE_LABEL[t] || t), remove: `type:${t}` });
    for (const s of q.is) chips.push({ kind: 'is', label: '筛选：' + (IS_LABEL[s] || s), remove: `is:${s}` });
    return { chips, terms: q.terms };
  }

  /* 键盘和批量操作只看「眼前这一批」：主结果里已经加载出来的 + 可能相关里露出来的。
     折叠着的那些既不参与上下移动，也不参与「全选这 N 条」——不然「全选」会选到用户没看见的东西。 */
  function visibleWeak() {
    const all = state.weak || [];
    return state.weakOpen ? all : all.slice(0, WEAK_PEEK);
  }
  function navRows() {
    return state.results.slice(0, state.listLimit).concat(visibleWeak());
  }

  /* 「还有 N 条」和「可能相关」的折叠行是同一种行：整行可点、居中、淡一档。
     以前这段样式是内联写在标签上的，主题一换就漏；挪进 CSS 统一管。tabindex=0 是为了让键盘能到，
     回车/空格在全局 keydown 开头单独处理（见 bindEvents），不然会被「回车＝复制」抢走。 */
  function moreRowHTML(n) {
    return `<div class="item more" data-act="load-more" tabindex="0">还有 ${n} 条 · 点击展开</div>`;
  }

  /* 「可能相关」这一组。
     严格命中非空时它是「只命中了一部分词」的宽松命中；严格命中为空、主结果已经退到宽松时，
     它是再往下一层的「字序相近」。两种情况都只是把检索层已经分好的两批画成两组，
     不改「谁在结果里」，所以换排序、换筛选都不会让它多出或丢掉条目。
     先露 3 条，其余折起来——沾边的太多会把真正命中的挤下去。 */
  function weakGroupHTML(terms) {
    const all = state.weak || [];
    if (!all.length) return '';
    const note = state.mode === 'loose' ? '只是字序相近' : '只命中了其中一部分词';
    const vis = visibleWeak();
    const rows = vis.map(({ item }) => itemRowHTML(item, terms, { weak: true })).join('');
    const rest = all.length - vis.length;
    const more = all.length > WEAK_PEEK
      ? `<div class="item more weak-more" data-act="toggle-weak" tabindex="0">${state.weakOpen ? '收起「可能相关」' : `还有 ${rest} 条可能相关 · 点击展开`}</div>`
      : '';
    return `<div class="weak-sep" role="separator">
        <span class="ws-t">可能相关</span><span class="ws-n">${all.length} 条</span><span class="ws-note">${note}</span>
      </div>${rows}${more}`;
  }

  /* 勾了几条之后才出现的那一条。先把「勾的是几条、其中几条已经不在眼前」说清楚，
     再给动作——批量操作最怕的是「我以为改的是眼前这批」。 */
  function bulkBarHTML() {
    if (!state.checked.size || !batchable()) return '';
    const items = Array.from(state.checked).map((id) => itemById(id)).filter((it) => it && !it.trashed && !it.broken);
    if (!items.length) return '';
    const shown = shownIds();
    const inList = items.filter((it) => shown.includes(it.id)).length;
    const off = items.length - inList;
    const allArchived = items.every((it) => it.archived);
    const allShown = shown.length > 0 && shown.every((id) => state.checked.has(id));
    return `<div class="bulk" role="region" aria-label="批量操作">
      <span class="b-count">已选 ${items.length} 条${off ? `<span class="b-off">其中 ${off} 条已不在当前列表</span>` : ''}</span>
      <span class="spacer"></span>
      ${allShown ? '' : `<button class="btn sm" data-act="bulk-all">全选这 ${shown.length} 条</button>`}
      <button class="btn sm" data-act="bulk-move">${I.folder}<span>移到集合…</span></button>
      <button class="btn sm" data-act="bulk-tag">${I.tag}<span>加标签…</span></button>
      <button class="btn sm" data-act="bulk-archive">${I.archive}<span>${allArchived ? '取消归档' : '归档'}</span></button>
      <button class="btn sm danger" data-act="bulk-trash">${I.trash}<span>放进回收站</span></button>
      <button class="icon-btn" data-act="bulk-clear" aria-label="取消选择" title="取消选择（Esc）">${I.x}</button>
    </div>`;
  }

  function renderList() {
    const mid = $('#mid');
    const keep = focusSigIn(mid);
    const listEl = $('.list', mid);
    const prevScroll = listEl ? listEl.scrollTop : 0;

    const { chips, terms } = activeFilters();
    const total = state.results.length;
    const shown = state.results.slice(0, state.listLimit);
    const weakAll = state.weak || [];

    /* 能不能勾、勾了几条，都挂在中栏上：勾选框平时只在悬停时露出来，
       一旦开始勾就全部亮出来——不然勾到第三条时已经忘了前两条是哪些。 */
    mid.classList.toggle('can-check', batchable());
    mid.classList.toggle('has-check', state.checked.size > 0);

    const ctx = state.ctx ? ctxById(state.ctx) : null;
    /* 「存成情境」只在真有东西可存的时候出现：空搜索、默认视图、默认排序等于什么都没存。
       只读库里存不了，就不画这个按钮——画了再失败是给人添堵。 */
    const canSaveCtx = !state.loading && !V.readOnly && !state.overlay
      && !!(state.query.trim() || state.view !== 'all' || state.sortBy !== 'relevance');

    const head = `
      <div class="list-head">
        <div class="views" id="views" role="navigation" aria-label="去哪儿"></div>
        <div class="list-title">
          <h2>${esc(viewTitle())}</h2>
          <span class="count">${state.loading ? '' : total + ' 条'}</span>
          <span class="spacer"></span>
          ${canSaveCtx ? `<button class="save-ctx" data-act="save-ctx" title="把现在的视图、搜索和排序存成一个情境">${I.bookmark}<span class="sc-t">存成情境</span></button>` : ''}
          <button class="sort" data-act="cycle-sort" title="切换排序">
            ${sortLabel()}
          </button>
          <button class="filter-btn ${state.filterOpen ? 'on' : ''}" data-act="toggle-filter" aria-expanded="${state.filterOpen}" title="按集合、标签、类型、长度筛选">
            ${I.filter}<span>筛选</span>${chips.length ? `<span class="f-n">${chips.length}</span>` : ''}
          </button>
        </div>
        ${state.filterOpen ? filterPopHTML(total) : ''}
      </div>
      ${(chips.length || ctx) ? `<div class="chips">
        ${ctx ? `<span class="chip ctx">${I.bookmark}<span>情境：${esc(ctx.name)}</span><button data-act="clear-ctx" aria-label="退出情境">${I.x}</button></span>` : ''}
        ${chips.map((c) => `
        <span class="chip">${esc(c.label)}<button data-act="remove-chip" data-token="${esc(c.remove)}" aria-label="移除筛选">${I.x}</button></span>`).join('')}
      </div>` : ''}
      ${matchNoteHTML()}
      ${bulkBarHTML()}`;

    let bodyHTML = '';
    if (state.loading) {
      bodyHTML = Array.from({ length: 6 }).map(() => `
        <div class="skel"><div class="l w1"></div><div class="l w2"></div><div class="l w3"></div></div>`).join('');
    } else if (!total && !weakAll.length) {
      bodyHTML = emptyListHTML();
    } else {
      bodyHTML = shown.map(({ item }) => itemRowHTML(item, terms)).join('');
      if (total > shown.length) bodyHTML += moreRowHTML(total - shown.length);
      if (weakAll.length) bodyHTML += weakGroupHTML(terms);
    }

    mid.innerHTML = `${head}<div class="list" id="list">${bodyHTML}</div>`;
    /* 「去哪儿」那一排是刚画出来的容器，得马上填上——它不在顶栏了。 */
    renderViews();
    const newList = $('#list');
    newList.scrollTop = prevScroll;
    newList.addEventListener('scroll', () => {
      if (newList.scrollTop + newList.clientHeight > newList.scrollHeight - 240) {
        if (state.listLimit < state.results.length) {
          state.listLimit += 120;
          renderList();
        }
      }
    }, { passive: true });
    restoreFocus(keep);
  }

  /* ───────── 存 / 取 两种模式 ─────────
     取：找、看、挑、复制——原来那一整套。
     存：一整页只有两个东西——一个输入框，和「后台整理」的队列。粘进来点「存进去」就完事，
     标题、标签、集合一个都不问：整理是后台的活，不该推回给用户。
     两种模式互不打架：存模式里不摆搜索框和「存一条」，取模式里不摆输入框。 */
  const PANE_KEY = 'shiyi.pane';

  function applyPane() {
    const save = state.pane === 'save';
    document.documentElement.dataset.mode = save ? 'save' : 'use';
    document.body.classList.toggle('pane-save', save);
    const app = $('#app');
    const sv = $('#save-view');
    if (app) app.hidden = save;
    if (sv) sv.hidden = !save;
    const sw = $('#mode-sw');
    if (!sw) return;
    sw.dataset.mode = state.pane;
    sw.querySelectorAll('.mode-btn').forEach((b) => {
      const on = b.dataset.pane === state.pane;
      b.classList.toggle('on', on);
      b.setAttribute('aria-checked', on ? 'true' : 'false');
      b.tabIndex = on ? 0 : -1;
    });
  }

  function setPane(p, opts) {
    const next = p === 'save' ? 'save' : 'use';
    const changed = next !== state.pane;
    state.pane = next;
    try { localStorage.setItem(PANE_KEY, next); } catch (e) { /* 记不住就算了，下次还是取模式 */ }
    applyPane();
    if (next === 'save') {
      renderSave();
      /* 切到存模式就把光标放进框里：下一步十有八九是粘贴。 */
      if (!(opts && opts.noFocus)) { const ta = $('#cap-raw'); if (ta) ta.focus({ preventScroll: true }); }
    } else {
      renderViews(); renderList(); renderDetail();
    }
    if (changed) announce(next === 'save' ? '存模式：把内容粘进来' : '取模式：找出来用');
  }

  /* 刚存进来的那几条（存模式里「后台整理」那一栏）。 */
  function recentCaptures() {
    return V.items
      .filter((i) => !i.archived && !i.trashed)
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
      .slice(0, 8);
  }

  function queueRowHTML(it) {
    const busy = state.pending.has(it.id) || AIQ.runningId === it.id;
    const done = !!it.aiDone && it.aiSig === sigOf(it.raw);
    let chip = '';
    if (busy) chip = '<span class="chip busy">整理中</span>';
    else if (done) chip = '<span class="chip ok">已整理好</span>';
    else if (aiReady() && !AIQ.paused) chip = '<span class="chip">排队等整理</span>';
    /* 没接 AI、也没整理过：不挂状态牌。上面那行小字已经说过「没接 AI：先原样存着」，
       每一行再重复一遍只会把真正有用的「整理中 / 已整理好」淹掉。 */
    return `<button class="q-row" data-act="open-in-use" data-id="${esc(it.id)}" title="点一下，到「取」里看这条">
      <span class="q-title">${esc(it.title || '未命名')}</span>
      ${chip}
      <span class="q-time">${esc(fmtTime(it.createdAt))}</span>
    </button>`;
  }

  function paintQueue() {
    const box = $('#cap-queue');
    if (!box) return;
    const rows = recentCaptures();
    if (!rows.length) {
      const msg = V.root
        ? '<h3>还没有存过东西</h3><p>上面粘一段内容，点「存进去」就行。</p>'
        : '<h3>还没有打开库</h3><p>库的位置定下来之后，存进来的东西会出现在这里。</p>';
      box.innerHTML = `<div class="q-head"><h2>后台整理</h2></div><div class="empty">${msg}</div>`;
      return;
    }
    const busy = rows.filter((it) => state.pending.has(it.id) || AIQ.runningId === it.id).length;
    const note = busy ? `${busy} 条正在整理` : (aiReady() ? '存好之后自动整理' : '没接 AI：先原样存着');
    box.innerHTML = `<div class="q-head"><h2>后台整理</h2><span class="count">${note}</span></div>${rows.map(queueRowHTML).join('')}`;
  }

  /* 敏感信息这一关和弹窗里是同一套：检测、提醒、打码 / 保留原样，存之前必须先处理。
     「保留原样」之后这一稿不再提醒——用户已经表过态了。 */
  let capAcked = false;

  function paintCapSecrets() {
    const slot = $('#cap-secret');
    const ta = $('#cap-raw');
    if (!slot || !ta) return;
    if (capAcked) { slot.innerHTML = ''; return; }
    const hits = detectSecrets(ta.value);
    if (!hits.length) { slot.innerHTML = ''; return; }
    slot.innerHTML = `<div class="secret-alert">${I.alert}
      <div class="s-body">
        <div>检测到疑似敏感信息，先处理一下再存：</div>
        <ul class="s-list">${hits.map((h) => `<li>${esc(h.name)} × ${h.count}（例：${esc(h.sample)}…）</li>`).join('')}</ul>
        <div class="s-actions">
          <button class="btn sm primary" data-act="cap-mask">打码</button>
          <button class="btn sm" data-act="cap-keep">保留原样</button>
          <span class="s-hint">处理完再点「存进去」</span>
        </div>
      </div></div>`;
  }

  function capMaskSecrets() {
    const ta = $('#cap-raw');
    if (!ta) return;
    ta.value = maskSecrets(ta.value);
    state.capDraft = ta.value;
    capAcked = true;
    paintCapSecrets();
    toast('已打码，确认后点「存进去」');
  }

  function capKeepSecrets() {
    capAcked = true;
    paintCapSecrets();
    toast('好，原样保留，点「存进去」保存');
  }

  /* 往输入框里添一段（读剪贴板 / 在空白处粘贴都走这里）：先让人看一眼再存，不悄悄落盘。 */
  function capFill(text, note) {
    const ta = $('#cap-raw');
    if (!ta) return;
    const cur = ta.value;
    ta.value = cur && cur.trim() ? cur.replace(/\s+$/, '') + '\n\n' + text : text;
    state.capDraft = ta.value;
    capAcked = false;
    paintCapSecrets();
    ta.focus({ preventScroll: true });
    if (note) toast(note);
  }

  async function capReadClipboard() {
    let text = '';
    try { text = await NL.clipboard.readText(); }
    catch (e) { toast('读不到剪贴板：系统没给权限'); return; }
    text = String(text || '');
    if (!text) { toast('剪贴板是空的'); return; }
    capFill(text, `已读入剪贴板里的 ${fmtCount(charsOf(text))} 字，点「存进去」保存`);
  }

  function capClear() {
    const ta = $('#cap-raw');
    if (!ta) return;
    const prev = ta.value;
    if (!prev.trim()) { ta.focus({ preventScroll: true }); return; }
    ta.value = '';
    state.capDraft = '';
    capAcked = false;
    paintCapSecrets();
    ta.focus({ preventScroll: true });
    /* 清空是手滑的高发区：给一个撤销，而不是弹个框问「确定吗」。 */
    toast('已清空', [{
      label: '撤销',
      run: () => {
        const t = $('#cap-raw');
        if (!t) return;
        t.value = prev;
        state.capDraft = prev;
        capAcked = false;
        paintCapSecrets();
        t.focus({ preventScroll: true });
      },
    }]);
  }

  async function saveFromPane() {
    if (V.readOnly) { toast('库是只读的，存不进去'); return; }
    const ta = $('#cap-raw');
    const raw = ta ? (ta.value || '').trim() : '';
    if (!raw) { toast('先粘点内容进来'); if (ta) ta.focus(); return; }
    const hits = detectSecrets(raw);
    const slot = $('#cap-secret');
    if (hits.length && slot && slot.querySelector('.secret-alert')) { toast('检测到疑似敏感信息，先处理一下'); return; }
    await createItem(raw, '', (item) => {
      state.capDraft = '';
      capAcked = false;
      V.recordCapture('paste');
      recompute();
      state.selectedId = item.id;
      state.tab = defaultTab(item);
      renderViews(); renderList(); renderDetail();
      renderSave('');
      const ta2 = $('#cap-raw');
      if (ta2) ta2.focus({ preventScroll: true });
      toast(aiReady() ? '已存好，AI 正在后台整理…' : '已存入收件箱');
      enqueueAI(item.id);
    });
  }

  /* 队列里点一条：切回「取」并把这条选中（它可能在别的集合、或者被搜索挡住了，focusItem 会带路）。 */
  function openInUse(id) {
    if (!itemById(id)) return;
    setPane('use', { noFocus: true });
    focusItem(id);
  }

  /* 重画存模式这一页。draft 传了字符串就以它为准（存完要清空，不能把框里刚存走的东西又捞回来）；
     不传就保住眼前输入框里的草稿——切模式、后台整理完重画，都不该把人写到一半的字弄丢。 */
  function renderSave(draftIn) {
    const sv = $('#save-view');
    if (!sv) return;
    const old = $('#cap-raw');
    const draft = typeof draftIn === 'string' ? draftIn : (old ? old.value : state.capDraft);
    state.capDraft = draft;
    const aiOn = aiReady();
    sv.innerHTML = `<div class="cap">
      <div class="cap-card">
        <h1>存一条</h1>
        <p class="sub">粘进来就行，标题、标签、集合都不用填。</p>
        <textarea id="cap-raw" placeholder="把提示词、对话片段、想到的句子粘进来…" spellcheck="false" aria-label="要存的内容"></textarea>
        <div class="cap-secret" id="cap-secret"></div>
        <div class="cap-row">
          <button class="btn" data-act="cap-read">${I.clip}<span>读取剪贴板</span></button>
          <button class="btn ghost" data-act="cap-clear">清空</button>
          <span class="sp"></span>
          <button class="btn primary" data-act="cap-save" ${V.readOnly ? 'disabled' : ''}>${I.check}<span>存进去</span></button>
        </div>
        <p class="cap-note">${V.readOnly
    ? '库现在是只读的，存不进去。内容还留在框里，先复制走。'
    : (aiOn
      ? '存好之后 AI 会在后台把标题、摘要、标签、提炼稿和分组补上。'
      : `存好之后${appName()}会按本地规则补个大概；想要 AI 在后台整理，去设置里连一个模型。`)}</p>
      </div>
      <div class="queue" id="cap-queue"></div>
    </div>`;
    const ta = $('#cap-raw');
    ta.value = draft;
    ta.addEventListener('input', () => { state.capDraft = ta.value; paintCapSecrets(); });
    paintCapSecrets();
    paintQueue();
  }

  /* ───────── 筛选 ─────────
     集合 / 标签 / 类型都走搜索框那套解析：点一下往 query 里加一个 token，再点一下去掉。
     所以筛选和打字搜索能叠加，chips 也能逐个摘掉——不用另起一套筛选状态。
     弹层顶上有个小输入框：标签上百个以后，靠眼睛扫是扫不动的。 */
  function hasFilterTokens() {
    const q = S.parse(state.query);
    return !!(q.tag.length || q.collection.length || q.type.length || q.is.length);
  }

  function filterPopHTML(total) {
    const filtered = hasFilterTokens();
    return `<div class="f-pop" role="dialog" aria-label="筛选">
      <div class="f-search">
        <input id="f-q" type="text" value="${esc(state.filterText)}" placeholder="找集合、标签或筛选项…" autocomplete="off" spellcheck="false" aria-label="在筛选里找">
      </div>
      <div class="f-scroll" id="f-scroll">${filterRowsHTML()}</div>
      <div class="f-foot">
        <span class="f-total">${state.loading ? '' : (filtered ? `筛出 ${total} 条` : `共 ${total} 条`)}</span>
        <span class="f-links">
          ${filtered ? `<button class="link-btn" data-act="clear-filters">清掉筛选</button>` : ''}
          <button class="link-btn" data-act="open-tags">管理标签…</button>
        </span>
      </div>
    </div>`;
  }

  function filterRowsHTML() {
    const q = S.parse(state.query);
    const has = (key, val) => q[key].includes(String(val).toLowerCase());
    const needle = state.filterText.trim().toLowerCase();
    const hit = (label, val) => !needle
      || String(label).toLowerCase().includes(needle)
      || String(val).toLowerCase().includes(needle);
    const row = (key, val, label, n) => `
      <button class="f-row ${has(key, val) ? 'on' : ''}" data-act="filter-pick" data-token="${esc(key + ':' + val)}">
        <span class="f-name">${esc(label)}</span>
        <span class="f-count">${n}</span>
        <span class="f-check">${I.check}</span>
      </button>`;
    const section = (label, rows) => (rows.length ? `<div class="f-sec"><div class="f-label">${label}</div>${rows.join('')}</div>` : '');
    const empty = (t) => `<div class="f-empty">${t}</div>`;

    /* 名字里带空格的集合没法写成 token（搜索框按空格切词），这种就不列出来，
       免得点了之后「看起来筛了、其实一条都不剩」。 */
    const cols = collections().filter(([c]) => !/\s/.test(c)).filter(([c]) => hit(c, c));
    const tags = tagCounts().filter(([t]) => hit('#' + t, t));
    const types = Object.keys(TYPE_LABEL)
      .map((t) => [t, V.items.filter((i) => !i.archived && i.type === t).length])
      .filter(([, n]) => n > 0)
      .filter(([t]) => hit(TYPE_LABEL[t], t));
    /* 长度和「有变量要填」也走 is: 令牌，和搜索框里手敲是同一回事。
       数量按非归档条目算。已经选中的那一行即使现在剩 0 条也留着，
       不然用户在弹层里摘不掉它，只能回搜索框去删那一截。 */
    const isCounts = isRowCounts();
    const isRows = IS_ROWS
      .filter(([k]) => isCounts[k] > 0 || has('is', k))
      .filter(([k, label]) => hit(label, k));

    /* 顺序：长度与内容 → 类型 → 集合 → 标签。
       「有提炼版」「长文」这种一行一个的筛选项最常被用到，也最短；集合在侧栏里已经有一份，
       标签动辄二三十个——把它们放前面，等于把最有用的一屏让给了最长的两张清单。 */
    const html = section('长度与内容', isRows.map(([k, label]) => row('is', k, label, isCounts[k])))
      + section('类型', types.map(([t, n]) => row('type', t, TYPE_LABEL[t], n)))
      + section('集合', cols.map(([c, n]) => row('collection', c, c, n)))
      + section('标签', tags.map(([t, n]) => row('tag', t, '#' + t, n)));

    if (html) return html;
    if (needle) return empty(`没有叫「${esc(state.filterText.trim())}」的集合、标签或筛选项`);
    return empty('库里还什么都没有');
  }

  function refocusFilterInput() {
    const q = $('#f-q');
    if (!q) return;
    q.focus();
    const n = q.value.length;
    try { q.setSelectionRange(n, n); } catch (e) { /* 有的输入框不支持，忽略 */ }
  }
  function closeFilter() {
    if (!state.filterOpen) return;
    state.filterOpen = false;
    state.filterText = '';
    renderList();
  }

  function setQuerySilently(next) {
    const input = $('#search-input');
    if (input) input.value = next;
    if (searchTimer) { clearTimeout(searchTimer); searchTimer = null; }
    applyQuery(next);
  }
  function toggleToken(token) {
    const parts = state.query.split(/\s+/).filter(Boolean);
    const next = (parts.includes(token) ? parts.filter((t) => t !== token) : parts.concat([token])).join(' ');
    setQuerySilently(next);
    /* 重画之后输入框会失焦；点完一行接着打字是这里最自然的动作，所以把焦点还回去 */
    if (state.filterOpen) refocusFilterInput();
  }
  function clearFilters() {
    const next = state.query.split(/\s+/).filter(Boolean)
      .filter((t) => !/^(tag|collection|type|is)[:：]/i.test(t)).join(' ');
    setQuerySilently(next);
  }

  function sortLabel() {
    /* 没有搜索词的时候没有「相关度」可言——检索层会退回按时间排。按钮上要写它真正在做的事，
       不然用户会以为列表是按「和什么相关」排的。 */
    const key = state.sortBy === 'relevance' && !state.query.trim() ? 'recent' : state.sortBy;
    return { relevance: '按相关度', recent: '按最近使用', created: '按创建时间', title: '按标题', used: '按复用次数' }[key] || '按最近使用';
  }

  /* 结果不是「完全匹配」的时候要说清楚，不然用户不知道眼前这堆是怎么来的：
     退到了 OR、退到了字序相近、还是有一批靠拼音首字母找到的。 */
  function matchNoteHTML() {
    if (!state.query.trim() || !state.results.length) return '';
    const parts = [];
    if (state.mode === 'loose') parts.push('没有同时包含这些词的条目，下面是命中其中一部分的。');
    else if (state.mode === 'fuzzy') parts.push('没有完全匹配的，下面是字序相近的条目。');
    if (state.pinyinHits) parts.push(`其中 ${state.pinyinHits} 条是按拼音首字母找到的。`);
    if (!parts.length) return '';
    return `<div class="match-note">${I.spark}<span>${parts.join('')}</span></div>`;
  }

  /* 标题和摘要没覆盖到的命中，去正文里截一行带上下文：
     不然「我记得里面有一句 xxx」这种搜法，列表里看不出凭什么命中。
     列表第二行显示的那段（摘要，或摘要缺位时的正文开头）也算「已经交代过了」，不再重复截。 */
  function snipHTML(item, terms) {
    if (!terms || !terms.length) return '';
    const head = ((item.title || '') + '\n' + S.previewOf(item)).toLowerCase();
    if (terms.every((t) => head.includes(t))) return '';
    const sn = S.snippet(item, terms);
    if (!sn) return '';
    return `<div class="item-snip"><span class="sn-from">${sn.key === 'raw' ? '原文' : '提炼'}</span><span class="sn-text">${S.highlight(sn.text, terms)}</span></div>`;
  }

  function recentItems(n) {
    return V.items
      .filter((i) => !i.archived && i.lastUsedAt)
      .sort((a, b) => (a.lastUsedAt < b.lastUsedAt ? 1 : a.lastUsedAt > b.lastUsedAt ? -1 : 0))
      .slice(0, n);
  }

  function itemRowHTML(item, terms, opts) {
    const o = opts || {};
    const active = item.id === state.selectedId;
    const flash = state.flashIds.has(item.id);
    const canCheck = batchable();
    const on = state.checked.has(item.id);
    const cls = S.lenClass(item);
    /* 标签最多露两个，而且只当普通文字：它是线索不是按钮。
       堆成一片小药丸最抢眼，抢的正是标题和摘要的戏——一屏扫过去全是灰底小框。 */
    const tagList = (item.tags || []).slice(0, 2);
    const tags = tagList.length ? `<span class="item-tags">${tagList.map((t) => esc(t)).join(' · ')}</span>` : '';
    const time = item.lastUsedAt ? '用过 ' + fmtTime(item.lastUsedAt) : '存于 ' + fmtTime(item.createdAt);
    /* 第二行：写了摘要就显示摘要；没写就显示正文开头那一行（颜色淡一档，
       免得把「正文的第一句」当成「有人替我总结过」）。检索用的也是这一段，两边对得上。 */
    const sub = S.previewOf(item);
    /* 第三行只在有东西可说的时候才画：没标签、没状态、没复用记录的条目就短一截，
       一屏能多扫两条。 */
    const status = [
      item.broken ? '<span class="review broken"><i></i>待修复</span>' : '',
      item.needsReview ? '<span class="review"><i></i>待复核</span>' : '',
      state.pending.has(item.id) ? '<span class="review pending"><i></i>整理中…</span>' : '',
    ].join('');
    /* 长文在列表里就先说清楚有多长：不然点开才发现是一篇要读五分钟的东西。
       短条目不标——「短」不需要声明，标题和摘要自己就看得完。 */
    const lenN = cls === 'long' ? S.lenOf(item) : 0;
    const len = lenN ? `<span class="len-badge" title="正文 ${fmtCount(lenN)} 字（不计空白）">长文 · ${fmtCount(lenN)} 字</span>` : '';
    const meta = status + len + tags
      + (item.useCount ? `<span class="spacer"></span><span class="used">复用 ${item.useCount}</span>` : '');
    return `
      <div class="item len-${cls}${o.weak ? ' weak' : ''} ${active ? 'active' : ''} ${flash ? 'flash' : ''}" data-act="select" data-id="${esc(item.id)}" tabindex="-1">
        ${canCheck ? `<button class="item-check${on ? ' on' : ''}" data-act="check" data-id="${esc(item.id)}" role="checkbox" aria-checked="${on}" aria-label="勾选「${esc(item.title)}」" tabindex="-1">${I.check}</button>` : ''}
        <div class="item-top">
          <div class="item-title">${S.highlight(item.title, terms)}</div>
          ${item.starred ? `<span class="item-star on">${I.starFill}</span>` : ''}
          <span class="item-time">${esc(time)}</span>
          <button class="item-copy" data-act="row-copy" data-id="${esc(item.id)}" title="复制整条（变量按现在填的来）" aria-label="复制「${esc(item.title)}」" tabindex="-1">${I.copy}</button>
        </div>
        ${sub ? `<div class="item-sum${item.summary ? '' : ' derived'}">${S.highlight(sub, terms)}</div>` : ''}
        ${snipHTML(item, terms)}
        ${meta ? `<div class="item-meta">${meta}</div>` : ''}
      </div>`;
  }

  function emptyListHTML() {
    const q = state.query.trim();
    const { chips } = activeFilters();
    const pool = poolFor(state.view);

    /* 库还没打开（第一次用，或者上次的库现在连不上）：别摆「库里还没有东西」——
       那句话会让人以为东西丢了。真正的情况在弹层里写着。 */
    if (!V.root) {
      return `<div class="empty">
        <div class="ill">${I.book}</div>
        <h3>还没有打开库</h3>
        <p>库的位置定下来之后，这里会列出你存过的所有东西。</p>
      </div>`;
    }

    if (!V.items.length && !V.trashed.length) {
      return `<div class="empty">
        <div class="ill">${I.book}</div>
        <h3>库里还没有东西</h3>
        <p>把用过的提示词、看到的写法、忽然想到的句子粘进来就行，不用先分类。</p>
        <p class="empty-hint">看到好内容，点右上角「存一条」粘进来就行——标题、标签、集合都不用填，存好之后 AI 会在后台整理。</p>
        <div class="acts">
          <button class="btn primary xl" data-act="new-item">${I.plus}<span>粘贴第一条</span></button>
          <button class="btn" data-act="seed">${I.spark}<span>先放 3 条示例看看</span></button>
        </div>
      </div>`;
    }
    if (!pool.length) {
      const tips = {
        inbox: ['收件箱空了', '需要复核的条目会出现在这里。'],
        starred: ['还没有收藏', '在详情页点星标，常用的就留在这里。'],
        recent: ['还没有复用记录', '复制一次就会记在这里，下次更快找到。'],
        archived: ['没有归档的条目', '归档＝保留但不进默认搜索。'],
        trash: ['回收站是空的', '删除的条目会留在这里，直到你手动彻底删除。'],
        broken: ['没有待修复的条目', '手改坏了 frontmatter 的文件会出现在这里。'],
      }[state.view] || ['这里还没有条目', ''];
      const act = state.view === 'inbox'
        ? `<div class="acts"><button class="btn primary" data-act="new-item">${I.plus}<span>粘贴一条</span></button></div>`
        : '';
      return `<div class="empty"><div class="ill">${I.folder}</div><h3>${tips[0]}</h3><p>${tips[1]}</p>${act}</div>`;
    }
    if (chips.length && !q.replace(/\S+[:：]\S+/g, '').trim()) {
      return `<div class="empty">
        <div class="ill">${I.search}</div>
        <h3>当前筛选下没有条目</h3>
        <p>条目存在，只是不符合上面的筛选条件。</p>
        <div class="acts"><button class="btn" data-act="clear-query">${I.x}<span>清掉筛选</span></button></div>
      </div>`;
    }
    const near = suggestTags(q);
    const recents = recentItems(3);
    return `<div class="empty">
      <div class="ill">${I.search}</div>
      <h3>没找到「${esc(q)}」</h3>
      <p>${state.loose ? '没有完全匹配的条目。' : '库里没有同时包含这些词的条目。'}换个日常说法试试，比如描述它「干什么用」。</p>
      <p class="empty-hint">也可以只敲拼音首字母（论文 → lw），或者把词打短一点、字按顺序出现就行。</p>
      <div class="sugg">${near.map((t) => `<button class="tag-pill" data-act="nav" data-view="tag:${esc(t)}">${esc(t)}</button>`).join('')}</div>
      <div class="acts">
        <button class="btn" data-act="clear-query">${I.x}<span>清空搜索</span></button>
        <button class="btn primary" data-act="new-item">${I.plus}<span>把「${esc(q.slice(0, 12))}」存进去</span></button>
      </div>
      ${recents.length ? `<div class="recents">
        <div class="r-label">或者直接拿最近用过的</div>
        ${recents.map((it) => `<button class="r-row" data-act="pick-item" data-id="${esc(it.id)}"><span class="r-title">${esc(it.title)}</span><span class="r-time">${esc(fmtTime(it.lastUsedAt))}</span></button>`).join('')}
      </div>` : ''}
    </div>`;
  }

  function suggestTags(q) {
    const chars = Array.from(new Set(q.toLowerCase().split(''))).filter((c) => /\S/.test(c));
    const scored = tagCounts().map(([t, n]) => {
      let s = 0;
      const lt = t.toLowerCase();
      for (const c of chars) if (lt.includes(c)) s++;
      return { t, s: s + Math.min(n, 5) * 0.1 };
    }).filter((x) => x.s > 0.2).sort((a, b) => b.s - a.s).slice(0, 6);
    return scored.map((x) => x.t);
  }

  /* ───────── 渲染：详情 ───────── */
  /* ───────── 详情：正文命中、页内查找、目录 ─────────
     列表里标亮的是标题和摘要；正文里的命中以前看不见——搜「润色」点开一条两千字的提示词，
     眼睛得自己找。现在正文里也标亮，并给「第 n / N 处」和上下跳转。
     Ctrl+F 是同一套东西的另一个入口：只在这条里找，不动左边的搜索结果。 */

  /* 这些地方是界面自己的字，不是内容：标亮它们等于把按钮标签也涂花了。 */
  const HIT_SKIP = '.blk-num, .blk-copy, .blk-sec, .seg-hint, .vars, .vars-bar, .more-blocks, .raw-note, mark, .hit-bar, .guard-note, .diff, .outline, .mb-note, .broken-note';

  function hitTermsFor() {
    if (state.findOpen) return state.findText.trim().split(/\s+/).filter(Boolean);
    return S.parse(state.query).terms;
  }
  function hitRegex(terms) {
    const list = (terms || []).filter(Boolean).slice().sort((a, b) => b.length - a.length)
      .map((t) => String(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    if (!list.length) return null;
    try { return new RegExp(list.join('|'), 'gi'); } catch (e) { return null; }
  }
  function clearHits(root) {
    const marks = root.querySelectorAll('mark.hit');
    if (!marks.length) return;
    for (const m of marks) {
      const p = m.parentNode;
      if (p) p.replaceChild(document.createTextNode(m.textContent), m);
    }
    /* 相邻文本节点要合回去：不然第二次标亮会漏掉跨节点的词（重画正文后尤其容易碰到）。 */
    root.normalize();
  }
  function markHits(root, terms) {
    const re = hitRegex(terms);
    if (!re) return 0;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
        const p = node.parentElement;
        return p && p.closest(HIT_SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
      },
    });
    const nodes = [];
    let n;
    while ((n = walker.nextNode())) nodes.push(n);
    let count = 0;
    for (const node of nodes) {
      const text = node.nodeValue;
      re.lastIndex = 0;
      let m, last = 0, frag = null;
      while ((m = re.exec(text))) {
        if (!m[0]) { re.lastIndex += 1; continue; }
        if (!frag) frag = document.createDocumentFragment();
        if (m.index > last) frag.appendChild(document.createTextNode(text.slice(last, m.index)));
        const mark = document.createElement('mark');
        mark.className = 'hit';
        mark.textContent = m[0];
        frag.appendChild(mark);
        count += 1;
        last = m.index + m[0].length;
      }
      if (!frag) continue;
      if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
      node.parentNode.replaceChild(frag, node);
    }
    return count;
  }

  /* 另一个页签里有没有命中。标亮只标当前页签，可用户搜到的词常常只在原始稿里
     （粘贴即存的条目大多只有原始稿）——这时候详情里一个标记都没有，像是没搜到。
     与其替他猜，不如把话说清楚：这边没有，那边有 N 处，点一下就过去。
     整篇都算：提示里的「N 处」不能只是前四十段的。 */
  function countHitsIn(item, which, terms) {
    if (!hitRegex(terms)) return 0;
    const key = segKey(item.id, which);
    const saved = state.renderMore[key];
    state.renderMore[key] = blocksFor(item, which).length;
    const box = document.createElement('div');
    box.innerHTML = proseInnerHTML(item, which === 'raw' ? {} : valuesFor(item), which);
    if (saved === undefined) delete state.renderMore[key]; else state.renderMore[key] = saved;
    return markHits(box, terms);
  }

  function hitEls() {
    const prose = $('#d-prose', $('#detail'));
    return prose ? Array.from(prose.querySelectorAll('mark.hit')) : [];
  }

  function gotoHit(i, scroll) {
    const h = state.hits;
    const els = hitEls();
    if (!h || !els.length) return;
    const idx = ((i % els.length) + els.length) % els.length;
    for (const el of els) el.classList.remove('on');
    const cur = els[idx];
    cur.classList.add('on');
    h.index = idx;
    h.total = els.length;
    if (Object.keys(state.hitAt).length > 200) state.hitAt = {};
    state.hitAt[h.key + '|' + h.sig] = idx;
    if (scroll) {
      const el = $('#detail');
      const sc = $('.d-scroll', el);
      if (sc) {
        /* 窄栏里目录展开着是一大片浮在正文上的列表：跳之前先收起来。
           不收的话跳过去的那一处正好被列表盖住，按了 F3 像是没反应。 */
        const nav = $('.outline', el);
        const head = nav ? $('.o-head', nav) : null;
        const barMode = !!head && getComputedStyle(head).pointerEvents !== 'none';
        if (nav && barMode && nav.classList.contains('open')) {
          state.outlineOpen = false;
          nav.classList.remove('open');
          syncOutlineMode();
        }
        const box = sc.getBoundingClientRect();
        const b = cur.getBoundingClientRect();
        /* 已经看得见、又不贴边的命中不滚。短条目里第一处常常就在标题下面，
           硬把它挪到 30% 线会把标题顶到工具栏底下——「这是哪一条」反而看不见了。
           只有被顶上吸住的工具条盖住、或者掉到视口下三分之一时才滚；滚的时候落在 30% 处，
           上方留出上下文，跳过去以后看得见它前面那一句。 */
        const bar = $('.hit-bar', el);
        let occ = 0;
        if (bar && bar.getBoundingClientRect().top <= box.top + 1) occ += bar.offsetHeight;
        if (nav && barMode && nav.getBoundingClientRect().top <= box.top + 1) occ += nav.offsetHeight;
        const rel = b.top - box.top;
        if (rel < occ + 12 || b.bottom - box.top > box.height * 0.72) {
          sc.scrollTop += (rel - box.height * 0.3);
        }
      }
    }
    updateHitCount();
  }

  function updateHitCount() {
    const slot = $('#hit-bar-slot', $('#detail'));
    if (!slot) return;
    const h = state.hits;
    const n = $('.hb-count', slot);
    const prev = $('[data-act="hit-prev"]', slot);
    const next = $('[data-act="hit-next"]', slot);
    const blank = state.findOpen && !state.findText.trim();
    if (n) n.textContent = blank ? '' : (h && h.total ? `第 ${h.index + 1} / ${h.total} 处` : '没有');
    const off = !(h && h.total > 1);
    if (prev) prev.disabled = off;
    if (next) next.disabled = off;
  }

  function stepHit(delta) {
    const h = state.hits;
    if (!h || !h.total) return;
    gotoHit(h.index + delta, true);
  }

  function hitFindHTML() {
    return `<div class="hit-bar" role="search">
      ${I.search}
      <input id="hit-input" type="text" value="${esc(state.findText)}" placeholder="在这条里找…" autocomplete="off" spellcheck="false" aria-label="在这条里找">
      <span class="hb-count" role="status" aria-live="polite"></span>
      <span class="hb-other"></span>
      <button class="icon-btn" data-act="hit-prev" title="上一处（Shift+Enter）" aria-label="上一处">${I.arrowUp}</button>
      <button class="icon-btn" data-act="hit-next" title="下一处（Enter）" aria-label="下一处">${I.arrowDown}</button>
      <button class="icon-btn" data-act="close-find" title="关闭（Esc）" aria-label="关闭查找">${I.x}</button>
    </div>`;
  }
  /* 搜索带来的命中：只有计数和上下，没有输入框——左边搜索框已经写了要找什么。
     这里的上下没有输入框可按回车，按钮上就不写键名（写了 F3 反而在打包后的窗口里可能按不动）。
     也不放「换个词找」：标题栏那颗放大镜一直都在，再画一个入口只是多一样要点的东西。 */
  function hitHitsHTML() {
    return `<div class="hit-bar compact" role="status">
      ${I.search}<span class="hb-label">正文里命中</span>
      <span class="hb-count"></span>
      <span class="spacer"></span>
      <button class="icon-btn" data-act="hit-prev" title="上一处" aria-label="上一处">${I.arrowUp}</button>
      <button class="icon-btn" data-act="hit-next" title="下一处" aria-label="下一处">${I.arrowDown}</button>
    </div>`;
  }
  /* 这边没有、那边有：一条只说得清「哪边有、几处、去不去」的窄条。
     查找条里只留一颗按钮（输入框已经够挤了），单独成条时把话说全。 */
  function otherHintInner(compact) {
    const o = state.hitsOther;
    if (!o) return '';
    const there = o.which === 'raw' ? '原始稿' : '提炼版';
    const here = o.which === 'raw' ? '提炼版' : '原始稿';
    if (compact) return `<button class="link-btn" data-act="hit-other">${there}里有 ${o.count} 处 · 去看</button>`;
    return `<span class="hb-label">${here}里没有，${there}里有 ${o.count} 处</span>
      <button class="link-btn" data-act="hit-other">去看${there}</button>`;
  }
  function hitOtherHTML() {
    return `<div class="hit-bar compact other" role="status">
      ${I.search}<span class="hb-other">${otherHintInner(false)}</span>
    </div>`;
  }
  function updateHitOther() {
    const slot = $('#hit-bar-slot', $('#detail'));
    if (!slot) return;
    const box = $('.hb-other', slot);
    if (box) box.innerHTML = state.hitsOther ? otherHintInner(state.findOpen) : '';
  }

  function bindFindInput(slot) {
    const input = $('#hit-input', slot);
    if (!input) return;
    input.addEventListener('input', () => { state.findText = input.value; applyHits(true); });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); stepHit(e.shiftKey ? -1 : 1); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeFind(); }
    });
    if (state.findFocusWanted) {
      state.findFocusWanted = false;
      input.focus();
      try { input.select(); } catch (e) { /* 选不选都不影响 */ }
    }
  }

  /* 查找条只在「条目 / 页签 / 模式」变了的时候重画：打字时重画会把输入框和光标一起弄丢。
     「另一个页签里有」那句提示同理不重画整条，只换它自己那一小块（updateHitOther）。 */
  function paintHitBar() {
    const slot = $('#hit-bar-slot', $('#detail'));
    const item = selected();
    if (!slot || !item) return;
    const h = state.hits;
    const mode = state.findOpen ? 'find' : (h && h.total ? 'hits' : (state.hitsOther ? 'other' : ''));
    const sig = item.id + '|' + state.tab + '|' + mode;
    if (sig !== hitBarSig) {
      hitBarSig = sig;
      slot.innerHTML = mode === 'find' ? hitFindHTML() : mode === 'hits' ? hitHitsHTML() : mode === 'other' ? hitOtherHTML() : '';
      if (mode === 'find') bindFindInput(slot);
    }
    updateHitCount();
    updateHitOther();
  }

  /* 每次正文重画之后都要重新标一遍：变量填值、继续显示后面几段、跳目录都会重画正文。 */
  function applyHits(scroll) {
    const el = $('#detail');
    const prose = $('#d-prose', el);
    const item = selected();
    const terms = hitTermsFor();
    if (!item || !terms.length || state.editing || state.tab === 'versions') {
      if (prose) clearHits(prose);
      state.hits = null;
      state.hitsOther = null;
      paintHitBar();
      return;
    }
    const which = activeWhich();
    /* 这一页根本没有正文（提炼稿还是空的）：标亮无处可标，
       但「另一个页签里有」照样得说——不然搜索结果点进来，详情里一个标记都没有，像是没搜到。 */
    if (!prose) {
      state.hits = null;
      const other = which === 'raw' ? 'distilled' : 'raw';
      const n = countHitsIn(item, other, terms);
      state.hitsOther = n ? { which: other, count: n } : null;
      paintHitBar();
      return;
    }
    /* 在这条里找东西，就得把整条摊开找：分批渲染只该影响「看」，不该影响「找」。
       不这么做的话，超长文里那句「第 3 / 129 处」其实只是前四万字里的 129 处，
       用户会以为后面没有了——找漏了比找慢更糟。 */
    const blocks = blocksFor(item, which);
    if (renderedCount(item, which, blocks) < blocks.length) {
      state.renderMore[segKey(item.id, which)] = blocks.length;
      prose.innerHTML = proseInnerHTML(item, which === 'raw' ? {} : valuesFor(item), which);
    }
    clearHits(prose);
    const total = markHits(prose, terms);
    if (!total) {
      state.hits = null;
      /* 这边一处都没有：看看另一个页签里有没有，有就如实说一句，别让详情看起来像没搜到。 */
      const other = which === 'raw' ? 'distilled' : 'raw';
      const n = countHitsIn(item, other, terms);
      state.hitsOther = n ? { which: other, count: n } : null;
      paintHitBar();
      return;
    }
    state.hitsOther = null;
    const key = segKey(item.id, which);
    const sig = terms.join('\u0001').toLowerCase();
    const remembered = state.hitAt[key + '|' + sig];
    state.hits = { key, sig, index: (remembered >= 0 && remembered < total) ? remembered : 0, total };
    /* 先把条画出来再跳：条在流里占着几十像素（吸顶也不改变这一点），
       画完以后量出来的位置才是最终的位置。 */
    paintHitBar();
    gotoHit(state.hits.index, scroll);
    /* 条已经画好了，这一下不会再重画；留着是为了万一没跳成（没有可跳的标记）时计数也能对上。 */
    paintHitBar();
  }

  function openFind() {
    const item = selected();
    if (!item || state.editing || state.tab === 'versions' || state.overlay) return;
    /* 窄栏里目录展开着会盖住查找条（查找条的层级比目录低一档）：先把目录收起来，
       不然用户按了 Ctrl+F 却看不见自己要在哪儿打字。宽栏的目录在右边那一列，收了也不影响。 */
    if (state.outlineOpen) {
      state.outlineOpen = false;
      const nav = $('.outline', $('#detail'));
      if (nav) { nav.classList.remove('open'); syncOutlineMode(); }
    }
    const already = state.findOpen;
    /* 记住是从哪儿按进来的：关掉查找条以后焦点得还回去。
       查找条是整个换掉的，关的那一下焦点会掉回 body，键盘用户得从头 Tab 一遍。 */
    if (!already) {
      const a = document.activeElement;
      state.findReturn = a && a !== document.body ? focusSig(a) : null;
    }
    state.findOpen = true;
    state.findFocusWanted = true;
    /* 搜索框里有词就拿它当起点：十次里有八次想找的就是刚搜的那个词。
       查找框按空格切词，和搜索框一个脾气，所以标亮不会因为打开查找而变样。 */
    if (!state.findText.trim()) {
      const t = S.parse(state.query).terms;
      if (t.length) state.findText = t.join(' ');
    }
    hitBarSig = '';
    paintHitBar();
    /* 条已经开着的时候（再按 Ctrl+F 多半是想换个词）不要动正文：applyHits(true) 会把当前这一处
       滚到眼前，读到哪儿就丢了。条是吸顶的，本来就看得见，不必靠滚动去「找到它」。 */
    applyHits(!already);
  }

  function closeFind() {
    if (!state.findOpen) return;
    state.findOpen = false;
    state.findFocusWanted = false;
    hitBarSig = '';
    paintHitBar();
    applyHits(false);
    /* 焦点还回去：原来那个控件还在就还给它，不在了（比如那行被重画掉了）就落在「在这条里找」那颗按钮上，
       至少不用从头 Tab。 */
    const sig = state.findReturn;
    state.findReturn = null;
    restoreFocus(sig);
    const a = document.activeElement;
    if (!a || a === document.body) {
      const b = $('#detail [data-act="open-find"]');
      if (b) b.focus({ preventScroll: true });
    }
  }

  /* 目录：只在「长文且至少三个标题」时出现。
     少于三个标题时目录就是正文本身，点了还跳一下，纯属噪音。
     两个页签各算各的：原始稿是长文、提炼版只有三句时，目录只该出现在原始稿那一页。 */
  function outlineOf(item, which) {
    const out = [];
    blocksFor(item, which).forEach((b, i) => {
      if (b.kind !== 'heading') return;
      const text = String(b.text || '').replace(/^#{1,6}\s*/, '').trim();
      if (text) out.push({ i, level: b.level || 1, text });
    });
    return out;
  }
  function outlineHTML(item, which) {
    /* 两千字是「一屏半」的量：再短的文章一滚到底，目录只是把正文抄了一遍。
       原来八百字就出，1500 字的笔记配了 16 条目录，满屏都是它。 */
    if (charsOf(textOf(item, which)) <= 2000) return '';
    const rows = outlineOf(item, which);
    if (rows.length < 3) return '';
    const base = rows.reduce((m, r) => Math.min(m, r.level), 6);
    return `<nav class="outline${state.outlineOpen ? ' open' : ''}" aria-label="目录">
      <button class="o-head" data-act="toggle-outline">
        ${I.list}<span>目录</span><span class="o-n">${rows.length} 节</span><span class="o-cur"></span>${I.chevron}
      </button>
      <div class="o-list">
        ${rows.map((r) => `<button class="o-row l${Math.min(3, r.level - base)}" data-act="outline-go" data-seg="${r.i}" title="${esc(r.text)}">${esc(r.text)}</button>`).join('')}
      </div>
    </nav>`;
  }

  function toggleOutline() {
    const nav = $('.outline', $('#detail'));
    if (!nav) return;
    const list = $('.o-list', nav);
    const open = list ? getComputedStyle(list).display === 'none' : false;
    state.outlineOpen = open;
    nav.classList.toggle('open', open);
    syncOutlineMode();
    /* 展开的时候把「当前这一节」滚进视野：读了四十节再打开目录，
       看到的应该是第四十节，而不是又从第一节开始。 */
    if (open && outlineMark) outlineMark();
  }

  function outlineGo(item, which, i) {
    const blocks = blocksFor(item, which);
    if (!item || !blocks[i]) return;
    const key = segKey(item.id, which);
    /* 目标在还没渲染的那一批里：先把渲染范围扩到它，再跳。
       不这么做的话「点了没反应」，用户只会以为目录坏了。 */
    if (i >= renderedCount(item, which, blocks)) {
      state.renderMore[key] = Math.min(blocks.length, i + 1 + RENDER_STEP);
      const prose = $('#d-prose');
      if (prose) prose.innerHTML = proseInnerHTML(item, valuesFor(item), which);
      applyHits(false);
    }
    const el = $('#detail');
    const nav = $('.outline', el);
    const head = nav ? $('.o-head', nav) : null;
    /* 窄窗口里目录是浮在正文上面的一条：点完就收起来，免得挡住刚跳过去的那一节。
       宽窗口里它是常驻的侧栏（.o-head 不可点），不能顺手把侧栏也收了。
       收起必须放在滚动之前：列表一收，正文整体上移，这时量出来的位置才是最终的位置。 */
    const bar = !!(nav && head && getComputedStyle(head).pointerEvents !== 'none');
    if (bar && nav.classList.contains('open')) {
      state.outlineOpen = false;
      nav.classList.remove('open');
      syncOutlineMode();
    }
    const sc = $('.d-scroll', el);
    const blk = $(`.blk[data-seg="${i}"]`, el);
    if (sc && blk) {
      const box = sc.getBoundingClientRect();
      /* 吸在顶上的不止目录：查找条（长文里按 F3 一处一处找的时候）也吸在那儿。
         目标要落在它们下面，不然一滚过去就被工具条盖住。 */
      const hitBar = $('.hit-bar', el);
      const pad = (bar && nav ? nav.offsetHeight + 16 : 24) + (hitBar ? hitBar.offsetHeight : 0);
      sc.scrollTop += (blk.getBoundingClientRect().top - box.top) - pad;
      const num = $('.blk-num', blk);
      if (num) { num.classList.add('flash'); setTimeout(() => num.classList.remove('flash'), 900); }
      /* 文末那几节正文不够长、滚不到顶，按位置算会亮着上一节：点的是哪一节就先亮哪一节。 */
      if (outlinePin) outlinePin(i);
    }
  }

  /* 目录有两种形态：窄栏里是正文上方的一条（可展开），宽栏里是右侧常驻侧轨（不可点）。
     脚本靠 .o-head 的 pointer-events 判断当前是哪种——样式是唯一的事实来源，
     窗口拉大拉小只要重跑一次这个同步就行，不用在脚本里再存一份「现在多宽」。 */
  /* 查找条吸顶时要给目录那一条让位：窄栏里目录在正文头顶，量的是「目录」那一行的高度
     （展开后下面那截列表是浮在正文上的，不该把查找条顶到 40vh 以下去）；
     宽栏里目录在右边那一列，不占正文头顶，给 0；没有目录的短条目也是 0。
     两条工具条之间不留缝：留了缝，吸顶时正文会从缝里露出一行字的边，看着像渲染坏了。 */
  function syncStickyOffsets() {
    const el = $('#detail');
    if (!el) return;
    const head = $('.o-head', $('.outline', el));
    const rail = !!head && getComputedStyle(head).pointerEvents === 'none';
    /* +2 是目录外框的上下两条边：查找条的上沿正好接在目录的下沿上 */
    el.style.setProperty('--outline-h', head && !rail ? (head.offsetHeight + 2) + 'px' : '0px');
  }

  function syncOutlineMode() {
    const nav = $('.outline', $('#detail'));
    if (!nav) return;
    const head = $('.o-head', nav);
    const list = $('.o-list', nav);
    if (!head || !list) return;
    if (getComputedStyle(head).pointerEvents === 'none') {
      /* 侧轨里的「目录」只是个标签：不进 Tab 序，也不对读屏报成一个按钮 */
      head.tabIndex = -1;
      head.setAttribute('aria-hidden', 'true');
      head.removeAttribute('aria-expanded');
    } else {
      head.removeAttribute('tabindex');
      head.removeAttribute('aria-hidden');
      head.setAttribute('aria-expanded', getComputedStyle(list).display !== 'none' ? 'true' : 'false');
    }
    syncStickyOffsets();
  }

  /* 滚动时让目录里「当前这一节」亮起来：不然跳过去以后不知道自己在长文的哪一段。 */
  function bindOutline() {
    const el = $('#detail');
    const nav = $('.outline', el);
    const sc = $('.d-scroll', el);
    outlineMark = null;
    outlinePin = null;
    /* 没有目录的条目也要把查找条的让位清零：上一条是长文时留下的 --outline-h 不能跟过来。 */
    syncStickyOffsets();
    if (!nav || !sc) return;
    syncOutlineMode();
    if (!outlineResizeBound) {
      outlineResizeBound = true;
      let raf = 0;
      window.addEventListener('resize', () => {
        if (raf) return;
        raf = requestAnimationFrame(() => {
          raf = 0;
          syncOutlineMode();
          /* 换形态以后滚动条换了主人（窄栏是 .o-list 在滚，宽栏是 .outline 自己），
             当前这一节得按新的主人重新对一次，不然侧轨还停在最上面。 */
          if (outlineMark) outlineMark();
        });
      });
    }
    const rows = Array.from(nav.querySelectorAll('.o-row'));
    if (!rows.length) return;
    const curEl = $('.o-cur', nav);
    const list = $('.o-list', nav);
    let pinned = null;      // 刚点过去的那一行
    let pinUntil = 0;       // 这个时刻之前的滚动事件是「跳过去」自己引起的，不算用户反悔
    const mark = () => {
      const top = sc.getBoundingClientRect().top;
      /* 还没滚到第一个标题下面时（刚点开，正文最上面是标题、标签、页签那一堆），
         把第一节当作「当前」——目录一个都不亮，看起来就像它不知道你读到哪儿了。 */
      let cur = rows[0] || null;
      for (const r of rows) {
        const blk = $(`.blk[data-seg="${r.dataset.seg}"]`, sc);
        if (!blk) continue;
        if (blk.getBoundingClientRect().top - top <= 140) cur = r;
        else break;
      }
      if (pinned && pinned.isConnected) cur = pinned;
      for (const r of rows) r.classList.toggle('on', r === cur);
      /* 窄栏那条只写「当前：第几节」，不展开也知道自己读到哪儿了 */
      if (curEl) curEl.textContent = cur ? cur.textContent : '';
      /* 目录比窗口高的时候（超长文有近百节），当前这一节得自己滚进视野：
         不然读到第四十节，目录还停在最上面，亮着的那一行根本看不见。
         哪个元素在滚看谁真的溢出了：侧轨形态是 .outline 自己，窄栏形态是里面的 .o-list。 */
      if (cur && list) {
        const box = nav.scrollHeight > nav.clientHeight + 1 ? nav : list;
        const sb = box.getBoundingClientRect();
        const rb = cur.getBoundingClientRect();
        if (rb.top < sb.top + 6) box.scrollTop -= (sb.top + 6 - rb.top);
        else if (rb.bottom > sb.bottom - 6) box.scrollTop += (rb.bottom - (sb.bottom - 6));
      }
    };
    let raf = 0;
    sc.addEventListener('scroll', () => {
      if (pinned && performance.now() > pinUntil) pinned = null;
      if (raf) return;
      raf = requestAnimationFrame(() => { raf = 0; mark(); });
    }, { passive: true });
    /* 用户自己动手了（滚轮 / 手指 / 键盘）就立刻把「当前这一节」交还给位置 */
    const unpin = () => { pinned = null; };
    sc.addEventListener('wheel', unpin, { passive: true });
    sc.addEventListener('touchmove', unpin, { passive: true });
    sc.addEventListener('keydown', unpin);
    outlinePin = (seg) => {
      pinned = rows.find((r) => Number(r.dataset.seg) === Number(seg)) || null;
      pinUntil = performance.now() + 700;
      mark();
    };
    outlineMark = mark;
    mark();
  }

  function renderDetail() {
    const keep = focusSigIn($('#detail'));
    paintDetail();
    restoreFocus(keep);
  }
  function paintDetail() {
    const el = $('#detail');
    /* 详情一重画，「挑出所选」量的是旧选区的位置，留着只会指错地方。 */
    hidePickPop();
    const prev = $('.d-scroll', el);
    const prevScroll = prev ? prev.scrollTop : 0;
    /* 整块重画会把查找框也换掉。正在里面打字的话，焦点和光标得跟着回来：
       外面一有改动（别的程序存了文件、库被重扫）就会重画详情，
       不接住的话用户会发现字突然打不进去了。浮层开着的时候不抢焦点。 */
    const findFocused = !!(state.findOpen && !state.overlay
      && document.activeElement && document.activeElement.id === 'hit-input');
    const findCaret = findFocused
      ? [document.activeElement.selectionStart, document.activeElement.selectionEnd]
      : null;

    const item = selected();
    if (!item) {
      const hint = !V.root
        ? `<h3>还没有打开库</h3><p>库的位置定下来之后，右边就是每条的内容。</p>`
        : state.results.length
          ? `<h3>选一条看看</h3><p>在左边列表里点一条，右边就是它的内容。</p>`
          : state.query.trim()
            ? `<h3>没有可显示的条目</h3><p>当前搜索没有结果。换个日常说法试试，或者把搜的词直接存成一条。</p>`
            : `<h3>这里还是空的</h3><p>看到好提示词，点右上角「存一条」粘进来；或者直接在这个窗口里粘贴，${appName()}会原样存好。</p>`;
      el.innerHTML = `<div class="empty wide"><div class="ill">${I.file}</div>${hint}</div>`;
      el.classList.remove('has-seg');
      /* 没有条目可看：查找条、命中计数、目录、编辑保护都跟着收掉，
         免得下一条点开时还留着上一条的「第 3 / 7 处」。 */
      state.hits = null; hitBarSig = ''; state.findOpen = false; state.findText = '';
      state.findFocusWanted = false; state.outlineOpen = false; state.editGuard = null; state.lastRenderedId = null;
      return;
    }

    if (state.editing && state.draft && state.draft.id !== item.id) {
      state.editing = false; state.draft = null; state.dirty = false;
    }
    if (state.editGuard && state.editGuard !== item.id) state.editGuard = null;

    const allVars = varsOf(item.distilled);
    /* 内置变量（日期 / 时间 / 星期 / 剪贴板）不让用户填：它们要么复制时现算，要么点了才读。
       正文渲染要拿到它们的当前值（这样占位符直接显示成「2026-12-17」），变量面板只列要填的那几个。 */
    const vars = allVars.filter((v) => !S.isBuiltinVar(v));
    const builtins = allVars.filter((v) => S.isBuiltinVar(v));
    const values = valuesFor(item);
    const isTrash = !!item.trashed;
    const readOnly = V.readOnly || isTrash;

    /* 只读时写入入口一律置灰：点了没反应比点了之后「界面变了、磁盘没变」诚实得多。
       回收站里的条目本来就不能编辑，但还原 / 彻底删除是写操作，只读时同样要挡住。 */
    const dis = V.readOnly ? ' disabled' : '';
    /* 「在这条里找」得有个点得到的入口：Ctrl+F 在打包后的窗口里不一定到得了页面
       （WebView2 把 Ctrl+F / F3 当成浏览器自己的「网页内查找」，见 README 的说明），
       而查找条只在有命中时才出现。编辑态和版本页没有可找的正文，不画。 */
    const findBtn = state.editing || state.tab === 'versions' ? '' :
      `<button class="icon-btn" data-act="open-find" aria-label="在这条里找" title="在这条里找">${I.search}</button>`;
    const actions = isTrash
      ? `<button class="btn sm" data-act="restore"${dis}>${I.undo}<span>还原</span></button>
         <button class="btn sm danger" data-act="purge"${dis}>${I.trash}<span>彻底删除</span></button>`
      : `${findBtn}
         <button class="icon-btn ${item.starred ? 'on' : ''}" data-act="star"${dis} aria-label="收藏" title="${V.readOnly ? '只读模式下不能收藏' : '收藏'}">${item.starred ? I.starFill : I.star}</button>
         ${state.editing ? '' : `<button class="icon-btn" data-act="edit"${readOnly ? ' disabled' : ''} aria-label="编辑" title="${readOnly ? '只读或回收站里不能编辑' : '编辑提炼稿'}">${I.edit}</button>`}
         <button class="icon-btn" data-act="archive"${dis} aria-label="归档" title="${V.readOnly ? '只读模式下不能归档' : (item.archived ? '取消归档' : '归档（不进默认搜索）')}">${I.archive}</button>
         <button class="icon-btn" data-act="trash"${dis} aria-label="删除" title="${V.readOnly ? '只读模式下不能删除' : '删除（进回收站，可还原）'}">${I.trash}</button>`;

    /* 归类一行（类型 / 集合 / 标签 / 状态）能点能改；事实一行（来源、时间、复用）只是记录。
       混在同一条线上时，标签和「存于 2026-12-10」一样大，读起来谁都不重要。 */
    /* 编辑态里集合和标签就在下面两个输入框里，重复再画一遍是噪音；
       而且这几颗能点的「标签」一点就会跳走，草稿就没了——编辑时干脆不画。 */
    const metaLocked = state.editing && !!state.draft;
    const pills = [
      `<span class="badge">${esc(TYPE_LABEL[item.type] || item.type)}</span>`,
      !metaLocked && item.collection ? `<span class="tag" data-act="nav" data-view="collection:${esc(item.collection)}">${I.folder.replace('<svg', '<svg width="13" height="13"')}${esc(item.collection)}</span>` : '',
      ...(!metaLocked ? (item.tags || []).map((t) => `<span class="tag" data-act="nav" data-view="tag:${esc(t)}">#${esc(t)}</span>`) : []),
      item.needsReview ? `<span class="badge review">待复核</span>` : '',
      aiGroupsOf(item).length || (item.aiDone && item.aiSig === sigOf(item.raw)) ? `<span class="badge ai" title="这条已经让 AI 整理过：标题、摘要、标签、提炼稿和分组都是它补的，随时能改">AI 已整理</span>` : '',
    ].filter(Boolean).join('');

    const facts = [
      item.source ? `<span title="${esc(item.source)}">来源：${esc(item.source.slice(0, 32))}</span>` : '',
      `<span>存于 ${esc(fmtDate(item.createdAt) || '—')}</span>`,
      item.useCount ? `<span title="${item.lastUsedAt ? '最近一次：' + esc(fmtTime(item.lastUsedAt)) : ''}">复用 ${item.useCount} 次</span>` : '',
    ].filter(Boolean).join('<span class="sep"></span>');

    /* 复制是这个应用最后一步动作，所以它常驻在详情最底下，不用回到页签那一行找。
       按钮上写清「复制的是哪一份」：三个页签三份内容，按钮名字含糊就会复制错。 */
    const unfilled = vars.filter((v) => !String(values[v] || '').trim()).length;
    const roNote = V.readOnly ? '只读模式：能看、能复制，改不了' : isTrash ? '在回收站里：能看、能复制，改不了' : '';
    const footBar = state.editing ? `
      <div class="d-foot-bar">
        <span class="df-note">改完点「保存」；点「取消」就丢掉这次的改动</span>
        <span class="spacer"></span>
        <button class="btn" data-act="cancel-edit">取消</button>
        <button class="btn primary" data-act="save-edit">${I.check}<span>保存</span></button>
      </div>` : state.tab === 'versions' ? '' : state.tab === 'raw' ? `
      <div class="d-foot-bar">
        <span class="df-note">${roNote || '原始稿：当时存进来的样子，一个字没动'}</span>
        <span class="spacer"></span>
        <button class="btn primary" data-act="copy-raw">${I.copy}<span>复制原始稿</span></button>
      </div>` : `
      <div class="d-foot-bar">
        <span class="df-note">${roNote || (unfilled ? `还有 ${unfilled} 个变量没填，复制时原样留着 {{变量}}` : '复制的是提炼版全文')}</span>
        <span class="spacer"></span>
        <button class="btn" data-act="copy-md" title="复制提炼版 Markdown 源码">${I.copy}<span>复制 Markdown</span></button>
        <button class="btn primary" data-act="copy-text" title="复制提炼版纯文本（去掉 Markdown 符号）">${I.copy}<span>复制提炼版</span></button>
      </div>`;

    /* 每个页签后面带字数：一眼看出哪份长哪份短，也知道「复制提炼版」到底会拿到多少东西。 */
    const lenOf = (t) => String(t || '').replace(/\s+/g, '').length;
    const tabs = `
      <div class="tabs" role="tablist">
        <button class="tab ${state.tab === 'distilled' ? 'active' : ''}" data-act="tab" data-tab="distilled" role="tab" aria-selected="${state.tab === 'distilled'}">提炼版${item.distilled && item.distilled.trim() ? `<span class="t-len">${lenOf(item.distilled)} 字</span>` : ''}</button>
        <button class="tab ${state.tab === 'raw' ? 'active' : ''}" data-act="tab" data-tab="raw" role="tab" aria-selected="${state.tab === 'raw'}">原始稿<span class="t-len">${lenOf(item.raw)} 字</span></button>
        <button class="tab ${state.tab === 'versions' ? 'active' : ''}" data-act="tab" data-tab="versions" role="tab" aria-selected="${state.tab === 'versions'}">版本${state.versions ? `<span class="t-count">${state.versions.length}</span>` : ''}</button>
      </div>`;

    let body = '';
    if (state.tab === 'distilled') body = distilledHTML(item, vars, values, readOnly, builtins);
    else if (state.tab === 'raw') body = rawHTML(item);
    else body = versionsHTML(item);

    /* 坏文件长得和普通条目一样，用户看不出「哪里坏了、该怎么办」。
       这里把原因和唯一的出路（改完保存一次）写在最显眼的地方。 */
    const brokenNote = item.broken ? `
      <div class="broken-note">${I.alert}
        <span>这个文件缺头部（开头那段 <code>---</code> 包起来的字段），所以标题、标签、收藏状态都读不出来，内容本身没丢。在这里改完点「保存」，${appName()}会补上头部并把它移回「全部条目」。</span>
      </div>` : '';

    /* 几万字整篇塞进编辑框会明显卡一下：先问一句，而不是点「编辑」就卡住。
       「仍然编辑」只对这一条生效（记的是条目 id），换一条长文还会再问。 */
    const guardNote = state.editGuard === item.id ? `
      <div class="guard-note">${I.alert}
        <span>这条有 ${fmtCount(charsOf(item.distilled) + charsOf(item.raw))} 字，整篇放进编辑框会很慢。</span>
        <span class="gn-actions">
          <button class="btn sm" data-act="edit-cancel">算了</button>
          <button class="btn sm primary" data-act="edit-anyway">仍然编辑</button>
        </span>
      </div>` : '';

    /* 存进去之后想改归类，不用回新建弹窗重来一遍：编辑态里直接改集合和标签。
       集合一改，文件会跟着搬到新文件夹（先写新位置、再删旧文件，中途失败原文件不动）。 */
    const editMeta = state.editing && state.draft ? `
      <div class="edit-meta">
        <div class="em-field full">
          <label for="d-summary">摘要<span class="sub">列表第二行，也是以后搜它的词；留空就显示正文第一行</span></label>
          <input class="input" id="d-summary" value="${esc(state.draft.summary || '')}" placeholder="这条是干什么的，写成你以后会搜的说法">
        </div>
      </div>
      <div class="edit-meta">
        <div class="em-field">
          <label for="d-collection">集合<span class="sub">改了会搬到新文件夹</span></label>
          <input class="input" id="d-collection" list="col-list" value="${esc(state.draft.collection)}" placeholder="未分类">
          <datalist id="col-list">${collections().map(([c]) => `<option value="${esc(c)}"></option>`).join('')}</datalist>
          <div class="field-hint" id="d-col-hint" hidden></div>
        </div>
        <div class="em-field grow">
          <label for="d-tags">标签<span class="sub">空格分隔，最多 8 个</span></label>
          <input class="input" id="d-tags" value="${esc((state.draft.tags || []).join(' '))}" placeholder="论文 审稿">
          <div class="tag-sugg" id="d-tag-sugg"></div>
        </div>
      </div>` : '';

    const barHTML = state.editing || state.tab === 'versions' ? '' : segBarHTML(item, activeWhich());
    /* 目录跟着当前页签走：原始稿是长文时，原始稿那一页也该有目录。 */
    const outline = !state.editing && state.tab !== 'versions' ? outlineHTML(item, activeWhich()) : '';

    /* 换了一条就从头看：上一条滚到哪儿和这一条没关系（这一条是长文时尤其要命——
       一进来落在第三屏，还以为它就写了这么点）。有命中时 applyHits 会把它带到记住的那一处。 */
    const fresh = state.lastRenderedId !== item.id;
    state.lastRenderedId = item.id;

    el.innerHTML = `
      <div class="d-scroll"><div class="d-inner${outline ? ' has-outline' : ''}">
        ${outline}
        <div class="d-main">
          <div class="d-head">
            <h1 class="d-title" id="d-title" ${state.editing ? 'contenteditable="true" spellcheck="false"' : ''}>${esc(state.editing && state.draft ? state.draft.title : item.title)}</h1>
            <div class="d-actions">${actions}</div>
          </div>
          <div class="d-meta">${pills}${facts ? `<span class="m-fact">${facts}</span>` : ''}</div>
          ${editMeta}
          ${brokenNote}
          ${guardNote}
          ${tabs}
          ${body}
        </div>
      </div></div>
      <div class="d-foot"><div id="seg-bar-slot">${barHTML}</div>${footBar}</div>`;

    syncSegHint();

    const sc = $('.d-scroll', el);
    if (sc) sc.scrollTop = fresh ? 0 : prevScroll;

    if (state.editing) bindEditor(item);
    bindVarInputs(item);
    /* 整块重画之后查找条和标亮都要重建：签名清掉，paintHitBar 才会重新生成那一截。 */
    hitBarSig = '';
    applyHits(fresh);
    bindOutline();
    /* 查找条是重画完正文之后才画上去的：它一出现，正文整体下移一截（吸顶的条在流里照样占位）。
       所以滚动位置得在最后再放回一次——不这么做的话，库被重扫一次，读到的位置就往下溜几十像素。
       换了条目（fresh）时不动：那时是 applyHits 有意把用户带到记住的那一处。 */
    if (!fresh && sc) sc.scrollTop = prevScroll;
    if (findFocused && state.findOpen && !state.overlay) {
      const inp = $('#hit-input', el);
      if (inp) {
        /* preventScroll：把焦点还回去不等于「带用户去看输入框」。
           少了它，浏览器会顺手把输入框滚进视野——读到第三十节时库被重扫一次，
           人就被弹回查找条那儿，读到哪儿全丢了。 */
        inp.focus({ preventScroll: true });
        try { if (findCaret) inp.setSelectionRange(findCaret[0], findCaret[1]); } catch (e) { /* 选不选都不影响 */ }
      }
    }

    // 版本是懒加载的：不管从哪条路径走到「版本」页，都在这里补一次读取
    if (state.tab === 'versions' && !state.versions && !state.versionsLoading) {
      state.versionsLoading = true;
      Promise.resolve(V.versions(item))
        .catch(() => [])
        .then((list) => {
          state.versionsLoading = false;
          if (state.selectedId !== item.id || state.tab !== 'versions') return;
          state.versions = list;
          renderDetail();
        });
    }
  }

  /* 变量面板默认收起成一行：它是「要用的时候才填」的东西，不该把正文挤到下面。
     填过值就自动摊开（你正在填），手动收起的选择会被记住。
     builtins 是内置变量：它们不出现输入框，只交代「复制时会变成什么」，免得用户去找「日期」在哪儿填。 */
  function varPanelHTML(item, vars, values, builtins) {
    const list = vars || [];
    const built = builtins || [];
    if (!list.length && !built.length) return '';
    const filled = list.filter((v) => String(values[v] || '').trim()).length;
    const explicit = state.varsOpen[item.id];
    const open = explicit === undefined ? filled > 0 : !!explicit;

    if (!open) {
      const shown = list.slice(0, 5);
      const chips = shown.map((v) => `<code>{{${esc(v)}}}</code>`).join('')
        + built.map((v) => `<code class="builtin">{{${esc(v)}}}</code>`).join('');
      return `<button class="vars-bar" data-act="toggle-vars" aria-expanded="false">
        ${I.spark}<span class="vb-title">${list.length
          ? `${list.length} 个变量${built.length ? ` · ${built.length} 个内置` : ''}`
          : '内置变量'}</span>
        <span class="vb-chips">${chips}${list.length > shown.length ? `<code>+${list.length - shown.length}</code>` : ''}</span>
        ${filled ? `<span class="vb-fill">已填 ${filled}/${list.length}</span>` : ''}
        <span class="vb-cta">${list.length ? '填入' : '看看'}${I.chevron}</span>
      </button>`;
    }

    const clip = built.includes('剪贴板');
    const clipVal = String(values['剪贴板'] || '').trim();
    const timeRows = built.filter((v) => v !== '剪贴板').map((v) => `
      <div class="var-row">
        <span class="vr-name"><code>{{${esc(v)}}}</code></span>
        <span class="vr-val">${esc(String(values[v] || ''))}</span>
        <span class="vr-note">复制时按当时的时间填</span>
      </div>`).join('');
    const clipRow = clip ? `
      <div class="var-row clip">
        <span class="vr-name"><code>{{剪贴板}}</code></span>
        ${clipVal
          ? `<span class="vr-val" title="${esc(clipVal)}">${esc(clipVal.length > 40 ? clipVal.slice(0, 40) + '…' : clipVal)}</span>`
          : `<span class="vr-val blank">还没读</span>`}
        <button class="btn sm" data-act="read-clipboard">${I.copy}<span>${clipVal ? '重新读取' : '读取剪贴板'}</span></button>
        <span class="vr-note">只在你点的时候读，${appName()}不会自己去看剪贴板里有什么</span>
      </div>` : '';

    return `<div class="vars">
      <div class="vars-head">
        ${I.spark}<span>${list.length ? '填入变量' : '内置变量'}</span>
        <span class="hint">${list.length ? '填完再复制，复制的是填好的文本' : '这几个不用填，复制时自动算'}</span>
        <span class="spacer"></span>
        ${list.length ? `<button class="btn sm ghost" data-act="clear-vars">清空</button>` : ''}
        <button class="btn sm ghost" data-act="toggle-vars" aria-expanded="true">收起</button>
      </div>
      ${list.length ? `<div class="var-grid">
        ${list.map((v) => `
          <div class="var-field">
            <label for="var-${esc(v)}">{{${esc(v)}}}</label>
            <textarea id="var-${esc(v)}" data-var="${esc(v)}" rows="1" placeholder="填 ${esc(v)}">${esc(values[v] || '')}</textarea>
          </div>`).join('')}
      </div>` : ''}
      ${built.length ? `<div class="var-built">${timeRows}${clipRow}</div>` : ''}
    </div>`;
  }

  /* 提炼版是不是「从原始稿里挑出来的」：每一段都能在原始稿里原样找到。
     是的话就在下面交代一句——用户要知道这份提炼版是「挑的」还是「改写的」，
     两者的可信程度不一样。 */
  function pickedFromRaw(item) {
    const d = String(item.distilled || '').trim();
    const raw = String(item.raw || '');
    if (!d || !raw.trim() || d === raw.trim()) return false;
    const blocks = splitBlocks(d);
    if (!blocks.length) return false;
    return blocks.every((b) => raw.indexOf(b.text) >= 0);
  }

  function distilledHTML(item, vars, values, readOnly, builtins) {
    const text = state.editing && state.draft ? state.draft.distilled : item.distilled;

    if (state.editing) {
      return `<textarea class="editor" id="d-editor" spellcheck="false" placeholder="写成你会搜的样子：这条是干什么用的、给谁用、什么时候用。">${esc(text || '')}</textarea>
        <div class="raw-note">${I.lock}<span>提炼稿可以随便改；原始稿永远不动，随时能退回。</span></div>`;
    }

    if (!text || !text.trim()) {
      /* 这一页没有正文可标，但「另一个页签里有 N 处」那句提示得放在这儿：
         粘贴即存的条目大多只有原始稿，搜到的词恰恰全在那边。 */
      const aiOn = aiReady();
      return `<div id="hit-bar-slot"></div>
      ${aiGroupsBridgeHTML(item)}
      <div class="noref">
        <div class="nr-head">${I.spark}<span>这条还没有提炼稿</span></div>
        <p>原始稿已经原样存好了。提炼稿是「以后真正会拿去用的那几句」——${aiOn ? 'AI 整理完会自己补上，也可以现在让它整理一次' : '自己写一段，或者切到「原始稿」页把要用的几句挑出来存成提炼稿'}。</p>
        <div class="acts">
          <button class="btn sm primary" data-act="edit" ${readOnly ? 'disabled' : ''}>${I.edit}<span>写提炼稿</span></button>
          ${aiOn ? `<button class="btn sm" data-act="ai-organize">${I.spark}<span>让 AI 整理这条</span></button>` : ''}
          <button class="link-btn" data-act="use-raw" ${readOnly ? 'disabled' : ''}>把原始稿当作提炼稿</button>
          ${item.needsReview ? `<button class="link-btn" data-act="clear-review" ${readOnly ? 'disabled' : ''}>标为已复核</button>` : ''}
        </div>
      </div>`;
    }

    const varPanel = varPanelHTML(item, vars, values, builtins);

    const diff = state.showDiff ? diffHTML(item) : '';
    const blocks = blocksFor(item, 'distilled');
    const prov = pickedFromRaw(item)
      ? `<div class="prov-note">${I.check}<span>这份提炼稿是从原始稿里原样挑出来的，没有改写。</span></div>` : '';

    return `${varPanel}
      <div id="hit-bar-slot"></div>
      ${aiGroupsBridgeHTML(item)}
      <div class="prose${blocks.length > 1 ? ' segs' : ''}" id="d-prose">${proseInnerHTML(item, values, 'distilled')}</div>
      ${segHintHTML(item, 'distilled')}
      ${prov}
      <div class="raw-note">${I.lock}
        <span>${readOnly ? '这条现在不能改，原始稿不会动。' : '提炼稿可以改，原始稿不会动。'}</span>
        <span class="rn-actions">
          <button class="link-btn" data-act="toggle-diff">${state.showDiff ? '收起差异' : '看看和原始稿差在哪'}</button>
          ${aiReady() ? `<button class="link-btn" data-act="ai-organize">让 AI 再整理一次</button>` : ''}
          ${readOnly ? '' : `<button class="link-btn" data-act="use-raw">用原始稿替换</button>`}
        </span>
      </div>
      ${diff}`;
  }

  function rawHTML(item) {
    const blocks = blocksFor(item, 'raw');
    /* 原始稿也按 Markdown 排版：长文（AI 给的方案）本来就是 Markdown，
       等宽字体只落得一个「看得出是原稿」，代价是长文读起来费劲。复制永远原样。 */
    return `
      <div id="hit-bar-slot"></div>
      ${aiGroupsHTML(item, 'raw')}
      <div class="prose${blocks.length > 1 ? ' segs' : ''}" id="d-prose">${proseInnerHTML(item, {}, 'raw')}</div>
      ${segHintHTML(item, 'raw')}
      <div class="raw-note">${I.lock}
        <span>原始稿原样保存，不可编辑。</span>
        <span class="rn-actions">
          ${aiReady() ? `<button class="link-btn" data-act="ai-organize">让 AI 再整理一次</button>` : ''}
        </span>
      </div>`;
  }

  function versionsHTML(item) {
    if (!state.versions) return `<div class="empty"><p>正在读取版本…</p></div>`;
    if (!state.versions.length) {
      return `<div class="empty" style="padding:36px 4px">
        <div class="ill">${I.history}</div>
        <h3>还没有历史版本</h3>
        <p>每次改动提炼稿，旧版本都会留在这里，可以随时看或者退回。</p>
      </div>`;
    }
    return `<div class="ver-list">
      ${state.versions.map((v, i) => `
        <div class="ver">
          <div class="v-info">
            <div class="v-time">${esc(v.time.replace('T', ' '))}</div>
            <div class="v-sub">${i === 0 ? '最近一次改动之前' : '更早的版本'}</div>
          </div>
          <button class="btn sm" data-act="view-version" data-i="${i}">${I.eye}<span>查看</span></button>
          <button class="btn sm" data-act="restore-version" data-i="${i}" ${V.readOnly ? 'disabled' : ''}>${I.undo}<span>退回这一版</span></button>
        </div>`).join('')}
    </div>`;
  }

  /* ───────── 差异 ─────────
     原来是把两边的第 i 行硬凑成一对：提炼稿只要换了行文方式，整段都会被划掉重写，
     根本看不出改了哪儿。现在先按行求最长公共子序列（两边都有的行原样留着当上下文），
     再把相邻的「原文删掉 / 提炼新增」配成一对，在行内标出真正变了的词。 */
  function diffLines(text) {
    const out = String(text || '').split(/\r?\n/);
    /* 结尾的空行只是换行符，不是内容：空字符串按「没有行」算，否则会凭空多出一条空行去配对 */
    while (out.length && !out[out.length - 1].trim()) out.pop();
    return out;
  }

  function diffOps(a, b) {
    /* a = 提炼稿的行，b = 原始稿的行。返回 [{ t: 'ctx' | 'del' | 'add', x }]：
       ctx 两边都有；del 只在原文里有（提炼稿去掉了）；add 只在提炼稿里有（新写的）。 */
    let s = 0;
    while (s < a.length && s < b.length && a[s] === b[s]) s++;
    let ea = a.length - 1, eb = b.length - 1;
    while (ea >= s && eb >= s && a[ea] === b[eb]) { ea--; eb--; }
    const mid = lcsOps(a.slice(s, ea + 1), b.slice(s, eb + 1));
    const coarse = !!(mid[0] && mid[0].coarse);
    const out = a.slice(0, s).map((x) => ({ t: 'ctx', x }));
    /* 一段改动里先列原文、再列提炼：读起来是「原来是这样 → 现在是这样」 */
    let i = 0;
    while (i < mid.length) {
      if (mid[i].t === 'ctx') { out.push(mid[i]); i++; continue; }
      const dels = [], adds = [];
      while (i < mid.length && mid[i].t !== 'ctx') { (mid[i].t === 'del' ? dels : adds).push(mid[i]); i++; }
      out.push(...dels, ...adds);
    }
    const all = out.concat(a.slice(ea + 1).map((x) => ({ t: 'ctx', x })));
    if (coarse) all.forEach((o) => { o.coarse = true; });
    return all;
  }

  function lcsOps(A, B) {
    const n = A.length, m = B.length;
    if (!n) return B.map((x) => ({ t: 'del', x }));
    if (!m) return A.map((x) => ({ t: 'add', x }));
    /* 两边都巨长就别硬算（几千万个格子会卡住）：整段如实标成「删了又重写」，粗但不会骗人。
       coarse 是给渲染看的——这一路不做行内配对，免得把两段毫不相干的文字配成一对。 */
    if (n * m > 2500000) {
      return B.map((x) => ({ t: 'del', x, coarse: true })).concat(A.map((x) => ({ t: 'add', x, coarse: true })));
    }
    const w = m + 1;
    const dp = new Int32Array((n + 1) * w);
    for (let i = n - 1; i >= 0; i--) {
      for (let j = m - 1; j >= 0; j--) {
        dp[i * w + j] = A[i] === B[j]
          ? dp[(i + 1) * w + j + 1] + 1
          : Math.max(dp[(i + 1) * w + j], dp[i * w + j + 1]);
      }
    }
    const out = [];
    let i = 0, j = 0;
    while (i < n && j < m) {
      if (A[i] === B[j]) { out.push({ t: 'ctx', x: A[i] }); i++; j++; }
      else if (dp[(i + 1) * w + j] >= dp[i * w + j + 1]) { out.push({ t: 'add', x: A[i] }); i++; }
      else { out.push({ t: 'del', x: B[j] }); j++; }
    }
    while (i < n) out.push({ t: 'add', x: A[i++] });
    while (j < m) out.push({ t: 'del', x: B[j++] });
    return out;
  }

  /* 行内差异：汉字按字、英文按词、标点和空白各自成段，再求一次最长公共子序列。
     夹在两段改动之间的一两个 token 多半是「的」「，」这种巧合，不算「没改」，
     并进改动里——不然满屏都是零碎的绿点红点。 */
  function tokenize(s) {
    return String(s).match(/[\u3400-\u9fff]|[A-Za-z0-9_]+|\s+|[^\sA-Za-z0-9_\u3400-\u9fff]/g) || [];
  }
  function diffTokens(x, y) {
    const tx = tokenize(x), ty = tokenize(y);
    if (tx.length * ty.length > 90000) return [null, null];   // 太长就不标行内，只标整行
    const n = tx.length, m = ty.length, w = m + 1;
    const dp = new Int32Array((n + 1) * w);
    for (let i = n - 1; i >= 0; i--) {
      for (let j = m - 1; j >= 0; j--) {
        dp[i * w + j] = tx[i] === ty[j]
          ? dp[(i + 1) * w + j + 1] + 1
          : Math.max(dp[(i + 1) * w + j], dp[i * w + j + 1]);
      }
    }
    const sx = [], sy = [];
    const put = (arr, s, same) => {
      const last = arr[arr.length - 1];
      if (last && last.same === same) { last.s += s; last.n += 1; } else arr.push({ s, same, n: 1 });
    };
    let i = 0, j = 0;
    while (i < n && j < m) {
      if (tx[i] === ty[j]) { put(sx, tx[i], true); put(sy, ty[j], true); i++; j++; }
      else if (dp[(i + 1) * w + j] >= dp[i * w + j + 1]) { put(sx, tx[i], false); i++; }
      else { put(sy, ty[j], false); j++; }
    }
    while (i < n) put(sx, tx[i++], false);
    while (j < m) put(sy, ty[j++], false);
    return [tidySegs(sx), tidySegs(sy)];
  }
  function tidySegs(segs) {
    for (let i = 1; i < segs.length - 1; i++) {
      if (segs[i].same && segs[i].n <= 2) segs[i].same = false;
    }
    const out = [];
    for (const s of segs) {
      const last = out[out.length - 1];
      if (last && last.same === s.same) last.s += s.s; else out.push({ s: s.s, same: s.same });
    }
    return out;
  }

  function diffRow(cls, tag, text, segs) {
    const empty = !String(text).trim();
    const body = segs
      ? segs.map((s) => (s.same ? esc(s.s) : `<mark class="${cls === 'del' ? 'd-x' : 'd-n'}">${esc(s.s)}</mark>`)).join('')
      : (empty ? '&nbsp;' : esc(text));
    /* 空行不挂标签：一串「提炼 提炼 提炼」夹着空行，只是噪音；
       留一个不换行的空格，是为了让它还占一行的高度——正文里的空行是结构，不该被压扁。
       整行删掉才划掉整行：划线挂在正文上，别把前面的「原文」标签也一起划了 */
    return `<span class="${cls}${segs ? '' : ' whole'}${empty ? ' blank' : ''}">${empty ? '' : `<b class="d-tag">${tag}</b>`}<span class="d-text">${body}</span></span>`;
  }

  const DIFF_RUN_CAP = 40;   // 同一处改动最多各列这么多行；再多就只给一句「还有 N 行」
  const DIFF_CAP = 400;      // 整个差异区最多这么多行

  function diffHTML(item) {
    const ops = diffOps(diffLines(item.distilled), diffLines(item.raw));
    const coarse = !!(ops[0] && ops[0].coarse);
    const blank = (s) => !String(s).trim();
    const rows = [];
    let changed = 0;
    let i = 0;
    while (i < ops.length) {
      if (ops[i].t === 'ctx') { rows.push(`<span class="ctx">${esc(ops[i].x)}</span>`); i++; continue; }
      const dels = [], adds = [];
      while (i < ops.length && ops[i].t !== 'ctx') { (ops[i].t === 'del' ? dels : adds).push(ops[i].x); i++; }
      changed += dels.length + adds.length;
      const shownDels = dels.slice(0, DIFF_RUN_CAP), shownAdds = adds.slice(0, DIFF_RUN_CAP);
      /* 同一处改动里，第 k 行原文配第 k 行提炼，在行内标出真正变了的词。
         空行不配对：拿空行去配一段正文，标出来的东西毫无意义。 */
      const segs = [];
      if (!coarse) {
        const pair = Math.min(shownDels.length, shownAdds.length);
        for (let k = 0; k < pair; k++) {
          segs.push(blank(shownDels[k]) || blank(shownAdds[k]) ? [null, null] : diffTokens(shownDels[k], shownAdds[k]));
        }
      }
      shownDels.forEach((line, k) => rows.push(diffRow('del', '原文', line, segs[k] ? segs[k][0] : null)));
      shownAdds.forEach((line, k) => rows.push(diffRow('add', '提炼', line, segs[k] ? segs[k][1] : null)));
      const hidden = dels.length - shownDels.length + adds.length - shownAdds.length;
      if (hidden) rows.push(`<span class="ctx">… 这一处还有 ${hidden} 行没显示</span>`);
    }
    const more = rows.length > DIFF_CAP ? `<span class="ctx">… 还有 ${rows.length - DIFF_CAP} 行没显示</span>` : '';
    const head = changed
      ? `<div class="diff-head"><b>改动了 ${changed} 行</b><span class="d-legend">红底行：原文里有、提炼稿去掉了；绿底行：提炼稿新写的；深色块：行内真正变了的词（划掉的是删，加粗的是增）。</span></div>`
      : `<div class="diff-head"><b>两者完全一致</b></div>`;
    return `<div class="diff">
      ${head}
      <div class="diff-body">${changed ? rows.slice(0, DIFF_CAP).join('') + more : ''}</div>
    </div>`;
  }

  function bindEditor(item) {
    const titleEl = $('#d-title');
    const editor = $('#d-editor');
    if (titleEl) {
      titleEl.addEventListener('input', () => {
        if (state.draft) { state.draft.title = titleEl.textContent.trim(); state.dirty = true; }
      });
      titleEl.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); editor && editor.focus(); }
      });
    }
    if (editor) {
      editor.addEventListener('input', () => {
        if (state.draft) { state.draft.distilled = editor.value; state.dirty = true; }
        paintTagSugg($('#d-tag-sugg'), $('#d-tags'), editor.value + '\n' + (item.raw || ''));
      });
    }

    const sum = $('#d-summary');
    if (sum) {
      sum.addEventListener('input', () => {
        if (!state.draft) return;
        state.draft.summary = sum.value.trim();
        state.dirty = true;
      });
    }

    const col = $('#d-collection');
    const colHint = $('#d-col-hint');
    if (col) {
      col.addEventListener('input', () => {
        if (!state.draft) return;
        state.draft.collection = col.value.trim();
        state.dirty = true;
        paintColHint(col, colHint);
      });
      paintColHint(col, colHint);
    }

    const tags = $('#d-tags');
    if (tags) {
      const repaint = () => {
        if (!state.draft) return;
        state.draft.tags = parseTags(tags.value);
        state.dirty = true;
        paintTagSugg($('#d-tag-sugg'), tags, (editor ? editor.value : '') + '\n' + (item.raw || ''));
      };
      tags.addEventListener('input', repaint);
      paintTagSugg($('#d-tag-sugg'), tags, (editor ? editor.value : '') + '\n' + (item.raw || ''));
    }
  }

  function bindVarInputs(item) {
    document.querySelectorAll('[data-var]').forEach((el) => {
      const resize = () => { el.style.height = 'auto'; el.style.height = Math.min(el.scrollHeight, 180) + 'px'; };
      resize();
      el.addEventListener('input', () => {
        const name = el.dataset.var;
        const values = state.varValues[item.id] || (state.varValues[item.id] = {});
        values[name] = el.value;
        resize();
        /* 只重画正文：变量一填，正文里的占位符立刻变成填好的样子，
           复制之前就能看见「我到底会拿到什么」。内置变量的当前值也一并带上。 */
        const prose = $('#d-prose');
        if (prose) prose.innerHTML = proseInnerHTML(item, valuesFor(item), 'distilled');
        applyHits(false);
      });
    });
  }

  /* ───────── 浮层 ───────── */
  function openOverlay(o) {
    /* 记住是从哪儿打开的：弹层是整个换掉的，关掉的那一下焦点会掉回 body，
       键盘用户得从头 Tab 一遍。关的时候还回去（已经在弹层里再开一层的不覆盖）。 */
    if (!state.overlay) {
      const a = document.activeElement;
      state.overlayReturn = a && a !== document.body ? focusSig(a) : null;
    }
    state.overlay = o;
    renderOverlay();
  }
  function closeOverlay() {
    const had = !!state.overlay;
    const sig = state.overlayReturn;
    state.overlayReturn = null;
    state.overlay = null;
    renderOverlay();
    /* 焦点要是已经落在别处（比如关完立刻进了编辑框），restoreFocus 自己会让路。 */
    if (had) restoreFocus(sig);
  }

  function renderOverlay() {
    const slot = $('#overlay-slot');
    if (!state.overlay) { slot.innerHTML = ''; slot.dataset.type = ''; return; }
    const o = state.overlay;
    /* 同一个浮层里点一下按钮就要重画的话，.overlay / .modal 的入场动画会重放一遍：
       整页闪一下、滚动条跳回顶上、焦点掉出输入框、刚敲的字也被冲掉。
       所以重画前先记下滚动位置、焦点和设置页那几个输入框的内容，重画后原样放回去，
       并且给浮层打个 still 标记——入场动画只在该出现的时候出现。 */
    const same = !!slot.firstElementChild && slot.dataset.type === o.type;
    const body = slot.querySelector('.m-body');
    const top = same && body ? body.scrollTop : 0;
    const act = document.activeElement;
    const inSlot = !!(same && act && slot.contains(act));
    const keepId = inSlot && act.id ? act.id : null;
    const keepSig = inSlot && !keepId ? focusSig(act) : null;
    const keepSel = inSlot && typeof act.selectionStart === 'number' ? [act.selectionStart, act.selectionEnd] : null;
    const typed = same ? ['ai-base', 'ai-model', 'ai-key'].map((id) => { const el = document.getElementById(id); return el ? el.value : null; }) : null;
    const remember = same && document.getElementById('ai-remember') ? document.getElementById('ai-remember').checked : null;

    slot.dataset.type = o.type;
    if (o.type === 'new') slot.innerHTML = newModalHTML(o);
    else if (o.type === 'settings') slot.innerHTML = settingsHTML(o);
    else if (o.type === 'notes') slot.innerHTML = notesHTML(o);
    else if (o.type === 'tags') slot.innerHTML = tagModalHTML();
    else if (o.type === 'bulk-move') slot.innerHTML = bulkMoveHTML();
    else if (o.type === 'bulk-tag') slot.innerHTML = bulkTagHTML();
    else if (o.type === 'confirm') slot.innerHTML = confirmHTML(o);
    else if (o.type === 'vault-lost') slot.innerHTML = vaultLostHTML(o);
    else if (o.type === 'version') slot.innerHTML = versionModalHTML(o);
    else if (o.type === 'ctx-save') slot.innerHTML = ctxSaveHTML(o);

    if (o.type === 'new') bindNewModal();
    if (o.type === 'settings') bindSettings();
    if (o.type === 'tags') bindTagManager();
    if (o.type === 'bulk-move' || o.type === 'bulk-tag') bindBulkModal();
    if (o.type === 'ctx-save') bindCtxSave();
    if (o.type === 'notes') { const i = $('#note-input'); if (i) i.focus(); }
    if (o.type === 'vault-lost') { /* 静态 */ }

    if (!same) return;
    const ov = slot.firstElementChild;
    if (ov) ov.classList.add('still');
    const nb = slot.querySelector('.m-body');
    if (nb) nb.scrollTop = top;
    if (typed) {
      ['ai-base', 'ai-model', 'ai-key'].forEach((id, i) => {
        const el = document.getElementById(id);
        if (el && typed[i] !== null) el.value = typed[i];
      });
      const rem = document.getElementById('ai-remember');
      if (rem && remember !== null) rem.checked = remember;
      /* 地址被放回原样，「内容会发到哪去」那句提示也得跟着回到原样 */
      const base = document.getElementById('ai-base');
      if (base) base.dispatchEvent(new Event('input', { bubbles: true }));
    }
    if (keepId) {
      const n = document.getElementById(keepId);
      if (n && typeof n.focus === 'function') {
        n.focus({ preventScroll: true });
        if (keepSel && typeof n.setSelectionRange === 'function') {
          try { n.setSelectionRange(keepSel[0], keepSel[1]); } catch (e) { /* 密码框之类不支持就算了 */ }
        }
      }
    } else if (keepSig) restoreFocus(keepSig);
  }

  /* 设置页里跟输入有关的几件事：
     - 地址一改，「内容会发到哪去」这句提示要立刻跟着变，别等保存之后才说
     - 地址和密钥框里按回车 = 保存（模型框有下拉候选，回车留给选候选） */
  function bindSettings() {
    const base = $('#ai-base');
    const where = $('#ai-where');
    if (base && where) {
      const paint = () => {
        const kind = SY.AI.where(base.value);
        where.className = 'field-hint' + (kind === 'local' ? '' : ' warn');
        where.textContent = aiWhereText(kind);
      };
      base.addEventListener('input', paint);
      paint();
    }
    const saveOnEnter = (id) => {
      const el = $(id);
      if (!el) return;
      el.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        saveAiSettings().then(() => { paintAiSettings(); toast('设置已保存'); });
      });
    };
    saveOnEnter('#ai-base');
    saveOnEnter('#ai-key');
  }

  /* ───────── 存：标签与集合的小帮手 ───────── */
  function parseTags(str) {
    const out = [];
    for (const t of String(str || '').split(/[\s,，、]+/)) {
      const v = t.replace(/^#/, '').trim();
      if (!v || out.includes(v)) continue;
      out.push(v);
      if (out.length >= 8) break;
    }
    return out;
  }

  /* 标签名要经得起「存回去再读出来」：parseTags 按空白 / 逗号 / 顿号切分，
     所以名字里不能有这些；筛选走 tag:名字 的写法，带冒号也会认错。
     这一关放在改名和批量加标签的入口，别等落盘之后再发现名字散了。 */
  function normalizeTagName(raw) {
    const name = String(raw || '').replace(/^#+/, '').trim();
    if (!name) return { ok: false, reason: '名字不能为空' };
    if (/[\s,，、]/.test(name)) return { ok: false, reason: '标签里不能有空格或逗号——存回去会被拆成好几个' };
    if (/[:：]/.test(name)) return { ok: false, reason: '标签里不能有冒号——筛选写的是 tag:名字，会认错' };
    if (/[\u0000-\u001f]/.test(name)) return { ok: false, reason: '标签里有看不见的控制字符，用不了' };
    if (name.length > 24) return { ok: false, reason: '标签太长了（最多 24 个字）' };
    return { ok: true, name };
  }

  /* 一条里把 from 换成 to（或去掉 from），返回新的数组；这条没有 from 就返回 null。
     保持原来的顺序；to 已经在了就只把 from 去掉，不重复。 */
  function tagRewrite(tags, from, to, mode) {
    const list = Array.isArray(tags) ? tags : [];
    if (!list.includes(from)) return null;
    if (mode === 'remove') return list.filter((t) => t !== from);
    const out = [];
    let changed = false;
    for (const t of list) {
      if (t !== from) { if (!out.includes(t)) out.push(t); continue; }
      changed = true;
      if (to && !out.includes(to)) out.push(to);
    }
    return changed ? out : null;
  }

  /* 计划：哪些条目要改成什么。只动含 from 的条目，没含的一条都不碰。 */
  function tagPlan(items, from, to, mode) {
    const plan = [];
    for (const it of items || []) {
      const after = tagRewrite(it.tags, from, to, mode);
      if (after) plan.push({ id: it.id, before: (it.tags || []).slice(), after });
    }
    return plan;
  }

  /* 批量加标签：已有的不重复加；满了上限就不加，如实记下跳过了几个。 */
  function addTagsTo(tags, add, cap) {
    const out = (Array.isArray(tags) ? tags : []).slice();
    const limit = cap || 8;
    let added = 0;
    let skipped = 0;
    for (const t of add || []) {
      if (out.includes(t)) continue;
      if (out.length >= limit) { skipped += 1; continue; }
      out.push(t);
      added += 1;
    }
    return { tags: out, added, skipped, changed: added > 0 };
  }

  /* Shift 区间：在有序的 id 列表里，从锚点到目标之间的那一段（含两头）。
     锚点不在列表里（被搜掉了）就只返回目标这一个。 */
  function rangeIds(ids, anchorId, targetId) {
    const list = ids || [];
    const to = list.indexOf(targetId);
    if (to < 0) return [];
    const from = anchorId == null ? -1 : list.indexOf(anchorId);
    if (from < 0) return [targetId];
    return list.slice(Math.min(from, to), Math.max(from, to) + 1);
  }

  /* 集合名直接就是 items/ 下的文件夹名，所以这里把「你敲的」和「实际会变成的」对齐了再说：
     非法字符、.. 越级、保留设备名会被规范化；/ 和 \ 不是非法字符，而是层级——
     「科研/论文」会建出 items/科研/论文，这一点必须说破，不然用户以为只是名字里带个斜杠。 */
  function paintColHint(input, hint) {
    if (!input || !hint) return;
    const typed = input.value.trim();
    if (!typed) {
      /* 留空是常态（自动补没把握时就不填），别把它说成「用不了」。 */
      hint.hidden = false;
      hint.textContent = '留空就归到「未分类」，以后随时能改';
      return;
    }
    const safe = SY.util.safeCollection(typed);
    if (!safe) {
      hint.hidden = false;
      hint.textContent = '这个集合名用不了，保存后会归到「未分类」';
      return;
    }
    const nested = safe.indexOf('/') >= 0;
    if (safe === typed && !nested) { hint.hidden = true; hint.textContent = ''; return; }
    const parts = [];
    if (safe !== typed) parts.push(`会存成「${safe}」——文件夹名不能有 : * ? " < > | ，也不能用 .. 越级`);
    if (nested) parts.push(`按 / 分层，会建子文件夹 items/${safe}`);
    hint.hidden = false;
    hint.textContent = parts.join('；');
  }

  /* 常用标签直接点：存的时候不用回忆「我上次管这个叫什么」。
     正文里出现过的词排前面并标出来——那多半就是这条该打的标签。 */
  function paintTagSugg(slot, tagsInput, bodyText) {
    if (!slot || !tagsInput) return;
    const typed = parseTags(tagsInput.value);
    const body = String(bodyText || '').toLowerCase();
    const rows = tagCounts().slice(0, 12).map(([t, n]) => ({
      t, n, on: typed.includes(t), hit: !!body && body.includes(t.toLowerCase()),
    }));
    rows.sort((a, b) => (b.on - a.on) || (b.hit - a.hit) || (b.n - a.n));
    if (!rows.length) { slot.innerHTML = ''; return; }
    slot.innerHTML = `<span class="ts-label">常用</span>` + rows.map((r) =>
      `<button type="button" class="tag-pill${r.on ? ' active' : ''}${r.hit ? ' hit' : ''}" data-tag="${esc(r.t)}" title="${r.on ? '已选，点一下去掉' : '加进标签'}${r.hit ? ' · 内容里出现了这个词' : ''}">${esc(r.t)}</button>`).join('');
    slot.querySelectorAll('[data-tag]').forEach((b) => {
      b.onclick = () => {
        const cur = parseTags(tagsInput.value);
        const at = cur.indexOf(b.dataset.tag);
        if (at >= 0) cur.splice(at, 1);
        else if (cur.length < 8) cur.push(b.dataset.tag);
        tagsInput.value = cur.join(' ');
        tagsInput.dispatchEvent(new Event('input', { bubbles: true }));
      };
    });
  }

  /* 存一条：只有一个框。
     标题、标签、集合、类型一律不问你——先原样存好，本地规则补个大概，AI 在后台补剩下的。
     存的时候让你选标签，就是把「整理」这件事推回给你，那正是这个应用要替你扛的活。 */
  function newModalHTML(o) {
    /* 只读时这个弹窗唯一的用处是「东西别丢」：存不进去，但内容还在框里，能先复制走。
       没有这句话的话，用户只会看到一个灰掉的「存进去」，不知道自己该干嘛。 */
    const roHint = V.readOnly ? `<div class="block-hint warn">${I.lock}<span>库现在是只读的，存不进去。内容还留在框里，先复制走；关掉这个窗口，在顶上的横幅里换一个可写的文件夹，再粘一次就行。</span></div>` : '';
    const roCopy = V.readOnly ? `<button class="btn" data-act="copy-new">${I.copy}<span>复制内容</span></button>` : '';
    const aiOn = aiReady();
    const hint = V.readOnly ? '' : `<div class="block-hint">${I.spark}<span>粘进来就行，标题、标签、集合都不用填。${aiOn
      ? '存好之后 AI 会在后台把标题、摘要、标签、提炼稿和分组补上。'
      : `存好之后${appName()}会按本地规则补个大概；想要 AI 在后台整理，去设置里连一个模型。`}</span></div>`;

    return `<div class="overlay" data-act="overlay-bg">
      <div class="modal" role="dialog" aria-label="存一条">
        <div class="m-head"><h3>存一条</h3><span class="spacer"></span>
          <button class="icon-btn" data-act="close-overlay" aria-label="关闭">${I.x}</button></div>
        <div class="m-body">
          ${roHint}
          ${hint}
          <div class="field">
            <label for="new-raw">内容<span class="sub">${V.readOnly ? '还在框里，一个字没改' : '原样保存，不会被改写'}</span></label>
            <textarea class="textarea" id="new-raw" placeholder="把提示词、对话片段、想到的句子粘进来…">${esc(o.raw || '')}</textarea>
            <div class="field-hint" id="raw-hint" hidden></div>
          </div>
          ${o.distilled ? `<details class="opt" open>
            <summary>已经写好了提炼稿（可选）</summary>
            <div class="field">
              <label for="new-distilled">提炼稿<span class="sub">${V.readOnly ? '一起复制走' : '以后真正会拿去用的那几句'}</span></label>
              <textarea class="textarea compact" id="new-distilled">${esc(o.distilled)}</textarea>
            </div>
          </details>` : ''}
          <div id="secret-slot"></div>
        </div>
        <div class="m-foot">
          <span class="note">${V.readOnly ? '' : '存进去之后随时能改。'}</span>
          <span class="spacer"></span>
          ${roCopy}
          <button class="btn" data-act="close-overlay">取消</button>
          <button class="btn primary" data-act="save-new" ${V.readOnly ? 'disabled' : ''}>${I.check}<span>存进去</span></button>
        </div>
      </div></div>`;
  }

  const SECRET_RULES = [
    { name: 'OpenAI 密钥', re: /\bsk-[A-Za-z0-9_-]{16,}\b/g },
    { name: 'AWS 密钥', re: /\bAKIA[0-9A-Z]{16}\b/g },
    { name: 'GitHub 令牌', re: /\bgh[pousr]_[A-Za-z0-9]{20,}\b/g },
    { name: 'Slack 令牌', re: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/g },
    { name: '邮箱', re: /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g },
    { name: '手机号', re: /(?:^|[^\d])1[3-9]\d{9}(?:[^\d]|$)/g },
    { name: '身份证号', re: /(?:^|[^\d])\d{17}[\dXx](?:[^\d]|$)/g },
  ];
  function detectSecrets(text) {
    const hits = [];
    for (const r of SECRET_RULES) {
      const m = text.match(r.re);
      if (m && m.length) hits.push({ name: r.name, count: m.length, sample: m[0].trim().slice(0, 24) });
    }
    return hits;
  }
  function maskSecrets(text) {
    let out = text;
    for (const r of SECRET_RULES) out = out.replace(r.re, (m) => {
      const t = m.trim();
      if (t.length <= 6) return '***';
      return t.slice(0, 3) + '***' + t.slice(-2);
    });
    return out;
  }

  function bindNewModal() {
    const raw = $('#new-raw');
    if (!raw) return;
    raw.focus();
    const slot = $('#secret-slot');
    let acked = false;

    /* 粘贴框随内容长高，上限 60vh：粘一篇长文进三行高的小框，存之前根本看不出自己粘了什么。
       到了上限就交给框自己的滚动条——再高，下面的「存进去」就被挤出屏幕了。 */
    const rawHint = $('#raw-hint');
    const growRaw = () => {
      raw.style.height = 'auto';
      const max = Math.round(window.innerHeight * 0.6);
      raw.style.height = Math.min(raw.scrollHeight + 2, max) + 'px';
      if (!rawHint) return;
      const n = charsOf(raw.value);
      if (n <= RAW_HINT_AT) { rawHint.hidden = true; rawHint.textContent = ''; return; }
      rawHint.hidden = false;
      rawHint.textContent = `这篇很长（${fmtCount(n)} 字），会原样存进去。存好之后详情里可以按目录跳着看，也可以只挑某几段复制。`
        + (n > RENDER_CAP ? '它超过了 5 万字：详情会先显示前面一部分，点「继续显示后面 N 段」再看全；复制永远是整篇。' : '');
    };
    raw.addEventListener('input', growRaw);
    growRaw();

    /* 弹窗打开时内容往往已经在了（主界面 Ctrl+V 进来的），没有 input 事件。
       所以开场也要查一次——不然「粘进来 → 直接点存进去」这条最常用的路根本不会触发检测，
       密钥就这么落盘了。 */
    const paintSecrets = () => {
      if (acked) return;
      const hits = detectSecrets(raw.value);
      if (!hits.length) { slot.innerHTML = ''; return; }
      /* 只读时什么都不会落盘，但内容多半会被复制到别处去——照样提醒，只是别说「再存」。 */
      const lead = V.readOnly ? '检测到疑似敏感信息。库是只读的，不会存盘；复制出去之前可以先打码：' : '检测到疑似敏感信息，先处理一下再存：';
      const tail = V.readOnly ? '' : '<span class="s-hint">处理完再点右下角「存进去」</span>';
      slot.innerHTML = `<div class="secret-alert">${I.alert}
        <div class="s-body">
          <div>${lead}</div>
          <ul class="s-list">${hits.map((h) => `<li>${esc(h.name)} × ${h.count}（例：${esc(h.sample)}…）</li>`).join('')}</ul>
          <div class="s-actions">
            <button class="btn sm primary" data-act="mask-secrets">打码</button>
            <button class="btn sm" data-act="keep-secrets">保留原样</button>
            ${tail}
          </div>
        </div></div>`;
      slot.querySelector('[data-act="mask-secrets"]').onclick = () => {
        raw.value = maskSecrets(raw.value);
        acked = true;
        slot.innerHTML = '';
        toast(V.readOnly ? '已打码' : '已打码，确认后点「存进去」');
      };
      slot.querySelector('[data-act="keep-secrets"]').onclick = () => {
        acked = true;
        slot.innerHTML = '';
        toast(V.readOnly ? '好，原样保留' : '好，原样保留，点「存进去」保存');
      };
    };
    raw.addEventListener('input', paintSecrets);
    paintSecrets();
  }

  /* 自动整理的设置块。地址这一栏必须说清楚内容会发到哪去——
     本机 / 局域网 / 外网，三种情况的话不一样，不能含糊。 */
  function aiWhereText(kind, base) {
    return kind === 'local'
      ? '本机服务：整理的内容不出这台电脑。'
      : kind === 'lan'
        ? '局域网服务：内容会发到同一网络下的那台机器。'
        : `外部服务：整理时内容会发到 ${aiHost(base)}。`;
  }

  /* 常用地址：点一下填好，省得去翻各家文档。带 remote 的是要出这台电脑的，
     界面上用橙点标出来——选它们之前，用户该知道内容会离开本机。 */
  const AI_PRESETS = [
    { name: '本机 Ollama', base: 'http://127.0.0.1:11434/v1' },
    { name: 'LM Studio', base: 'http://127.0.0.1:1234/v1' },
    { name: 'DeepSeek', base: 'https://api.deepseek.com/v1' },
    { name: '通义千问', base: 'https://dashscope.aliyuncs.com/compatible-mode/v1' },
    { name: 'Kimi', base: 'https://api.moonshot.cn/v1' },
    { name: '智谱 GLM', base: 'https://open.bigmodel.cn/api/paas/v4' },
    { name: 'OpenAI', base: 'https://api.openai.com/v1' },
  ];

  function aiHost(url) {
    try { return new URL(SY.AI.normalizeBase(url)).host; } catch (e) { return String(url || ''); }
  }

  /* 状态行、模型胶囊、页脚说明各自能单独重画。
     测试连接、保存、开关以前都是把整个设置页重画一遍——浮层的入场动画会跟着重放，
     页面闪一下，滚动条跳回顶上，框里刚敲的字也没了。现在改成就地改这几块。 */
  function aiStateHTML() {
    const a = aiCfg();
    const on = a.enabled;
    const ready = aiReady();
    return ready
      ? `${I.check}<span>已接好：<b>${esc(a.model)}</b>${on ? '' : '（后台整理已关闭）'}</span>`
      : on
        ? `${I.spark}<span>还没接好：填地址，点「测试连接」，选一个模型，点「保存」。</span>`
        : `${I.spark}<span>后台整理已关闭：条目只按本地规则整理，不发任何请求。</span>`;
  }

  function aiModelsHTML() {
    const a = aiCfg();
    const models = state.aiModels || [];
    const shown = models.slice(0, 40);
    if (!shown.length) return '<div class="field-hint">点「测试连接」把这个服务上的模型列出来，之后点一下就选好。</div>';
    return `<div class="ai-models" role="group" aria-label="这个服务上的模型">
            <span class="p-label">选一个</span>
            ${shown.map((m) => `<button class="ai-model${m === a.model ? ' on' : ''}" data-act="ai-pick-model" data-model="${esc(m)}" aria-pressed="${m === a.model}">${esc(m)}</button>`).join('')}
            ${models.length > shown.length ? `<span class="p-label">还有 ${models.length - shown.length} 个，直接在框里输入</span>` : ''}
          </div>`;
  }

  function aiFootText() {
    const a = aiCfg();
    return a.enabled && a.model && SY.AI.where(a.baseUrl) !== 'local'
      ? `后台整理已开启：存进去的内容会发到 ${aiHost(a.baseUrl)}`
      : `${appName()} v0.1.0 · 数据全部在你自己的电脑上`;
  }

  function aiSettingsHTML() {
    const a = aiCfg();
    const kind = SY.AI.where(a.baseUrl);
    const on = a.enabled;
    const ready = aiReady();
    return `
      <div class="set-row">
        <div class="s-info">
          <h4>接入 AI · 后台自动整理</h4>
          <p>存进去之后，模型在后台把标题、摘要、标签补好；原始稿一个字不动。</p>
        </div>
        <div class="s-act seg" role="group" aria-label="后台整理">
          <button class="btn sm${on ? ' on' : ''}" data-act="ai-enable" data-on="1" aria-pressed="${on}">开启</button>
          <button class="btn sm${on ? '' : ' on'}" data-act="ai-enable" data-on="0" aria-pressed="${!on}">关闭</button>
        </div>
      </div>
      <div class="ai-box">
        <div class="ai-state${ready ? ' ok' : ''}" id="ai-state">${aiStateHTML()}</div>
        <div class="field">
          <label for="ai-base">接口地址</label>
          <input class="input" id="ai-base" value="${esc(a.baseUrl)}" spellcheck="false" placeholder="${SY.AI.DEFAULT_BASE}">
          <div class="ai-presets" role="group" aria-label="常用接口地址">
            <span class="p-label">常用</span>
            ${AI_PRESETS.map((p) => `<button class="ai-preset" data-act="ai-preset" data-base="${esc(p.base)}">${esc(p.name)}</button>`).join('')}
          </div>
          <div class="field-hint${kind === 'local' ? '' : ' warn'}" id="ai-where">${aiWhereText(kind, a.baseUrl)}</div>
        </div>
        <div class="field">
          <label for="ai-model">模型</label>
          <input class="input" id="ai-model" value="${esc(a.model)}" spellcheck="false" placeholder="点「测试连接」列出来，也可以直接输入">
          <div id="ai-models-slot">${aiModelsHTML()}</div>
        </div>
        <div class="field">
          <div class="lbl-row">
            <label for="ai-key">密钥</label>
            <label class="check"><input type="checkbox" id="ai-remember" ${a.rememberKey ? 'checked' : ''}><span>记住密钥<span class="sub">不写进库文件夹</span></span></label>
          </div>
          <input class="input" id="ai-key" type="password" value="${esc(a.apiKey)}" spellcheck="false" autocomplete="off" placeholder="${kind === 'local' ? '本机模型不用填' : 'sk-…'}">
        </div>
        <div class="ai-actions">
          <button class="btn sm primary" data-act="ai-save">保存</button>
          <button class="btn sm" data-act="ai-test">${I.spark}<span>测试连接</span></button>
          <span class="ai-status" id="ai-status">${esc(state.aiStatus || '')}</span>
          <button class="link-btn" data-act="ai-requeue" id="ai-requeue" ${a.model ? '' : 'hidden'}>没整理过的重排一遍</button>
        </div>
      </div>`;
  }

  /* 就地改：只动那一小块，不重画浮层 */
  function syncAiStatus() { const el = $('#ai-status'); if (el) el.textContent = state.aiStatus || ''; }
  function setAiStatus(text) { state.aiStatus = text || ''; syncAiStatus(); }
  function paintAiState() {
    const el = $('#ai-state');
    if (!el) return;
    el.className = 'ai-state' + (aiReady() ? ' ok' : '');
    el.innerHTML = aiStateHTML();
  }
  function paintAiModels() { const el = $('#ai-models-slot'); if (el) el.innerHTML = aiModelsHTML(); }
  function paintAiRequeue() { const el = $('#ai-requeue'); if (el) el.hidden = !aiCfg().model; }
  function paintAiFoot() {
    const el = document.querySelector('#overlay-slot .m-foot .note');
    if (el) el.textContent = aiFootText();
  }
  function paintAiSettings() { syncAiStatus(); paintAiState(); paintAiModels(); paintAiRequeue(); paintAiFoot(); }

  function settingsHTML(o) {
    const st = V.stats || {};
    const total = V.items.length;
    const review = V.items.filter((i) => i.needsReview).length;
    const noRes = st.searches ? Math.round((st.noResult / st.searches) * 100) : 0;
    const topNoResult = Object.entries(st.noResultTerms || {}).sort((a, b) => b[1] - a[1]).slice(0, 8);
    const used = V.items.reduce((s, i) => s + (i.useCount || 0), 0);
    const caps = st.captures || {};
    const theme = V.config.theme || 'system';
    const docsMode = V.config.vaultMode === 'docs';
    const seg = (v, label) => `<button class="btn sm${theme === v ? ' on' : ''}" data-act="set-theme" data-theme="${v}" aria-pressed="${theme === v}">${label}</button>`;
    const cur = lang();
    const langSeg = (v, label) => `<button class="btn sm${cur === v ? ' on' : ''}" data-act="set-lang" data-lang="${v}" aria-pressed="${cur === v}">${label}</button>`;
    return `<div class="overlay" data-act="overlay-bg">
      <div class="modal wide" role="dialog" aria-label="设置">
        <div class="m-head"><h3>设置</h3><span class="spacer"></span>
          <button class="icon-btn" data-act="close-overlay" aria-label="关闭">${I.x}</button></div>
        <div class="m-body">
          ${aiSettingsHTML()}
          <div class="set-row">
            <div class="s-info"><h4>外观</h4><p>默认跟着系统走，也可以固定成浅色或深色。</p></div>
            <div class="s-act seg" role="group" aria-label="外观">
              ${seg('system', '跟随系统')}${seg('light', '浅色')}${seg('dark', '深色')}
            </div>
          </div>
          <div class="set-row">
            <div class="s-info"><h4>界面语言</h4><p>目前只换名字：中文叫「锦囊」，English 叫 Quiver。界面其余文案还是中文。</p></div>
            <div class="s-act seg" role="group" aria-label="界面语言">
              ${langSeg('zh', '中文')}${langSeg('en', 'English')}
            </div>
          </div>
          <div class="set-row">
            <div class="s-info"><h4>库位置</h4><p class="vault-path">${esc(V.root)}</p>
              <p>${docsMode
                ? '程序旁边写不进去，现在用的是文档目录。里面是普通 Markdown 文件，整个文件夹拷走，库就跟着走。'
                : '就在程序旁边，不用选。里面是普通 Markdown 文件，整个文件夹拷走，库就跟着走。'}</p></div>
            <div class="s-act">
              ${docsMode
                ? '<button class="btn sm" data-act="use-exe-vault">改回程序旁边</button>'
                : (V.readOnly ? '<button class="btn sm" data-act="use-default-vault">改用文档目录</button>' : '')}
              <button class="btn sm" data-act="open-folder">${I.folderOpen}<span>打开</span></button>
            </div>
          </div>
          <div class="set-row">
            <div class="s-info"><h4>本地使用统计</h4>
              <p>只写在本机 <code>.shiyi/stats.json</code>，不上传、不联网。</p></div>
            <div class="s-act">
              <button class="btn sm" data-act="toggle-stats">${st.enabled === false ? '打开统计' : '关闭统计'}</button>
              <button class="btn sm" data-act="clear-stats">清空</button>
            </div>
          </div>
          ${st.enabled === false ? '' : `
          <div style="padding:14px 0">
            <div class="stat-grid">
              <div class="stat"><div class="v">${total}</div><div class="k">条目总数</div></div>
              <div class="stat"><div class="v">${used}</div><div class="k">复用次数</div></div>
              <div class="stat"><div class="v">${st.searches || 0}</div><div class="k">搜索次数</div></div>
              <div class="stat"><div class="v">${noRes}%</div><div class="k">搜不到的比例</div></div>
              <div class="stat"><div class="v">${total ? Math.round((review / total) * 100) : 0}%</div><div class="k">待复核占比</div></div>
            </div>
            <div class="stat-list">
              <div class="r"><span>捕获来源</span><b>${[['助手', caps.assistant], ['粘贴', caps.paste], ['导入', caps.import]].filter(([, n]) => n).map(([k, n]) => `${k} ${n}`).join(' · ') || '还没有记录'}</b></div>
              ${topNoResult.map(([t, n]) => `<div class="r"><span>搜过但没找到：${esc(t)}</span><b>${n} 次</b></div>`).join('')}
            </div>
          </div>`}
          <div class="set-row">
            <div class="s-info"><h4>导出与导入</h4><p>全部条目导出成一个 JSON 文件，备份、留档用。导入时库里已有的会跳过。</p></div>
            <div class="s-act"><button class="btn sm" data-act="export">${I.download}<span>导出 JSON</span></button><button class="btn sm" data-act="import">${I.upload}<span>导入 JSON</span></button></div>
          </div>
        </div>
        <div class="m-foot"><span class="note">${esc(aiFootText())}</span><span class="spacer"></span>
          <button class="btn primary" data-act="close-overlay">完成</button></div>
      </div></div>`;
  }

  function notesHTML() {
    const ro = V.readOnly;
    return `<div class="overlay" data-act="overlay-bg">
      <div class="modal" role="dialog" aria-label="记一笔">
        <div class="m-head"><h3>记一笔</h3><span class="spacer"></span>
          <button class="icon-btn" data-act="close-overlay" aria-label="关闭">${I.x}</button></div>
        <div class="m-body">
          ${ro ? `<div class="block-hint warn">${I.lock}<span>库现在是只读的，记不进去。写好的那句还在框里，可以先复制走。</span></div>` : ''}
          <div class="field">
            <label for="note-input">哪里别扭了？一句话就行<span class="sub">只写在本机 .shiyi/notes.md</span></label>
            <input class="input" id="note-input" placeholder="例如：搜「审稿」找不到，得搜「挑毛病」才行">
          </div>
        </div>
        <div class="m-foot"><span class="note">${ro ? '' : '记下来比记住它重要。'}</span><span class="spacer"></span>
          <button class="btn" data-act="close-overlay">取消</button>
          <button class="btn primary" data-act="save-note" ${ro ? 'disabled' : ''}>${I.check}<span>记下</span></button></div>
      </div></div>`;
  }

  /* ───────── 标签管理 ───────── */
  function openTagManager() {
    if (state.filterOpen) closeFilter();
    state.tagMgr = { q: '', mode: 'list', tag: null, to: null };
    openOverlay({ type: 'tags' });
  }
  /* 移除标签要先确认，确认框是另一个浮层；取消之后得回到标签管理，而不是把两个都关掉 */
  function backToTags() { state.overlay = { type: 'tags' }; renderOverlay(); }
  function setTagMode(mode, tag) {
    const m = state.tagMgr || (state.tagMgr = { q: '', mode: 'list', tag: null, to: null });
    m.mode = mode;
    m.tag = tag || null;
    m.to = null;
    renderOverlay();
  }
  function tagCountOf(name) {
    const row = allTagCounts().find(([t]) => t === name);
    return row ? row[1] : 0;
  }

  function tagRowsHTML() {
    const m = state.tagMgr || { q: '', mode: 'list', tag: null, to: null };
    const needle = m.q.trim().toLowerCase();
    const rows = allTagCounts().filter(([t]) => !needle || t.toLowerCase().includes(needle));
    const dis = V.readOnly ? ' disabled' : '';
    if (!rows.length) {
      return `<div class="tm-empty">${needle ? `没有叫「${esc(m.q.trim())}」的标签` : '库里还没有标签'}</div>`;
    }
    return rows.map(([t, n]) => {
      if (m.mode === 'rename' && m.tag === t) {
        return `<div class="tm-row editing">
          <span class="tm-name">#${esc(t)}</span>
          <span class="tm-count">${n} 条</span>
          <span class="tm-acts">
            <button class="btn sm primary" id="tm-go" data-act="tag-rename-go">改名</button>
            <button class="btn sm" data-act="tag-mode" data-mode="list">取消</button>
          </span>
          <input class="input tm-input" id="tm-input" value="${esc(t)}" maxlength="24" autocomplete="off" spellcheck="false" aria-label="新的标签名">
          <div class="tm-hint" id="tm-hint"></div>
        </div>`;
      }
      if (m.mode === 'merge') {
        if (t === m.tag) {
          return `<div class="tm-row from"><span class="tm-name">#${esc(t)}</span><span class="tm-count">${n} 条</span><span class="tm-note">要并走的那个</span></div>`;
        }
        return `<button class="tm-row pick${m.to === t ? ' on' : ''}" data-act="tag-merge-pick" data-to="${esc(t)}"${dis}>
          <span class="tm-name">#${esc(t)}</span><span class="tm-count">${n} 条</span>
          <span class="tm-check">${I.check}</span>
        </button>`;
      }
      return `<div class="tm-row">
        <span class="tm-name">#${esc(t)}</span>
        <span class="tm-count">${n} 条</span>
        <span class="tm-acts">
          <button class="btn sm" data-act="tag-rename" data-tag="${esc(t)}"${dis}>改名</button>
          <button class="btn sm" data-act="tag-merge" data-tag="${esc(t)}"${dis}>并进…</button>
          <button class="btn sm danger" data-act="tag-remove" data-tag="${esc(t)}"${dis}>移除</button>
        </span>
      </div>`;
    }).join('');
  }

  function tagModalHTML() {
    const m = state.tagMgr || { q: '', mode: 'list', tag: null, to: null };
    const ro = V.readOnly;
    const total = allTagCounts().length;
    const head = m.mode === 'rename' ? `把「#${m.tag}」改成…`
      : m.mode === 'merge' ? `把「#${m.tag}」并进哪个标签？`
        : '管理标签';
    const roHint = ro ? `<div class="block-hint warn">${I.lock}<span>库现在是只读的，改不了标签。关掉这个窗口，在顶上的横幅里换一个可写的文件夹。</span></div>` : '';
    const search = m.mode === 'rename' ? '' : `<div class="f-search"><input id="tm-q" type="text" value="${esc(m.q)}" placeholder="${m.mode === 'merge' ? '找要并进去的标签…' : '找标签…'}" autocomplete="off" spellcheck="false" aria-label="在标签里找"></div>`;
    const foot = m.mode === 'merge'
      ? `<span class="note">并进去之后「#${esc(m.tag)}」就没有了；改完可以撤销一次。</span><span class="spacer"></span>
         <button class="btn" data-act="tag-mode" data-mode="list">取消</button>
         <button class="btn primary" data-act="tag-merge-go" ${m.to && !ro ? '' : 'disabled'}>${I.check}<span>并进「#${esc(m.to || '')}」</span></button>`
      : `<span class="note">${total} 个标签${ro ? '' : ' · 已归档的条目也算在内，改完可以撤销一次'}</span><span class="spacer"></span>
         <button class="btn primary" data-act="close-overlay">完成</button>`;
    return `<div class="overlay" data-act="overlay-bg">
      <div class="modal tm" role="dialog" aria-label="管理标签">
        <div class="m-head"><h3>${esc(head)}</h3><span class="spacer"></span>
          <button class="icon-btn" data-act="close-overlay" aria-label="关闭">${I.x}</button></div>
        <div class="m-body">
          ${roHint}
          ${search}
          <div class="tm-scroll" id="tm-scroll">${tagRowsHTML()}</div>
        </div>
        <div class="m-foot">${foot}</div>
      </div></div>`;
  }

  /* 改名前先把后果说清楚：撞上已有的标签就是「并进去」，只差大小写则干脆不让改
     （搜索和筛选都按小写比，改了之后两个名字永远分不开）。 */
  function paintTagHint() {
    const m = state.tagMgr;
    const input = $('#tm-input');
    const hint = $('#tm-hint');
    const btn = $('#tm-go');
    if (!m || !input || !hint || !btn) return;
    const set = (cls, text, label, disabled) => {
      hint.className = 'tm-hint' + (cls ? ' ' + cls : '');
      hint.textContent = text;
      btn.textContent = label;
      btn.disabled = !!disabled;
    };
    const r = normalizeTagName(input.value);
    if (!r.ok) { set('warn', r.reason, '改名', true); return; }
    if (r.name === m.tag) { set('', '和原来一样，不用改。', '改名', true); return; }
    const hit = findTag(r.name);
    if (hit === m.tag) { set('warn', '只差大小写：搜索和筛选分不出这两个名字，改了也白改。换一个名字。', '改名', true); return; }
    if (hit) {
      set('warn', `已经有「#${hit}」这个标签了${hit !== r.name ? '（和你写的只差大小写）' : ''}——继续会把「#${m.tag}」并进「#${hit}」，不是新建一个。`, '并进去', false);
      return;
    }
    set('', `${tagCountOf(m.tag)} 条里的「#${m.tag}」会改成「#${r.name}」。`, '改名', false);
  }

  function goRename() {
    const m = state.tagMgr;
    const input = $('#tm-input');
    if (!m || !input || V.readOnly) return;
    const r = normalizeTagName(input.value);
    if (!r.ok || r.name === m.tag) { paintTagHint(); return; }
    const hit = findTag(r.name);
    if (hit === m.tag) { paintTagHint(); return; }
    const from = m.tag;
    const to = hit || r.name;
    closeOverlay();
    runTagOp(from, to, hit ? 'merge' : 'rename');
  }
  function goMerge() {
    const m = state.tagMgr;
    if (!m || !m.to || V.readOnly) return;
    const from = m.tag;
    const to = m.to;
    closeOverlay();
    runTagOp(from, to, 'merge');
  }
  function askRemoveTag(tag) {
    if (V.readOnly || !tag) return;
    openOverlay({
      type: 'confirm',
      from: 'tags',
      title: `移除「#${tag}」？`,
      text: `会从 ${tagCountOf(tag)} 条里摘掉这个标签（已归档的也算在内）。条目本身一条都不删，改完可以撤销一次。`,
      buttons: [
        { label: '取消', run: () => backToTags() },
        { label: '移除', kind: 'danger', run: () => { closeOverlay(); runTagOp(tag, '', 'remove'); } },
      ],
    });
  }

  function bindTagManager() {
    const m = state.tagMgr;
    if (!m) return;
    const q = $('#tm-q');
    if (q) {
      q.addEventListener('input', () => {
        m.q = q.value;
        const sc = $('#tm-scroll');
        if (sc) sc.innerHTML = tagRowsHTML();
      });
      q.focus();
    }
    const input = $('#tm-input');
    if (input) {
      input.focus();
      input.select();
      input.addEventListener('input', paintTagHint);
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); goRename(); } });
      paintTagHint();
    }
  }

  /* ───────── 批量：两个小弹窗 ───────── */
  function bulkMoveHTML() {
    const n = checkedItems().length;
    const cols = collections().map(([c]) => c);
    return `<div class="overlay" data-act="overlay-bg">
      <div class="modal" style="max-width:460px" role="dialog" aria-label="移到集合">
        <div class="m-head"><h3>把这 ${n} 条移到…</h3><span class="spacer"></span>
          <button class="icon-btn" data-act="close-overlay" aria-label="关闭">${I.x}</button></div>
        <div class="m-body">
          <div class="field">
            <label for="bulk-col">集合<span class="sub">留空＝未分类</span></label>
            <input class="input" id="bulk-col" list="bulk-col-list" placeholder="例如：写作" autocomplete="off" spellcheck="false">
            <datalist id="bulk-col-list">${cols.map((c) => `<option value="${esc(c)}"></option>`).join('')}</datalist>
            <div class="field-hint" id="bulk-col-hint" hidden></div>
          </div>
        </div>
        <div class="m-foot"><span class="note">文件会真的搬过去；改完可以撤销一次。</span><span class="spacer"></span>
          <button class="btn" data-act="close-overlay">取消</button>
          <button class="btn primary" data-act="bulk-move-go">${I.check}<span>移过去</span></button></div>
      </div></div>`;
  }

  function bulkTagHTML() {
    const n = checkedItems().length;
    return `<div class="overlay" data-act="overlay-bg">
      <div class="modal" style="max-width:460px" role="dialog" aria-label="加标签">
        <div class="m-head"><h3>给这 ${n} 条加标签</h3><span class="spacer"></span>
          <button class="icon-btn" data-act="close-overlay" aria-label="关闭">${I.x}</button></div>
        <div class="m-body">
          <div class="field">
            <label for="bulk-tags">标签<span class="sub">空格或逗号分隔，每条最多 8 个</span></label>
            <input class="input" id="bulk-tags" placeholder="论文 审稿" autocomplete="off" spellcheck="false">
            <div class="tag-sugg" id="bulk-tag-sugg"></div>
          </div>
        </div>
        <div class="m-foot"><span class="note">已有的不会重复加；改完可以撤销一次。</span><span class="spacer"></span>
          <button class="btn" data-act="close-overlay">取消</button>
          <button class="btn primary" data-act="bulk-tag-go">${I.check}<span>加上去</span></button></div>
      </div></div>`;
  }

  function bindBulkModal() {
    const col = $('#bulk-col');
    const hint = $('#bulk-col-hint');
    if (col) {
      col.focus();
      const go = document.querySelector('[data-act="bulk-move-go"] span');
      /* 按钮上直接写清楚会搬到哪里：名字被规范化过（a:b → a b）或留空（未分类）时，
         提示在左边一行小字里，不看就会搬错地方。 */
      const paintGo = () => {
        if (!go) return;
        const typed = col.value.trim();
        const safe = typed ? SY.util.safeCollection(typed) : '';
        go.textContent = !typed ? '移到「未分类」' : (safe ? `移到「${safe}」` : '移过去');
      };
      if (hint) {
        col.addEventListener('input', () => { paintColHint(col, hint); paintGo(); });
        paintColHint(col, hint);
      }
      paintGo();
      col.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); goBulkMove(); } });
    }
    const tags = $('#bulk-tags');
    const sugg = $('#bulk-tag-sugg');
    if (tags) {
      tags.focus();
      if (sugg) {
        const repaint = () => paintTagSugg(sugg, tags, '');
        tags.addEventListener('input', repaint);
        repaint();
      }
      tags.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); goBulkTag(); } });
    }
  }

  function goBulkMove() {
    const col = $('#bulk-col');
    const hint = $('#bulk-col-hint');
    const typed = col ? col.value.trim() : '';
    /* 批量搬和单条保存不一样：单条会悄悄归到「未分类」，批量是几十条一起搬，
       名字用不了还照搬，用户会以为它们去了别处。所以这里直接拦下。 */
    if (typed && !SY.util.safeCollection(typed)) {
      if (hint) { hint.hidden = false; hint.textContent = '这个集合名用不了（只剩非法字符，或者 .. 越级）——换一个名字'; }
      if (col) col.focus();
      return;
    }
    closeOverlay();
    bulkMove(typed);
  }
  function goBulkTag() {
    const tags = $('#bulk-tags');
    const raw = tags ? tags.value : '';
    closeOverlay();
    bulkTag(raw);
  }

  function confirmHTML(o) {
    return `<div class="overlay">
      <div class="modal" style="max-width:460px" role="alertdialog">
        <div class="m-head"><h3>${esc(o.title)}</h3></div>
        <div class="m-body"><p style="margin:6px 0 12px;color:var(--ink-2);font-size:var(--t-base);line-height:1.7">${esc(o.text)}</p></div>
        <div class="m-foot"><span class="spacer"></span>
          ${(o.buttons || []).map((b, i) => `<button class="btn ${b.kind || ''}" data-act="confirm-btn" data-i="${i}">${esc(b.label)}</button>`).join('')}
        </div>
      </div></div>`;
  }

  function versionModalHTML(o) {
    const full = o.text || '';
    /* 默认只看正文：frontmatter 占了半屏，而用户点「查看」想看的是当时那版提炼稿 */
    const body = full.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, '').trim();
    const showFull = !!o.showFull;
    const shown = showFull || !body ? full : body;
    return `<div class="overlay" data-act="overlay-bg">
      <div class="modal wide" role="dialog" aria-label="版本内容">
        <div class="m-head"><h3>${esc(o.title)}</h3><span class="spacer"></span>
          <button class="icon-btn" data-act="close-overlay" aria-label="关闭">${I.x}</button></div>
        <div class="m-body">
          <div class="v-note">
            <span>${showFull ? '整份文件（含 frontmatter）' : '只看正文，frontmatter 已收起'}</span>
            <button class="link-btn" data-act="toggle-version-full">${showFull ? '只看正文' : '看整份文件'}</button>
          </div>
          <div class="prose mono" style="margin-top:6px">${esc(shown)}</div>
        </div>
        <div class="m-foot"><span class="spacer"></span><button class="btn primary" data-act="close-overlay">关闭</button></div>
      </div></div>`;
  }

  /* 库打不开：位置是固定的（exe 旁边），所以这里没有「换一个文件夹」可挑——
     只有「重试」和「改用文档目录」。别把人当成第一次用，库里的东西一个字没动。 */
  function vaultLostHTML(o) {
    const p = o.path || '';
    return `<div class="overlay">
      <div class="modal" style="max-width:560px" role="dialog" aria-label="库打不开">
        <div class="m-head"><h3>库现在打不开</h3></div>
        <div class="m-body">
          <div class="block-hint warn">${I.alert}<span>${esc(o.reason || '这个文件夹现在读不到。')}库里的东西没有丢——只是现在连不上它。</span></div>
          <div class="field">
            <label>库的位置</label>
            <div class="code">${esc(p)}</div>
          </div>
          <p style="margin:10px 0 0;color:var(--ink-2);font-size:var(--t-sm);line-height:1.7">
            库就放在${appName()}这个程序旁边。如果程序装在系统目录里（比如 Program Files），那里不让写，
            点「改用文档目录」换到文档下面；程序挪了位置的话，把它挪回去再点「重试」。</p>
        </div>
        <div class="m-foot"><span class="spacer"></span>
          ${o.suggested ? `<button class="btn" data-act="use-default-vault" data-path="${esc(o.suggested)}">改用文档目录</button>` : ''}
          <button class="btn primary" data-act="retry-vault" data-path="${esc(p)}">再试一次</button></div>
      </div></div>`;
  }

  /* ───────── 动作 ───────── */
  function guardUnsaved(next) {
    if (!state.dirty) { next(); return true; }
    openOverlay({
      type: 'confirm',
      title: '这条还没保存',
      text: '你在提炼稿里的修改还没写进文件。要先保存吗？',
      buttons: [
        { label: '取消', run: () => closeOverlay() },
        { label: '不保存', kind: 'danger', run: () => { state.editing = false; state.draft = null; state.dirty = false; closeOverlay(); next(); } },
        { label: '保存', kind: 'primary', run: async () => { const ok = await saveEdit(); if (ok) { closeOverlay(); next(); } } },
      ],
    });
    return false;
  }

  /* 打开一条时落在哪一页：有提炼稿就看提炼稿（那才是要拿去用的），没有就看原始稿。
     以前一律落在提炼版，结果一半的条目一打开就是「这条还没有提炼稿」的空页，
     还得自己再点一下才看得到内容。 */
  function defaultTab(item) {
    return item && String(item.distilled || '').trim() ? 'distilled' : 'raw';
  }

  function selectItem(id) {
    if (id === state.selectedId) return;
    guardUnsaved(() => {
      state.selectedId = id;
      state.tab = defaultTab(itemById(id));
      state.showDiff = false;
      state.versions = null;
      renderList();
      renderDetail();
    });
  }

  /* 从别处跳到某一条（存完自动选中、存模式队列里点一条、冲突横幅的「改一下」、搜索建议）：
     这条可能在当前视图或搜索里看不到（别的集合、已归档、被搜索挡住了）。
     先把搜索清掉、视图切到能看见它的地方，再选中并滚过去。 */
  function focusItem(id) {
    const item = itemById(id);
    if (!item) return;
    const input = $('#search-input');
    if (state.query || (input && input.value)) clearQuery();
    if (!poolFor(state.view).some((x) => x.id === id)) {
      state.view = item.trashed ? 'trash' : item.broken ? 'broken' : item.archived ? 'archived' : 'all';
    }
    state.listLimit = 120;
    recompute();
    state.selectedId = id;
    state.tab = defaultTab(item);
    state.showDiff = false;
    state.versions = null;
    renderViews(); renderList(); renderDetail();
    const el = document.querySelector('.item.active');
    if (el) el.scrollIntoView({ block: 'nearest' });
  }

  function setView(view) {
    guardUnsaved(() => {
      state.view = view;
      state.listLimit = 120;
      /* 换了一个地方看，之前勾的那批就不成立了（「全选这 N 条」「其中 N 条不在当前列表」都说不通） */
      clearChecked();
      recompute();
      renderViews();
      renderList();
      renderDetail();
    });
  }

  function moveSelection(delta) {
    const rows = navRows();
    if (!rows.length) return;
    const idx = rows.findIndex((r) => r.item.id === state.selectedId);
    /* 选中项不在眼前这批里（刚套了情境、或者它折在「可能相关」里）：上下键从第一条 / 最后一条起，
       而不是原地不动——「按了没反应」是最容易让人以为快捷键坏了的情况。 */
    const from = idx < 0 ? (delta > 0 ? -1 : rows.length) : idx;
    const next = Math.min(Math.max(from + delta, 0), rows.length - 1);
    if (next === idx) return;
    selectItem(rows[next].item.id);
    const el = document.querySelector('.item.active');
    if (el) el.scrollIntoView({ block: 'nearest' });
  }

  async function toggleStar(item) {
    if (V.readOnly) { toast('只读模式下不能收藏'); return; }
    item.starred = !item.starred;
    const res = await V.save(item, { expectHash: item.hash, snapshot: false });
    handleWriteResult(res, item, () => { item.starred = !item.starred; });
    renderViews(); renderList(); renderDetail();
    announce(item.starred ? '已收藏' : '已取消收藏');
  }

  async function toggleArchive(item) {
    if (V.readOnly) { toast('只读模式下不能归档'); return; }
    item.archived = !item.archived;
    const res = await V.save(item, { expectHash: item.hash, snapshot: false });
    handleWriteResult(res, item, () => { item.archived = !item.archived; });
    recompute(true);
    renderViews(); renderList(); renderDetail();
    toast(item.archived ? '已归档：保留但不进默认搜索' : '已取消归档');
  }

  /* 底层给的 reason 是内部代号（readonly / io / nodir），不能直接甩给用户。 */
  function friendlyReason(res) {
    if (!res) return '未知原因';
    if (res.reason === 'readonly') return '库文件夹现在是只读的';
    if (res.reason === 'nodir') return '这条所在的文件夹不见了';
    if (res.error) return friendlyWriteError(res.error);
    return '写不进磁盘';
  }

  async function trashItem(item) {
    if (V.readOnly) { toast('只读模式下不能删除'); return; }
    const res = await V.trash(item);
    if (!res.ok) { toast('删除失败：' + friendlyReason(res)); return; }
    dropSeg(item.id);
    state.selectedId = null;
    recompute();
    renderViews(); renderList(); renderDetail();
    toast('已移入回收站，可随时还原', { label: '撤销', run: () => restoreItem(item) });
  }
  async function restoreItem(item) {
    if (V.readOnly) { toast('只读模式下不能还原'); return; }
    const res = await V.restore(item);
    if (!res.ok) { toast('还原失败：' + friendlyReason(res)); return; }
    recompute();
    state.selectedId = res.item.id;
    renderViews(); renderList(); renderDetail();
    toast('已还原');
  }
  async function purgeItem(item) {
    if (V.readOnly) { toast('只读模式下不能彻底删除'); return; }
    openOverlay({
      type: 'confirm',
      title: '彻底删除？',
      text: `「${item.title}」会从回收站里永久消失，版本记录也一并删除。这个动作不能撤销。`,
      buttons: [
        { label: '取消', run: () => closeOverlay() },
        { label: '彻底删除', kind: 'danger', run: async () => {
          const res = await V.purge(item);
          if (!res.ok) { closeOverlay(); toast('彻底删除失败：' + friendlyReason(res)); return; }
          dropSeg(item.id); closeOverlay(); state.selectedId = null; recompute(); renderViews(); renderList(); renderDetail(); toast('已彻底删除');
        } },
      ],
    });
  }

  /* ───────── 批量：勾选 ─────────
     只读、回收站、待修复这三种视图里不给勾：前两种本来就不能改，
     待修复的条目连读都读不出来，改它等于盲写。 */
  function batchable() { return !V.readOnly && state.view !== 'trash' && state.view !== 'broken'; }
  /* 「眼前这一批」＝主结果里已经加载出来的 + 「可能相关」里露出来的那几条。
     折叠着的既不参与上下移动，也不参与「全选这 N 条」——不然「全选」会选到用户没看见的东西。 */
  function shownIds() { return navRows().map((r) => r.item.id); }
  function checkedItems() {
    return Array.from(state.checked).map((id) => itemById(id)).filter((it) => it && !it.trashed && !it.broken);
  }
  function pruneChecked() {
    if (!state.checked.size && !state.checkAnchor) return;
    const live = new Set(V.items.map((i) => i.id));
    for (const id of Array.from(state.checked)) if (!live.has(id)) state.checked.delete(id);
    if (state.checkAnchor && !live.has(state.checkAnchor)) state.checkAnchor = null;
  }
  function clearChecked() { state.checked.clear(); state.checkAnchor = null; }

  function toggleCheck(id, range) {
    if (!batchable() || !id) return;
    if (range) {
      const pick = rangeIds(shownIds(), state.checkAnchor, id);
      /* 目标没勾、或者这一段里还有没勾的 → 整段勾上；整段都勾上了再 Shift 点一次 → 整段取消 */
      const on = !state.checked.has(id) || pick.some((x) => !state.checked.has(x));
      for (const x of pick) { if (on) state.checked.add(x); else state.checked.delete(x); }
      if (!state.checkAnchor) state.checkAnchor = id;
    } else {
      if (state.checked.has(id)) state.checked.delete(id); else state.checked.add(id);
      state.checkAnchor = id;
    }
    renderList();
  }

  /* ───────── 批量：改动引擎 ─────────
     一次批量改动 = 一张清单（每条：改之前是什么、改之后是什么）+ 一条「改哪个字段」的说明。
     标签、集合、归档、回收站都套这一套，所以重试、撤销、报告只需要写一遍。
     写盘一律带 expectHash：别处改过的文件宁可跳过也不能盖掉别人的修改。 */
  function makeOp(label, field, extra) {
    return Object.assign({ label, field, rehome: false }, extra || {});
  }
  function fieldValue(it, field) {
    if (field === 'tags') return (it.tags || []).slice();
    if (field === 'collection') return it.collection || '';
    if (field === 'archived') return !!it.archived;
    return null;
  }
  function stepsFor(items, field, afterOf) {
    const steps = [];
    for (const it of items) {
      const after = afterOf(it);
      if (after === undefined || after === null) continue;
      const before = fieldValue(it, field);
      if (JSON.stringify(before) === JSON.stringify(after)) continue;   // 已经是这样了，不碰
      steps.push({ id: it.id, title: it.title || '未命名', before, after });
    }
    return steps;
  }

  async function runStep(op, it, step, undo) {
    if (op.field === 'trash') {
      const res = undo ? await V.restore(it) : await V.trash(it);
      if (res.ok && !undo) dropSeg(it.id);
      return res;
    }
    const want = undo ? step.before : step.after;
    const was = fieldValue(it, op.field);
    it[op.field] = Array.isArray(want) ? want.slice() : want;
    const res = await V.save(it, { expectHash: it.hash, snapshot: false, rehome: !!op.rehome });
    if (!res.ok) it[op.field] = was;   // 写不进去就别在界面上留下「已经改了」的假象
    return res;
  }

  async function applySteps(op, steps, undo) {
    const done = [];
    const failed = [];
    const list = undo ? steps.slice().reverse() : steps;
    for (const step of list) {
      const it = itemById(step.id);
      const live = !!(it && !it.trashed && !it.broken);
      const inTrash = !!(it && it.trashed);
      const where = !it ? '这条已经不在库里了' : inTrash ? '这条在回收站里' : !live ? '这条读不出来（待修复）' : '';
      if (op.field === 'trash' ? (undo ? !inTrash : !live) : !live) {
        failed.push({ id: step.id, step, title: (it && it.title) || step.title || '（已不存在）', reason: where || '这条已经不在原处了' });
        continue;
      }
      const res = await runStep(op, it, step, !!undo);
      if (res && res.ok) { done.push(step); continue; }
      const conflict = !!(res && res.conflict);
      failed.push({
        id: step.id, step, title: it.title, conflict,
        reason: conflict ? '这个文件在别处被改过，没动它' : friendlyReason(res),
      });
    }
    return { done, failed };
  }

  function describeFails(failed) {
    const by = new Map();
    for (const f of failed) by.set(f.reason, (by.get(f.reason) || 0) + 1);
    return Array.from(by.entries()).slice(0, 3).map(([r, n]) => `${n} 条：${r}`).join('；');
  }

  /* 标签换了名字之后，视图和搜索词不能还指着旧名字：
     改名 / 合并跟着改过去，摘除就退回「全部条目」。 */
  function retargetTag(from, to) {
    if (!from) return;
    const v = state.view;
    if (v.startsWith('tag:') && v.slice(4).toLowerCase() === from.toLowerCase()) {
      state.view = to ? 'tag:' + to : 'all';
    }
    if (!state.query) return;
    const parts = state.query.split(/\s+/).filter(Boolean);
    let touched = false;
    const next = [];
    for (const p of parts) {
      const m = p.match(/^(tag|标签)[:：](.+)$/i);
      if (!m) { next.push(p); continue; }
      const val = m[2].replace(/^["'「」]|["'「」]$/g, '');
      if (val.toLowerCase() !== from.toLowerCase()) { next.push(p); continue; }
      touched = true;
      if (to) next.push('tag:' + to);
    }
    if (touched) setQuerySilently(next.join(' '));
  }

  function refreshAfterOp() {
    pruneChecked();
    recompute();
    renderViews(); renderList(); renderDetail();
  }

  async function runOp(op, steps, opts) {
    const o = opts || {};
    const res = await applySteps(op, steps, false);
    /* 重试回来的结果要接在上一次后面：撤销是「一次操作」的撤销，不是「最后一次重试」的撤销 */
    const prev = state.lastOp && state.lastOp.op === op ? state.lastOp.steps : [];
    const all = prev.concat(res.done);
    state.lastOp = all.length ? { op, steps: all } : null;
    if (op.field === 'tags') retargetTag(op.tagFrom, op.tagTo);
    refreshAfterOp();
    reportOp(op, res, o.note);
    return res;
  }

  function reportOp(op, res, note) {
    const done = res.done.length;
    const failed = res.failed.length;
    const tail = note ? '；' + note : '';
    dropBanner('bulk');
    if (!failed) {
      toastOp(`${op.label}：${done} 条${tail}`, { label: '撤销', run: () => undoOp() });
      return;
    }
    const retryable = res.failed.filter((f) => !f.conflict);
    const conflicts = failed - retryable.length;
    const actions = [];
    if (retryable.length) actions.push({ label: '重试没改成的', run: () => retryOp(op, retryable) });
    /* 冲突不能靠「再试一次」解决：磁盘上已经是别人的版本，硬写就是盖掉别人的修改。
       只能重新扫描，看清现在的样子再决定。 */
    if (conflicts) actions.push({ label: '重新扫描库', run: () => { dropBanner('bulk'); rescan(true, true); } });
    if (done) actions.push({ label: '撤销已改的', run: () => undoOp() });
    pushBanner({
      key: 'bulk', kind: 'warn',
      text: (done ? `「${op.label}」改成了 ${done} 条，有 ${failed} 条没改成。` : `「${op.label}」一条都没改成。`)
        + describeFails(res.failed) + tail,
      actions,
    });
    if (done) toastOp(`${op.label}：${done} 条改好，${failed} 条没改成`);
  }

  async function retryOp(op, failed) {
    await runOp(op, failed.map((f) => f.step), {});
  }

  async function undoOp() {
    const last = state.lastOp;
    if (!last) { toast('没有可以撤销的批量改动'); return; }
    state.lastOp = null;
    dropBanner('bulk');
    const res = await applySteps(last.op, last.steps, true);
    const clean = !res.failed.length;
    if (clean && last.op.field === 'tags') retargetTag(last.op.tagTo, last.op.tagFrom);
    refreshAfterOp();
    if (clean) { toastOp(`已撤销：${last.op.label}（${res.done.length} 条改回去了）`); return; }
    pushBanner({
      key: 'bulk', kind: 'warn',
      text: `撤销「${last.op.label}」：${res.done.length} 条改回去了，${res.failed.length} 条没能改回去。` + describeFails(res.failed),
      actions: [{ label: '再试一次', run: () => undoSteps(last.op, res.failed) }],
    });
  }
  async function undoSteps(op, failed) {
    dropBanner('bulk');
    const res = await applySteps(op, failed.map((f) => f.step), true);
    refreshAfterOp();
    if (!res.failed.length) { toastOp(`已撤销：${res.done.length} 条改回去了`); return; }
    pushBanner({
      key: 'bulk', kind: 'warn',
      text: `还是没能撤销 ${res.failed.length} 条。` + describeFails(res.failed),
      actions: [{ label: '再试一次', run: () => undoSteps(op, res.failed) }],
    });
  }

  /* ───────── 标签治理 ───────── */
  async function runTagOp(from, to, mode) {
    const items = V.items.filter((it) => (it.tags || []).includes(from));
    const steps = stepsFor(items, 'tags', (it) => tagRewrite(it.tags, from, to, mode));
    if (!steps.length) { toast(`没有条目带着「#${from}」`); return; }
    const label = mode === 'remove' ? `摘掉「#${from}」`
      : mode === 'merge' ? `把「#${from}」并进「#${to}」`
        : `把「#${from}」改成「#${to}」`;
    await runOp(makeOp(label, 'tags', { tagFrom: from, tagTo: mode === 'remove' ? '' : to }), steps);
  }

  /* ───────── 批量动作 ───────── */
  async function bulkMove(typed) {
    const items = checkedItems();
    if (!items.length) { toast('没有勾选的条目'); return; }
    const target = typed ? SY.util.safeCollection(typed) : '';
    if (typed && !target) { toast('这个集合名用不了，换一个'); return; }
    const steps = stepsFor(items, 'collection', () => target);
    if (!steps.length) { toast(`这 ${items.length} 条已经都在「${target || '未分类'}」里了`); return; }
    await runOp(makeOp(`移到「${target || '未分类'}」`, 'collection', { rehome: true }), steps);
  }

  async function bulkTag(raw) {
    const add = parseTags(raw);
    if (!add.length) { toast('先写一个标签'); return; }
    const items = checkedItems();
    if (!items.length) { toast('没有勾选的条目'); return; }
    const steps = [];
    let capped = 0;
    let same = 0;
    for (const it of items) {
      const r = addTagsTo(it.tags, add, 8);
      capped += r.skipped;
      if (r.changed) steps.push({ id: it.id, title: it.title || '未命名', before: (it.tags || []).slice(), after: r.tags });
      /* 一条都没加进去有两种原因：本来就全有，或者全被上限挡在外面。这两种分开记，
         不然「本来就有」会用在一条压根没有这些标签的条目上。 */
      else if (!r.skipped) same += 1;
    }
    const why = [same ? `${same} 条本来就有，没动` : '', capped ? `${capped} 个标签因为每条最多 8 个没加进去` : ''].filter(Boolean).join('；');
    /* 一条都没改的时候有两种可能：本来就全有，或者一条都塞不进去了。
       这两种不能共用一句话——「都已经有这些标签了」在塞不进去的时候是假话。 */
    if (!steps.length) {
      toast(capped ? `一个都没加进去（${why}）` : `这 ${items.length} 条都已经有这些标签了`);
      return;
    }
    /* 标签一多，提示里光名字就占满一行，「改了几条」「为什么没全加进去」反而被挤没：
       超过三个只列前三个，其余用「等 N 个」带过。撤销、失败横幅里用的也是这个名字。 */
    const shown = add.slice(0, 3).map((t) => '#' + t).join(' ');
    const label = add.length > 3 ? `加标签 ${shown} 等 ${add.length} 个` : `加标签 ${shown}`;
    await runOp(makeOp(label, 'tags'), steps, { note: why });
  }

  async function bulkArchive(toArchived) {
    const items = checkedItems();
    if (!items.length) { toast('没有勾选的条目'); return; }
    const steps = stepsFor(items, 'archived', () => toArchived);
    if (!steps.length) { toast(toArchived ? '勾选的都已经归档了' : '勾选的都没有归档'); return; }
    await runOp(makeOp(toArchived ? '归档' : '取消归档', 'archived'), steps);
  }

  async function bulkTrash() {
    const items = checkedItems();
    if (!items.length) { toast('没有勾选的条目'); return; }
    const steps = items.map((it) => ({ id: it.id, title: it.title || '未命名', before: null, after: null }));
    await runOp(makeOp('放进回收站', 'trash'), steps);
  }

  function startEdit(item, force) {
    if (V.readOnly) { toast('只读模式下不能编辑'); return; }
    /* 几万字整篇放进编辑框会明显卡一下：先拦一次，给一句解释和两个选择，
       而不是点了「编辑」就卡住。「仍然编辑」把这一条记进 editArmed，再点编辑就不再问；
       换一条长文还会再问——授权只对这一条有效。 */
    if (!force && charsOf(item.distilled) + charsOf(item.raw) > RENDER_CAP && state.editArmed !== item.id) {
      state.editGuard = item.id;
      renderDetail();
      return;
    }
    state.editGuard = null;
    state.findOpen = false; state.findFocusWanted = false;
    state.editing = true;
    state.draft = {
      id: item.id,
      title: item.title,
      summary: item.summary || '',
      distilled: item.distilled || '',
      tags: (item.tags || []).slice(),
      collection: item.collection || '',
    };
    /* 记住「开始改的时候文件长什么样」：保存时拿它去比磁盘，
       而不是拿条目现在的 hash 去比——编辑期间外部改动会被监听重扫进来，
       条目的 hash 跟着变了，再比就永远对得上，别人的修改会被悄悄盖掉。 */
    state.editHash = item.hash;
    state.dirty = false;
    state.tab = 'distilled';
    renderDetail();
    const ed = $('#d-editor');
    if (ed) { ed.focus(); ed.setSelectionRange(ed.value.length, ed.value.length); }
  }

  /* 把编辑框里还没落盘的内容套回条目上。
     保存失败或撞上冲突之后，条目会被还原成磁盘上的样子（否则取消编辑会显示一份
     磁盘上并不存在的内容，下一次保存还会把它写进文件）。这时候要再存一次，
     就必须先把草稿拿回来——「保留我的修改并覆盖」「另存为新版本」「重试」都走这里。 */
  function applyDraft(item) {
    if (!state.editing || !state.draft || state.draft.id !== item.id) return false;
    item.title = state.draft.title || item.title;
    item.summary = state.draft.summary || '';
    item.distilled = state.draft.distilled;
    item.tags = (state.draft.tags || []).slice();
    item.collection = state.draft.collection || '';
    item.needsReview = false;
    item.updatedAt = SY.util.nowISO();
    return true;
  }

  function snapshotItem(item) {
    return {
      title: item.title, summary: item.summary, distilled: item.distilled, needsReview: item.needsReview, updatedAt: item.updatedAt,
      tags: (item.tags || []).slice(), collection: item.collection, path: item.path,
      aiGroups: item.aiGroups, aiSig: item.aiSig, aiDone: item.aiDone,
    };
  }
  function revertItem(item, before) {
    item.title = before.title; item.summary = before.summary; item.distilled = before.distilled;
    item.needsReview = before.needsReview; item.updatedAt = before.updatedAt;
    item.tags = (before.tags || []).slice(); item.collection = before.collection; item.path = before.path;
    item.aiGroups = before.aiGroups; item.aiSig = before.aiSig; item.aiDone = before.aiDone;
  }

  /* 集合改了就得搬家：只要草稿里的集合和条目现在的集合不一样，保存时都要带上 rehome。
     「重试」「覆盖」这些第二次保存的路径也得走同一套，否则会写出一个
     frontmatter 说在「写作」、文件却还在「论文」文件夹里的条目。 */
  function draftSaveOpts(item, base) {
    const colChanged = !!(state.draft && state.draft.id === item.id && (state.draft.collection || '') !== (item.collection || ''));
    return colChanged ? Object.assign({}, base, { rehome: true }) : base;
  }

  /* 统一的「把草稿写进文件」：写不进去就把条目还原成磁盘上的样子，修改留在编辑框里。 */
  async function saveWithDraft(item, opts) {
    const before = snapshotItem(item);
    applyDraft(item);
    const res = await V.save(item, opts);
    if (!res.ok) revertItem(item, before);
    return res;
  }

  /* 写不进去的原因要讲人话：NE_FS_WRPERM 这种代码给用户看等于没给。 */
  function friendlyWriteError(raw) {
    const s = String(raw || '');
    if (/NE_FS_WRPERM|EACCES|EPERM|permission/i.test(s)) return '没有写入权限（文件夹可能是只读的，或者被别的程序锁住了）';
    if (/NE_FS_NOSPC|ENOSPC|no space/i.test(s)) return '磁盘满了';
    if (/NE_FS_NOENT|ENOENT/i.test(s)) return '目标文件不在了（可能被别人挪走或删了）';
    if (/NE_FS_INUSE|EBUSY|in use/i.test(s)) return '文件正被别的程序占用';
    return s || '磁盘写入不进去';
  }

  /* 「复制内容」要复制我写的那份：保存失败后条目已经还原回磁盘版本，
     照着条目复制会把旧内容给出去。 */
  function draftTextOf(item) {
    if (state.editing && state.draft && state.draft.id === item.id && state.draft.distilled.trim()) return state.draft.distilled;
    return item.distilled || item.raw;
  }

  /* 写不进去时统一挂横幅。文件夹层面出的问题不能套用「目标文件不在了」那套说法：
     新条目是集合文件夹建不出来，老条目是它所在的文件夹被人挪走或删了。 */
  function pushWriteFailure(res, item, opts = {}) {
    const actions = [
      { label: '重试', run: opts.onRetry || (() => retrySave(item)) },
      { label: '复制内容', run: () => writeClipboard(opts.copyText || draftTextOf(item)).then((ok) => { if (ok) toast('内容已复制到剪贴板'); }) },
    ];
    if (res.reason === 'nodir') {
      pushBanner({
        key: 'io', kind: 'danger',
        text: (res.known
          ? '保存失败：这条所在的文件夹不见了（可能被挪走或删了）。'
          : '保存失败：集合文件夹建不出来（同名文件占着位置、名字太长，或没有写入权限）。') + '你的修改还在内存里。',
        actions,
      });
      return;
    }
    pushBanner({
      key: 'io', kind: 'danger',
      text: `${opts.lead || '保存失败'}：${friendlyWriteError(res.error)}。${opts.tail || '你的修改还在内存里。'}`,
      actions,
    });
  }

  async function retrySave(item) {
    const r = await saveWithDraft(item, draftSaveOpts(item, { force: true }));
    if (r.ok) { dropBanner('io'); finishSave(r, item); return; }
    /* 重试还是失败也得给回音，不然点了跟没点一样。
       顺便再探一次能不能写：真的变成只读了，就换成带「换一个文件夹」的只读横幅。 */
    if (!(await V.probeWritable())) {
      V.readOnly = true;
      syncReadOnlyBanner();
      renderAll();
      toast('这个文件夹现在写不进去了，已切成只读模式');
      return;
    }
    pushWriteFailure(r, item, { lead: '还是保存失败' });
    toast('还是写不进去');
  }

  async function saveEdit() {
    const item = selected();
    if (!item && state.draft) {
      /* 编辑到一半，文件被别人删了：写好的内容不能跟着没了，另存成一条新的。 */
      const copy = {
        id: SY.util.ulid(), title: state.draft.title || '未命名', summary: state.draft.summary || '',
        distilled: state.draft.distilled, raw: '',
        type: 'prompt', collection: state.draft.collection || '', tags: (state.draft.tags || []).slice(),
        source: '', lang: 'zh', starred: false, archived: false,
        needsReview: true, createdAt: SY.util.nowISO(), updatedAt: SY.util.nowISO(), lastUsedAt: '', useCount: 0,
      };
      copy.path = await V.allocPath(copy);
      const r = await V.save(copy, { force: true });
      if (r.ok) {
        state.selectedId = copy.id; state.editing = false; state.draft = null; state.dirty = false;
        recompute(true); renderAll();
        toast('原来那条不在了，已另存为新条目');
      } else {
        handleWriteResult(r, copy, () => {});
      }
      return r.ok;
    }
    if (!item || !state.draft) return true;
    if (!state.draft.distilled.trim() && !item.raw.trim()) { toast('内容是空的'); return false; }
    const colChanged = (state.draft.collection || '') !== (item.collection || '');
    const res = await saveWithDraft(item, draftSaveOpts(item, { expectHash: state.editHash || item.hash }));
    if (res.conflict) {
      pushBanner({
        key: 'conflict', kind: 'warn',
        text: '这个文件在别处被改过（另一个程序或编辑器）。你的修改还没丢，请选一个：',
        actions: [
          { label: '重新载入别人的版本', run: async () => { await rescan(false, true); dropBanner('conflict'); state.editing = false; state.draft = null; state.dirty = false; renderAll(); toast('已载入最新内容'); } },
          { label: '保留我的修改并覆盖', run: async () => { const r2 = await saveWithDraft(item, draftSaveOpts(item, { force: true })); dropBanner('conflict'); finishSave(r2, item, colChanged); } },
          { label: '另存为新版本', run: async () => {
            const before = snapshotItem(item);
            applyDraft(item);
            const copy = Object.assign({}, item, { id: SY.util.ulid(), title: item.title + '（我的版本）', createdAt: SY.util.nowISO(), useCount: 0, lastUsedAt: '' });
            copy.path = await V.allocPath(copy);
            const r3 = await V.save(copy, { force: true });
            /* 草稿已经另存出去了，原条目要还原成磁盘上的样子：
               不还原的话，内存里的原条目会一直挂着我写的内容，下一次保存就把它写回文件。 */
            revertItem(item, before);
            if (r3.ok) state.selectedId = copy.id;   // 存成了新条目，焦点就该跟过去
            dropBanner('conflict');
            finishSave(r3, copy);
            if (r3.ok) await rescan(false, true);     // 顺手把原条目跟磁盘对齐
          } },
        ],
      });
      return false;
    }
    finishSave(res, item, colChanged);
    return res.ok;
  }

  function finishSave(res, item, moved) {
    if (res.ok) {
      dropBanner('io');   // 存进去了就别再挂着「保存失败」，不然和「已保存」打架
      state.editing = false; state.draft = null; state.dirty = false;
      state.versions = null;
      recompute(true);
      renderViews(); renderList(); renderDetail();
      if (res.stale) toast('已保存，但旧文件没删掉（可能被别的程序占着），库里可能有两份');
      else toast(moved ? `已保存，并搬到「${item.collection || '未分类'}」` : '已保存');
    } else {
      handleWriteResult(res, item, () => {});
    }
  }

  function handleWriteResult(res, item, revert) {
    if (res.ok) return;
    /* 先把内存里的改动退回去：只读和冲突都不会落盘，界面不能显示一个磁盘上没有的状态。 */
    if (revert) revert();
    if (res.reason === 'readonly') { syncReadOnlyBanner(); toast('只读模式下不能保存'); return; }
    if (res.conflict) { toast('这条在别处被改过，没有覆盖；先重新扫描再试'); return; }
    pushWriteFailure(res, item);
  }

  async function writeClipboard(text) {
    try { await NL.clipboard.writeText(text); return true; }
    catch (e) { toast('复制失败：剪贴板不可用'); return false; }
  }

  /* 复制一次就算复用一次。回收站里的条目只读不写：复制可以，但不该顺手改它的文件和计数。
     写不进去（只读、冲突、磁盘满）就把计数退回去——界面上的「复用 N 次」得和磁盘上的一致。 */
  async function markUsed(item) {
    V.recordCopy();
    if (!item || item.trashed) return;
    const before = { useCount: item.useCount || 0, lastUsedAt: item.lastUsedAt };
    item.useCount = before.useCount + 1;
    item.lastUsedAt = SY.util.nowISO();
    const res = await V.save(item, { expectHash: item.hash, snapshot: false });
    if (!res.ok) { item.useCount = before.useCount; item.lastUsedAt = before.lastUsedAt; }
  }

  /* {{剪贴板}} 只在用户点了「读取剪贴板」时才读。
     剪贴板不出本机，但也不该在用户不知情的时候被读——所以这里没有「自动填」，只有点了才读。 */
  async function readClipboardVar(item) {
    if (!item) return;
    let text = '';
    try { text = await NL.clipboard.readText(); }
    catch (e) { toast('读不到剪贴板：系统没给权限'); return; }
    text = String(text || '');
    if (!text) { toast('剪贴板是空的'); return; }
    if (!state.varValues[item.id]) state.varValues[item.id] = {};
    state.varValues[item.id]['剪贴板'] = text;
    state.varsOpen[item.id] = true;   // 读到了就把面板摊开，让用户看见读进来的是什么
    renderDetail();
    toast(`已读入剪贴板里的 ${fmtCount(charsOf(text))} 字`);
  }

  /* 复制是「用」的唯一出口，所以每条路径都要说清复制的是哪一份：
     整条提炼版 / 整条原始稿 / 挑出来的几句；纯文本还是 Markdown。 */
  async function copyItem(item, mode, opts = {}) {
    const which = opts.which || (state.tab === 'raw' ? 'raw' : 'distilled');
    const own = state.varValues[item.id] || {};
    const values = valuesFor(item);   // 内置变量在这里现算：复制的那一刻是几点就填几点
    const list = unitsFor(item, which).list;
    const sel = opts.whole ? [] : segStore(item, which);
    const extra = opts.whole ? [] : extraStore(item, which);
    const runs = opts.whole ? [] : pickedRuns(item, which);

    /* 复制提示要说清楚三件事：复制的是哪一份、变量填了几个、有没有没填的。
       内置变量（日期 / 时间）不算「填了」——用户没动手，别把功劳算给他；
       {{剪贴板}} 没读就原样留着，这一件事必须说，不然后面粘出去才发现里面有个占位符。 */
    const source = which === 'raw' ? (item.raw || '') : (item.distilled || item.raw || '');
    const allVars = which === 'raw' ? [] : varsOf(source);
    const mine = allVars.filter((v) => !S.isBuiltinVar(v));
    const filledCount = mine.filter((v) => own[v] && String(own[v]).trim()).length;
    const unfilled = mine.length - filledCount;
    const clipPending = allVars.includes('剪贴板') && !(own['剪贴板'] && String(own['剪贴板']).trim());
    const base = (which === 'raw' || !(item.distilled || '').trim()) ? '已复制原始稿' : '已复制提炼版';
    let varNote = '';
    if (mine.length) {
      if (!filledCount) varNote = `（${unfilled} 个变量没填）`;
      else if (unfilled) varNote = `（已填 ${filledCount} 个，${unfilled} 个没填）`;
      else varNote = `（${filledCount} 个变量都填了）`;
    }
    const clipNote = clipPending ? '；{{剪贴板}} 还没读，原样留着' : '';

    let text, label;
    /* 挑了东西就只复制挑的：连着的几句合成原文里的一截，鼠标划出来的句子跟在后面。
       「整篇都挑上了、又没有划出来的句子」和整条是一回事，走整条那条路，提示也说得更准。 */
    const nPick = runs.length + extra.length;
    const allPicked = !opts.whole && !extra.length && list.length > 0 && sel.length >= list.length;
    if (nPick && !allPicked) {
      const body = normText(item, which);
      const parts = runs.map((r) => runText(body, r, mode, values, which));
      for (const t of extra) {
        if (which === 'raw') { parts.push(t); continue; }
        const filledT = applyVars(t, values);
        parts.push(mode === 'md' ? filledT : stripMarkdown(filledT));
      }
      text = parts.join('\n\n');
      label = `已复制所选 ${nPick} 处` + clipNote;
    } else {
      const filled = applyVars(source, values);
      if (mode === 'text' && which === 'distilled') {
        /* 纯文本走分段再拼：代码块只给代码、不给围栏。
           整段丢给 stripMarkdown 的话，```sql 的 sql 会留下来变成正文第一行，
           复制出去就多了一句没用的「sql」。原始稿永远原样，不走这条。 */
        text = blocksFor(item, 'distilled').map((b) => blockCopyText(b, 'text', values, 'distilled')).join('\n\n');
        if (!text.trim()) text = stripMarkdown(filled);
      } else {
        text = filled;
      }
      label = base + varNote + clipNote;
    }

    if (!(await writeClipboard(text))) return false;
    await markUsed(item);
    renderList(); renderDetail();
    toast(label);
    return true;
  }

  /* 鼠标停在某一段上点「只复制这一段」：挑都不用挑，点了就走。 */
  async function copyOneSeg(item, i) {
    const which = activeWhich();
    const blocks = blocksFor(item, which);
    const b = blocks[i];
    if (!b) return;
    const text = blockCopyText(b, 'text', valuesFor(item), which);
    if (!(await writeClipboard(text))) return false;
    await markUsed(item);
    renderList(); renderDetail();
    toast('已复制这一段');
    return true;
  }

  async function useRawAsDistilled(item) {
    openOverlay({
      type: 'confirm',
      title: '用原始稿替换提炼稿？',
      text: '提炼稿会被原始稿原文覆盖，替换前会留一个版本，随时能退回。',
      buttons: [
        { label: '取消', run: () => closeOverlay() },
        { label: '替换', kind: 'primary', run: async () => {
          const before = snapshotItem(item);
          item.distilled = item.raw; item.needsReview = false; item.updatedAt = SY.util.nowISO();
          const res = await V.save(item, { expectHash: item.hash });
          closeOverlay(); handleWriteResult(res, item, () => revertItem(item, before)); state.versions = null; renderDetail(); if (res.ok) toast('已用原始稿替换');
        } },
      ],
    });
  }

  /* 把挑出来的几段原样存成这条的提炼版。
     这是「长文怎么变成能复用的东西」的主路：不是让模型猜你要哪几句，而是你自己挑，
     挑完一键存下来——以后打开这条，直接看到的就是那几句。原始稿一个字不动。 */
  async function savePickedAsDistilled(item) {
    if (V.readOnly || item.trashed) { toast('这条现在不能改'); return; }
    const which = activeWhich();
    const picked = pickedTexts(item, which);
    if (!picked.length) { toast('先挑出要用的几段'); return; }
    const text = picked.join('\n\n').trim();
    if (!text) { toast('挑出来的东西是空的'); return; }
    const hasOld = !!(item.distilled && item.distilled.trim());

    const run = async () => {
      const before = snapshotItem(item);
      item.distilled = text;
      item.needsReview = false;
      item.updatedAt = SY.util.nowISO();
      const res = await V.save(item, { expectHash: item.hash });
      if (!res.ok) {
        revertItem(item, before);
        if (res.conflict) { toast('这条在别处被改过，没有覆盖；先重新扫描再试'); return; }
        pushWriteFailure(res, item, { lead: '没存成提炼版', tail: '挑出来的那几段还在，可以先复制走。', copyText: text, onRetry: () => savePickedAsDistilled(item) });
        return;
      }
      clearSeg(item, which);
      const s = window.getSelection ? window.getSelection() : null;
      if (s && s.removeAllRanges) s.removeAllRanges();
      state.versions = null;
      state.tab = 'distilled';
      recompute(true);
      renderViews(); renderList(); renderDetail();
      toast(hasOld ? '已存成新的提炼版，旧版本留在「版本」里' : '已存成提炼版');
    };

    if (!hasOld) { await run(); return; }
    openOverlay({
      type: 'confirm',
      title: '用挑出来的这几段替换提炼稿？',
      text: '现在的提炼稿会被换掉，替换前会留一个版本，随时能退回。原始稿不动。',
      buttons: [
        { label: '取消', run: () => closeOverlay() },
        { label: '替换', kind: 'primary', run: async () => { closeOverlay(); await run(); } },
      ],
    });
  }

  async function clearReview(item) {
    item.needsReview = false;
    const res = await V.save(item, { expectHash: item.hash, snapshot: false });
    handleWriteResult(res, item, () => { item.needsReview = true; });
    recompute(true);
    renderViews(); renderList(); renderDetail();
    toast('已标为复核完成');
  }

  /* 标题留空时从第一行取：去掉 markdown 记号和句末标点，太长就截断加省略号。
     规则本身在 derive.js 里（粘贴即存也用同一套），这里只是界面这边的入口。 */
  /* 自动标题一律先过一遍打码：标题会变成文件名，文件名会出现在资源管理器、备份和 git 里，
     真密钥漏在文件名里比漏在正文里更难发现。 */
  function deriveTitle(raw) { return SY.Derive.title(maskSecrets(String(raw || ''))); }

  /* 存一条：弹窗里只有一个内容框。
     标题、类型、标签、集合用户一个都没填——这里按本地规则先补个大概，
     摘要、提炼稿、分组留给后台的 AI（没连模型就空着，列表里会显示正文第一行）。 */
  async function saveNew() {
    /* 只读时按钮本来就置灰了，这里再兜一层：置灰的按钮挡不住键盘回车和别处的调用。 */
    if (V.readOnly) { toast('库是只读的，存不进去'); return; }
    const el = $('#new-raw');
    const raw = el ? (el.value || '').trim() : '';
    if (!raw) { toast('先粘点内容进来'); if (el) el.focus(); return; }
    const hits = detectSecrets(raw);
    const slot = $('#secret-slot');
    if (hits.length && slot && slot.querySelector('.secret-alert')) {
      toast('检测到疑似敏感信息，先处理一下');
      return;
    }
    const dEl = $('#new-distilled');
    const distilled = dEl ? (dEl.value || '').trim() : '';
    await createItem(raw, distilled, (item) => finishNew(item, distilled));
  }

  /* 把一条内容落盘。弹窗和存模式共用这一段：存完之后要干什么，各自传 onDone。
     写不进去时内容哪儿也不去——留在输入框里，横幅里能重试、也能先复制走。 */
  async function createItem(raw, distilled, onDone) {
    const tags = SY.Derive.pickTags(raw, tagCounts(), 4);
    const item = {
      id: SY.util.ulid(),
      title: deriveTitle(raw) || '未命名',
      summary: '',
      type: SY.Derive.guessType(raw),
      collection: SY.Derive.pickCollection(raw, tags, { collections: collections(), items: V.items }),
      tags,
      source: '手动粘贴',
      lang: 'zh',
      starred: false, archived: false, needsReview: !distilled,
      createdAt: SY.util.nowISO(), updatedAt: SY.util.nowISO(),
      lastUsedAt: '', useCount: 0,
      distilled, raw,
      hash: '', mtime: 0, size: 0,
    };
    item.path = await V.allocPath(item);
    const res = await V.save(item, { force: true, snapshot: false });
    if (!res.ok) {
      /* 重试得带上「存完之后那一套」：默认的重试只负责把文件写进去，
         输入框还开着，用户很可能再点一次「存进去」，于是多出一条重复的。 */
      pushWriteFailure(res, item, {
        tail: '内容还在输入框里，可以先复制走。',
        onRetry: async () => {
          /* 上次没建出来的集合文件夹，重试时得重新分配一次路径才会再建一遍；
             直接拿旧路径再存，文件夹还是不存在，永远是同一个错。 */
          item.path = await V.allocPath(item);
          const r2 = await V.save(item, { force: true, snapshot: false });
          if (!r2.ok) { pushWriteFailure(r2, item, { lead: '还是保存失败', tail: '内容还在输入框里，可以先复制走。' }); toast('还是写不进去'); return; }
          dropBanner('io');
          onDone(item);
        },
      });
      return;
    }
    onDone(item);
  }

  function finishNew(item, distilled) {
    V.recordCapture('paste');
    closeOverlay();
    state.view = distilled ? 'all' : 'inbox';
    recompute();
    state.selectedId = item.id;
    state.tab = defaultTab(item);
    renderViews(); renderList(); renderDetail();
    toast(distilled ? '已存入，提炼稿也一起放好了' : (aiReady() ? '已存好，AI 正在后台整理…' : '已存入收件箱'));
    enqueueAI(item.id);
  }

  /* ───────── 自动整理（可选，默认关） ─────────
     密钥只放在两处：内存（这次会话），或应用自己的存储（勾了「记住密钥」）。
     绝不写进库文件夹——库是要 git init、要丢网盘的东西。
     storage 的 key 只能由字母、数字、下划线、连字符组成：带点的会被 Neutralino 当场拒掉，
     而这里又是悄悄 catch 的——「记住密钥」会看着像记住了，其实什么都没写。 */
  const AI_KEY_STORE = 'shiyi_aiKey';

  function aiCfg() {
    const a = (V.config && V.config.ai) || {};
    return {
      enabled: !!a.enabled,
      baseUrl: a.baseUrl || SY.AI.DEFAULT_BASE,
      model: a.model || '',
      rememberKey: !!a.rememberKey,
      apiKey: SY.AI.sessionKey || '',
      timeoutMs: a.timeoutMs || 20000,
    };
  }

  async function loadAiKey() {
    try { SY.AI.sessionKey = (await NL.storage.getData(AI_KEY_STORE)) || ''; }
    catch (e) { SY.AI.sessionKey = ''; }
  }
  async function persistAiKey(key) {
    SY.AI.sessionKey = key || '';
    if (!key) {
      try { await NL.storage.removeData(AI_KEY_STORE); } catch (e) { /* 本来就没存，删不到不算错 */ }
      return true;
    }
    try { await NL.storage.setData(AI_KEY_STORE, key); return true; }
    catch (e) { return false; }   // 存不住就只在这次会话里有效，调用方得把这句话说给用户听
  }

  async function saveAiSettings() {
    const val = (id) => { const el = $(id); return el ? (el.value || '').trim() : ''; };
    const base = val('#ai-base') || SY.AI.DEFAULT_BASE;
    const model = val('#ai-model');
    const key = val('#ai-key');
    const remember = !!($('#ai-remember') && $('#ai-remember').checked);
    V.config.ai = Object.assign({}, V.config.ai, { enabled: true, baseUrl: base, model, rememberKey: remember });
    await V.saveConfig();
    let stored = true;
    if (remember) stored = await persistAiKey(key);
    else { await persistAiKey(''); SY.AI.sessionKey = key; }   // 没勾「记住」也照样在这次会话里能用
    state.aiStatus = stored ? '已保存' : '设置已保存，但密钥没存住：关掉这个窗口后得重新填';
    return true;
  }

  /* 测试连接：全程不重画设置页——只改状态那一行、模型胶囊和页脚说明。
     以前是「重画 → 等 → 再重画」，浮层的入场动画被放了两遍，页面就闪两下。 */
  async function testAi() {
    await saveAiSettings();
    const btn = document.querySelector('#overlay-slot [data-act="ai-test"]');
    if (btn) btn.disabled = true;   // 连点两下会发两次请求，第二次还把第一次的结果盖掉
    setAiStatus('正在连接…');
    let r;
    try { r = await SY.AI.test(aiCfg()); }
    finally { if (btn && document.contains(btn)) btn.disabled = false; }
    if (r.ok) {
      state.aiModels = r.models;
      /* 模型名单存进配置：下次打开设置，模型就摆在那儿可以直接点，不用再连一次。 */
      const next = Object.assign({}, V.config.ai, { models: r.models.slice(0, 60) });
      /* 用户填的地址少了 /v1 之类的时候，真正连上的可能是另一种写法：直接替他把地址改对。 */
      let fixed = '';
      if (r.base && r.base !== SY.AI.normalizeBase(aiCfg().baseUrl)) {
        next.baseUrl = r.base;
        fixed = '，地址已自动补全';
        const base = $('#ai-base');
        if (base) { base.value = r.base; base.dispatchEvent(new Event('input', { bubbles: true })); }
      }
      let picked = '';
      if (!next.model && r.models.length) { next.model = r.models[0]; picked = r.models[0]; }
      V.config.ai = next;
      await V.saveConfig();
      const model = $('#ai-model');
      if (model && picked) { model.value = picked; model.dispatchEvent(new Event('input', { bubbles: true })); }
      state.aiStatus = (r.models.length ? `连上了，${r.models.length} 个模型可选` : '连上了，但这个服务上一个模型都没有') + fixed;
    } else {
      state.aiStatus = '没连上：' + r.error;
    }
    paintAiSettings();
    return r;
  }

  /* ───────── 粘贴即存：粘完就存，不弹窗 ─────────
     标题、类型、标签、集合由本地规则补（见 derive.js）；摘要和提炼稿留给 AI（如果开了）。
     只有一种情况必须停下来问：内容里有疑似密钥 / 手机号 / 身份证号——那种内容不能悄悄落盘。 */
  async function quickCapture(text, opts = {}) {
    if (V.readOnly) { toast('库是只读的，存不进去'); return; }
    const body = String(text || '').trim();
    if (!body) return;
    if (detectSecrets(body).length) {
      openOverlay({ type: 'new', raw: body, secretFirst: true });
      return;
    }
    const tags = SY.Derive.pickTags(body, tagCounts(), 4);
    const item = {
      id: SY.util.ulid(),
      title: deriveTitle(body) || '未命名',
      summary: '',
      type: SY.Derive.guessType(body),
      collection: SY.Derive.pickCollection(body, tags, { collections: collections(), items: V.items }),
      tags,
      source: opts.source || '手动粘贴',
      lang: 'zh',
      starred: false, archived: false, needsReview: true,
      createdAt: SY.util.nowISO(), updatedAt: SY.util.nowISO(),
      lastUsedAt: '', useCount: 0,
      distilled: '', raw: body,
      hash: '', mtime: 0, size: 0,
    };
    item.path = await V.allocPath(item);
    const res = await V.save(item, { force: true, snapshot: false });
    if (!res.ok) {
      /* 写不进去也不能把内容丢了：横幅里能重试，也能一键复制走。 */
      pushWriteFailure(res, item, {
        lead: '没存进去',
        tail: '内容还在，可以先复制走。',
        copyText: body,
        onRetry: async () => {
          item.path = await V.allocPath(item);
          const r2 = await V.save(item, { force: true, snapshot: false });
          if (!r2.ok) { pushWriteFailure(r2, item, { lead: '还是存不进去', tail: '内容还在，可以先复制走。', copyText: body }); return; }
          dropBanner('io');
          afterQuickCapture(item);
        },
      });
      return;
    }
    afterQuickCapture(item);
  }

  function afterQuickCapture(item) {
    V.recordCapture('paste');
    state.flashIds.add(item.id);
    setTimeout(() => { state.flashIds.delete(item.id); }, 1600);
    /* 存模式下不把人拽去「取」：存完接着存，队列里能看见它。 */
    if (state.pane === 'save') {
      recompute();
      renderViews(); renderList(); paintQueue();
      toast(aiReady() ? '已存好，AI 正在后台整理…' : '已存好', [
        { label: '撤销', run: () => undoCapture(item) },
        { label: '去看看', run: () => openInUse(item.id) },
      ]);
      enqueueAI(item.id);
      return;
    }
    focusItem(item.id);
    renderViews();
    const aiOn = aiReady();
    const auto = [];
    if (item.collection) auto.push('集合');
    if ((item.tags || []).length) auto.push('标签');
    toast(
      aiOn ? '已存好，AI 正在后台整理…' : (auto.length ? `已存好，${auto.join('和')}是自动补的` : '已存好'),
      [
        { label: '撤销', run: () => undoCapture(item) },
        { label: '改一下', run: () => { focusItem(item.id); startEdit(item); } },
      ]
    );
    enqueueAI(item.id);
  }

  async function undoCapture(item) {
    const it = itemById(item.id);
    if (!it || it.trashed) { toast('这条已经不在了'); return; }
    const res = await V.trash(it);
    if (!res.ok) { toast('撤销失败，这条还留着'); return; }
    state.pending.delete(it.id);
    if (state.selectedId === it.id) state.selectedId = null;
    recompute();
    renderViews(); renderList(); renderDetail(); paintQueue();
    toast('已撤销，放进回收站了');
  }

  /* ───────── 后台整理 ─────────
     存进去之后不用等：这条先按本地规则落盘，AI 在后台慢慢补标题、摘要、标签、类型、集合、
     提炼稿和「这几句是一组」的推荐。下次回来就能直接挑、直接用。
     一条一条来，不并发——本机模型并发只会互相抢。连续失败三次就停下来，
     留一条横幅（重试 / 去设置），不把错误码甩到用户脸上；已经存好的条目一个都不受影响。 */
  const AIQ = { queue: [], running: false, runningId: '', fails: 0, lastError: '', paused: false };

  function aiReady() {
    const c = aiCfg();
    return !!(c.enabled && c.model);
  }
  function aiPendingCount() { return AIQ.queue.length + (AIQ.running ? 1 : 0); }

  /* 顶栏那颗 AI 状态：一直摆在那儿——没接就直说「没接」，点一下进设置。
     以前只有设置里一个「后台整理（可选）」的开关，没接的时候界面上一个字都没有，
     用户根本不知道这东西存在，更不知道去哪开。
     （名字还叫 paintAiPill：队列那几处都按这个名字叫它。） */
  function paintAiPill() { paintAiEntry(); }

  function paintAiEntry() {
    const el = $('#ai-entry');
    if (!el) return;
    const n = aiPendingCount();
    let cls = 'off';
    let text = 'AI 没接 · 点这里接入';
    if (AIQ.paused) { cls = 'bad'; text = 'AI 整理停了 · 点这里处理'; }
    else if (n) { cls = 'busy'; text = `AI 正在整理 · 还剩 ${n} 条`; }
    else if (aiReady()) { cls = 'on'; text = 'AI 已接好 · 后台整理'; }
    el.className = 'ai-entry ' + cls;
    /* 「 · 」后面那半句是补充说明：窗口一窄就收起来，把地方让给搜索框（见样式表 1180px 那条）。 */
    const cut = text.indexOf(' · ');
    const head = cut > 0 ? text.slice(0, cut) : text;
    const tail = cut > 0 ? text.slice(cut) : '';
    el.innerHTML = `${I.spark}<span>${head}${tail ? `<span class="ai-long">${tail}</span>` : ''}</span>`;
  }

  function enqueueAI(id, opts) {
    if (!id || !aiReady()) return;
    if (AIQ.runningId === id || AIQ.queue.some((q) => q.id === id)) return;
    AIQ.queue.push({ id, force: !!(opts && opts.force) });
    paintAiPill();
    pumpAI();
  }

  function pauseAI() {
    AIQ.paused = true;
    pushBanner({
      key: 'ai', kind: 'warn', sticky: true,
      text: `AI 整理先停下了：连着几次没成功（${AIQ.lastError || '连不上'}）。已经存好的条目不受影响。`,
      actions: [
        { label: '重试', run: () => resumeAI() },
        { label: '去设置', run: () => { openSettings(); } },
      ],
    });
  }
  function resumeAI() {
    AIQ.paused = false; AIQ.fails = 0; AIQ.lastError = '';
    dropBanner('ai');
    paintAiPill();
    pumpAI();
  }

  async function pumpAI() {
    if (AIQ.running || AIQ.paused) return;
    const job = AIQ.queue.shift();
    if (!job) { paintAiPill(); return; }
    AIQ.running = true;
    AIQ.runningId = job.id;
    paintAiPill();
    try { await organizeItem(job.id, job.force); }
    catch (e) { /* organizeItem 自己把失败记在 AIQ 里了 */ }
    AIQ.running = false;
    AIQ.runningId = '';
    paintAiPill();
    if (AIQ.queue.length && !AIQ.paused) setTimeout(pumpAI, 200);
  }

  /* 整理一条。原始稿先落盘，整理结果回来再补进去；
     这期间条目被改过就不覆盖——用户亲手改的永远优先。
     文稿（AI 输出、方案）只许模型「原样摘几句」，不许它替用户改写（提示词在 ai.js 里）。
     提炼稿只补空的：用户自己写的、挑出来的，AI 不许覆盖。 */
  async function organizeItem(id, force) {
    const it0 = itemById(id);
    if (!it0 || it0.trashed || V.readOnly) return;
    const cfg = aiCfg();
    if (!cfg.model) return;
    if (!force && it0.aiDone && it0.aiSig === sigOf(it0.raw)) return;
    const stamp = it0.updatedAt;
    const autoTitle = deriveTitle(it0.raw);
    const isDoc = it0.type === 'doc' || S.lenClass(it0) === 'long';
    /* 列表和存模式里的队列都要跟着这条的状态走：「整理中」→「已整理好」。 */
    const paint = () => { renderList(); paintQueue(); };
    state.pending.add(id);
    paint();
    const r = await SY.AI.organize({ raw: it0.raw, units: unitsFor(it0, 'raw').list }, {
      tags: tagCounts().map(([t]) => t),
      collections: collections().map(([c]) => c),
    }, cfg, { doc: isDoc });
    state.pending.delete(id);
    const it = itemById(id);
    if (!it || it.trashed) { paint(); return; }
    if (!r.ok) {
      AIQ.fails += 1;
      AIQ.lastError = r.error || '';
      paint();
      if (AIQ.fails >= 3 && !AIQ.paused) pauseAI();
      return;
    }
    AIQ.fails = 0;
    const editing = state.editing && state.draft && state.draft.id === id;
    if (it.updatedAt !== stamp || editing) { paint(); return; }
    const d = r.data;
    const before = snapshotItem(it);
    const got = [];
    if (d.title && (!it.title || it.title === autoTitle)) { it.title = d.title; got.push('标题'); }
    if (d.summary && !it.summary) { it.summary = d.summary; got.push('摘要'); }
    if (d.type && d.type !== it.type) { it.type = d.type; got.push('类型'); }
    if (d.collection && !it.collection) { it.collection = d.collection; got.push('集合'); }
    if (d.tags.length) {
      const merged = (it.tags || []).slice();
      let added = 0;
      for (const t of d.tags) if (!merged.includes(t) && merged.length < 8) { merged.push(t); added++; }
      if (added) { it.tags = merged; got.push('标签'); }
    }
    if (d.distilled && !(it.distilled && it.distilled.trim())) { it.distilled = d.distilled; got.push('提炼稿'); }
    if (it.distilled && it.distilled.trim()) it.needsReview = false;
    it.aiGroups = d.groups || [];
    it.aiSig = sigOf(it.raw);
    it.aiDone = true;
    if (!got.length && !it.aiGroups.length) { paint(); return; }
    it.updatedAt = SY.util.nowISO();
    const res = await V.save(it, { expectHash: it.hash, snapshot: got.length > 0, rehome: before.collection !== it.collection });
    if (!res.ok) {
      /* 写不进去就当没整理过：内存里也退回去，下次启动还会再排一次。 */
      revertItem(it, before);
      it.aiGroups = before.aiGroups; it.aiSig = before.aiSig; it.aiDone = before.aiDone;
      paint();
      return;
    }
    recompute(true);
    renderViews(); paint(); renderDetail();
    if (state.selectedId === id) toast(`AI 整理好了：${got.length ? got.join('、') : '补了分组'}`);
  }

  /* 把还没整理过的条目排进队列（启动时自动跑一遍；设置里也能手动再排一次）。 */
  function requeuePending(force) {
    if (!aiReady()) return 0;
    const list = V.items.filter((i) => !i.trashed && (force || !i.aiDone || i.aiSig !== sigOf(i.raw)));
    list.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    const batch = list.slice(0, 300);   // 一次最多排 300 条，免得刚开机就把接口打爆
    for (const it of batch) enqueueAI(it.id, { force: !!force });
    return batch.length;
  }

  async function seedSamples() {
    const samples = [
      {
        title: '以审稿人视角挑论文毛病',
        summary: '帮我用审稿人的眼睛把论文的毛病一条条挑出来，别客气',
        type: 'prompt', collection: '论文', tags: ['论文', '审稿', '学术写作'],
        distilled: `你现在是 {{venue}} 的审稿人，请以挑剔但讲道理的方式审这篇论文。

论文摘要：
{{paper_abstract}}

请按下面几块给出意见，每条都要指到具体位置：
1. 贡献是否成立（增量在哪、和已有工作比差在哪）
2. 方法是否自洽（假设、实验设计、结论是否对得上）
3. 实验是否撑得住结论（缺哪些对照、指标是否选得合理）
4. 写作问题（哪段读不懂、哪句在打太极）

最后给一个总体判断：接收 / 小修 / 大修 / 拒稿，并说明最关键的那一条理由。`,
        raw: `你现在是顶会的审稿人，请以挑剔但讲道理的方式审这篇论文。论文摘要是：……请按下面几块给出意见：1. 贡献是否成立；2. 方法是否自洽；3. 实验是否撑得住结论；4. 写作问题。最后给一个总体判断：接收/小修/大修/拒稿，并说明最关键的那一条理由。`,
      },
      {
        title: '把口语想法整理成能发给别人的话',
        summary: '我脑子里一堆零碎想法，帮我理成一段别人一看就懂的说明',
        type: 'prompt', collection: '写作', tags: ['写作', '整理', '沟通'],
        distilled: `我把想法零碎地说给你，你帮我整理成一段能直接发给 {{对方}} 的说明。

要求：
- 先用一句话说清「这件事是什么、为什么要做」
- 再列 3 条以内的要点，每条一行，别写长句
- 结尾给一个明确的下一步（要对方做什么）
- 不要加我没说过的事实

我的零碎想法：
{{想法}}`,
        raw: `我把想法零碎地说给你，你帮我整理成一段能直接发给别人看的说明。要求：先用一句话说清这件事是什么、为什么要做；再列 3 条以内的要点，每条一行；结尾给一个明确的下一步。不要加我没说过的事实。`,
      },
      {
        title: '给一段代码写「为什么这么写」的注释',
        summary: '不是解释这行干什么，而是解释当初为什么这么选',
        type: 'prompt', collection: '代码', tags: ['代码', '注释', '可读性'],
        distilled: `给下面这段代码补注释，但只写「为什么」，不写「是什么」。

规则：
- 变量名、函数名已经能说明的，一律不注
- 只在下面三种地方写：取舍（为什么不用另一种写法）、坑（哪里容易改错）、外部约束（为什么必须这么写）
- 每条注释不超过一行，能删掉就删掉

代码：
\`\`\`
{{code}}
\`\`\``,
        raw: `给下面这段代码补注释，但只写「为什么」，不写「是什么」。规则：变量名函数名已经能说明的不注；只在取舍、坑、外部约束三种地方写；每条不超过一行。代码：……`,
      },
    ];
    for (const s of samples) {
      const item = Object.assign({
        id: SY.util.ulid(), source: '示例', lang: 'zh',
        starred: false, archived: false, needsReview: false,
        createdAt: SY.util.nowISO(), updatedAt: SY.util.nowISO(),
        lastUsedAt: '', useCount: 0, hash: '', mtime: 0, size: 0,
      }, s);
      item.path = await V.allocPath(item);
      await V.save(item, { force: true, snapshot: false });
    }
    V.config.seeded = true;
    await V.saveConfig();
    closeOverlay();
    state.view = 'all';
    recompute();
    renderViews(); renderList(); renderDetail();
    toast('已放入 3 条示例，可以随时删掉');
  }

  /* force：用户亲口要求重扫（批量冲突横幅的「重新扫描库」、冲突横幅的「重新载入别人的版本」）时为真——不看索引缓存，
     每个文件都重读一遍。自动监听触发的重扫不带它，否则一万条的库会被反复全量重读。
     冲突横幅里那句「重新扫描库」要是只走增量扫描，而对方的改动恰好没改变
     修改时间和字节数，用户点了等于没点：界面上永远是旧内容，再存还是冲突。 */
  /* 库在磁盘上的「样子」：每条目的 id + 内容哈希 + 路径 + 修改时间。
     两次扫描的指纹一样，就说明磁盘上什么都没变——界面不需要重画。
     指纹不看顺序：自己刚写过一个文件，目录枚举的顺序就可能变（实测同一份内容两次扫描，
     刚写过的那条会从第 13 位换到第 12 位），而列表的顺序是按内容排的，不看扫描顺序。 */
  function vaultShape() {
    const sig = (arr) => (arr || []).map((i) => [i.id, i.hash, i.path, i.mtime].join('\u0001')).sort().join('\u0002');
    return [sig(V.items), sig(V.trashed), sig(V.broken)].join('\u0003');
  }

  async function rescan(notify, force) {
    const before = new Map(V.items.map((i) => [i.id, i.hash]));
    const shapeBefore = vaultShape();
    await V.scan(force ? { force: true } : undefined);
    /* 自己刚写的那几条不算「有变化」：扫描和写入撞在一起时，before 可能是写入前的快照，
       会把自己刚存的东西当成外部改动报出来（闪烁、横幅都是假的）。
       按哈希认：磁盘上现在正是我写的那份才算自己写的，别人随后又改过就仍然会报。 */
    const changed = V.items.filter((i) => before.get(i.id) !== i.hash && V.ownHash(i.id) !== i.hash);
    for (const it of changed) state.flashIds.add(it.id);
    if (changed.length) setTimeout(() => { state.flashIds.clear(); }, 1600);
    recompute(true);
    /* 自动监听触发的重扫（用户没点任何东西）：磁盘上什么都没变就别重画。
       重画会把焦点所在的按钮整个换掉——自己刚复制一条（写了 use_count）、
       或者只是有人碰了一下文件夹，600 毫秒后焦点就掉回 body，键盘用户得从头 Tab 一遍。
       用户亲口要求的重扫（那两条横幅里的按钮）照旧重画。 */
    if (notify || force || vaultShape() !== shapeBefore) {
      renderViews(); renderList();
      /* 正在编辑时不要重画详情：重画会把编辑框整个换掉，光标和焦点都没了，
         用户正打字就断在那儿。外部改动留到保存时用冲突横幅去处理。 */
      if (!state.editing) renderDetail();
    }
    if (notify) toast(changed.length ? `已重新扫描，${changed.length} 条有变化` : '已是最新');
    return changed.map((i) => i.id);
  }

  async function exportJSON() {
    try {
      const json = await V.exportJSON();
      const path = await NL.os.showSaveDialog(`导出${appName()}`, { defaultPath: `${appName()}导出.json`, forceOverwrite: true });
      if (!path) return;
      await NL.filesystem.writeFile(path, json);
      toast('已导出 ' + V.items.length + ' 条');
    } catch (e) { toast('导出失败：' + (e && e.message || e)); }
  }

  /* 导入：读一份导出文件，把库里没有的条目补进来。
     库里已经有的（同一个 id，或者原始稿和提炼稿一字不差）一律跳过、不覆盖——
     备份多半是旧的，盖掉现在写好的那条就找不回来了。
     真的导进来了才关掉设置：人要的是看见多出来的那几条。 */
  async function importJSON() {
    if (V.readOnly) { toast('这个库现在是只读的，导入要写文件，先换个能写的文件夹'); return; }
    let picked;
    try {
      picked = await NL.os.showOpenDialog(`导入${appName()}`, { filters: [{ name: `${appName()}导出`, extensions: ['json'] }] });
    } catch (e) { toast('打不开文件选择框：' + (e && e.message || e)); return; }
    const path = Array.isArray(picked) ? picked[0] : picked;
    if (!path) return;
    let text;
    try { text = await NL.filesystem.readFile(path); }
    catch (e) { toast('读不了这个文件：' + (e && e.message || e)); return; }

    const res = await V.importJSON(text);
    if (!res || !res.ok) {
      const why = {
        readonly: '这个库现在是只读的，导入要写文件，先换个能写的文件夹',
        badjson: '这不是一份 JSON 文件——要选的是导出时存下来的那个 .json',
        notshiyi: `这份 JSON 不是${appName()}导出的（里面没有条目列表）`,
      }[res && res.reason] || '导入失败';
      toast(why);
      return;
    }

    if (res.added) {
      V.recordCapture('import');
      closeOverlay();
      recompute(true); renderViews(); renderList(); renderDetail();
    }
    const parts = [];
    if (res.added) parts.push(`已导入 ${res.added} 条`);
    if (res.skipped) parts.push(`跳过 ${res.skipped} 条（库里已经有了）`);
    if (res.failed) parts.push(`${res.failed} 条没写进去${res.firstError ? '（' + String(res.firstError).slice(0, 60) + '）' : ''}`);
    if (!parts.length) parts.push('这份文件里没有条目');
    toast(parts.join('，'));
  }

  async function openFolder() {
    try { await NL.os.open(V.root); } catch (e) { toast('打不开文件夹'); }
  }

  function openSettings() { openOverlay({ type: 'settings' }); }

  async function saveNote() {
    const input = $('#note-input');
    const text = input ? input.value.trim() : '';
    if (!text) { toast('写一句再记'); return; }
    const ok = await V.addNote(text);
    /* 写不进去就别关窗：那一句是用户刚写的，关掉就跟着窗口一起没了。 */
    if (!ok) { toast('没写进去：库文件夹不可写，这句还在框里'); if (input) input.focus(); return; }
    closeOverlay();
    toast('记下了');
  }

  /* 库打开之后界面要跟着换：横幅、情境、选中项、渲染进度都是上一个库的。 */
  function afterVaultOpen() {
    syncReadOnlyBanner();
    normalizeContexts();
    state.selectedId = null;
    state.lastOp = null;   // 换了库，上一次批量改动的撤销不能跟到新库上去
    resetDetailState();    // 情境、渲染进度、命中位置、查找条、编辑授权都是上一个库的
    clearChecked();
    recompute();
    renderAll();
    watchVault();
    requeuePending();
  }

  /* ───────── 事件委托 ───────── */
  function bindEvents() {
    /* 划选之后浮出「挑出所选」；滚动、收起选区都要收掉它——
       它量的是当时的位置，页面一动就指错地方。 */
    document.addEventListener('mouseup', () => { setTimeout(showPickPop, 0); });
    document.addEventListener('scroll', hidePickPop, true);
    /* Shift+点句子是「连选」，不是「选文字」：不让浏览器把这一段顺手拉进选区。 */
    document.addEventListener('mousedown', (ev) => {
      if (!ev.shiftKey || !ev.target || !ev.target.closest) return;
      if (ev.target.closest('[data-act="toggle-unit"], [data-act="pick-block"]')) ev.preventDefault();
    });

    /* 把 .md / .txt 拖进窗口 = 粘贴即存，来源记成文件名。
       只读纯文本，别的一概不碰（docx / pdf 那些请自己复制进来）。 */
    if (!document.querySelector('.drop-hint')) {
      const dh = document.createElement('div');
      dh.className = 'drop-hint';
      dh.innerHTML = `<div class="dh-box">${I.download}<span>松手就存成一条</span></div>`;
      document.body.appendChild(dh);
    }
    let dragDepth = 0;
    const hasFiles = (ev) => !!(ev.dataTransfer && Array.from(ev.dataTransfer.types || []).includes('Files'));
    document.addEventListener('dragenter', (ev) => {
      if (!hasFiles(ev)) return;
      ev.preventDefault();
      dragDepth += 1;
      document.body.classList.add('dropping');
    });
    document.addEventListener('dragover', (ev) => {
      if (!hasFiles(ev)) return;
      ev.preventDefault();
      ev.dataTransfer.dropEffect = 'copy';
    });
    document.addEventListener('dragleave', () => {
      dragDepth = Math.max(0, dragDepth - 1);
      if (!dragDepth) document.body.classList.remove('dropping');
    });
    document.addEventListener('drop', async (ev) => {
      dragDepth = 0;
      document.body.classList.remove('dropping');
      const files = ev.dataTransfer && ev.dataTransfer.files ? Array.from(ev.dataTransfer.files) : [];
      if (!files.length) return;
      ev.preventDefault();
      const ok = files.filter((f) => /\.(?:md|markdown|txt|text)$/i.test(f.name || ''));
      if (!ok.length) { toast('只认 .md 和 .txt 这类纯文本文件'); return; }
      for (const f of ok) {
        let text = '';
        try { text = await f.text(); } catch (err) { toast(`读不了 ${f.name}`); continue; }
        if (!text.trim()) { toast(`${f.name} 是空的`); continue; }
        await quickCapture(text, { source: '文件 ' + f.name });
      }
    });

    document.addEventListener('click', async (e) => {
      const el = e.target.closest('[data-act]');
      if (!el) return;
      if (el.disabled) return;   // 只读时置灰的按钮不该有任何反应
      const act = el.dataset.act;
      const item = selected();

      if (act === 'overlay-bg' && e.target !== el) return;

      switch (act) {
        case 'overlay-bg': if (state.overlay && state.overlay.type !== 'vault-lost') closeOverlay(); break;
        case 'close-overlay': {
          /* 库打不开那个框关不得：关了就只剩一个空界面，没地方可去 */
          const o = state.overlay;
          if (o && o.type === 'vault-lost') break;
          if (o && o.back) { openOverlay(o.back); break; }
          closeOverlay();
          break;
        }
        case 'nav': setView(el.dataset.view); closeViews(); break;
        case 'toggle-views': state.viewsOpen = !state.viewsOpen; renderViews(); break;
        case 'select': selectItem(el.dataset.id); break;
        /* 行内复制：短内容最高频的动作是「复制走」，不必点开。变量按现在填的来，没填会如实提示。 */
        case 'row-copy': { const it = itemById(el.dataset.id); if (it) await copyItem(it, 'text', { whole: true, which: 'distilled' }); break; }
        case 'toggle-weak': state.weakOpen = !state.weakOpen; renderList(); break;
        case 'load-more': state.listLimit += 120; renderList(); break;
        case 'clear-query': clearQuery(); break;
        case 'save-ctx': openOverlay({ type: 'ctx-save' }); break;
        case 'clear-ctx': if (state.ctx) applyContext(state.ctx); break;
        case 'apply-ctx': closeViews(); applyContext(el.dataset.id); break;
        case 'del-ctx': closeViews(); deleteContext(el.dataset.id); break;
        case 'ctx-save-go': { const n = $('#ctx-name'); await saveContext(n ? n.value : ''); break; }
        case 'ac-pick': acPick(Number(el.dataset.i)); break;
        case 'remove-chip': {
          const token = el.dataset.token;
          const next = state.query.split(/\s+/).filter((t) => t !== token).join(' ');
          setQuerySilently(next); break;
        }
        case 'toggle-filter':
          state.filterOpen = !state.filterOpen;
          if (!state.filterOpen) state.filterText = '';
          renderList();
          break;
        case 'filter-pick': toggleToken(el.dataset.token); break;
        case 'clear-filters': clearFilters(); break;
        case 'open-tags': openTagManager(); break;
        case 'tag-mode': setTagMode(el.dataset.mode || 'list', null); break;
        case 'tag-rename': setTagMode('rename', el.dataset.tag); break;
        case 'tag-rename-go': goRename(); break;
        case 'tag-merge': setTagMode('merge', el.dataset.tag); break;
        case 'tag-merge-pick': {
          const m = state.tagMgr;
          if (m) { m.to = el.dataset.to; renderOverlay(); }
          break;
        }
        case 'tag-merge-go': goMerge(); break;
        case 'tag-remove': askRemoveTag(el.dataset.tag); break;
        case 'check': toggleCheck(el.dataset.id, e.shiftKey); break;
        case 'bulk-all': for (const id of shownIds()) state.checked.add(id); renderList(); break;
        case 'bulk-clear': clearChecked(); renderList(); break;
        case 'bulk-move': openOverlay({ type: 'bulk-move' }); break;
        case 'bulk-move-go': goBulkMove(); break;
        case 'bulk-tag': openOverlay({ type: 'bulk-tag' }); break;
        case 'bulk-tag-go': goBulkTag(); break;
        case 'bulk-archive': {
          const picked = checkedItems();
          if (!picked.length) { toast('没有勾选的条目'); break; }
          bulkArchive(!picked.every((it) => it.archived));
          break;
        }
        case 'bulk-trash': {
          const picked = checkedItems();
          if (!picked.length) { toast('没有勾选的条目'); break; }
          openOverlay({
            type: 'confirm',
            title: `把这 ${picked.length} 条放进回收站？`,
            text: '文件会移到回收站，不会立刻消失；改完可以撤销一次。',
            buttons: [
              { label: '取消', run: () => closeOverlay() },
              { label: '放进回收站', kind: 'danger', run: () => { closeOverlay(); bulkTrash(); } },
            ],
          });
          break;
        }
        case 'toggle-vars':
          /* 收起 / 摊开都是同一个 act：按钮上带着 aria-expanded，翻过来就行 */
          if (item) { state.varsOpen[item.id] = el.getAttribute('aria-expanded') !== 'true'; renderDetail(); }
          break;
        case 'cycle-sort': {
          /* 没有搜索词时不提供「按相关度」（点了没反应）；这时的 relevance 就是「按最近使用」，
             所以从它的位置往下接着走，而不是从头开始。 */
          const order = state.query.trim() ? ['relevance', 'recent', 'used', 'created', 'title'] : ['recent', 'used', 'created', 'title'];
          const i = order.indexOf(state.sortBy);
          state.sortBy = order[((i < 0 ? 0 : i) + 1) % order.length];
          V.config.sortBy = state.sortBy; V.saveConfig();
          recompute(true); renderList(); break;
        }
        case 'tab': {
          state.tab = el.dataset.tab;
          renderDetail(); break;
        }
        case 'star': if (item && !item.trashed) toggleStar(item); break;
        case 'archive': if (item && !item.trashed) toggleArchive(item); break;
        case 'trash': if (item) trashItem(item); break;
        case 'restore': if (item) restoreItem(item); break;
        case 'purge': if (item) purgeItem(item); break;
        case 'edit': if (item && !item.trashed) startEdit(item); break;
        case 'cancel-edit': guardUnsaved(() => { state.editing = false; state.draft = null; state.dirty = false; renderDetail(); }); break;
        case 'save-edit': saveEdit(); break;
        case 'copy-text': if (item) copyItem(item, 'text', { whole: true }); break;
        case 'copy-md': if (item) copyItem(item, 'md', { whole: true }); break;
        case 'copy-raw': if (item) copyItem(item, 'text', { which: 'raw', whole: true }); break;
        case 'toggle-unit': {
          if (!item || state.editing) break;
          /* 链接还是链接；刚划完字的那一下也不是「点选」——那是要「挑出所选」。 */
          if (e.target.closest && e.target.closest('a[href]')) break;
          const s0 = window.getSelection ? window.getSelection() : null;
          if (s0 && String(s0.toString() || '').trim()) break;
          toggleUnit(item, activeWhich(), Number(el.dataset.u), e.shiftKey);
          break;
        }
        case 'pick-block': if (item && !state.editing) pickBlock(item, activeWhich(), Number(el.dataset.seg)); break;
        case 'pick-section': if (item && !state.editing) pickSection(item, activeWhich(), Number(el.dataset.seg)); break;
        case 'copy-seg': if (item && !state.editing) copyOneSeg(item, Number(el.dataset.seg)); break;
        case 'copy-section': if (item && !state.editing) await copySection(item, activeWhich(), Number(el.dataset.seg)); break;
        case 'drop-extra': if (item && !state.editing) dropExtra(item, activeWhich(), Number(el.dataset.i)); break;
        case 'save-picked': if (item && !state.editing) savePickedAsDistilled(item); break;
        case 'pick-sel': {
          const it = selected();
          const t = pickText;
          hidePickPop();
          const s = window.getSelection ? window.getSelection() : null;
          if (s) s.removeAllRanges();
          if (it && t) {
            if (addExtra(it, activeWhich(), t)) toast('已挑出这一句');
            else toast('这句已经在挑出来的里面了');
          }
          break;
        }
        /* 长文分批渲染：点一次再加 40 段。滚动位置不动（上面的内容一个字没变），焦点跟着按钮走，
           键盘可以一路回车点到全篇都出来。 */
        case 'render-more': {
          if (!item || state.editing) break;
          const which = el.dataset.which === 'raw' ? 'raw' : 'distilled';
          const blocks = blocksFor(item, which);
          const cur = renderedCount(item, which, blocks);
          state.renderMore[segKey(item.id, which)] = Math.min(blocks.length, cur + RENDER_STEP);
          const prose = $('#d-prose', $('#detail'));
          if (!prose) break;
          prose.innerHTML = proseInnerHTML(item, valuesFor(item), which);
          applyHits(false);
          const nb = $('[data-act="render-more"]', prose);
          if (nb) nb.focus();
          break;
        }
        case 'hit-prev': stepHit(-1); break;
        case 'hit-next': stepHit(1); break;
        case 'hit-other': {
          /* 「这边没有、那边有」：切到那个页签，再把第一处滚到眼前。 */
          const o = state.hitsOther;
          if (!o) break;
          state.tab = o.which;
          renderDetail();
          if (state.hits) gotoHit(state.hits.index, true);
          /* 查找条里跳过去以后，光标得回到输入框：刚才点的是按钮，输入框的焦点已经没了，
             再想按回车跳下一处、或者接着改词，就都没反应了。 */
          if (state.findOpen) {
            const inp = $('#hit-input', $('#detail'));
            if (inp) {
              inp.focus({ preventScroll: true });
              try { const n = inp.value.length; inp.setSelectionRange(n, n); } catch (e) { /* 选不选都不影响 */ }
            }
          }
          break;
        }
        case 'open-find': openFind(); break;
        case 'close-find': closeFind(); break;
        case 'toggle-outline': toggleOutline(); break;
        case 'outline-go': if (item && !state.editing) outlineGo(item, activeWhich(), Number(el.dataset.seg)); break;
        case 'edit-cancel': state.editGuard = null; renderDetail(); break;
        case 'edit-anyway': if (item && !item.trashed) { state.editArmed = item.id; state.editGuard = null; startEdit(item, true); } break;
        case 'read-clipboard': if (item) await readClipboardVar(item); break;
        case 'clear-seg': if (item) clearSeg(item, activeWhich()); break;
        case 'copy-sel': if (item) copyItem(item, 'text'); break;
        case 'copy-sel-md': if (item) copyItem(item, 'md'); break;
        case 'pick-item': focusItem(el.dataset.id); break;
        case 'ai-organize': {
          if (!item) break;
          if (!aiReady()) { toast('还没连模型：去设置里填一个接口地址'); openSettings(); break; }
          if (V.readOnly) { toast('库是只读的，AI 整理的结果存不进去'); break; }
          enqueueAI(item.id, { force: true });
          toast('好，AI 正在后台重新整理这条');
          break;
        }
        case 'group-pick': if (item && !state.editing) pickGroup(item, activeWhich(), Number(el.dataset.from), Number(el.dataset.to)); break;
        case 'group-copy': if (item && !state.editing) copyGroup(item, activeWhich(), Number(el.dataset.from), Number(el.dataset.to)); break;
        case 'go-raw-groups': {
          /* 提炼版顶上那条窄带：分组在原始稿里，切过去并回到开头（分组就摆在正文上面）。 */
          if (!item || state.editing) break;
          state.tab = 'raw';
          renderDetail();
          const sc = $('#detail .d-scroll');
          if (sc) sc.scrollTop = 0;
          break;
        }
        case 'use-raw': if (item && !item.trashed) useRawAsDistilled(item); break;
        case 'clear-review': if (item && !item.trashed) clearReview(item); break;
        case 'toggle-diff': state.showDiff = !state.showDiff; renderDetail(); break;
        case 'clear-vars': if (item) { state.varValues[item.id] = {}; renderDetail(); } break;
        case 'view-version': {
          const v = state.versions && state.versions[Number(el.dataset.i)];
          if (v) { const text = await V.readVersion(v); openOverlay({ type: 'version', title: '版本 · ' + v.time, text: text || '', showFull: false }); }
          break;
        }
        case 'toggle-version-full': {
          if (state.overlay && state.overlay.type === 'version') { state.overlay.showFull = !state.overlay.showFull; renderOverlay(); }
          break;
        }
        case 'restore-version': {
          const v = state.versions && state.versions[Number(el.dataset.i)];
          if (!v || !item) break;
          const text = await V.readVersion(v);
          if (!text) break;
          const old = SY.itemFromText(text, item.path, null);
          const before = snapshotItem(item);
          item.distilled = old.distilled;
          item.updatedAt = SY.util.nowISO();
          const res = await V.save(item, { expectHash: item.hash });
          /* 写不进去就退回去：否则界面显示的是退回后的版本，磁盘上还是原来那份。 */
          handleWriteResult(res, item, () => revertItem(item, before));
          state.versions = await V.versions(item);
          renderDetail();
          if (res.ok) toast('已退回这一版');
          break;
        }
        /* 顶栏那个「存一条」和 Ctrl+N 都只做一件事：切到存模式，焦点落在输入框上。
           存只有这一条路——弹窗那条路留给「粘进来的东西里有疑似密钥」和「库只读」两种例外。 */
        case 'new-item': setPane('save'); break;
        case 'save-new': saveNew(); break;
        /* 存模式：模式开关、输入框那一排按钮、队列里的行 */
        case 'set-pane': setPane(el.dataset.pane); break;
        case 'cap-read': await capReadClipboard(); break;
        case 'cap-clear': capClear(); break;
        case 'cap-save': await saveFromPane(); break;
        case 'cap-mask': capMaskSecrets(); break;
        case 'cap-keep': capKeepSecrets(); break;
        case 'open-in-use': openInUse(el.dataset.id); break;
        case 'copy-new': {
          /* 只读弹窗里的「复制内容」：把框里的东西原样送到剪贴板，别让它跟着窗口一起消失。 */
          const raw = ($('#new-raw') || {}).value || '';
          const dis = ($('#new-distilled') || {}).value || '';
          const text = [raw.trim() ? raw.trim() : '', dis.trim() ? dis.trim() : ''].filter(Boolean).join('\n\n');
          if (!text) { toast('框里还没有内容'); break; }
          writeClipboard(text).then((ok) => { if (ok) toast('内容已复制到剪贴板'); });
          break;
        }
        case 'open-settings': openSettings(); break;
        case 'open-notes': openOverlay({ type: 'notes' }); break;
        case 'save-note': saveNote(); break;
        case 'open-folder': openFolder(); break;
        case 'retry-vault': {
          const p = el.dataset.path || '';
          try {
            await V.open(p, { create: true });
            closeOverlay();
            afterVaultOpen();
            toast('库打开了');
          } catch (err) {
            openOverlay({ type: 'vault-lost', path: p, suggested: await V.docsRoot(), reason: vaultLostReason(err) });
          }
          break;
        }
        case 'use-default-vault': await switchVaultTo('docs'); break;
        case 'use-exe-vault': await switchVaultTo('exe'); break;
        case 'seed': seedSamples(); break;
        case 'export': exportJSON(); break;
        case 'import': importJSON(); break;
        case 'toggle-stats': {
          V.stats.enabled = !(V.stats.enabled === false);
          V.config.statsEnabled = V.stats.enabled;
          await V.saveConfig(); await V.saveStats();
          renderOverlay(); break;
        }
        case 'ai-enable': {
          const on = el.dataset.on === '1';
          V.config.ai = Object.assign({}, V.config.ai, { enabled: on });
          await V.saveConfig();
          /* 就地改：两个按钮的高亮、状态行、页脚说明。不重画整个设置页。 */
          document.querySelectorAll('#overlay-slot [data-act="ai-enable"]').forEach((b) => {
            const isOn = (b.dataset.on === '1') === on;
            b.classList.toggle('on', isOn);
            b.setAttribute('aria-pressed', String(isOn));
          });
          setAiStatus('');
          paintAiState(); paintAiFoot();
          paintAiEntry();
          if (on && aiReady() && !V.readOnly) requeuePending(false);
          toast(on ? '后台整理已开启：存进去的内容会发到你填的地址' : '后台整理已关闭：不再发任何请求');
          break;
        }
        case 'ai-preset': {
          /* 只改输入框，不重画整个设置页——重画会把刚填进去的地址冲掉。 */
          const base = el.dataset.base || '';
          const input = $('#ai-base');
          const model = $('#ai-model');
          if (input) { input.value = base; input.dispatchEvent(new Event('input', { bubbles: true })); }
          if (model) model.value = '';   // 换了服务，模型名多半也得换：让「测试连接」重新列
          /* 旧服务列出来的模型不能留着让人误点。 */
          state.aiModels = [];
          paintAiModels();
          setAiStatus(SY.AI.where(base) === 'local'
            ? '地址填好了，点「测试连接」把模型列出来'
            : `地址填好了：整理时内容会发到 ${aiHost(base)}，记得填密钥，再点「测试连接」`);
          break;
        }
        case 'ai-pick-model': {
          /* 点一下就选中。只改输入框和高亮，不重画整个设置页——重画会把刚填的地址和密钥冲掉。 */
          const m = el.dataset.model || '';
          const input = $('#ai-model');
          if (input) { input.value = m; input.dispatchEvent(new Event('input', { bubbles: true })); }
          document.querySelectorAll('.ai-model').forEach((b) => {
            const on = b.dataset.model === m;
            b.classList.toggle('on', on);
            b.setAttribute('aria-pressed', String(on));
          });
          const status = $('#ai-status');
          if (status) status.textContent = `已选 ${m}，点「保存」生效`;
          break;
        }
        case 'ai-save': {
          await saveAiSettings();
          paintAiSettings();
          paintAiEntry();
          /* 一接上就把库里还没整理过的排上：不然用户保存完设置，什么都不会发生。 */
          const n = aiReady() && !V.readOnly ? requeuePending(false) : 0;
          toast(n
            ? `设置已保存，${n} 条排进后台整理了`
            : (SY.AI.where(aiCfg().baseUrl) === 'local'
              ? '设置已保存'
              : `设置已保存：整理时内容会发到 ${aiHost(aiCfg().baseUrl)}`));
          break;
        }
        case 'ai-test': {
          const r = await testAi();
          paintAiEntry();
          /* 测试连上了、模型也自动填上了：顺手把没整理过的排一遍。 */
          if (r && r.ok && aiReady() && !V.readOnly) requeuePending(false);
          break;
        }
        case 'ai-requeue': {
          if (!aiReady()) { toast('先填好接口地址和模型，保存之后再排'); break; }
          if (V.readOnly) { toast('库是只读的，AI 整理的结果存不进去'); break; }
          const n = requeuePending(false);
          toast(n ? `好，${n} 条排进后台队列了` : '库里没有还没整理的条目');
          break;
        }
        case 'clear-stats': await V.clearStats(); renderOverlay(); toast('统计已清空'); break;
        case 'set-theme': {
          const v = el.dataset.theme;
          V.config.theme = applyTheme(v);
          await V.saveConfig();
          /* 就地换高亮，不重画：重画会把设置页闪一下。 */
          document.querySelectorAll('#overlay-slot [data-act="set-theme"]').forEach((b) => {
            const on = b.dataset.theme === v;
            b.classList.toggle('on', on);
            b.setAttribute('aria-pressed', String(on));
          });
          break;
        }
        case 'set-lang': {
          const v = el.dataset.lang === 'en' ? 'en' : 'zh';
          if (V.config.lang === v) break;
          V.config.lang = v;
          await V.saveConfig();
          await applyLang();
          break;
        }
        case 'banner': {
          const b = state.banners.find((x) => x.id === el.dataset.id);
          const a = b && b.actions && b.actions[Number(el.dataset.i)];
          if (a && a.run) a.run();
          break;
        }
        case 'banner-close': state.banners = state.banners.filter((x) => x.id !== el.dataset.id); renderBanners(); break;
        case 'confirm-btn': {
          const o = state.overlay;
          const b = o && o.buttons && o.buttons[Number(el.dataset.i)];
          if (b && b.run) b.run();
          break;
        }
        default: break;
      }
    });

    // 复制库路径
    document.addEventListener('click', (e) => {
      if (e.target && e.target.id === 'vault-path') {
        NL.clipboard.writeText(V.root).then(() => toast('路径已复制'));
      }
    });

    /* 筛选弹层不是模态层：点在它外面就收起来，别让它一直挂在列表头上挡视线。
       放在主 click 监听之后注册，这样「点某个筛选行」已经先被处理完了。 */
    document.addEventListener('click', (e) => {
      if (!state.filterOpen) return;
      const t = e.target;
      if (t && t.closest && (t.closest('.f-pop') || t.closest('[data-act="toggle-filter"]'))) return;
      closeFilter();
    });

    /* 「更多」那个下拉也一样：点在外面就收。点在它里面（比如展开了一段列表）不算。
       注意：按钮一点就重画，按钮自己已经被换掉了，e.target 上再 closest('#views') 是找不到的——
       得用 composedPath（它记的是事件派发那一刻的祖先链）。 */
    document.addEventListener('click', (e) => {
      if (!state.viewsOpen) return;
      const path = typeof e.composedPath === 'function' ? e.composedPath() : [];
      if (path.some((n) => n && n.id === 'views')) return;
      const t = e.target;
      if (t && t.closest && t.closest('#views')) return;
      closeViews();
    });

    /* 筛选弹层里打字：只换里面的行，不重画整个弹层——重画会让输入框失焦、光标跳回开头。 */
    document.addEventListener('input', (e) => {
      if (!e.target || e.target.id !== 'f-q') return;
      state.filterText = e.target.value;
      const sc = $('#f-scroll');
      if (sc) sc.innerHTML = filterRowsHTML();
    });

    /* 键盘只留「本来就该那样」的几样：Esc 收起东西、方向键和回车在列表里走动、
       Ctrl+N / Ctrl+S / Ctrl+F / F3 这些到哪儿都一样的组合。
       界面里不再教任何「按某个键 = 做某件事」的单键指令——那要记，本身就是门槛。 */
    document.addEventListener('keydown', (e) => {
      const tag = (e.target.tagName || '').toLowerCase();
      const typing = tag === 'input' || tag === 'textarea' || tag === 'select' || e.target.isContentEditable;

      if (e.key === 'Escape') {
        hidePickPop();
        if (state.overlay) {
          e.preventDefault();
          /* 标签管理里正在改名 / 挑并入目标：Esc 先退回列表，别把整个窗口关掉 */
          if (state.overlay.type === 'tags' && state.tagMgr && state.tagMgr.mode !== 'list') { setTagMode('list', null); return; }
          /* 从标签管理里弹出来的确认框也一样：Esc 是「算了」，不是「连标签管理一起关掉」 */
          if (state.overlay.type === 'confirm' && state.overlay.from === 'tags') { backToTags(); return; }
          if (state.overlay.back) { openOverlay(state.overlay.back); return; }
          /* 还没有库的时候这两个框只能选一个：Esc 关掉就只剩一个空界面，没地方可去 */
          if (state.overlay.type !== 'vault-lost') closeOverlay();
          return;
        }
        /* 查找条开着的时候，Esc 先收查找条——它是详情页上最表层的东西。 */
        if (state.findOpen) { e.preventDefault(); closeFind(); return; }
        if (state.filterOpen) { e.preventDefault(); closeFilter(); return; }
        if (state.viewsOpen) { e.preventDefault(); closeViews(); return; }
        if (state.editing) { e.preventDefault(); guardUnsaved(() => { state.editing = false; state.draft = null; state.dirty = false; renderDetail(); }); return; }
        if (state.checked.size) { e.preventDefault(); clearChecked(); renderList(); return; }
        const sInput = $('#search-input');
        if (state.query || (sInput && sInput.value)) { e.preventDefault(); clearQuery(); return; }
        const it0 = selected();
        if (it0 && pickedCount(it0, activeWhich()) > 0) { e.preventDefault(); clearSeg(it0, activeWhich()); return; }
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'n') {
        e.preventDefault(); setPane('save'); return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        if (state.editing) { e.preventDefault(); saveEdit(); }
        return;
      }
      /* Ctrl+F = 在这条里找（不是全库搜索）。开着弹窗时不该把查找条叫出来。 */
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        if (state.overlay) return;
        e.preventDefault();
        if (!selected()) { toast('先选一条，再在它里面找'); return; }
        openFind();
        return;
      }
      /* F3 / Shift+F3：下一处 / 上一处。焦点在哪都管用，查找条里打字时也一样。 */
      if (e.key === 'F3') {
        if (state.overlay) return;
        e.preventDefault();
        stepHit(e.shiftKey ? -1 : 1);
        return;
      }

      /* 「还有 N 条」「可能相关」的折叠行是 div（不是 button）：回车 / 空格自己点一下，
         不然会被下面「回车＝打开条目」抢走。点完把焦点还给同一种行，键盘可以接着按。 */
      const moreRow = e.target && e.target.closest ? e.target.closest('.item.more') : null;
      if (moreRow && !state.overlay && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        const weak = moreRow.classList.contains('weak-more');
        moreRow.click();
        requestAnimationFrame(() => {
          const n = document.querySelector(weak ? '#mid .item.more.weak-more' : '#mid .item.more');
          if (n) n.focus();
        });
        return;
      }

      /* 回车是按钮、链接自己的事：焦点落在它们上面时别抢。
         以前这里一路走到下面的「回车＝打开条目」：先 preventDefault 掉了按钮的默认动作，
         又把详情整个重画了一遍——刚点过「继续显示后面 N 段」再按回车，段数一动不动；
         点过侧栏的视图再按回车，视图也不会切。键盘用户等于按了个空键。 */
      const onControl = e.target && e.target.closest ? e.target.closest('button, a[href], summary') : null;
      if (onControl && e.key === 'Enter') return;

      /* 在筛选框里按回车 = 选中眼前第一项：打完字直接回车，不用再去找鼠标 */
      if (e.target && e.target.id === 'f-q' && e.key === 'Enter') {
        const first = document.querySelector('#f-scroll .f-row');
        if (first) { e.preventDefault(); toggleToken(first.dataset.token); }
        return;
      }

      if (typing || state.overlay) return;
      /* 存模式下眼前没有列表：方向键和回车留给输入框自己，别去动看不见的选中项。 */
      if (state.pane === 'save') return;

      if (e.key === 'ArrowDown') { e.preventDefault(); moveSelection(1); return; }
      if (e.key === 'ArrowUp') { e.preventDefault(); moveSelection(-1); return; }
      if (e.key === 'Enter') {
        const it = selected();
        if (it) { e.preventDefault(); state.tab = defaultTab(it); renderDetail(); }
        return;
      }
    });

    /* 粘贴到主界面任意位置 = 直接存进去，不弹窗，也不问标题、标签、集合。
       只有两种情况要停下来：库是只读的（内容摆进弹窗，存不进去也能先复制走）、
       内容里有疑似密钥（那种东西不能悄悄落盘，quickCapture 会自己把弹窗叫出来）。
       存模式下不悄悄落盘：粘到空白处 = 粘进输入框，让人先看一眼再点「存进去」。 */
    document.addEventListener('paste', (e) => {
      const tag = (e.target.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || e.target.isContentEditable) return;
      if (state.overlay) return;
      const text = (e.clipboardData || window.clipboardData).getData('text');
      if (!text || !text.trim()) return;
      e.preventDefault();
      if (state.pane === 'save') { capFill(text, '已粘进输入框，点「存进去」保存'); return; }
      if (V.readOnly) { openOverlay({ type: 'new', raw: text }); return; }
      quickCapture(text).catch((err) => toast('没存进去：' + String((err && err.message) || err)));
    });
  }

  function renderAll() {
    renderBanners();
    renderViews();
    renderList();
    renderDetail();
    renderOverlay();
    paintQueue();
    const hint = $('#vault-hint');
    if (hint) hint.textContent = V.readOnly ? '只读' : '';
  }

  /* ───────── 外观 ───────── */
  const THEME_KEY = 'shiyi.theme';
  const mqDark = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

  function resolveTheme(pref) {
    if (pref === 'light' || pref === 'dark') return pref;
    return mqDark && mqDark.matches ? 'dark' : 'light';
  }

  function applyTheme(pref) {
    const mode = pref === 'light' || pref === 'dark' ? pref : 'system';
    const t = resolveTheme(mode);
    document.documentElement.dataset.theme = t;
    try { localStorage.setItem(THEME_KEY, t); } catch (e) { /* 同步镜像写不了就算了 */ }
    return mode;
  }

  /* ───────── 启动 ───────── */
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  /* 调试一律在 .dev/ 的 mock + 内置浏览器里做，应用本体不再有任何「自己截图 / 自己退出」的开关，
     免得开发时在桌面上弹窗。 */

  async function fitWindow() {
    try {
      const displays = await NL.computer.getDisplays();
      const d = Array.isArray(displays) ? displays[0] : null;
      const res = d && d.resolution;
      const maxW = res ? res.width : 1920;
      const maxH = res ? res.height - 48 : 1080; // 给任务栏留位置
      const w = Math.min(1920, maxW);
      const h = Math.min(1080, maxH);
      await NL.window.setSize({ width: w, height: h });
      // 尺寸生效有延迟，中心化要重试，否则窗口会从旧位置向右下长出去
      for (const wait of [120, 300, 600]) {
        await sleep(wait);
        await NL.window.center();
      }
    } catch (e) { /* 拿不到显示器信息就用配置里的默认值 */ }
  }

  /* 监听库里的 items/：外部编辑器、网盘同步改了东西，界面自己跟上。
     换库时要先把上一个监听撤掉，事件回调只绑一次——不然两个库的事件会各触发一遍。 */
  let watchId = null;
  let watchBound = false;
  async function watchVault() {
    try {
      if (watchId !== null) {
        try { await NL.filesystem.removeWatcher(watchId); } catch (e) { /* 撤不掉也不碍事：回调只重扫当前这个库 */ }
        watchId = null;
      }
      watchId = await NL.filesystem.createWatcher(SY.util.join(V.root, 'items'));
    } catch (e) { return; /* 没有监听也能用，只是外部改动要手动重扫 */ }
    if (watchBound) return;
    watchBound = true;
    let timer = null;
    NL.events.on('watchFile', () => {
      clearTimeout(timer);
      timer = setTimeout(async () => {
        const changedIds = await rescan(false);
        if (!changedIds.length || !state.query.trim()) return;
        /* 只为「真的被当前搜索挡住」的外来改动打扰：改的是眼前这几条，用户自己看得见。 */
        const hidden = changedIds.filter((id) => !state.results.some((r) => r.item.id === id));
        if (!hidden.length) return;
        pushBanner({
          key: 'hidden', kind: 'info',
          text: `有 ${hidden.length} 条新内容被当前搜索挡住了`,
          actions: [{ label: '查看', run: () => { state.query = ''; const i = $('#search-input'); if (i) i.value = ''; dropBanner('hidden'); recompute(); renderList(); renderDetail(); } }],
        });
      }, 600);
    });
  }

  /* 上次的库打不开时摆给用户看的那句话：说人话，不甩错误码。 */
  function vaultLostReason(e) {
    const m = String((e && e.message) || e || '');
    if (/NOTDIR|不是文件夹/.test(m)) return '这个位置现在是个文件，不是文件夹。';
    if (/ENOENT|NOT_FOUND|不存在|no such/i.test(m)) return '这个文件夹现在不在了（移动硬盘 / 网盘没接上，或者被挪走了）。';
    if (/EACCES|PERMISSION|denied|拒绝|权限/i.test(m)) return '这个文件夹现在没有权限打开。';
    return '这个文件夹现在读不到。';
  }

  /* 库只有两个去处：程序旁边（默认），或者文档目录（程序旁边写不进去时的退路）。
     退路要记住——不然每次启动都把同一个错误再摆一遍，库也白换了。
     换库失败时原样把「库打不开」摆出来，不让人卡在一条横幅上。 */
  async function switchVaultTo(mode) {
    const toDocs = mode === 'docs';
    V.config.vaultMode = toDocs ? 'docs' : 'exe';
    await V.saveConfig();
    const root = toDocs ? await V.docsRoot() : await V.defaultRoot();
    if (!root) { toast('这个位置现在用不了'); return false; }
    try {
      await V.open(root, { create: true });
      closeOverlay();
      afterVaultOpen();
      toast(V.readOnly ? '库已就绪，但这个文件夹不可写' : '库已就绪');
      return true;
    } catch (err) {
      if (toDocs) { toast('打不开这个位置：' + vaultLostReason(err)); return false; }
      openOverlay({ type: 'vault-lost', path: root, suggested: await V.docsRoot(), reason: vaultLostReason(err) });
      return false;
    }
  }

  async function boot() {
    /* 上次关掉时停在哪个模式，这次就还停在哪儿（默认「取」）。 */
    try { state.pane = localStorage.getItem(PANE_KEY) === 'save' ? 'save' : 'use'; }
    catch (e) { state.pane = 'use'; }
    renderToolbar();
    bindEvents();
    renderAll();
    applyPane();
    if (state.pane === 'save') renderSave();

    /* 索引缓存是攒着写的（见 vault.markIndexDirty），退出前必须落一次，
       不然下次启动要把刚改的那几条重新读一遍。 */
    async function exitApp() {
      try { await V.flushIndex(); } catch (e) { /* 缓存写不进去不影响退出 */ }
      NL.app.exit();
    }

    NL.events.on('windowClose', async () => {
      if (state.dirty) {
        await NL.window.show();
        openOverlay({
          type: 'confirm',
          title: '这条还没保存',
          text: '关掉窗口会丢掉你在提炼稿里还没保存的修改。',
          buttons: [
            { label: '先不关', run: () => closeOverlay() },
            { label: '不保存并退出', kind: 'danger', run: () => exitApp() },
            { label: '保存并退出', kind: 'primary', run: async () => { const ok = await saveEdit(); if (ok) exitApp(); } },
          ],
        });
        return;
      }
      exitApp();
    });

    try { await NL.window.setTitle(appName()); } catch (e) { /* ignore */ }
    fitWindow();

    await V.loadConfig();
    await loadAiKey();
    state.aiModels = (V.config.ai && Array.isArray(V.config.ai.models)) ? V.config.ai.models : [];
    state.sortBy = V.config.sortBy || 'relevance';
    applyTheme(V.config.theme);
    await applyLang();
    if (mqDark && mqDark.addEventListener) {
      mqDark.addEventListener('change', () => { if (!V.config.theme || V.config.theme === 'system') applyTheme('system'); });
    }
    /* 库固定放在 exe 旁边：不再问「放哪儿」，也不再认以前选过的文件夹。
       打不开只有一种情况——那个位置写不进去（装在 Program Files、被占用、被杀毒拦着）；
       摆出路径和原因，给「再试一次」和「改用文档目录」两个按钮，不弹文件夹选择框。
       点了「改用文档目录」会被记住（vaultMode），下次启动直接开那个位置。 */
    await V.forgetVault();
    const root = V.config.vaultMode === 'docs' ? await V.docsRoot() : await V.defaultRoot();
    let opened = false;
    try { await V.open(root, { create: true }); opened = true; }
    catch (e) {
      console.warn('库打不开：', e);
      openOverlay({ type: 'vault-lost', path: root, suggested: await V.docsRoot(), reason: vaultLostReason(e) });
    }

    state.loading = false;
    if (!opened) { renderList(); renderDetail(); paintQueue(); return; }

    afterVaultOpen();
  }

  NL.init();
  boot().catch((e) => {
    console.error(e);
    const slot = $('#status-slot');
    if (slot) slot.innerHTML = `<div class="banner danger">${I.alert}<span class="b-text">启动失败：${esc(String(e && e.message || e))}</span></div>`;
  });
})();
