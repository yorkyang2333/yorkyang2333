(() => {
  "use strict";

  const byId = id => document.getElementById(id);
  const languageKey = "yorkyang2333-language";
  const cacheKey = "yorkyang2333-github-cache";
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const opening = byId("opening-line");
  const line = opening.querySelector(".words");
  const languageButton = byId("language");
  const masthead = byId("masthead");
  const chapters = [...masthead.querySelectorAll("nav a")].map(link => ({
    link, section: document.querySelector(link.hash)
  }));
  const translations = [];
  for (const [attribute, target] of [["data-zh", null], ["data-zh-label", "aria-label"], ["data-zh-alt", "alt"]]) {
    for (const node of document.querySelectorAll("[" + attribute + "]")) {
      const en = target ? node.getAttribute(target) : node.textContent;
      const zh = node.getAttribute(attribute);
      translations.push(isChinese => {
        const text = isChinese ? zh : en;
        if (target) node.setAttribute(target, text);
        else node.textContent = text;
      });
    }
  }

  const preferred = /^zh\b/i.test(navigator.language) ? "zh" : "en";
  let language = preferred;
  try {
    const saved = localStorage.getItem(languageKey);
    if (saved === "en" || saved === "zh") language = saved;
  } catch { /* Storage is optional. */ }

  let typingTimer;
  let record;
  let state = "pending";
  const t = (en, zh) => language === "zh" ? zh : en;

  function finishLine() {
    if (!typingTimer) return;
    clearInterval(typingTimer);
    typingTimer = null;
    line.textContent = line.dataset.full;
    opening.classList.remove("typing");
    opening.removeAttribute("aria-label");
  }

  function typeLine() {
    if (reduceMotion.matches || (location.hash && location.hash !== "#prologue")) return;
    const letters = Array.from(line.textContent);
    line.dataset.full = line.textContent;
    opening.setAttribute("aria-label", [...opening.querySelectorAll("span")].map(part => part.textContent).join(" "));
    opening.classList.add("typing");
    line.textContent = letters.shift();
    line.dataset.rest = letters.join("");
    typingTimer = setInterval(() => {
      line.textContent += letters.shift();
      line.dataset.rest = letters.join("");
      if (!letters.length) finishLine();
    }, t(30, 55));
  }

  opening.addEventListener("click", event => {
    if (!typingTimer) return;
    event.preventDefault();
    finishLine();
  });
  reduceMotion.addEventListener("change", finishLine);

  function translate() {
    finishLine();
    document.documentElement.lang = t("en", "zh-CN");
    for (const apply of translations) apply(language === "zh");
    renderRecord();
  }

  languageButton.addEventListener("click", () => {
    language = t("zh", "en");
    try { localStorage.setItem(languageKey, language); } catch { /* Session only. */ }
    translate();
  });
  window.addEventListener("storage", event => {
    if (event.key !== languageKey) return;
    language = ["zh", "en"].includes(event.newValue) ? event.newValue : preferred;
    translate();
  });

  function trackChapter() {
    const top = masthead.offsetHeight + 32;
    const atBottom = innerHeight + scrollY >= document.documentElement.scrollHeight - 2;
    let current;
    for (const chapter of chapters) {
      if (chapter.section.getBoundingClientRect().top <= top || atBottom) current = chapter;
    }
    masthead.classList.toggle("on-paper", !!current && current.link.hash !== "#contact");
    masthead.classList.toggle("scrolled", scrollY > 24);
    for (const { link } of chapters) {
      if (link === current?.link) link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
    }
  }

  function setupChapters() {
    let scheduled = false;
    function schedule() {
      if (scheduled) return;
      scheduled = true;
      requestAnimationFrame(() => {
        scheduled = false;
        trackChapter();
      });
    }
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    new ResizeObserver(schedule).observe(document.body);
    trackChapter();
    if (!("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add("seen");
        observer.unobserve(entry.target);
      }
    });
    document.querySelectorAll(".reveal, .stamp").forEach(item => observer.observe(item));
  }

  // Read the public record once per tab for five minutes, including across language changes.
  async function getRecord() {
    try {
      const cached = JSON.parse(sessionStorage.getItem(cacheKey));
      if (cached && Date.now() - cached.timestamp < 300000) return cached.data;
    } catch { /* Ignore a missing or damaged cache. */ }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    async function request(path) {
      const response = await fetch("https://api.github.com/users/yorkyang2333" + path, {
        signal: controller.signal, headers: { Accept: "application/vnd.github+json" }
      });
      if (!response.ok) throw new Error("GitHub " + response.status);
      return response.json();
    }
    try {
      const [profile, repos, events] = await Promise.all([
        request(""), request("/repos?per_page=100&sort=updated"), request("/events/public?per_page=100")
      ]);
      const data = { profile, repos, events };
      try {
        sessionStorage.setItem(cacheKey, JSON.stringify({ timestamp: Date.now(), data }));
      } catch { /* The record is still usable without a cache. */ }
      return data;
    } finally {
      clearTimeout(timeout);
    }
  }

  function element(tag, text) {
    const node = document.createElement(tag);
    node.textContent = text;
    return node;
  }

  function entry(date, name, detail, showTime = false) {
    const row = document.createElement("li");
    const time = element("time", date.toLocaleDateString(t("en-GB", "zh-CN"), {
      month: "short", day: "numeric", timeZone: "Asia/Shanghai"
    }));
    if (showTime) {
      const clock = date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Shanghai" });
      time.append(" ", clock);
    }
    time.dateTime = date.toISOString();
    const anchor = element("a", name);
    if (/^[\w.-]+\/[\w.-]+$/.test(name)) anchor.href = "https://github.com/" + name;
    row.append(time, anchor, element("span", detail));
    return row;
  }

  function renderRecord() {
    const status = byId("status");
    if (state === "pending") {
      status.textContent = t("Reading GitHub…", "正在读取 GitHub 记录……");
      return;
    }
    if (state === "snapshot") {
      status.textContent = t("GitHub is unavailable. The latest saved charts are below.", "暂时无法连接 GitHub，以下是最近保存的统计图。");
      return;
    }
    const { profile, events, repos } = record;
    const total = field => repos.reduce((sum, repo) => sum + (repo[field] || 0), 0);
    const number = new Intl.NumberFormat(t("en-US", "zh-CN"));
    status.textContent = profile.public_repos > repos.length
      ? t("Stars and forks cover the 100 most recently updated repositories.", "Star 和 Fork 统计最近更新的 100 个仓库。")
      : t("Public GitHub activity · UTC+8", "GitHub 公开活动 · UTC+8");
    const stats = [
      [t("Repositories", "公开仓库"), profile.public_repos],
      [t("Followers", "关注者"), profile.followers],
      ["Stars", total("stargazers_count")], ["Forks", total("forks_count")]
    ];
    byId("counts").replaceChildren(...stats.map(([name, value]) => {
      const item = document.createElement("div");
      item.append(element("dt", name), element("dd", number.format(value)));
      return item;
    }));
    const actions = {
      PushEvent: t("Pushed commits", "推送提交"),
      CreateEvent: t("Created a ref", "新建分支或标签"),
      IssuesEvent: t("Issue activity", "更新议题"),
      PullRequestEvent: t("Pull request", "拉取请求"),
      WatchEvent: t("Starred", "收藏仓库"),
      ForkEvent: t("Forked", "复刻仓库"),
      ReleaseEvent: t("Release", "发布版本")
    };
    const latest = events.filter(e => Object.hasOwn(actions, e.type) && e.repo).slice(0, 6)
      .map(e => entry(new Date(e.created_at), e.repo.name, actions[e.type], true));
    const projects = repos.filter(repo => !repo.fork).slice(0, 4)
      .map(repo => entry(new Date(repo.updated_at), repo.full_name, repo.language || "—"));
    for (const [id, items] of [["events", latest], ["repos", projects]]) {
      if (!items.length) items.push(element("li", t("No recent activity.", "近期暂无记录。")));
      byId(id).replaceChildren(...items);
    }
    byId("live").hidden = false;
  }

  async function loadRecord() {
    try {
      record = await getRecord();
      state = "live";
      renderRecord();
    } catch {
      state = "snapshot";
      byId("appendix").open = true;
      renderRecord();
    }
  }

  translate();
  languageButton.hidden = false;
  setupChapters();
  typeLine();
  loadRecord();
})();
