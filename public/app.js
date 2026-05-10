const state = {
  config: null,
  paths: null,
  exports: {
    authJsonSnippet: "",
    configTomlSnippet: ""
  }
};

function $(id) {
  return document.getElementById(id);
}

async function jsonFetch(url, options = {}) {
  const response = await fetch(url, {
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {})
    },
    ...options
  });

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    const message =
      data?.error?.message ||
      data?.message ||
      `请求失败（${response.status}）`;
    throw new Error(message);
  }

  return data;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function showResult(message, level = "") {
  const box = $("result-box");
  box.textContent = message;
  box.className = `result-box ${level}`.trim();
}

function showCopyState(button, success) {
  const original = button.dataset.originalLabel || button.textContent;
  button.dataset.originalLabel = original;
  button.textContent = success ? "复制成功" : "复制失败，请手动复制";
  button.classList.remove("copy-success", "copy-error");
  button.classList.add(success ? "copy-success" : "copy-error");

  window.clearTimeout(button._copyTimer);
  button._copyTimer = window.setTimeout(() => {
    button.textContent = original;
    button.classList.remove("copy-success", "copy-error");
  }, 2200);
}

function normalizeProviderEntries(providers) {
  return Object.entries(providers || {}).filter(([, value]) => value && typeof value === "object");
}

function getActiveProviderConfig(config = state.config) {
  const providerName = config?.activeProvider;
  const providers = config?.providers || {};
  return providers[providerName] || {};
}

