import fs from "node:fs";
import path from "node:path";
import { AppConfig } from "./types";
import { readDesktopProviderFile } from "./provider-files";

const DEFAULT_PORT = 15721;
const DEFAULT_DEEPSEEK_URL = "https://api.deepseek.com/v1";
const DEFAULT_DEEPSEEK_MODEL = "deepseek-v4-flash";
const DEFAULT_MIMO_URL = "https://token-plan-cn.xiaomimimo.com/v1";
const DEFAULT_MIMO_MODEL = "mimo-v2.5-pro";

function nowIso(): string {
  return new Date().toISOString();
}

export function createDefaultConfig(): AppConfig {
  const deepseekFile = readDesktopProviderFile("deepseek");
  const mimoFile = readDesktopProviderFile("mimo");

  return {
    serverPort: DEFAULT_PORT,
    activeProvider: "deepseek",
    providers: {
      deepseek: {
        apiKey: deepseekFile?.values.apiKey || "",
        baseUrl: deepseekFile?.values.baseUrl || DEFAULT_DEEPSEEK_URL,
        defaultModel: deepseekFile?.values.defaultModel || DEFAULT_DEEPSEEK_MODEL,
        timeoutMs: 45000
      },
      mimo: {
        apiKey: mimoFile?.values.apiKey || "",
        baseUrl: mimoFile?.values.baseUrl || DEFAULT_MIMO_URL,
        defaultModel: mimoFile?.values.defaultModel || DEFAULT_MIMO_MODEL,
        timeoutMs: 45000
      }
    },
    ui: {
      language: "zh-CN"
    },
    updatedAt: nowIso()
  };
}

export class ConfigStore {
  private readonly dataDir: string;
  private readonly configPath: string;
  private readonly backupPath: string;
  private config: AppConfig;

  constructor(private readonly rootDir: string) {
    this.dataDir = path.join(rootDir, "data");
    this.configPath = path.join(this.dataDir, "config.json");
    this.backupPath = path.join(this.dataDir, "config.backup.json");
    this.ensureDataDir();
    this.config = this.load();
  }

  getConfig(): AppConfig {
    return structuredClone(this.config);
  }

  getPaths(): { dataDir: string; configPath: string; backupPath: string } {
    return {
      dataDir: this.dataDir,
      configPath: this.configPath,
      backupPath: this.backupPath
    };
  }

  save(nextConfig: AppConfig): AppConfig {
    this.writeBackup();
    this.config = {
      ...nextConfig,
      updatedAt: nowIso()
    };
    fs.writeFileSync(this.configPath, JSON.stringify(this.config, null, 2), "utf8");
    return this.getConfig();
  }

  restoreBackup(): AppConfig {
    if (!fs.existsSync(this.backupPath)) {
      throw new Error("没有找到可恢复的备份配置。");
    }

    const raw = fs.readFileSync(this.backupPath, "utf8");
    const backup = this.normalize(JSON.parse(raw) as AppConfig);
    this.config = {
      ...backup,
      updatedAt: nowIso()
    };
    fs.writeFileSync(this.configPath, JSON.stringify(this.config, null, 2), "utf8");
    return this.getConfig();
  }

  resetToDefault(): AppConfig {
    this.writeBackup();
    this.config = createDefaultConfig();
    fs.writeFileSync(this.configPath, JSON.stringify(this.config, null, 2), "utf8");
    return this.getConfig();
  }

  clearAll(): void {
    if (fs.existsSync(this.configPath)) {
      fs.unlinkSync(this.configPath);
    }
    if (fs.existsSync(this.backupPath)) {
      fs.unlinkSync(this.backupPath);
    }
    this.config = createDefaultConfig();
  }

  private ensureDataDir(): void {
    fs.mkdirSync(this.dataDir, { recursive: true });
  }

  private load(): AppConfig {
    if (!fs.existsSync(this.configPath)) {
      const config = createDefaultConfig();
      fs.writeFileSync(this.configPath, JSON.stringify(config, null, 2), "utf8");
      return config;
    }

    const raw = fs.readFileSync(this.configPath, "utf8");
    return this.normalize(JSON.parse(raw) as AppConfig);
  }

  private normalize(input: AppConfig): AppConfig {
    const defaults = createDefaultConfig();
    return {
      ...defaults,
      ...input,
      providers: {
        deepseek: {
          ...defaults.providers.deepseek,
          ...input.providers?.deepseek,
          defaultModel:
            input.providers?.deepseek?.defaultModel ||
            defaults.providers.deepseek.defaultModel,
          baseUrl:
            input.providers?.deepseek?.baseUrl ||
            defaults.providers.deepseek.baseUrl
        },
        mimo: {
          ...defaults.providers.mimo,
          ...input.providers?.mimo,
          baseUrl:
            input.providers?.mimo?.baseUrl ||
            defaults.providers.mimo.baseUrl,
          defaultModel:
            input.providers?.mimo?.defaultModel ||
            defaults.providers.mimo.defaultModel
        }
      },
      ui: defaults.ui,
      updatedAt: input.updatedAt || nowIso()
    };
  }

  private writeBackup(): void {
    if (!fs.existsSync(this.configPath)) {
      return;
    }
    fs.copyFileSync(this.configPath, this.backupPath);
  }
}
