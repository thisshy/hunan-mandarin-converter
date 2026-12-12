function resolveApiBase() {
  const config = window.APP_CONFIG || {};
  const raw = typeof config.API_BASE_URL === "string" ? config.API_BASE_URL.trim() : "";
  if (!raw) return "/api";
  return raw.replace(/\/+$/, "");
}

const API_BASE = resolveApiBase();
const inputText = document.getElementById("inputText");
const outputText = document.getElementById("outputText");

const inputLabel = document.getElementById("inputLabel");
const outputLabel = document.getElementById("outputLabel");
const swapBtn = document.getElementById("swapBtn");
const convertBtn = document.getElementById("convertBtn");
const voiceInputBtn = document.getElementById("voiceInputBtn");
const voiceInputStatus = document.getElementById("voiceInputStatus");

const VOICE_CONFIRM_MESSAGE = "语音已转成文字，校对后点「立即转换」。";
const VOICE_UNAVAILABLE_MESSAGE = "当前浏览器无法使用网页语音输入，可以用设备的语音键盘或打字。";
const VOICE_NO_SPEECH_MESSAGE = "没有听清，请再说一次。";
const VOICE_ERROR_MESSAGES = {
  "no-speech": VOICE_NO_SPEECH_MESSAGE,
  "not-allowed": "请允许麦克风权限后重试，也可以直接打字。",
  "audio-capture": "无法使用麦克风，请检查设备后重试。",
  "network": "语音识别连接失败，请重试或直接打字。"
};

const addForm = document.getElementById("addForm");
const mandarinInput = document.getElementById("mandarinInput");
const hunanInput = document.getElementById("hunanInput");
const searchInput = document.getElementById("searchInput");
const entryList = document.getElementById("entryList");
const countInfo = document.getElementById("countInfo");
const exportBtn = document.getElementById("exportBtn");
const importBtn = document.getElementById("importBtn");
const importFile = document.getElementById("importFile");
const resetBtn = document.getElementById("resetBtn");
const pendingList = document.getElementById("pendingList");
const pendingCountInfo = document.getElementById("pendingCountInfo");
const approveAllBtn = document.getElementById("approveAllBtn");
const rejectAllBtn = document.getElementById("rejectAllBtn");

const candidateList = document.getElementById("candidateList");
const explainBox = document.getElementById("explainBox");

const evaluationForm = document.getElementById("evaluationForm");
const scoreAccuracy = document.getElementById("scoreAccuracy");
const scoreNaturalness = document.getElementById("scoreNaturalness");
const scoreUnderstandability = document.getElementById("scoreUnderstandability");
const evaluationComment = document.getElementById("evaluationComment");
const evaluationStats = document.getElementById("evaluationStats");
const evaluationList = document.getElementById("evaluationList");
const exportEvaluationBtn = document.getElementById("exportEvaluationBtn");
const clearEvaluationBtn = document.getElementById("clearEvaluationBtn");

const DIALECT_STORAGE_KEY = "hunan_dialect_mode_v1";
const SCENE_STORAGE_KEY = "hunan_scene_mode_v1";
const ADMIN_TOKEN_STORAGE_KEY = "hunan_admin_token_v1";

const $ = id => document.getElementById(id);
const icon = name => '<svg aria-hidden="true" class="icon"><use href="./assets/icons.svg?v=1212#' + name + '"/></svg>';
const { regions: DIALECT_PROFILES, scenes: SCENE_PROFILES } = Xiang;
const IS_ADMIN_MODE = new URLSearchParams(location.search).get("admin") === "1";
let lexicon = Xiang.snapshot;
let engine = Xiang.createConverter(lexicon);
let mode = "m2h";
let voiceSession = null;
let awaitingVoiceConfirmation = false;
let pendingQueue = [];
let evaluations = [];
let selectedDialect = loadPreference(DIALECT_STORAGE_KEY, "changsha");
let selectedScene = loadPreference(SCENE_STORAGE_KEY, "daily");
if (!Object.hasOwn(DIALECT_PROFILES, selectedDialect)) selectedDialect = "changsha";
if (!Object.hasOwn(SCENE_PROFILES, selectedScene)) selectedScene = "daily";
let currentCandidates = [];
const bookmarks = new Set();
const bookmarkKey = "xiangyantong-saved";
try {
  const saved = JSON.parse(loadPreference(bookmarkKey, "[]"));
  if (Array.isArray(saved)) saved.forEach(word => bookmarks.add(word));
} catch { /* Ignore invalid saved entries. */ }
const artwork = new Map([["蜻蜓", "dragonfly"], ["台阶", "steps"], ["小船儿", "boat"]]);
const pageSize = 12;
let limit = pageSize;
let filterKind = "";
let onlySaved = false;
let currentWord;

