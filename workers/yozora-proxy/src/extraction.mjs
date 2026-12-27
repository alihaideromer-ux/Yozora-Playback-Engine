/**
 * Shared extraction helpers for provider pages that embed JSON in HTML or
 * serialized framework payloads (including escaped Next.js Flight data).
 *
 * This module deliberately does not fetch pages or make provider assumptions.
 */

function locateValue(text, key, opening) {
  const escapedKey = String(key).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp('\\\\?"' + escapedKey + '\\\\?"\\s*:\\s*\\' + opening, "i");
  const match = pattern.exec(text);
  if (!match) return null;
  return { start: match.index + match[0].length - 1 };
}

function scanNormal(text, start, opening, closing) {
  let depth = 0, quoted = false, escaped = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (escaped) escaped = false;
      else if (ch === "\\\\") escaped = true;
      else if (ch === '"') quoted = false;
      continue;
    }
    if (ch === '"') quoted = true;
    else if (ch === opening) depth++;
    else if (ch === closing && --depth === 0) return text.slice(start, i + 1);
  }
  return "";
}

function scanEscapedObject(text, start) {
  let depth = 0, quoted = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (ch === "\\\\" && text[i + 1] === '"') {
      quoted = !quoted;
      i++;
      continue;
    }
    if (ch === '"') {
      quoted = !quoted;
      continue;
    }
    if (!quoted) {
      if (ch === "{") depth++;
      else if (ch === "}" && --depth === 0) return text.slice(start, i + 1);
    }
  }
  return "";
}

/**
 * Find a named JSON object/array in source text and parse either ordinary JSON
 * or a JSON value escaped as part of a serialized string.
 *
 * Returns a diagnostic object instead of throwing for absent/malformed data.
 */
export function extractEmbeddedJson(source, key, expectedType = "object") {
  const text = String(source || "");
  const opening = expectedType === "array" ? "[" : "{";
  const closing = expectedType === "array" ? "]" : "}";
  const location = locateValue(text, key, opening);
  if (!location) return { found: false, parsed: false, value: null, parseMode: "", parseError: "" };

  const start = location.start;
  let raw = expectedType === "object" ? scanEscapedObject(text, start) : "";
  if (!raw) raw = scanNormal(text, start, opening, closing);
  if (!raw) {
    return { found: true, parsed: false, value: null, parseMode: "", parseError: "Unterminated serialized " + expectedType };
  }

  const rawPreview = raw.slice(0, 1800);
  const normalized = raw
    .replace(/\\\\u0026/g, "&")
    .replace(/\\\\u003d/g, "=")
    .replace(/\\\\u002f/g, "/");

  try {
    const value = JSON.parse(normalized);
    const valid = expectedType === "array" ? Array.isArray(value) :
      Boolean(value && typeof value === "object" && !Array.isArray(value));
    if (valid) return { found: true, parsed: true, value, rawPreview, parseMode: "json", parseError: "" };
  } catch (_) {}

  try {
    const decoded = JSON.parse('"' + normalized.replace(/\\\\/g, "\\\\\\\\").replace(/"/g, '\\\\"') + '"');
    const value = JSON.parse(decoded);
    const valid = expectedType === "array" ? Array.isArray(value) :
      Boolean(value && typeof value === "object" && !Array.isArray(value));
    if (valid) return { found: true, parsed: true, value, rawPreview, parseMode: "escaped-json", parseError: "" };
    return { found: true, parsed: false, value: null, rawPreview, parseMode: "", parseError: "Embedded value is not a JSON " + expectedType };
  } catch (error) {
    return { found: true, parsed: false, value: null, rawPreview, parseMode: "", parseError: String(error?.message || error) };
  }
}
