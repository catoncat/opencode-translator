/**
 * Content filtering utilities
 * Extracts and restores code blocks, file paths, commands, and technical terms
 */

export interface ExtractedContent {
  /** The text with placeholders */
  filteredText: string;
  /** Map of placeholder to original content */
  placeholders: Map<string, string>;
}

export interface ContentFilterConfig {
  /** Glossary terms to preserve */
  glossary: Record<string, string>;
  /** Additional regex patterns to preserve */
  preservePatterns?: string[];
}

const DEFAULT_PRESERVE_PATTERNS = [
  // Code blocks (fenced)
  /```[\s\S]*?```/g,
  // Inline code
  /`[^`]+`/g,
  // URLs
  /https?:\/\/[^\s)]+/g,
  // File paths (Unix style)
  /(?:^|\s)(\/[^\s]+)/g,
  // npm/yarn/pnpm commands
  /(?:npm|yarn|pnpm)\s+\w+(?:\s+[^\s]+)*/g,
  // git commands
  /git\s+\w+(?:\s+[^\s]+)*/g,
];

/**
 * Extracts preserved content from text, replacing with placeholders
 * @param text - The original text
 * @param config - Configuration for what to preserve
 * @returns The filtered text and placeholder map
 */
export function extractPreservedContent(
  text: string,
  config?: ContentFilterConfig
): ExtractedContent {
  const placeholders = new Map<string, string>();
  
  // Defensive: ensure text is a string
  if (!text || typeof text !== "string") {
    return { filteredText: text ?? "", placeholders };
  }
  
  let filteredText = text;
  let placeholderIndex = 0;

  const generatePlaceholder = (): string => {
    return `__PRESERVE_${placeholderIndex++}__`;
  };

  // Build patterns list
  const patterns = [...DEFAULT_PRESERVE_PATTERNS];

  // Add custom patterns from config (defensive check)
  if (config?.preservePatterns && Array.isArray(config.preservePatterns)) {
    for (const pattern of config.preservePatterns) {
      try {
        patterns.push(new RegExp(pattern, "g"));
      } catch {
        // Invalid regex, skip
      }
    }
  }

  // Extract patterns in order (code blocks first, then others)
  for (const pattern of patterns) {
    // Reset lastIndex for global regex
    pattern.lastIndex = 0;

    filteredText = filteredText.replace(pattern, (match) => {
      const placeholder = generatePlaceholder();
      placeholders.set(placeholder, match);
      return placeholder;
    });
  }

  // Extract glossary terms (case-insensitive word boundaries)
  const glossary = config?.glossary ?? {};
  for (const term of Object.keys(glossary)) {
    const termRegex = new RegExp(`\\b${escapeRegex(term)}\\b`, "gi");
    filteredText = filteredText.replace(termRegex, (match) => {
      const placeholder = generatePlaceholder();
      placeholders.set(placeholder, match);
      return placeholder;
    });
  }

  return { filteredText, placeholders };
}

/**
 * Restores preserved content from placeholders
 * @param text - The text with placeholders
 * @param placeholders - Map of placeholder to original content
 * @returns The restored text
 */
export function restorePreservedContent(
  text: string,
  placeholders?: Map<string, string>
): string {
  // Defensive: handle missing inputs
  if (!text || typeof text !== "string") {
    return text ?? "";
  }
  if (!placeholders || !(placeholders instanceof Map) || placeholders.size === 0) {
    return text;
  }

  let restoredText = text;

  // Sort placeholders by index (descending) to restore from end to start
  // This prevents issues with overlapping replacements
  const sortedPlaceholders = Array.from(placeholders.entries()).sort((a, b) => {
    const indexA = parseInt(a[0].match(/\d+/)?.[0] ?? "0");
    const indexB = parseInt(b[0].match(/\d+/)?.[0] ?? "0");
    return indexB - indexA;
  });

  for (const [placeholder, original] of sortedPlaceholders) {
    restoredText = restoredText.replace(placeholder, original);
  }

  return restoredText;
}

/**
 * Escapes special regex characters in a string
 */
function escapeRegex(string: string): string {
  return string.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Convenience function to process text for translation
 * Extracts preserved content, allowing only the text to be translated
 */
export function prepareForTranslation(
  text: string,
  config?: ContentFilterConfig
): ExtractedContent {
  return extractPreservedContent(text, config);
}

/**
 * Convenience function to restore translated text
 * Restores all preserved content after translation
 */
export function restoreAfterTranslation(
  translatedText: string,
  placeholders?: Map<string, string>
): string {
  return restorePreservedContent(translatedText, placeholders);
}