function toggleChoice(container, dataset, selected) {
  container.querySelectorAll("[data-" + dataset + "]").forEach(button => {
    button.setAttribute("aria-pressed", String(button.dataset[dataset] === selected));
  });
}

function syncLabels() {
  const dialect = DIALECT_PROFILES[selectedDialect].name + "话";
  const forward = mode === "m2h";
  inputLabel.textContent = forward ? "普通话" : dialect;
  outputLabel.textContent = forward ? dialect : "普通话";
  inputText.placeholder = "输入想转换的" + inputLabel.textContent + "…";
  voiceInputBtn.hidden = !forward;
  toggleChoice($("converterSection"), "region", selectedDialect);
  toggleChoice($("converterSection"), "scene", selectedScene);
  const samples = engine.samples(selectedDialect, selectedScene, mode);
  $("samples").innerHTML = samples.map(text => '<button class="chip">' + escapeHtml(text) + '</button>').join("");
}

function setExpanded(button, expanded) {
  button.setAttribute("aria-expanded", String(expanded));
  $(button.getAttribute("aria-controls")).hidden = !expanded;
}

function compareRegions(source) {
  $("comparisons").innerHTML = Object.entries(DIALECT_PROFILES).map(([key, region]) => {
    const result = engine.convert(source, key, selectedScene, mode);
    const available = result.hits.length > 0 && !result.otherRegion;
    const translation = available ? result.primary : "暂无对应说法";
    const note = result.otherRegion ? "仅收录长沙话" : available && !result.hasLocal ? "通用表达" : "";
    return '<div><strong>' + region.name + '话</strong><span>' + escapeHtml(translation) +
      '</span>' + (note ? '<small>' + note + '</small>' : '') + '</div>';
  }).join("");
}

function sourceLink(entry) {
  const name = escapeHtml(entry.title);
  return entry.url ? '<a target="_blank" rel="noopener noreferrer" href="' + escapeHtml(entry.url) + '">' + name + '</a>' : name;
}

function renderHits(hits) {
  const distinct = new Map(hits.map(hit => [hit.key, hit]));
  $("evidence").hidden = !distinct.size;
  if (!distinct.size) setExpanded($("evidence"), false);
  explainBox.innerHTML = Array.from(distinct.values()).map(hit => {
    const reference = hit.entry ? sourceLink(hit.entry) : hit.origin;
    return '<div><b>' + escapeHtml(hit.key) + ' → ' + escapeHtml(hit.values.join(" / ")) +
      '</b><span>' + reference + '</span></div>';
  }).join("");
}

function chooseCandidate(index) {
  outputText.value = currentCandidates[index]?.text || "";
  candidateList.querySelectorAll("button").forEach((button, i) => {
    button.setAttribute("aria-pressed", String(i === index));
  });
}

function convert() {
  const source = awaitingVoiceConfirmation ? "" : inputText.value.trim();
  const result = engine.convert(source, selectedDialect, selectedScene, mode);
  currentCandidates = source ? result.candidates : [];
  $("clearInputBtn").hidden = !inputText.value;
  $("feedback").disabled = $("copyResultBtn").disabled = !source;
  $("sceneTip").textContent = result.note;
  candidateList.hidden = currentCandidates.length < 2;
  candidateList.innerHTML = candidateList.hidden ? "" : currentCandidates.map((candidate, index) => {
    const prefix = candidate.label.startsWith("近音") ? candidate.label + " · " : "";
    return '<button data-choice="' + index + '">' + escapeHtml(prefix + candidate.text) + '</button>';
  }).join("");
  chooseCandidate(0);
  renderHits(result.hits);
  if (!source) setExpanded($("compare"), false);
  if (!$("comparisons").hidden) compareRegions(source);
}

function translate(text) {
  resetVoiceInput();
  inputText.value = text;
  syncLabels();
  convert();
}

