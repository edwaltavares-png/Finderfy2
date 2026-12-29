
import "server-only";

import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

const TIMEOUT_MS = 15_000;
const MAX_BYTES = 1_000_000;
const MAX_REDIRECTS = 5;
const MAX_LINKS = 200;

export type WebPageLink = {
  url: string;
  text: string;
};

export type WebPageDocument = {
  requestedUrl: string;
  finalUrl: string;
  status: number;
  contentType: string;
  title: string | null;
  description: string | null;
  canonicalUrl: string | null;
  text: string;
  links: WebPageLink[];
  fetchedAt: string;
};

function isPrivateIPv4(ip: string): boolean {
  const parts = ip.split(".").map(Number);

  if (
    parts.length !== 4 ||
    parts.some(
      (part) =>
        !Number.isInteger(part) ||
        part < 0 ||
        part > 255
    )
  ) {
    return true;
  }

  const [a, b, c] = parts;

  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    a >= 224 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 192 && b === 0 && c === 0) ||
    (a === 192 && b === 0 && c === 2) ||
    (a === 198 && (b === 18 || b === 19)) ||
    (a === 198 && b === 51 && c === 100) ||
    (a === 203 && b === 0 && c === 113)
  );
}

function isPublicIP(ip: string): boolean {
  const version = isIP(ip);

  if (version === 4) {
    return !isPrivateIPv4(ip);
  }

  if (version === 6) {
    const normalized = ip.toLowerCase();
    const firstGroup = parseInt(
      normalized.split(":")[0] || "0",
      16
    );

    // Aceita somente IPv6 global unicast (2000::/3).
    return (
      firstGroup >= 0x2000 &&
      firstGroup <= 0x3fff &&
      !normalized.startsWith("2001:db8:")
    );
  }

  return false;
}

async function validatePublicUrl(
  value: string
): Promise<URL> {
  let url: URL;

  try {
    url = new URL(value);
  } catch {
    throw new Error("URL inválida.");
  }

  if (!["http:", "https:"].includes(url.protocol)) {
    throw new Error(
      "Somente URLs HTTP e HTTPS são permitidas."
    );
  }

  if (url.username || url.password) {
    throw new Error(
      "URLs com credenciais não são permitidas."
    );
  }

  const hostname = url.hostname
    .replace(/^\[|\]$/g, "")
    .toLowerCase();

  if (
    !hostname ||
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal") ||
    hostname.endsWith(".test")
  ) {
    throw new Error("Endereço interno não permitido.");
  }

  if (isIP(hostname)) {
    if (!isPublicIP(hostname)) {
      throw new Error("Endereço IP não público.");
    }

    return url;
  }

  let addresses;

  try {
    addresses = await lookup(hostname, {
      all: true,
      verbatim: true,
    });
  } catch {
    throw new Error(
      "Não foi possível resolver o domínio."
    );
  }

  if (
    addresses.length === 0 ||
    addresses.some(
      (address) => !isPublicIP(address.address)
    )
  ) {
    throw new Error(
      "O domínio resolve para um endereço não permitido."
    );
  }

  return url;
}

function decodeEntities(value: string): string {
  return value.replace(
    /&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi,
    (match, entity: string) => {
      const key = entity.toLowerCase();

      if (key === "amp") return "&";
      if (key === "lt") return "<";
      if (key === "gt") return ">";
      if (key === "quot") return '"';
      if (key === "apos") return "'";
      if (key === "nbsp") return " ";

      try {
        const code = key.startsWith("#x")
          ? parseInt(key.slice(2), 16)
          : parseInt(key.slice(1), 10);

        if (
          !Number.isInteger(code) ||
          code < 0 ||
          code > 0x10ffff ||
          (code >= 0xd800 && code <= 0xdfff)
        ) {
          return match;
        }

        return String.fromCodePoint(code);
      } catch {
        return match;
      }
    }
  );
}

function cleanText(value: string): string {
  return decodeEntities(
    value
      .replace(
        /<script\b[^>]*>[\s\S]*?<\/script>/gi,
        " "
      )
      .replace(
        /<style\b[^>]*>[\s\S]*?<\/style>/gi,
        " "
      )
      .replace(
        /<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi,
        " "
      )
      .replace(
        /<svg\b[^>]*>[\s\S]*?<\/svg>/gi,
        " "
      )
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/<[^>]+>/g, " ")
  )
    .replace(/\s+/g, " ")
    .trim();
}

function getAttributeFromTag(
  tagHtml: string,
  attribute: string
): string | null {
  const escaped = attribute.replace(
    /[.*+?^${}()|[\]\\]/g,
    "\\$&"
  );

  const match = tagHtml.match(
    new RegExp(
      `\\b${escaped}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`,
      "i"
    )
  );

  if (!match) return null;

  return decodeEntities(
    match[1] ?? match[2] ?? match[3] ?? ""
  ).trim();
}

