/**
 * DreamEupho 梦想悠风 — 资讯更新页与 Markdown 阅读引擎
 * 纯静态无依赖，基于 Marked.js 开源方案渲染 Markdown
 */

(function () {
  "use strict";

  var D = window.DE_DATA || {};
  var NEWS_API = "/api/news";
  var allNews = [];
  var currentLang = localStorage.getItem("dreameupho-lang") || "zh";
  var currentCategory = "all";
  var currentSearch = "";
  var activeArticleId = null;
  var activeDocPath = null;

    /* 本地化多语言字典 */
  var I18N = {
    zh: {
      siteTitle: "资讯更新 — DreamEupho 梦想悠风",
      headTag: "OP. 05 · PROGRAM",
      headTitle: "资讯更新",
      headSub: "追踪制作进展、招募动态、官方公告与资源下载",
      tagAll: "全部",
      tagNotice: "公告",
      tagRecruit: "招募",
      tagDev: "开发日志",
      tagDocs: "项目文档",
      tagInterview: "专访",
      tagTranslate: "翻译",
      searchPlaceholder: "搜索资讯标题或正文关键词…",
      emptyTitle: "暂无匹配的资讯或文档",
      emptyReset: "重置筛选条件",
      backList: "← 返回资讯列表",
      readMore: "阅读全文 →",
      viewDoc: "查看 Markdown 文档 →",
      readingTime: "约 {min} 分钟阅读",
      copyLink: "复制链接",
      copySuccess: "链接已复制到剪贴板！",
      openRaw: "查看 Markdown 原文",
      attachmentsTitle: "附件与资源下载",
      prevArticle: "← 上一篇",
      nextArticle: "下一篇 →",
      navHome: "首页",
      navGallery: "游戏画面",
      navIntro: "游戏介绍",
      navChars: "人物介绍",
      navCredits: "制作成员",
      navNews: "资讯更新",
      navJoin: "加入我们",
docBadge: "Markdown 原始文档",
      loadingText: "正在加载文档内容，请稍候…",
      loadFailedText: "文档加载失败，请检查网络或路径是否存在。"
    },
    en: {
      siteTitle: "Latest News — DreamEupho",
      headTag: "OP. 05 · PROGRAM",
      headTitle: "LATEST NEWS",
      headSub: "Follow development progress, recruitment, official announcements and downloads",
      tagAll: "All",
      tagNotice: "Notice",
      tagRecruit: "Recruit",
      tagDev: "Dev Logs",
      tagDocs: "Docs",
      searchPlaceholder: "Search titles or keywords…",
      tagInterview: "Interview",
      tagTranslate: "Translation",
      emptyTitle: "No news or documents found",
      emptyReset: "Reset filters",
      backList: "← Back to News List",
      readMore: "Read More →",
      viewDoc: "View Markdown Doc →",
      readingTime: "~{min} min read",
      copyLink: "Copy Link",
      copySuccess: "Link copied to clipboard!",
      openRaw: "View Raw Markdown",
      attachmentsTitle: "Attachments & Downloads",
      prevArticle: "← Previous",
      nextArticle: "Next →",
      navHome: "Home",
      navGallery: "Gallery",
      navIntro: "Introduction",
      navChars: "Characters",
      navCredits: "Credits",
      navNews: "News",
      navJoin: "Join Us",
docBadge: "Markdown Document",
      loadingText: "Loading markdown document, please wait…",
      loadFailedText: "Failed to load document. Please check the network or path."
    }
  };

  /* 安全 HTML 转义 */
  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  /* 提取纯文本摘要 */
  function stripMarkdown(md) {
    return String(md || "")
      .replace(/```[\s\S]*?```/g, " ")
      .replace(/`([^`]*)`/g, "$1")
      .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
      .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
      .replace(/#{1,6}\s*/g, "")
      .replace(/\*\*([^*]*)\*\*/g, "$1")
      .replace(/\*([^*]*)\*/g, "$1")
      .replace(/^>\s+/gm, "")
      .replace(/^\s*[-*]\s+/gm, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  /* 使用 Marked.js 渲染 Markdown */
  function renderMarkdown(mdText) {
    if (!mdText) return "";
    if (typeof window.marked !== "undefined" && typeof window.marked.parse === "function") {
      try {
        var renderer = new window.marked.Renderer();
        // 自定义链接：自动添加 target="_blank" rel="noopener"
        renderer.link = function (href, title, text) {
          var isExternal = /^https?:\/\//i.test(href);
          var extra = isExternal ? ' target="_blank" rel="noopener noreferrer"' : "";
          var titleAttr = title ? ' title="' + escapeHtml(title) + '"' : "";
          return '<a href="' + href + '"' + titleAttr + extra + ">" + text + "</a>";
        };
        // 自定义图片：自适应容器
        renderer.image = function (href, title, text) {
          var caption = text ? '<figcaption style="text-align:center;font-size:12.5px;color:var(--slate);margin-top:6px;">' + escapeHtml(text) + "</figcaption>" : "";
          return '<figure style="margin:20px auto;text-align:center;"><img src="' + href + '" alt="' + escapeHtml(text || "") + '" loading="lazy">' + caption + "</figure>";
        };
        return window.marked.parse(mdText, {
          renderer: renderer,
          gfm: true,
          breaks: true
        });
      } catch (e) {
        console.warn("Marked.js parse error:", e);
      }
    }
    // 回退简易渲染
    return "<p>" + escapeHtml(mdText).replace(/\n\n/g, "</p><p>").replace(/\n/g, "<br>") + "</p>";
  }

  /* 从 Markdown 文本中提取首个 H1 标题 */
  function extractFirstHeading(mdText, defaultTitle) {
    var match = String(mdText || "").match(/^#\s+(.+)$/m);
    return match ? match[1].trim() : defaultTitle;
  }

  /* 初始化与数据拉取 */
  function init() {
    setupTheme();
    setupLang();
    setupNav();
    bindEvents();
    loadAllNews();
  }

  function setupTheme() {
    var savedTheme = localStorage.getItem("dreameupho-theme") ||
      (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    document.documentElement.setAttribute("data-theme", savedTheme);

    var toggles = document.querySelectorAll(".theme-toggle");
    toggles.forEach(function (btn) {
      btn.addEventListener("click", function () {
        var now = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
        document.documentElement.setAttribute("data-theme", now);
        localStorage.setItem("dreameupho-theme", now);
      });
    });
  }

  function setupLang() {
    var btns = document.querySelectorAll(".lang-btn[data-lang]");
    btns.forEach(function (b) {
      if (b.getAttribute("data-lang") === currentLang) {
        b.classList.add("active");
        b.setAttribute("aria-pressed", "true");
      } else {
        b.classList.remove("active");
        b.setAttribute("aria-pressed", "false");
      }
      b.addEventListener("click", function () {
        var l = b.getAttribute("data-lang");
        if (l === currentLang) return;
        currentLang = l;
        localStorage.setItem("dreameupho-lang", l);
        document.documentElement.setAttribute("lang", l === "zh" ? "zh-CN" : "en");
        btns.forEach(function (x) {
          var act = x.getAttribute("data-lang") === l;
          x.classList.toggle("active", act);
          x.setAttribute("aria-pressed", act ? "true" : "false");
        });
        applyI18nTexts();
        routeView();
      });
    });
    document.documentElement.setAttribute("lang", currentLang === "zh" ? "zh-CN" : "en");
    applyI18nTexts();
  }

  function applyI18nTexts() {
    var t = I18N[currentLang] || I18N.zh;
    document.title = t.siteTitle;
    document.querySelectorAll("[data-i18n]").forEach(function (el) {
      var k = el.getAttribute("data-i18n");
      if (t[k]) el.textContent = t[k];
    });
    var sInput = document.getElementById("newsSearchInput");
    if (sInput) sInput.placeholder = t.searchPlaceholder;
  }

  function setupNav() {
    var nav = document.getElementById("nav");
    var prog = document.querySelector(".progress-line");
    var ham = document.getElementById("hamburger");
    var mm = document.getElementById("mobileMenu");
    var mmClose = document.getElementById("mmClose");

    window.addEventListener("scroll", function () {
      var y = window.scrollY;
      var th = 120;
      if (nav) {
        nav.classList.toggle("paper", y > th);
        nav.classList.toggle("scrolled", y > th + 40);
      }
      if (prog) {
        var h = document.documentElement.scrollHeight - window.innerHeight;
        var p = h > 0 ? (y / h) * 100 : 0;
        prog.style.width = Math.min(100, Math.max(0, p)) + "%";
      }
    }, { passive: true });

    if (ham && mm) {
      ham.addEventListener("click", function () {
        mm.classList.add("open");
        ham.setAttribute("aria-expanded", "true");
      });
    }
    if (mmClose && mm) {
      mmClose.addEventListener("click", function () {
        mm.classList.remove("open");
        if (ham) ham.setAttribute("aria-expanded", "false");
      });
    }
  }

  function loadAllNews() {
    if (location.protocol === "file:") {
      allNews = (D && Array.isArray(D.news) && D.news.length) ? D.news : [];
      routeView();
      return;
    }
    // 优先从后端拉取
    fetch(NEWS_API, { headers: { Accept: "application/json" } })
      .then(function (res) {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.json();
      })
      .then(function (d) {
        if (d && d.ok && Array.isArray(d.news)) {
          allNews = d.news;
        } else {
          throw new Error("fallback to static data");
        }
      })
      .catch(function () {
        return fetch("data/news.json", { cache: "no-cache" })
          .then(function (res) { return res.json(); })
          .then(function (items) {
            allNews = Array.isArray(items) ? items : (D.news || []);
          })
          .catch(function () {
            allNews = D.news || [];
          });
      })
      .then(function () {
        routeView();
      });
  }

  function bindEvents() {
    // 分类 Tab 切换
    var tabs = document.querySelectorAll(".news-tab-btn[data-cat]");
    tabs.forEach(function (tab) {
      tab.addEventListener("click", function () {
        tabs.forEach(function (t) { t.classList.remove("active"); });
        tab.classList.add("active");
        currentCategory = tab.getAttribute("data-cat");
        renderListView();
      });
    });

    // 搜索输入
    var searchInput = document.getElementById("newsSearchInput");
    if (searchInput) {
      searchInput.addEventListener("input", function (e) {
        currentSearch = e.target.value.trim().toLowerCase();
        renderListView();
      });
    }

    // 浏览器路由前进后退
    window.addEventListener("popstate", function () {
      routeView();
    });
  }

  /* 路由解析 */
  function routeView() {
    var params = new URLSearchParams(window.location.search);
    var idParam = params.get("id");
    var docParam = params.get("doc");
    var catParam = params.get("tag") || params.get("cat");

    if (catParam) {
      currentCategory = catParam;
      var tabs = document.querySelectorAll(".news-tab-btn[data-cat]");
      tabs.forEach(function (t) {
        t.classList.toggle("active", t.getAttribute("data-cat") === catParam);
      });
    }

    if (docParam) {
      openDocView(docParam, false);
    } else if (idParam) {
      openArticleView(parseInt(idParam, 10), false);
    } else {
      showListView();
    }
  }

  /* 显示列表视图 */
  function showListView() {
    activeArticleId = null;
    activeDocPath = null;
    var listView = document.getElementById("newsListView");
    var detailView = document.getElementById("newsDetailView");
    if (listView) listView.style.display = "block";
    if (detailView) detailView.style.display = "none";
    renderListView();
  }

  /* 渲染资讯列表 */
  function renderListView() {
    var grid = document.getElementById("newsListGrid");
    var empty = document.getElementById("newsEmptyState");
    var t = I18N[currentLang] || I18N.zh;
    var isZh = currentLang === "zh";

    if (!grid) return;

    var filtered = allNews.filter(function (item) {
      // 分类筛选
      if (currentCategory !== "all") {
        if (currentCategory === "docs") {
          if (!item.doc) return false;
        } else if (currentCategory === "notice" && item.tag !== "公告") {
          return false;
        } else if (currentCategory === "recruit" && item.tag !== "招募") {
          return false;
        } else if (currentCategory === "dev" && item.tag !== "开发") {
          return false;
        } else if (currentCategory === "interview" && item.tag !== "访谈") {
          return false;
        } else if (currentCategory === "translate" && item.tag !== "翻译") {
          return false;
        }
      }
      // 关键词搜索
      if (currentSearch) {
        var title = (isZh ? item.title : (item.titleEn || item.title)) || "";
        var content = (isZh ? item.content : (item.contentEn || item.content)) || "";
        var hitTitle = title.toLowerCase().indexOf(currentSearch) !== -1;
        var hitContent = content.toLowerCase().indexOf(currentSearch) !== -1;
        var hitTag = (item.tag || "").toLowerCase().indexOf(currentSearch) !== -1;
        if (!hitTitle && !hitContent && !hitTag) return false;
      }
      return true;
    });

    if (filtered.length === 0) {
      grid.innerHTML = "";
      if (empty) {
        empty.style.display = "block";
        var emptyTitleEl = empty.querySelector("h3");
        var emptyDescEl = empty.querySelector("p");
        if (allNews.length === 0) {
          if (emptyTitleEl) emptyTitleEl.textContent = isZh ? "暂无资讯文章" : "No News Articles Yet";
          if (emptyDescEl) emptyDescEl.textContent = isZh
            ? "官方资讯文章与开发日志锐意筹备中，敬请期待。"
            : "Official articles and dev logs are in preparation. Stay tuned.";
        } else {
          if (emptyTitleEl) emptyTitleEl.textContent = t.emptyTitle || "暂无匹配的资讯";
          if (emptyDescEl) emptyDescEl.textContent = isZh ? "可以尝试切换分类或搜索其他关键词。" : "Try selecting another category or searching different keywords.";
        }
      }
      return;
    }
    if (empty) empty.style.display = "none";

    grid.innerHTML = filtered.map(function (n) {
      var d = String(n.date || "").split("-");
      var title = isZh ? n.title : (n.titleEn || n.title);
      var content = isZh ? n.content : (n.contentEn || n.content);
      var excerpt = stripMarkdown(content);
      var tagCls = n.tag === "招募" ? "chip-gold" : (n.tag === "公告" ? "chip-slate" : (n.tag === "翻译" || n.tag === "访谈" ? "chip-blue" : "chip"));
      var attCount = (n.attachments && n.attachments.length) || 0;

      return '<div class="news-card fade-up in" data-news-id="' + n.id + '"' + (n.doc ? ' data-doc="' + escapeHtml(n.doc) + '"' : '') + '>' +
        '<div class="news-card-date">' +
          '<span class="nc-d">' + (d[2] || "01") + '</span>' +
          '<span class="nc-ym">' + (d[0] || "2026") + '.' + (d[1] || "08") + '</span>' +
        '</div>' +
        '<div class="news-card-body">' +
          '<div class="news-card-top">' +
            '<span class="chip ' + tagCls + '">' + escapeHtml(n.tag || "资讯") + '</span>' +
            (n.doc ? '<span class="news-card-badge">📄 ' + t.docBadge + '</span>' : '') +
          '</div>' +
          '<h3 class="news-card-title">' + escapeHtml(title) + '</h3>' +
          '<p class="news-card-excerpt">' + escapeHtml(excerpt.slice(0, 110) + (excerpt.length > 110 ? '…' : '')) + '</p>' +
          '<div class="news-card-footer">' +
            '<div class="news-card-badges">' +
              (attCount > 0 ? '<span class="news-card-badge">📎 ' + attCount + ' ' + (isZh ? '个附件' : 'files') + '</span>' : '') +
            '</div>' +
            '<span class="news-card-more">' + (n.doc ? t.viewDoc : t.readMore) + '</span>' +
          '</div>' +
        '</div>' +
      '</div>';
    }).join("");

    // 绑定点击进入详情
    grid.querySelectorAll(".news-card").forEach(function (card) {
      card.addEventListener("click", function () {
        var doc = card.getAttribute("data-doc");
        var id = card.getAttribute("data-news-id");
        if (doc) {
          openDocView(doc, true);
        } else if (id) {
          openArticleView(parseInt(id, 10), true);
        }
      });
    });
  }

  /* 打开指定常规资讯详情 */
  function openArticleView(id, pushHistory) {
    var article = allNews.find(function (n) { return n.id === id; });
    if (!article) return;

    activeArticleId = id;
    activeDocPath = null;
    if (pushHistory) {
      history.pushState({ id: id }, "", "?id=" + id);
    }

    var listView = document.getElementById("newsListView");
    var detailView = document.getElementById("newsDetailView");
    if (listView) listView.style.display = "none";
    if (detailView) detailView.style.display = "block";

    var isZh = currentLang === "zh";
    var t = I18N[currentLang] || I18N.zh;
    var title = isZh ? article.title : (article.titleEn || article.title);
    var content = isZh ? article.content : (article.contentEn || article.content);
    var tagCls = article.tag === "招募" ? "chip-gold" : (article.tag === "公告" ? "chip-slate" : (article.tag === "翻译" || article.tag === "访谈" ? "chip-blue" : "chip"));

    // 设置头部信息
    var titleEl = document.getElementById("articleTitle");
    var tagEl = document.getElementById("articleTag");
    var dateEl = document.getElementById("articleDate");
    var readTimeEl = document.getElementById("articleReadTime");
    var bodyEl = document.getElementById("articleBody");
    var attBox = document.getElementById("articleAttachments");

    if (titleEl) titleEl.textContent = title;
    if (tagEl) {
      tagEl.className = "chip " + tagCls;
      tagEl.textContent = article.tag || "资讯";
    }
    if (dateEl) dateEl.textContent = article.date || "";

    // 估算阅读时间
    var wordCount = (content || "").length;
    var readMin = Math.max(1, Math.ceil(wordCount / 350));
    if (readTimeEl) readTimeEl.textContent = t.readingTime.replace("{min}", readMin);

    // 渲染 Markdown 正文
    if (bodyEl) {
      bodyEl.innerHTML = renderMarkdown(content);
    }

    // 渲染附件
    renderAttachments(article.attachments, attBox, isZh);

    // 绑定复制链接等工具
    bindArticleTools("?id=" + id);

    // 上下一篇导航
    renderArticleNav(id);

    window.scrollTo({ top: 380, behavior: "smooth" });
  }

  /* 直接拉取并渲染外部 Markdown 文档 */
  function openDocView(docPath, pushHistory) {
    activeArticleId = null;
    activeDocPath = docPath;
    if (pushHistory) {
      history.pushState({ doc: docPath }, "", "?doc=" + encodeURIComponent(docPath));
    }

    var listView = document.getElementById("newsListView");
    var detailView = document.getElementById("newsDetailView");
    if (listView) listView.style.display = "none";
    if (detailView) detailView.style.display = "block";

    var t = I18N[currentLang] || I18N.zh;
    var titleEl = document.getElementById("articleTitle");
    var tagEl = document.getElementById("articleTag");
    var dateEl = document.getElementById("articleDate");
    var readTimeEl = document.getElementById("articleReadTime");
    var bodyEl = document.getElementById("articleBody");
    var attBox = document.getElementById("articleAttachments");

    if (titleEl) titleEl.textContent = docPath.split("/").pop();
    if (tagEl) {
      tagEl.className = "chip chip-gold";
      tagEl.textContent = "Markdown 文档";
    }
    if (dateEl) dateEl.textContent = "Doc";
    if (readTimeEl) readTimeEl.textContent = "";
    if (bodyEl) bodyEl.innerHTML = '<div style="text-align:center;padding:48px 0;color:var(--slate);"><span class="gold-note" style="font-size:24px;display:block;margin-bottom:12px;">♪</span>' + t.loadingText + '</div>';
    if (attBox) attBox.style.display = "none";

    fetch(docPath)
      .then(function (r) {
        if (!r.ok) throw new Error("Status " + r.status);
        return r.text();
      })
      .then(function (rawMd) {
        var firstTitle = extractFirstHeading(rawMd, docPath.split("/").pop());
        if (titleEl) titleEl.textContent = firstTitle;
        if (bodyEl) bodyEl.innerHTML = renderMarkdown(rawMd);
        var wc = rawMd.length;
        var rMin = Math.max(1, Math.ceil(wc / 400));
        if (readTimeEl) readTimeEl.textContent = t.readingTime.replace("{min}", rMin);
      })
      .catch(function (err) {
        console.error("Failed to load markdown doc:", err);
        if (bodyEl) {
          bodyEl.innerHTML = '<div class="news-empty-state"><span class="news-empty-icon">⚠️</span><p>' + t.loadFailedText + '</p><p style="font-size:12px;color:var(--slate);">' + escapeHtml(docPath) + '</p></div>';
        }
      });

    bindArticleTools("?doc=" + encodeURIComponent(docPath), docPath);
    renderDocNav();
    window.scrollTo({ top: 380, behavior: "smooth" });
  }

  /* 渲染附件区域 */
  function renderAttachments(attachments, attBox, isZh) {
    if (!attBox) return;
    if (!attachments || !attachments.length) {
      attBox.style.display = "none";
      attBox.innerHTML = "";
      return;
    }
    var t = I18N[currentLang] || I18N.zh;
    attBox.style.display = "block";
    attBox.innerHTML =
      '<h4 class="news-att-title">📎 ' + t.attachmentsTitle + '</h4>' +
      '<div class="news-att-list">' +
        attachments.map(function (att) {
          var name = isZh ? att.name : (att.nameEn || att.name);
          var desc = isZh ? att.desc : (att.descEn || att.desc);
          var icon = att.type === "pdf" ? "📕" : (att.type === "zip" ? "📦" : (att.type === "md" ? "📝" : "📎"));
          var isMd = att.type === "md" || /\.md$/i.test(att.url);
          var href = isMd ? "javascript:void(0)" : att.url;
          var clickAttr = isMd ? ' onclick="window.DE_NEWS && window.DE_NEWS.openDoc(\'' + escapeHtml(att.url) + '\')"' : ' target="_blank" rel="noopener"';
          return '<a class="news-att-item" href="' + href + '"' + clickAttr + '>' +
            '<div class="news-att-info">' +
              '<span class="news-att-icon">' + icon + '</span>' +
              '<div>' +
                '<div class="news-att-name">' + escapeHtml(name) + '</div>' +
                (desc ? '<div class="news-att-desc">' + escapeHtml(desc) + '</div>' : '') +
              '</div>' +
            '</div>' +
            '<div class="news-att-meta">' +
              (att.size ? '<span>' + escapeHtml(att.size) + '</span> ' : '') +
              '<span style="color:var(--blue);font-weight:600;">' + (isMd ? '在线查看 →' : '下载 ↓') + '</span>' +
            '</div>' +
          '</a>';
        }).join("") +
      '</div>';
  }

  /* 详情工具栏绑定（复制链接、原文链接等） */
  function bindArticleTools(queryPath, rawDocPath) {
    var t = I18N[currentLang] || I18N.zh;
    var copyBtn = document.getElementById("copyLinkBtn");
    var rawBtn = document.getElementById("viewRawBtn");

    if (copyBtn) {
      copyBtn.onclick = function () {
        var fullUrl = window.location.origin + window.location.pathname + queryPath;
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(fullUrl).then(function () {
            alert(t.copySuccess);
          });
        } else {
          prompt(t.copySuccess, fullUrl);
        }
      };
    }

    if (rawBtn) {
      if (rawDocPath) {
        rawBtn.style.display = "inline-flex";
        rawBtn.href = rawDocPath;
        rawBtn.target = "_blank";
      } else {
        rawBtn.style.display = "none";
      }
    }

    var backBtn = document.getElementById("newsBackBtn");
    if (backBtn) {
      backBtn.onclick = function () {
        history.pushState({}, "", window.location.pathname);
        showListView();
      };
    }
  }

  /* 上一篇/下一篇导航（资讯） */
  function renderArticleNav(currentId) {
    var navBox = document.getElementById("articleNav");
    if (!navBox) return;
    var t = I18N[currentLang] || I18N.zh;
    var idx = allNews.findIndex(function (n) { return n.id === currentId; });
    var prev = idx > 0 ? allNews[idx - 1] : null;
    var next = idx < allNews.length - 1 ? allNews[idx + 1] : null;

    navBox.innerHTML =
      (prev
        ? '<button type="button" class="news-nav-btn" id="prevArtBtn">' + t.prevArticle + '</button>'
        : '<span class="news-nav-btn disabled">' + t.prevArticle + '</span>') +
      '<button type="button" class="news-nav-btn back-list-mid" id="backToListNavMid">' + t.backList + '</button>' +
      (next
        ? '<button type="button" class="news-nav-btn" id="nextArtBtn">' + t.nextArticle + '</button>'
        : '<span class="news-nav-btn disabled">' + t.nextArticle + '</span>');

    if (prev) {
      document.getElementById("prevArtBtn").onclick = function () {
        if (prev.doc) openDocView(prev.doc, true);
        else openArticleView(prev.id, true);
      };
    }
    if (next) {
      document.getElementById("nextArtBtn").onclick = function () {
        if (next.doc) openDocView(next.doc, true);
        else openArticleView(next.id, true);
      };
    }
    var midBack = document.getElementById("backToListNavMid");
    if (midBack) {
      midBack.onclick = function () {
        history.pushState({}, "", window.location.pathname);
        showListView();
        window.scrollTo({ top: 380, behavior: "smooth" });
      };
    }
  }

  /* 外部文档的上下一篇导航 */
  function renderDocNav() {
    var navBox = document.getElementById("articleNav");
    if (!navBox) return;
    var t = I18N[currentLang] || I18N.zh;
    navBox.innerHTML =
      '<button type="button" class="news-nav-btn" id="backToListNav">' + t.backList + '</button>' +
      '<button type="button" class="news-nav-btn" onclick="window.scrollTo({top:0,behavior:\'smooth\'})">↑ 顶部</button>';

    document.getElementById("backToListNav").onclick = function () {
      history.pushState({}, "", window.location.pathname);
      showListView();
    };
  }

  // 暴露全局 API 便于行内调用
  window.DE_NEWS = {
    openArticle: function (id) { openArticleView(id, true); },
    openDoc: function (docPath) { openDocView(docPath, true); },
    showList: showListView
  };

  // 页面就绪
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
