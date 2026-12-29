
import "server-only";

import type {
  SearchProvider,
  SearchRequest,
  SearchResponse,
} from "./types";

const TAVILY_API_URL = "https://api.tavily.com/search";

export const tavilyProvider: SearchProvider = {
  async search(request: SearchRequest): Promise<SearchResponse> {
    const apiKey = process.env.TAVILY_API_KEY;

    if (!apiKey) {
      throw new Error("TAVILY_API_KEY não encontrada.");
    }

    const query = request.query?.trim();

    if (!query) {
      throw new Error("A consulta de pesquisa não pode estar vazia.");
    }

    const response = await fetch(TAVILY_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        query,
        search_depth: request.searchDepth ?? "basic",
        max_results: request.maxResults ?? 10,
      }),
      cache: "no-store",
    });

    if (!response.ok) {
      throw new Error(
        `Erro na API Tavily: HTTP ${response.status}.`
      );
    }

    const data = await response.json();

    const results = Array.isArray(data.results)
      ? data.results.map(
          (item: {
            title?: string;
            url?: string;
            content?: string;
            score?: number;
            published_date?: string;
          }) => ({
            title: item.title ?? "Sem título",
            url: item.url ?? "",
            content: item.content,
            score: item.score,
            publishedDate: item.published_date,
          })
        )
      : [];

    return {
      provider: "tavily",
      query,
      results,
    };
  },
};
