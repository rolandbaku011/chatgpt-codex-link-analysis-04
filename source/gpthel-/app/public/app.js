const COUNTRIES = [
  ["US", "美国 US", "USD"],
  ["GB", "英国 GB", "GBP"],
  ["CA", "加拿大 CA", "CAD"],
  ["AU", "澳大利亚 AU", "AUD"],
  ["JP", "日本 JP", "JPY"],
  ["SG", "新加坡 SG", "SGD"],
  ["HK", "中国香港 HK", "HKD"],
  ["TW", "中国台湾 TW", "TWD"],
  ["KR", "韩国 KR", "KRW"],
  ["ID", "印度尼西亚 ID", "IDR"],
  ["MY", "马来西亚 MY", "MYR"],
  ["TH", "泰国 TH", "THB"],
  ["VN", "越南 VN", "VND"],
  ["PH", "菲律宾 PH", "PHP"],
  ["IN", "印度 IN", "INR"],
  ["DE", "德国 DE", "EUR"],
  ["FR", "法国 FR", "EUR"],
  ["IT", "意大利 IT", "EUR"],
  ["ES", "西班牙 ES", "EUR"],
  ["NL", "荷兰 NL", "EUR"],
  ["IE", "爱尔兰 IE", "EUR"],
  ["PT", "葡萄牙 PT", "EUR"],
  ["BE", "比利时 BE", "EUR"],
  ["FI", "芬兰 FI", "EUR"],
  ["AT", "奥地利 AT", "EUR"],
  ["CH", "瑞士 CH", "CHF"],
  ["SE", "瑞典 SE", "SEK"],
  ["NO", "挪威 NO", "NOK"],
  ["DK", "丹麦 DK", "DKK"],
  ["PL", "波兰 PL", "PLN"],
  ["CZ", "捷克 CZ", "CZK"],
  ["MX", "墨西哥 MX", "MXN"],
  ["BR", "巴西 BR", "BRL"],
  ["NZ", "新西兰 NZ", "NZD"],
];

const VIEW_TITLES = {
  dashboard: "工作台",
  mail: "邮箱池",
  register: "注册任务",
  accounts: "账号池",
  extract: "iDEAL 链提取",
  history: "任务中心",
};

const HISTORY_KEY = "ideal_link_task_history_v1";
const API_BASE = window.location.pathname.startsWith("/ideal") ? "/ideal" : "";
const DEFAULT_PROXY_VALUE = "";
const $ = (id) => document.getElementById(id);

const LOCKED_COUNTRY_BY_TYPE = {
  paypal: "US",
  ideal: "NL",
  gopay: "ID",
};

const DEFAULT_PROXY_CHAIN_BY_TYPE = {
  hosted: { checkout: "JP", provider: "不切换" },
  paypal: { checkout: "JP", provider: "US" },
  ideal: { checkout: "JP", provider: "NL" },
  gopay: { checkout: "JP", provider: "ID" },
};

const SHOP_NOTICE_CONTENT = {
  startup: {
    kicker: "扫码与售后",
    title: "大恐龙的小铺",
    detail: "QQ群：1093370579",
    primary: "打开小铺",
  },
  success: {
    kicker: "链接提取成功",
    title: "需要扫码的来大恐龙的小铺",
    detail: "打开小铺链接进行扫码，QQ交流群：1093370579",
    primary: "打开小铺",
  },
};

const PROXY_CHAIN_PRESETS = {
  JP_NL: { checkout: "JP", provider: "NL", label: "日本 JP → 荷兰 NL" },
  NL_NL: { checkout: "NL", provider: "NL", label: "荷兰 NL → 荷兰 NL" },
  US_US: { checkout: "US", provider: "US", label: "美国 US → 美国 US" },
  JP_US: { checkout: "JP", provider: "US", label: "日本 JP → 美国 US" },
  JP_US_US: { checkout: "JP", provider: "US", approve: "US", label: "JP → US → approve US" },
  JP_US_JP: { checkout: "JP", provider: "US", approve: "JP", label: "JP → US → approve JP" },
  JP_JP: { checkout: "JP", provider: "same", label: "日本 JP → 日本 JP" },
  US_JP: { checkout: "US", provider: "JP", label: "美国 US → 日本 JP" },
};

const SAME_PROVIDER_VALUES = new Set(["same", "none", "off", "no", "false", "0", "不切换", "不使用"]);

const generateButton = $("generate");
const testProxyButton = $("testProxy");
const copyButton = $("copy");
const downloadQrButton = $("downloadQr");
const openLink = $("openLink");
const statusLine = $("status");

let currentLongUrl = "";
let currentResultData = null;
let currentQrObjectUrl = "";
let runningTaskCount = 0;
let currentMailItems = [];
let currentRegisterJobs = [];
let currentAccountItems = [];
let activeRegisterJobId = "";
let accountSearchTimer = null;
let shopNoticePreviousFocus = null;
let shopNoticeCloseTimer = 0;

function cleanDisplayText(value) {
  const text = String(value || "");
  const compact = text.replace(/\s+/g, " ").trim();
  if (compact.toLowerCase().includes("<html")) {
    const status = compact.match(/\b(403|404|429|500|502|503|504)\b/);
    return `返回 HTML${status ? ` / HTTP ${status[1]}` : ""}，请求未进入预期 API；详情请查看诊断。`;
  }
  return text;
}

function safeHttpUrl(value) {
  try {
    const parsed = new URL(String(value || ""));
    return parsed.protocol === "http:" || parsed.protocol === "https:" ? parsed.href : "";
  } catch {
    return "";
  }
}

function setStatus(text, isError = false) {
  statusLine.textContent = cleanDisplayText(text);
  statusLine.classList.toggle("error", isError);
}

function setRuntimeBadge(text, tone = "neutral") {
  const badge = $("runtimeBadge");
  badge.textContent = text;
  badge.className = `status-badge ${tone}`;
}

function setResultBadge(text, tone = "neutral") {
  const badge = $("resultBadge");
  badge.textContent = text;
  badge.className = `status-badge ${tone}`;
}

function setWorkflowStage(stage, complete = false) {
  const steps = [...document.querySelectorAll("[data-workflow-step]")];
  const lines = [...document.querySelectorAll(".workflow-line")];
  for (const step of steps) {
    const value = Number(step.dataset.workflowStep);
    step.classList.toggle("complete", value < stage || (complete && value === stage));
    step.classList.toggle("active", !complete && value === stage);
  }
  lines.forEach((line, index) => {
    line.classList.toggle("complete", index + 1 < stage || (complete && index + 1 === stage));
  });
}

