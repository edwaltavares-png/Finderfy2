import type {
  EventCandidate,
  VerificationStatus,
} from "./types";

function isConfirmed(status: VerificationStatus): boolean {
  return status === "confirmed";
}

export function qualifyEventCandidate(
  candidate: EventCandidate
): EventCandidate {
  const ticketType = (
    candidate.ticketType.value ?? ""
  )
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();

  const isFree = [
    "gratuito",
    "gratis",
    "free",
  ].includes(ticketType);

  const isPaid = [
    "pago",
    "paid",
    "hibrido",
    "hybrid",
  ].includes(ticketType);

  const ticketTypeConfirmed =
    isConfirmed(candidate.ticketType.status) &&
    (isFree || isPaid);

  const requiredFieldsConfirmed =
    isConfirmed(candidate.eventName.status) &&
    isConfirmed(candidate.producerName.status) &&
    isConfirmed(candidate.country.status) &&
    isConfirmed(candidate.startDate.status) &&
    ticketTypeConfirmed &&
    isConfirmed(candidate.modality.status) &&
    candidate.modality.value !== null &&
    candidate.modality.value !== "unknown" &&
    isConfirmed(candidate.officialEventUrl.status);

  const requiredEvidencePresent =
    candidate.eventName.evidence.length > 0 &&
    candidate.producerName.evidence.length > 0 &&
    candidate.country.evidence.length > 0 &&
    candidate.startDate.evidence.length > 0 &&
    candidate.ticketType.evidence.length > 0 &&
    candidate.modality.evidence.length > 0 &&
    candidate.officialEventUrl.evidence.length > 0;

  const validDate =
    candidate.startDate.value !== null &&
    /^\d{4}-\d{2}-\d{2}$/.test(
      candidate.startDate.value
    ) &&
    !Number.isNaN(
      Date.parse(candidate.startDate.value)
    );

  const officialUrl =
    candidate.officialEventUrl.value;

  const validOfficialUrl = (() => {
    if (!officialUrl) return false;

    try {
      const parsed = new URL(officialUrl);

      return (
        parsed.protocol === "https:" ||
        parsed.protocol === "http:"
      );
    } catch {
      return false;
    }
  })();

  const priceRequirementsMet =
    isFree ||
    (
      isPaid &&
      isConfirmed(candidate.price.status) &&
      isConfirmed(candidate.currency.status) &&
      candidate.price.value !== null &&
      Number.isFinite(candidate.price.value) &&
      candidate.price.value >= 0 &&
      candidate.currency.value !== null &&
      candidate.price.evidence.length > 0 &&
      candidate.currency.evidence.length > 0
    );

  const isQualified =
    requiredFieldsConfirmed &&
    requiredEvidencePresent &&
    validDate &&
    validOfficialUrl &&
    priceRequirementsMet;

  return {
    ...candidate,
    qualificationStatus: isQualified
      ? "qualified"
      : "pending",
  };
}