function renderProviderOptions(config) {
  const select = $("activeProvider");
  const entries = normalizeProviderEntries(config?.providers);
  select.innerHTML = entries
    .map(([name]) => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`)
    .join("");

  if (config?.activeProvider && providersHasKey(config.providers, config.activeProvider)) {
    select.value = config.activeProvider;
  } else if (entries[0]) {
    select.value = entries[0][0];
  }
}

function providersHasKey(providers, key) {
  return Object.prototype.hasOwnProperty.call(providers || {}, key);
}

function fillForm(config) {
  state.config = config;
  renderProviderOptions(config);

  const activeProvider = $("activeProvider").value || config.activeProvider;
  if (!providersHasKey(config.providers, activeProvider)) {
    return;
  }

  const providerConfig = config.providers[activeProvider] || {};
  $("serverPort").value = config.serverPort ?? "";
  $("baseUrl").value = providerConfig.baseUrl || "";
  $("apiKey").value = providerConfig.apiKey || "";
  $("defaultModel").value = providerConfig.defaultModel || "";

  $("provider-text").textContent = activeProvider || "-";
  $("port-text").textContent = config.serverPort ?? "-";
}

function collectForm() {
  const next = structuredClone(state.config || {});
  const provider = $("activeProvider").value;
  next.activeProvider = provider;
  next.serverPort = Number($("serverPort").value || next.serverPort || 0);
  next.providers = next.providers || {};
  next.providers[provider] = {
    ...(next.providers[provider] || {}),
    apiKey: $("apiKey").value.trim(),
    baseUrl: $("baseUrl").value.trim(),
    defaultModel: $("defaultModel").value.trim()
  };
  return next;
}

function renderTips(beginnerTips) {
  const tips = Array.isArray(beginnerTips) ? beginnerTips : [];
  $("tips").innerHTML = tips.length
    ? tips.map((tip) => `<p>${escapeHtml(tip)}</p>`).join("")
    : '<p class="muted">暂无新手提示。</p>';
}

function renderLogs(logs) {
  const list = Array.isArray(logs) ? logs : [];
  $("logs").innerHTML = list.length
    ? list
        .map((log) => {
          const level = escapeHtml(log?.level || "info");
          const title = escapeHtml(log?.title || level.toUpperCase());
          const message = escapeHtml(log?.message || "无详情");
          const suggestion = log?.suggestion
            ? `<p class="log-suggestion">建议：${escapeHtml(log.suggestion)}</p>`
            : "";
          const detail = log?.detail
            ? `<details><summary>查看详情</summary><pre>${escapeHtml(log.detail)}</pre></details>`
            : "";
          const timestamp = log?.timestamp
            ? new Date(log.timestamp).toLocaleString("zh-CN")
            : "时间未知";

          return `
            <article class="log-item ${level}">
              <div class="log-head">
                <strong>${title}</strong>
                <span>${escapeHtml(timestamp)}</span>
              </div>
              <p>${message}</p>
              ${suggestion}
              ${detail}
            </article>
          `;
        })
        .join("")
    : '<p class="empty-state">当前还没有日志。</p>';
}

function renderExportSnippets(data = {}) {
  const authSnippet = data.authJsonSnippet || "";
  const configSnippet = data.configTomlSnippet || "";
  state.exports = {
    authJsonSnippet: authSnippet,
    configTomlSnippet: configSnippet
  };

  $("auth-snippet").textContent = authSnippet || "暂无 auth.json 导出内容。";
  $("config-snippet").textContent = configSnippet || "暂无 config.toml 导出内容。";
}

async function refreshHealth() {
  try {
    const data = await jsonFetch("/healthz");
    $("health-text").textContent = data?.ok ? "运行中" : "异常";
  } catch {
    $("health-text").textContent = "未知";
  }
}

async function refreshExports() {
  try {
    const data = await jsonFetch("/admin/export/cc-switch");
    if (data?.authJsonSnippet || data?.configTomlSnippet) {
      renderExportSnippets(data);
      return;
    }
  } catch {
    // 优先接口失败时再走兼容逻辑
  }

  try {
    const fallback = await jsonFetch("/admin/export/codex");
    const singleText =
      fallback?.snippet || fallback?.text || fallback?.content || "";
    renderExportSnippets({
      authJsonSnippet: singleText,
      configTomlSnippet: ""
    });
  } catch {
    renderExportSnippets({});
  }
}

async function refreshLogs() {
  const data = await jsonFetch("/admin/logs");
  renderLogs(data?.logs);
}

async function loadConfig() {
  const data = await jsonFetch("/admin/config");
  state.paths = data?.paths || null;
  fillForm(data?.config || { providers: {} });
  renderTips(data?.beginnerTips);
  await Promise.all([refreshHealth(), refreshExports(), refreshLogs()]);
}

async function saveConfig() {
  const nextConfig = collectForm();
  const data = await jsonFetch("/admin/config", {
    method: "PUT",
    body: JSON.stringify(nextConfig)
  });
  fillForm(data?.config || nextConfig);
  await refreshExports();
  return data;
}

async function testConnection() {
  const result = await jsonFetch("/admin/test-connection", {
    method: "POST",
    body: JSON.stringify({})
  });

  const title = result?.title ? `${result.title}：` : "";
  const message = result?.message || (result?.ok ? "连接成功。" : "连接失败。");
  const suggestion = result?.suggestion ? ` ${result.suggestion}` : "";
  showResult(`${title}${message}${suggestion}`, result?.ok ? "success" : "error");
  await refreshLogs();
}

async function saveAndTest() {
  const saved = await saveConfig();
  if (saved?.restartRequired) {
    showResult("配置已保存，但端口已变更。请重启服务后再测试。", "error");
    return;
  }
  await testConnection();
}

async function clearLogs() {
  await jsonFetch("/admin/logs/clear", {
    method: "POST",
    body: JSON.stringify({})
  });
  await refreshLogs();
  showResult("日志已清空。", "success");
}

async function handleCopy(button) {
  const targetId = button.dataset.target;
  const text = $(targetId)?.textContent || "";
  try {
    await navigator.clipboard.writeText(text);
    showCopyState(button, true);
    showResult("复制成功。", "success");
  } catch {
    showCopyState(button, false);
    showResult("复制失败，请手动复制。", "error");
  }
}

function switchView(viewName) {
  document.querySelectorAll(".nav-link").forEach((button) => {
    button.classList.toggle("active", button.dataset.view === viewName);
  });
  document.querySelectorAll(".view").forEach((view) => {
    view.classList.toggle("active", view.id === `view-${viewName}`);
  });
}

function handleProviderChange() {
  const current = structuredClone(state.config || {});
  current.activeProvider = $("activeProvider").value;
  fillForm(current);
}

window.addEventListener("DOMContentLoaded", async () => {
  try {
    await loadConfig();
    showResult("配置已加载。", "success");
  } catch (error) {
    showResult(error.message || "加载配置失败。", "error");
  }

  document.querySelectorAll(".nav-link").forEach((button) => {
    button.addEventListener("click", () => switchView(button.dataset.view));
  });

  $("activeProvider").addEventListener("change", handleProviderChange);

  $("config-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    try {
      const saved = await saveConfig();
      showResult(
        saved?.restartRequired
          ? "配置已保存，但端口已变更。请重启服务后继续使用。"
          : "配置已保存。",
        saved?.restartRequired ? "error" : "success"
      );
      await refreshLogs();
    } catch (error) {
      showResult(error.message || "保存配置失败。", "error");
    }
  });

  $("test-btn").addEventListener("click", async () => {
    try {
      await testConnection();
    } catch (error) {
      showResult(error.message || "测试失败。", "error");
    }
  });

  $("save-test-btn").addEventListener("click", async () => {
    try {
      await saveAndTest();
    } catch (error) {
      showResult(error.message || "保存并测试失败。", "error");
    }
  });

  $("refresh-logs").addEventListener("click", async () => {
    try {
      await refreshLogs();
      showResult("日志已刷新。", "success");
    } catch (error) {
      showResult(error.message || "刷新日志失败。", "error");
    }
  });

  $("clear-logs").addEventListener("click", async () => {
    try {
      await clearLogs();
    } catch (error) {
      showResult(error.message || "清空日志失败。", "error");
    }
  });

  document.querySelectorAll(".copy-btn").forEach((button) => {
    button.addEventListener("click", () => handleCopy(button));
  });
});
