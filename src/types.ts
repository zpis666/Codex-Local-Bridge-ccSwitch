export type ProviderName = "deepseek" | "mimo";

export interface ProviderConfig {
  apiKey: string;
  baseUrl: string;
  defaultModel: string;
  timeoutMs: number;
}

export interface AppConfig {
  serverPort: number;
  activeProvider: ProviderName;
  providers: Record<ProviderName, ProviderConfig>;
  ui: {
    language: "zh-CN";
  };
  updatedAt: string;
}

export interface LogEntry {
  id: string;
  level: "info" | "error";
  category:
    | "system"
    | "request"
    | "auth"
    | "network"
    | "timeout"
    | "model"
    | "rate_limit"
    | "upstream"
    | "config";
  title: string;
  message: string;
  suggestion?: string;
  detail?: string;
  timestamp: string;
  meta?: Record<string, unknown>;
}

export interface ConnectionTestResult {
  ok: boolean;
  category: LogEntry["category"];
  title: string;
  message: string;
  suggestion?: string;
  models?: string[];
}

export interface ProviderMetadata {
  name: ProviderName;
  displayName: string;
  documentationUrl: string;
}

export interface UpstreamChatMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
}

export type ProxyMessageRole =
  | "system"
  | "developer"
  | "user"
  | "assistant"
  | "tool"
  | string;

export interface ResponsesRequest {
  model?: string;
  input?: unknown;
  instructions?: string;
  stream?: boolean;
  max_output_tokens?: number;
  temperature?: number;
  tools?: unknown[];
  tool_choice?: unknown;
  previous_response_id?: string | null;
}

export interface ChatCompletionsMessage {
  role: ProxyMessageRole;
  content?: string | Array<{ type?: string; text?: string }>;
  tool_call_id?: string;
  name?: string;
}

export interface ChatCompletionsRequest {
  model?: string;
  messages?: ChatCompletionsMessage[];
  stream?: boolean;
  max_tokens?: number;
  temperature?: number;
}

export interface DesktopProviderFile {
  filePath: string;
  values: Partial<Pick<ProviderConfig, "apiKey" | "baseUrl" | "defaultModel">>;
}
