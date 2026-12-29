
import type {
  Evidence,
  VerifiedField,
} from "./types";

export function findEvidence(
  content: string,
  sourceUrl: string,
  searchText: string,
  informationType: Evidence["informationType"]
): Evidence | null {
  const normalizedContent = content.toLowerCase();
  const normalizedSearch = searchText.trim().toLowerCase();

  if (!normalizedSearch) {
    return null;
  }

  const position = normalizedContent.indexOf(normalizedSearch);

  if (position === -1) {
    return null;
  }

  const start = Math.max(0, position - 180);
  const end = Math.min(
    content.length,
    position + searchText.length + 180
  );

  return {
    sourceUrl,
    excerpt: content.slice(start, end).trim(),
    informationType,
  };
}

export function createVerifiedField<T>(
  value: T,
  evidence: Evidence[]
): VerifiedField<T> {
  return {
    value,
    status: "unconfirmed",
    evidence,
  };
}

export function confirmField<T>(
  field: VerifiedField<T>
): VerifiedField<T> {
  if (field.value === null || field.evidence.length === 0) {
    return {
      ...field,
      status: "unconfirmed",
    };
  }

  return {
    ...field,
    status: "confirmed",
  };
}
