
import type {
  Evidence,
  ExtractedSignal,
  PageAnalysis,
} from "./types";

interface PageInput {
  url: string;
  content: string;
}

const MONTHS =
  "January|February|March|April|May|June|July|August|September|October|November|December";

const PATTERNS: {
  type: ExtractedSignal["type"];
  informationType: Evidence["informationType"];
  patterns: RegExp[];
}[] = [
  {
    type: "date",
    informationType: "date",
    patterns: [
      new RegExp(
        `\\b(?:${MONTHS})\\s+\\d{1,2}(?:\\s*[-–]\\s*\\d{1,2})?,?\\s+20\\d{2}\\b`,
        "gi"
      ),
      new RegExp(
        `\\b\\d{1,2}\\s+(?:${MONTHS})\\s+20\\d{2}\\b`,
        "gi"
      ),
      /\b\d{1,2}[/-]\d{1,2}[/-]20\d{2}\b/g,
    ],
  },
  {
    type: "price",
    informationType: "price",
    patterns: [
      /(?:US\$|USD|EUR|GBP|AUD|CAD|MXN|R\$|€|£|\$)\s?\d[\d,.]*/gi,
      /\b\d[\d,.]*\s?(?:USD|EUR|GBP|AUD|CAD|MXN)\b/gi,
    ],
  },
  {
    type: "modality",
    informationType: "modality",
    patterns: [
      /\b(?:online|virtual|in-person|in person|hybrid|livestream|live stream)\b/gi,
    ],
  },
  {
    type: "location",
    informationType: "location",
    patterns: [
      /\b(?:Las Vegas|New York|Los Angeles|Miami|London|Sydney|Toronto|Melbourne|Dubai|Singapore|Santos|São Paulo|Rio de Janeiro)\b/gi,
    ],
  },
  {
    type: "email",
    informationType: "email",
    patterns: [
      /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi,
    ],
  },
];

function excerptAt(content: string, index: number, length: number): string {
  const start = Math.max(0, index - 150);
  const end = Math.min(content.length, index + length + 180);
  return content.slice(start, end).trim();
}

function createSignal(
  type: ExtractedSignal["type"],
  value: string,
  sourceUrl: string,
  excerpt: string,
  informationType: Evidence["informationType"]
): ExtractedSignal {
  return {
    type,
    value: value.trim(),
    evidence: {
      sourceUrl,
      excerpt,
      informationType,
    },
  };
}

function addPatternSignals(
  content: string,
  sourceUrl: string,
  signals: ExtractedSignal[]
): void {
  for (const group of PATTERNS) {
    for (const pattern of group.patterns) {
      for (const match of content.matchAll(pattern)) {
        const value = match[0];
        const index = match.index ?? 0;

        signals.push(
          createSignal(
            group.type,
            value,
            sourceUrl,
            excerptAt(content, index, value.length),
            group.informationType
          )
        );
      }
    }
  }
}

function addHeadingSignals(
  content: string,
  sourceUrl: string,
  signals: ExtractedSignal[]
): string | null {
  const headingMatch = content.match(/^#\s+(.+)$/m);
  const title = headingMatch?.[1]?.trim() ?? null;

  if (title) {
    const index = headingMatch?.index ?? 0;

    signals.push(
      createSignal(
        "event_name",
        title,
        sourceUrl,
        excerptAt(content, index, title.length),
        "event_name"
      )
    );
  }

  return title;
}

function addProducerSignals(
  content: string,
  sourceUrl: string,
  signals: ExtractedSignal[]
): void {
  const patterns = [
    /(?:presented by|organized by|organised by|hosted by|produced by|organizer|organiser|host)\s*[:\-]\s*([^\n\r|]{2,100})/gi,
  ];

  for (const pattern of patterns) {
    for (const match of content.matchAll(pattern)) {
      const value = match[1]?.trim();

      if (!value) continue;

      const index = match.index ?? 0;

      signals.push(
        createSignal(
          "producer",
          value,
          sourceUrl,
          excerptAt(content, index, match[0].length),
          "producer"
        )
      );
    }
  }
}

export function analyzePage(input: PageInput): PageAnalysis {
  const content = input.content.trim();

  if (!content) {
    return {
      url: input.url,
      signals: [],
      errors: ["Conteúdo da página vazio."],
    };
  }

  const signals: ExtractedSignal[] = [];

  addHeadingSignals(content, input.url, signals);
  addProducerSignals(content, input.url, signals);
  addPatternSignals(content, input.url, signals);

  const uniqueSignals = [
    ...new Map(
      signals.map((signal) => [
        `${signal.type}:${signal.value.toLowerCase()}:${signal.evidence.sourceUrl}`,
        signal,
      ])
    ).values(),
  ];

  return {
    url: input.url,
    signals: uniqueSignals,
    errors: [],
  };
}
