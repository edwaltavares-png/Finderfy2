import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

import { createEventCandidate } from "@/lib/event-research/candidate-factory";
import { qualifyEventCandidate } from "@/lib/event-research/qualification";

import type {
  Evidence,
  EventModality,
  EventCandidate,
  VerificationStatus,
  VerifiedField,
} from "@/lib/event-research/types";

type RawField = {
  value?: unknown;
  status?: unknown;
  source_url?: unknown;
  evidence?: unknown;
  currency?: unknown;
};

type RawOpportunity = Record<string, unknown>;

type RouteContext = {
  params: Promise<{ id: string }>;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  );
}

function normalize(value: unknown): string {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

function getStatus(value: unknown): VerificationStatus {
  if (
    value === "confirmed" ||
    value === "unconfirmed" ||
    value === "not_found"
  ) {
    return value;
  }

  return "not_found";
}

function createField<T>(
  raw: unknown,
  informationType: Evidence["informationType"],
  parser: (value: unknown) => T | null
): VerifiedField<T> {
  const field = isRecord(raw) ? raw as RawField : {};

  const value = parser(field.value);

  const sourceUrl =
    typeof field.source_url === "string"
      ? field.source_url.trim()
      : "";

  const excerpt =
    typeof field.evidence === "string"
      ? field.evidence.trim()
      : "";

  const evidence: Evidence[] =
    sourceUrl && excerpt
      ? [
          {
            sourceUrl,
            excerpt,
            informationType,
          },
        ]
      : [];

  let status = getStatus(field.status);

  if (status === "confirmed" && (!value || evidence.length === 0)) {
    status = "unconfirmed";
  }

  return {
    value,
    status,
    evidence,
  };
}

function stringValue(value: unknown): string | null {
  if (typeof value !== "string") return null;

  const result = value.trim();

  return result || null;
}

function numberValue(value: unknown): number | null {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value < 0
  ) {
    return null;
  }

  return value;
}

function modalityValue(value: unknown): EventModality | null {
  const normalized = normalize(value);

  if (["online", "online"].includes(normalized)) {
    return "online";
  }

  if (
    ["presencial", "in_person", "in-person", "presential"].includes(
      normalized
    )
  ) {
    return "in_person";
  }

  if (["hibrido", "hybrid"].includes(normalized)) {
    return "hybrid";
  }

  return null;
}

function validDate(value: string | null): boolean {
  return (
    value !== null &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(value))
  );
}

function createCandidate(raw: RawOpportunity): EventCandidate {
  const candidate = createEventCandidate();

  candidate.eventName = createField(
    raw.event_name,
    "event_name",
    stringValue
  );

  candidate.producerName = createField(
    raw.producer_name,
    "producer",
    stringValue
  );

  candidate.country = createField(
    raw.country,
    "location",
    stringValue
  );

  candidate.city = createField(
    raw.city,
    "location",
    stringValue
  );

  candidate.startDate = createField(
    raw.start_date,
    "date",
    stringValue
  );

  candidate.endDate = createField(
    raw.end_date,
    "date",
    stringValue
  );

  candidate.ticketType = createField(
    raw.ticket_type,
    "other",
    stringValue
  );

  candidate.price = createField(
    raw.ticket_price,
    "price",
    numberValue
  );

  candidate.currency = createField(
    raw.ticket_price,
    "price",
    (value) => {
      const field = isRecord(raw.ticket_price)
        ? raw.ticket_price
        : {};

      return stringValue(field.currency);
    }
  );

  candidate.modality = createField(
    raw.event_format,
    "modality",
    modalityValue
  );

  candidate.officialEventUrl = createField(
    raw.official_url,
    "official_website",
    stringValue
  );

  candidate.contactEmail = createField(
    raw.contact_email,
    "email",
    stringValue
  );

  candidate.sourceUrls = [
    ...new Set(
      Object.values(raw)
        .filter(isRecord)
        .map((field) => field.source_url)
        .filter(
          (url): url is string =>
            typeof url === "string" && url.trim() !== ""
        )
    ),
  ];

  if (!validDate(candidate.startDate.value)) {
    candidate.startDate.status = "unconfirmed";
  }

  if (!validDate(candidate.endDate.value)) {
    candidate.endDate = {
      value: null,
      status: "not_found",
      evidence: [],
    };
  }

  return qualifyEventCandidate(candidate);
}

function buildEvidence(candidate: EventCandidate) {
  return {
    event_name: candidate.eventName.evidence,
    producer_name: candidate.producerName.evidence,
    country: candidate.country.evidence,
    city: candidate.city.evidence,
    start_date: candidate.startDate.evidence,
    end_date: candidate.endDate.evidence,
    ticket_type: candidate.ticketType.evidence,
    ticket_price: candidate.price.evidence,
    currency: candidate.currency.evidence,
    event_format: candidate.modality.evidence,
    official_url: candidate.officialEventUrl.evidence,
    contact_email: candidate.contactEmail.evidence,
  };
}

