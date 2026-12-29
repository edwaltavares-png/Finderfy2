
import type {
  ContentExtractor,
  ExtractRequest,
  ExtractResponse,
} from "../search-providers/types";

const TAVILY_EXTRACT_URL = "https://api.tavily.com/extract";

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

    for (const url of request.urls) {
      try {
        const parsedUrl = new URL(url);

        if (
          parsedUrl.protocol !== "http:" &&
          parsedUrl.protocol !== "https:"
        ) {
          throw new Error();
        }
      } catch {
        throw new Error(`URL inválida: ${url}`);
      }
    }

    if (
      request.chunksPerSource !== undefined &&
      (!Number.isInteger(request.chunksPerSource) ||
        request.chunksPerSource < 1 ||
        request.chunksPerSource > 5)
    ) {
      throw new Error("chunksPerSource deve estar entre 1 e 5.");
    }

    if (
      request.chunksPerSource !== undefined &&
      !request.query?.trim()
    ) {
      throw new Error(
        "Informe uma consulta para utilizar chunksPerSource."
      );
    }

    const body: Record<string, unknown> = {
      urls: request.urls,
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

    const data = await response.json();

    const results = Array.isArray(data.results)
      ? data.results.map(
          (item: {
            url?: string;
            raw_content?: string;
            published_date?: string | null;
          }) => ({
            url: item.url ?? "",
            rawContent: item.raw_content ?? "",
            publishedDate: item.published_date ?? null,
          })
        )
      : [];

    const failedResults = Array.isArray(data.failed_results)
      ? data.failed_results.map(
          (item: {
            url?: string;
            error?: string;
          }) => ({
            url: item.url ?? "",
            error: item.error ?? "Falha na extração.",
          })
        )
      : [];

    return {
      provider: "tavily",
      results,
      failedResults,
    };
  },
};
