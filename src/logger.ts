import fs from "node:fs";
import path from "node:path";
import { LogEntry } from "./types";

function nowIso(): string {
  return new Date().toISOString();
}

export class Logger {
  private readonly logFilePath: string;
  private readonly entries: LogEntry[] = [];

  constructor(private readonly rootDir: string) {
    const dataDir = path.join(rootDir, "data");
    fs.mkdirSync(dataDir, { recursive: true });
    this.logFilePath = path.join(dataDir, "logs.jsonl");

    if (fs.existsSync(this.logFilePath)) {
      const lines = fs
        .readFileSync(this.logFilePath, "utf8")
        .split(/\r?\n/)
        .filter(Boolean)
        .slice(-200);

      for (const line of lines) {
        try {
          this.entries.push(JSON.parse(line) as LogEntry);
        } catch {
          continue;
        }
      }
    }
  }

  info(entry: Omit<LogEntry, "id" | "timestamp" | "level">): LogEntry {
    return this.push({
      ...entry,
      level: "info"
    });
  }

  error(entry: Omit<LogEntry, "id" | "timestamp" | "level">): LogEntry {
    return this.push({
      ...entry,
      level: "error"
    });
  }

  list(limit = 100): LogEntry[] {
    return [...this.entries].reverse().slice(0, limit);
  }

  clear(): void {
    this.entries.length = 0;
    if (fs.existsSync(this.logFilePath)) {
      fs.unlinkSync(this.logFilePath);
    }
  }

  getLogFilePath(): string {
    return this.logFilePath;
  }

  private push(entry: Omit<LogEntry, "id" | "timestamp">): LogEntry {
    const fullEntry: LogEntry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      timestamp: nowIso(),
      ...entry
    };

    this.entries.push(fullEntry);
    if (this.entries.length > 500) {
      this.entries.splice(0, this.entries.length - 500);
    }

    fs.appendFileSync(this.logFilePath, `${JSON.stringify(fullEntry)}\n`, "utf8");
    return fullEntry;
  }
}

