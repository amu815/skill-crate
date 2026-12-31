import { createHash } from 'node:crypto';

const TOKEN_CHUNK_RE =
  /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\uac00-\ud7af]|[A-Za-z]+(?:'[A-Za-z]+)?|[0-9]+|[^\sA-Za-z0-9\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\uac00-\ud7af]+|\n/g;

/**
 * Calibrated zero-dependency BPE token estimator aligned with modern
 * coding-agent tokenizers (cl100k_base / o200k_base) across Markdown,
 * YAML frontmatter, shell commands, and source snippets.
 */
export function estimateTokens(text: string): number {
  if (!text) {
    return 0;
  }
  const normalized = text.replace(/\r\n/g, '\n');
  if (normalized.trim().length === 0) {
    return 0;
  }

  const matches = normalized.match(TOKEN_CHUNK_RE);
  if (!matches) {
    return 0;
  }

  let total = 0;
  for (const chunk of matches) {
    if (chunk === '\n') {
      total += 0.35;
      continue;
    }

    const firstCode = chunk.codePointAt(0) ?? 0;
    // CJK / Hangul ideographs average ~1.35 BPE tokens per character
    if (firstCode >= 0x3040) {
      total += 1.35;
      continue;
    }

    const firstChar = chunk.charAt(0);
    // Alphabetic words
    if ((firstChar >= 'A' && firstChar <= 'Z') || (firstChar >= 'a' && firstChar <= 'z')) {
      const len = chunk.length;
      if (len <= 4) {
        total += 1;
      } else if (len <= 9) {
        total += 1.15;
      } else {
        total += Math.ceil(len / 4.5);
      }
      continue;
    }

    // Numeric runs: BPE groups up to 3 digits per token
    if (firstChar >= '0' && firstChar <= '9') {
      total += Math.ceil(chunk.length / 3);
      continue;
    }

    // Punctuation / Markdown markers / operators
    if (chunk === '---' || chunk === '```' || chunk === '~~~' || chunk.length === 1) {
      total += 0.85;
    } else if (/^#{2,6}$/.test(chunk)) {
      total += 1;
    } else {
      total += Math.ceil(chunk.length / 2.2);
    }
  }

  return Math.max(1, Math.round(total));
}

/**
 * Computes lowercase hexadecimal SHA-256 digest of UTF-8 text or raw bytes.
 */
export function sha256Hex(input: string | Buffer): string {
  return createHash('sha256').update(input).digest('hex');
}
