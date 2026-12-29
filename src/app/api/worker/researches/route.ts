
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { prepareResearchExecution } from "@/lib/event-research/research-engine";
import type { EventCandidate, VerifiedField } from "@/lib/event-research/types";


const MAX_ATTEMPTS = 3;
const RETRY_DELAY_MS = 60_000;

type ResearchJob = {
  id: string;
  research_id: string;
  user_id: string;
  status: string;
  attempts: number;
};

function isAuthorized(request: Request): boolean {
  const secret = process.env.WORKER_SECRET;

  if (!secret) return false;

  return (
    request.headers.get("authorization") ===
    `Bearer ${secret}`
  );
}

function confirmedValue<T>(
  field: VerifiedField<T>
): T | null {
  return field.status === "confirmed"
    ? field.value
    : null;
}

function getCandidateEvidence(candidate: EventCandidate) {
  return {
    event_name: candidate.eventName.evidence,
    producer_name: candidate.producerName.evidence,
    organizer_name: candidate.organizerName.evidence,
    country: candidate.country.evidence,
    city: candidate.city.evidence,
    start_date: candidate.startDate.evidence,
    end_date: candidate.endDate.evidence,
    ticket_type: candidate.ticketType.evidence,
    price: candidate.price.evidence,
    currency: candidate.currency.evidence,
    modality: candidate.modality.evidence,
    official_url: candidate.officialEventUrl.evidence,
    contact_email: candidate.contactEmail.evidence,
  };
}

function mapCandidateToResult(
  candidate: EventCandidate,
  researchId: string,
  userId: string
) {
  const emailEvidence =
    candidate.contactEmail.evidence.find(
      (item) => item.informationType === "email"
    );

  return {
    research_id: researchId,
    user_id: userId,

    producer_name: confirmedValue(
      candidate.producerName
    ),

    // Não deduz o site do produtor a partir do site do evento.
    producer_website: null,

    event_name: confirmedValue(
      candidate.eventName
    ),

    country: confirmedValue(
      candidate.country
    ),

    city: confirmedValue(
      candidate.city
    ),

    venue: null,

    start_date: confirmedValue(
      candidate.startDate
    ),

    end_date: confirmedValue(
      candidate.endDate
    ),

    event_format: confirmedValue(
      candidate.modality
    ),

    ticket_type: confirmedValue(
      candidate.ticketType
    ),

    ticket_price: confirmedValue(
      candidate.price
    ),

    currency: confirmedValue(
      candidate.currency
    ),

    official_url: confirmedValue(
      candidate.officialEventUrl
    ),

    contact_email: confirmedValue(
      candidate.contactEmail
    ),

    contact_source_url:
      candidate.contactEmail.status === "confirmed"
        ? emailEvidence?.sourceUrl ?? null
        : null,

    source_url:
      candidate.sourceUrls[0] ?? null,

    evidence: getCandidateEvidence(candidate),

    result_data: {
      candidate,
      qualification_status:
        candidate.qualificationStatus,
    },
  };
}

async function updateJobStage(
  jobId: string,
  stage: string
): Promise<void> {
  const { error } = await supabaseAdmin
    .from("research_jobs")
    .update({
      current_stage: stage,
      updated_at: new Date().toISOString(),
    })
    .eq("id", jobId)
    .eq("status", "processing");

  if (error) {
    throw new Error(
      `Não foi possível atualizar a etapa da tarefa: ${error.message}`
    );
  }
}

