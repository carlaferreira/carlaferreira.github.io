// Theme toggle -------------------------------------------------------------
// Follows the system colour scheme until the visitor picks one; the choice is
// stored and applied early by the inline snippet in each page's <head>.

(() => {
  const root = document.documentElement;
  const system = window.matchMedia("(prefers-color-scheme: dark)");
  const SUN =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
  const MOON =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>';

  const isDark = () =>
    root.dataset.theme ? root.dataset.theme === "dark" : system.matches;

  const button = document.createElement("button");
  button.type = "button";
  button.className = "theme-toggle";

  function render() {
    const dark = isDark();
    button.innerHTML = dark ? SUN : MOON;
    button.setAttribute("aria-label", dark ? "Switch to light mode" : "Switch to dark mode");
    button.title = button.getAttribute("aria-label");
  }

  button.addEventListener("click", () => {
    const next = isDark() ? "light" : "dark";
    root.dataset.theme = next;
    try {
      localStorage.setItem("theme", next);
    } catch (e) {
      /* storage unavailable: the choice lasts for this page only */
    }
    render();
  });

  system.addEventListener("change", render);
  render();
  document.querySelector(".header-inner")?.append(button);
})();

// Scroll reveal ------------------------------------------------------------

const observer = new IntersectionObserver(
  (entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) {
        entry.target.classList.add("visible");
        observer.unobserve(entry.target);
      }
    }
  },
  { threshold: 0.08 }
);

document.querySelectorAll("main > *").forEach((el) => {
  el.classList.add("reveal");
  observer.observe(el);
});

// Publications: topic filter and structured data -----------------------------
// Entries carry data-topics; the filter hides the rest and any year left empty.
// `publications.html?topic=rep` opens with a topic already selected.

(() => {
  const bar = document.getElementById("filters");
  if (!bar) return;
  const lists = [...document.querySelectorAll("ul.pubs")];
  const items = lists.flatMap((ul) => [...ul.children]);
  const buttons = [...bar.querySelectorAll("button")];
  const count = document.getElementById("filters-count");

  function apply(topic) {
    let shown = 0;
    for (const li of items) {
      const match = !topic || (li.dataset.topics || "").split(" ").includes(topic);
      li.hidden = !match;
      if (match) shown++;
    }
    for (const ul of lists) {
      const empty = [...ul.children].every((li) => li.hidden);
      ul.hidden = empty;
      const heading = ul.previousElementSibling;
      if (heading && heading.tagName === "H2") heading.hidden = empty;
    }
    for (const b of buttons) b.setAttribute("aria-pressed", String(b.dataset.topic === topic));
    count.textContent = `${shown} ${shown === 1 ? "publication" : "publications"}`;
  }

  for (const b of buttons) {
    b.addEventListener("click", () => {
      const topic = b.dataset.topic;
      const url = new URL(location.href);
      if (topic) url.searchParams.set("topic", topic);
      else url.searchParams.delete("topic");
      url.hash = "";
      history.replaceState(null, "", url);
      apply(topic);
    });
  }

  const requested = new URLSearchParams(location.search).get("topic") || "";
  const known = buttons.some((b) => b.dataset.topic === requested);
  bar.hidden = false;
  apply(known ? requested : "");
  if (known && requested) bar.scrollIntoView({ block: "start" });

  // Describe each paper to search engines (schema.org ScholarlyArticle).
  const papers = items.map((li) => {
    const title = li.querySelector(".title");
    const venue = li.querySelector(".venue");
    const link = li.querySelector(".pub-links a:not([href^='bibtex'])");
    const heading = li.parentElement.previousElementSibling?.textContent || "";
    const year = (heading.match(/\b(19|20)\d{2}\b/) || venue?.textContent.match(/\b(19|20)\d{2}\b/) || [])[0];
    const authors = (li.firstChild?.textContent || "")
      .replace(/\s+/g, " ")
      .replace(/\.\s*$/, "")
      .split(/,\s*(?:and\s+)?|\s+and\s+/)
      .map((n) => n.trim())
      .filter(Boolean);
    return {
      "@type": "ScholarlyArticle",
      headline: title?.textContent.replace(/\s+/g, " ").replace(/\.$/, "").trim(),
      author: authors.map((name) => ({ "@type": "Person", name })),
      ...(year && { datePublished: year }),
      ...(venue && { isPartOf: venue.textContent.replace(/\s+/g, " ").trim() }),
      url: link ? link.href : `${location.origin}${location.pathname}#${li.id}`,
    };
  });
  const ld = document.createElement("script");
  ld.type = "application/ld+json";
  ld.textContent = JSON.stringify({ "@context": "https://schema.org", "@graph": papers });
  document.head.append(ld);
})();

// Network background -------------------------------------------------------
// Drifting nodes with links between close pairs — a small nod to
// distributed systems. Skipped when the user prefers reduced motion.

const canvas = document.getElementById("net");
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

if (canvas && !reducedMotion.matches) {
  const ctx = canvas.getContext("2d");
  const LINK_DIST = 150;
  let nodes = [];
  let w, h, dpr;

  function netColor() {
    return getComputedStyle(document.documentElement)
      .getPropertyValue("--net-color")
      .trim();
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = window.innerWidth;
    h = window.innerHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const count = Math.min(90, Math.floor((w * h) / 22000));
    nodes = Array.from({ length: count }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      vx: (Math.random() - 0.5) * 0.35,
      vy: (Math.random() - 0.5) * 0.35,
      r: 1 + Math.random() * 1.6,
    }));
  }

  function step() {
    ctx.clearRect(0, 0, w, h);
    const color = netColor();

    for (const n of nodes) {
      n.x += n.vx;
      n.y += n.vy;
      if (n.x < 0 || n.x > w) n.vx *= -1;
      if (n.y < 0 || n.y > h) n.vy *= -1;
    }

    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const dx = nodes[i].x - nodes[j].x;
        const dy = nodes[i].y - nodes[j].y;
        const d = Math.hypot(dx, dy);
        if (d < LINK_DIST) {
          ctx.strokeStyle = `rgba(${color}, ${0.14 * (1 - d / LINK_DIST)})`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(nodes[i].x, nodes[i].y);
          ctx.lineTo(nodes[j].x, nodes[j].y);
          ctx.stroke();
        }
      }
    }

    for (const n of nodes) {
      ctx.fillStyle = `rgba(${color}, 0.4)`;
      ctx.beginPath();
      ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
      ctx.fill();
    }

    requestAnimationFrame(step);
  }

  resize();
  window.addEventListener("resize", resize);
  requestAnimationFrame(step);
}