function extractMetadata(
  html: string,
  finalUrl: string
) {
  const titleMatch = html.match(
    /<title\b[^>]*>([\s\S]*?)<\/title>/i
  );

  const title = titleMatch
    ? cleanText(titleMatch[1])
    : null;

  const metaTags = html.match(
    /<meta\b[^>]*>/gi
  ) || [];

  let description: string | null = null;

  for (const tag of metaTags) {
    const name = getAttributeFromTag(tag, "name");

    if (name?.toLowerCase() === "description") {
      description =
        getAttributeFromTag(tag, "content") || null;
      break;
    }
  }

  const linkTags = html.match(
    /<link\b[^>]*>/gi
  ) || [];

  let canonicalUrl: string | null = null;

  for (const tag of linkTags) {
    const rel = getAttributeFromTag(tag, "rel");

    if (
      !rel?.toLowerCase().split(/\s+/).includes("canonical")
    ) {
      continue;
    }

    const href = getAttributeFromTag(tag, "href");

    if (!href) continue;

    try {
      const parsed = new URL(href, finalUrl);

      if (
        ["http:", "https:"].includes(parsed.protocol)
      ) {
        canonicalUrl = parsed.toString();
      }
    } catch {
      canonicalUrl = null;
    }

    break;
  }

  return {
    title: title || null,
    description,
    canonicalUrl,
  };
}

function extractLinks(
  html: string,
  baseUrl: string
): WebPageLink[] {
  const links: WebPageLink[] = [];
  const seen = new Set<string>();

  const pattern =
    /<a\b[^>]*href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))[^>]*>([\s\S]*?)<\/a>/gi;

  for (const match of html.matchAll(pattern)) {
    if (links.length >= MAX_LINKS) break;

    const href = decodeEntities(
      match[1] ?? match[2] ?? match[3] ?? ""
    ).trim();

    if (
      !href ||
      href.startsWith("#") ||
      /^(mailto:|tel:|javascript:|data:)/i.test(href)
    ) {
      continue;
    }

    try {
      const url = new URL(href, baseUrl);

      if (
        !["http:", "https:"].includes(url.protocol)
      ) {
        continue;
      }

      url.hash = "";

      const normalizedUrl = url.toString();

      if (seen.has(normalizedUrl)) continue;

      seen.add(normalizedUrl);

      links.push({
        url: normalizedUrl,
        text: cleanText(match[4]).slice(0, 300),
      });
    } catch {
      continue;
    }
  }

  return links;
}

async function readResponse(
  response: Response
): Promise<string> {
  const contentLength = Number(
    response.headers.get("content-length") || 0
  );

  if (
    Number.isFinite(contentLength) &&
    contentLength > MAX_BYTES
  ) {
    throw new Error(
      "Página excede o limite de tamanho."
    );
  }

  if (!response.body) {
    throw new Error("Resposta sem conteúdo.");
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();

      if (done) break;

      total += value.length;

      if (total > MAX_BYTES) {
        await reader.cancel();

        throw new Error(
          "Conteúdo excedeu o limite permitido."
        );
      }

      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const result = new Uint8Array(total);
  let offset = 0;

  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.length;
  }

  return new TextDecoder("utf-8").decode(result);
}

export async function readWebPage(
  inputUrl: string
): Promise<WebPageDocument> {
  const requestedUrl = inputUrl;
  let currentUrl = inputUrl;
  let response: Response | null = null;

  for (
    let attempt = 0;
    attempt <= MAX_REDIRECTS;
    attempt++
  ) {
    const validatedUrl =
      await validatePublicUrl(currentUrl);

    try {
      response = await fetch(validatedUrl, {
        method: "GET",
        redirect: "manual",
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: {
          "User-Agent":
            "FinderfyBot/1.0 (+public web research)",
          Accept:
            "text/html,application/xhtml+xml,text/plain;q=0.9",
          "Accept-Language": "en,pt;q=0.8",
        },
      });
    } catch (error) {
      if (
        error instanceof Error &&
        error.name === "TimeoutError"
      ) {
        throw new Error(
          "Tempo limite de leitura excedido."
        );
      }

      throw new Error(
        `Falha ao acessar a página: ${
          error instanceof Error
            ? error.message
            : "erro desconhecido"
        }`
      );
    }

    if (
      [301, 302, 303, 307, 308].includes(
        response.status
      )
    ) {
      const location =
        response.headers.get("location");

      if (!location || attempt === MAX_REDIRECTS) {
        throw new Error(
          "Redirecionamento inválido ou excessivo."
        );
      }

      currentUrl = new URL(
        location,
        validatedUrl
      ).toString();

      continue;
    }

    break;
  }

  if (!response || !response.ok) {
    throw new Error(
      `Página retornou HTTP ${
        response?.status ?? "sem resposta"
      }.`
    );
  }

  const contentType =
    response.headers.get("content-type") || "";

  if (
    !/text\/html|application\/xhtml\+xml|text\/plain/i.test(
      contentType
    )
  ) {
    throw new Error(
      `Tipo de conteúdo não suportado: ${
        contentType || "desconhecido"
      }.`
    );
  }

  const content = await readResponse(response);

  const finalUrl = response.url || currentUrl;

  const metadata = extractMetadata(
    content,
    finalUrl
  );

  const isHtml = /html|xhtml/i.test(contentType);

  const text = isHtml
    ? cleanText(content)
    : decodeEntities(content)
        .replace(/\s+/g, " ")
        .trim();

  return {
    requestedUrl,
    finalUrl,
    status: response.status,
    contentType,
    ...metadata,
    text,
    links: isHtml
      ? extractLinks(content, finalUrl)
      : [],
    fetchedAt: new Date().toISOString(),
  };
}
