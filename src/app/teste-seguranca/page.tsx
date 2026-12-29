
"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/client";

type RecordItem = {
  id: string;
  name: string;
};

type ProducerLink = {
  id: string;
  producer_id: string;
  user_id: string;
  commercial_status: string;
};

const ACCOUNT_A = "bffe8cd6-dc7b-4951-88de-1b3bf06467a1";
const ACCOUNT_B = "b2ba62b3-17ac-444b-976c-6ef62baa608e";

const ACCOUNT_B_SEARCH_ID =
  "bc0b4cb5-7720-48f1-98c8-872841d91076";

const TEST_PRODUCER_ID =
  "ba5e91e9-58d0-4d44-88cd-e02ce1a40e65";

export default function TesteSegurancaPage() {
  const [email, setEmail] = useState("");
  const [userId, setUserId] = useState("");
  const [producers, setProducers] = useState<RecordItem[]>([]);
  const [events, setEvents] = useState<RecordItem[]>([]);
  const [producerLinks, setProducerLinks] = useState<ProducerLink[]>([]);
  const [message, setMessage] = useState("Carregando...");
  const [loading, setLoading] = useState(false);

  const getAuthenticatedUser = useCallback(async () => {
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error || !user) {
      throw new Error("Usuário não autenticado.");
    }

    if (user.id !== ACCOUNT_A) {
      throw new Error(
        "Este diagnóstico deve ser executado somente na Conta A."
      );
    }

    return user;
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setMessage("Atualizando consultas...");

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        throw new Error("Usuário não autenticado.");
      }

      setEmail(user.email ?? "");
      setUserId(user.id);

      const { data: producerData, error: producerError } =
        await supabase
          .from("producers")
          .select("id, name")
          .order("created_at", { ascending: false });

      if (producerError) throw producerError;

      const { data: eventData, error: eventError } =
        await supabase
          .from("events")
          .select("id, name")
          .order("created_at", { ascending: false });

      if (eventError) throw eventError;

      const { data: linkData, error: linkError } =
        await supabase
          .from("user_producers")
          .select("id, producer_id, user_id, commercial_status")
          .order("created_at", { ascending: false });

      if (linkError) throw linkError;

      setProducers(producerData ?? []);
      setEvents(eventData ?? []);
      setProducerLinks(linkData ?? []);

      setMessage("Consultas concluídas com sucesso.");
    } catch (error) {
      const detail =
        error instanceof Error ? error.message : "Erro desconhecido.";

      setMessage("Erro ao carregar dados: " + detail);
    } finally {
      setLoading(false);
    }
  }, []);

  function classifyError(
    error: { code?: string; message: string },
    testName: string
  ) {
    if (
      error.code === "42501" ||
      error.message.toLowerCase().includes("row-level security")
    ) {
      setMessage(
        `BLOQUEIO RLS CONFIRMADO em ${testName}: operação recusada pelo banco por falta de autorização.`
      );
      return;
    }

    if (error.code === "23503") {
      setMessage(
        `BLOQUEIO POR CHAVE ESTRANGEIRA em ${testName}: isso não comprova isoladamente o RLS.`
      );
      return;
    }

    if (error.code === "23505") {
      setMessage(
        `CONFLITO DE UNICIDADE em ${testName}: já existe um registro com essa combinação.`
      );
      return;
    }

    setMessage(
      `RESULTADO INCONCLUSIVO em ${testName}. Código: ${
        error.code ?? "não informado"
      } | ${error.message}`
    );
  }

  async function testSearchesVisibility() {
    if (loading) return;

    setLoading(true);
    setMessage("Verificando leitura da pesquisa da Conta B...");

    try {
      await getAuthenticatedUser();

      const { data, error } = await supabase
        .from("searches")
        .select("id")
        .eq("id", ACCOUNT_B_SEARCH_ID)
        .maybeSingle();

      if (error) {
        classifyError(error, "SELECT searches");
        return;
      }

      if (data) {
        setMessage(
          "FALHA DE ISOLAMENTO: a Conta A conseguiu visualizar uma pesquisa da Conta B."
        );
        return;
      }

      setMessage(
        "A pesquisa conhecida da Conta B não ficou visível para a Conta A. Resultado compatível com o isolamento por RLS."
      );
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Erro desconhecido."
      );
    } finally {
      setLoading(false);
    }
  }

  async function testUserEventsVisibility() {
    if (loading) return;

    setLoading(true);
    setMessage("Verificando leitura de user_events da Conta B...");

    try {
      await getAuthenticatedUser();

      const { data, error } = await supabase
        .from("user_events")
        .select("id")
        .eq("user_id", ACCOUNT_B)
        .limit(1);

      if (error) {
        classifyError(error, "SELECT user_events");
        return;
      }

      if (data && data.length > 0) {
        setMessage(
          "FALHA DE ISOLAMENTO: foram encontrados registros de user_events da Conta B."
        );
        return;
      }

      setMessage(
        "Nenhum registro de user_events da Conta B ficou visível. Sem um registro conhecido dessa conta, o resultado é inconclusivo quanto ao RLS."
      );
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Erro desconhecido."
      );
    } finally {
      setLoading(false);
    }
  }

  async function testUserEventSearchesVisibility() {
    if (loading) return;

    setLoading(true);
    setMessage("Verificando leitura de user_event_searches da Conta B...");

    try {
      await getAuthenticatedUser();

      const { data, error } = await supabase
        .from("user_event_searches")
        .select("id")
        .eq("user_id", ACCOUNT_B)
        .limit(1);

      if (error) {
        classifyError(error, "SELECT user_event_searches");
        return;
      }

      if (data && data.length > 0) {
        setMessage(
          "FALHA DE ISOLAMENTO: foram encontrados vínculos da Conta B."
        );
        return;
      }

      setMessage(
        "Nenhum vínculo da Conta B ficou visível. Sem um registro conhecido dessa conta, o resultado é inconclusivo quanto ao RLS."
      );
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Erro desconhecido."
      );
    } finally {
      setLoading(false);
    }
  }

  async function testUserProducersVisibility() {
    if (loading) return;

    setLoading(true);
    setMessage("Verificando leitura de user_producers da Conta B...");

    try {
      await getAuthenticatedUser();

      const { data, error } = await supabase
        .from("user_producers")
        .select("id")
        .eq("user_id", ACCOUNT_B)
        .limit(1);

      if (error) {
        classifyError(error, "SELECT user_producers");
        return;
      }

      if (data && data.length > 0) {
        setMessage(
          "FALHA DE ISOLAMENTO: foram encontrados vínculos de produtores da Conta B."
        );
        return;
      }

      setMessage(
        "Nenhum vínculo da Conta B ficou visível. Sem um registro conhecido dessa conta, o resultado é inconclusivo quanto ao RLS."
      );
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Erro desconhecido."
      );
    } finally {
      setLoading(false);
    }
  }

  async function testUserProducersInsert() {
    if (loading) return;

    setLoading(true);
    setMessage("Testando INSERT em user_producers...");

    try {
      await getAuthenticatedUser();

      const { error } = await supabase
        .from("user_producers")
        .insert({
          user_id: ACCOUNT_B,
          producer_id: TEST_PRODUCER_ID,
          commercial_status: "Novo produtor",
          notes: "Teste de isolamento de segurança Finderfy",
        });

      if (error) {
        classifyError(error, "user_producers");
        return;
      }

      setMessage(
        "ATENÇÃO: o INSERT em user_producers foi aceito. Um registro permanente pode ter sido criado para a Conta B. NÃO REPITA ESTE TESTE."
      );
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Erro desconhecido."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadData();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [loadData]);

  return (
    <main className="min-h-screen bg-slate-950 p-8 text-white">
      <div className="mx-auto max-w-4xl space-y-6">
        <h1 className="text-2xl font-bold">
          Diagnóstico de segurança Finderfy
        </h1>

        <section className="space-y-4 rounded-xl bg-slate-900 p-5">
          <p>
            <strong>Conta autenticada:</strong> {email}
          </p>

          <p className="break-all">
            <strong>ID:</strong> {userId}
          </p>

          <p className="rounded-lg bg-slate-800 p-3">{message}</p>

          <h2 className="text-lg font-semibold">
            Testes de leitura (SELECT)
          </h2>

          <div className="flex flex-wrap gap-3">
            <button
              onClick={testSearchesVisibility}
              disabled={loading || !userId}
              className="rounded-lg bg-blue-700 px-5 py-3 font-semibold disabled:opacity-50"
            >
              Verificar leitura de searches
            </button>

            <button
              onClick={testUserEventsVisibility}
              disabled={loading || !userId}
              className="rounded-lg bg-blue-700 px-5 py-3 font-semibold disabled:opacity-50"
            >
              Verificar leitura de user_events
            </button>

            <button
              onClick={testUserEventSearchesVisibility}
              disabled={loading || !userId}
              className="rounded-lg bg-blue-700 px-5 py-3 font-semibold disabled:opacity-50"
            >
              Verificar leitura de user_event_searches
            </button>

            <button
              onClick={testUserProducersVisibility}
              disabled={loading || !userId}
              className="rounded-lg bg-blue-700 px-5 py-3 font-semibold disabled:opacity-50"
            >
              Verificar leitura de user_producers
            </button>
          </div>

          <h2 className="text-lg font-semibold">
            Teste de inserção (INSERT)
          </h2>

          <button
            onClick={testUserProducersInsert}
            disabled={loading || !userId}
            className="rounded-lg bg-orange-700 px-5 py-3 font-semibold disabled:opacity-50"
          >
            Testar isolamento de user_producers
          </button>

          <h2 className="text-lg font-semibold">
            Testes anteriores confirmados
          </h2>

          <ul className="list-disc space-y-1 pl-6 text-sm">
            <li>INSERT em searches: RLS confirmado.</li>
            <li>INSERT em user_events: RLS confirmado.</li>
            <li>INSERT em user_event_searches: RLS confirmado.</li>
          </ul>

          <h2 className="text-lg font-semibold">
            UPDATE e DELETE
          </h2>

          <p className="text-sm text-amber-300">
            Não executados nesta página para evitar modificar ou excluir
            registros reais. As políticas e os privilégios dessas operações
            devem ser verificados separadamente no SQL Editor.
          </p>

          <button
            onClick={loadData}
            disabled={loading}
            className="rounded-lg border border-slate-500 px-5 py-3 disabled:opacity-50"
          >
            Atualizar consultas
          </button>

          <p className="text-sm text-amber-300">
            Atenção: o teste de INSERT em user_producers poderá criar um
            registro permanente se o banco aceitar a operação. Não repita
            o teste se isso acontecer.
          </p>
        </section>

        <section className="space-y-3 rounded-xl bg-slate-900 p-5">
          <h2 className="text-lg font-semibold">
            Produtores centrais visíveis
          </h2>

          <p>Total encontrado: {producers.length}</p>

          {producers.map((item) => (
            <div key={item.id} className="rounded-lg bg-slate-800 p-4">
              <p>{item.name}</p>
              <p className="break-all text-sm">ID: {item.id}</p>
            </div>
          ))}

          {producers.length === 0 && (
            <p>Nenhum produtor encontrado.</p>
          )}
        </section>

        <section className="space-y-3 rounded-xl bg-slate-900 p-5">
          <h2 className="text-lg font-semibold">
            Eventos centrais visíveis
          </h2>

          <p>Total encontrado: {events.length}</p>

          {events.map((item) => (
            <div key={item.id} className="rounded-lg bg-slate-800 p-4">
              <p>{item.name}</p>
              <p className="break-all text-sm">ID: {item.id}</p>
            </div>
          ))}

          {events.length === 0 && (
            <p>Nenhum evento encontrado.</p>
          )}
        </section>

        <section className="space-y-3 rounded-xl bg-slate-900 p-5">
          <h2 className="text-lg font-semibold">
            Vínculos de produtores visíveis para esta conta
          </h2>

          <p>Total encontrado: {producerLinks.length}</p>

          {producerLinks.map((item) => (
            <div key={item.id} className="rounded-lg bg-slate-800 p-4">
              <p className="break-all">
                ID do produtor: {item.producer_id}
              </p>

              <p className="break-all">
                ID do proprietário: {item.user_id}
              </p>

              <p>Status: {item.commercial_status}</p>
            </div>
          ))}

          {producerLinks.length === 0 && (
            <p>Nenhum vínculo encontrado.</p>
          )}
        </section>
      </div>
    </main>
  );
}
