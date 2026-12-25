import { splitNamespace } from "@/lib/wiki-namespaces";

export const sections = new Map([
  ["/", "Kart"], ["/wiki", "Wiki"], ["/oversikt", "Oversikt"],
  ["/sok", "Søk"], ["/bilder", "Bilder"], ["/siste-endringer", "Siste endringer"], ["/om", "Om"],
]);

export const sources = new Map([
  ["chatgpt.com", "ChatGPT"], ["chat.openai.com", "ChatGPT"], ["claude.ai", "Claude"],
  ["perplexity.ai", "Perplexity"], ["gemini.google.com", "Gemini"], ["copilot.microsoft.com", "Copilot"],
  ["google.com", "Google"], ["google.no", "Google"], ["bing.com", "Bing"],
  ["facebook.com", "Facebook"], ["instagram.com", "Instagram"], ["duckduckgo.com", "DuckDuckGo"],
]);

export function referral(url: string) {
  if (!URL.canParse(url)) return;
  const host = new URL(url).hostname;
  return [...sources.keys()].find(domain => host === domain || host.endsWith("." + domain));
}

export function publicPath(path: string) {
  if (sections.has(path) && path !== "/wiki") return path;
  if (!/^\/wiki\/[^/]+$/.test(path)) return;
  try {
    const slug = decodeURIComponent(path.slice(6));
    if (!splitNamespace(slug) && !/[?#\x00-\x1f]/.test(slug)) return "/wiki/" + slug;
  } catch {
    return;
  }
}
