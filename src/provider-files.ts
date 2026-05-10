import fs from "node:fs";
import path from "node:path";
import { DesktopProviderFile, ProviderName } from "./types";

const DESKTOP_FILENAMES: Record<ProviderName, string> = {
  deepseek: "deepseek.txt",
  mimo: "mimo.txt"
};

const KEY_FIELDS = ["key", "api_key", "apikey", "token"];
const MODEL_FIELDS = ["model", "modle"];
const URL_FIELDS = ["url", "base_url", "baseurl"];

function getDesktopDir(): string | null {
  const home = process.env.USERPROFILE || process.env.HOME;
  if (!home) {
    return null;
  }
  return path.join(home, "Desktop");
}

function normalizeKey(raw: string): string {
  return raw.trim().toLowerCase().replace(/[\s-]+/g, "_");
}

function parseKeyValueText(raw: string): Record<string, string> {
  const values: Record<string, string> = {};

  for (const originalLine of raw.split(/\r?\n/)) {
    const line = originalLine.trim();
    if (!line || line.startsWith("#")) {
      continue;
    }

    const separatorIndex = line.search(/[:=\uFF1A]/);
    if (separatorIndex <= 0) {
      continue;
    }

    const key = normalizeKey(line.slice(0, separatorIndex));
    const value = line.slice(separatorIndex + 1).trim();
    if (key && value) {
      values[key] = value;
    }
  }

  return values;
}

function pickField(parsed: Record<string, string>, candidates: string[]): string {
  for (const field of candidates) {
    const value = parsed[field];
    if (value) {
      return value;
    }
  }
  return "";
}

export function getDesktopProviderFilePath(provider: ProviderName): string {
  const desktopDir = getDesktopDir();
  if (!desktopDir) {
    return DESKTOP_FILENAMES[provider];
  }
  return path.join(desktopDir, DESKTOP_FILENAMES[provider]);
}

export function readDesktopProviderFile(provider: ProviderName): DesktopProviderFile | null {
  const filePath = getDesktopProviderFilePath(provider);
  if (!fs.existsSync(filePath)) {
    return null;
  }

  const parsed = parseKeyValueText(fs.readFileSync(filePath, "utf8"));
  return {
    filePath,
    values: {
      apiKey: pickField(parsed, KEY_FIELDS),
      baseUrl: pickField(parsed, URL_FIELDS),
      defaultModel: pickField(parsed, MODEL_FIELDS)
    }
  };
}
