# FINDERFY — CONTROLE TÉCNICO E CONTINUIDADE

Última atualização: 28/12/2026
Projeto: Finderfy — Event Finder AI
Empresa: Agência Connection
Repositório local: C:\Users\edwal\finderfy

Este documento é a referência obrigatória para a continuidade do desenvolvimento do Finderfy.

==================================================
1. REGRAS OBRIGATÓRIAS PARA O ASSISTENTE
==================================================

Antes de propor qualquer alteração:

1. Ler este documento.
2. Considerar o histórico recente do desenvolvimento.
3. Identificar o que já foi criado e concluído.
4. Conferir o conteúdo atual do arquivo que será alterado.
5. Nunca presumir que um arquivo não existe ou está vazio.
6. Nunca recriar arquivos já existentes.
7. Nunca substituir códigos completos sem necessidade técnica comprovada.
8. Não repetir consultas, auditorias ou configurações já concluídas.
9. Não criar soluções paralelas, arquivos duplicados ou retalhos.
10. Trabalhar diretamente no projeto existente pelo VS Code.
11. Dar instruções objetivas, com caminhos exatos.
12. Avançar para a próxima etapa sem esperar confirmação desnecessária.

Se não houver informação suficiente sobre um arquivo, solicitar somente o conteúdo necessário para aquela alteração.

Nunca afirmar que uma alteração foi realizada sem confirmação.

Quando houver dúvida sobre o estado de uma implementação, registrar como PENDENTE DE CONFIRMAÇÃO, não como inexistente.

==================================================
2. AMBIENTE TÉCNICO
==================================================

Projeto:
C:\Users\edwal\finderfy

Tecnologias:
- Next.js 16.5.3
- React 19.3.1
- TypeScript
- Tailwind CSS 4
- Supabase
- @supabase/ssr

Projeto Supabase:
Finderfy Connection

Hospedagem planejada:
Hostinger Business.

O servidor local já foi executado anteriormente com npm run dev.
Não solicitar reinicialização sem necessidade.

O usuário trabalha diretamente no VS Code e no terminal integrado do VS Code.
Não orientar o uso de Notepad ou editores externos.

==================================================
3. ARQUITETURA E DECISÕES APROVADAS
==================================================

O Finderfy é uma aplicação existente que deve ser aprimorada, não substituída por um novo projeto.

Fluxo desejado:

1. Usuário configura uma pesquisa.
2. Finderfy consulta primeiro seu próprio banco.
3. Identifica dados existentes que possam ser reaproveitados.
4. Verifica se os registros anteriores continuam válidos.
5. Evita entregar novamente oportunidades já apresentadas.
6. Prepara as instruções de pesquisa por IA.
7. Executa pesquisa real na internet por meio de IA com acesso à web.
8. Verifica informações e fontes.
9. Registra resultados e evidências.
10. Entrega os resultados e preserva o histórico.

RESTRIÇÕES DE PESQUISA:

- Não utilizar Tavily.
- Não utilizar Exa.
- Não utilizar Brave.
- Não substituir esses serviços por outro provedor de busca externo sem aprovação.
- Não simular resultados.
- Não inventar informações.
- Não marcar uma pesquisa como concluída se a execução real não aconteceu.

Objetivo de longo prazo: evitar dependência de APIs pagas ou cobranças por consulta.

IMPORTANTE:
Um prompt preparado não executa pesquisa na internet sozinho.
A execução automática exige um mecanismo de IA com acesso à web.
Não afirmar que o ChatGPT desta conversa pode ser chamado diretamente pelo botão do site.

==================================================
4. REGRAS DE QUALIDADE DOS RESULTADOS
==================================================

Uma oportunidade é formada por produtor/empresa e evento ou lançamento com data de início definida.

Informações não confirmadas devem ser identificadas como:
- Não localizado.
- Não confirmado.

Tipos de ingresso:
- Pago.
- Gratuito.
- Híbrido.

Para eventos pagos, o preço confirmado é obrigatório.

Não inferir preços, moedas, datas, emails ou dados de contato.

Emails:
- Buscar prioritariamente em fontes oficiais.
- Preservar o endereço exatamente como publicado.
- Registrar a fonte e seu link.
- Nunca inventar ou deduzir emails.
- Quando não encontrado, informar "Não localizado".

Priorizar resultados completos e verificáveis.

==================================================
5. BANCO DE DADOS
==================================================

Tabelas identificadas no projeto:

- profiles
- searches
- producers
- events
- contacts
- sources
- source_evidence
- user_events
- user_producers
- user_event_searches
- researches
- research_criteria
- research_results
- research_jobs

Estruturas adicionais já criadas:

source_evidence:
Registra evidências associadas às fontes.

researches:
Identifica e controla pesquisas.

research_criteria:
Armazena os critérios de cada pesquisa.

research_results:
Armazena os resultados entregues.

research_jobs:
Controla o processamento das pesquisas.

