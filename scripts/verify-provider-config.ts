import assert from "node:assert/strict";
import { createDefaultConfig } from "../src/config-store";
import { getProviderAdapter } from "../src/providers";

async function captureHeaders(providerName: "deepseek" | "mimo"): Promise<Headers> {
  const config = createDefaultConfig();
  config.providers[providerName].apiKey = "test-key-do-not-use";

  let capturedHeaders: Headers | undefined;
  const originalFetch = globalThis.fetch;

  globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    capturedHeaders = new Headers(init?.headers);
    return new Response(JSON.stringify({ data: [] }), {
      status: 200,
      headers: { "Content-Type": "application/json" }
    });
  }) as typeof fetch;

  try {
    await getProviderAdapter(providerName).listModels(config);
  } finally {
    globalThis.fetch = originalFetch;
  }

  assert.ok(capturedHeaders, `${providerName} should make a request`);
  return capturedHeaders;
}

async function main(): Promise<void> {
  const config = createDefaultConfig();

  assert.equal(config.providers.deepseek.defaultModel, "deepseek-v4-flash");
  assert.equal(config.providers.mimo.baseUrl, "https://token-plan-cn.xiaomimimo.com/v1");
  assert.ok(!("modelAliases" in config.providers.deepseek), "deepseek should not keep modelAliases");
  assert.ok(!("modelAliases" in config.providers.mimo), "mimo should not keep modelAliases");

  const deepseekHeaders = await captureHeaders("deepseek");
  assert.equal(deepseekHeaders.get("authorization"), "Bearer test-key-do-not-use");
  assert.equal(deepseekHeaders.get("api-key"), null);

  const mimoHeaders = await captureHeaders("mimo");
  assert.equal(mimoHeaders.get("authorization"), "Bearer test-key-do-not-use");
  assert.equal(mimoHeaders.get("api-key"), null);

  console.log("provider config verification passed");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