async function processJob(
  job: ResearchJob
): Promise<{
  researchId: string;
  qualifiedResults: number;
  pendingCandidates: number;
}> {
  // 1. Recupera a pesquisa pertencente ao usuário do job.
  const { data: research, error: researchError } =
    await supabaseAdmin
      .from("researches")
      .select("*")
      .eq("id", job.research_id)
      .eq("user_id", job.user_id)
      .single();

  if (researchError || !research) {
    throw new Error(
      "Pesquisa vinculada à tarefa não encontrada."
    );
  }

  // 2. Recupera os critérios originais.
  const { data: criteria, error: criteriaError } =
    await supabaseAdmin
      .from("research_criteria")
      .select("*")
      .eq("research_id", job.research_id)
      .eq("user_id", job.user_id)
      .single();

  if (criteriaError || !criteria) {
    throw new Error(
      "Critérios da pesquisa não encontrados."
    );
  }

  // 3. Atualiza o estado geral da pesquisa.
  const { error: startError } = await supabaseAdmin
    .from("researches")
    .update({
      status: "processing",
      started_at:
        research.started_at ?? new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("id", job.research_id)
    .eq("user_id", job.user_id);

  if (startError) {
    throw new Error(
      `Não foi possível iniciar a pesquisa: ${startError.message}`
    );
  }

  await updateJobStage(
    job.id,
    "database_first"
  );

  // 4. Executa o motor existente.
  // A consulta ao banco acontece antes da descoberta de páginas.
  const preparation = await prepareResearchExecution(
    job.user_id,
    {
      name: research.name,
      countries: criteria.countries,
      segments: criteria.segments,
      period_start: criteria.period_start,
      period_end: criteria.period_end,
      event_formats: criteria.event_formats,
      ticket_types: criteria.ticket_types,
      price_min: criteria.price_min,
      price_max: criteria.price_max,
      filters: criteria.filters,
    }
  );

  await updateJobStage(
    job.id,
    "candidate_qualification"
  );

  const candidates = preparation.candidates.items;

  const qualifiedCandidates = candidates.filter(
    (candidate) =>
      candidate.qualificationStatus === "qualified"
  );

  const pendingCandidates = candidates.filter(
    (candidate) =>
      candidate.qualificationStatus === "pending"
  );

  // 5. Busca resultados já gravados para evitar duplicações
  // em uma eventual nova tentativa da mesma pesquisa.
  await updateJobStage(
    job.id,
    "result_persistence"
  );

  const { data: existingResults, error: existingError } =
    await supabaseAdmin
      .from("research_results")
      .select("event_name, official_url")
      .eq("research_id", job.research_id)
      .eq("user_id", job.user_id);

  if (existingError) {
    throw new Error(
      `Não foi possível verificar resultados existentes: ${existingError.message}`
    );
  }

  const existingKeys = new Set(
    (existingResults ?? []).map((result) =>
      `${result.event_name ?? ""}|${result.official_url ?? ""}`
        .toLowerCase()
    )
  );

  // 6. Somente candidatos qualificados podem virar resultados.
  const newResults = qualifiedCandidates
    .map((candidate) =>
      mapCandidateToResult(
        candidate,
        job.research_id,
        job.user_id
      )
    )
    .filter((result) => {
      const key =
        `${result.event_name ?? ""}|${result.official_url ?? ""}`
          .toLowerCase();

      return !existingKeys.has(key);
    });

  if (newResults.length > 0) {
    const { error: insertError } = await supabaseAdmin
      .from("research_results")
      .insert(newResults);

    if (insertError) {
      throw new Error(
        `Não foi possível salvar os resultados: ${insertError.message}`
      );
    }
  }

  // 7. Finaliza a pesquisa.
  const completedAt = new Date().toISOString();

  const { error: researchUpdateError } =
    await supabaseAdmin
      .from("researches")
      .update({
        status: "completed",
        completed_at: completedAt,
        updated_at: completedAt,
      })
      .eq("id", job.research_id)
      .eq("user_id", job.user_id);

  if (researchUpdateError) {
    throw new Error(
      `Não foi possível concluir a pesquisa: ${researchUpdateError.message}`
    );
  }

  // 8. Finaliza o job somente após a persistência.
  const { error: jobUpdateError } = await supabaseAdmin
    .from("research_jobs")
    .update({
      status: "completed",
      current_stage: "completed",
      completed_at: completedAt,
      error_message: null,
      next_attempt_at: null,
      updated_at: completedAt,
    })
    .eq("id", job.id)
    .eq("user_id", job.user_id)
    .eq("status", "processing");

  if (jobUpdateError) {
    throw new Error(
      `Não foi possível concluir a tarefa: ${jobUpdateError.message}`
    );
  }

  return {
    researchId: job.research_id,
    qualifiedResults: newResults.length,
    pendingCandidates: pendingCandidates.length,
  };
}

async function handleJobFailure(
  job: ResearchJob,
  error: unknown
): Promise<void> {
  const message =
    error instanceof Error
      ? error.message
      : "Erro desconhecido no processamento.";

  const safeMessage = message.slice(0, 2000);
  const now = new Date();

  const shouldRetry = job.attempts < MAX_ATTEMPTS;

  if (shouldRetry) {
    const delay =
      RETRY_DELAY_MS * Math.pow(2, job.attempts - 1);

    const nextAttempt = new Date(
      now.getTime() + delay
    ).toISOString();

    const { error: retryError } = await supabaseAdmin
      .from("research_jobs")
      .update({
        status: "queued",
        current_stage: "retry_waiting",
        next_attempt_at: nextAttempt,
        error_message: safeMessage,
        updated_at: now.toISOString(),
      })
      .eq("id", job.id)
      .eq("status", "processing");

    if (retryError) {
      throw new Error(
        `Falha ao reagendar tarefa: ${retryError.message}`
      );
    }

    return;
  }

  const { error: jobError } = await supabaseAdmin
    .from("research_jobs")
    .update({
      status: "failed",
      current_stage: "failed",
      error_message: safeMessage,
      completed_at: now.toISOString(),
      next_attempt_at: null,
      updated_at: now.toISOString(),
    })
    .eq("id", job.id)
    .eq("status", "processing");

  if (jobError) {
    throw new Error(
      `Falha ao registrar erro definitivo: ${jobError.message}`
    );
  }

  await supabaseAdmin
    .from("researches")
    .update({
      status: "failed",
      completed_at: now.toISOString(),
      updated_at: now.toISOString(),
    })
    .eq("id", job.research_id)
    .eq("user_id", job.user_id);
}

export async function POST(request: Request) {
  if (!isAuthorized(request)) {
    return NextResponse.json(
      { error: "Não autorizado." },
      { status: 401 }
    );
  }

  try {
    // 1. Reivindica uma única tarefa.
    const { data, error } = await supabaseAdmin.rpc(
      "claim_research_job"
    );

    if (error) {
      console.error(
        "Erro ao reivindicar tarefa:",
        error
      );

      return NextResponse.json(
        { error: "Não foi possível consultar a fila." },
        { status: 500 }
      );
    }

    const job = (
      Array.isArray(data) ? data[0] : data
    ) as ResearchJob | null;

    if (!job) {
      return NextResponse.json({
        success: true,
        processed: false,
        message: "Nenhuma tarefa disponível.",
      });
    }

    try {
      const result = await processJob(job);

      return NextResponse.json({
        success: true,
        processed: true,
        result,
      });
    } catch (processingError) {
      console.error(
        `Erro no job ${job.id}:`,
        processingError
      );

      await handleJobFailure(
        job,
        processingError
      );

      return NextResponse.json({
        success: false,
        processed: true,
        retryScheduled: job.attempts < MAX_ATTEMPTS,
        message: "A tarefa apresentou uma falha.",
      });
    }
  } catch (error) {
    console.error(
      "Erro inesperado no worker:",
      error
    );

    return NextResponse.json(
      { error: "Erro interno no worker." },
      { status: 500 }
    );
  }
}
