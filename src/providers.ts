import { AppConfig, ConnectionTestResult, ProviderMetadata, ProviderName, ResponsesRequest, UpstreamChatMessage } from "./types";
import { responsesInputToMessages } from "./responses";

const PROVIDER_METADATA: Record<ProviderName, ProviderMetadata> = {
  deepseek: {
    name: "deepseek",
    displayName: "DeepSeek",
    documentationUrl: "https://api-docs.deepseek.com/"
  },
  mimo: {
    name: "mimo",
    displayName: "MiMo",
    documentationUrl: "https://www.mimo-v2.com/zh/docs/quick-start/first-api-call"
  }
};

export interface ProviderAdapter {
  readonly metadata: ProviderMetadata;
  listModels(config: AppConfig): Promise<string[]>;
  createResponse(args: {
    config: AppConfig;
    request: ResponsesRequest;
  }): Promise<{ model: string; outputText: string }>;
  testConnection(config: AppConfig): Promise<ConnectionTestResult>;
  resolveModel(config: AppConfig, requestedModel?: string): string;
}

export class OpenAiCompatibleProvider implements ProviderAdapter {
  readonly metadata: ProviderMetadata;

  constructor(private readonly providerName: ProviderName) {
    this.metadata = PROVIDER_METADATA[providerName];
  }

  resolveModel(config: AppConfig, requestedModel?: string): string {
    const providerConfig = config.providers[this.providerName];

    if (!requestedModel || !requestedModel.trim()) {
      return providerConfig.defaultModel;
    }

    if (this.providerName === "deepseek") {
      return providerConfig.defaultModel;
    }

    return requestedModel.trim();
  }

  async listModels(config: AppConfig): Promise<string[]> {
    const providerConfig = config.providers[this.providerName];
    const knownModels = new Set<string>([
      providerConfig.defaultModel
    ]);

    if (!providerConfig.apiKey) {
      return Array.from(knownModels);
    }

    const response = await this.requestJson(
      `${stripTrailingSlash(providerConfig.baseUrl)}/models`,
      {
        method: "GET",
        headers: this.buildHeaders(providerConfig.apiKey)
      },
      providerConfig.timeoutMs
    );

    const data = response as { data?: Array<{ id?: string }> };
    for (const model of data.data || []) {
      if (model.id) {
        knownModels.add(model.id);
      }
    }

    return Array.from(knownModels);
  }

  async createResponse(args: {
    config: AppConfig;
    request: ResponsesRequest;
  }): Promise<{ model: string; outputText: string }> {
    const providerConfig = args.config.providers[this.providerName];
    const messages = responsesInputToMessages(args.request);
    const model = this.resolveModel(args.config, args.request.model);

    const body = {
      model,
      messages: messages.map((message: UpstreamChatMessage) => ({
        role: message.role,
        content: message.content
      })),
      temperature: args.request.temperature,
      max_tokens: args.request.max_output_tokens
    };

    const response = await this.requestJson(
      `${stripTrailingSlash(providerConfig.baseUrl)}/chat/completions`,
      {
        method: "POST",
        headers: this.buildHeaders(providerConfig.apiKey),
        body: JSON.stringify(body)
      },
      providerConfig.timeoutMs
    );

    const data = response as {
      model?: string;
      choices?: Array<{
        message?: { content?: string | Array<{ text?: string; type?: string }> };
      }>;
    };

    const rawContent = data.choices?.[0]?.message?.content;
    const outputText = normalizeAssistantText(rawContent);

    return {
      model: data.model || model,
      outputText
    };
  }

