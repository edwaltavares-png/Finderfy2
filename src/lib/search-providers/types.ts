
export type SearchProviderName = "tavily" | "exa" | "brave";

export type SearchDepth = "basic" | "advanced";

export interface SearchRequest {
  query: string;
  maxResults?: number;
  searchDepth?: SearchDepth;
}

export interface SearchResult {
  title: string;
  url: string;
  content?: string;
  score?: number;
  publishedDate?: string;
}

export interface SearchResponse {
  provider: SearchProviderName;
  query: string;
  results: SearchResult[];
}

// Tipos para extração de conteúdo

export interface ExtractRequest {
  urls: string[];
  query?: string;
  extractDepth?: SearchDepth;
  chunksPerSource?: number;
}

export interface ExtractedPage {
  url: string;
  rawContent: string;
  publishedDate?: string | null;
}

export interface ExtractionFailure {
  url: string;
  error: string;
}

export interface ExtractResponse {
  provider: SearchProviderName;
  results: ExtractedPage[];
  failedResults: ExtractionFailure[];
}

export interface SearchProvider {
  search(request: SearchRequest): Promise<SearchResponse>;
}

export interface ContentExtractor {
  extract(request: ExtractRequest): Promise<ExtractResponse>;
}