function updateContext(region, scene) {
  selectedDialect = region;
  selectedScene = scene;
  savePreference(DIALECT_STORAGE_KEY, region);
  savePreference(SCENE_STORAGE_KEY, scene);
  syncLabels();
  convert();
}

function wordArt(entry) {
  const file = artwork.get(entry.mandarin);
  if (!file || entry.hunan !== Xiang.snapshot[entry.mandarin]) return "";
  return '<img alt="" width="164" height="164" src="./assets/' + file + '.webp">';
}

function renderEntries() {
  const query = searchInput.value.trim().toLowerCase();
  const browse = !query && !filterKind && !onlySaved;
  const matches = engine.records.filter(record =>
    (!filterKind || record.kind === filterKind) &&
    (!onlySaved || bookmarks.has(record.mandarin)) &&
    (!query || record.mandarin.toLowerCase().includes(query) || record.hunan.toLowerCase().includes(query))
  );
  if (query) {
    const exact = entry => Number(entry.mandarin.toLowerCase() === query || entry.hunan.toLowerCase() === query);
    matches.sort((a, b) => exact(b) - exact(a));
  }
  const featured = browse ? Array.from(artwork.keys()).map(key =>
    matches.find(record => record.mandarin === key && wordArt(record))
  ).filter(Boolean) : [];
  countInfo.textContent = engine.records.length + " 条";
  $("featured").hidden = !featured.length;
  $("featured").innerHTML = featured.map(entry =>
    '<button class="feature" data-word="' + escapeHtml(entry.mandarin) + '">' +
    '<span class="feature-label">' + entry.region + '话 · ' + entry.kind + '</span>' +
    '<strong>' + escapeHtml(entry.hunan) + '</strong><span>' + escapeHtml(entry.mandarin) +
    icon("arrow") + '</span>' + wordArt(entry) + '</button>'
  ).join("");
  $("matchCount").textContent = browse ? "" : "找到 " + matches.length + " 条";
  const regular = matches.filter(record => !featured.includes(record));
  entryList.innerHTML = regular.slice(0, limit).map(entry => {
    const key = escapeHtml(entry.mandarin);
    const saved = bookmarks.has(entry.mandarin);
    const remove = IS_ADMIN_MODE ? '<button class="entry-delete" data-key="' + encodeURIComponent(entry.mandarin) + '">申请删除</button>' : "";
    return '<div class="entry-row"><button class="entry" data-word="' + key + '">' +
      '<strong>' + escapeHtml(entry.hunan) + '</strong><span>' + key + '</span></button>' +
      '<button class="save" aria-pressed="' + saved + '" aria-label="收藏' + key + '" data-save="' + key + '">' +
      icon("bookmark") + '</button>' + remove + '</div>';
  }).join("");
  if (!matches.length) {
    entryList.innerHTML = '<p class="empty">' + (onlySaved && !bookmarks.size ? "还没有收藏。点击词条旁的书签即可收藏。" :
      onlySaved ? "收藏里没有找到这个词，试试取消收藏筛选。" : '没有找到相关词条。<a href="#contributeSection">我来补充</a>') + '</p>';
  }
  $("moreEntries").hidden = regular.length <= limit;
}

function updateSaveButton() {
  const saved = bookmarks.has(currentWord.mandarin);
  $("saveWord").setAttribute("aria-pressed", String(saved));
  $("saveWord").querySelector("span").textContent = saved ? "已收藏" : "收藏";
}

function openWord(word) {
  const entry = engine.records.find(item => item.mandarin === word);
  if (!entry) return;
  currentWord = entry;
  const region = entry.region === "长沙" ? "长沙话" : entry.region;
  $("wordInfo").innerHTML = wordArt(entry) + '<div class="feature-label">' + region + ' · ' + entry.kind +
    '</div><h2 id="wordTitle">' + escapeHtml(entry.hunan) + '</h2><p>普通话　' + escapeHtml(entry.mandarin) +
    '</p><dl>' + (entry.example ? '<dt>用法举例</dt><dd>' + escapeHtml(entry.example) + '</dd>' : "") +
    (entry.original && entry.original !== entry.hunan ? '<dt>原文写法</dt><dd>' + escapeHtml(entry.original) + '</dd>' : "") +
    '<dt>词条来源</dt><dd>' + sourceLink(entry) + '</dd></dl>';
  updateSaveButton();
  $("wordDialog").showModal();
}