function setActiveView(viewName) {
  const name = VIEW_TITLES[viewName] ? viewName : "extract";
  document.querySelectorAll("[data-view-panel]").forEach((panel) => {
    const active = panel.dataset.viewPanel === name;
    panel.hidden = !active;
    panel.classList.toggle("active", active);
  });
  document.querySelectorAll(".nav-item[data-view]").forEach((item) => {
    item.classList.toggle("active", item.dataset.view === name);
  });
  $("pageTitle").textContent = VIEW_TITLES[name];
  if (name === "dashboard" || name === "history") renderTaskViews();
  if (name === "mail") renderMailPool();
  if (name === "register") renderRegistrationJobs();
  if (name === "accounts") renderAccountPool();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function setServiceState(online) {
  const text = online ? "运行正常" : "连接失败";
  $("sidebarServiceState").textContent = text;
  $("statService").textContent = online ? "在线" : "离线";
  $("serviceDot").className = `state-dot ${online ? "online" : "offline"}`;
  const topbar = $("topbarState");
  topbar.querySelector(".state-dot").className = `state-dot ${online ? "online" : "offline"}`;
  topbar.querySelector("span:last-child").textContent = online ? "本地服务在线" : "本地服务离线";
}

async function checkHealth() {
  try {
    const response = await fetch(`${API_BASE}/api/health`, { cache: "no-store" });
    setServiceState(response.ok);
  } catch {
    setServiceState(false);
  }
}

function setShopNoticeContent(kind = "startup") {
  const modal = $("shopNoticeModal");
  if (!modal) return;
  const content = SHOP_NOTICE_CONTENT[kind] || SHOP_NOTICE_CONTENT.startup;
  const kicker = modal.querySelector(".shop-modal-kicker");
  const title = $("shopNoticeTitle");
  const detail = $("shopNoticeDescription");
  const primary = modal.querySelector(".shop-modal-primary");
  if (kicker) kicker.textContent = content.kicker;
  if (title) title.textContent = content.title;
  if (detail) detail.textContent = content.detail;
  if (primary) primary.textContent = content.primary;
}

function openShopNotice(kind = "startup") {
  const modal = $("shopNoticeModal");
  if (!modal) return;
  setShopNoticeContent(kind);
  if (shopNoticeCloseTimer) {
    window.clearTimeout(shopNoticeCloseTimer);
    shopNoticeCloseTimer = 0;
  }
  shopNoticePreviousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  modal.hidden = false;
  document.body.classList.add("modal-open");
  window.requestAnimationFrame(() => {
    modal.classList.add("show");
    const panel = modal.querySelector(".shop-modal-panel");
    if (panel instanceof HTMLElement) panel.focus({ preventScroll: true });
  });
}

function closeShopNotice() {
  const modal = $("shopNoticeModal");
  if (!modal || modal.hidden) return;
  modal.classList.remove("show");
  document.body.classList.remove("modal-open");
  shopNoticeCloseTimer = window.setTimeout(() => {
    modal.hidden = true;
    shopNoticeCloseTimer = 0;
    if (shopNoticePreviousFocus instanceof HTMLElement) {
      shopNoticePreviousFocus.focus({ preventScroll: true });
    }
  }, 180);
}

function bindShopNotice() {
  const modal = $("shopNoticeModal");
  if (!modal) return;
  modal.querySelectorAll("[data-shop-notice-close]").forEach((item) => {
    item.addEventListener("click", closeShopNotice);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !modal.hidden) closeShopNotice();
  });
  openShopNotice();
}

function base64UrlDecode(value) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
  return decodeURIComponent(
    atob(padded)
      .split("")
      .map((char) => "%" + ("00" + char.charCodeAt(0).toString(16)).slice(-2))
      .join(""),
  );
}

function findToken(value) {
  if (!value) return "";
  if (typeof value === "string") return value.trim();
  if (Array.isArray(value)) {
    for (const item of value) {
      const token = findToken(item);
      if (token) return token;
    }
  }
  if (typeof value === "object") {
    for (const key of ["accessToken", "access_token", "token"]) {
      if (typeof value[key] === "string" && value[key].trim()) return value[key].trim();
    }
    for (const item of Object.values(value)) {
      const token = findToken(item);
      if (token) return token;
    }
  }
  return "";
}

function readAccessTokenInput() {
  const raw = $("accessToken").value.trim();
  if (!raw) return "";
  if (raw.startsWith("{") || raw.startsWith("[")) {
    try {
      return findToken(JSON.parse(raw)) || raw;
    } catch {
      return raw;
    }
  }
  return raw;
}

function updateTokenMeta() {
  const token = readAccessTokenInput();
  if (!token.includes(".")) {
    $("tokenMeta").textContent = token ? "已读取授权内容" : "";
    return;
  }
  try {
    const payload = JSON.parse(base64UrlDecode(token.split(".")[1] || ""));
    const profile = payload["https://api.openai.com/profile"] || {};
    const email = profile.email || payload.email || "";
    $("tokenMeta").textContent = email ? `已识别 Token，关联邮箱：${email}` : "已识别 Token";
  } catch {
    $("tokenMeta").textContent = "已读取授权内容";
  }
}

function fillCountries() {
  const select = $("billingCountry");
  select.innerHTML = "";
  for (const [code, label] of COUNTRIES) {
    const option = document.createElement("option");
    option.value = code;
    option.textContent = label;
    option.selected = code === "NL";
    select.appendChild(option);
  }
}

function proxyRegionChoices(includeSame = false) {
  const choices = COUNTRIES.map(([code, label]) => ({ value: code, label, code }));
  if (includeSame) {
    choices.unshift({ value: "不切换", label: "后段不切换，继续使用前段代理", code: "same" });
  }
  return choices;
}

function hideProxyRegionMenus() {
  $("checkoutProxyRegionMenu").classList.remove("show");
  $("providerProxyRegionMenu").classList.remove("show");
}

function renderProxyRegionMenu(inputId, menuId, includeSame = false, showAll = false) {
  const input = $(inputId);
  const menu = $(menuId);
  if (input.disabled) {
    menu.classList.remove("show");
    return;
  }

  const query = String(input.value || "").trim().toLowerCase();
  const choices = proxyRegionChoices(includeSame).filter((item) => {
    if (showAll || !query) return true;
    return (
      item.value.toLowerCase().includes(query) ||
      item.code.toLowerCase().includes(query) ||
      item.label.toLowerCase().includes(query)
    );
  });

  menu.innerHTML = "";
  for (const item of choices) {
    const option = document.createElement("div");
    option.className = "search-option";

    const label = document.createElement("span");
    label.textContent = item.label;
    const code = document.createElement("span");
    code.textContent = item.code;
    option.append(label, code);

    option.addEventListener("mousedown", (event) => {
      event.preventDefault();
      input.value = item.value;
      menu.classList.remove("show");
      updateProxyChainHint();
    });
    menu.appendChild(option);
  }

  menu.classList.toggle("show", choices.length > 0);
}

function setupProxyRegionSearch(inputId, menuId, includeSame = false) {
  const input = $(inputId);
  input.addEventListener("focus", () => renderProxyRegionMenu(inputId, menuId, includeSame, true));
  input.addEventListener("click", () => renderProxyRegionMenu(inputId, menuId, includeSame, true));
  input.addEventListener("input", () => renderProxyRegionMenu(inputId, menuId, includeSame, false));
  input.addEventListener("keydown", (event) => {
    if (event.key !== "Enter") return;
    const first = $(menuId).querySelector(".search-option");
    if (first) {
      event.preventDefault();
      first.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    }
  });
}

function updateCurrency() {
  const selected = COUNTRIES.find(([code]) => code === $("billingCountry").value);
  $("currency").value = selected ? selected[2] : "EUR";
}

function normalizeProxyRegionInput(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  if (SAME_PROVIDER_VALUES.has(raw.toLowerCase())) return "same";
  const upper = raw.toUpperCase();
  const found = COUNTRIES.find(([code, label]) => {
    return upper === code || label.toUpperCase() === upper || label.includes(raw);
  });
  return found ? found[0] : upper;
}

