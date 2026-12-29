
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

type ResearchInput = {
  name?: string;
  countries?: string[];
  segments?: string[];
  event_formats?: string[];
  ticket_types?: string[];
  period_start?: string | null;
  period_end?: string | null;
  price_min?: number | null;
  price_max?: number | null;
  filters?: Record<string, unknown>;
};

function isStringArray(value: unknown): value is string[] {
  return (
    Array.isArray(value) &&
    value.every((item) => typeof item === "string")
  );
}

function validPrice(value: unknown): boolean {
  return (
    value === null ||
    value === undefined ||
    (typeof value === "number" &&
      Number.isFinite(value) &&
      value >= 0)
  );
}

export async function GET() {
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

    const { data: researches, error } = await supabase
      .from("researches")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(20);

    if (error) {
      console.error("Erro ao buscar pesquisas:", error);

      return NextResponse.json(
        { error: "Não foi possível carregar as pesquisas." },
        { status: 500 }
      );
    }

    const researchIds = (researches ?? []).map(
      (research) => research.id
    );

    let criteria: Record<string, unknown>[] = [];

    if (researchIds.length > 0) {
      const { data, error: criteriaError } = await supabase
        .from("research_criteria")
        .select("*")
        .eq("user_id", user.id)
        .in("research_id", researchIds);

      if (criteriaError) {
        console.error(
          "Erro ao buscar critérios:",
          criteriaError
        );

        return NextResponse.json(
          { error: "Não foi possível carregar os critérios." },
          { status: 500 }
        );
      }

      criteria = data ?? [];
    }

    const result = (researches ?? []).map((research) => {
      const researchCriteria = criteria.find(
        (item) => item.research_id === research.id
      );

      return {
        ...research,
        ...(researchCriteria ?? {}),
        research_id: research.id,
        search_name: research.name,
        countries: researchCriteria?.countries ?? [],
        segments: researchCriteria?.segments ?? [],
        filters: researchCriteria?.filters ?? {},
      };
    });

    return NextResponse.json({ researches: result });
  } catch (error) {
    console.error(
      "Erro inesperado ao carregar pesquisas:",
      error
    );

    return NextResponse.json(
      { error: "Erro interno ao carregar pesquisas." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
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

    let body: ResearchInput;

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Dados inválidos." },
        { status: 400 }
      );
    }

    const name =
      typeof body.name === "string" && body.name.trim()
        ? body.name.trim()
        : "Nova pesquisa";

    const countries = body.countries ?? [];
    const segments = body.segments ?? [];
    const eventFormats = body.event_formats ?? [];
    const ticketTypes = body.ticket_types ?? [];

    if (
      !isStringArray(countries) ||
      !isStringArray(segments) ||
      !isStringArray(eventFormats) ||
      !isStringArray(ticketTypes)
    ) {
      return NextResponse.json(
        {
          error: "Países, segmentos ou formatos inválidos.",
        },
        { status: 400 }
      );
    }

    if (
      !validPrice(body.price_min) ||
      !validPrice(body.price_max)
    ) {
      return NextResponse.json(
        { error: "Faixa de preço inválida." },
        { status: 400 }
      );
    }

    const periodStart = body.period_start ?? null;
    const periodEnd = body.period_end ?? null;

    if (
      (periodStart &&
        Number.isNaN(Date.parse(periodStart))) ||
      (periodEnd &&
        Number.isNaN(Date.parse(periodEnd)))
    ) {
      return NextResponse.json(
        { error: "Período da pesquisa inválido." },
        { status: 400 }
      );
    }

    if (
      periodStart &&
      periodEnd &&
      periodStart > periodEnd
    ) {
      return NextResponse.json(
        {
          error:
            "A data inicial não pode ser posterior à data final.",
        },
        { status: 400 }
      );
    }

    if (
      body.price_min != null &&
      body.price_max != null &&
      body.price_min > body.price_max
    ) {
      return NextResponse.json(
        {
          error:
            "O preço mínimo não pode superar o máximo.",
        },
        { status: 400 }
      );
    }

    const filters =
      body.filters &&
      typeof body.filters === "object" &&
      !Array.isArray(body.filters)
        ? body.filters
        : {};

    // 1. Registra a pesquisa.
    const { data: research, error: researchError } =
      await supabase
        .from("researches")
        .insert({
          user_id: user.id,
          name,
          status: "created",
        })
        .select()
        .single();

    if (researchError || !research) {
      console.error(
        "Erro ao criar pesquisa:",
        researchError
      );

      return NextResponse.json(
        {
          error: "Não foi possível registrar a pesquisa.",
        },
        { status: 500 }
      );
    }

    // 2. Registra os critérios.
    const { error: criteriaError } = await supabase
      .from("research_criteria")
      .insert({
        research_id: research.id,
        user_id: user.id,
        countries,
        segments,
        period_start: periodStart,
        period_end: periodEnd,
        event_formats: eventFormats,
        ticket_types: ticketTypes,
        price_min: body.price_min ?? null,
        price_max: body.price_max ?? null,
        filters,
      });

    if (criteriaError) {
      console.error(
        "Erro ao salvar critérios:",
        criteriaError
      );

      await supabase
        .from("researches")
        .delete()
        .eq("id", research.id)
        .eq("user_id", user.id);

      return NextResponse.json(
        {
          error:
            "Não foi possível salvar os critérios da pesquisa.",
        },
        { status: 500 }
      );
    }

    // 3. Coloca a pesquisa na fila.
    // O worker executará a preparação e o processamento.
    const { data: job, error: jobError } = await supabase
      .from("research_jobs")
      .insert({
        research_id: research.id,
        user_id: user.id,
        status: "queued",
        current_stage: "pending",
        attempts: 0,
      })
      .select()
      .single();

    if (jobError || !job) {
      console.error(
        "Erro ao criar tarefa:",
        jobError
      );

      await supabase
        .from("researches")
        .delete()
        .eq("id", research.id)
        .eq("user_id", user.id);

      return NextResponse.json(
        {
          error:
            "Não foi possível colocar a pesquisa na fila.",
        },
        { status: 500 }
      );
    }

    // 4. Retorna imediatamente, sem executar o motor.
    return NextResponse.json(
      {
        success: true,
        message: "Pesquisa registrada e aguardando processamento.",
        research: {
          ...research,
          criteria: {
            countries,
            segments,
            period_start: periodStart,
            period_end: periodEnd,
            event_formats: eventFormats,
            ticket_types: ticketTypes,
            price_min: body.price_min ?? null,
            price_max: body.price_max ?? null,
            filters,
          },
        },
        job,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error(
      "Erro inesperado ao criar pesquisa:",
      error
    );

    return NextResponse.json(
      {
        error: "Erro interno ao registrar a pesquisa.",
      },
      { status: 500 }
    );
  }
}