function toggleSave(key) {
  if (bookmarks.has(key)) bookmarks.delete(key);
  else bookmarks.add(key);
  savePreference(bookmarkKey, JSON.stringify([...bookmarks]));
  if ($("wordDialog").open) updateSaveButton();
  renderEntries();
}

async function refreshLexicon() {
  const published = await Xiang.loadPublished();
  if (Object.keys(published).length !== engine.records.length ||
      engine.records.some(record => published[record.mandarin] !== record.hunan)) {
    lexicon = published;
    engine = Xiang.createConverter(lexicon);
    syncLabels();
    convert();
    renderEntries();
  }
  $("connectionStatus").textContent = "词库已同步";
  $("connectionStatus").dataset.state = "ready";
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function loadPreference(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw || fallback;
  } catch (error) {
    return fallback;
  }
}

function savePreference(key, value) {
  try { localStorage.setItem(key, value); } catch { /* Keep this session usable. */ }
}

function getAdminToken() {
  try {
    return localStorage.getItem(ADMIN_TOKEN_STORAGE_KEY) || "";
  } catch (error) {
    return "";
  }
}

function setAdminToken(token) {
  try {
    localStorage.setItem(ADMIN_TOKEN_STORAGE_KEY, token);
  } catch (error) {
    // no-op
  }
}

function promptAdminToken(message) {
  const next = window.prompt(message || "请输入管理员令牌：", getAdminToken());
  if (!next) return "";
  const trimmed = next.trim();
  if (!trimmed) return "";
  setAdminToken(trimmed);
  return trimmed;
}

async function apiRequest(path, options = {}) {
  const {
    method = "GET",
    body,
    admin = false,
    retryOnAuth = true
  } = options;

  const headers = {};
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  if (admin) {
    const token = getAdminToken();
    if (token) {
      headers["x-admin-token"] = token;
    }
  }

  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined
    });
  } catch (error) {
    const runningFromFile = window.location.protocol === "file:";
    const runningOnGithubPages = window.location.hostname.endsWith("github.io");
    const relativeApiBase = API_BASE.startsWith("/");
    const hint = runningFromFile
      ? "检测到你正在用 file:// 直接打开页面。请先在项目目录运行 npm start，然后通过 http://127.0.0.1:8080 打开。"
      : runningOnGithubPages && relativeApiBase
        ? "当前在 GitHub Pages 上运行，但 API_BASE_URL 仍是相对路径。请在 config.js 中把 API_BASE_URL 改为你的线上后端地址（例如 https://your-backend.example.com/api）。"
        : "后端接口不可达。请确认后端服务已启动且 API_BASE_URL 配置正确。";
    throw new Error(`无法连接后端接口 ${API_BASE}${path}。${hint}`);
  }

  const raw = await response.text();
  let data = {};
  if (raw) {
    try {
      data = JSON.parse(raw);
    } catch (error) {
      data = { message: raw };
    }
  }

  if (admin && response.status === 401 && retryOnAuth && IS_ADMIN_MODE) {
    const token = promptAdminToken("管理员令牌无效，请重新输入：");
    if (token) {
      return apiRequest(path, {
        method,
        body,
        admin,
        retryOnAuth: false
      });
    }
  }

  if (!response.ok) {
    throw new Error(data.message || `请求失败：${response.status}`);
  }

  return data;
}

function finishVoiceSession(session) {
  if (voiceSession !== session) return false;
  voiceSession = null;
  voiceInputBtn.disabled = false;
  voiceInputBtn.querySelector("span").textContent = "语音输入";
  return true;
}

function cancelVoiceSession() {
  if (!voiceSession) return;
  const session = voiceSession;
  finishVoiceSession(session);
  session.recognition.abort();
  voiceInputStatus.textContent = awaitingVoiceConfirmation ? VOICE_CONFIRM_MESSAGE : "";
}

function resetVoiceInput() {
  awaitingVoiceConfirmation = false;
  cancelVoiceSession();
  if (voiceInputStatus) voiceInputStatus.textContent = "";
}