function sameOpportunity(
  existing: Record<string, unknown>,
  candidate: EventCandidate
): boolean {
  return (
    normalize(existing.producer_name) ===
      normalize(candidate.producerName.value) &&
    normalize(existing.event_name) ===
      normalize(candidate.eventName.value) &&
    existing.start_date === candidate.startDate.value
  );
}

export async function POST(
  request: Request,
  context: RouteContext
) {
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "Não autorizado." },
        { status: 401 }
      );
    }

    const { id: researchId } = await context.params;

    if (!researchId) {
      return NextResponse.json(
        { error: "Identificador da pesquisa inválido." },
        { status: 400 }
      );
    }

    const { data: research, error: researchError } =
      await supabase
        .from("researches")
        .select("id")
        .eq("id", researchId)
        .eq("user_id", user.id)
        .maybeSingle();

    if (researchError || !research) {
      return NextResponse.json(
        { error: "Pesquisa não encontrada." },
        { status: 404 }
      );
    }

    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "JSON inválido." },
        { status: 400 }
      );
    }

    if (
      !isRecord(body) ||
      !Array.isArray(body.opportunities)
    ) {
      return NextResponse.json(
        {
          error:
            "Formato inválido. Informe a propriedade opportunities.",
        },
        { status: 400 }
      );
    }

    const opportunities = body.opportunities.filter(isRecord);

    const candidates = opportunities.map(createCandidate);

    const qualified = candidates.filter(
      (candidate) =>
        candidate.qualificationStatus === "qualified"
    );

    const rejected = candidates.length - qualified.length;

    if (qualified.length === 0) {
      return NextResponse.json({
        success: true,
        imported: 0,
        rejected,
        duplicates: 0,
        message:
          "Nenhuma oportunidade atendeu aos critérios de qualificação.",
      });
    }

    const { data: existing, error: existingError } =
      await supabase
        .from("research_results")
        .select("producer_name,event_name,start_date")
        .eq("research_id", researchId)
        .eq("user_id", user.id);

    if (existingError) {
      console.error(
        "Erro ao consultar resultados existentes:",
        existingError
      );

      return NextResponse.json(
        { error: "Não foi possível verificar duplicidades." },
        { status: 500 }
      );
    }

    const toInsert: EventCandidate[] = [];
    let duplicates = 0;

    for (const candidate of qualified) {
      const duplicate = (existing ?? []).some((item) =>
        sameOpportunity(item, candidate)
      );

      const duplicateInBatch = toInsert.some(
        (item) =>
          normalize(item.producerName.value) ===
            normalize(candidate.producerName.value) &&
          normalize(item.eventName.value) ===
            normalize(candidate.eventName.value) &&
          item.startDate.value === candidate.startDate.value
      );

      if (duplicate || duplicateInBatch) {
        duplicates++;
        continue;
      }

      toInsert.push(candidate);
    }

    if (toInsert.length === 0) {
      return NextResponse.json({
        success: true,
        imported: 0,
        rejected,
        duplicates,
        message: "Todas as oportunidades já foram importadas.",
      });
    }

    const rows = toInsert.map((candidate) => ({
      research_id: researchId,
      user_id: user.id,

      producer_name: candidate.producerName.value,
      producer_website: null,

      event_name: candidate.eventName.value,
      country: candidate.country.value,
      city: candidate.city.value,
      venue: null,

      start_date: candidate.startDate.value,
      end_date: candidate.endDate.value,

      event_format: candidate.modality.value,
      ticket_type: candidate.ticketType.value,

      ticket_price: candidate.price.value,
      currency: candidate.currency.value,

      official_url: candidate.officialEventUrl.value,
      contact_email: candidate.contactEmail.value,

      contact_source_url:
        candidate.contactEmail.evidence[0]?.sourceUrl ?? null,

      source_url:
        candidate.sourceUrls[0] ??
        candidate.officialEventUrl.value,

      evidence: buildEvidence(candidate),

      result_data: {
        normalized_candidate: candidate,
        qualification_status: candidate.qualificationStatus,
      },
    }));

    const { data: inserted, error: insertError } =
      await supabase
        .from("research_results")
        .insert(rows)
        .select("id");

    if (insertError) {
      console.error(
        "Erro ao importar oportunidades:",
        insertError
      );

      return NextResponse.json(
        { error: "Não foi possível gravar os resultados." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      imported: inserted?.length ?? 0,
      rejected,
      duplicates,
      message: "Importação concluída.",
    });
  } catch (error) {
    console.error("Erro inesperado na importação:", error);

    return NextResponse.json(
      { error: "Erro interno ao importar resultados." },
      { status: 500 }
    );
  }
}