function proxyRegionLabel(value) {
  const normalized = normalizeProxyRegionInput(value);
  if (!normalized) return "未设置";
  if (normalized === "same") return "不切换";
  const found = COUNTRIES.find(([code]) => code === normalized);
  return found ? found[1] : normalized;
}

function updateProxyChainHint() {
  const checkout = normalizeProxyRegionInput($("checkoutProxyRegion").value);
  const provider = normalizeProxyRegionInput($("providerProxyRegion").value);
  const preset = $("proxyChainPreset").value;
  const presetConfig = PROXY_CHAIN_PRESETS[preset];
  let mode = "源码默认链路";
  if (preset === "dual_ideal") mode = "双链路 iDEAL";
  else if (preset === "parallel4") mode = "并发代理链路";
  else if (preset === "matrix8") mode = "Matrix 8 链路";
  else if (preset === "sequential8") mode = "Sequential 8 链路";
  else if (preset === "manual") mode = "手动代理链路";
  else if (preset !== "default") mode = `预设链路 ${presetConfig?.label || preset}`;

  $("proxyChainHint").textContent =
    preset === "dual_ideal"
      ? `${mode}：同时测试 JP→NL 和 NL→NL，任一成功即停止`
      : preset === "parallel4"
        ? `${mode}：执行 US→US、JP→US、JP→JP、US→JP 等策略`
        : `${mode}：前段 ${proxyRegionLabel(checkout)} → 后段 ${proxyRegionLabel(provider)}${
            presetConfig?.approve ? ` → approve ${proxyRegionLabel(presetConfig.approve)}` : ""
          }`;
}

function updateProxyChainEnabled() {
  const enabled = $("proxyChainPreset").value === "manual";
  $("checkoutProxyRegion").disabled = !enabled;
  $("providerProxyRegion").disabled = !enabled;
  if (!enabled) hideProxyRegionMenus();
  updateProxyChainHint();
}

function applyDefaultProxyChain(linkType) {
  const preset = $("proxyChainPreset").value;
  const usesDefault =
    preset === "default" ||
    preset === "manual" ||
    preset === "dual_ideal" ||
    preset === "parallel4" ||
    preset === "matrix8" ||
    preset === "sequential8";
  const chain = usesDefault
    ? DEFAULT_PROXY_CHAIN_BY_TYPE[linkType] || DEFAULT_PROXY_CHAIN_BY_TYPE.hosted
    : PROXY_CHAIN_PRESETS[preset] || DEFAULT_PROXY_CHAIN_BY_TYPE[linkType] || DEFAULT_PROXY_CHAIN_BY_TYPE.hosted;
  $("checkoutProxyRegion").value = chain.checkout;
  $("providerProxyRegion").value = chain.provider;
  updateProxyChainEnabled();
}

function updateLockedCountry() {
  const linkType = $("linkType").value;
  const lockedCountry = LOCKED_COUNTRY_BY_TYPE[linkType] || "NL";
  $("billingCountry").value = lockedCountry;
  updateCurrency();
  applyDefaultProxyChain(linkType);
  generateButton.textContent = linkType === "ideal" ? "提取 iDEAL 链" : "生成支付长链";
}

function loadProxy() {
  $("proxy").value = localStorage.getItem("openai_pay_long_link_proxy") || DEFAULT_PROXY_VALUE;
}

function setLinkEnabled(enabled) {
  copyButton.disabled = !enabled;
  downloadQrButton.disabled = !enabled;
  openLink.classList.toggle("disabled", !enabled);
  openLink.setAttribute("aria-disabled", enabled ? "false" : "true");
  openLink.href = enabled ? currentLongUrl : "";
}

function setDiagnosticLink(url) {
  const link = $("diagnosticLink");
  const idLabel = $("diagnosticId");
  const enabled = Boolean(url);
  link.hidden = !enabled;
  link.classList.toggle("disabled", !enabled);
  link.href = enabled ? url : "#";
  const match = enabled ? String(url).match(/\/jobs\/([a-f0-9]{32})\/diagnostics/) : null;
  idLabel.textContent = match ? `诊断 ID：${match[1]}` : "";
}

async function refreshDiagnosticLink(jobId) {
  if (!$("diagnosticEnabled").checked) return "";
  await sleep(500);
  try {
    const response = await fetch(`${API_BASE}/api/long-link/jobs/${encodeURIComponent(jobId)}`, {
      cache: "no-store",
    });
    const data = await readJsonResponse(response);
    setDiagnosticLink(data.diagnostic_url || "");
    return data.diagnostic_url || "";
  } catch {
    return "";
  }
}

function currentProxyPayload() {
  const linkType = $("linkType").value;
  const proxy = $("proxy").value.trim();
  const preset = $("proxyChainPreset").value;
  const usesDefault =
    preset === "default" ||
    preset === "manual" ||
    preset === "dual_ideal" ||
    preset === "parallel4" ||
    preset === "matrix8" ||
    preset === "sequential8";
  const chain = usesDefault
    ? DEFAULT_PROXY_CHAIN_BY_TYPE[linkType] || DEFAULT_PROXY_CHAIN_BY_TYPE.hosted
    : PROXY_CHAIN_PRESETS[preset] || DEFAULT_PROXY_CHAIN_BY_TYPE[linkType] || DEFAULT_PROXY_CHAIN_BY_TYPE.hosted;

  return {
    link_type: linkType,
    proxy,
    proxy_chain_strategy:
      preset === "dual_ideal" || preset === "parallel4" || preset === "matrix8" || preset === "sequential8"
        ? preset
        : "",
    diagnostic_enabled: $("diagnosticEnabled").checked,
    approve_proxy_region: preset === "manual" ? "" : chain.approve || "",
    checkout_proxy_region:
      preset === "manual" ? normalizeProxyRegionInput($("checkoutProxyRegion").value) : chain.checkout,
    provider_proxy_region:
      preset === "manual" ? normalizeProxyRegionInput($("providerProxyRegion").value) : chain.provider,
  };
}

function formatProbeResult(title, result) {
  if (!result) return "";
  const ok = result.ok && result.match;
  const skipped = result.skipped ? "，沿用前段" : "";
  const detail = result.error ? `，错误：${result.error}` : "";
  const ip = result.ip ? `，IP ${result.ip}` : "";
  return `${ok ? "通过" : "不匹配"} ${title}${skipped}：期望 ${result.expected_region || "-"}，实际 ${
    result.actual_region || "-"
  }${ip}${detail}`;
}

function currentLogTime() {
  return new Date().toLocaleTimeString("zh-CN", { hour12: false });
}