function toggleVoiceInput() {
  if (mode !== "m2h") return;
  if (voiceSession) {
    if (voiceSession.listening) {
      voiceInputBtn.disabled = true;
      voiceInputStatus.textContent = "正在识别…";
      voiceSession.recognition.stop();
    } else {
      cancelVoiceSession();
    }
    return;
  }

  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Recognition) {
    voiceInputStatus.textContent = VOICE_UNAVAILABLE_MESSAGE;
    inputText.focus();
    return;
  }

  let session;
  try {
    const recognition = new Recognition();
    session = { recognition, listening: false, transcript: "" };
    voiceSession = session;
    recognition.lang = "zh-CN";
    recognition.continuous = false;
    recognition.interimResults = false;

    recognition.onstart = () => {
      if (voiceSession !== session) return;
      session.listening = true;
      voiceInputBtn.querySelector("span").textContent = "停止";
      voiceInputStatus.textContent = "正在听，请说普通话。";
    };
    recognition.onresult = (event) => {
      session.transcript = Array.from(event.results)
        .filter((result) => result.isFinal)
        .map((result) => result[0].transcript)
        .join("")
        .trim();
    };
    recognition.onerror = (event) => {
      if (!finishVoiceSession(session)) return;
      voiceInputStatus.textContent = VOICE_ERROR_MESSAGES[event.error] || VOICE_UNAVAILABLE_MESSAGE;
    };
    recognition.onend = () => {
      if (!finishVoiceSession(session)) return;
      if (!session.transcript) {
        voiceInputStatus.textContent = VOICE_NO_SPEECH_MESSAGE;
        return;
      }
      inputText.setRangeText(session.transcript, inputText.selectionStart, inputText.selectionEnd, "end");
      awaitingVoiceConfirmation = true;
      voiceInputStatus.textContent = VOICE_CONFIRM_MESSAGE;
      convert();
      inputText.focus();
    };

    voiceInputBtn.querySelector("span").textContent = "取消";
    voiceInputStatus.textContent = "正在请求麦克风权限…";
    recognition.start();
  } catch {
    if (session) finishVoiceSession(session);
    voiceInputStatus.textContent = VOICE_UNAVAILABLE_MESSAGE;
  }
}

function renderPendingQueue() {
  if (!pendingList || !pendingCountInfo) return;

  if (!IS_ADMIN_MODE) {
    pendingCountInfo.textContent = "待审核：仅后台可见";
    pendingList.innerHTML = "";
    return;
  }

  pendingCountInfo.textContent = `待审核：${pendingQueue.length}`;

  if (!pendingQueue.length) {
    pendingList.innerHTML = `<div class="pending-empty">暂无待审核变更。</div>`;
    return;
  }

  pendingList.innerHTML = pendingQueue
    .map((item) => {
      const tag = item.type === "delete" ? "删除" : "新增/修改";
      const rightText = item.type === "delete" ? "-" : item.hunan;
      return `
        <div class="pending-row">
          <span class="pending-tag">${tag}</span>
          <span>${escapeHtml(item.mandarin)}</span>
          <span>${escapeHtml(rightText)}</span>
          <button class="pending-approve" type="button" data-action="approve" data-id="${item.id}">通过</button>
          <button class="pending-reject" type="button" data-action="reject" data-id="${item.id}">驳回</button>
        </div>
      `;
    })
    .join("");
}

function clampScore(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return 3;
  return Math.min(5, Math.max(1, Math.round(parsed)));
}

function formatTime(isoString) {
  try {
    return new Date(isoString).toLocaleString("zh-CN", { hour12: false });
  } catch (error) {
    return isoString;
  }
}

function renderEvaluationStats() {
  if (!evaluationStats) return;

  if (!evaluations.length) {
    evaluationStats.textContent = "暂无评测记录";
    return;
  }

  const total = evaluations.length;
  const sum = evaluations.reduce(
    (acc, item) => {
      acc.accuracy += Number(item.accuracy || 0);
      acc.naturalness += Number(item.naturalness || 0);
      acc.understandability += Number(item.understandability || 0);
      return acc;
    },
    { accuracy: 0, naturalness: 0, understandability: 0 }
  );

  evaluationStats.textContent =
    `共${total}条评测｜准确性 ${(sum.accuracy / total).toFixed(2)}｜自然度 ${(sum.naturalness / total).toFixed(2)}｜可理解性 ${(sum.understandability / total).toFixed(2)}`;
}

