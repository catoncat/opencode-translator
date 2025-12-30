/**
 * OpenCode Translator Plugin
 *
 * Provides automatic multi-language to English translation for seamless
 * communication between users and AI agents.
 */

import type { PluginInput } from "@opencode-ai/plugin";
import { getConfig } from "./shared/config-loader.js";
import { DEFAULT_CONFIG, type TranslatorConfig } from "./config/schema.js";
import {
  createTranslatorSystemPrompt,
  parseControlCommand,
  setTranslationEnabled,
  isTranslationEnabled,
  prepareInputForSisyphus,
} from "./agents/translator.js";
import { isNonEnglish } from "./shared/language-detector.js";

// Plugin-level config cache
let pluginConfig: TranslatorConfig = DEFAULT_CONFIG;

/**
 * OpenCode plugin definition
 */
export default async function translatorPlugin(ctx: PluginInput) {
  // Load configuration
  pluginConfig = await getConfig();

  console.log("[translator] Plugin loaded successfully");
  console.log(
    `[translator] Translation ${pluginConfig.enabled ? "enabled" : "disabled"} by default`
  );
  console.log(`[translator] Using model: ${pluginConfig.translator.model}`);

  return {
    // Configure OpenCode with our translator agent
    config: async (config: Record<string, unknown>) => {
      // Set translator as the default agent (wraps Sisyphus)
      config.default_agent = "translator";

      // Register the translator agent
      const existingAgents = (config.agent as Record<string, unknown>) || {};
      config.agent = {
        ...existingAgents,
        translator: {
          model: pluginConfig.translator.model,
          system: createTranslatorSystemPrompt(pluginConfig),
          tools: ["call_cpa_agent"],
          temperature: pluginConfig.translator.temperature,
        },
      };

      console.log("[translator] Configuration applied: translator set as default agent");
      return config;
    },

    // Message transform hook for translation
    "experimental.chat.messages.transform": async (
      input: {
        messages?: Array<{
          role?: string;
          info?: { role?: string; id?: string; sessionID?: string };
          parts?: Array<{ type?: string; text?: string }>;
        }>;
        sessionId?: string;
      },
      output: {
        messages?: Array<{
          role?: string;
          info?: { role?: string; id?: string; sessionID?: string };
          parts?: Array<{ type?: string; text?: string }>;
        }>;
      }
    ) => {
      // Defensive: ensure we have messages array
      const messages = output?.messages;
      if (!messages || !Array.isArray(messages) || messages.length === 0) return;

      const lastMessage = messages[messages.length - 1];
      if (!lastMessage) return;

      // Support both message.role and message.info.role formats
      const role = lastMessage.role ?? lastMessage.info?.role;
      if (role !== "user") return;

      // Find the text part
      const parts = lastMessage.parts;
      if (!parts || !Array.isArray(parts)) return;

      const textPart = parts.find(
        (p) => p?.type === "text" && typeof p?.text === "string"
      );
      if (!textPart || typeof textPart.text !== "string") return;

      const userInput = textPart.text;
      const sessionId = input?.sessionId ?? lastMessage.info?.sessionID ?? "default";

      // Check for control commands
      const command = parseControlCommand(userInput);
      if (command) {
        if (command.command === "off") {
          setTranslationEnabled(sessionId, false);
          textPart.text =
            "The user has disabled automatic translation. Acknowledge this briefly in Chinese: 已关闭自动翻译。";
          return;
        }
        if (command.command === "on") {
          setTranslationEnabled(sessionId, true);
          textPart.text =
            "The user has enabled automatic translation. Acknowledge this briefly in Chinese: 已开启自动翻译。";
          return;
        }
        if (command.command === "status") {
          const enabled = isTranslationEnabled(sessionId);
          textPart.text = `Report the translation status to the user in Chinese: 自动翻译状态：${enabled ? "开启" : "关闭"}`;
          return;
        }
      }

      // If translation is disabled, pass through to Sisyphus directly
      if (!isTranslationEnabled(sessionId)) {
        // Delegate directly without translation
        textPart.text = `[PASSTHROUGH - Translation disabled]
Delegate directly to Sisyphus without any translation:

call_cpa_agent(subagent_type="Sisyphus", prompt="${escapePrompt(userInput)}")

Return Sisyphus's response directly without modification.`;
        return;
      }

      // Detect language and prepare context
      if (isNonEnglish(userInput)) {
        // Prepare the text with placeholders for code blocks etc
        const context = prepareInputForSisyphus(
          userInput,
          pluginConfig,
          sessionId
        );

        // Inject translation instruction
        textPart.text = `[TRANSLATION CONTEXT]
The user wrote in a non-English language. Follow this workflow:

1. First, translate this text to English (preserve all __PRESERVE_N__ placeholders exactly as-is):
---
${context.translatedText}
---

2. After translating, call Sisyphus with the ENGLISH version:
   call_cpa_agent(subagent_type="Sisyphus", prompt="<your english translation>")

3. When Sisyphus responds, translate the response back to the user's original language before showing it to them.

4. IMPORTANT: Preserve all code blocks, file paths, URLs, and technical terms during translation.

Original input for reference:
${userInput}`;
      } else {
        // English input - delegate directly to Sisyphus
        textPart.text = `[PASSTHROUGH]
The user wrote in English. Delegate directly to Sisyphus without translation:

call_cpa_agent(subagent_type="Sisyphus", prompt="${escapePrompt(userInput)}")

Return Sisyphus's response directly without modification.`;
      }
    },
  };
}

/**
 * Escape special characters in prompt for JSON string embedding
 */
function escapePrompt(text: string): string {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/\n/g, "\\n")
    .replace(/\r/g, "\\r")
    .replace(/\t/g, "\\t");
}

// Export types and utilities for external use
export type { TranslatorConfig } from "./config/schema.js";
export { parseConfig, validateConfig } from "./config/schema.js";
export { loadConfig, getConfigPath } from "./shared/config-loader.js";
export { detectLanguage, isNonEnglish, isEnglish } from "./shared/language-detector.js";
export {
  extractPreservedContent,
  restorePreservedContent,
} from "./shared/content-filter.js";
