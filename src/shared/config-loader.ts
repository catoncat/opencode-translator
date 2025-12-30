/**
 * Configuration loader
 * Loads translator configuration from file or environment
 */

import { readFile } from "fs/promises";
import { join } from "path";
import { homedir } from "os";
import {
  parseConfig,
  DEFAULT_CONFIG,
  type TranslatorConfig,
} from "../config/schema.js";

const CONFIG_FILENAME = "opencode-i18n.json";
const CONFIG_DIR = ".config/opencode";

/**
 * Gets the default config file path
 */
export function getConfigPath(): string {
  return join(homedir(), CONFIG_DIR, CONFIG_FILENAME);
}

/**
 * Loads configuration from the default location
 * Falls back to defaults if file doesn't exist
 */
export async function loadConfig(): Promise<TranslatorConfig> {
  const configPath = getConfigPath();

  try {
    const content = await readFile(configPath, "utf-8");
    const parsed = JSON.parse(content);
    return parseConfig(parsed);
  } catch (error) {
    // File doesn't exist or is invalid, use defaults
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      // Config file doesn't exist, this is fine
      return DEFAULT_CONFIG;
    }

    // Log parsing errors but continue with defaults
    console.warn(
      `[translator] Warning: Failed to parse config at ${configPath}:`,
      error instanceof Error ? error.message : error
    );
    return DEFAULT_CONFIG;
  }
}

/**
 * Creates a sample config file content
 */
export function createSampleConfig(): string {
  const sampleConfig = {
    $schema: "./schema.json",
    enabled: true,
    defaultLanguage: "zh-CN",
    translator: {
      model: "my-cpa/gemini-2.5-flash-preview-05-20",
      temperature: 0.3,
    },
    glossary: {
      ultrawork: "ultrawork",
      ulw: "ulw",
      Sisyphus: "Sisyphus",
      oracle: "oracle",
      librarian: "librarian",
      explore: "explore",
    },
    preservePatterns: [
      "```[\\s\\S]*?```",
      "`[^`]+`",
      "/[^\\s]+",
      "\\w+://[^\\s]+",
      "npm \\w+",
      "git \\w+",
    ],
  };

  return JSON.stringify(sampleConfig, null, 2);
}

// Cached config for performance
let cachedConfig: TranslatorConfig | null = null;

/**
 * Gets the configuration, caching it for subsequent calls
 */
export async function getConfig(): Promise<TranslatorConfig> {
  if (cachedConfig === null) {
    cachedConfig = await loadConfig();
  }
  return cachedConfig;
}

/**
 * Clears the cached configuration
 * Call this if the config file has changed
 */
export function clearConfigCache(): void {
  cachedConfig = null;
}
