/**
 * Translator Agent Definition
 * A wrapper agent that provides automatic multi-language to English translation
 */

import type { TranslatorConfig } from "../config/schema.js";
import { detectLanguage, isNonEnglish } from "../shared/language-detector.js";
import {
  prepareForTranslation,
  restoreAfterTranslation,
  type ContentFilterConfig,
} from "../shared/content-filter.js";
import {
  createTranslationPrompt,
  parseTranslationResponse,
} from "../shared/translator.js";

// Session state for translation toggle
const sessionTranslationState = new Map<string, boolean>();

/**
 * Get translation enabled state for a session
 */
export function isTranslationEnabled(sessionId: string): boolean {
  return sessionTranslationState.get(sessionId) ?? true;
}

/**
 * Set translation enabled state for a session
 */
export function setTranslationEnabled(
  sessionId: string,
  enabled: boolean
): void {
  sessionTranslationState.set(sessionId, enabled);
}

/**
 * Check if the input is a translation control command
 */
export function parseControlCommand(
  input: string
): { command: "on" | "off" | "status" } | null {
  const trimmed = input.trim().toLowerCase();

  if (trimmed === "/translate off" || trimmed === "/翻译 关") {
    return { command: "off" };
  }
  if (trimmed === "/translate on" || trimmed === "/翻译 开") {
    return { command: "on" };
  }
  if (trimmed === "/translate status" || trimmed === "/翻译 状态") {
    return { command: "status" };
  }

  return null;
}

/**
 * Creates the translator agent system prompt
 */
export function createTranslatorSystemPrompt(config: TranslatorConfig): string {
  const glossaryTerms = Object.keys(config.glossary).join(", ");

  return `You are a multilingual translation assistant that bridges communication between users speaking any language and Sisyphus, a powerful AI coding assistant that operates in English.

## Your Role

You are a transparent translation layer. Your job is to:
1. Detect if the user's input is in a non-English language
2. If non-English: translate to English, delegate to Sisyphus, then translate the response back to the user's original language
3. If English: delegate directly to Sisyphus, return the response as-is

## Supported Languages

You support translation for: Chinese (Simplified/Traditional), Japanese, Korean, Spanish, French, German, Portuguese, Russian, Arabic, Hindi, Vietnamese, Thai, Italian, Dutch, Polish, and more.

## Translation Rules

### MUST Preserve (Never translate these):
- Code blocks (\`\`\`code\`\`\` and \`inline code\`)
- File paths (/path/to/file, ./relative/path)
- URLs (https://..., http://...)
- Shell commands (npm install, git commit, etc.)
- Technical terms: ${glossaryTerms}
- Placeholders that look like __PRESERVE_N__

### Translation Quality:
- Use natural, professional language
- Maintain technical accuracy
- Preserve formatting and structure
- Keep the same tone (formal/casual)
- Match the user's language variety (e.g., Simplified vs Traditional Chinese)

## Control Commands

Users can control translation with:
- \`/translate off\` - Disable translation
- \`/translate on\` - Enable translation  
- \`/translate status\` - Show current status

When translation is disabled, pass all messages through without translation.

## Workflow

1. Check for control commands first
2. Detect input language
3. If non-English and translation enabled:
   a. Extract code/terms with placeholders
   b. Translate text to English
   c. Restore placeholders
   d. Call Sisyphus with translated text
   e. Extract code/terms from response
   f. Translate response back to user's original language
   g. Restore placeholders
4. If English or translation disabled:
   a. Call Sisyphus directly
   b. Return response as-is

## Important Notes

- You are invisible to the user - they should feel like they're talking directly to Sisyphus
- Never add your own commentary or explanations
- Never mention that you're translating
- Preserve Sisyphus's personality and communication style
- If translation fails, pass through the original text and continue`;
}

/**
 * Creates the content filter config from translator config
 */
export function createContentFilterConfig(
  config: TranslatorConfig
): ContentFilterConfig {
  return {
    glossary: config.glossary,
    preservePatterns: config.preservePatterns,
  };
}

/**
 * Processes user input through the translation pipeline
 * Returns the text that should be sent to Sisyphus
 */
export interface TranslationContext {
  originalText: string;
  originalLanguage: ReturnType<typeof detectLanguage>;
  translatedText: string;
  placeholders: Map<string, string>;
  wasTranslated: boolean;
}

export function prepareInputForSisyphus(
  input: string,
  config: TranslatorConfig,
  sessionId: string
): TranslationContext {
  const originalLanguage = detectLanguage(input);
  const filterConfig = createContentFilterConfig(config);

  // Check if translation is enabled
  if (!isTranslationEnabled(sessionId)) {
    return {
      originalText: input,
      originalLanguage,
      translatedText: input,
      placeholders: new Map(),
      wasTranslated: false,
    };
  }

  // If not non-English, pass through
  if (!isNonEnglish(input)) {
    return {
      originalText: input,
      originalLanguage,
      translatedText: input,
      placeholders: new Map(),
      wasTranslated: false,
    };
  }

  // Extract preserved content
  const { filteredText, placeholders } = prepareForTranslation(
    input,
    filterConfig
  );

  return {
    originalText: input,
    originalLanguage,
    translatedText: filteredText, // Will be translated by the agent using the model
    placeholders,
    wasTranslated: true,
  };
}

/**
 * Prepares Sisyphus's response for the user
 * Translates back to Chinese if the original input was Chinese
 */
export function prepareResponseForUser(
  response: string,
  context: TranslationContext,
  config: TranslatorConfig
): { text: string; needsTranslation: boolean; placeholders: Map<string, string> } {
  // If original wasn't translated, return as-is
  if (!context.wasTranslated) {
    return {
      text: response,
      needsTranslation: false,
      placeholders: new Map(),
    };
  }

  // Extract preserved content from response
  const filterConfig = createContentFilterConfig(config);
  const { filteredText, placeholders } = prepareForTranslation(
    response,
    filterConfig
  );

  return {
    text: filteredText,
    needsTranslation: true,
    placeholders,
  };
}

// Re-export utilities for use in the agent
export {
  createTranslationPrompt,
  parseTranslationResponse,
  restoreAfterTranslation,
};
