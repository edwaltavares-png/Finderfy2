
import type {
  EventCandidate,
  EventModality,
  VerifiedField,
  PageAnalysis,
  Evidence,
} from "./types";

function emptyField<T>(): VerifiedField<T> {
  return {
    value: null,
    status: "not_found",
    evidence: [],
  };
}

function unconfirmedField<T>(
  value: T,
  evidence: Evidence[]
): VerifiedField<T> {
  return {
    value,
    status: "unconfirmed",
    evidence,
  };
}

export function createEventCandidate(
  sourceUrls: string[] = []
): EventCandidate {
  return {
    eventName: emptyField<string>(),
    producerName: emptyField<string>(),
    organizerName: emptyField<string>(),
    country: emptyField<string>(),
    city: emptyField<string>(),
    startDate: emptyField<string>(),
    endDate: emptyField<string>(),
    ticketType: emptyField<string>(),
    price: emptyField<number>(),
    currency: emptyField<string>(),
    modality: emptyField<EventModality>(),
    officialEventUrl: emptyField<string>(),
    contactEmail: emptyField<string>(),
    sourceUrls: [...new Set(sourceUrls)],
    qualificationStatus: "pending",
  };
}

function getSignals(
  analysis: PageAnalysis,
  type: string
) {
  return analysis.signals.filter(
    (signal) => signal.type === type
  );
}

function getEvidence(
  signals: ReturnType<typeof getSignals>
): Evidence[] {
  return signals.map((signal) => signal.evidence);
}

function getFirstValue(
  signals: ReturnType<typeof getSignals>
): string | null {
  return signals[0]?.value.trim() || null;
}

function parseExplicitPrice(
  value: string
): number | null {
  const normalized = value.replace(/\s/g, "");
  const match = normalized.match(
    /(?:US\$|R\$|€|£|\$)?\s*(\d[\d.,]*)/
  );

  if (!match) return null;

  const number = match[1];

  if (number.includes(",") && number.includes(".")) {
    const normalizedNumber =
      number.lastIndexOf(",") > number.lastIndexOf(".")
        ? number.replace(/\./g, "").replace(",", ".")
        : number.replace(/,/g, "");

    const parsed = Number(normalizedNumber);
    return Number.isFinite(parsed) ? parsed : null;
  }

  if (number.includes(",")) {
    const parsed = Number(number.replace(",", "."));
    return Number.isFinite(parsed) ? parsed : null;
  }

  const parsed = Number(number);
  return Number.isFinite(parsed) ? parsed : null;
}

function parseModality(
  value: string
): EventModality {
  const normalized = value.toLowerCase();

  if (/hybrid|híbrido|hibrido/.test(normalized)) {
    return "hybrid";
  }

  if (/online|virtual|webinar/.test(normalized)) {
    return "online";
  }

  if (/in.person|presencial/.test(normalized)) {
    return "in_person";
  }

  return "unknown";
}

export function buildCandidateFromAnalysis(
  analysis: PageAnalysis
): EventCandidate {
  const candidate = createEventCandidate([
    analysis.url,
  ]);

  const eventNames = getSignals(analysis, "event_name");
  const producers = getSignals(analysis, "producer");
  const dates = getSignals(analysis, "date");
  const prices = getSignals(analysis, "price");
  const locations = getSignals(analysis, "location");
  const modalities = getSignals(analysis, "modality");
  const emails = getSignals(analysis, "email");

  const eventName = getFirstValue(eventNames);
  const producer = getFirstValue(producers);
  const date = getFirstValue(dates);
  const priceText = getFirstValue(prices);
  const modalityText = getFirstValue(modalities);
  const email = getFirstValue(emails);

  if (eventName) {
    candidate.eventName = unconfirmedField(
      eventName,
      getEvidence(eventNames)
    );
  }

  if (producer) {
    candidate.producerName = unconfirmedField(
      producer,
      getEvidence(producers)
    );
  }

  if (date) {
    candidate.startDate = unconfirmedField(
      date,
      getEvidence(dates)
    );
  }

  if (priceText) {
    const parsedPrice = parseExplicitPrice(priceText);

    if (parsedPrice !== null) {
      candidate.price = unconfirmedField(
        parsedPrice,
        getEvidence(prices)
      );
    }
  }

  if (modalityText) {
    const modality = parseModality(modalityText);

    if (modality !== "unknown") {
      candidate.modality = unconfirmedField(
        modality,
        getEvidence(modalities)
      );
    }
  }

  if (email) {
    candidate.contactEmail = unconfirmedField(
      email,
      getEvidence(emails)
    );
  }

  // Localização não é automaticamente classificada como cidade ou país.
  // Preço não determina moeda sem evidência explícita.
  // URL da página não é automaticamente considerada site oficial.
  // Datas não são consideradas datas de início sem confirmação.

  return candidate;
}