function renderStepLog(steps) {
  const container = $("stepLog");
  container.innerHTML = "";
  const list = Array.isArray(steps) ? steps : [];
  if (!list.length) {
    const empty = document.createElement("div");
    empty.className = "step-detail";
    empty.textContent = "暂无执行日志";
    container.appendChild(empty);
    return;
  }

  const statusText = {
    ok: "成功",
    fail: "失败",
    info: "执行",
    warn: "警告",
  };

  for (const item of list) {
    const status = String(item.status || "info").toLowerCase();
    const safeStatus = ["ok", "fail", "warn"].includes(status) ? status : "info";
    const row = document.createElement("div");
    row.className = "step-item";

    const time = document.createElement("div");
    time.className = "step-time";
    time.textContent = item.time || "";

    const badge = document.createElement("div");
    badge.className = `step-status-${safeStatus}`;
    badge.textContent = statusText[status] || status;

    const name = document.createElement("div");
    name.className = "step-name";
    name.textContent = item.name || "";

    const detail = document.createElement("div");
    detail.className = "step-detail";
    detail.textContent = cleanDisplayText(item.detail || "");

    row.append(time, badge, name, detail);
    container.appendChild(row);
  }

  container.scrollTop = container.scrollHeight;
}

async function readJsonResponse(response) {
  const text = await response.text();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    const preview = text.replace(/\s+/g, " ").slice(0, 500);
    throw new Error(cleanDisplayText(preview) || "接口返回不是 JSON");
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function apiJson(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    cache: "no-store",
    ...options,
  });
  const data = await readJsonResponse(response);
  if (!response.ok) {
    throw new Error(data.detail || data.error || "接口请求失败");
  }
  return data;
}

