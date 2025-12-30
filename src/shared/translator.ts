/**
 * Translation service
 * Handles text translation using OpenCode's model infrastructure
 */

import type { Language } from "./language-detector.js";

export interface TranslationConfig {
  /** The model to use for translation */
  model: string;
  /** Temperature for translation (lower = more deterministic) */
  temperature?: number;
}

export interface TranslationRequest {
  /** Text to translate */
  text: string;
  /** Source language */
  from: Language;
  /** Target language */
  to: Language;
}

export interface TranslationResult {
  /** Translated text */
  text: string;
  /** Whether translation was successful */
  success: boolean;
  /** Error message if failed */
  error?: string;
}

/**
 * Creates a translation prompt for the model
 */
export function createTranslationPrompt(request: TranslationRequest): string {
  const { text, from, to } = request;

  const fromLang = from === "zh-CN" ? "Chinese" : "English";
  const toLang = to === "zh-CN" ? "Chinese" : "English";

  return `Translate the following text from ${fromLang} to ${toLang}. 
Preserve all placeholders that look like __PRESERVE_N__ exactly as they are.
Preserve all formatting, line breaks, and structure.
Only output the translated text, nothing else.

Text to translate:
${text}`;
}

/**
 * Parses the translation response from the model
 */
export function parseTranslationResponse(response: string): string {
  // The model should return just the translated text
  // Trim any extra whitespace but preserve internal formatting
  return response.trim();
}

/**
 * Default translation configuration
 */
export const DEFAULT_TRANSLATION_CONFIG: TranslationConfig = {
  model: "my-cpa/gemini-2.5-flash-preview-05-20",
  temperature: 0.3,
};
