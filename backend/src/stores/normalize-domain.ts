/**
 * Turns whatever the user typed into one clean store domain.
 *
 *   "allbirds.com"               -> "allbirds.com"
 *   "www.allbirds.com"           -> "allbirds.com"
 *   "https://www.allbirds.com/"  -> "allbirds.com"
 *   "HTTPS://AllBirds.com/shop"  -> "allbirds.com"
 *   ""  or  "not a domain"       -> null   (invalid input)
 *
 * Steps:
 *   1. Trim spaces.
 *   2. If there is no "http://" or "https://" at the start, add "https://".
 *      (new URL() needs it, otherwise it throws.)
 *   3. Use new URL(...).hostname to get only the host.
 *      (new URL() throws on invalid input: catch it and return null.)
 *   4. Make it lowercase and remove a leading "www.".
 *   5. A real domain has a dot ("allbirds.com"). If there is none, return null.
 */
export function normalizeDomain(input: string): string | null {
  // 1. Remove spaces at the start and end: "  allbirds.com " -> "allbirds.com"
  const text = input.trim();
  if (text === '') return null;

  // 2. new URL() only understands full addresses, so add "https://" if it's missing.
  //    /^https?:\/\//i  = starts with "http://" or "https://", any letter case.
  const withProtocol = /^https?:\/\//i.test(text) ? text : `https://${text}`;

  // 3. Let the built-in URL class do the hard work.
  //    It throws an error for invalid input ("https://not a domain"), so we catch it.
  let host: string;
  try {
    host = new URL(withProtocol).hostname; // "https://www.allbirds.com/shop" -> "www.allbirds.com"
  } catch {
    return null;
  }

  // 4. Lowercase (URL already does this, but we keep it explicit) and remove a leading "www."
  const domain = host.toLowerCase().replace(/^www\./, '');

  // 5. A real store domain has a dot: "allbirds.com" yes, "localhost" no.
  if (!domain.includes('.')) return null;

  return domain;
}
