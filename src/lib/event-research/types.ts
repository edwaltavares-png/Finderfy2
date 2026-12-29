export type VerificationStatus =
  | "confirmed"
  | "unconfirmed"
  | "not_found";

export type EventModality =
  | "online"
  | "in_person"
  | "hybrid"
  | "unknown";

export type Evidence = {
  sourceUrl: string;
  excerpt: string;
  informationType:
    | "event_name"
    | "producer"
    | "date"
    | "location"
    | "price"
    | "modality"
    | "official_website"
    | "email"
    | "other";
};

export type VerifiedField<T> = {
  value: T | null;
  status: VerificationStatus;
  evidence: Evidence[];
};

export type EventCandidate = {
  eventName: VerifiedField<string>;
  producerName: VerifiedField<string>;
  organizerName: VerifiedField<string>;
  country: VerifiedField<string>;
  city: VerifiedField<string>;
  startDate: VerifiedField<string>;
  endDate: VerifiedField<string>;
  ticketType: VerifiedField<string>;
  price: VerifiedField<number>;
  currency: VerifiedField<string>;
  modality: VerifiedField<EventModality>;
  officialEventUrl: VerifiedField<string>;
  contactEmail: VerifiedField<string>;
  sourceUrls: string[];
  qualificationStatus: "pending" | "qualified" | "rejected";
};

export type EventResearchResult = {
  candidates: EventCandidate[];
  pagesAnalyzed: number;
  pagesWithErrors: number;
};

export type ExtractedSignal = {
  type:
    | "event_name"
    | "producer"
    | "date"
    | "price"
    | "location"
    | "modality"
    | "email";
  value: string;
  evidence: Evidence;
};

export type PageAnalysis = {
  url: string;
  signals: ExtractedSignal[];
  errors: string[];
};