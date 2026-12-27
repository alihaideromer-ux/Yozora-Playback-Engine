/**
 * Shared extraction helpers for JSON embedded in HTML and serialized framework
 * payloads. Provider adapters remain responsible for site-specific discovery.
 */
function locateValue(text, key, opening) {
  const escapedKey = String(key).replace(/[.*+?^\${}()|[\]\\]/g, "\\$&");
  const opener = opening === "[" ? "\\[" : "\\{";
  const pattern = new RegExp('\\\\?"' + escapedKey + '\\\\?"\\s*:\\s*' + opener, "i");
  const match = pattern.exec(text);
  return match ? { start: match.index + match[0].length - 1 } : null;
}
function scanBalanced(text, start, opening, closing) {
  let depth = 0, quoted = false, escaped = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') quoted = false;
      continue;
    }
    if (ch === '"') quoted = true;
    else if (ch === opening) depth++;
    else if (ch === closing) {
      depth--;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }
  return "";
}
function scanEscapedObject(text, start) {
  let depth = 0, quoted = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (ch === "\\" && text[i + 1] === '"') {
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
      else if (ch === "}") {
        depth--;
        if (depth === 0) return text.slice(start, i + 1);
      }
    }
  }
  return "";
}
function isExpectedType(value, expectedType) {
  return expectedType === "array" ? Array.isArray(value) :
    Boolean(value && typeof value === "object" && !Array.isArray(value));
}
export function extractEmbeddedJson(source, key, expectedType = "object") {
  if (expectedType !== "object" && expectedType !== "array") {
    throw new TypeError('expectedType must be "object" or "array"');
  }
  const text = String(source || "");
  const opening = expectedType === "array" ? "[" : "{";
  const closing = expectedType === "array" ? "]" : "}";
  const location = locateValue(text, key, opening);
  if (!location) return { found: false, parsed: false, value: null, parseMode: "", parseError: "" };
  const start = location.start;
  let raw = expectedType === "object" ? scanEscapedObject(text, start) : "";
  if (!raw) raw = scanBalanced(text, start, opening, closing);
  if (!raw) return { found: true, parsed: false, value: null, parseMode: "", parseError: "Unterminated serialized " + expectedType };
  const rawPreview = raw.slice(0, 1800);
  const normalized = raw.replace(/\\u0026/g, "&").replace(/\\u003d/g, "=").replace(/\\u002f/g, "/");
  try {
    const value = JSON.parse(normalized);
    if (isExpectedType(value, expectedType)) return { found: true, parsed: true, value, rawPreview, parseMode: "json", parseError: "" };
  } catch (_) {}
  try {
    const decoded = JSON.parse('"' + normalized.replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"');
    const value = JSON.parse(decoded);
    if (isExpectedType(value, expectedType)) return { found: true, parsed: true, value, rawPreview, parseMode: "escaped-json", parseError: "" };
    return { found: true, parsed: false, value: null, rawPreview, parseMode: "", parseError: "Embedded value is not a JSON " + expectedType };
  } catch (error) {
    return { found: true, parsed: false, value: null, rawPreview, parseMode: "", parseError: String(error?.message || error) };
  }
}
