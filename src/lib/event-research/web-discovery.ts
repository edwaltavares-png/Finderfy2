import "server-only";

import {
  readWebPage,
  type WebPageDocument,
} from "./web-reader";

const DEFAULT_MAX_PAGES = 30;
const DEFAULT_MAX_DEPTH = 2;

const RELEVANCE_TERMS = [
  "event",
  "events",
  "conference",
  "summit",
  "webinar",
  "workshop",
  "masterclass",
  "launch",
  "speaker",
  "speakers",
  "coach",
  "producer",
  "eventos",
  "conferencia",
  "conferência",
  "palestra",
  "palestras",
  "workshop",
  "lançamento",
  "lancamento",
  "produtor",
  "produtora",
];

export type DiscoveredPage = {
  url: string;
  title: string | null;
  depth: number;
  relevance: number;
};

export type WebDiscoveryResult = {
  seedUrls: string[];
  pages: WebPageDocument[];
  relevantPages: DiscoveredPage[];
  pagesAttempted: number;
  pagesWithErrors: number;
  errors: Array<{ url: string; message: string }>;
  completedAt: string;
};

type QueueItem = {
  url: string;
  depth: number;
};

type DiscoveryOptions = {
  maxPages?: number;
  maxDepth?: number;
};

function normalizeUrl(value: string): string | null {
  try {
    const url = new URL(value);

    if (!["http:", "https:"].includes(url.protocol)) {
      return null;
    }

    url.hash = "";
    return url.toString();
  } catch {
    return null;
  }
}

function getRelevance(
  page: WebPageDocument
): number {
  const content = [
    page.title || "",
    page.description || "",
    page.finalUrl,
    page.text.slice(0, 30_000),
  ]
    .join(" ")
    .toLowerCase();

  let score = 0;

  for (const term of RELEVANCE_TERMS) {
    if (content.includes(term)) {
      score += 1;
    }
  }

  if (/\/(events?|eventos|summit|conference|webinar)\b/i.test(page.finalUrl)) {
    score += 3;
  }

  if (page.title && RELEVANCE_TERMS.some((term) =>
    page.title!.toLowerCase().includes(term)
  )) {
    score += 2;
  }

  return score;
}

function isAllowedByRobots(
  robotsText: string,
  path: string
): boolean {
  const lines = robotsText.split(/\r?\n/);
  let appliesToAll = false;
  let hasUserAgent = false;
  let rules: Array<{ type: string; value: string }> = [];

  for (const rawLine of lines) {
    const line = rawLine.split("#")[0].trim();
    if (!line) continue;

    const separator = line.indexOf(":");
    if (separator < 0) continue;

    const key = line.slice(0, separator).trim().toLowerCase();
    const value = line.slice(separator + 1).trim();

    if (key === "user-agent") {
      if (hasUserAgent && rules.length > 0) break;

      hasUserAgent = true;
      appliesToAll = value === "*";
      rules = [];
      continue;
    }

    if (
      hasUserAgent &&
      appliesToAll &&
      (key === "disallow" || key === "allow") &&
      value
    ) {
      rules.push({ type: key, value });
    }
  }

  const matchingRules = rules
    .filter((rule) => path.startsWith(rule.value))
    .sort((a, b) => b.value.length - a.value.length);

  if (matchingRules.length === 0) return true;

  return matchingRules[0].type === "allow";
}

async function canCrawlUrl(
  url: string,
  robotsCache: Map<string, string | null>
): Promise<boolean> {
  const parsed = new URL(url);
  const origin = parsed.origin;

  if (!robotsCache.has(origin)) {
    try {
      const robots = await readWebPage(
        new URL("/robots.txt", origin).toString()
      );

      robotsCache.set(origin, robots.text);
    } catch {
      // Sem confirmação de robots.txt, não percorremos o domínio.
      robotsCache.set(origin, null);
    }
  }

  const robotsText = robotsCache.get(origin);

  if (robotsText === null || robotsText === undefined) {
    return false;
  }

  return isAllowedByRobots(
    robotsText,
    parsed.pathname
  );
}

export async function discoverRelevantPages(
  inputUrls: string[],
  options: DiscoveryOptions = {}
): Promise<WebDiscoveryResult> {
  const maxPages = Math.min(
    Math.max(options.maxPages ?? DEFAULT_MAX_PAGES, 1),
    100
  );

  const maxDepth = Math.min(
    Math.max(options.maxDepth ?? DEFAULT_MAX_DEPTH, 0),
    4
  );

  const seedUrls = Array.from(
    new Set(
      inputUrls
        .map(normalizeUrl)
        .filter((url): url is string => Boolean(url))
    )
  );

  const queue: QueueItem[] = seedUrls.map((url) => ({
    url,
    depth: 0,
  }));

  const visited = new Set<string>();
  const robotsCache = new Map<string, string | null>();
  const pages: WebPageDocument[] = [];
  const errors: WebDiscoveryResult["errors"] = [];

  while (queue.length > 0 && pages.length < maxPages) {
    const current = queue.shift()!;

    const normalized = normalizeUrl(current.url);

    if (!normalized || visited.has(normalized)) {
      continue;
    }

    visited.add(normalized);

    if (!(await canCrawlUrl(normalized, robotsCache))) {
      continue;
    }

    let page: WebPageDocument;

    try {
      page = await readWebPage(normalized);
      pages.push(page);
    } catch (error) {
      errors.push({
        url: normalized,
        message:
          error instanceof Error
            ? error.message
            : "Erro desconhecido.",
      });

      continue;
    }

    if (current.depth >= maxDepth) {
      continue;
    }

    const currentOrigin = new URL(page.finalUrl).origin;

    for (const link of page.links) {
      const linkUrl = normalizeUrl(link.url);

      if (!linkUrl || visited.has(linkUrl)) {
        continue;
      }

      // A descoberta permanece dentro do domínio inicial.
      if (new URL(linkUrl).origin !== currentOrigin) {
        continue;
      }

      if (queue.length + pages.length >= maxPages * 3) {
        break;
      }

      queue.push({
        url: linkUrl,
        depth: current.depth + 1,
      });
    }
  }

  const relevantPages = pages
    .map((page) => ({
      url: page.finalUrl,
      title: page.title,
      depth: 0,
      relevance: getRelevance(page),
    }))
    .filter((page) => page.relevance > 0)
    .sort((a, b) => b.relevance - a.relevance);

  return {
    seedUrls,
    pages,
    relevantPages,
    pagesAttempted: visited.size,
    pagesWithErrors: errors.length,
    errors,
    completedAt: new Date().toISOString(),
  };
}