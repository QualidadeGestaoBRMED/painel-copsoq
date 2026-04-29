# BRH-Q&G-PO-008 - Fluxo Pipe Roadmap NR-01 (Pipefy)

Este documento consolida o entendimento do fluxo **BRH-Q&G-PO-008 (Pipe Roadmap NR-01)** com base em:
- Diagrama `BRH-Q&G-PO-008 - Pipe Roadmap NR-01.drawio.png`
- Implementação atual do painel (`sync-dashboard.use-case`, `pipefy-row.service`, `dashboard-metrics.service`, constants e queries)

## 1) Objetivo do fluxo

O processo organiza a entrega de demandas NR-01 em um **card pai** no Pipefy, com possíveis **cards filhos** por tipo de demanda:
- `RDT`
- `AEP`
- `AET`
- `Ajuste PGR - Alteração`

O fluxo cobre desde a abertura e triagem até finalização, com tratamento de pendências documentais, visitas externas, pesquisa COPSOQ, elaboração técnica, controle de qualidade e retorno do cliente.

## 2) Estrutura macro do diagrama

### Trilhas de Suporte
- `Formulário inicial (Suporte)`
- `Análise Contratual (Suporte)`
- `Pendência Atendimento (Suporte)`
- `Aguardando Retorno do Cliente (Suporte)`
- `Demanda finalizada Cliente (Suporte)`

### Trilhas de Segurança
- `Triagem técnica (Segurança)`
- `Agendamento de visita externa (Segurança)`
- `Aguardando Relatórios (Segurança)`
- `Demandas Aprovadas (Segurança)`
- `Demanda em Elaboração (Segurança)`
- `Controle de qualidade (Segurança)`
- `Rejeitados pelo controle de qualidade (Segurança)`
- `Aguardando apresentação ao cliente (Segurança)`
- `PGR Reprovado pelo Cliente (Segurança)`
- `Enviar demandas para próxima área (Segurança)`

## 3) Fluxo ponta a ponta (resumo operacional)

## 3.1 Entrada e criação do card pai
1. Abertura da solicitação NR-01.
2. Preenchimento do formulário inicial.
3. Anexo de documentos obrigatórios.
4. Abertura do card pai NR-01.

## 3.2 Análise contratual e criação de filhos
Na análise contratual, o fluxo pode criar filhos especializados (vínculos do diagrama):
- `Vínculo 4`: criação de filho `RDT`
- `Vínculo 6`: criação de filho `AEP`
- `Vínculo 8`: criação de filho `AET`
- `Vínculo 10`: criação de filho `Ajuste PGR - Alteração`

## 3.3 Triagem técnica
A triagem técnica avalia documentação e classifica tipo:
- `Vínculo 1`: triagem técnica do card pai
- `Vínculo 5`: triagem técnica RDT
- `Vínculo 7`: triagem técnica AEP
- `Vínculo 9`: triagem técnica AET
- `Vínculo 11`: triagem técnica Ajuste PGR

Decisão chave: **documentação completa?**
- Se **não**, retorna para pendência/cliente.
- Se **sim**, segue para execução por tipo.

## 3.4 Ciclo de pendência com cliente
Quando falta documentação:
1. Solicita pendências ao cliente (`Pendência Atendimento`, vínculo 2).
2. Move para `Aguardando retorno do cliente`.
3. Recebe documentos pendentes.
4. Reenvia para triagem técnica (`Vínculo 3`).

Também há retorno para pendência por falta de resposta/ajustes de apresentação (no diagrama aparece como `Vínculo 13 - Retornar para Pendência Atendimento`).

## 3.5 Caminho RDT
- Após triagem e validações, demanda RDT pode finalizar direto em `Demanda Finalizada (RDT)` (ex.: `Vínculo 15` no diagrama).

## 3.6 Caminho AEP / AET
Fluxo inclui, conforme aplicável:
1. Agendar visita externa.
2. Realizar visita externa.
3. Entradas de pesquisa COPSOQ / atividades externas.
4. Esperas controladas por SLA (ex.: marcos de 5 dias e 10 dias úteis no desenho).
5. Produção técnica (`Elaborar AEP` / `Elaborar AET`) com templates de referência indicados no diagrama.
6. Controle de qualidade.
7. Se aprovado, encaminha para apresentação ao cliente.
8. Se reprovado no CQ, volta para correção e novo ciclo.

## 3.7 Aprovação final e encerramento
- Com aprovação do cliente, segue para `Finalização do Roadmap NR-01` (`Vínculo 12`) e fim do processo.
- Para `Ajuste PGR - Alteração`, o fluxo próprio encerra em `Demanda Finalizada (Ajuste PGR - Alteração)` (marcado no diagrama como `Vínculo 18`).

## 4) Como o painel implementa esse fluxo hoje

## 4.1 Descoberta de cards no Pipefy
A sincronização do painel:
1. Faz health check na API Pipefy.
2. Varre fases configuradas (`PHASE_IDS`) do pipe principal.
3. Filtra apenas cards do documento `ROADMAP NR 01`.
4. Carrega detalhes do card (histórico de fases + filhos).
5. Em paralelo, varre cards COPSOQ para snapshot de pesquisa/quórum.

Arquivos principais:
- `src/core/use-cases/sync-dashboard.use-case.ts`
- `src/core/repositories/pipefy.repository.ts`
- `src/core/constants/pipefy.constants.ts`

## 4.2 Regras de identificação do escopo NR-01
- Campo: `tipo_de_documento`
- Valor esperado: `ROADMAP NR 01`

Somente cards com essa combinação entram no dashboard.

