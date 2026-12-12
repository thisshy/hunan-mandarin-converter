const FALLBACK_DATA = {
  designGoal:
    "面向高频口语场景，形成集双向转换、场景表达、词库维护与质量反馈于一体的湖南方言互转应用。",
  workflow: [
    "选择方言区域与使用场景，建立当前语境。",
    "输入普通话或方言文本，生成推荐结果与候选表达。",
    "结合转换依据完成结果判断与一键应用。",
    "在词库与评测页面完成持续维护与反馈闭环。"
  ],
  navTabs: [
    { id: "translate", label: "转译", hint: "核心入口", summary: "承担普通话与方言双向转换，以及候选结果输出。" },
    { id: "scene", label: "场景", hint: "语境组织", summary: "按日常、校园、文旅、内容表达组织常用表达。" },
    { id: "lexicon", label: "词库", hint: "维护更新", summary: "集中展示待审核词条与高频词库，支持持续迭代。" },
    { id: "insights", label: "评测", hint: "效果反馈", summary: "展示转换质量、用户反馈与阶段性趋势。" }
  ],
  scenePacks: Object.entries(Xiang.scenes).map(([id, scene]) => ({ id, name: scene.name })),
  dialectRegions: Object.entries(Xiang.regions).map(([id, region]) => ({ id, name: region.name })),

  reviewQueue: [
    { type: "upsert", mandarin: "图书馆", hunan: "图书馆子", reason: "校园场景新增", state: "待审核" },
    { type: "upsert", mandarin: "导航", hunan: "带路", reason: "文旅场景增强", state: "待审核" },
    { type: "delete", mandarin: "视频", hunan: "片片", reason: "表达过旧", state: "待复核" }
  ],
  evaluationRecords: [
    { scene: "daily", dialect: "changsha", mode: "m2h", accuracy: 4.8, naturalness: 4.6, note: "熟人聊天命中较稳定", time: "03-18 14:30" },
    { scene: "campus", dialect: "xiangtan", mode: "m2h", accuracy: 4.5, naturalness: 4.4, note: "校园词包对课堂表达更有效", time: "03-19 09:12" },
    { scene: "travel", dialect: "zhuzhou", mode: "m2h", accuracy: 4.2, naturalness: 4.3, note: "问路句式还可继续压缩", time: "03-20 19:05" },
    { scene: "video", dialect: "changsha", mode: "m2h", accuracy: 4.7, naturalness: 4.8, note: "情绪口语和互动引导更贴近短视频", time: "03-22 21:14" }
  ],
  kpis: {
    prototype: "App 展示版",
    taskPath: "4 类场景",
    avgScore: "4.6 / 5",
    approvalLatency: "待审核"
  },
  trendSeries: [
    { label: "第1周", value: 62 },
    { label: "第2周", value: 74 },
    { label: "第3周", value: 81 },
    { label: "第4周", value: 78 },
    { label: "第5周", value: 89 },
    { label: "第6周", value: 94 }
  ]
};

const refs = {
  briefStats: document.getElementById("briefStats"),
  designGoal: document.getElementById("designGoal"),
  flowList: document.getElementById("flowList"),
  moduleStrip: document.getElementById("moduleStrip"),
  bottomNav: document.getElementById("bottomNav"),
  dialectSelect: document.getElementById("dialectSelect"),
  sceneSelect: document.getElementById("sceneSelect"),
  sourceInput: document.getElementById("sourceInput"),
  convertBtn: document.getElementById("convertBtn"),
  swapBtn: document.getElementById("swapBtn"),
  sceneTip: document.getElementById("sceneTip"),
  quickPhrases: document.getElementById("quickPhrases"),
  resultOutput: document.getElementById("resultOutput"),
  candidateList: document.getElementById("candidateList"),
  applyCandidateBtn: document.getElementById("applyCandidateBtn"),
  modeHeadline: document.getElementById("modeHeadline"),
  resultMeta: document.getElementById("resultMeta"),
  featureScene: document.getElementById("featureScene"),
  sceneGrid: document.getElementById("sceneGrid"),
  regionList: document.getElementById("regionList"),
  lexiconSearch: document.getElementById("lexiconSearch"),
  lexiconCount: document.getElementById("lexiconCount"),
  queueList: document.getElementById("queueList"),
  pendingCount: document.getElementById("pendingCount"),
  lexiconList: document.getElementById("lexiconList"),
  insightStats: document.getElementById("insightStats"),
  trendCaption: document.getElementById("trendCaption"),
  trendChart: document.getElementById("trendChart"),
  recordList: document.getElementById("recordList"),
  statusPill: document.getElementById("statusPill"),
  timePill: document.getElementById("timePill")
};

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function pickArray(raw, keys, fallback) {
  for (const key of keys) {
    if (Array.isArray(raw[key])) {
      return raw[key];
    }
  }
  return fallback;
}

