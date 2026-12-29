
import "server-only";

import type {
  ContentExtractor,
  ExtractRequest,
  ExtractResponse,
} from "./types";

const TAVILY_EXTRACT_URL = "https://api.tavily.com/extract";

interface TavilyExtractResult {
  url?: string;
  raw_content?: string;
  published_date?: string | null;
}

interface TavilyFailedResult {
  url?: string;
  error?: string;
}

interface TavilyExtractApiResponse {
  results?: TavilyExtractResult[];
  failed_results?: TavilyFailedResult[];
}

export const tavilyExtractor: ContentExtractor = {
  async extract(request: ExtractRequest): Promise<ExtractResponse> {
    const apiKey = process.env.TAVILY_API_KEY;

    if (!apiKey) {
      throw new Error("TAVILY_API_KEY não encontrada.");
    }

    if (!Array.isArray(request.urls) || request.urls.length === 0) {
      throw new Error("Informe pelo menos uma URL para extração.");
    }

    if (request.urls.length > 20) {
      throw new Error("O limite é de 20 URLs por solicitação.");
    }

    const uniqueUrls = [...new Set(request.urls)];

    for (const value of uniqueUrls) {
      try {
        const url = new URL(value);

        if (url.protocol !== "http:" && url.protocol !== "https:") {
          throw new Error();
        }
      } catch {
        throw new Error(`URL inválida: ${value}`);
      }
    }

    if (
      request.chunksPerSource !== undefined &&
      (!Number.isInteger(request.chunksPerSource) ||
        request.chunksPerSource < 1 ||
        request.chunksPerSource > 5)
    ) {
      throw new Error(
        "chunksPerSource deve ser um número inteiro entre 1 e 5."
      );
    }

    if (request.chunksPerSource !== undefined && !request.query?.trim()) {
      throw new Error(
        "chunksPerSource só pode ser utilizado quando uma consulta é informada."
      );
    }

    const body: Record<string, unknown> = {
      urls: uniqueUrls,
      extract_depth: request.extractDepth ?? "basic",
      format: "markdown",
      include_published_date: true,
    };

    if (request.query?.trim()) {
      body.query = request.query.trim();
    }

    if (request.chunksPerSource !== undefined) {
      body.chunks_per_source = request.chunksPerSource;
    }

    const response = await fetch(TAVILY_EXTRACT_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(body),
      cache: "no-store",
    });

    if (!response.ok) {
      throw new Error(
        `Erro na API Tavily Extract: HTTP ${response.status}.`
      );
    }

    const data =
      (await response.json()) as TavilyExtractApiResponse;

    const results = Array.isArray(data.results)
      ? data.results.map((item) => ({
          url: item.url ?? "",
          rawContent: item.raw_content ?? "",
          publishedDate: item.published_date ?? null,
        }))
      : [];

    const failedResults = Array.isArray(data.failed_results)
      ? data.failed_results.map((item) => ({
          url: item.url ?? "",
          error: item.error ?? "Falha na extração do conteúdo.",
        }))
      : [];

    return {
      provider: "tavily",
      results,
      failedResults,
    };
  },
};
