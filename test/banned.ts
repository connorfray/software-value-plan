/** Lists shared by the hygiene test and the model test. The hygiene test skips this file. */

/** U+2013 and U+2014. Public text uses plain punctuation. */
export const DASHES = ["–", "—"];

/** Words that never appear, in any case. */
export const BANNED_WORDS = ["paper", "headline", "spend cube", "kraljic", "typical savings"];

/** The only phrase allowed to hold the word "benchmark". */
export const BENCHMARK_PHRASE = "Price benchmark from your pricing data provider";

/** Browser calls that would write markup or reach the network. */
export const BANNED_APIS = [
  "innerHTML",
  "outerHTML",
  "insertAdjacentHTML",
  "document.write",
  "fetch",
  "XMLHttpRequest",
  "WebSocket",
  "EventSource",
  "sendBeacon",
];

/** Returns the first problem found in a piece of public text, or null. */
export function textProblem(text: string): string | null {
  for (const dash of DASHES) {
    if (text.includes(dash)) return `holds U+${dash.charCodeAt(0).toString(16).toUpperCase()}`;
  }
  const lower = text.toLowerCase();
  for (const word of BANNED_WORDS) {
    if (lower.includes(word)) return `holds the banned word "${word}"`;
  }
  const withoutPhrase = lower.split(BENCHMARK_PHRASE.toLowerCase()).join("");
  if (withoutPhrase.includes("benchmark")) return 'holds "benchmark" outside the price input label';
  if (/\bSAM\b/.test(text)) return 'holds "SAM" as a whole word';
  return null;
}
