import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { readDesktopProviderFile } from "../src/provider-files";

function main(): void {
  const hostDir = "C:\\LocalProxyHostStaging";
  const homeDir = process.env.USERPROFILE || process.env.HOME;
  assert.ok(homeDir, "HOME or USERPROFILE must exist");

  const desktopDir = path.join(homeDir!, "Desktop");
  fs.mkdirSync(desktopDir, { recursive: true });

  const deepseekFixture = path.join(hostDir, "deepseek.txt");
  const mimoFixture = path.join(hostDir, "mimo.txt");
  const deepseekTarget = path.join(desktopDir, "deepseek.txt");
  const mimoTarget = path.join(desktopDir, "mimo.txt");

  assert.ok(fs.existsSync(deepseekFixture), "deepseek fixture missing");
  assert.ok(fs.existsSync(mimoFixture), "mimo fixture missing");

  fs.copyFileSync(deepseekFixture, deepseekTarget);
  fs.copyFileSync(mimoFixture, mimoTarget);

  const deepseek = readDesktopProviderFile("deepseek");
  const mimo = readDesktopProviderFile("mimo");

  assert.ok(deepseek, "deepseek file should be readable");
  assert.ok(mimo, "mimo file should be readable");

  assert.equal(deepseek!.values.defaultModel, "deepseek-v4-flash");
  assert.equal(deepseek!.values.apiKey, "sk-fbfeee2c759f49c39dec04dc75ff4f4a");
  assert.equal(deepseek!.values.baseUrl, "https://api.deepseek.com");

  assert.equal(mimo!.values.defaultModel, "mimo-v2.5");
  assert.equal(mimo!.values.apiKey, "tp-cjzqw9i8p515suczggdehagzek61yyrjjjydkyrr3rfp31j7");
  assert.equal(mimo!.values.baseUrl, "https://token-plan-cn.xiaomimimo.com/v1");

  console.log("provider file parsing verification passed");
}

main();