## 4.3 Reconhecimento de tipo de serviço e tipo de demanda
No dashboard, o **tipo de serviço do card pai** é a fonte primária para desenhar a jornada:
- se o card pai indicar `AEP + AET`, a leitura vira um pacote sequencial `AEP -> AET`;
- se indicar apenas `AET`, a jornada nasce como `AET`;
- se indicar `RDT`, `Mapeamento Psicossocial` ou `PGR`, a trilha correspondente é criada;
- se o card pai não tiver valor inequívoco, o painel usa campos/tags/título como fallback.

Essa distinção evita que o pipe COPSOQ ou um card filho "redesenhe" o processo sozinho. Os filhos entram como evidência de execução dentro da jornada contratada no card pai.

O `tipoDemanda` de cada linha continua sendo inferido por heurística com base em campos/tags/título:
- `AEP`
- `AET` (inclui alias ATS)
- `RDT` (inclui ERD)
- `MAPEAMENTO PSIC.`
- `OUTROS`

Para o campo ambíguo `servi_o_solicitado_aet_aep`, o painel considera primeiro o **valor preenchido**. O ID do campo, por conter AEP e AET no nome, não é suficiente para declarar pacote quando o valor preenchido diz apenas `AET`.

## 4.4 COPSOQ e quórum
O painel tenta localizar card filho COPSOQ por:
- `pipe.id == COPSOQ_PIPE_ID`, ou
- presença de campo de quórum, ou
- fase com nome contendo `copsoq/pesquisa/checklist/quorum`.

Quórum é convertido para booleano por normalização semântica (`sim/atingido/ok` etc.).

## 4.5 Stepper operacional no painel
O painel projeta o fluxo em 5 macroetapas:
1. `kickoff`
2. `visita`
3. `pesquisa`
4. `laudo`
5. `pgr`

Com semáforo:
- `verde`: concluído
- `amarelo`: em andamento
- `vermelho`: gargalo
- `cinza`: pendente

SLA padrão usado no cálculo de gargalo: `DEFAULT_SLA_DAYS = 5`.

## 4.6 Classificação de saúde do card
Status calculado:
- `Aguardando Agendamento`
- `Gargalo de Pesquisa`
- `Aguardando Aprovação Cliente`
- `No Prazo`

Situação consolidada:
- `SAUDAVEL`
- `TRAVADO`

## 4.7 Métricas principais derivadas
O dashboard calcula, entre outros:
- Pesquisas ativas (por tipo) e quórum
- Cards aguardando visita
- TM de elaboração (laudo, AET/AEP, relatório de visita)
- Ciclo de vida AEP/AET
- Fluxo mensal iniciados x completos (janela de 6 meses)
- Volume por tipo de demanda

## 5) Campos usados (mapeamento resiliente)

O projeto usa múltiplos IDs alternativos por campo para suportar variações históricas no Pipefy.
Exemplos:
- `tier`, `squad`, `grupoEmpresa`
- `dataSolicitacao`, `diaVisitaPlanejada`, `visitaTecnica`
- `responsavelElaboracao`, `gestorConta`
- `tipoAnalise`, `tipoDemanda`
- `quorum`

Referência: `src/core/constants/pipefy.constants.ts` (`FIELD_IDS`).

## 6) Mapeamento de vínculos do diagrama para entendimento do time

Os vínculos visualmente destacados no BRH-Q&G-PO-008 representam os principais gatilhos de transição:
- `1`: Triagem técnica (card pai)
- `2`: Pendência de atendimento
- `3`: Reenvio de documentos para triagem
- `4`: Criação de filho RDT
- `5`: Triagem técnica RDT
- `6`: Criação de filho AEP
- `7`: Triagem técnica AEP
- `8`: Criação de filho AET
- `9`: Triagem técnica AET
- `10`: Criação de filho Ajuste PGR
- `11`: Triagem técnica Ajuste PGR
- `12`: Finalização do Roadmap NR-01
- `13`: Retorno para pendência
- `14+`: retornos/finalizações por tipo no fluxo estendido
- `18`: Finalização Ajuste PGR - Alteração

Obs.: no diagrama, alguns vínculos aparecem em pontos diferentes conforme o tipo (RDT/AEP/AET/Ajuste). A leitura correta é por trilha e seta de transição.

## 7) Diferença entre fluxo oficial e leitura do dashboard

O dashboard **não executa** automações no Pipefy. Ele:
- lê cards/fases/campos,
- aplica heurísticas para classificar etapa/status,
- estima tempos (lead time, aging, gargalos),
- consolida indicadores gerenciais.

Ou seja, o BRH-Q&G-PO-008 define o processo operacional; o painel é uma camada analítica sobre esse processo.

## 8) Pontos de atenção para manutenção

1. Qualquer renomeação de fase ou campo no Pipefy pode impactar classificação e KPIs.
2. Mudanças em `FIELD_IDS`, `PHASE_IDS` ou `COPSOQ_PIPE_ID` alteram o escopo de coleta.
3. Regras de SLA (5 dias) são default técnico e podem divergir de políticas internas futuras.
4. Tipos de demanda novos exigem ajuste na heurística de inferência.

## 9) Referências internas do projeto

- `src/core/constants/pipefy.constants.ts`
- `src/core/repositories/pipefy.repository.ts`
- `src/core/use-cases/sync-dashboard.use-case.ts`
- `src/core/services/pipefy-row.service.ts`
- `src/core/services/dashboard-metrics.service.ts`
- `BRH-Q&G-PO-008 - Pipe Roadmap NR-01.drawio.png`
