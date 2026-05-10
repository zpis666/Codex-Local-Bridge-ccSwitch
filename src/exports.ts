import { AppConfig, ProviderName } from "./types";

interface ExportTarget {
  providerName: ProviderName;
  providerKey: string;
  providerLabel: string;
  modelId: string;
  baseUrl: string;
}

export interface CcSwitchExport {
  authJsonSnippet: string;
  configTomlSnippet: string;
}

function getExportTarget(config: AppConfig): ExportTarget {
  const providerName = config.activeProvider;
  const modelId = config.providers[providerName].defaultModel;
  const suffix = providerName === "deepseek" ? "DeepSeek" : "MiMo";

  return {
    providerName,
    providerKey: `localproxy-${providerName}`,
    providerLabel: `LocalProxy ${suffix}`,
    modelId,
    baseUrl: `http://127.0.0.1:${config.serverPort}/v1`
  };
}

export function buildCcSwitchExport(config: AppConfig): CcSwitchExport {
  const target = getExportTarget(config);

  return {
    authJsonSnippet: JSON.stringify({ OPENAI_API_KEY: "localproxy" }, null, 2),
    configTomlSnippet: [
      `model_provider = "${target.providerKey}"`,
      `model = "${target.modelId}"`,
      "",
      `[model_providers.${target.providerKey}]`,
      `name = "${target.providerLabel}"`,
      `base_url = "${target.baseUrl}"`,
      'wire_api = "responses"',
      "requires_openai_auth = true",
      "request_max_retries = 1"
    ].join("\n")
  };
}

export function buildCodexExportSnippet(config: AppConfig): string {
  const exported = buildCcSwitchExport(config);

  return [
    "# auth.json",
    exported.authJsonSnippet,
    "",
    "# config.toml",
    exported.configTomlSnippet
  ].join("\n");
}
