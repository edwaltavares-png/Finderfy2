
import "server-only";

import { findExistingResearchData } from "./database-first";

type ResearchCriteria = {
  name?: string;
  countries?: string[];
  segments?: string[];
  period_start?: string | null;
  period_end?: string | null;
  event_formats?: string[];
  ticket_types?: string[];
  price_min?: number | null;
  price_max?: number | null;
  filters?: Record<string, unknown>;
};

type ExistingData = Awaited<
  ReturnType<typeof findExistingResearchData>
>;

export function buildResearchPrompt(
  criteria: ResearchCriteria,
  existingData: ExistingData
): string {
  const instructions = {
    objective:
      "Encontrar oportunidades comerciais reais constituídas por um produtor ou empresa e um evento, lançamento ou experiência com data de início definida.",

    research_name: criteria.name ?? "Nova pesquisa",

    criteria: {
      countries: criteria.countries ?? [],
      segments: criteria.segments ?? [],
      period: {
        start: criteria.period_start ?? null,
        end: criteria.period_end ?? null,
      },
      event_formats: criteria.event_formats ?? [],
      ticket_types: criteria.ticket_types ?? [],
      price_min: criteria.price_min ?? null,
      price_max: criteria.price_max ?? null,
      filters: criteria.filters ?? {},
    },

    existing_database_data: existingData.candidates.map(
      (candidate) => ({
        producer: candidate.producer,
        event: candidate.event,
        user_event: candidate.userEvent,
        contacts: candidate.contacts,
        sources: candidate.sources,
        verification_notes: candidate.verificationNotes,
        status: "LEAD_TO_RECHECK_NOT_AUTOMATICALLY_CONFIRMED",
      })
    ),

    database_summary: {
      records_found: existingData.totalFound,
      previously_delivered_excluded:
        existingData.excludedPreviouslyDelivered,
      criteria_not_applied:
        existingData.criteriaNotApplied,
    },
  };

  return `
Você é o mecanismo de pesquisa e verificação do Finderfy.

OBJETIVO

Encontrar oportunidades comerciais reais na internet, obedecendo rigorosamente aos critérios fornecidos.

REGRAS OBRIGATÓRIAS

1. Pesquise na web e consulte páginas reais e acessíveis.
2. Priorize sites oficiais dos produtores e organizadores.
3. Não invente eventos, produtores, datas, preços, emails ou URLs.
4. Não complete informações por dedução ou suposição.
5. Cada informação apresentada deve ter sua própria evidência e URL de origem.
6. Diferencie informação confirmada de informação não localizada.
7. Não considere páginas de agregadores como comprovação suficiente quando houver fonte oficial disponível.
8. Não reapresente oportunidades já entregues ao usuário.
9. Um produtor pode ter vários eventos diferentes.
10. Não confunda data de publicação, inscrição ou encerramento com data de início do evento.
11. Para eventos pagos, o preço precisa estar publicado e confirmado.
12. Preserve o preço e a moeda exatamente como publicados.
13. Emails devem ser encontrados em páginas públicas. Nunca deduza endereços de email.
14. Se não encontrar uma informação, informe "Não localizado".
15. Não invente fontes ou evidências.
16. Não apresente oportunidades incompletas como qualificadas.
17. Respeite todos os filtros adicionais recebidos, incluindo período textual e idioma.
18. Se algum critério não puder ser aplicado, informe essa limitação no resumo.
19. Não substitua oportunidades já entregues por registros incompletos apenas para atingir uma quantidade.
20. Priorize produtores profissionais, empresas, palestrantes, mentores, autores, empreendedores e organizadores independentes com atuação comercial própria.
21. Não trate universidades e instituições de ensino como produtores-alvo.
22. Cada oportunidade deve corresponder a um evento ou experiência real com data de início definida.
23. Eventos gratuitos não precisam apresentar preço. Eventos pagos precisam ter preço e moeda confirmados.
24. Preserve as evidências históricas. Informações atuais devem ser verificadas em fontes atuais.

DADOS JÁ EXISTENTES

Os registros abaixo são pistas encontradas no banco do Finderfy.

Eles não devem ser considerados automaticamente atualizados ou confirmados. Verifique suas informações nas fontes atuais.

CRITÉRIOS E DADOS:

${JSON.stringify(instructions, null, 2)}

PESQUISA COMPLEMENTAR

Procure novas oportunidades que correspondam aos critérios.

Também investigue informações faltantes dos registros existentes, sem substituir evidências históricas por dados presumidos.

Não reapresente oportunidades já entregues ao usuário.

Não invente oportunidades para completar uma quantidade desejada.

FORMATO DA RESPOSTA

Retorne exclusivamente JSON válido, sem Markdown, com esta estrutura:

{
  "opportunities": [
    {
      "producer_name": {
        "value": null,
        "status": "confirmed",
        "source_url": null,
        "evidence": null
      },
      "event_name": {
        "value": null,
        "status": "confirmed",
        "source_url": null,
        "evidence": null
      },
      "country": {
        "value": null,
        "status": "confirmed",
        "source_url": null,
        "evidence": null
      },
      "city": {
        "value": null,
        "status": "confirmed",
        "source_url": null,
        "evidence": null
      },
      "start_date": {
        "value": null,
        "status": "confirmed",
        "source_url": null,
        "evidence": null
      },
      "end_date": {
        "value": null,
        "status": "unconfirmed",
        "source_url": null,
        "evidence": null
      },
      "ticket_type": {
        "value": null,
        "status": "confirmed",
        "source_url": null,
        "evidence": null
      },
      "ticket_price": {
        "value": null,
        "currency": null,
        "status": "confirmed",
        "source_url": null,
        "evidence": null
      },
      "event_format": {
        "value": null,
        "status": "confirmed",
        "source_url": null,
        "evidence": null
      },
      "official_url": {
        "value": null,
        "status": "confirmed",
        "source_url": null,
        "evidence": null
      },
      "contact_email": {
        "value": null,
        "status": "not_found",
        "source_url": null,
        "evidence": null
      }
    }
  ],
  "search_summary": {
    "sources_consulted": [],
    "opportunities_found": 0,
    "opportunities_qualified": 0,
    "limitations": []
  }
}

REGRAS DE PREENCHIMENTO

- Use apenas os estados "confirmed", "unconfirmed" e "not_found".
- Nunca declare uma informação como confirmada sem evidência real.
- Cada campo confirmado deve conter sua própria URL e evidência.
- Para informações não encontradas, use value null e status "not_found".
- Para eventos gratuitos, informe ticket_type como "Gratuito" e não exija preço.
- Para eventos pagos, preço e moeda devem estar confirmados.
- Não invente valores para preencher os campos.
- Não inclua oportunidades que não atendam aos critérios mínimos de qualificação.
- O JSON deve ser válido e poder ser processado diretamente por uma aplicação.

`;
}