function postJson(path, payload = {}) {
  return apiJson(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

function setMailPoolStatus(text, isError = false) {
  const node = $("mailPoolStatus");
  node.textContent = cleanDisplayText(text);
  node.classList.toggle("error", isError);
}

function setRegisterStatus(text, isError = false) {
  const node = $("registerStatus");
  node.textContent = cleanDisplayText(text);
  node.classList.toggle("error", isError);
}

function setAccountPoolStatus(text, isError = false) {
  const node = $("accountPoolStatus");
  node.textContent = cleanDisplayText(text);
  node.classList.toggle("error", isError);
}

function readHistory() {
  try {
    const value = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
    return Array.isArray(value)
      ? value
          .filter((item) => item && safeHttpUrl(item.longUrl))
          .map((item) => ({ ...item, longUrl: safeHttpUrl(item.longUrl) }))
          .slice(0, 30)
      : [];
  } catch {
    return [];
  }
}

function writeHistory(items) {
  localStorage.setItem(HISTORY_KEY, JSON.stringify(items.slice(0, 30)));
}

function historyId() {
  if (window.crypto?.randomUUID) return window.crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function saveResultToHistory(data) {
  const longUrl = safeHttpUrl(data.long_url);
  if (!longUrl) return;
  const items = readHistory().filter((item) => item.longUrl !== longUrl);
  items.unshift({
    id: historyId(),
    createdAt: new Date().toISOString(),
    longUrl,
    csId: data.cs_id || "",
    billingCountry: data.billing_country || "",
    currency: data.currency || "",
    linkType: data.link_type || "ideal",
    amount: data.amount || "",
    amountDisplay: data.amount_display || "",
    csCount: Number(data.cs_count || 1),
    fallback: Boolean(data.fallback),
    providerError: data.provider_error || "",
    providerRedirectUrl: data.provider_redirect_url || "",
    stripeRedirectUrl: data.stripe_redirect_url || "",
    stripeHostedUrl: data.stripe_hosted_url || "",
  });
  writeHistory(items);
  renderTaskViews();
}

function historyItemToResult(item) {
  return {
    long_url: item.longUrl,
    cs_id: item.csId,
    billing_country: item.billingCountry,
    currency: item.currency,
    link_type: item.linkType || "ideal",
    amount: item.amount,
    amount_display: item.amountDisplay,
    cs_count: item.csCount,
    fallback: item.fallback,
    provider_error: item.providerError,
    provider_redirect_url: item.providerRedirectUrl,
    stripe_redirect_url: item.stripeRedirectUrl,
    stripe_hosted_url: item.stripeHostedUrl,
  };
}

function formatTaskTime(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleString("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function createTaskRow(item, compact = false) {
  const row = document.createElement("div");
  row.className = "task-row";

  const primary = document.createElement("div");
  primary.className = "task-primary";
  const title = document.createElement("strong");
  title.textContent = item.csId ? `CS ${item.csId}` : "iDEAL 提取任务";
  const meta = document.createElement("span");
  meta.textContent = `${item.billingCountry || "NL"} / ${item.currency || "EUR"}${
    item.fallback ? " / hosted 回退" : " / 提取成功"
  }`;
  primary.append(title, meta);

  const link = document.createElement("div");
  link.className = "task-link";
  link.title = item.longUrl;
  link.textContent = item.longUrl;

  const time = document.createElement("div");
  time.className = "task-time";
  time.textContent = formatTaskTime(item.createdAt);

  const actions = document.createElement("div");
  actions.className = "task-actions";

  const view = document.createElement("button");
  view.type = "button";
  view.dataset.taskAction = "view";
  view.dataset.taskId = item.id;
  view.textContent = "查看";
  actions.appendChild(view);

  const copy = document.createElement("button");
  copy.type = "button";
  copy.dataset.taskAction = "copy";
  copy.dataset.taskId = item.id;
  copy.textContent = "复制";
  actions.appendChild(copy);

  if (!compact) {
    const download = document.createElement("button");
    download.type = "button";
    download.dataset.taskAction = "download";
    download.dataset.taskId = item.id;
    download.textContent = "二维码";
    actions.appendChild(download);

    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "delete-task";
    remove.dataset.taskAction = "delete";
    remove.dataset.taskId = item.id;
    remove.textContent = "删除";
    actions.appendChild(remove);
  }

  row.append(primary, link, time, actions);
  return row;
}

function renderTaskList(container, items, compact = false) {
  container.innerHTML = "";
  if (!items.length) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    const title = document.createElement("strong");
    title.textContent = "暂无任务记录";
    const note = document.createElement("span");
    note.textContent = "成功提取后会保存在本机浏览器";
    empty.append(title, note);
    container.appendChild(empty);
    return;
  }
  items.forEach((item) => container.appendChild(createTaskRow(item, compact)));
}

function renderTaskViews() {
  const items = readHistory();
  $("statCompleted").textContent = String(items.length);
  $("statQr").textContent = String(items.filter((item) => item.longUrl).length);
  $("statRunning").textContent = String(runningTaskCount);
  renderTaskList($("dashboardRecent"), items.slice(0, 5), true);
  renderTaskList($("historyList"), items, false);
}

function emptyState(titleText, noteText) {
  const empty = document.createElement("div");
  empty.className = "empty-state";
  const title = document.createElement("strong");
  title.textContent = titleText;
  const note = document.createElement("span");
  note.textContent = noteText;
  empty.append(title, note);
  return empty;
}

function formatUnixTime(value) {
  const numeric = Number(value || 0);
  if (!numeric) return "-";
  return formatTaskTime(new Date(numeric * 1000).toISOString());
}

async function renderMailPool() {
  try {
    const data = await apiJson("/api/mail-pool");
    currentMailItems = Array.isArray(data.items) ? data.items : [];
    const usable = currentMailItems.filter((item) => item.has_password || item.has_oauth).length;
    $("mailPoolSummary").textContent = `${currentMailItems.length} 个邮箱 / ${usable} 可用`;
    renderMailPoolList();
  } catch (error) {
    setMailPoolStatus(error instanceof Error ? error.message : String(error), true);
  }
}

function renderMailPoolList() {
  const container = $("mailPoolList");
  container.innerHTML = "";
  if (!currentMailItems.length) {
    container.appendChild(emptyState("暂无邮箱", "导入后可用于授权注册流程的验证码读取"));
    return;
  }

  for (const item of currentMailItems) {
    const row = document.createElement("div");
    row.className = "task-row";

    const primary = document.createElement("div");
    primary.className = "task-primary";
    const title = document.createElement("strong");
    title.textContent = item.email || "-";
    const meta = document.createElement("span");
    meta.textContent = `${item.provider || "custom"} / ${item.has_oauth ? "OAuth" : item.has_password ? "Password" : "缺凭证"}${
      item.registered ? " / 已注册" : item.in_use ? " / 已预留" : " / 可用"
    }`;
    primary.append(title, meta);

    const link = document.createElement("div");
    link.className = "task-link";
    link.textContent = item.imap_host || "未设置 IMAP";

    const time = document.createElement("div");
    time.className = "task-time";
    time.textContent = formatUnixTime(item.updated_at || item.created_at);

    const actions = document.createElement("div");
    actions.className = "task-actions";
    for (const [action, label] of [
      ["messages", "邮件"],
      ["reset", "重置"],
      ["delete", "删除"],
    ]) {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.mailAction = action;
      button.dataset.mailId = String(item.id);
      button.textContent = label;
      if (action === "delete") button.className = "delete-task";
      actions.appendChild(button);
    }

    row.append(primary, link, time, actions);
    container.appendChild(row);
  }
}

function renderMailMessages(email, messages) {
  const box = $("mailPoolMessages");
  box.hidden = false;
  box.innerHTML = "";
  const title = document.createElement("strong");
  title.textContent = `${email} 最近邮件`;
  box.appendChild(title);
  if (!messages.length) {
    const note = document.createElement("span");
    note.textContent = "暂无可展示邮件。";
    box.appendChild(note);
    return;
  }
  for (const message of messages.slice(0, 10)) {
    const item = document.createElement("div");
    item.className = "mail-message-item";
    const subject = document.createElement("strong");
    subject.textContent = message.subject || "(无主题)";
    const meta = document.createElement("span");
    meta.textContent = `${message.from || "-"} / ${message.date || "-"}`;
    const snippet = document.createElement("span");
    snippet.textContent = message.snippet || "";
    item.append(subject, meta, snippet);
    box.appendChild(item);
  }
}

async function importMailPool() {
  const text = $("mailPoolImportText").value.trim();
  if (!text) {
    setMailPoolStatus("邮箱池文本不能为空。", true);
    $("mailPoolImportText").focus();
    return;
  }
  $("importMailPool").disabled = true;
  setMailPoolStatus("正在导入邮箱池。");
  try {
    const data = await postJson("/api/mail-pool/import", { text });
    setMailPoolStatus(
      `已导入 ${data.applied || 0} 个，跳过 ${data.skipped || 0} 个${
        data.first_error ? `；首个问题：${data.first_error}` : ""
      }`,
      Boolean(data.first_error),
    );
    await renderMailPool();
  } catch (error) {
    setMailPoolStatus(error instanceof Error ? error.message : String(error), true);
  } finally {
    $("importMailPool").disabled = false;
  }
}

async function handleMailPoolAction(event) {
  const button = event.target.closest("[data-mail-action]");
  if (!button) return;
  const id = button.dataset.mailId;
  const item = currentMailItems.find((entry) => String(entry.id) === id);
  if (!id || !item) return;
  const action = button.dataset.mailAction;
  try {
    if (action === "messages") {
      setMailPoolStatus("正在读取最近邮件。");
      const data = await apiJson(`/api/mail-pool/${encodeURIComponent(id)}/messages?limit=10`);
      renderMailMessages(item.email, Array.isArray(data.messages) ? data.messages : []);
      setMailPoolStatus("最近邮件读取完成。");
    } else if (action === "reset") {
      await postJson(`/api/mail-pool/${encodeURIComponent(id)}/reset`);
      setMailPoolStatus("邮箱状态已重置。");
      await renderMailPool();
    } else if (action === "delete") {
      if (!window.confirm(`确认删除邮箱 ${item.email}？`)) return;
      await apiJson(`/api/mail-pool/${encodeURIComponent(id)}`, { method: "DELETE" });
      setMailPoolStatus("邮箱已删除。");
      $("mailPoolMessages").hidden = true;
      await renderMailPool();
    }
  } catch (error) {
    setMailPoolStatus(error instanceof Error ? error.message : String(error), true);
  }
}

async function renderRegistrationJobs() {
  try {
    const data = await apiJson("/api/register/jobs?limit=50");
    currentRegisterJobs = Array.isArray(data.items) ? data.items : [];
    $("registerSummary").textContent = `${currentRegisterJobs.length} 个任务`;
    renderRegisterJobList();
    const active = currentRegisterJobs.find((job) => job.id === activeRegisterJobId);
    if (active) renderActiveRegisterJob(active);
  } catch (error) {
    setRegisterStatus(error instanceof Error ? error.message : String(error), true);
  }
}

function renderRegisterJobList() {
  const container = $("registerJobList");
  container.innerHTML = "";
  if (!currentRegisterJobs.length) {
    container.appendChild(emptyState("暂无注册任务", "先从邮箱池预留一个邮箱"));
    return;
  }
  for (const job of currentRegisterJobs) {
    const row = document.createElement("div");
    row.className = "task-row";

    const primary = document.createElement("div");
    primary.className = "task-primary";
    const title = document.createElement("strong");
    title.textContent = job.email || "-";
    const meta = document.createElement("span");
    meta.textContent = `${job.status || "-"} / ${job.service || "verification"}`;
    primary.append(title, meta);

    const link = document.createElement("div");
    link.className = "task-link";
    link.textContent = job.id || "";

    const time = document.createElement("div");
    time.className = "task-time";
    time.textContent = formatUnixTime(job.updated_at || job.created_at);

    const actions = document.createElement("div");
    actions.className = "task-actions";
    const select = document.createElement("button");
    select.type = "button";
    select.dataset.registerAction = "select";
    select.dataset.jobId = job.id;
    select.textContent = "选择";
    actions.appendChild(select);

    row.append(primary, link, time, actions);
    container.appendChild(row);
  }
}

function renderActiveRegisterJob(job) {
  activeRegisterJobId = job?.id || "";
  const box = $("activeRegisterJob");
  const active = Boolean(activeRegisterJobId);
  $("readRegisterOtp").disabled = !active || !["reserved", "verified"].includes(job.status);
  $("completeRegisterJob").disabled = !active || job.status === "completed" || job.status === "released";
  $("releaseRegisterJob").disabled = !active || job.status === "completed" || job.status === "released";
  $("activeRegisterBadge").textContent = active ? job.status : "未预留";
  $("activeRegisterBadge").className = `status-badge ${
    job?.status === "completed" ? "success" : job?.status === "released" ? "neutral" : active ? "running" : "neutral"
  }`;

  if (!active) {
    box.innerHTML = "";
    return;
  }
  box.innerHTML = "";
  for (const line of [
    `邮箱：${job.email}`,
    `任务ID：${job.id}`,
    `状态：${job.status}`,
    `关键字：${job.service || "verification"}`,
  ]) {
    const item = document.createElement("span");
    item.textContent = line;
    box.appendChild(item);
  }
}

async function reserveRegisterMailbox() {
  $("reserveRegisterMailbox").disabled = true;
  setRegisterStatus("正在从邮箱池预留邮箱。");
  try {
    const data = await postJson("/api/register/reserve", {
      owner: $("registerOwner").value.trim() || "authorized_registration",
      service: $("registerService").value.trim() || "verification",
    });
    renderActiveRegisterJob(data.job);
    setRegisterStatus(`已预留邮箱：${data.job.email}`);
    await renderRegistrationJobs();
    await renderMailPool();
  } catch (error) {
    setRegisterStatus(error instanceof Error ? error.message : String(error), true);
  } finally {
    $("reserveRegisterMailbox").disabled = false;
  }
}

async function readRegisterOtp() {
  if (!activeRegisterJobId) return;
  $("readRegisterOtp").disabled = true;
  setRegisterStatus("正在等待邮箱验证码。");
  try {
    const data = await postJson(`/api/register/jobs/${encodeURIComponent(activeRegisterJobId)}/otp`, {
      timeout: Number($("registerOtpTimeout").value || 60),
      exclude_code: $("registerExcludeCode").value.trim(),
    });
    setRegisterStatus(`验证码：${data.code}`);
    await writeClipboardText(String(data.code || ""));
    await renderRegistrationJobs();
  } catch (error) {
    setRegisterStatus(error instanceof Error ? error.message : String(error), true);
  } finally {
    const active = currentRegisterJobs.find((job) => job.id === activeRegisterJobId);
    if (active) renderActiveRegisterJob(active);
  }
}

async function completeRegisterJob() {
  if (!activeRegisterJobId) return;
  try {
    const data = await postJson(`/api/register/jobs/${encodeURIComponent(activeRegisterJobId)}/complete`);
    renderActiveRegisterJob(data.job);
    setRegisterStatus("注册任务已标记完成。");
    await renderRegistrationJobs();
    await renderMailPool();
  } catch (error) {
    setRegisterStatus(error instanceof Error ? error.message : String(error), true);
  }
}

async function releaseRegisterJob() {
  if (!activeRegisterJobId) return;
  try {
    const data = await postJson(`/api/register/jobs/${encodeURIComponent(activeRegisterJobId)}/release`);
    renderActiveRegisterJob(data.job);
    setRegisterStatus("邮箱已释放回邮箱池。");
    await renderRegistrationJobs();
    await renderMailPool();
  } catch (error) {
    setRegisterStatus(error instanceof Error ? error.message : String(error), true);
  }
}

function handleRegisterListAction(event) {
  const button = event.target.closest("[data-register-action]");
  if (!button) return;
  const job = currentRegisterJobs.find((entry) => entry.id === button.dataset.jobId);
  if (!job) return;
  renderActiveRegisterJob(job);
  setRegisterStatus(`已选择任务：${job.email}`);
}

function sendTokenToExtract() {
  const token = $("registeredAccessToken").value.trim();
  if (!token) {
    setRegisterStatus("Token 不能为空。", true);
    $("registeredAccessToken").focus();
    return;
  }
  $("accessToken").value = token;
  updateTokenMeta();
  setActiveView("extract");
  setStatus("已从注册任务填入授权 Token，可继续提取 iDEAL 链。");
}

function accountStatusTone(status) {
  if (status === "ready") return "success";
  if (status === "used") return "running";
  if (status === "failed" || status === "disabled") return "error";
  return "neutral";
}

function accountStatusLabel(status) {
  return {
    ready: "可用",
    used: "已使用",
    failed: "失败",
    disabled: "已禁用",
  }[status] || status || "-";
}

async function renderAccountPool() {
  try {
    const params = new URLSearchParams();
    const status = $("accountStatusFilter")?.value || "all";
    const query = $("accountSearch")?.value.trim() || "";
    if (status) params.set("status", status);
    if (query) params.set("q", query);
    params.set("limit", "500");
    const data = await apiJson(`/api/accounts?${params.toString()}`);
    currentAccountItems = Array.isArray(data.items) ? data.items : [];
    const summary = data.summary || {};
    $("accountPoolSummary").textContent = `${summary.total || currentAccountItems.length} 个账号 / ${
      summary.ready || 0
    } 可用`;
    renderAccountPoolList();
  } catch (error) {
    setAccountPoolStatus(error instanceof Error ? error.message : String(error), true);
  }
}

function renderAccountPoolList() {
  const container = $("accountPoolList");
  container.innerHTML = "";
  if (!currentAccountItems.length) {
    container.appendChild(emptyState("暂无账号", "导入已注册账号后可直接送入 iDEAL 提取"));
    return;
  }

  for (const item of currentAccountItems) {
    const row = document.createElement("div");
    row.className = "task-row";

    const primary = document.createElement("div");
    primary.className = "task-primary";
    const title = document.createElement("strong");
    title.textContent = item.email || "-";
    const meta = document.createElement("span");
    const flags = [
      item.has_access_token ? "AT" : "",
      item.has_refresh_token ? "RT" : "",
      item.has_session_token ? "Session" : "",
      item.has_cookie ? "Cookie" : "",
    ].filter(Boolean);
    meta.textContent = `${flags.join(" / ") || "缺凭证"} / ${item.source || "manual"}`;
    primary.append(title, meta);

    const link = document.createElement("div");
    link.className = "task-link";
    link.textContent = item.account_id || `#${item.id}`;

    const time = document.createElement("div");
    time.className = "task-time";
    time.textContent = `${accountStatusLabel(item.status)} / ${formatUnixTime(item.updated_at || item.created_at)}`;

    const actions = document.createElement("div");
    actions.className = "task-actions";
    for (const [action, label] of [
      ["use", "使用"],
      ["used", "标记使用"],
      ["reset", "重置"],
      ["delete", "禁用"],
    ]) {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.accountAction = action;
      button.dataset.accountId = String(item.id);
      button.textContent = label;
      if (action === "delete") button.className = "delete-task";
      if (action === "use" && !item.has_access_token) button.disabled = true;
      actions.appendChild(button);
    }

    const badge = document.createElement("span");
    badge.className = `status-badge ${accountStatusTone(item.status)}`;
    badge.textContent = accountStatusLabel(item.status);
    actions.prepend(badge);

    row.append(primary, link, time, actions);
    container.appendChild(row);
  }
}

async function importAccounts() {
  const text = $("accountImportText").value.trim();
  if (!text) {
    setAccountPoolStatus("账号文本不能为空。", true);
    $("accountImportText").focus();
    return;
  }
  $("importAccounts").disabled = true;
  setAccountPoolStatus("正在导入账号池。");
  try {
    const data = await postJson("/api/accounts/import", { text });
    setAccountPoolStatus(
      `已导入 ${data.applied || 0} 个，更新 ${data.updated || 0} 个，跳过 ${data.skipped || 0} 个${
        data.first_error ? `；首个问题：${data.first_error}` : ""
      }`,
      Boolean(data.first_error),
    );
    await renderAccountPool();
  } catch (error) {
    setAccountPoolStatus(error instanceof Error ? error.message : String(error), true);
  } finally {
    $("importAccounts").disabled = false;
  }
}

async function handleAccountPoolAction(event) {
  const button = event.target.closest("[data-account-action]");
  if (!button) return;
  const id = button.dataset.accountId;
  const item = currentAccountItems.find((entry) => String(entry.id) === id);
  if (!id || !item) return;
  const action = button.dataset.accountAction;
  try {
    if (action === "use") {
      const data = await apiJson(`/api/accounts/${encodeURIComponent(id)}/token`);
      $("accessToken").value = data.access_token || "";
      updateTokenMeta();
      setActiveView("extract");
      setStatus(`已填入账号池 Token：${data.email}`);
    } else if (action === "used") {
      await postJson(`/api/accounts/${encodeURIComponent(id)}/used`);
      setAccountPoolStatus("账号已标记为已使用。");
      await renderAccountPool();
    } else if (action === "reset") {
      await postJson(`/api/accounts/${encodeURIComponent(id)}/reset`);
      setAccountPoolStatus("账号已重置为可用。");
      await renderAccountPool();
    } else if (action === "delete") {
      if (!window.confirm(`确认禁用账号 ${item.email}？`)) return;
      await apiJson(`/api/accounts/${encodeURIComponent(id)}`, { method: "DELETE" });
      setAccountPoolStatus("账号已禁用。");
      await renderAccountPool();
    }
  } catch (error) {
    setAccountPoolStatus(error instanceof Error ? error.message : String(error), true);
  }
}

async function requestQrBlob(value) {
  const response = await fetch(`${API_BASE}/api/qr`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ value }),
  });
  if (!response.ok) {
    const data = await readJsonResponse(response);
    throw new Error(data.detail || "二维码生成失败");
  }
  return response.blob();
}

