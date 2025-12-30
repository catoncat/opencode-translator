/**
 * Language detection utilities
 * Detects whether text is primarily non-English (needs translation) or English
 */

export type Language = "non-english" | "en" | "unknown";

/**
 * Unicode ranges for various non-English scripts
 */
const NON_ENGLISH_PATTERNS = {
  // Chinese (CJK Unified Ideographs)
  chinese: /[\u4e00-\u9fff\u3400-\u4dbf\uf900-\ufaff]/g,
  // Japanese (Hiragana, Katakana)
  japanese: /[\u3040-\u309f\u30a0-\u30ff]/g,
  // Korean (Hangul)
  korean: /[\uac00-\ud7af\u1100-\u11ff]/g,
  // Cyrillic (Russian, Ukrainian, etc.)
  cyrillic: /[\u0400-\u04ff]/g,
  // Arabic
  arabic: /[\u0600-\u06ff]/g,
  // Hebrew
  hebrew: /[\u0590-\u05ff]/g,
  // Thai
  thai: /[\u0e00-\u0e7f]/g,
  // Vietnamese (Latin with diacritics - specific marks)
  vietnamese: /[\u1ea0-\u1ef9\u0300-\u0303\u0306\u0309\u0323]/g,
  // Greek
  greek: /[\u0370-\u03ff]/g,
  // Devanagari (Hindi, Sanskrit)
  devanagari: /[\u0900-\u097f]/g,
};

/**
 * Detects the primary language of the input text
 * @param text - The text to analyze
 * @returns The detected language code ("en" | "non-english" | "unknown")
 */
export function detectLanguage(text: unknown): Language {
  if (!text || typeof text !== "string" || text.trim().length === 0) {
    return "unknown";
  }

  // Remove code blocks and inline code first to avoid false positives
  const textWithoutCode = text
    .replace(/```[\s\S]*?```/g, "")
    .replace(/`[^`]+`/g, "")
    .trim();

  if (textWithoutCode.length === 0) {
    return "unknown";
  }

  // Count non-English characters across all patterns
  let nonEnglishCount = 0;
  for (const pattern of Object.values(NON_ENGLISH_PATTERNS)) {
    const matches = textWithoutCode.match(pattern);
    if (matches) {
      nonEnglishCount += matches.length;
    }
  }

  // Count total non-whitespace characters (excluding punctuation)
  const totalChars = textWithoutCode.replace(/[\s\p{P}]/gu, "").length;

  if (totalChars === 0) {
    return "unknown";
  }

  // If more than 10% of characters are non-English, consider it non-English
  const nonEnglishRatio = nonEnglishCount / totalChars;

  if (nonEnglishRatio > 0.1) {
    return "non-english";
  }

  return "en";
}

/**
 * Checks if the text contains any non-English characters
 * @param text - The text to check
 * @returns true if non-English characters are present
 */
export function containsNonEnglish(text: unknown): boolean {
  if (!text || typeof text !== "string") return false;
  for (const pattern of Object.values(NON_ENGLISH_PATTERNS)) {
    if (pattern.test(text)) {
      return true;
    }
  }
  return false;
}

/**
 * Checks if the text is primarily English
 * @param text - The text to check
 * @returns true if the text is primarily English
 */
export function isEnglish(text: unknown): boolean {
  return detectLanguage(text) === "en";
}

/**
 * Checks if the text is primarily non-English (needs translation)
 * @param text - The text to check
 * @returns true if the text is primarily non-English
 */
export function isNonEnglish(text: unknown): boolean {
  return detectLanguage(text) === "non-english";
}

/**
 * @deprecated Use isNonEnglish instead. Kept for backwards compatibility.
 */
export function isChinese(text: unknown): boolean {
  return isNonEnglish(text);
}