function renderEvaluationList() {
  if (!evaluationList) return;

  if (!evaluations.length) {
    evaluationList.innerHTML = `<div class="entry-empty">暂无历史评测。</div>`;
    return;
  }

  evaluationList.innerHTML = evaluations
    .slice(0, 20)
    .map((item) => {
      const dialectName = DIALECT_PROFILES[item.dialect]
        ? DIALECT_PROFILES[item.dialect].name
        : item.dialect;
      const sceneName = SCENE_PROFILES[item.scene]
        ? SCENE_PROFILES[item.scene].name
        : item.scene;
      const comment = item.comment ? `备注：${escapeHtml(item.comment)}` : "备注：无";
      return `
        <div class="evaluation-row">
          <div class="evaluation-meta">${escapeHtml(formatTime(item.createdAt))}｜${item.mode === "m2h" ? "普通话→方言" : "方言→普通话"}｜${escapeHtml(dialectName)}｜${escapeHtml(sceneName)}</div>
          <div class="evaluation-score">准确性 ${item.accuracy} / 自然度 ${item.naturalness} / 可理解性 ${item.understandability}</div>
          <div class="evaluation-comment-text">${comment}</div>
        </div>
      `;
    })
    .join("");
}

function downloadJson(payload, filename) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

async function refreshPendingQueue() {
  if (!IS_ADMIN_MODE) {
    pendingQueue = [];
    renderPendingQueue();
    return;
  }

  const data = await apiRequest("/admin/change-requests?status=pending", { admin: true });
  pendingQueue = Array.isArray(data.records) ? data.records : [];
  renderPendingQueue();
}

async function refreshEvaluations() {
  const data = await apiRequest("/evaluations?limit=200");
  evaluations = Array.isArray(data.records) ? data.records : [];
  renderEvaluationStats();
  renderEvaluationList();
}

async function addOrUpdateEntry() {
  const mandarin = mandarinInput.value.trim();
  const hunan = hunanInput.value.trim();
  if (!mandarin || !hunan) return;

  await apiRequest("/change-requests", {
    method: "POST",
    body: {
      type: "upsert",
      mandarin,
      hunan
    }
  });

  mandarinInput.value = "";
  hunanInput.value = "";
  mandarinInput.focus();

  if (IS_ADMIN_MODE) {
    await refreshPendingQueue();
  }

  showUiMessage("词条已提交，审核通过后会在词典中显示。");
}

async function removeEntry(event) {
  const button = event.target.closest(".entry-delete");
  if (!button) return;

  const key = decodeURIComponent(button.dataset.key || "");
  if (!key || !lexicon[key]) return;

  await apiRequest("/change-requests", {
    method: "POST",
    body: {
      type: "delete",
      mandarin: key
    }
  });

  await refreshPendingQueue();
  alert("删除申请已提交到审核队列。");
}

async function approveAction(actionId) {
  if (!actionId) return;
  await apiRequest(`/admin/change-requests/${encodeURIComponent(actionId)}/approve`, {
    method: "POST",
    admin: true
  });
  await Promise.all([refreshPendingQueue(), refreshLexicon()]);
}

async function rejectAction(actionId) {
  if (!actionId) return;
  await apiRequest(`/admin/change-requests/${encodeURIComponent(actionId)}/reject`, {
    method: "POST",
    admin: true
  });
  await refreshPendingQueue();
}

async function approveAllActions() {
  await apiRequest("/admin/change-requests/approve-all", {
    method: "POST",
    admin: true
  });
  await Promise.all([refreshPendingQueue(), refreshLexicon()]);
}

async function rejectAllActions() {
  await apiRequest("/admin/change-requests/reject-all", {
    method: "POST",
    admin: true
  });
  await refreshPendingQueue();
}

async function exportLexicon() {
  const data = await apiRequest("/admin/export", { admin: true });
  const exported = data.lexicon && typeof data.lexicon === "object" ? data.lexicon : {};
  downloadJson(exported, "hunan-lexicon.json");
}

async function importLexiconFromFile(file) {
  const reader = new FileReader();
  reader.onload = async () => {
    try {
      const parsed = JSON.parse(String(reader.result));
      const data = parsed.lexicon && typeof parsed.lexicon === "object" ? parsed.lexicon : parsed;
      if (!data || typeof data !== "object" || Array.isArray(data)) {
        throw new Error("JSON 结构不正确");
      }

      await apiRequest("/admin/import", {
        method: "POST",
        admin: true,
        body: {
          lexicon: data,
          clearPending: true
        }
      });

      await Promise.all([refreshLexicon(), refreshPendingQueue()]);
      alert("后端词库导入成功。");
    } catch (error) {
      alert(`导入失败：${error.message}`);
    } finally {
      importFile.value = "";
    }
  };
  reader.readAsText(file, "utf-8");
}

