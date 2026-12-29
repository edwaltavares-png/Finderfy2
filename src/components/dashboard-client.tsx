
"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase/client";

type SearchRecord = {
  id: string;
  search_name: string | null;
  keywords: string | null;
  countries: string[] | null;
  event_formats: string[] | null;
  segments: string[] | null;
  period_start: string | null;
  period_end: string | null;
  price_min: number | null;
  price_max: number | null;
  search_status: string;
  filters: Record<string, unknown>;
  created_at: string;
  updated_at: string;
};

function splitValues(value: string): string[] {
  return value
    .split(/[,;]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function formatDate(date: string) {
  const parsedDate = new Date(date);

  if (Number.isNaN(parsedDate.getTime())) {
    return "Data não disponível";
  }

  return parsedDate.toLocaleString("pt-BR");
}

function formatPeriod(start: string | null, end: string | null) {
  if (!start && !end) return "Não informado";

  const format = (value: string) => {
    const [year, month, day] = value.split("-").map(Number);
    const parsed = new Date(year, month - 1, day);

    return Number.isNaN(parsed.getTime())
      ? "Data inválida"
      : parsed.toLocaleDateString("pt-BR");
  };

  if (start && end) {
    return `${format(start)} até ${format(end)}`;
  }

  if (start) return `A partir de ${format(start)}`;
  if (end) return `Até ${format(end)}`;

  return "Não informado";
}

function formatPrice(
  min: number | string | null | undefined,
  max: number | string | null | undefined
) {
  const format = (value: number | string) => {
    const number = Number(value);

    return Number.isFinite(number)
      ? number.toLocaleString("pt-BR", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })
      : null;
  };

  const minValue = min == null ? null : format(min);
  const maxValue = max == null ? null : format(max);

  if (!minValue && !maxValue) return "Não informado";

  if (minValue && maxValue) {
    return `${minValue} a ${maxValue} (moeda não definida)`;
  }

  if (minValue) return `A partir de ${minValue}`;
  if (maxValue) return `Até ${maxValue}`;

  return "Não informado";
}

function formatStatus(status: string | null | undefined) {
  const statuses: Record<string, string> = {
    created: "Criada",
    pending: "Pendente",
    queued: "Na fila",
    running: "Em andamento",
    processing: "Em processamento",
    completed: "Concluída",
    failed: "Falhou",
    cancelled: "Cancelada",
    awaiting_manual_research: "Aguardando pesquisa manual",
  };

  return statuses[status || ""] || status || "Não informado";
}

function isTestSearch(search: SearchRecord) {
  return (
    search.search_name === "TESTE DE ISOLAMENTO FINDERFY" ||
    search.keywords === "registro fictício para validar RLS"
  );
}

export default function Home() {
  const [language, setLanguage] = useState("PT");
  const [eventType, setEventType] = useState("Todos");
  const [country, setCountry] = useState("");
  const [segment, setSegment] = useState("");
  const [period, setPeriod] = useState("");

  const [userName, setUserName] = useState("");
  const [userEmail, setUserEmail] = useState("");

  const [searchCount, setSearchCount] = useState(0);
  const [producerCount, setProducerCount] = useState(0);
  const [eventCount, setEventCount] = useState(0);
  const [loadingStats, setLoadingStats] = useState(true);
  const [statsError, setStatsError] = useState("");

  const [searchHistory, setSearchHistory] = useState<SearchRecord[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [historyError, setHistoryError] = useState("");

  const [savingSearch, setSavingSearch] = useState(false);
  const [formMessage, setFormMessage] = useState("");
  const [formError, setFormError] = useState("");

  const [researchPrompt, setResearchPrompt] = useState("");
  const [showPromptModal, setShowPromptModal] = useState(false);
  const [copyMessage, setCopyMessage] = useState("");

  // Dados necessários para importar o retorno da pesquisa.
  const [activeResearchId, setActiveResearchId] = useState("");
  const [researchJson, setResearchJson] = useState("");
  const [importingResults, setImportingResults] = useState(false);
  const [importMessage, setImportMessage] = useState("");
  const [importError, setImportError] = useState("");

  const router = useRouter();

  useEffect(() => {
    let active = true;

    async function loadDashboard() {
      setLoadingStats(true);
      setLoadingHistory(true);
      setStatsError("");
      setHistoryError("");

      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (!active) return;

      if (userError || !user) {
        router.replace("/login");
        return;
      }

      const name =
        user.user_metadata?.full_name ||
        user.user_metadata?.name ||
        user.email?.split("@")[0] ||
        "Usuário";

      setUserName(name);
      setUserEmail(user.email || "");

      const [
        researchesCountResult,
        producersResult,
        eventsResult,
        historyResult,
      ] = await Promise.all([
        supabase
          .from("researches")
          .select("id", { count: "exact", head: true })
          .eq("user_id", user.id),

        supabase
          .from("user_producers")
          .select("id", { count: "exact", head: true })
          .eq("user_id", user.id),

        supabase
          .from("user_events")
          .select("id", { count: "exact", head: true })
          .eq("user_id", user.id),

        fetch("/api/researches", {
          method: "GET",
          cache: "no-store",
        })
          .then(async (response) => {
            const result = await response.json();

            if (!response.ok) {
              throw new Error(
                result.error || "Não foi possível carregar o histórico."
              );
            }

            return result;
          })
          .catch((error) => ({
            researches: null,
            error:
              error instanceof Error
                ? error.message
                : "Erro ao consultar o histórico.",
          })),
      ]);

      if (!active) return;

      const statsErrors = [
        researchesCountResult.error,
        producersResult.error,
        eventsResult.error,
      ].filter(Boolean);

      if (statsErrors.length > 0) {
        setStatsError(
          "Não foi possível carregar todos os indicadores. Verifique a conexão e as permissões do Supabase."
        );
      } else {
        setSearchCount(researchesCountResult.count ?? 0);
        setProducerCount(producersResult.count ?? 0);
        setEventCount(eventsResult.count ?? 0);
      }

      if (historyResult.error) {
        setHistoryError(historyResult.error);
      } else if (Array.isArray(historyResult.researches)) {
        setSearchHistory(historyResult.researches as SearchRecord[]);
      } else {
        setHistoryError("Não foi possível carregar o histórico de pesquisas.");
      }

      setLoadingStats(false);
      setLoadingHistory(false);
    }

    loadDashboard().catch((error) => {
      console.error("Erro ao carregar o painel:", error);

      if (active) {
        setStatsError(
          "Não foi possível carregar os indicadores do painel."
        );
        setHistoryError(
          error instanceof Error
            ? error.message
            : "Não foi possível carregar o histórico de pesquisas."
        );
        setLoadingStats(false);
        setLoadingHistory(false);
      }
    });

    return () => {
      active = false;
    };
  }, [router]);

  async function handleLogout() {
    const { error } = await supabase.auth.signOut();

    if (error) {
      alert("Não foi possível sair da conta. Tente novamente.");
      return;
    }

    router.replace("/login");
    router.refresh();
  }

  async function handleSaveSearch() {
    if (savingSearch) return;

    setSavingSearch(true);
    setFormMessage("");
    setFormError("");

    try {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError || !user) {
        router.replace("/login");
        return;
      }

      const countries = splitValues(country);
      const segments = splitValues(segment);

      const searchNameParts = [
        countries.length ? countries.join(", ") : "Global",
        segments.length ? segments.join(", ") : "",
      ].filter(Boolean);

      const searchName =
        `Pesquisa de eventos - ${searchNameParts.join(" - ")}`;

      const filters = {
        ticket_type: eventType,
        period_text: period.trim() || null,
        language,
      };

      const ticketTypes =
        eventType === "Todos" ? [] : [eventType];

      const response = await fetch("/api/researches", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name: searchName,
          countries,
          segments,
          event_formats: [],
          ticket_types: ticketTypes,
          period_start: null,
          period_end: null,
          price_min: null,
          price_max: null,
          filters,
        }),
      });

      const result = await response.json();

      if (response.status === 401) {
        router.replace("/login");
        return;
      }

      if (!response.ok || !result.success || !result.research) {
        setFormError(
          result.error ||
            "Não foi possível salvar a pesquisa. Tente novamente."
        );
        return;
      }

      const savedResearch = result.research;

      if (!result.preparation?.prompt) {
        setFormError(
          "A pesquisa foi salva, mas não foi possível gerar o prompt."
        );
        return;
      }

      setActiveResearchId(savedResearch.id);
      setResearchJson("");
      setImportMessage("");
      setImportError("");

      setResearchPrompt(result.preparation.prompt);
      setShowPromptModal(true);
      setCopyMessage("");

      const now =
        savedResearch.created_at || new Date().toISOString();

      const savedSearch: SearchRecord = {
        id: savedResearch.id,
        search_name: savedResearch.name,
        keywords: null,
        countries,
        event_formats: [],
        segments,
        period_start: null,
        period_end: null,
        price_min: null,
        price_max: null,
        search_status: savedResearch.status || "created",
        filters,
        created_at: now,
        updated_at: savedResearch.updated_at || now,
      };

      setSearchHistory((previous) =>
        [savedSearch, ...previous].slice(0, 20)
      );

      setSearchCount((previous) => previous + 1);

      setFormMessage(
        "Pesquisa registrada com sucesso! Os critérios foram salvos no seu histórico."
      );

      setCountry("");
      setSegment("");
      setPeriod("");
      setEventType("Todos");
    } catch (error) {
      console.error("Erro ao salvar pesquisa:", error);

      setFormError(
        error instanceof Error
          ? error.message
          : "Ocorreu um erro inesperado ao salvar a pesquisa."
      );
    } finally {
      setSavingSearch(false);
    }
  }

  async function handleCopyPrompt() {
    try {
      await navigator.clipboard.writeText(researchPrompt);
      setCopyMessage("Prompt copiado com sucesso.");
    } catch {
      setCopyMessage(
        "Não foi possível copiar automaticamente. Selecione e copie o texto."
      );
    }
  }

  async function handleImportResults() {
    if (importingResults) return;

    setImportMessage("");
    setImportError("");

    if (!activeResearchId) {
      setImportError(
        "Não foi possível identificar a pesquisa que receberá os resultados."
      );
      return;
    }

    if (!researchJson.trim()) {
      setImportError("Cole o JSON retornado pela pesquisa antes de importar.");
      return;
    }

    let parsedJson: unknown;

    try {
      parsedJson = JSON.parse(researchJson);
    } catch {
      setImportError(
        "O conteúdo não é um JSON válido. Verifique o texto e tente novamente."
      );
      return;
    }

    if (
      !parsedJson ||
      typeof parsedJson !== "object" ||
      !Array.isArray((parsedJson as { opportunities?: unknown }).opportunities)
    ) {
      setImportError(
        'O JSON precisa conter uma propriedade "opportunities" no formato de lista.'
      );
      return;
    }

    setImportingResults(true);

    try {
      const response = await fetch(
        `/api/researches/${activeResearchId}/import`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(parsedJson),
        }
      );

      const result = await response.json();

      if (response.status === 401) {
        router.replace("/login");
        return;
      }

      if (!response.ok || !result.success) {
        setImportError(
          result.error || "Não foi possível importar os resultados."
        );
        return;
      }

      const imported = Number(result.imported ?? 0);
      const rejected = Number(result.rejected ?? 0);
      const duplicates = Number(result.duplicates ?? 0);

      setImportMessage(
        `Importação concluída: ${imported} oportunidade(s) importada(s), ${rejected} rejeitada(s) e ${duplicates} duplicada(s).`
      );

      // Mantém o JSON disponível para conferência.
      // O modal permanece aberto para que o usuário veja o resultado.
    } catch (error) {
      console.error("Erro ao importar resultados:", error);

      setImportError(
        error instanceof Error
          ? error.message
          : "Ocorreu um erro inesperado durante a importação."
      );
    } finally {
      setImportingResults(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#f5f7fb] text-slate-800">
      <aside className="fixed left-0 top-0 hidden h-screen w-64 flex-col border-r border-slate-200 bg-white px-5 py-7 md:flex">
        <div className="mb-12">
          <div className="text-2xl font-bold tracking-tight text-blue-700">
            finderfy<span className="text-cyan-500">.</span>
          </div>

          <div className="mt-1 text-xs tracking-widest text-slate-400">
            EVENT FINDER AI
          </div>
        </div>

        <div className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
          Workspace
        </div>

        <nav className="space-y-2 text-sm">
          <div className="rounded-xl bg-blue-50 px-4 py-3 font-semibold text-blue-700">
            ▣ Pesquisa de eventos
          </div>

          <div className="rounded-xl px-4 py-3 text-slate-600">
            ♙ Produtores
          </div>

          <div className="rounded-xl px-4 py-3 text-slate-600">
            ▧ Histórico de pesquisas
          </div>

          <div className="rounded-xl px-4 py-3 text-slate-600">
            ✉ Contatos
          </div>

          <div className="rounded-xl px-4 py-3 text-slate-600">
            ⇩ Exportar resultados
          </div>
        </nav>

        <div className="mt-auto rounded-2xl bg-slate-50 p-4">
          <div className="text-sm font-semibold">Finderfy AI</div>

          <p className="mt-2 text-xs leading-5 text-slate-500">
            Descubra eventos e oportunidades de parceria em qualquer lugar
            do mundo.
          </p>
        </div>
      </aside>

      <main className="md:ml-64">
        <header className="flex h-20 items-center justify-between border-b border-slate-200 bg-white px-6 md:px-10">
          <div>
            <div className="font-semibold text-slate-800">
              Event Finder AI
            </div>

            <div className="text-xs text-slate-400">
              Pesquisa inteligente de eventos e produtores
            </div>
          </div>

          <div className="flex items-center gap-4">
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
            >
              <option value="PT">PT</option>
              <option value="EN">EN</option>
              <option value="ES">ES</option>
            </select>

            <button
              onClick={handleLogout}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50"
            >
              Sair
            </button>

            <div className="text-right">
              <div className="text-sm font-semibold text-slate-700">
                {userName || "Usuário"}
              </div>

              <div className="text-xs text-slate-400">
                {userEmail}
              </div>
            </div>
          </div>
        </header>

        <div className="mx-auto max-w-6xl px-6 py-10 md:px-10">
          <div className="mb-8">
            <div className="text-sm font-medium text-blue-600">
              INTELLIGENT EVENT DISCOVERY
            </div>

            <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
              Encontre oportunidades pelo mundo.
            </h1>

            <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-500">
              Descubra eventos, identifique produtores e encontre contatos
              comerciais para desenvolver novas parcerias.
            </p>
          </div>

          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="mb-6">
              <h2 className="text-lg font-semibold">
                Nova pesquisa
              </h2>

              <p className="mt-1 text-sm text-slate-500">
                Defina os critérios para encontrar eventos relevantes.
              </p>
            </div>

            <div className="grid gap-5 md:grid-cols-2">
              <div>
                <label className="mb-2 block text-sm font-medium">
                  País ou região
                </label>

                <input
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  placeholder="Ex.: Estados Unidos, Europa ou Todos"
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium">
                  Segmento de interesse
                </label>

                <input
                  value={segment}
                  onChange={(e) => setSegment(e.target.value)}
                  placeholder="Ex.: Marketing, IA, Empreendedorismo..."
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium">
                  Modalidade de ingresso
                </label>

                <select
                  value={eventType}
                  onChange={(e) => setEventType(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm"
                >
                  <option>Todos</option>
                  <option>Pagos</option>
                  <option>Gratuitos</option>
                  <option>Híbridos</option>
                  <option>Preço não localizado</option>
                </select>
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium">
                  Período dos eventos
                </label>

                <input
                  value={period}
                  onChange={(e) => setPeriod(e.target.value)}
                  placeholder="Ex.: Dezembro 2026 a Março 2027"
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-blue-500"
                />
              </div>
            </div>

            <div className="mt-7 flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-6">
              <p className="text-xs text-slate-400">
                Pesquisa global · Eventos digitais e presenciais
              </p>

              <button
                onClick={handleSaveSearch}
                disabled={savingSearch}
                className="rounded-xl bg-blue-700 px-7 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {savingSearch ? "Salvando..." : "✦ Iniciar pesquisa"}
              </button>
            </div>

            {formMessage && (
              <div className="mt-4 rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-700">
                {formMessage}
              </div>
            )}

            {formError && (
              <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                {formError}
              </div>
            )}
          </section>

          <section className="mt-8 grid gap-4 md:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="text-sm text-slate-500">
                Pesquisas realizadas
              </div>

              <div className="mt-3 text-3xl font-bold text-slate-800">
                {loadingStats ? "..." : searchCount}
              </div>

              <div className="mt-2 text-xs text-slate-400">
                Pesquisas da sua conta
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="text-sm text-slate-500">
                Produtores identificados
              </div>

              <div className="mt-3 text-3xl font-bold text-slate-800">
                {loadingStats ? "..." : producerCount}
              </div>

              <div className="mt-2 text-xs text-slate-400">
                Produtores da sua conta
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="text-sm text-slate-500">
                Eventos encontrados
              </div>

              <div className="mt-3 text-3xl font-bold text-slate-800">
                {loadingStats ? "..." : eventCount}
              </div>

              <div className="mt-2 text-xs text-slate-400">
                Eventos da sua conta
              </div>
            </div>
          </section>

          {statsError && (
            <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
              {statsError}
            </div>
          )}

          <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-slate-800">
                  Histórico de pesquisas
                </h2>

                <p className="mt-1 text-sm text-slate-500">
                  Últimas 20 pesquisas registradas na sua conta.
                </p>
              </div>

              <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700">
                {loadingHistory
                  ? "Carregando..."
                  : `${searchHistory.length} registros`}
              </span>
            </div>

            {historyError && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                {historyError}
              </div>
            )}

            {loadingHistory ? (
              <p className="py-8 text-center text-sm text-slate-400">
                Carregando histórico...
              </p>
            ) : !historyError && searchHistory.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center">
                <p className="font-medium text-slate-600">
                  Nenhuma pesquisa registrada.
                </p>

                <p className="mt-2 text-sm text-slate-400">
                  Suas pesquisas aparecerão aqui.
                </p>
              </div>
            ) : (
              !historyError && (
                <div className="space-y-3">
                  {searchHistory.map((search) => (
                    <div
                      key={search.id}
                      className="rounded-xl border border-slate-200 p-4 transition hover:border-blue-200"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-semibold text-slate-800">
                              {search.search_name || "Pesquisa sem nome"}
                            </h3>

                            {isTestSearch(search) && (
                              <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700">
                                Registro de teste
                              </span>
                            )}
                          </div>

                          <p className="mt-2 text-sm text-slate-500">
                            <span className="font-medium text-slate-600">
                              Palavras-chave:
                            </span>{" "}
                            {search.keywords || "Não informadas"}
                          </p>

                          <p className="mt-1 text-sm text-slate-500">
                            <span className="font-medium text-slate-600">
                              Países:
                            </span>{" "}
                            {search.countries?.length
                              ? search.countries.join(", ")
                              : "Não informados"}
                          </p>

                          <p className="mt-1 text-sm text-slate-500">
                            <span className="font-medium text-slate-600">
                              Formatos:
                            </span>{" "}
                            {search.event_formats?.length
                              ? search.event_formats.join(", ")
                              : "Não informados"}
                          </p>

                          <p className="mt-1 text-sm text-slate-500">
                            <span className="font-medium text-slate-600">
                              Segmentos:
                            </span>{" "}
                            {search.segments?.length
                              ? search.segments.join(", ")
                              : "Não informados"}
                          </p>

                          <p className="mt-1 text-sm text-slate-500">
                            <span className="font-medium text-slate-600">
                              Período:
                            </span>{" "}
                            {formatPeriod(
                              search.period_start,
                              search.period_end
                            )}
                            {typeof search.filters?.period_text === "string" &&
                              ` (${search.filters.period_text})`}
                          </p>

                          <p className="mt-1 text-sm text-slate-500">
                            <span className="font-medium text-slate-600">
                              Faixa de preço:
                            </span>{" "}
                            {formatPrice(
                              search.price_min,
                              search.price_max
                            )}
                          </p>

                          <p className="mt-1 text-sm text-slate-500">
                            <span className="font-medium text-slate-600">
                              Modalidade de ingresso:
                            </span>{" "}
                            {typeof search.filters?.ticket_type === "string"
                              ? search.filters.ticket_type
                              : "Não informada"}
                          </p>

                          <p className="mt-1 text-sm text-slate-500">
                            <span className="font-medium text-slate-600">
                              Situação:
                            </span>{" "}
                            {formatStatus(search.search_status)}
                          </p>
                        </div>

                        <div className="text-left text-xs text-slate-400 sm:text-right">
                          <div>Data da pesquisa</div>

                          <div className="mt-1 font-medium text-slate-600">
                            {formatDate(search.created_at)}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )
            )}
          </section>

          <div className="mt-10 rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
            <div className="text-3xl">⌕</div>

            <h3 className="mt-4 font-semibold text-slate-700">
              Seus resultados aparecerão aqui
            </h3>

            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-400">
              Depois de importar os resultados da pesquisa, eles poderão ser
              apresentados nesta área.
            </p>
          </div>

          <footer className="py-8 text-center text-xs text-slate-400">
            Finderfy AI · A project by Agência Connection
          </footer>
        </div>

        {showPromptModal && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="prompt-modal-title"
          >
            <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-200 px-6 py-5">
                <div>
                  <h2
                    id="prompt-modal-title"
                    className="text-lg font-semibold text-slate-900"
                  >
                    Pesquisa preparada
                  </h2>

                  <p className="mt-1 text-sm text-slate-500">
                    O banco foi consultado e o prompt está pronto para uso no ChatGPT.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setShowPromptModal(false)}
                  className="rounded-lg px-3 py-2 text-xl text-slate-500 hover:bg-slate-100"
                  aria-label="Fechar"
                >
                  ×
                </button>
              </div>

              <div className="overflow-y-auto p-6">
                <div className="mb-4 rounded-xl bg-blue-50 p-4 text-sm text-blue-800">
                  Copie o conteúdo abaixo e cole em uma nova mensagem nesta
                  conversa para realizar a pesquisa.
                </div>

                <textarea
                  readOnly
                  value={researchPrompt}
                  aria-label="Prompt completo da pesquisa"
                  className="min-h-[260px] w-full resize-y rounded-xl border border-slate-200 bg-slate-50 p-4 font-mono text-xs leading-6 text-slate-700 outline-none"
                />

                <div className="mt-8 border-t border-slate-200 pt-6">
                  <h3 className="text-base font-semibold text-slate-900">
                    Importar resultados da pesquisa
                  </h3>

                  <p className="mt-2 text-sm leading-6 text-slate-500">
                    Depois de executar o prompt e receber o JSON, cole a
                    resposta completa no campo abaixo. O Finderfy validará
                    os dados e importará somente as oportunidades aprovadas
                    pelas regras de qualificação.
                  </p>

                  <textarea
                    value={researchJson}
                    onChange={(e) => {
                      setResearchJson(e.target.value);
                      setImportMessage("");
                      setImportError("");
                    }}
                    placeholder='Cole aqui o JSON completo, começando por { e contendo a propriedade "opportunities"...'
                    aria-label="JSON com os resultados da pesquisa"
                    className="mt-4 min-h-[220px] w-full resize-y rounded-xl border border-slate-200 bg-white p-4 font-mono text-xs leading-6 text-slate-700 outline-none focus:border-blue-500"
                  />

                  {importError && (
                    <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                      {importError}
                    </div>
                  )}

                  {importMessage && (
                    <div className="mt-4 rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-700">
                      {importMessage}
                    </div>
                  )}

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                    <span className="text-xs text-slate-400">
                      A importação está vinculada a esta pesquisa.
                    </span>

                    <button
                      type="button"
                      onClick={handleImportResults}
                      disabled={importingResults || !researchJson.trim()}
                      className="rounded-xl bg-green-700 px-6 py-3 text-sm font-semibold text-white transition hover:bg-green-800 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {importingResults
                        ? "Importando..."
                        : "Importar resultados"}
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-6 py-4">
                <span className="text-sm text-slate-500">
                  {copyMessage}
                </span>

                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => setShowPromptModal(false)}
                    className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-medium text-slate-600 hover:bg-slate-50"
                  >
                    Fechar
                  </button>

                  <button
                    type="button"
                    onClick={handleCopyPrompt}
                    className="rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-700"
                  >
                    Copiar prompt
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
