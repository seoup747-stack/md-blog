/* 글 상세 페이지(post.html) 로직 */
(function () {
  var escapeHtml = window.MdBlogUtils.escapeHtml;
  var formatDate = window.MdBlogUtils.formatDate;

  function renderTagBadges(post) {
    if (!post.tags || !post.tags.length) return "";
    return (
      '<div class="post-tags">' +
      post.tags
        .map(function (t) {
          return (
            '<a class="tag-badge" href="index.html?tag=' +
            encodeURIComponent(t) +
            '">' +
            escapeHtml(t) +
            "</a>"
          );
        })
        .join("") +
      "</div>"
    );
  }

  // 세무 상담과 이어지는 카드뉴스 글에만 붙인다(증시 브리핑 등에는 표시하지 않음).
  function renderConsultCta(post) {
    if (!post.tags || post.tags.indexOf("카드뉴스") === -1) return "";
    return (
      '<aside class="consult-cta" aria-labelledby="consult-cta-title">' +
      '<h2 id="consult-cta-title">우리 회사는 어떻게 적용될까요?</h2>' +
      "<p>김포세무회계사무소에 문의해 주세요.</p>" +
      '<div class="consult-cta-actions">' +
      '<a class="consult-cta-button consult-cta-primary" href="tel:0319997017">전화 상담 031-999-7017</a>' +
      '<a class="consult-cta-button" href="https://seoup747-stack.github.io/gimpo-tax/">사무소 홈페이지 보기</a>' +
      "</div></aside>"
    );
  }

  function getSlug() {
    return new URLSearchParams(window.location.search).get("slug");
  }

  async function loadPosts() {
    // main.js의 loadPosts()와 같은 이유로 캐시된 예전 목록을 쓰지 않는다.
    var res = await fetch("posts/manifest.json", { cache: "no-cache" });
    if (!res.ok) throw new Error("manifest.json을 불러오지 못했습니다.");
    var data = await res.json();
    return Array.isArray(data) ? data : data.posts || [];
  }

  function renderMessage(html) {
    document.getElementById("post-article").innerHTML =
      '<p class="error-state">' + html + "</p>";
  }

  async function init() {
    var slug = getSlug();
    if (!slug) {
      renderMessage("잘못된 주소입니다. 목록에서 글을 선택해 주세요.");
      return;
    }

    var posts;
    try {
      posts = await loadPosts();
    } catch (err) {
      renderMessage(
        "글 목록을 불러오지 못했습니다.<br>로컬 서버로 실행 중인지 확인해 주세요."
      );
      console.error(err);
      return;
    }

    var post = posts.find(function (p) {
      return p.slug === slug;
    });
    if (!post) {
      renderMessage("해당 글을 찾을 수 없습니다.");
      return;
    }

    try {
      var res = await fetch("posts/" + post.file, { cache: "no-cache" });
      if (!res.ok) throw new Error("마크다운 파일을 불러오지 못했습니다.");
      var raw = await res.text();
      var bodyHtml = window.parseMarkdown(raw);

      document.title = post.title + " · 김포세무회계사무소";
      document.getElementById("post-article").innerHTML =
        '<header class="post-header">' +
        '<div class="post-meta">' +
        formatDate(post.date) +
        "</div>" +
        "<h1>" +
        escapeHtml(post.title) +
        "</h1>" +
        renderTagBadges(post) +
        "</header>" +
        '<div class="post-content">' +
        bodyHtml +
        "</div>" +
        renderConsultCta(post);
    } catch (err) {
      renderMessage("글을 불러오는 중 문제가 발생했습니다.");
      console.error(err);
    }
  }

  document.addEventListener("DOMContentLoaded", function () {
    var toggle = document.getElementById("theme-toggle");
    if (toggle && window.MdBlogTheme) window.MdBlogTheme.initThemeToggle(toggle);
    init();
  });
})();
