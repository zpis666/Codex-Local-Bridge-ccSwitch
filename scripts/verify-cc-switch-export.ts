import assert from "node:assert/strict";
import { createDefaultConfig } from "../src/config-store";
import { buildCcSwitchExport } from "../src/exports";

function main(): void {
  const config = createDefaultConfig();
  config.activeProvider = "deepseek";
  config.providers.deepseek.defaultModel = "deepseek-v4-flash";

  const exported = buildCcSwitchExport(config);

  assert.equal(
    exported.authJsonSnippet,
    JSON.stringify({ OPENAI_API_KEY: "localproxy" }, null, 2)
  );
  assert.match(exported.configTomlSnippet, /model_provider = "localproxy-deepseek"/);
  assert.match(exported.configTomlSnippet, /model = "deepseek-v4-flash"/);
  assert.match(exported.configTomlSnippet, /wire_api = "responses"/);
  assert.match(exported.configTomlSnippet, /requires_openai_auth = true/);
  assert.doesNotMatch(exported.configTomlSnippet, /localproxy-default/);
  assert.doesNotMatch(exported.configTomlSnippet, /modelAliases/);
  assert.doesNotMatch(exported.configTomlSnippet, /apiKey/i);

  console.log("cc-switch export verification passed");
}

main();
