/**
 * The UI string dictionary — every piece of chrome the site renders, keyed by
 * a dotted string and translated per locale. `zh-hant` is the source of truth:
 * its key set defines `UiKey`, so a missing `en` entry is a type error.
 *
 * Values may contain `{name}` placeholders, filled in by `useTranslations`
 * (see `index.ts`). A handful of keys (the `guide.item*` list) carry inline
 * `<strong>` markup and are rendered with `v-html`; they hold only trusted,
 * static text, never user input.
 */
import type { Locale } from "./config";

export const UI = {
  "zh-hant": {
    // Shared / brand
    "site.name": "James Universe",
    "site.description":
      "James Universe — 在 3D 宇宙裡探索的部落格:前端、圖學與隨筆。每顆星星都是一篇文章。",
    "og.imageAlt": "James Universe — 3D 宇宙部落格的黑洞星空",
    "footer.tagline": "在宇宙裡探索所有文章",

    // Index page
    "index.docTitle": "James Universe — 前端、圖學與隨筆的 3D 宇宙部落格",
    "index.postsNavLabel": "所有文章",
    "index.loadingSub": "正在點亮星空…",

    // Tags
    "tags.browseAll": "瀏覽所有標籤",
    "tags.browse": "瀏覽標籤",
    "tags.allTitle": "所有標籤",
    "tags.indexDescription":
      "James Universe 的所有文章標籤,共 {count} 個主題。",
    "tags.indexSub": "{count} 個主題 · 點一個標籤看相關文章",
    "tags.eyebrow": "標籤",
    "tags.skipToList": "跳到文章清單",
    "tags.postCount": "共 {count} 篇文章",
    "tags.cloudLabel": "標籤雲",
    "tags.pageLabel": "標籤:{tag}",
    "tags.pageDescription":
      "所有標記「{tag}」的文章,共 {count} 篇 — James Universe。",

    // 404 page
    "notFound.docTitle": "404 — James Universe",
    "notFound.title": "這顆星星不在這片宇宙裡",
    "notFound.text": "可能是連結打錯了，或這篇文章已經飄向了別的星系。",
    "notFound.backHome": "← 返回宇宙",
    "notFound.postsHeading": "或者，看看這些星星",

    // Post page ([slug])
    "post.docTitleSuffix": "— James Universe",
    "post.skip": "跳到文章內容",
    "post.back": "← 返回宇宙",
    "post.rss": "RSS",
    "post.readingTime": "約 {minutes} 分鐘",
    "post.tagsLabel": "標籤",
    "post.navLabel": "前後篇文章",
    "post.older": "← 較舊一篇",
    "post.newer": "較新一篇 →",
    "post.untranslatedNotice": "本文尚無此語言版本，以下顯示原文。",
    "post.toc": "目錄",
    "post.tocLabel": "文章目錄",
    "post.readingMode": "閱讀模式",

    // Language switcher + profile link
    "nav.language": "語言",
    "nav.github": "GitHub",
    "nav.githubProfile": "Lucaka 的 GitHub",

    // RSS feed
    "rss.description": "在宇宙裡探索的部落格：前端、圖學與隨筆。",

    // Galaxies
    "galaxy.name": "第 {n} 星系",
    "galaxy.postCount": "{count} 篇文章",
    "galaxy.starCount": "{count} 顆星",
    "galaxy.current": "（目前）",

    // In-scene hints
    "hint.explore": "拖曳探索宇宙 · 點擊星星閱讀文章",
    "hint.group": "點擊星系進入 · 滾輪放大返回",

    // ?demo synthetic posts
    "demo.title": "演示文章 {n}",
    "demo.summary": "?demo 模式的假資料，用來測試多星系視角。",

    // Breadcrumb
    "breadcrumb.navLabel": "宇宙層級",
    "breadcrumb.group": "星系群",

    // Article list sidebar
    "sidebar.toggle": "文章清單",
    "sidebar.panelLabel": "文章清單",
    "sidebar.searchPlaceholder": "搜尋星系…",
    "sidebar.searchLabel": "搜尋文章",
    "sidebar.matchCount": "符合 {matched} / {total} 篇",
    "sidebar.totalCount": "共 {total} 篇",
    "sidebar.noResults": "沒有符合的星星",

    // Overscroll-to-exit pill
    "exit.label": "繼續縮小 → 前往星系群",

    // Info guide
    "guide.button": "操作指南",
    "guide.title": "操作指南",
    "guide.close": "關閉操作指南",
    "guide.item1":
      "<strong>拖曳</strong>旋轉視角，<strong>滾輪 / 雙指</strong>縮放",
    "guide.item2": "<strong>點擊星星</strong>閱讀文章，游標懸停可預覽",
    "guide.item3": "<strong>左下圖例</strong>篩選分類",
    "guide.item4":
      "左上<strong>文章清單</strong>可瀏覽並<strong>搜尋</strong>全部文章，懸停點亮對應的星星，點擊即飛往該星並開啟文章",
    "guide.item5":
      "<strong>縮小到底後持續縮小</strong>離開星系、綜覽星系群；點擊星系或放大即可返回",
    "guide.item6": "左上<strong>星系群</strong>麵包屑隨時可切換視角",

    // Reading panel
    "reading.close": "關閉文章",
    "reading.fullPage": "單篇頁面 ↗",

    // Glass panel (shared modal shell)
    "panel.close": "關閉",

    // Quick search
    "search.open": "搜尋",
    "search.pill": "搜尋",
    "search.placeholder": "搜尋文章或標籤",
    "search.label": "搜尋文章與標籤",
    "search.posts": "文章",
    "search.tags": "標籤",
    "search.empty": "沒有符合的結果",
    "search.hint": "輸入標題或標籤",
    "search.fly": "飛向星球",
    "search.openPost": "開啟文章",
    "search.mobileHint": "點選結果 → 飛向星球 · 長按 → 開啟文章",
    "search.cancel": "取消",
    "search.close": "關閉搜尋",
    "search.tagCount": "{count} 篇文章",
    "search.kbd.select": "選擇",
    "search.kbd.move": "飛向",
    "search.kbd.open": "開啟",
    "search.kbd.close": "關閉",

    // Loading gate
    "gate.brand": "6ka.dev",
    "gate.stage.boot": "載入星圖…",
    "gate.stage.stars": "鋪設星空…",
    "gate.stage.disk": "點亮吸積盤…",
    "gate.stage.camera": "校準鏡頭…",
    "gate.stage.ready": "星圖就緒",
    "gate.quality.high": "高畫質",
    "gate.quality.highBody": "完整泛光、高解析粒子與陰影。適合桌面與外接電源。",
    "gate.quality.balanced": "平衡",
    "gate.quality.balancedBody":
      "保留視覺重點，適度降低粒子與後處理。多數裝置的最佳選擇。",
    "gate.quality.saver": "省電",
    "gate.quality.saverBody": "關閉泛光、降低解析度。手機與低電量時建議使用。",
    "gate.recommended": "推薦",
    "gate.auto": "自動偵測",
    "gate.autoChosen": "已依裝置自動選擇：{quality}",
    "gate.enter": "進入宇宙",
    "gate.list": "改用文章列表",
    "gate.webgl": "這個瀏覽器沒有可用的 WebGL，已改為文章列表。",

    // In-scene graphics
    "settings.open": "畫面設定",
    "settings.title": "畫面設定",
    "settings.quality": "畫質",
    "settings.bloom": "泛光效果",
    "settings.bloomHint": "星球與黑洞的發光後處理",
    "settings.autoLower": "自動降低畫質",
    "settings.autoLowerHint": "FPS < 30 時切換到省電",
    "settings.reduced": "減少動態",
    "settings.reducedHint": "暫停漂移與非必要動畫",
    "settings.note": "設定會記在此裝置。開啟文章時會暫停場景動態以省電。",
    "settings.fps": "FPS {n}",

    // Dyson-plate observatory easter egg
    "observatory.title": "宇宙觀測站",
    "observatory.close": "關閉觀測站",
    "observatory.posts": "文章",
    "observatory.galaxies": "星系",
    "observatory.categories": "分類",
    "observatory.stack": "技術",
    "observatory.repo": "GitHub 儲存庫",
    "observatory.reset": "重置",
  },

  en: {
    // Shared / brand
    "site.name": "James Universe",
    "site.description":
      "James Universe — a blog you explore inside a 3D universe: front-end, graphics and essays. Every star is an article.",
    "og.imageAlt":
      "James Universe — the black-hole starfield of a 3D universe blog",
    "footer.tagline": "explore every article across the universe",

    // Index page
    "index.docTitle":
      "James Universe — a 3D universe blog on front-end, graphics & essays",
    "index.postsNavLabel": "All articles",
    "index.loadingSub": "Lighting up the stars…",

    // Tags
    "tags.browseAll": "Browse all tags",
    "tags.browse": "Browse tags",
    "tags.allTitle": "All tags",
    "tags.indexDescription":
      "All article tags on James Universe — {count} topics.",
    "tags.indexSub": "{count} topics · pick a tag to see related articles",
    "tags.eyebrow": "Tags",
    "tags.skipToList": "Skip to the article list",
    "tags.postCount": "{count} articles",
    "tags.cloudLabel": "Tag cloud",
    "tags.pageLabel": "Tag: {tag}",
    "tags.pageDescription":
      "All articles tagged “{tag}” — {count} in total, on James Universe.",

    // 404 page
    "notFound.docTitle": "404 — James Universe",
    "notFound.title": "This star isn't in this universe",
    "notFound.text":
      "The link may be wrong, or this article has drifted off to another galaxy.",
    "notFound.backHome": "← Back to the universe",
    "notFound.postsHeading": "Or take a look at these stars",

    // Post page ([slug])
    "post.docTitleSuffix": "— James Universe",
    "post.skip": "Skip to article content",
    "post.back": "← Back to the universe",
    "post.rss": "RSS",
    "post.readingTime": "~{minutes} min read",
    "post.tagsLabel": "Tags",
    "post.navLabel": "Previous and next articles",
    "post.older": "← Older",
    "post.newer": "Newer →",
    "post.untranslatedNotice":
      "This article isn't available in this language yet — showing the original below.",
    "post.toc": "Contents",
    "post.tocLabel": "Table of contents",
    "post.readingMode": "Reading mode",

    // Language switcher + profile link
    "nav.language": "Language",
    "nav.github": "GitHub",
    "nav.githubProfile": "Lucaka on GitHub",

    // RSS feed
    "rss.description":
      "A blog you explore inside the universe: front-end, graphics and essays.",

    // Galaxies
    "galaxy.name": "Galaxy {n}",
    "galaxy.postCount": "{count} articles",
    "galaxy.starCount": "{count} stars",
    "galaxy.current": " (current)",

    // In-scene hints
    "hint.explore": "Drag to explore · Click a star to read",
    "hint.group": "Click a galaxy to enter · Zoom in to return",

    // ?demo synthetic posts
    "demo.title": "Demo article {n}",
    "demo.summary":
      "Fake data for ?demo mode, used to test the multi-galaxy view.",

    // Breadcrumb
    "breadcrumb.navLabel": "Universe hierarchy",
    "breadcrumb.group": "Galaxy group",

    // Article list sidebar
    "sidebar.toggle": "Articles",
    "sidebar.panelLabel": "Article list",
    "sidebar.searchPlaceholder": "Search the galaxy…",
    "sidebar.searchLabel": "Search articles",
    "sidebar.matchCount": "{matched} / {total} matches",
    "sidebar.totalCount": "{total} articles",
    "sidebar.noResults": "No matching stars",

    // Overscroll-to-exit pill
    "exit.label": "Keep zooming out → to the galaxy group",

    // Info guide
    "guide.button": "Guide",
    "guide.title": "Guide",
    "guide.close": "Close the guide",
    "guide.item1":
      "<strong>Drag</strong> to rotate the view, <strong>scroll / pinch</strong> to zoom",
    "guide.item2": "<strong>Click a star</strong> to read; hover to preview",
    "guide.item3": "<strong>Legend (bottom-left)</strong> filters by category",
    "guide.item4":
      "The <strong>article list</strong> (top-left) browses and <strong>searches</strong> every article; hover to light up its star, click to fly there and open it",
    "guide.item5":
      "<strong>Keep zooming out past the limit</strong> to leave the galaxy and survey the group; click a galaxy or zoom in to return",
    "guide.item6":
      "The <strong>galaxy group</strong> breadcrumb (top-left) switches views anytime",

    // Reading panel
    "reading.close": "Close article",
    "reading.fullPage": "Full page ↗",

    // Glass panel (shared modal shell)
    "panel.close": "Close",

    // Quick search
    "search.open": "Search",
    "search.pill": "Search",
    "search.placeholder": "Search articles or tags",
    "search.label": "Search articles and tags",
    "search.posts": "Articles",
    "search.tags": "Tags",
    "search.empty": "No matches",
    "search.hint": "Type a title or a tag",
    "search.fly": "Fly to star",
    "search.openPost": "Open article",
    "search.mobileHint": "Tap a result to fly · long-press to open",
    "search.cancel": "Cancel",
    "search.close": "Close search",
    "search.tagCount": "{count} articles",
    "search.kbd.select": "Select",
    "search.kbd.move": "Fly",
    "search.kbd.open": "Open",
    "search.kbd.close": "Close",

    // Loading gate
    "gate.brand": "6ka.dev",
    "gate.stage.boot": "Loading the star map…",
    "gate.stage.stars": "Laying out the starfield…",
    "gate.stage.disk": "Lighting the accretion disk…",
    "gate.stage.camera": "Calibrating the camera…",
    "gate.stage.ready": "Star map ready",
    "gate.quality.high": "High",
    "gate.quality.highBody":
      "Full bloom, high-resolution particles and shading. Best on desktop power.",
    "gate.quality.balanced": "Balanced",
    "gate.quality.balancedBody":
      "Keeps the visual focus and eases particles and post-processing. The best default for most devices.",
    "gate.quality.saver": "Saver",
    "gate.quality.saverBody":
      "Bloom off and a lower resolution. Use on a phone or a low battery.",
    "gate.recommended": "Recommended",
    "gate.auto": "Auto",
    "gate.autoChosen": "Chosen for this device: {quality}",
    "gate.enter": "Enter universe",
    "gate.list": "Use post list",
    "gate.webgl":
      "WebGL isn't available in this browser, so the article list is shown instead.",

    // In-scene graphics
    "settings.open": "Graphics settings",
    "settings.title": "Graphics",
    "settings.quality": "Quality",
    "settings.bloom": "Bloom",
    "settings.bloomHint": "Glow on stars and the black hole",
    "settings.autoLower": "Auto-lower quality",
    "settings.autoLowerHint": "Switch to saver when FPS < 30",
    "settings.reduced": "Reduced motion",
    "settings.reducedHint": "Pause drift and non-essential animation",
    "settings.note":
      "Saved on this device. Opening an article pauses scene motion.",
    "settings.fps": "FPS {n}",

    // Dyson-plate observatory easter egg
    "observatory.title": "Observatory",
    "observatory.close": "Close observatory",
    "observatory.posts": "Posts",
    "observatory.galaxies": "Galaxies",
    "observatory.categories": "Categories",
    "observatory.stack": "Stack",
    "observatory.repo": "GitHub repository",
    "observatory.reset": "Reset",
  },
} as const satisfies Record<Locale, Record<string, string>>;

/** Every translatable key, derived from the source (default) locale. */
export type UiKey = keyof (typeof UI)["zh-hant"];