A função SQL claim_research_job() já foi criada no Supabase.
Utiliza FOR UPDATE SKIP LOCKED e acesso restrito a service_role.

Não recriar tabelas, políticas ou funções sem verificar a estrutura atual e demonstrar a necessidade.

RLS:
As tabelas novas possuem políticas de acesso vinculadas ao usuário por auth.uid() = user_id.

==================================================
6. ARQUIVOS IMPORTANTES DO PROJETO
==================================================

Arquivos identificados:

src/lib/supabase/admin.ts

src/lib/event-research/database-first.ts

src/lib/event-research/research-prompt.ts

src/lib/event-research/research-engine.ts

src/lib/event-research/types.ts

src/lib/event-research/candidate-factory.ts

src/lib/event-research/qualification.ts

src/lib/event-research/page-analyzer.ts

src/app/api/researches/route.ts

IMPORTANTE SOBRE O ESTADO DOS ARQUIVOS:

- database-first.ts já foi criado e ajustado. O usuário confirmou a conclusão.
- research-prompt.ts já foi criado. O usuário confirmou que estava pronto.
- research-engine.ts já existe há bastante tempo e recebeu diversos ajustes anteriores.
- NÃO recriar research-engine.ts.
- NÃO substituir esses arquivos por versões genéricas sem examinar o código atual.
- A existência dos arquivos não significa que toda a integração esteja concluída.

src/lib/supabase/admin.ts já contém o cliente administrativo Supabase usando service_role em ambiente de servidor.

Variáveis de ambiente já configuradas anteriormente:
- SUPABASE_SERVICE_ROLE_KEY
- WORKER_SECRET

Nunca expor essas chaves em código cliente, documentos públicos ou respostas.

==================================================
7. ESTADO ATUAL DO DESENVOLVIMENTO
==================================================

ESTRUTURAS JÁ CRIADAS OU CONFIGURADAS:

- Banco de dados e tabelas principais.
- Tabela source_evidence.
- Tabelas researches, research_criteria e research_results.
- Tabela research_jobs.
- Função claim_research_job().
- Cliente administrativo Supabase.
- Módulo database-first.
- Módulo research-prompt.
- Motor research-engine existente e ajustado anteriormente.

PONTO DE CONTINUIDADE:

O trabalho estava avançando para a integração do motor de pesquisa com a fila research_jobs.

Não presumir que essa integração esteja ausente ou concluída.
Conferir o código atual e continuar do ponto real.

PONTOS QUE PRECISAM SER CONFIRMADOS NO CÓDIGO:

- Integração entre os módulos existentes.
- Entrada efetiva do processamento pela fila.
- Execução real da pesquisa por IA com acesso à web.
- Persistência dos resultados e evidências.
- Atualização correta dos estados de processamento.
- Tratamento de falhas e retomada de tarefas.

Não fazer auditoria geral para responder a essas questões.
Investigar somente o necessário para implementar a próxima etapa.

==================================================
8. CAPACIDADE E PROCESSAMENTO
==================================================

Meta inicial:
Aproximadamente 20 pesquisas simultâneas independentes.

Requisitos:
- Fila de processamento.
- Controle de concorrência.
- Isolamento entre usuários.
- Prevenção de execução duplicada.
- Retomada de tarefas interrompidas.
- Controle de tentativas.
- Tratamento de falhas.
- Preservação do histórico.

A solução deve considerar os recursos disponíveis na Hostinger Business e no Supabase.

==================================================
9. PROCEDIMENTO PARA CADA ETAPA
==================================================

Antes de cada implementação:

1. Identificar o próximo objetivo concreto.
2. Conferir somente os arquivos diretamente envolvidos.
3. Preservar o código e as decisões anteriores.
4. Implementar a alteração necessária.
5. Informar exatamente o arquivo e o local da alteração.
6. Atualizar este documento após a conclusão confirmada.

Ao concluir uma etapa, registrar:

- Data da conclusão.
- Arquivos criados.
- Arquivos alterados.
- Alterações no banco.
- Resultado efetivamente obtido.
- Pendências restantes.
- Próxima etapa exata.

Não registrar como concluído algo que apenas foi planejado.

==================================================
10. PRÓXIMA ETAPA
==================================================

Retomar a integração do motor existente com a fila research_jobs.

Não criar outro motor.
Não recriar arquivos.
Não recomeçar a configuração do banco.
Não voltar às auditorias já realizadas.

Primeiro identificar o ponto de entrada real do processamento existente e integrar a próxima etapa preservando o trabalho anterior.

==================================================
11. REGRA FINAL
==================================================

A prioridade é fazer o Finderfy funcionar de verdade.

Não produzir código apenas para aparentar progresso.
Não criar soluções paralelas.
Não repetir trabalho.
Não alterar o que já funciona sem justificativa.

Em qualquer nova conversa sobre o Finderfy, consultar este documento antes de orientar alterações.

Este documento deve ser atualizado continuamente e permanecer dentro da pasta docs do projeto.