async function renderQr(value) {
  const image = $("qrImage");
  const placeholder = $("qrPlaceholder");
  image.hidden = true;
  placeholder.hidden = false;
  placeholder.textContent = "正在生成二维码";
  downloadQrButton.disabled = true;

  const blob = await requestQrBlob(value);
  if (currentQrObjectUrl) URL.revokeObjectURL(currentQrObjectUrl);
  currentQrObjectUrl = URL.createObjectURL(blob);

  await new Promise((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () => reject(new Error("二维码图片加载失败"));
    image.src = currentQrObjectUrl;
  });

  placeholder.hidden = true;
  image.hidden = false;
  downloadQrButton.disabled = false;
}

async function downloadQr(value = currentLongUrl, csId = currentResultData?.cs_id || "") {
  if (!value) return;
  try {
    const blob = await requestQrBlob(value);
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    const name = String(csId || Date.now()).replace(/[^a-zA-Z0-9_-]/g, "-").slice(0, 80);
    anchor.href = url;
    anchor.download = `ideal-${name}.png`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatus("二维码已下载。");
  } catch (error) {
    setStatus(cleanDisplayText(error instanceof Error ? error.message : String(error)), true);
  }
}

async function renderLongLinkResult(data, options = {}) {
  const shouldSave = options.save !== false;
  currentResultData = data;
  currentLongUrl = safeHttpUrl(data.long_url);
  $("longUrl").textContent = currentLongUrl;
  const amount = data.amount_display || (data.amount ? `amount=${data.amount}` : "");
  const csCount = Number(data.cs_count || 1);
  $("luckStatus").textContent = `第 ${csCount} 个 Checkout Session 提取成功`;
  $("summary").textContent = `${data.cs_id || ""} / ${data.billing_country || ""} / ${
    data.currency || ""
  } / ${data.link_type || "ideal"}${amount ? ` / ${amount}` : ""}`;
  $("extractStatus").textContent = data.fallback
    ? `已回退 hosted：${data.provider_error || "provider redirect 提取失败"}`
    : "iDEAL 链提取成功";
  $("providerUrl").textContent = data.provider_redirect_url || "";
  $("stripeRedirectUrl").textContent = data.stripe_redirect_url || "";
  $("stripeUrl").textContent = data.stripe_hosted_url || "";
  $("resultEmpty").hidden = true;
  $("resultContent").hidden = false;
  setLinkEnabled(Boolean(currentLongUrl));
  setWorkflowStage(3);
  setResultBadge("生成二维码", "running");

  if (!currentLongUrl) {
    setResultBadge("无有效长链", "error");
    return;
  }

  try {
    await renderQr(currentLongUrl);
    setResultBadge("二维码就绪", "success");
    setWorkflowStage(3, true);
    if (shouldSave) saveResultToHistory(data);
    if (options.showSuccessNotice) openShopNotice("success");
  } catch (error) {
    $("qrPlaceholder").hidden = false;
    $("qrPlaceholder").textContent = "二维码生成失败";
    setResultBadge("二维码失败", "error");
    setStatus(cleanDisplayText(error instanceof Error ? error.message : String(error)), true);
  }
}