  async testConnection(config: AppConfig): Promise<ConnectionTestResult> {
    const providerConfig = config.providers[this.providerName];

    if (!providerConfig.apiKey) {
      return {
        ok: false,
        category: "auth",
        title: "还没有填写 API Key",
        message: `当前 ${this.metadata.displayName} 还没有配置 API Key。`,
        suggestion: "先在页面中填写 API Key，再点击“保存并测试”。"
      };
    }

    try {
      const models = await this.listModels(config);
      await this.createResponse({
        config,
        request: {
          model: providerConfig.defaultModel,
          input: "请只回复：连接成功。",
          max_output_tokens: 20,
          temperature: 0
        }
      });

      return {
        ok: true,
        category: "system",
        title: "连接成功",
        message: `${this.metadata.displayName} 已经可以正常访问。`,
        suggestion: "现在可以回到导出区域，把配置接入 Codex 或 cc-switch。",
        models
      };
    } catch (error) {
      return mapProviderError(error, this.metadata.displayName);
    }
  }

  private buildHeaders(apiKey: string): Record<string, string> {
    return {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`
    };
  }

  private async requestJson(
    url: string,
    init: RequestInit,
    timeoutMs: number
  ): Promise<unknown> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(url, {
        ...init,
        signal: controller.signal
      });

      const text = await response.text();
      const data = text ? tryParseJson(text) : {};

      if (!response.ok) {
        const error = new Error(
          typeof data === "object" && data && "error" in data
            ? JSON.stringify((data as { error: unknown }).error)
            : text || `HTTP ${response.status}`
        ) as Error & { status?: number };
        error.status = response.status;
        throw error;
      }

      return data;
    } finally {
      clearTimeout(timeoutId);
    }
  }
}

export function getProviderAdapter(name: ProviderName): ProviderAdapter {
  return new OpenAiCompatibleProvider(name);
}

function stripTrailingSlash(value: string): string {
  return value.replace(/\/+$/, "");
}

function tryParseJson(value: string): unknown {
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

function normalizeAssistantText(
  content: string | Array<{ text?: string; type?: string }> | undefined
): string {
  if (typeof content === "string") {
    return content;
  }

  if (Array.isArray(content)) {
    return content.map((part) => part.text || "").join("");
  }

  return "";
}

function mapProviderError(error: unknown, providerDisplayName: string): ConnectionTestResult {
  const status = typeof error === "object" && error && "status" in error ? Number((error as { status?: number }).status) : undefined;
  const message = error instanceof Error ? error.message : String(error);

  if (status === 401 || status === 403) {
    return {
      ok: false,
      category: "auth",
      title: "API Key 无效或权限不足",
      message: `${providerDisplayName} 返回了认证错误。`,
      suggestion: "确认 API Key 是否复制完整，以及账号是否已开通对应模型权限。"
    };
  }

  if (status === 404) {
    return {
      ok: false,
      category: "model",
      title: "地址或模型配置不对",
      message: `${providerDisplayName} 返回了 404。`,
      suggestion: "先检查 Base URL 是否正确，再检查默认模型名称是否存在。"
    };
  }

  if (status === 429) {
    return {
      ok: false,
      category: "rate_limit",
      title: "请求过快或余额不足",
      message: `${providerDisplayName} 返回了限流或额度错误。`,
      suggestion: "稍后重试，或检查账户余额、套餐和速率限制。"
    };
  }

  if (status && status >= 500) {
    return {
      ok: false,
      category: "upstream",
      title: "上游服务暂时不可用",
      message: `${providerDisplayName} 当前返回了服务器错误。`,
      suggestion: "这通常不是你的配置问题。可以稍后重试，或查看官方状态页。"
    };
  }

  if (message.includes("AbortError")) {
    return {
      ok: false,
      category: "timeout",
      title: "连接超时",
      message: `等待 ${providerDisplayName} 响应超时。`,
      suggestion: "检查网络是否可访问外网，或适当增大超时时间。"
    };
  }

  return {
    ok: false,
    category: "network",
    title: "连接失败",
    message: `${providerDisplayName} 请求没有成功完成。`,
    suggestion: "优先检查网络、Base URL 和代理软件设置。",
    models: [],
  };
}