function pickObject(raw, keys, fallback) {
  for (const key of keys) {
    if (raw[key] && typeof raw[key] === "object" && !Array.isArray(raw[key])) {
      return raw[key];
    }
  }
  return fallback;
}

function normalizeData(raw) {
  const source = raw && typeof raw === "object" ? raw : {};
  const scenePacks = pickArray(source, ["scenePacks", "scenePackages", "scenes"], FALLBACK_DATA.scenePacks).map(
    (item, index) => ({
      id: item.id || item.key || FALLBACK_DATA.scenePacks[index % FALLBACK_DATA.scenePacks.length].id,
      name: item.name || item.title || `场景 ${index + 1}`,
      accent: item.accent || item.tone || item.highlight || "场景包",
      description: item.description || item.tip || item.summary || "",
      tip: item.tip || item.highlight || item.description || "",
      sample: item.sample || item.highlight || "",
      useCases: item.useCases || []
    })
  );

  const dialectRegions = pickArray(source, ["dialectRegions", "dialects", "regions"], FALLBACK_DATA.dialectRegions).map(
    (item, index) => ({
      id: item.id || item.key || FALLBACK_DATA.dialectRegions[index % FALLBACK_DATA.dialectRegions.length].id,
      name: item.name || item.area || `方言 ${index + 1}`,
      short: item.short || item.area || item.sampleStyle || "区域变体",
      description: item.description || item.intro || item.note || item.sampleStyle || "",
      strengths: item.strengths || []
    })
  );

  const trendSeries = pickArray(source, ["trendSeries", "trends", "series"], FALLBACK_DATA.trendSeries).map(
    (item, index) => ({
      label: item.label || `阶段 ${index + 1}`,
      value: Number(item.value || item.accuracy || item.naturalness || item.understandability || 0)
    })
  );

  const navTabs = pickArray(source, ["navTabs", "tabs", "modules"], FALLBACK_DATA.navTabs).map((item, index) => ({
    id: item.id || item.key || FALLBACK_DATA.navTabs[index % FALLBACK_DATA.navTabs.length].id,
    label: item.label || item.title || `Tab ${index + 1}`,
    hint: item.hint || item.subtitle || item.badge || "",
    summary: item.summary || item.description || item.subtitle || ""
  }));

  const stats = pickObject(source, ["kpis", "metrics", "stats"], {});
  const normalizedKpis = {
    prototype:
      stats.prototype ||
      (source.appMeta && source.appMeta.version ? String(source.appMeta.version) : FALLBACK_DATA.kpis.prototype),
    taskPath:
      stats.taskPath ||
      `${stats.sceneCoverage || scenePacks.length} 场景 / ${stats.dialectCoverage || dialectRegions.length} 子区`,
    avgScore:
      stats.avgScore ||
      (Number.isFinite(Number(stats.evaluationAvgAccuracy))
        ? `${Number(stats.evaluationAvgAccuracy).toFixed(2)} / 5`
        : FALLBACK_DATA.kpis.avgScore),
    approvalLatency:
      stats.approvalLatency ||
      (Number.isFinite(Number(stats.pendingReview))
        ? `${Number(stats.pendingReview)} 待审核`
        : FALLBACK_DATA.kpis.approvalLatency)
  };

  return {
    designGoal: source.designGoal || FALLBACK_DATA.designGoal,
    workflow: pickArray(source, ["workflow", "flow", "coreFlow"], FALLBACK_DATA.workflow),
    navTabs,
    scenePacks,
    dialectRegions,
    reviewQueue: pickArray(source, ["reviewQueue", "pendingQueue", "reviewItems"], FALLBACK_DATA.reviewQueue),
    evaluationRecords: pickArray(source, ["evaluationRecords", "records", "evaluationSamples"], FALLBACK_DATA.evaluationRecords),
    kpis: normalizedKpis,
    trendSeries
  };
}