async function pollLongLinkJob(jobId) {
  let lastStepCount = 0;
  for (;;) {
    const response = await fetch(`${API_BASE}/api/long-link/jobs/${encodeURIComponent(jobId)}`, {
      cache: "no-store",
    });
    const data = await readJsonResponse(response);
    if (!response.ok) throw new Error(data.detail || "读取实时日志失败");

    const steps = Array.isArray(data.steps) ? data.steps : [];
    renderStepLog(steps);
    setDiagnosticLink(data.diagnostic_url || "");
    if (steps.length !== lastStepCount) {
      lastStepCount = steps.length;
      setStatus(`任务执行中，已记录 ${lastStepCount} 条日志。`);
    }

    if (data.status === "done") {
      if (!data.diagnostic_url) await refreshDiagnosticLink(jobId);
      await renderLongLinkResult(data.result || {}, { showSuccessNotice: true });
      setRuntimeBadge("执行完成", "success");
      setStatus("iDEAL 链与二维码已生成。");
      return;
    }

    if (data.status === "error") {
      if (!data.diagnostic_url) await refreshDiagnosticLink(jobId);
      if (data.result) await renderLongLinkResult(data.result);
      throw new Error(data.error || "生成失败");
    }

    await sleep(700);
  }
}

async function testProxyChain() {
  testProxyButton.disabled = true;
  $("proxyTestResult").textContent = "正在测试代理出口";
  setStatus("正在测试代理。");
  try {
    const response = await fetch(`${API_BASE}/api/proxy-chain-test`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(currentProxyPayload()),
    });
    const data = await readJsonResponse(response);
    if (!response.ok) throw new Error(data.detail || "代理测试失败");
    const lines = [formatProbeResult("前段", data.checkout), formatProbeResult("后段", data.provider)].filter(Boolean);
    $("proxyTestResult").textContent = lines.join(" | ");
    setStatus(data.ok ? "代理出口与选择一致。" : "代理出口与选择不一致。", !data.ok);
  } catch (error) {
    $("proxyTestResult").textContent = cleanDisplayText(error instanceof Error ? error.message : String(error));
    setStatus("代理测试失败。", true);
  } finally {
    testProxyButton.disabled = false;
  }
}