async function resetLexicon() {
  const ok = window.confirm("确定恢复后端默认词库吗？这会清空待审核队列。");
  if (!ok) return;

  await apiRequest("/admin/reset-lexicon", {
    method: "POST",
    admin: true
  });
  await Promise.all([refreshLexicon(), refreshPendingQueue()]);
}

async function saveEvaluation() {
  const source = inputText.value.trim();
  const output = outputText.value.trim();

  if (!source || !output) {
    alert("请先输入并完成一次转换，再保存评测。");
    return;
  }

  await apiRequest("/evaluations", {
    method: "POST",
    body: {
      mode,
      dialect: selectedDialect,
      scene: selectedScene,
      source,
      output,
      accuracy: clampScore(scoreAccuracy.value),
      naturalness: clampScore(scoreNaturalness.value),
      understandability: clampScore(scoreUnderstandability.value),
      comment: evaluationComment.value.trim()
    }
  });

  $("evaluationSection").close();
  showUiMessage("感谢你的反馈！");
  if (IS_ADMIN_MODE) await refreshEvaluations();
}

function exportEvaluations() {
  downloadJson(evaluations, "hunan-evaluation-records.json");
}

async function clearEvaluations() {
  if (!IS_ADMIN_MODE) return;

  const ok = window.confirm("确定清空全部评测记录吗？此操作不可撤销。");
  if (!ok) return;

  await apiRequest("/admin/evaluations", {
    method: "DELETE",
    admin: true
  });
  await refreshEvaluations();
}

function onAsyncError(error) {
  const message = error && error.message ? error.message : String(error);
  alert(IS_ADMIN_MODE ? message : "暂时无法提交，请稍后再试。");
}

async function submitOnce(event, action) {
  event.preventDefault();
  const button = event.currentTarget.querySelector("button[type=submit]");
  if (button.disabled) return;
  button.disabled = true;
  try { await action(); }
  catch (error) { onAsyncError(error); }
  finally { button.disabled = false; }
}

addForm.addEventListener("submit", (event) => {
  submitOnce(event, addOrUpdateEntry);
});

entryList.addEventListener("click", (event) => {
  removeEntry(event).catch(onAsyncError);
});

pendingList.addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (!button) return;

  const action = button.dataset.action;
  const actionId = button.dataset.id;

  if (action === "approve") {
    approveAction(actionId).catch(onAsyncError);
  }

  if (action === "reject") {
    rejectAction(actionId).catch(onAsyncError);
  }
});

searchInput.addEventListener("input", resetEntries);

exportBtn.addEventListener("click", () => {
  exportLexicon().catch(onAsyncError);
});

importBtn.addEventListener("click", () => importFile.click());

importFile.addEventListener("change", () => {
  const file = importFile.files && importFile.files[0];
  if (file) {
    importLexiconFromFile(file).catch(onAsyncError);
  }
});

resetBtn.addEventListener("click", () => {
  resetLexicon().catch(onAsyncError);
});

approveAllBtn.addEventListener("click", () => {
  approveAllActions().catch(onAsyncError);
});

rejectAllBtn.addEventListener("click", () => {
  rejectAllActions().catch(onAsyncError);
});

if (evaluationForm) {
  evaluationForm.addEventListener("submit", (event) => {
    submitOnce(event, saveEvaluation);
  });
}

if (exportEvaluationBtn) {
  exportEvaluationBtn.addEventListener("click", exportEvaluations);
}

if (clearEvaluationBtn) {
  clearEvaluationBtn.addEventListener("click", () => {
    clearEvaluations().catch(onAsyncError);
  });
}

