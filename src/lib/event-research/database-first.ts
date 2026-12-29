
import "server-only";

import { supabaseAdmin } from "@/lib/supabase/admin";

type ResearchCriteria = {
  countries?: string[];
  segments?: string[];
  period_start?: string | null;
  period_end?: string | null;
  event_formats?: string[];
  ticket_types?: string[];
  price_min?: number | null;
  price_max?: number | null;
};

type DatabaseCandidate = {
  userEvent: Record<string, unknown>;
  event: Record<string, unknown> | null;
  producer: Record<string, unknown> | null;
  contacts: Record<string, unknown>[];
  sources: Array<{
    source: Record<string, unknown>;
    evidence: Record<string, unknown>[];
  }>;
  databaseStatus: "needs_verification";
  verificationNotes: string[];
};

function normalize(value: unknown): string {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

function matchesList(
  value: unknown,
  selected: string[]
): boolean {
  if (selected.length === 0) return true;
  if (!value) return false;

  return selected.some(
    (item) => normalize(item) === normalize(value)
  );
}

function matchesDate(
  value: unknown,
  start: string | null,
  end: string | null
): boolean {
  if (!start && !end) return true;
  if (typeof value !== "string" || !value) return false;

  if (start && value < start) return false;
  if (end && value > end) return false;

  return true;
}

function isConfirmedContact(
  contact: Record<string, unknown>
): boolean {
  const status = normalize(contact.verification_status);

  return (
    Boolean(contact.email) &&
    ["verificado", "verified", "confirmed"].includes(status)
  );
}

function sameHistoricalOpportunity(
  candidate: {
    producer: Record<string, unknown> | null;
    event: Record<string, unknown> | null;
    userEvent: Record<string, unknown>;
  },
  historical: Record<string, unknown>
): boolean {
  const candidateProducer = normalize(candidate.producer?.name);
  const historicalProducer = normalize(historical.producer_name);

  const candidateEvent = normalize(
    candidate.userEvent.event_name ?? candidate.event?.name
  );
  const historicalEvent = normalize(historical.event_name);

  const candidateDate = candidate.userEvent.start_date;
  const historicalDate = historical.start_date;

  return (
    candidateProducer !== "" &&
    candidateProducer === historicalProducer &&
    candidateEvent !== "" &&
    candidateEvent === historicalEvent &&
    candidateDate === historicalDate
  );
}

async function fetchOrEmpty<T>(
  query: PromiseLike<{ data: T[] | null; error: unknown }>
): Promise<T[]> {
  const { data, error } = await query;

  if (error) {
    throw error;
  }

  return data ?? [];
}

export async function findExistingResearchData(
  userId: string,
  criteria: ResearchCriteria
): Promise<{
  candidates: DatabaseCandidate[];
  totalFound: number;
  excludedPreviouslyDelivered: number;
  requiresPriceVerification: boolean;
  criteriaNotApplied: string[];
}> {
  // 1. Recupera os eventos já associados ao usuário.
  const userEvents = await fetchOrEmpty(
    supabaseAdmin
      .from("user_events")
      .select("*")
      .eq("user_id", userId)
  );

  // 2. Aplica os critérios que possuem correspondência
  // direta com as colunas existentes.
  const matchingEvents = userEvents.filter((item) => {
    return (
      matchesList(item.country, criteria.countries ?? []) &&
      matchesList(item.format, criteria.event_formats ?? []) &&
      matchesList(item.ticket_type, criteria.ticket_types ?? []) &&
      matchesDate(
        item.start_date,
        criteria.period_start ?? null,
        criteria.period_end ?? null
      )
    );
  });

  const eventIds = [
    ...new Set(
      matchingEvents
        .map((item) => item.event_id)
        .filter((id): id is string => Boolean(id))
    ),
  ];

  // 3. Recupera os eventos relacionados.
  const events = eventIds.length
    ? await fetchOrEmpty(
        supabaseAdmin
          .from("events")
          .select("*")
          .in("id", eventIds)
      )
    : [];

  const producerIds = [
    ...new Set(
      events
        .map((item) => item.producer_id)
        .filter((id): id is string => Boolean(id))
    ),
  ];

  // 4. Recupera produtores associados ao usuário.
  const userProducers = await fetchOrEmpty(
    supabaseAdmin
      .from("user_producers")
      .select("*")
      .eq("user_id", userId)
  );

  const allProducerIds = [
    ...new Set([
      ...producerIds,
      ...userProducers
        .map((item) => item.producer_id)
        .filter((id): id is string => Boolean(id)),
    ]),
  ];

  const producers = allProducerIds.length
    ? await fetchOrEmpty(
        supabaseAdmin
          .from("producers")
          .select("*")
          .in("id", allProducerIds)
      )
    : [];

  // 5. Recupera contatos.
  const userProducerIds = userProducers.map(
    (item) => item.id
  );

  const contacts = userProducerIds.length
    ? await fetchOrEmpty(
        supabaseAdmin
          .from("contacts")
          .select("*")
          .eq("user_id", userId)
          .in("user_producer_id", userProducerIds)
      )
    : [];

  // 6. Recupera fontes sem executar filtros OR vazios.
  const eventSources = eventIds.length
    ? await fetchOrEmpty(
        supabaseAdmin
          .from("sources")
          .select("*")
          .in("event_id", eventIds)
      )
    : [];

  const producerSources = allProducerIds.length
    ? await fetchOrEmpty(
        supabaseAdmin
          .from("sources")
          .select("*")
          .in("producer_id", allProducerIds)
      )
    : [];

  const sources = [
    ...new Map(
      [...eventSources, ...producerSources].map((source) => [
        source.id,
        source,
      ])
    ).values(),
  ];

  // 7. Recupera as evidências das fontes.
  const sourceIds = sources.map((item) => item.id);

  const evidence = sourceIds.length
    ? await fetchOrEmpty(
        supabaseAdmin
          .from("source_evidence")
          .select("*")
          .in("source_id", sourceIds)
      )
    : [];

  // 8. Recupera oportunidades já entregues ao usuário
  // no histórico antigo.
  const previousDeliveries = await fetchOrEmpty(
    supabaseAdmin
      .from("user_event_searches")
      .select("user_event_id")
      .eq("user_id", userId)
  );

  const deliveredEventIds = new Set(
    previousDeliveries.map((item) => item.user_event_id)
  );

  // 9. Recupera resultados do histórico novo.
  const historicalResults = await fetchOrEmpty(
    supabaseAdmin
      .from("research_results")
      .select("producer_name,event_name,start_date")
      .eq("user_id", userId)
  );

  // 10. Monta os candidatos e evita reapresentar
  // a mesma oportunidade já entregue.
  let excludedPreviouslyDelivered = 0;

  const candidates: DatabaseCandidate[] = [];

  for (const userEvent of matchingEvents) {
    const event =
      events.find(
        (item) => item.id === userEvent.event_id
      ) ?? null;

    const producer =
      producers.find(
        (item) => item.id === event?.producer_id
      ) ?? null;

    const previouslyDelivered =
      deliveredEventIds.has(userEvent.id);

    const candidateReference = {
      userEvent,
      event,
      producer,
    };

    const existsInNewHistory = historicalResults.some(
      (historical) =>
        sameHistoricalOpportunity(
          candidateReference,
          historical
        )
    );

    if (previouslyDelivered || existsInNewHistory) {
      excludedPreviouslyDelivered++;
      continue;
    }

    const userProducer = userProducers.find(
      (item) => item.producer_id === producer?.id
    );

    const eventContacts = contacts.filter(
      (item) =>
        item.user_producer_id === userProducer?.id
    );

    const eventSources = sources.filter(
      (item) =>
        item.event_id === userEvent.event_id ||
        item.producer_id === producer?.id
    );

    const notes: string[] = [];

    if (!producer) {
      notes.push("Produtor não localizado no banco.");
    }

    if (!userEvent.official_url) {
      notes.push("Site oficial não localizado.");
    }

    if (
      userEvent.start_date === null ||
      userEvent.start_date === undefined
    ) {
      notes.push("Data de início não localizada.");
    }

    if (
      userEvent.ticket_price === null ||
      userEvent.ticket_price === undefined ||
      userEvent.ticket_price === ""
    ) {
      notes.push("Preço não localizado.");
    }

    if (!userProducer) {
      notes.push("Produtor ainda não associado ao usuário.");
    }

    if (!eventContacts.some(isConfirmedContact)) {
      notes.push("Email comercial não confirmado.");
    }

    if (eventSources.length === 0) {
      notes.push("Fontes não localizadas.");
    }

    candidates.push({
      userEvent,
      event,
      producer,
      contacts: eventContacts,
      sources: eventSources.map((source) => ({
        source,
        evidence: evidence.filter(
          (item) => item.source_id === source.id
        ),
      })),
      databaseStatus: "needs_verification",
      verificationNotes: notes,
    });
  }

  const criteriaNotApplied: string[] = [];

  if ((criteria.segments ?? []).length > 0) {
    criteriaNotApplied.push(
      "Segmentos: a estrutura antiga não possui uma coluna de segmento vinculada aos eventos."
    );
  }

  if (
    criteria.price_min != null ||
    criteria.price_max != null
  ) {
    criteriaNotApplied.push(
      "Faixa de preço: ticket_price é texto e não possui moeda estruturada para comparação segura."
    );
  }

  return {
    candidates,
    totalFound: candidates.length,
    excludedPreviouslyDelivered,
    requiresPriceVerification:
      criteria.price_min != null ||
      criteria.price_max != null,
    criteriaNotApplied,
  };
}