async function generate() {
  const accessToken = readAccessTokenInput();
  if (!accessToken) {
    setStatus("Access Token 不能为空。", true);
    $("accessToken").focus();
    return;
  }

  generateButton.disabled = true;
  runningTaskCount = 1;
  renderTaskViews();
  setLinkEnabled(false);
  setDiagnosticLink("");
  $("resultEmpty").hidden = false;
  $("resultContent").hidden = true;
  setResultBadge("等待结果", "neutral");
  setWorkflowStage(2);
  setRuntimeBadge("正在执行", "running");
  renderStepLog([
    {
      time: currentLogTime(),
      status: "info",
      name: "任务已提交",
      detail: "后端正在创建支付链路。",
    },
  ]);
  setStatus("任务已提交，正在提取 iDEAL 链。");

  try {
    const proxyPayload = currentProxyPayload();
    updateProxyChainHint();
    const response = await fetch(`${API_BASE}/api/long-link/start`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        accessToken,
        ...proxyPayload,
        billing_country: $("billingCountry").value,
        checkout_ui_mode: $("checkoutMode").value,
        payment_locale: $("paymentLocale").value,
        stripe_publishable_key: $("stripeKey").value.trim(),
        device_id: $("deviceId").value.trim(),
        client_fingerprint: $("clientFingerprint").value,
        user_agent: $("userAgent").value.trim(),
      }),
    });
    const data = await readJsonResponse(response);
    if (!response.ok) throw new Error(data.detail || "请求失败");
    if (!data.job_id) throw new Error("后端没有返回任务 ID");
    await pollLongLinkJob(data.job_id);
  } catch (error) {
    currentLongUrl = "";
    setRuntimeBadge("执行失败", "error");
    setResultBadge("未生成", "error");
    setStatus(cleanDisplayText(error instanceof Error ? error.message : String(error)), true);
  } finally {
    runningTaskCount = 0;
    renderTaskViews();
    generateButton.disabled = false;
  }
}

async function writeClipboardText(text) {
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Continue with the browser-compatible fallback.
    }
  }

  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.left = "-9999px";
  textarea.style.top = "-9999px";
  document.body.appendChild(textarea);
  textarea.focus();
  textarea.select();
  textarea.setSelectionRange(0, text.length);
  try {
    return document.execCommand("copy");
  } finally {
    textarea.remove();
  }
}

async function copyLink(value = currentLongUrl) {
  if (!value) return;
  try {
    const copied = await writeClipboardText(value);
    setStatus(copied ? "长链已复制。" : "复制失败，请手动复制。", !copied);
  } catch {
    setStatus("复制失败，请手动复制。", true);
  }
}

async function handleTaskAction(event) {
  const button = event.target.closest("[data-task-action]");
  if (!button) return;
  const items = readHistory();
  const item = items.find((entry) => entry.id === button.dataset.taskId);
  if (!item) return;

  const action = button.dataset.taskAction;
  if (action === "view") {
    setActiveView("extract");
    await renderLongLinkResult(historyItemToResult(item), { save: false });
    setStatus("已加载历史任务。");
  } else if (action === "copy") {
    await copyLink(item.longUrl);
  } else if (action === "download") {
    await downloadQr(item.longUrl, item.csId);
  } else if (action === "delete") {
    writeHistory(items.filter((entry) => entry.id !== item.id));
    renderTaskViews();
    setStatus("任务记录已删除。");
  }
}

function bindEvents() {
  document.querySelectorAll(".nav-item[data-view]").forEach((item) => {
    item.addEventListener("click", () => setActiveView(item.dataset.view));
  });
  document.querySelectorAll("[data-open-extract]").forEach((button) => {
    button.addEventListener("click", () => setActiveView("extract"));
  });
  document.querySelectorAll("[data-view-history]").forEach((button) => {
    button.addEventListener("click", () => setActiveView("history"));
  });

  $("accessToken").addEventListener("input", updateTokenMeta);
  $("linkType").addEventListener("change", updateLockedCountry);
  $("billingCountry").addEventListener("change", updateCurrency);
  $("proxyChainPreset").addEventListener("change", () => applyDefaultProxyChain($("linkType").value));
  $("checkoutProxyRegion").addEventListener("input", updateProxyChainHint);
  $("providerProxyRegion").addEventListener("input", updateProxyChainHint);
  document.addEventListener("mousedown", (event) => {
    if (!(event.target instanceof Element) || !event.target.closest(".search-select")) hideProxyRegionMenus();
  });

  $("saveProxy").addEventListener("click", () => {
    localStorage.setItem("openai_pay_long_link_proxy", $("proxy").value.trim());
    setStatus("代理已保存在本机浏览器。");
  });
  $("clearProxy").addEventListener("click", () => {
    localStorage.removeItem("openai_pay_long_link_proxy");
    $("proxy").value = DEFAULT_PROXY_VALUE;
    setStatus("已清除保存的代理。");
  });

  generateButton.addEventListener("click", generate);
  testProxyButton.addEventListener("click", testProxyChain);
  copyButton.addEventListener("click", () => copyLink());
  downloadQrButton.addEventListener("click", () => downloadQr());
  $("refreshMailPool").addEventListener("click", renderMailPool);
  $("importMailPool").addEventListener("click", importMailPool);
  $("clearMailImport").addEventListener("click", () => {
    $("mailPoolImportText").value = "";
    setMailPoolStatus("已清空输入。");
  });
  $("mailPoolList").addEventListener("click", handleMailPoolAction);
  $("refreshRegisterJobs").addEventListener("click", renderRegistrationJobs);
  $("reserveRegisterMailbox").addEventListener("click", reserveRegisterMailbox);
  $("readRegisterOtp").addEventListener("click", readRegisterOtp);
  $("completeRegisterJob").addEventListener("click", completeRegisterJob);
  $("releaseRegisterJob").addEventListener("click", releaseRegisterJob);
  $("registerJobList").addEventListener("click", handleRegisterListAction);
  $("sendTokenToExtract").addEventListener("click", sendTokenToExtract);
  $("refreshAccounts").addEventListener("click", renderAccountPool);
  $("importAccounts").addEventListener("click", importAccounts);
  $("clearAccountImport").addEventListener("click", () => {
    $("accountImportText").value = "";
    setAccountPoolStatus("已清空输入。");
  });
  $("accountPoolList").addEventListener("click", handleAccountPoolAction);
  $("accountStatusFilter").addEventListener("change", renderAccountPool);
  $("accountSearch").addEventListener("input", () => {
    clearTimeout(accountSearchTimer);
    accountSearchTimer = setTimeout(renderAccountPool, 250);
  });
  $("dashboardRecent").addEventListener("click", handleTaskAction);
  $("historyList").addEventListener("click", handleTaskAction);
  $("clearHistory").addEventListener("click", () => {
    if (!readHistory().length) return;
    if (!window.confirm("确认清空本机任务记录？")) return;
    writeHistory([]);
    renderTaskViews();
    setStatus("本机任务记录已清空。");
  });
}

function initialize() {
  fillCountries();
  setupProxyRegionSearch("checkoutProxyRegion", "checkoutProxyRegionMenu", false);
  setupProxyRegionSearch("providerProxyRegion", "providerProxyRegionMenu", true);
  updateLockedCountry();
  updateCurrency();
  loadProxy();
  renderStepLog([]);
  renderTaskViews();
  renderMailPool();
  renderRegistrationJobs();
  renderAccountPool();
  bindEvents();
  bindShopNotice();
  setWorkflowStage(1);
  checkHealth();
  window.setInterval(checkHealth, 30000);
}

window.addEventListener("beforeunload", () => {
  if (currentQrObjectUrl) URL.revokeObjectURL(currentQrObjectUrl);
});

initialize();