document.querySelector(".controls").addEventListener("click", event => {
  const button = event.target.closest("button");
  if (button) updateContext(button.dataset.region || selectedDialect, button.dataset.scene || selectedScene);
});
swapBtn.addEventListener("click", () => {
  if (awaitingVoiceConfirmation) return showUiMessage(VOICE_CONFIRM_MESSAGE);
  mode = mode === "m2h" ? "h2m" : "m2h";
  translate(outputText.value || inputText.value);
});
voiceInputBtn.addEventListener("click", toggleVoiceInput);
$("clearInputBtn").addEventListener("click", () => {
  translate("");
  inputText.focus();
});
$("copyResultBtn").addEventListener("click", () => copyUiText(outputText.value));
inputText.addEventListener("input", () => {
  cancelVoiceSession();
  voiceInputStatus.textContent = awaitingVoiceConfirmation && inputText.value ? VOICE_CONFIRM_MESSAGE : "";
  if (!inputText.value) awaitingVoiceConfirmation = false;
  convert();
});
convertBtn.addEventListener("click", () => {
  resetVoiceInput();
  if (!inputText.value.trim()) return inputText.focus();
  convert();
  if (outputText.getBoundingClientRect().bottom > window.innerHeight - 60) {
    outputText.scrollIntoView({ block: "center" });
  }
});
$("samples").addEventListener("click", event => {
  const button = event.target.closest("button");
  if (button) translate(button.textContent);
});
candidateList.addEventListener("click", event => {
  const button = event.target.closest("button");
  if (button) chooseCandidate(Number(button.dataset.choice));
});
$("compare").addEventListener("click", () => {
  if (awaitingVoiceConfirmation) return showUiMessage(VOICE_CONFIRM_MESSAGE);
  if (!inputText.value.trim()) {
    const example = mode === "m2h" ? "朋友" : "老倌";
    translate(example);
  }
  const open = $("comparisons").hidden;
  setExpanded($("compare"), open);
  if (open) compareRegions(inputText.value.trim());
});
$("evidence").addEventListener("click", () => setExpanded($("evidence"), explainBox.hidden));

$("lexiconSection").addEventListener("click", event => {
  const button = event.target.closest("button");
  if (!button) return;
  if (button.dataset.word) openWord(button.dataset.word);
  if (button.dataset.save) toggleSave(button.dataset.save);
  if (button.hasAttribute("data-type")) {
    filterKind = button.dataset.type;
    toggleChoice($("category"), "type", filterKind);
    resetEntries();
  }
});
function resetEntries() {
  limit = pageSize;
  renderEntries();
}
$("favorites").addEventListener("click", () => {
  onlySaved = !onlySaved;
  $("favorites").setAttribute("aria-pressed", String(onlySaved));
  resetEntries();
});
$("moreEntries").addEventListener("click", () => {
  limit += pageSize;
  renderEntries();
});
$("saveWord").addEventListener("click", () => toggleSave(currentWord.mandarin));
$("useWord").addEventListener("click", () => {
  $("wordDialog").close();
  if (currentWord.region === "长沙") updateContext("changsha", selectedScene);
  mode = "h2m";
  translate(currentWord.hunan);
  const matched = currentCandidates.findIndex(item => item.text === currentWord.mandarin);
  if (matched >= 0) chooseCandidate(matched);
  $("converterSection").scrollIntoView({ block: "start" });
});
document.querySelectorAll("[data-dialog]").forEach(button => {
  button.addEventListener("click", () => {
    if (button.id === "feedback") {
      $("reviewPair").textContent = inputText.value.trim() + " → " + outputText.value;
      evaluationForm.reset();
    }
    $(button.dataset.dialog).showModal();
  });
});
document.querySelectorAll("dialog").forEach(dialog => {
  dialog.addEventListener("click", event => {
    if (event.target.closest(".close, .close-link")) dialog.close();
    if (event.target === dialog) {
      const { left, right, top, bottom } = dialog.getBoundingClientRect();
      if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) dialog.close();
    }
  });
});
const navigation = document.querySelectorAll("nav a");
function syncNavigation() {
  const atEnd = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 8;
  const selected = atEnd || $("contributeSection").getBoundingClientRect().top < 170 ? 2 :
    $("lexiconSection").getBoundingClientRect().top < 170 ? 1 : 0;
  navigation.forEach((link, index) => {
    if (index === selected) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
}
window.addEventListener("scroll", syncNavigation, { passive: true });
syncLabels();
convert();
renderEntries();
syncNavigation();
refreshLexicon().catch(() => {
  $("connectionStatus").textContent = "正在使用内置词库";
  $("connectionStatus").dataset.state = "offline";
});
if (IS_ADMIN_MODE) {
  $("admin").hidden = false;
  $("adminToggleLink").textContent = "返回公众版";
  $("adminToggleLink").href = location.pathname;
  refreshPendingQueue().catch(onAsyncError);
  refreshEvaluations().catch(onAsyncError);
}
