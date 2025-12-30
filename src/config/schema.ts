/**
 * Configuration schema for the translator plugin
 */

import { z } from "zod";

/**
 * Zod schema for translator configuration
 */
export const TranslatorConfigSchema = z.object({
  /** Whether translation is enabled by default */
  enabled: z.boolean().default(true),

  /** 
   * User's preferred language for responses
   * The plugin will translate AI responses to this language
   */
  userLanguage: z
    .enum([
      "zh-CN",  // Chinese (Simplified)
      "zh-TW",  // Chinese (Traditional)
      "ja",     // Japanese
      "ko",     // Korean
      "es",     // Spanish
      "fr",     // French
      "de",     // German
      "pt",     // Portuguese
      "ru",     // Russian
      "ar",     // Arabic
      "hi",     // Hindi
      "vi",     // Vietnamese
      "th",     // Thai
      "it",     // Italian
      "nl",     // Dutch
      "pl",     // Polish
      "auto",   // Auto-detect from input
    ])
    .default("auto"),

  /** Translation model configuration */
  translator: z
    .object({
      /** Model ID for translation */
      model: z.string().default("my-cpa/gemini-2.5-flash-preview-05-20"),
      /** Temperature for translation (lower = more deterministic) */
      temperature: z.number().min(0).max(2).default(0.3),
    })
    .default({}),

  /** Glossary of terms to preserve during translation */
  glossary: z
    .record(z.string(), z.string())
    .default({
      ultrawork: "ultrawork",
      ulw: "ulw",
      search: "search",
      analyze: "analyze",
      Sisyphus: "Sisyphus",
      oracle: "oracle",
      librarian: "librarian",
      explore: "explore",
      authentication: "authentication",
      JWT: "JWT",
      API: "API",
      React: "React",
      TypeScript: "TypeScript",
      JavaScript: "JavaScript",
      Node: "Node",
      npm: "npm",
      git: "git",
      GitHub: "GitHub",
      VSCode: "VSCode",
      OpenCode: "OpenCode",
    }),

  /** Regex patterns to preserve during translation */
  preservePatterns: z
    .array(z.string())
    .default([
      "```[\\s\\S]*?```",
      "`[^`]+`",
      "/[^\\s]+",
      "\\w+://[^\\s]+",
      "npm \\w+",
      "git \\w+",
    ]),
});

/**
 * TypeScript type for translator configuration
 */
export type TranslatorConfig = z.infer<typeof TranslatorConfigSchema>;

/**
 * Default configuration
 */
export const DEFAULT_CONFIG: TranslatorConfig = TranslatorConfigSchema.parse({});

/**
 * Validates and parses a configuration object
 */
export function parseConfig(config: unknown): TranslatorConfig {
  return TranslatorConfigSchema.parse(config);
}

/**
 * Validates a configuration object and returns errors if invalid
 */
export function validateConfig(
  config: unknown
): { success: true; data: TranslatorConfig } | { success: false; errors: z.ZodError } {
  const result = TranslatorConfigSchema.safeParse(config);
  if (result.success) {
    return { success: true, data: result.data };
  }
  return { success: false, errors: result.error };
}
