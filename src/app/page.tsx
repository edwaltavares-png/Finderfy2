
"use client";

import { useState } from "react";

export default function Home() {
  const [language, setLanguage] = useState("PT");
  const [eventType, setEventType] = useState("Todos");
  const [country, setCountry] = useState("");
  const [segment, setSegment] = useState("");
  const [period, setPeriod] = useState("");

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
            ◈ Pesquisa de eventos
          </div>
          <div className="rounded-xl px-4 py-3 text-slate-600">
            ♙ Produtores
          </div>
          <div className="rounded-xl px-4 py-3 text-slate-600">
            ▤ Histórico de pesquisas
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
            <div className="font-semibold text-slate-800">Event Finder AI</div>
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
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-blue-100 font-semibold text-blue-700">
              U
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
              <h2 className="text-lg font-semibold">Nova pesquisa</h2>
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
                onClick={() => alert("A pesquisa será conectada ao Finderfy AI nas próximas etapas.")}
                className="rounded-xl bg-blue-700 px-7 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-800"
              >
                ✦ Iniciar pesquisa
              </button>
            </div>
          </section>

          <section className="mt-8 grid gap-4 md:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="text-sm text-slate-500">Pesquisas realizadas</div>
              <div className="mt-3 text-3xl font-bold text-slate-800">—</div>
              <div className="mt-2 text-xs text-slate-400">Aguardando dados</div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="text-sm text-slate-500">Produtores identificados</div>
              <div className="mt-3 text-3xl font-bold text-slate-800">—</div>
              <div className="mt-2 text-xs text-slate-400">Aguardando dados</div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="text-sm text-slate-500">Oportunidades comerciais</div>
              <div className="mt-3 text-3xl font-bold text-slate-800">—</div>
              <div className="mt-2 text-xs text-slate-400">Aguardando dados</div>
            </div>
          </section>

          <div className="mt-10 rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
            <div className="text-3xl">⌕</div>
            <h3 className="mt-4 font-semibold text-slate-700">
              Seus resultados aparecerão aqui
            </h3>
            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-400">
              Depois de conectar o mecanismo de pesquisa, você poderá
              visualizar eventos, produtores, preços, datas e contatos.
            </p>
          </div>

          <footer className="py-8 text-center text-xs text-slate-400">
            Finderfy AI · A project by Agência Connection
          </footer>
        </div>
      </main>
    </div>
  );
}
