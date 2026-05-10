import express, { Request, Response } from "express";
import path from "node:path";
import { ConfigStore, createDefaultConfig } from "./config-store";
import { buildCcSwitchExport, buildCodexExportSnippet } from "./exports";
import { Logger } from "./logger";
import { getDesktopProviderFilePath } from "./provider-files";
import { getProviderAdapter } from "./providers";
import {
  buildResponsesJson,
  buildResponsesSseEvents
} from "./responses";
import {
  buildChatCompletionsJson,
  buildProbeResponse,
  chatCompletionsToResponsesRequest,
  isProbeRequest
} from "./protocol";
import {
  AppConfig,
  ChatCompletionsRequest,
  ProviderName,
  ResponsesRequest
} from "./types";

const rootDir = process.cwd();
const app = express();
const configStore = new ConfigStore(rootDir);
const logger = new Logger(rootDir);

app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(rootDir, "public")));

app.get("/healthz", (_request: Request, response: Response) => {
  const config = configStore.getConfig();
  response.json({
    ok: true,
    activeProvider: config.activeProvider,
    serverPort: config.serverPort,
    updatedAt: config.updatedAt
  });
});

app.get("/v1/models", async (_request: Request, response: Response) => {
  try {
    const config = configStore.getConfig();
    const adapter = getProviderAdapter(config.activeProvider);
    const models = await adapter.listModels(config);
    response.json({
      object: "list",
      data: models.map((modelId) => ({
        id: modelId,
        object: "model",
        owned_by: `localproxy:${config.activeProvider}`
      }))
    });
  } catch (error) {
    sendProxyError(response, error, "读取模型列表失败");
  }
});

app.post("/v1/responses", async (request: Request, response: Response) => {
  const body = (request.body || {}) as ResponsesRequest;
  const config = configStore.getConfig();
  const adapter = getProviderAdapter(config.activeProvider);

  try {
    const model = adapter.resolveModel(config, body.model);

    if (isProbeRequest(body)) {
      response.json(buildProbeResponse(model));
      return;
    }

    const result = await adapter.createResponse({
      config,
      request: body
    });

    logger.info({
      category: "request",
      title: "代理请求完成",
      message: `已使用 ${config.activeProvider} 完成一次对话请求。`,
      suggestion: "如果你在 Codex 里已经看到回复，说明代理链路已经打通。",
      meta: {
        model: result.model,
        stream: Boolean(body.stream)
      }
    });

    if (body.stream) {
      response.setHeader("Content-Type", "text/event-stream; charset=utf-8");
      response.setHeader("Cache-Control", "no-cache, no-transform");
      response.setHeader("Connection", "keep-alive");

      for (const eventChunk of buildResponsesSseEvents({
        model: result.model,
        outputText: result.outputText
      })) {
        response.write(eventChunk);
      }
      response.end();
      return;
    }

    response.json(
      buildResponsesJson({
        model: result.model,
        outputText: result.outputText
      })
    );
  } catch (error) {
    logger.error({
      category: "upstream",
      title: "代理请求失败",
      message: "上游模型没有成功返回结果。",
      suggestion: "先在管理页面点击“保存并测试”，确认 API Key 和模型名没有填错。",
      detail: error instanceof Error ? error.stack || error.message : String(error)
    });
    sendProxyError(response, error, "代理请求失败");
  }
});

app.post("/v1/chat/completions", async (request: Request, response: Response) => {
  const body = (request.body || {}) as ChatCompletionsRequest;
  const responsesRequest = chatCompletionsToResponsesRequest(body);
  const config = configStore.getConfig();
  const adapter = getProviderAdapter(config.activeProvider);

  try {
    const model = adapter.resolveModel(config, responsesRequest.model);

    if (isProbeRequest(responsesRequest)) {
      response.json(buildChatCompletionsJson({ model, outputText: "" }));
      return;
    }

    const result = await adapter.createResponse({
      config,
      request: responsesRequest
    });

    response.json(
      buildChatCompletionsJson({
        model: result.model,
        outputText: result.outputText
      })
    );
  } catch (error) {
    sendProxyError(response, error, "Chat Completions 请求失败");
  }
});

app.get("/admin/config", (_request: Request, response: Response) => {
  const config = configStore.getConfig();
  const paths = configStore.getPaths();

  response.json({
    config,
    paths: {
      dataDir: paths.dataDir,
      configPath: paths.configPath,
      backupPath: paths.backupPath,
      logPath: logger.getLogFilePath(),
      deepseekDesktopFile: getDesktopProviderFilePath("deepseek"),
      mimoDesktopFile: getDesktopProviderFilePath("mimo")
    },
    beginnerTips: [
      "先填 Key，再点保存并测试。",
      "DeepSeek 和 MiMo 切换后，重新复制导出片段给 ccSwitch。",
      "如果连接失败，先看日志页里的最近报错。"
    ]
  });
});

app.put("/admin/config", (request: Request, response: Response) => {
  try {
    const current = configStore.getConfig();
    const payload = request.body as Partial<AppConfig>;
    const nextConfig = mergeConfig(current, payload);
    const restartRequired = current.serverPort !== nextConfig.serverPort;
    const saved = configStore.save(nextConfig);

    logger.info({
      category: "config",
      title: "配置已保存",
      message: "你的本地代理配置已经更新。",
      suggestion: restartRequired
        ? "你修改了端口。请先重启程序，再继续测试。"
        : "建议下一步点击“保存并测试”，确认设置真的可用。"
    });

    response.json({
      ok: true,
      config: saved,
      restartRequired
    });
  } catch (error) {
    sendProxyError(response, error, "保存配置失败");
  }
});

