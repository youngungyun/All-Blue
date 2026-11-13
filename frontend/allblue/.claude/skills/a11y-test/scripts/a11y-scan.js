// check-a11y-browser 에이전트가 javascript_tool로 페이지에 넣어 실행하는 접근성 검사 스크립트.
// 외부 라이브러리 없이 DOM에서 자동으로 판정할 수 있는 항목만 본다. 결과는 JSON 객체로 돌려준다.
// 자동 검사는 WCAG 위반의 일부만 잡는다. 키보드·스크린 리더 확인은 에이전트가 따로 한다.
(() => {
  const MAX_ITEMS_PER_RULE = 20;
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

  const snippetOf = (el) => el.outerHTML.replace(/\s+/g, " ").slice(0, 160);

  const add = (rule, wcag, el, detail) => {
    counts[rule] = (counts[rule] ?? 0) + 1;
    if (counts[rule] > MAX_ITEMS_PER_RULE) return;
    issues.push({
      rule,
      wcag,
      selector: el ? selectorOf(el) : null,
      snippet: el ? snippetOf(el) : null,
      detail,
    });
  };

  const isVisible = (el) => {
    const style = getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden") return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  };

  const textOfIds = (ids) =>
    ids
      .split(/\s+/)
      .map((id) => document.getElementById(id)?.textContent ?? "")
      .join(" ")
      .trim();

  // 접근 가능한 이름의 근사치 (aria-labelledby → aria-label → label → 내용 → title)
  const nameOf = (el) => {
    const labelledBy = el.getAttribute("aria-labelledby");
    if (labelledBy && textOfIds(labelledBy)) return textOfIds(labelledBy);
    const ariaLabel = el.getAttribute("aria-label")?.trim();
    if (ariaLabel) return ariaLabel;
    if (el.labels && el.labels.length > 0) {
      const text = [...el.labels].map((l) => l.textContent).join(" ");
      if (text.trim()) return text.trim();
    }
    const imgAlt = [...el.querySelectorAll("img[alt]")]
      .map((img) => img.getAttribute("alt"))
      .join(" ")
      .trim();
    const text = (el.textContent ?? "").trim();
    if (text || imgAlt) return `${text} ${imgAlt}`.trim();
    return el.getAttribute("title")?.trim() ?? "";
  };

  const FOCUSABLE =
    "a[href], button, input, select, textarea, summary, [tabindex], " +
    '[contenteditable="true"]';

  // 문서
  const lang = document.documentElement.getAttribute("lang");
  if (!lang) add("html-lang", "3.1.1", null, "<html>에 lang이 없음");
  const bodyText = document.body.innerText;
  if (lang && lang.startsWith("en") && /[가-힣]/.test(bodyText)) {
    add("html-lang", "3.1.1", null, `lang="${lang}"인데 본문이 한국어`);
  }
  if (!document.title.trim()) add("page-title", "2.4.2", null, "제목 없음");
  if (document.querySelectorAll('main, [role="main"]').length !== 1) {
    add("landmark-main", "1.3.1", null, "main 랜드마크가 1개가 아님");
  }

  // 제목 구조
  const headings = [...document.querySelectorAll("h1, h2, h3, h4, h5, h6")];
  const h1Count = headings.filter((h) => h.tagName === "H1").length;
  if (h1Count !== 1) add("heading-h1", "1.3.1", null, `h1이 ${h1Count}개`);
  headings.reduce((prev, h) => {
    const level = Number(h.tagName[1]);
    if (prev && level > prev + 1) {
      add("heading-order", "1.3.1", h, `h${prev} 다음에 h${level}`);
    }
    return level;
  }, 0);

  // 이미지
  for (const img of document.querySelectorAll("img")) {
    if (!img.hasAttribute("alt")) add("img-alt", "1.1.1", img, "alt 없음");
  }
  for (const el of document.querySelectorAll('[role="img"], svg[role]')) {
    if (!nameOf(el)) add("img-alt", "1.1.1", el, 'role="img"에 이름 없음');
  }

  // 대화형 요소의 이름
  const named =
    'a[href], button, [role="button"], [role="link"], [role="tab"], ' +
    '[role="checkbox"], [role="switch"], [role="menuitem"]';
  for (const el of document.querySelectorAll(named)) {
    if (isVisible(el) && !nameOf(el)) {
      add("control-name", "4.1.2", el, "버튼·링크에 접근 가능한 이름 없음");
    }
  }
  for (const el of document.querySelectorAll("input, select, textarea")) {
    if (el.type === "hidden" || !isVisible(el)) continue;
    if (!nameOf(el)) {
      const detail = el.getAttribute("placeholder")
        ? "연결된 label 없음 (placeholder만 있음)"
        : "연결된 label 없음";
      add("form-label", "1.3.1", el, detail);
    }
  }

  // 키보드
  for (const el of document.querySelectorAll("[tabindex]")) {
    if (Number(el.getAttribute("tabindex")) > 0) {
      add("tabindex-positive", "2.4.3", el, "tabindex가 0보다 큼");
    }
  }
  for (const el of document.querySelectorAll('[aria-hidden="true"]')) {
    const focusable = [el, ...el.querySelectorAll(FOCUSABLE)].find(
      (f) => f.matches(FOCUSABLE) && f.getAttribute("tabindex") !== "-1",
    );
    if (focusable) {
      add("aria-hidden-focus", "4.1.2", focusable, "aria-hidden 안에 포커스");
    }
  }
  const interactiveTags = new Set([
    "A",
    "BUTTON",
    "INPUT",
    "SELECT",
    "TEXTAREA",
    "SUMMARY",
    "LABEL",
    "VIDEO",
  ]);
  for (const el of document.body.querySelectorAll("*")) {
    if (interactiveTags.has(el.tagName) || el.closest("a, button, label")) {
      continue;
    }
    if (el.hasAttribute("role") || el.hasAttribute("tabindex")) continue;
    const parent = el.parentElement;
    const pointer = getComputedStyle(el).cursor === "pointer";
    const parentPointer =
      parent !== null && getComputedStyle(parent).cursor === "pointer";
    if (pointer && !parentPointer && isVisible(el)) {
      add(
        "clickable-non-interactive",
        "2.1.1",
        el,
        "cursor:pointer인데 button/a가 아님 (onClick이 달린 div 의심)",
      );
    }
  }

  // 중복 id (aria-labelledby, label[for] 연결이 깨짐)
  const ids = new Map();
  for (const el of document.querySelectorAll("[id]")) {
    ids.set(el.id, (ids.get(el.id) ?? 0) + 1);
  }
  for (const [id, n] of ids) {
    if (n > 1) add("duplicate-id", "4.1.1", null, `id="${id}" ${n}개`);
  }

  // 대비 (단색 배경만 계산, 배경 이미지·그라디언트는 수동 확인)
  const parseColor = (value) => {
    const m = value.match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const [r, g, b, a = 1] = m[1]
      .split(/[\s,/]+/)
      .filter(Boolean)
      .map(Number);
    return { r, g, b, a };
  };
  const luminance = ({ r, g, b }) => {
    const ch = [r, g, b].map((v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
  };
  const backgroundOf = (el) => {
    for (let node = el; node; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.backgroundImage !== "none") return null;
      const color = parseColor(style.backgroundColor);
      if (color && color.a >= 1) return color;
    }
    return { r: 255, g: 255, b: 255, a: 1 };
  };
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const checked = new Set();
  while (walker.nextNode()) {
    const el = walker.currentNode.parentElement;
    if (!el || checked.has(el) || !walker.currentNode.textContent.trim()) {
      continue;
    }
    checked.add(el);
    if (!isVisible(el)) continue;
    const style = getComputedStyle(el);
    const fg = parseColor(style.color);
    const bg = backgroundOf(el);
    if (!fg || !bg || fg.a < 1) continue;
    const [hi, lo] = [luminance(fg), luminance(bg)].sort((x, y) => y - x);
    const ratio = (hi + 0.05) / (lo + 0.05);
    const size = parseFloat(style.fontSize);
    const bold = Number(style.fontWeight) >= 700;
    const large = size >= 24 || (bold && size >= 18.66);
    const required = large ? 3 : 4.5;
    if (ratio < required) {
      add(
        "color-contrast",
        "1.4.3",
        el,
        `대비 ${ratio.toFixed(2)}:1 (기준 ${required}:1, ${size}px)`,
      );
    }
  }

  // 클릭 대상 크기 (24x24 CSS px 미만, 문장 안의 링크는 제외)
  for (const el of document.querySelectorAll("a[href], button, input")) {
    if (!isVisible(el) || el.closest("p, li")) continue;
    const rect = el.getBoundingClientRect();
    if (rect.width < 24 || rect.height < 24) {
      const w = Math.round(rect.width);
      const h = Math.round(rect.height);
      add("target-size", "2.5.8", el, `${w}x${h}px`);
    }
  }

  // 참고: 실시간 알림 영역 (판정하지 않고 목록만)
  const liveRegions = [
    ...document.querySelectorAll(
      '[aria-live], [role="status"], [role="alert"], [role="log"]',
    ),
  ].map((el) => ({
    selector: selectorOf(el),
    live: el.getAttribute("aria-live") ?? el.getAttribute("role"),
    text: (el.textContent ?? "").trim().slice(0, 80),
  }));

  return {
    url: location.href,
    viewport: `${innerWidth}x${innerHeight}`,
    colorScheme: matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light",
    counts,
    truncated: Object.entries(counts)
      .filter(([, n]) => n > MAX_ITEMS_PER_RULE)
      .map(([rule]) => rule),
    issues,
    liveRegions,
  };
})();