const APP_DATA = normalizeData(window.APP_DATA || {});

const state = {
  activeTab: "translate",
  mode: "m2h",
  dialect: APP_DATA.dialectRegions[0].id,
  scene: APP_DATA.scenePacks[0].id,
  query: "",
  shown: 15,
  currentCandidates: [],
  online: false
};

function nowTimeText() {
  return new Date().toLocaleTimeString("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  });
}

function setClock() {
  refs.timePill.textContent = nowTimeText();
}

let engine = Xiang.createConverter(Xiang.snapshot);

function getDialect() {
  return APP_DATA.dialectRegions.find((item) => item.id === state.dialect) || APP_DATA.dialectRegions[0];
}

function getScene() {
  return APP_DATA.scenePacks.find((item) => item.id === state.scene) || APP_DATA.scenePacks[0];
}

function updateModeCopy() {
  const dialect = getDialect().name + "话";
  const from = state.mode === "m2h" ? "普通话" : dialect;
  const to = state.mode === "m2h" ? dialect : "普通话";
  refs.modeHeadline.textContent = from + " → " + to;
  refs.sourceInput.placeholder = "输入想转换的" + from + "…";
  refs.resultMeta.textContent = to;
  renderQuickPhrases();
}

function convertNow() {
  const source = refs.sourceInput.value.trim();
  const result = engine.convert(source, state.dialect, state.scene, state.mode);
  state.currentCandidates = source ? result.candidates : [];
  refs.resultOutput.textContent = result.primary || "转换结果会显示在这里";
  refs.sceneTip.textContent = result.note;
  refs.candidateList.hidden = result.candidates.length < 2;
  refs.applyCandidateBtn.hidden = refs.candidateList.hidden;
  refs.candidateList.innerHTML = result.candidates.map((item, index) =>
    '<button class="candidate-btn" type="button" aria-pressed="' + (index === 0) + '" data-index="' + index + '">' +
    escapeHtml(item.label.startsWith("近音") ? item.label + " · " + item.text : item.text) + '</button>'
  ).join("");
  const proof = document.getElementById("proof");
  const sources = [...new Set(result.hits.map(hit => hit.entry?.title || hit.origin))];
  proof.textContent = sources.length ? "依据　" + sources.join("、") : "";
}

function chooseCandidate(index) {
  if (!state.currentCandidates[index]) return;
  refs.resultOutput.textContent = state.currentCandidates[index].text;
  refs.candidateList.querySelectorAll("button").forEach((item, i) => {
    item.setAttribute("aria-pressed", String(i === index));
  });
}

function renderBrief() {
  if (refs.designGoal) {
    refs.designGoal.textContent = APP_DATA.designGoal;
  }

  refs.briefStats.innerHTML = `
    <div class="stat-chip">
      <strong>${engine.records.length}</strong>
      <span>收录词条</span>
    </div>
    <div class="stat-chip">
      <strong>${APP_DATA.scenePacks.length}</strong>
      <span>核心场景</span>
    </div>
    <div class="stat-chip">
      <strong>${APP_DATA.dialectRegions.length}</strong>
      <span>区域口语</span>
    </div>
    <div class="stat-chip">
      <strong>双向</strong>
      <span>文字转换</span>
    </div>
  `;

  if (refs.flowList) {
    refs.flowList.innerHTML = APP_DATA.workflow
      .map((step) => `<div class="flow-step">${escapeHtml(step)}</div>`)
      .join("");
  }

  if (refs.moduleStrip) {
    refs.moduleStrip.innerHTML = APP_DATA.navTabs
      .map((item) => `
        <div class="module-card">
          <strong>${escapeHtml(item.label)}</strong>
          <p>${escapeHtml(item.summary || item.hint || "")}</p>
        </div>
      `)
      .join("");
  }
}

function renderBottomNav() {
  const icons = { translate: "language", scene: "compass", lexicon: "book-2", insights: "chart-bar" };
  refs.bottomNav.innerHTML = APP_DATA.navTabs
    .map((item) => `
      <button class="nav-btn ${item.id === state.activeTab ? "is-active" : ""}" type="button" data-tab="${item.id}" aria-label="${escapeHtml(item.label)}" aria-current="${item.id === state.activeTab ? "page" : "false"}">
        <svg class="icon" aria-hidden="true"><use href="../assets/icons.svg#${icons[item.id] || "language"}"></use></svg>
        <strong>${escapeHtml(item.label)}</strong>
      </button>
    `)
    .join("");
}

function renderSelects() {
  refs.dialectSelect.innerHTML = APP_DATA.dialectRegions
    .map((item) => `<option value="${escapeHtml(item.id)}">${escapeHtml(item.name)}</option>`)
    .join("");

  refs.sceneSelect.innerHTML = APP_DATA.scenePacks
    .map((item) => `<option value="${escapeHtml(item.id)}">${escapeHtml(item.name)}</option>`)
    .join("");

  refs.dialectSelect.value = state.dialect;
  refs.sceneSelect.value = state.scene;
}

function renderQuickPhrases() {
  refs.quickPhrases.innerHTML = engine.samples(state.dialect, state.scene, state.mode)
    .map(
      (item) => `
        <button class="phrase-btn" type="button" data-phrase="${escapeHtml(item)}">
          ${escapeHtml(item)}
        </button>
      `
    )
    .join("");
}

function renderSceneTab() {
  const activeScene = getScene();
  refs.featureScene.innerHTML = `
    <span class="block-label">当前场景</span>
    <h4>${escapeHtml(activeScene.name)}</h4>
    <p>${escapeHtml(activeScene.description || activeScene.tip || "")}</p>
    <div class="accent-line">
      <span>${escapeHtml(activeScene.accent || "常用表达")}</span>
      <span>${escapeHtml(engine.samples(state.dialect, state.scene, state.mode)[0])}</span>
    </div>
  `;

  refs.sceneGrid.innerHTML = APP_DATA.scenePacks
    .map((scene) => `
      <button type="button" class="scene-card" data-scene="${escapeHtml(scene.id)}" aria-pressed="${scene.id === state.scene}">
        <strong>${escapeHtml(scene.name)}</strong>
        <p>${escapeHtml(scene.description || scene.tip || "")}</p>
        <span class="small-pill">${scene.id === state.scene ? "当前场景" : "使用此场景"}</span>
      </button>
    `)
    .join("");

  refs.regionList.innerHTML = APP_DATA.dialectRegions
    .map((region) => `
      <button type="button" class="region-card" data-region="${escapeHtml(region.id)}" aria-pressed="${region.id === state.dialect}">
        <strong>${escapeHtml(region.name)}</strong>
        <p>${escapeHtml(region.description || region.note || "")}</p>
        <span class="small-pill">${region.id === state.dialect ? "当前区域" : "切换此区域"}</span>
      </button>
    `)
    .join("");
}

function renderLexiconTab() {
  const query = state.query.trim();
  const entries = engine.records.filter(item => !query || item.mandarin.includes(query) || item.hunan.includes(query));
  if (query) {
    const exact = item => Number(item.mandarin === query || item.hunan === query);
    entries.sort((a, b) => exact(b) - exact(a));
  }
  refs.lexiconCount.textContent = entries.length + " 条";

  refs.pendingCount.textContent = `${APP_DATA.reviewQueue.length} 条`;

  refs.queueList.innerHTML = APP_DATA.reviewQueue
    .map((item) => `
      <div class="queue-item">
        <div class="meta-row">
          <span class="queue-badge">${escapeHtml(item.state || "待审核")}</span>
          <span>${escapeHtml(item.type === "delete" ? "删除申请" : "新增 / 修改")}</span>
        </div>
        <strong>${escapeHtml(item.mandarin)}${item.hunan ? ` → ${escapeHtml(item.hunan)}` : ""}</strong>
        <p>${escapeHtml(item.reason || "等待管理员复核。")}</p>
      </div>
    `)
    .join("");

  refs.lexiconList.innerHTML = entries.slice(0, state.shown).map(item => {
    const title = escapeHtml(item.title);
    const source = item.url ? '<a href="' + escapeHtml(item.url) + '" target="_blank" rel="noopener noreferrer">' + title + '</a>' : title;
    return '<details class="lexicon-item"><summary><span class="pair"><strong>' + escapeHtml(item.hunan) +
      '</strong><span>' + escapeHtml(item.mandarin) + '</span></span></summary>' +
      '<p>' + item.region + ' · ' + item.kind + '</p>' +
      (item.example ? '<p>' + escapeHtml(item.example) + '</p>' : '') +
      (item.original && item.original !== item.hunan ? '<p>原文写法　' + escapeHtml(item.original) + '</p>' : '') +
      '<p>来源　' + source + '</p><button class="ghost-btn small" data-use="' + escapeHtml(item.mandarin) +
      '">试试互译</button></details>';
  }).join("") || '<p class="mini-note">没有找到相关词条。</p>';
  document.getElementById("moreWords").hidden = state.shown >= entries.length;
}

function renderInsightsTab() {
  const avgNaturalness = APP_DATA.evaluationRecords.length
    ? (
        APP_DATA.evaluationRecords.reduce((sum, item) => sum + Number(item.naturalness || 0), 0) /
        APP_DATA.evaluationRecords.length
      ).toFixed(1)
    : "4.5";

  refs.insightStats.innerHTML = `
    <div class="insight-chip">
      <strong>${escapeHtml(APP_DATA.kpis.prototype || "App 原型")}</strong>
      <span>版本状态</span>
    </div>
    <div class="insight-chip">
      <strong>${escapeHtml(APP_DATA.kpis.taskPath || "4 类场景")}</strong>
      <span>覆盖范围</span>
    </div>
    <div class="insight-chip">
      <strong>${APP_DATA.reviewQueue.length} 条</strong>
      <span>演示审核队列</span>
    </div>
    <div class="insight-chip">
      <strong>${avgNaturalness}</strong>
      <span>示例自然度均值</span>
    </div>
  `;

  refs.trendCaption.textContent = `演示数据 · ${APP_DATA.trendSeries.length} 个时间点`;
  const maxValue = Math.max(...APP_DATA.trendSeries.map((item) => Number(item.value) || 0), 1);
  refs.trendChart.innerHTML = APP_DATA.trendSeries
    .map((item) => {
      const height = Math.max(36, Math.round((Number(item.value) / maxValue) * 124));
      return `
        <div class="bar-col">
          <span class="bar-value">${escapeHtml(item.value)}</span>
          <div class="bar" style="height:${height}px"></div>
          <span class="bar-label">${escapeHtml(item.label)}</span>
        </div>
      `;
    })
    .join("");

  refs.recordList.innerHTML = APP_DATA.evaluationRecords
    .map((item) => `
      <div class="record-card">
        <div class="meta-row">
          <span>${escapeHtml(item.time || "最近")}</span>
          <span>${escapeHtml(item.mode === "h2m" ? "方言 → 普通话" : "普通话 → 方言")}</span>
        </div>
        <strong>${escapeHtml(resolveDialectName(item.dialect))} / ${escapeHtml(resolveSceneName(item.scene))}</strong>
        <p>准确度 ${escapeHtml(item.accuracy)}，自然度 ${escapeHtml(item.naturalness)}。${escapeHtml(item.note || "")}</p>
      </div>
    `)
    .join("");
}

function resolveSceneName(sceneId) {
  const item = APP_DATA.scenePacks.find((scene) => scene.id === sceneId);
  return item ? item.name : sceneId;
}

function resolveDialectName(dialectId) {
  const item = APP_DATA.dialectRegions.find((dialect) => dialect.id === dialectId);
  return item ? item.name : dialectId;
}

function renderActiveScreen() {
  document.querySelectorAll(".screen").forEach((screen) => {
    const active = screen.dataset.screen === state.activeTab;
    screen.classList.toggle("is-active", active);
    screen.hidden = !active;
    screen.inert = !active;
  });
  renderBottomNav();
}

function updateStatus() {
  refs.statusPill.textContent = (state.online ? "在线词库 " : "内置词库 ") + engine.records.length + " 条";
}

function bindEvents() {
  document.getElementById("copyResultBtn").addEventListener("click", () => {
    copyUiText(state.currentCandidates.length ? refs.resultOutput.textContent : "");
  });
  document.getElementById("clearInputBtn").addEventListener("click", () => {
    refs.sourceInput.value = "";
    convertNow();
    refs.sourceInput.focus();
  });
  refs.sceneGrid.addEventListener("click", event => {
    const button = event.target.closest("[data-scene]");
    if (!button) return;
    state.scene = button.dataset.scene;
    refs.sceneSelect.value = state.scene;
    updateModeCopy(); renderSceneTab(); renderLexiconTab(); convertNow();
    state.activeTab = "translate";
    renderActiveScreen();
    showUiMessage(`已切换到${getScene().name}`);
  });
  refs.regionList.addEventListener("click", event => {
    const button = event.target.closest("[data-region]");
    if (!button) return;
    state.dialect = button.dataset.region;
    refs.dialectSelect.value = state.dialect;
    updateModeCopy(); renderSceneTab(); convertNow();
    showUiMessage(`已选择${getDialect().name}`);
  });
  refs.bottomNav.addEventListener("click", (event) => {
    const button = event.target.closest(".nav-btn");
    if (!button) return;
    state.activeTab = button.dataset.tab;
    renderActiveScreen();
  });

  refs.swapBtn.addEventListener("click", () => {
    if (state.currentCandidates.length) refs.sourceInput.value = refs.resultOutput.textContent;
    state.mode = state.mode === "m2h" ? "h2m" : "m2h";
    updateModeCopy();
    convertNow();
  });

  refs.convertBtn.addEventListener("click", () => {
    convertNow();
    if (state.currentCandidates.length) {
      refs.resultOutput.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
        block: "center"
      });
    }
  });

  refs.dialectSelect.addEventListener("change", () => {
    state.dialect = refs.dialectSelect.value;
    updateModeCopy();
    renderSceneTab();
    convertNow();
  });

  refs.sceneSelect.addEventListener("change", () => {
    state.scene = refs.sceneSelect.value;
    updateModeCopy();
    renderSceneTab();
    renderLexiconTab();
    convertNow();
  });

  refs.sourceInput.addEventListener("input", () => {
    convertNow();
  });

  refs.quickPhrases.addEventListener("click", (event) => {
    const button = event.target.closest(".phrase-btn");
    if (!button) return;
    refs.sourceInput.value = button.dataset.phrase || "";
    convertNow();
  });

  refs.candidateList.addEventListener("click", (event) => {
    const button = event.target.closest(".candidate-btn");
    if (!button) return;
    const index = Number(button.dataset.index);
    chooseCandidate(index);
  });

  refs.applyCandidateBtn.addEventListener("click", () => {
    chooseCandidate(0);
  });

  document.getElementById("moreWords").addEventListener("click", () => {
    state.shown += 15;
    renderLexiconTab();
  });
  refs.lexiconList.addEventListener("click", event => {
    const button = event.target.closest("[data-use]");
    if (!button) return;
    const entry = engine.records.find(item => item.mandarin === button.dataset.use);
    if (!entry) return;
    state.mode = "h2m";
    if (entry.region === "长沙") state.dialect = "changsha";
    refs.dialectSelect.value = state.dialect;
    state.activeTab = "translate";
    renderActiveScreen();
    updateModeCopy();
    renderSceneTab();
    refs.sourceInput.value = entry.hunan;
    convertNow();
    chooseCandidate(state.currentCandidates.findIndex(c => c.text === entry.mandarin));
    refs.sourceInput.scrollIntoView({ block: "center" });
  });
  refs.lexiconSearch.addEventListener("input", () => {
    state.shown = 15;
    state.query = refs.lexiconSearch.value;
    renderLexiconTab();
  });
}



async function bootstrap() {
  if ("scrollRestoration" in history) {
    history.scrollRestoration = "manual";
  }
  window.scrollTo(0, 0);
  setClock();
  window.setInterval(setClock, 60000);

  renderSelects();
  renderActiveScreen();
  bindEvents();


  renderBrief();
  renderSceneTab();
  renderLexiconTab();
  renderInsightsTab();
  updateModeCopy();
  updateStatus();
  convertNow();
  try {
    const words = await Xiang.loadPublished();
    if (Object.keys(words).length !== engine.records.length ||
        engine.records.some(record => words[record.mandarin] !== record.hunan)) {
      engine = Xiang.createConverter(words);
      renderBrief();
      renderLexiconTab();
      updateModeCopy();
      convertNow();
    }
    state.online = true;
    updateStatus();
  } catch {
    // A standalone preview continues to work with the bundled dictionary.
  }
}

bootstrap();
