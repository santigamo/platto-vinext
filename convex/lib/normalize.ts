const WHITESPACE = /\s+/g;
const NON_SLUG = /[^a-z0-9]+/g;
const EDGE_DASHES = /^-+|-+$/g;
const MULTI_DASH = /-+/g;

export function normalizeText(value: string): string {
  return value.trim().replace(WHITESPACE, " ").toLowerCase();
}

export function toSlug(value: string): string {
  return normalizeText(value)
    .normalize("NFKD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/['’]/g, "")
    .replace(NON_SLUG, "-")
    .replace(EDGE_DASHES, "")
    .replace(MULTI_DASH, "-");
}