app.post("/admin/config/reset", (request: Request, response: Response) => {
  const mode = String(request.body?.mode || "default");

  try {
    const config =
      mode === "backup" ? configStore.restoreBackup() : configStore.resetToDefault();

    response.json({
      ok: true,
      config
    });
  } catch (error) {
    sendProxyError(response, error, "恢复配置失败");
  }
});

app.post("/admin/config/clear", (_request: Request, response: Response) => {
  try {
    configStore.clearAll();
    logger.clear();
    response.json({
      ok: true,
      config: createDefaultConfig()
    });
  } catch (error) {
    sendProxyError(response, error, "清空配置失败");
  }
});

app.post("/admin/test-connection", async (_request: Request, response: Response) => {
  const config = configStore.getConfig();
  const adapter = getProviderAdapter(config.activeProvider);
  const result = await adapter.testConnection(config);

  if (result.ok) {
    logger.info({
      category: "system",
      title: result.title,
      message: result.message,
      suggestion: result.suggestion,
      meta: {
        provider: config.activeProvider,
        models: result.models || []
      }
    });
  } else {
    logger.error({
      category: result.category,
      title: result.title,
      message: result.message,
      suggestion: result.suggestion,
      meta: {
        provider: config.activeProvider
      }
    });
  }

  response.json(result);
});

app.get("/admin/logs", (request: Request, response: Response) => {
  const limit = Number(request.query.limit || 100);
  response.json({
    logs: logger.list(limit)
  });
});

app.post("/admin/logs/clear", (_request: Request, response: Response) => {
  logger.clear();
  response.json({ ok: true });
});

app.get("/admin/export/codex", (_request: Request, response: Response) => {
  const config = configStore.getConfig();
  response.json({
    title: "Codex 配置片段",
    snippet: buildCodexExportSnippet(config),
    tips: [
      "auth.json 和 config.toml 都可以从下面的导出结果复制。",
      "如果你使用 ccSwitch，优先使用 ccSwitch 双片段导出。"
    ]
  });
});

app.get("/admin/export/cc-switch", (_request: Request, response: Response) => {
  const config = configStore.getConfig();
  const exported = buildCcSwitchExport(config);

  response.json({
    title: "ccSwitch 配置",
    authJsonSnippet: exported.authJsonSnippet,
    configTomlSnippet: exported.configTomlSnippet
  });
});

app.get("/admin/uninstall", (_request: Request, response: Response) => {
  const paths = configStore.getPaths();
  response.json({
    title: "停止使用 / 卸载说明",
    steps: [
      "先关闭 LocalProxy。",
      `删除数据目录：${paths.dataDir}`,
      "如果你在 ccSwitch 里添加过自定义 Provider，也一并删除。"
    ]
  });
});

app.get("*", (_request: Request, response: Response) => {
  response.sendFile(path.join(rootDir, "public", "index.html"));
});

const initialConfig = configStore.getConfig();
app.listen(initialConfig.serverPort, "127.0.0.1", () => {
  const url = `http://127.0.0.1:${initialConfig.serverPort}`;
  logger.info({
    category: "system",
    title: "LocalProxy 已启动",
    message: `管理面板已启动：${url}`,
    suggestion: "打开页面，先保存并测试，再复制导出片段。"
  });

  console.log("");
  console.log("LocalProxy 已启动");
  console.log(`管理面板: ${url}`);
  console.log(`代理接口: ${url}/v1/responses`);
  console.log(`Chat 接口: ${url}/v1/chat/completions`);
  console.log("");
});

function mergeConfig(current: AppConfig, payload: Partial<AppConfig>): AppConfig {
  const activeProvider = sanitizeProvider(payload.activeProvider) || current.activeProvider;
  const nextDeepseek = {
    ...current.providers.deepseek,
    ...(payload.providers?.deepseek || {})
  };
  const nextMimo = {
    ...current.providers.mimo,
    ...(payload.providers?.mimo || {})
  };

  nextDeepseek.defaultModel = nextDeepseek.defaultModel || "deepseek-v4-flash";
  nextMimo.baseUrl = nextMimo.baseUrl || "https://token-plan-cn.xiaomimimo.com/v1";

  return {
    ...current,
    ...payload,
    serverPort: Number(payload.serverPort || current.serverPort),
    activeProvider,
    providers: {
      deepseek: nextDeepseek,
      mimo: nextMimo
    },
    updatedAt: new Date().toISOString()
  };
}

function sanitizeProvider(value: unknown): ProviderName | undefined {
  if (value === "deepseek" || value === "mimo") {
    return value;
  }
  return undefined;
}

function sendProxyError(response: Response, error: unknown, title: string): void {
  const message = error instanceof Error ? error.message : String(error);
  const status =
    typeof error === "object" && error && "status" in error
      ? Number((error as { status?: number }).status) || 500
      : 500;
  response.status(status).json({
    error: {
      title,
      message
    }
  });
}
