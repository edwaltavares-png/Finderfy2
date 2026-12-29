
import type {
  SearchProvider,
  SearchProviderName,
  ContentExtractor,
} from "./types";

import { tavilyProvider } from "./tavily";
import { tavilyExtractor } from "./tavily-extract";

const providers: Record<SearchProviderName, SearchProvider | null> = {
  tavily: tavilyProvider,
  exa: null,
  brave: null,
};

const extractors: Record<SearchProviderName, ContentExtractor | null> = {
  tavily: tavilyExtractor,
  exa: null,
  brave: null,
};

export function getSearchProvider(
  providerName: SearchProviderName = "tavily"
): SearchProvider {
  const provider = providers[providerName];

  if (!provider) {
    throw new Error(
      `O fornecedor de pesquisa "${providerName}" ainda não está configurado.`
    );
  }

  return provider;
}

export function getContentExtractor(
  providerName: SearchProviderName = "tavily"
): ContentExtractor {
  const extractor = extractors[providerName];

  if (!extractor) {
    throw new Error(
      `O extrator "${providerName}" ainda não está configurado.`
    );
  }

  return extractor;
}
