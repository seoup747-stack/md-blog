/* 글 목록 페이지(index.html) 로직: 목록 렌더링, 태그 필터, 검색 */
(function () {
  var allPosts = [];
  var bodyCache = {}; // slug -> 소문자 원문 (검색용, 백그라운드로 채워짐)
  var state = { tag: "", query: "" };
  var escapeHtml = window.MdBlogUtils.escapeHtml;
  var formatDate = window.MdBlogUtils.formatDate;

  async function loadPosts() {
    // GitHub Pages가 max-age=600으로 내보내서, 그냥 fetch하면 새 글을 올려도 10분간
    // 예전 목록이 보인다. no-cache는 매번 서버에 바뀌었는지만 확인(바뀐 게 없으면 304)한다.
    var res = await fetch("posts/manifest.json", { cache: "no-cache" });
    if (!res.ok) throw new Error("manifest.json을 불러오지 못했습니다.");
    var data = await res.json();
    return Array.isArray(data) ? data : data.posts || [];
  }

  // --- URL 상태 동기화 (?tag=, ?q=) ---
  function readStateFromUrl() {
    var params = new URLSearchParams(window.location.search);
    state.tag = params.get("tag") || "";
    state.query = params.get("q") || "";
  }

  function writeStateToUrl() {
    var params = new URLSearchParams();
    if (state.tag) params.set("tag", state.tag);
    if (state.query) params.set("q", state.query);
    var qs = params.toString();
    var newUrl =
      window.location.pathname + (qs ? "?" + qs : "");
    window.history.replaceState(null, "", newUrl);
  }

  // --- 카테고리 칩 ---
  // 글의 태그를 묶어 보여주는 카테고리. 여기 없는 태그의 글은 검색으로 찾는다.
  var CATEGORIES = [
    { name: "제조업", tags: ["제조업"] },
    { name: "법인·대표자", tags: ["법인대표자", "법인설립", "법인부동산", "자기주식"] },
    { name: "상속·증여", tags: ["상속세", "증여세"] },
    { name: "건설업·기업진단", tags: ["건설업", "기업진단"] },
    { name: "재무·세무관리", tags: ["재무관리", "세무조사", "회계감사", "정부지원금"] },
    { name: "미국증시", tags: ["미국증시"] },
  ];

  function renderTagChips() {
    var container = document.getElementById("tag-filter");
    var names = CATEGORIES.map(function (c) {
      return c.name;
    });
    // 글의 태그 배지나 "전체 보기"로 들어온 개별 태그는 무엇을 보는 중인지 알 수 있게 칩으로 덧붙인다.
    if (state.tag && names.indexOf(state.tag) === -1) names.push(state.tag);

    var chips = [""].concat(names).map(function (name) {
      return (
        '<button type="button" class="tag-chip' +
        (state.tag === name ? " active" : "") +
        '" data-tag="' +
        escapeHtml(name) +
        '">' +
        escapeHtml(name || "전체") +
        "</button>"
      );
    });
    container.innerHTML = chips.join("");

    container.querySelectorAll(".tag-chip").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.tag = btn.getAttribute("data-tag") || "";
        writeStateToUrl();
        renderTagChips();
        renderList();
      });
    });
  }

  // --- 검색/필터 매칭 ---
  function matchesQuery(post, query) {
    if (!query) return true;
    var q = query.toLowerCase();
    var haystack =
      post.title + " " + (post.summary || "") + " " + (post.tags || []).join(" ");
    if (haystack.toLowerCase().indexOf(q) !== -1) return true;
    var body = bodyCache[post.slug];
    return !!body && body.indexOf(q) !== -1;
  }

  function matchesTag(post, tag) {
    if (!tag) return true;
    var category = CATEGORIES.find(function (c) {
      return c.name === tag;
    });
    var wanted = category ? category.tags : [tag];
    return (post.tags || []).some(function (t) {
      return wanted.indexOf(t) !== -1;
    });
  }

  function getFilteredPosts() {
    return allPosts
      .filter(function (post) {
        return matchesTag(post, state.tag) && matchesQuery(post, state.query);
      })
      .sort(function (a, b) {
        return new Date(b.date) - new Date(a.date);
      });
  }

  // 썸네일 문구: manifest의 thumb(줄바꿈 \n)를 쓰고, 없으면 제목을 ": "나 " · "에서 나눈다.
  function thumbLines(post) {
    return post.thumb ? post.thumb.split("\n") : post.title.split(/: | · /);
  }

  function renderCard(post) {
    return (
      '<a class="post-card" href="post.html?slug=' +
      encodeURIComponent(post.slug) +
      '" title="' +
      escapeHtml(post.title) +
      '">' +
      '<div class="post-thumb" aria-hidden="true"><div class="post-thumb-text">' +
      thumbLines(post)
        .map(function (line) {
          return "<span>" + escapeHtml(line) + "</span>";
        })
        .join("") +
      "</div></div>" +
      "<h2>" +
      escapeHtml(post.title) +
      "</h2>" +
      '<div class="post-meta">' +
      formatDate(post.date) +
      "</div>" +
      "</a>"
    );
  }

  // 처음 들어왔을 때(태그 "전체" + 검색어 없음) 보여줄 섹션. 매일 자동 발행되는 증시
  // 브리핑이 목록을 뒤덮지 않도록 섹션별로 최신 글 몇 개만 보여주고, 나머지는
  // "전체 보기"(= 해당 태그 필터)로 넘긴다.
  var HOME_SECTIONS = [
    { title: "제조업 세무", tag: "제조업", limit: 5 },
    { title: "카드뉴스", tag: "카드뉴스", limit: 5 },
    { title: "미국 증시 브리핑", tag: "미국증시", limit: 5 },
  ];

  function setTag(tag) {
    state.tag = tag;
    writeStateToUrl();
    renderTagChips();
    renderList();
    document.querySelector(".toolbar").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function renderHomeSections(container) {
    container.className = "home-sections";
    var html = HOME_SECTIONS.map(function (section) {
      var all = getFilteredPosts().filter(function (post) {
        return matchesTag(post, section.tag);
      });
      if (!all.length) return "";
      return (
        '<section class="home-section">' +
        '<div class="home-section-head">' +
        '<h2 class="section-title">' + escapeHtml(section.title) + "</h2>" +
        (all.length > section.limit
          ? '<button type="button" class="section-more" data-tag="' + escapeHtml(section.tag) + '">' +
            "전체 보기 (" + all.length + ") →</button>"
          : "") +
        "</div>" +
        '<div class="post-list">' + all.slice(0, section.limit).map(renderCard).join("") + "</div>" +
        "</section>"
      );
    }).join("");

    container.innerHTML = html || '<p class="empty-state">아직 글이 없습니다.</p>';
    container.querySelectorAll(".section-more").forEach(function (btn) {
      btn.addEventListener("click", function () {
        setTag(btn.getAttribute("data-tag"));
      });
    });
  }

  function renderList() {
    var container = document.getElementById("post-list");
    if (!state.tag && !state.query) {
      renderHomeSections(container);
      return;
    }
    container.className = "post-list";
    var posts = getFilteredPosts();
    if (!posts.length) {
      container.innerHTML =
        '<p class="empty-state">조건에 맞는 글이 없습니다.</p>';
      return;
    }
    container.innerHTML = posts.map(renderCard).join("");
  }

  // --- 검색용 본문 백그라운드 프리페치 ---
  function prefetchBodies() {
    allPosts.forEach(function (post) {
      fetch("posts/" + post.file)
        .then(function (res) {
          return res.ok ? res.text() : "";
        })
        .then(function (text) {
          bodyCache[post.slug] = text.toLowerCase();
          // 이미 입력된 검색어가 있으면, 캐시가 채워진 뒤 결과가 바뀔 수 있으니 다시 그린다.
          if (state.query) renderList();
        })
        .catch(function () {
          /* 본문 검색은 부가 기능이므로 실패해도 무시 */
        });
    });
  }

  var searchDebounceTimer = null;
  function onSearchInput(value) {
    clearTimeout(searchDebounceTimer);
    searchDebounceTimer = setTimeout(function () {
      state.query = value.trim();
      writeStateToUrl();
      renderList();
    }, 150);
  }

  async function init() {
    var container = document.getElementById("post-list");
    readStateFromUrl();

    var searchInput = document.getElementById("search-input");
    searchInput.value = state.query;
    searchInput.addEventListener("input", function (e) {
      onSearchInput(e.target.value);
    });

    try {
      allPosts = await loadPosts();
      renderTagChips();
      renderList();
      prefetchBodies();
    } catch (err) {
      container.innerHTML =
        '<p class="error-state">글 목록을 불러오지 못했습니다.<br>' +
        "브라우저에서 파일을 직접 여는 대신, 로컬 서버로 실행 중인지 확인해 주세요.</p>";
      console.error(err);
    }
  }

  document.addEventListener("DOMContentLoaded", function () {
    var toggle = document.getElementById("theme-toggle");
    if (toggle && window.MdBlogTheme) window.MdBlogTheme.initThemeToggle(toggle);
    init();
  });
})();
