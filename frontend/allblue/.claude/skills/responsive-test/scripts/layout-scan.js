// check-responsive-browser 에이전트가 javascript_tool로 페이지에 넣어 실행하는 레이아웃 검사 스크립트.
// 현재 뷰포트에서 가로 넘침, 잘린 글자, 작은 글자·클릭 대상, 화면을 많이 덮는 고정 요소를 찾는다.
// 화면을 바꾸지 않고 읽기만 한다. 결과는 JSON 객체로 돌려준다.
(() => {
  const MAX_ITEMS_PER_RULE = 15;
  const vw = document.documentElement.clientWidth;
  const vh = innerHeight;
  const issues = [];
  const counts = {};

  const selectorOf = (el) => {
    const parts = [];
    let node = el;
    while (node && node.nodeType === 1 && parts.length < 4) {
      if (node.id) {
        parts.unshift(`#${CSS.escape(node.id)}`);
        break;
      }
      const tag = node.tagName.toLowerCase();
      const parent = node.parentElement;
      const same = parent
        ? [...parent.children].filter((c) => c.tagName === node.tagName)
        : [];
      const index = same.indexOf(node) + 1;
      parts.unshift(same.length > 1 ? `${tag}:nth-of-type(${index})` : tag);
      node = parent;
    }
    return parts.join(" > ");
  };

  const add = (rule, el, detail) => {
    counts[rule] = (counts[rule] ?? 0) + 1;
    if (counts[rule] > MAX_ITEMS_PER_RULE) return;
    issues.push({
      rule,
      selector: selectorOf(el),
      className: String(el.className).slice(0, 120),
      detail,
    });
  };

  const isVisible = (el) => {
    const style = getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden") return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  };

  // 가로 스크롤 컨테이너(overflow-x: auto|scroll|hidden) 안의 요소는 의도된 넘침으로 본다
  const insideScrollContainer = (el) => {
    for (let node = el.parentElement; node; node = node.parentElement) {
      if (node === document.body) return false;
      const overflowX = getComputedStyle(node).overflowX;
      if (overflowX !== "visible" && overflowX !== "clip") return true;
    }
    return false;
  };

  const elements = [...document.body.querySelectorAll("*")].filter(isVisible);

  // 가로 넘침: 뷰포트 밖으로 나간 요소 중 가장 바깥쪽 것만
  const overflowing = new Set();
  for (const el of elements) {
    const rect = el.getBoundingClientRect();
    const out = rect.right > vw + 1 || rect.left < -1;
    if (!out || insideScrollContainer(el)) continue;
    if (el.parentElement && overflowing.has(el.parentElement)) {
      overflowing.add(el);
      continue;
    }
    overflowing.add(el);
    const width = Math.round(rect.width);
    const right = Math.round(rect.right);
    add("overflow-x", el, `너비 ${width}px, 끝 ${right}px / 뷰포트 ${vw}px`);
  }

  // 잘린 글자: overflow로 숨겨졌는데 말줄임표도 title도 없음
  for (const el of elements) {
    if (!el.textContent?.trim() || el.children.length > 0) continue;
    const style = getComputedStyle(el);
    const hidesX = style.overflowX === "hidden" || style.overflowX === "clip";
    const clipped = el.scrollWidth > el.clientWidth + 1;
    const ellipsis = style.textOverflow === "ellipsis";
    if (hidesX && clipped && (!ellipsis || !el.hasAttribute("title"))) {
      const how = ellipsis ? "말줄임표, title 없음" : "말줄임표 없이 잘림";
      const text = el.textContent.trim().slice(0, 40);
      add("text-clipped", el, `${how}: "${text}"`);
    }
  }

  // 작은 글자: 12px 미만
  for (const el of elements) {
    const hasText = [...el.childNodes].some(
      (n) => n.nodeType === Node.TEXT_NODE && n.textContent.trim(),
    );
    if (!hasText) continue;
    const size = parseFloat(getComputedStyle(el).fontSize);
    if (size < 12) add("small-text", el, `${size}px`);
  }

  // 클릭 대상: 좁은 화면(768px 미만)에서는 44px, 그 외에는 24px 기준
  const minTarget = vw < 768 ? 44 : 24;
  const targets = 'a[href], button, input, select, textarea, [role="button"]';
  for (const el of document.querySelectorAll(targets)) {
    if (!isVisible(el) || el.closest("p")) continue;
    const rect = el.getBoundingClientRect();
    if (rect.width < minTarget || rect.height < minTarget) {
      const size = `${Math.round(rect.width)}x${Math.round(rect.height)}px`;
      add("target-size", el, `${size} (기준 ${minTarget}px)`);
    }
  }

  // 고정 요소가 화면 높이의 30% 넘게 덮음 (좁은 화면에서 내용을 가림)
  for (const el of elements) {
    const position = getComputedStyle(el).position;
    if (position !== "fixed" && position !== "sticky") continue;
    const rect = el.getBoundingClientRect();
    const covered = (Math.min(rect.height, vh) * Math.min(rect.width, vw)) / vw;
    if (covered > vh * 0.3) {
      const ratio = Math.round((covered / vh) * 100);
      add("fixed-cover", el, `${position}, 화면 높이의 ${ratio}%`);
    }
  }

  // 미디어·차트가 부모보다 넓음
  for (const el of document.querySelectorAll("img, video, canvas, svg")) {
    const parent = el.parentElement;
    if (!parent || !isVisible(el) || insideScrollContainer(el)) continue;
    const width = el.getBoundingClientRect().width;
    const parentWidth = parent.getBoundingClientRect().width;
    if (width > parentWidth + 1) {
      const sizes = `${Math.round(width)}px > 부모 ${Math.round(parentWidth)}px`;
      add("media-wider", el, sizes);
    }
  }

  return {
    url: location.href,
    viewport: `${vw}x${vh}`,
    devicePixelRatio,
    documentWidth: document.documentElement.scrollWidth,
    horizontalScroll: document.documentElement.scrollWidth > vw,
    counts,
    truncated: Object.entries(counts)
      .filter(([, n]) => n > MAX_ITEMS_PER_RULE)
      .map(([rule]) => rule),
    issues,
  };
})();
