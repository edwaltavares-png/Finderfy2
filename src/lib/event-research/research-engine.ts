
import "server-only";

import { findExistingResearchData } from "./database-first";
import { buildResearchPrompt } from "./research-prompt";
import { discoverRelevantPages } from "./web-discovery";
import { analyzePage } from "./page-analyzer";
import { buildCandidateFromAnalysis } from "./candidate-factory";
import { qualifyEventCandidate } from "./qualification";

export type ResearchExecutionCriteria = {
  name?: string;
  countries?: string[];
  segments?: string[];
  period_start?: string | null;
  period_end?: string | null;
  event_formats?: string[];
  ticket_types?: string[];
  price_min?: number | null;
  price_max?: number | null;
  filters?: Record<string, unknown>;
};

function collectUrls(
  value: unknown,
  urls: Set<string>
): void {
  if (!value || typeof value !== "object") return;

  if (Array.isArray(value)) {
    for (const item of value) {
      collectUrls(item, urls);
    }
    return;
  }

  for (const [key, item] of Object.entries(value)) {
    if (
      typeof item === "string" &&
      /url|website|site|link/i.test(key)
    ) {
      const matches = item.match(/https?:\/\/[^\s"'<>]+/gi);

      for (const match of matches ?? []) {
        try {
          const url = new URL(match);

          if (
            ["http:", "https:"].includes(url.protocol) &&
            !url.username &&
            !url.password
          ) {
            url.hash = "";
            urls.add(url.toString());
          }
        } catch {
          // Ignora URLs inválidas.
        }
      }
    } else if (
      typeof item === "object" &&
      item !== null
    ) {
      collectUrls(item, urls);
    }
  }
}

export async function prepareResearchExecution(
  userId: string,
  criteria: ResearchExecutionCriteria
) {
  if (!userId) {
    throw new Error("Usuário não identificado.");
  }

  // 1. Consulta primeiro os dados existentes no banco.
  const existingData = await findExistingResearchData(
    userId,
    criteria
  );

  // 2. Prepara o contexto da pesquisa.
  const prompt = buildResearchPrompt(
    criteria,
    existingData
  );

  // 3. Recupera URLs já registradas no banco.
  const seedUrls = new Set<string>();

  collectUrls(existingData.candidates, seedUrls);

  // 4. Descobre páginas a partir das URLs disponíveis.
  const discovery = seedUrls.size > 0
    ? await discoverRelevantPages(
        Array.from(seedUrls),
        {
          maxPages: 30,
          maxDepth: 2,
        }
      )
    : null;

  // 5. Analisa o conteúdo das páginas.
  const pageAnalyses = (discovery?.pages ?? []).map(
    (page) =>
      analyzePage({
        url: page.finalUrl,
        content: [
          page.title ?? "",
          page.description ?? "",
          page.text,
        ].filter(Boolean).join("\n\n"),
      })
  );

  // 6. Transforma as análises em candidatos estruturados.
  const extractedCandidates = pageAnalyses.map(
    (analysis) => buildCandidateFromAnalysis(analysis)
  );

  // 7. Aplica as regras de qualificação existentes.
  const candidates = extractedCandidates.map(
    (candidate) => qualifyEventCandidate(candidate)
  );

  const qualifiedCandidates = candidates.filter(
    (candidate) =>
      candidate.qualificationStatus === "qualified"
  );

  const pendingCandidates = candidates.filter(
    (candidate) =>
      candidate.qualificationStatus === "pending"
  );

  const rejectedCandidates = candidates.filter(
    (candidate) =>
      candidate.qualificationStatus === "rejected"
  );

  // 8. Consolida os sinais encontrados.
  const signalsFound = pageAnalyses.reduce(
    (total, page) => total + page.signals.length,
    0
  );

  // 9. Retorna os dados preparados para as próximas etapas.
  return {
    prompt,

    database: {
      recordsFound: existingData.totalFound,
      previouslyDeliveredExcluded:
        existingData.excludedPreviouslyDelivered,
      requiresPriceVerification:
        existingData.requiresPriceVerification,
      criteriaNotApplied:
        existingData.criteriaNotApplied,
    },

    web: {
      seedUrls: Array.from(seedUrls),
      pagesAttempted: discovery?.pagesAttempted ?? 0,
      pagesRead: discovery?.pages.length ?? 0,
      relevantPages: discovery?.relevantPages ?? [],
      pagesWithErrors: discovery?.pagesWithErrors ?? 0,
      errors: discovery?.errors ?? [],
      signalsFound,
      analyses: pageAnalyses,
    },

    candidates: {
      total: candidates.length,
      pendingVerification: pendingCandidates.length,
      qualified: qualifiedCandidates.length,
      rejected: rejectedCandidates.length,
      items: candidates,
    },

    preparedAt: new Date().toISOString(),
  };
}
