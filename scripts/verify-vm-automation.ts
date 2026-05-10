import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

function main(): void {
  const root = process.cwd();
  const smoke = fs.readFileSync(
    path.join(root, "launchers", "windows", "win-smoke-test.bat"),
    "utf8"
  );
  const vmAutomation = fs.readFileSync(
    path.join(root, "scripts", "vm-automation.ps1"),
    "utf8"
  );

  assert.match(smoke, /\/admin\/export\/cc-switch/);
  assert.match(smoke, /authJsonSnippet/);
  assert.match(smoke, /configTomlSnippet/);
  assert.match(smoke, /\/v1\/responses/);
  assert.match(smoke, /\/v1\/chat\/completions/);
  assert.match(smoke, /Always answer briefly/);
  assert.match(smoke, /hello/);
  assert.doesNotMatch(smoke, /model"\s*:\s*"localproxy-default"/);

  assert.match(vmAutomation, /\/admin\/export\/cc-switch/);
  assert.match(vmAutomation, /authJsonSnippet/);
  assert.match(vmAutomation, /configTomlSnippet/);
  assert.match(vmAutomation, /\/v1\/responses/);
  assert.match(vmAutomation, /\/v1\/chat\/completions/);
  assert.match(vmAutomation, /automation-responses-live.json/);
  assert.match(vmAutomation, /Always answer briefly/);
  assert.match(vmAutomation, /hello/);
  assert.match(vmAutomation, /listProcessesInGuest/);
  assert.match(vmAutomation, /running\|installed/);

  console.log("vm automation verification passed");
}

main();
