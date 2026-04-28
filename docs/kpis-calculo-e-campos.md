# KPIs - Cálculo e Campos Utilizados

Documento objetivo de fórmula + campos usados para cada KPI do dashboard.
Baseado na implementação atual em:
- `src/core/services/dashboard-metrics.service.ts`
- `src/core/services/pipefy-row.service.ts`
- `src/core/constants/pipefy.constants.ts`

## 1) Base de dados usada nos KPIs

Antes dos KPIs, o dataset `rows` é montado assim:

- Apenas cards com `tipo_de_documento = ROADMAP NR 01`
  - Campo: `tipo_de_documento`
- Para cada card, são extraídos campos principais:
  - `tier`: `informar_o_tier_que_pertence_o_cliente_formul_rio_inicial` (ou fallback mapeado)
  - `squad`: `informar_o_seu_squad`
  - `grupoEmpresa`: `new_informar_a_empresa_br_net`
  - `dataSolicitacao`: `informar_data_e_hora_de_solicita_o_do_cliente_e_mail`
  - `visitaObrigatoria`: `ser_realizada_visita_externa_nr1` / `ser_necess_ria_visita_ao_cliente`
  - `diaVisitaPlanejada`: `informar_data_da_visita` / `informar_o_dia_da_visita` / `dia_da_visita` / `data_da_visita` / `data_visita_agendada`
  - `visitaTecnica`: `informar_data_da_realiza_o_da_visita` / `data_realizacao_visita` / `data_da_realizacao_da_visita`
  - `laudoFinal`: `anexar_relat_rio_elaborado` / `laudo_copsoq_aep` / `laudo_copsoq_aet` / `laudo_copsoq_mapeamento_psicossocial` / `anexar_laudo` / `anexar_laudo_aet`
  - `dataApresentacao`: `data_da_apresenta_o_rdt` / `data_da_apresenta_o_aep` / `data_da_apresenta_o_aet` / `data_da_apresenta_o_ajuste_de_pgr_altera_o`
  - `entregaPrevistaAep`: `prazo_de_entrega_do_relat_rio`
  - `responsavelElaboracao`: `respons_vel_pela_elabora_o_do_documento_st` / `respons_vel_pela_execu_o_do_servi_o_st` / `respons_vel_pelo_controle_de_qualidade` (e aliases)
- Campos derivados de histórico `phases_history`:
  - `faseAtual`
  - `agingDias` (tempo em dias úteis na fase atual)
  - `dataInicioFluxo`
  - `dataFinalizacaoCliente`
  - `nr1Milestones` (visita obrigatória, COPSOQ pendente, elaboração AEP/AET, laudo, PGR e SLA atual)

---

## 2) KPIs da Folha 1 (original)

## 2.1 Pesquisas ativas
**KPI =** total de cards COPSOQ ativos no recorte filtrado.

- Fórmula prática:
  - `qtdPesquisasAtivas = pesquisaSnapshot.total` (quando snapshot `ready`)
- Campos usados:
  - Fases do pipe COPSOQ (`phase.name`)
  - Quórum e metadados do filho COPSOQ para recorte

## 2.2 Pesquisas ativas por tipo (AEP/AET/PSICOSSOCIAL)
**KPI =** contagem por tipo inferido no snapshot COPSOQ.

- Fórmula:
  - `pesquisasAtivasPorTipo.AEP/AET/PSICOSSOCIAL = contagem por tipo`
- Campos usados:
  - `servi_o_solicitado_*`, título, fase do filho, relação com card pai

## 2.3 Cards aguardando visita externa
**KPI =** demandas com visita obrigatória e ainda sem visita realizada.

- Fórmula:
  - `count(rows where nr1Milestones.visitaObrigatoria = true AND nr1Milestones.visitaRealizada = false)`
  - Fallback: AEP/AET na fase `Agendamento de Visita Externa` contam como visita obrigatória quando o campo vier vazio; RDT só entra com campo explícito.
- Campos usados:
  - `ser_realizada_visita_externa_nr1`
  - `ser_necess_ria_visita_ao_cliente`
  - `informar_data_da_realiza_o_da_visita`
  - `tipoDemanda` e `faseAtual` apenas para fallback AEP/AET

## 2.4 TM Elaboração Laudo
**KPI =** média de dias úteis da entrada em elaboração até laudo/anexo ou saída para CQ/apresentação.

- Fórmula:
  - `avg(row.tmElaboracaoLaudoDias)`
  - cada `row.tmElaboracaoLaudoDias` = `diffBusinessDays(entrada em Demandas em Elaboração, CQ/apresentação/demanda aprovada)` quando houver laudo/anexo
- Campos usados:
  - `phases_history.phase.name`, `firstTimeIn`
  - campos `laudoFinal`

## 2.5 TM Elaboração AET/AEP
**KPI =** média de dias úteis das demandas do tipo AEP/AET na etapa de elaboração.

- Fórmula:
  - `avg(row.tmElaboracaoAetAepDias)`
  - cada linha usa `diffBusinessDays(entrada em Demandas em Elaboração, CQ/apresentação/demanda aprovada)` filtrado por `tipoDemanda = AEP|AET`
- Campos usados:
  - `tipoDemanda`
  - `phases_history.phase.name`, `firstTimeIn`

## 2.6 TM visita externa
**KPI =** média de dias úteis entre triagem/agendamento e a data real da visita externa.

- Fórmula:
  - `avg(row.tmElaboracaoRelatorioVisitaDias)`
  - cada linha usa `diffBusinessDays(entrada em Agendamento de Visita Externa ou Triagem, informar_data_da_realiza_o_da_visita)`
- Campos usados:
  - `phases_history.phase.name`, `firstTimeIn`
  - `informar_data_da_realiza_o_da_visita`

## 2.7 Ciclo de vida AEP -> finalização cliente
**KPI =** média do tempo entre primeiro AEP e primeiro marco final.

- Fórmula por linha:
  - `cicloAepFinalizadoDias = diffDaysBetween(firstAepStart, finalClienteStart)`
- KPI final:
  - `avg(row.cicloAepFinalizadoDias)`
- Campos usados:
  - `phases_history.phase.name` contendo `aep`
  - `phases_history.phase.name` contendo `aprov|pgr|cliente`

## 2.8 Ciclo de vida AET -> finalização cliente
**KPI =** média do tempo entre primeiro AET e primeiro marco final.

- Fórmula por linha:
  - `cicloAetFinalizadoDias = diffDaysBetween(firstAetStart, finalClienteStart)`
- KPI final:
  - `avg(row.cicloAetFinalizadoDias)`
- Campos usados:
  - `phases_history.phase.name` contendo `aet`
  - `phases_history.phase.name` contendo `aprov|pgr|cliente`

## 2.9 Pesquisas com quórum atingido x totais
**KPI =** percentual de quórum.

- Fórmula:
  - `quorumPercent = round((quorumAtingido / quorumTotal) * 100)`
- Campos usados:
  - Quórum no filho COPSOQ:
    - `quorum_atingido`
    - `qu_rum_atingido_checklist`
    - `qu_rum_atingido_aet`

## 2.10 Iniciados x Completos (6 meses)
**KPI =** séries mensais de iniciados e completos.

- Fórmula:
  - `iniciados`: mês de `dataInicioFluxo` (fallback `dataSolicitacao`)
  - `completos`: mês de `dataFinalizacaoCliente`
- Campos usados:
  - `dataSolicitacao`
  - `phases_history.firstTimeIn` (para início/fim do fluxo)

## 2.11 Volume por Tipo de Demanda
**KPI =** contagem por tipo classificado.

- Fórmula:
  - `count(rows.tipoDemanda == AEP|AET|RDT|MAPEAMENTO PSIC.|OUTROS)`
- Campos usados para classificar tipo (`tipoDemanda`):
  - `servi_o_solicitado_aet_aep`
  - `servi_o_solicitado_rdt`
  - `servi_o_solicitado_mapeamento_psicossocial_nr1`
  - `servi_o_solicitado_pgr`
  - `servi_o_que_ser_executado`
  - `tipo_de_tipo`, `tipo_de_demanda`, `tipo`
  - `etiqueta_st`, `etiqueta_de_servi_o`, `etiqueta_de_checklist`, título do card

---

## 3) KPIs da Folha 2 (Empresas)

## 3.1 Visita agendada
**KPI =** empresas com visita planejada ou em etapa de agendamento/visita sem visita concluída.

- Fórmula por linha:
  - `visitaAgendada = diaVisitaPlanejada preenchido OR (visitaObrigatoria=true AND visitaRealizada=false)`
- KPI final:
  - `count(companyKpis where visitaAgendada = true)`
- Campos usados:
  - `diaVisitaPlanejada` (IDs de data de visita)
  - `faseAtual`
  - `visitaTecnica`

## 3.2 Visita realizada
**KPI =** empresas com visita técnica realizada.

- Fórmula:
  - `count(companyKpis where visitaRealizada = true)`
  - `visitaRealizada = visitaTecnica preenchido`
- Campos usados:
  - `visitaTecnica`

## 3.3 Laudo emitido
**KPI =** empresas com laudo/relatório anexado.

- Fórmula:
  - `count(companyKpis where laudoEmitido = true)`
  - `laudoEmitido = relatorioAep preenchido`
- Campos usados:
  - `anexar_relat_rio_elaborado`

## 3.4 Em dia
**KPI =** empresas sem atraso.

- Fórmula por linha:
  - `statusPrazo = 'Em dia' quando NOT(aepAtrasado) AND operational.situacao != 'TRAVADO'`
- KPI final:
  - `count(companyKpis where statusPrazo = 'Em dia')`
- Campos usados:
  - `prazo_de_entrega_do_relat_rio`
  - `anexar_relat_rio_elaborado`
  - `operational.situacao` (derivado da fase/aging/regras)

## 3.5 Atraso
**KPI =** empresas em atraso.

- Fórmula por linha:
  - `statusPrazo = 'Atraso' quando aepAtrasado OR operational.situacao = 'TRAVADO'`
- KPI final:
  - `count(companyKpis where statusPrazo = 'Atraso')`
- Campos usados:
  - `prazo_de_entrega_do_relat_rio`
  - `anexar_relat_rio_elaborado`
  - `operational.situacao`

## 3.6 Tier (Top 5)
**KPI =** distribuição por tier.

- Fórmula:
  - `countBy(row.tier)` com fallback `Não informado`
- Campos usados:
  - `informar_o_tier_que_pertence_o_cliente_formul_rio_inicial`
  - `informar_o_tier_que_pertence_o_cliente`

## 3.7 Squad (Top 5)
**KPI =** distribuição por squad.

- Fórmula:
  - `countBy(row.squad)` com fallback `Não informado`
- Campos usados:
  - `informar_o_seu_squad`

## 3.8 Quantidade de grupos
**KPI =** total de grupos únicos no recorte.

- Fórmula:
  - `qtdGrupos = size(Set(row.grupoEmpresa não vazio))`
- Campos usados:
  - `new_informar_a_empresa_br_net` (com normalização/fallback por título)

## 3.9 Quantidade de empresas
**KPI =** total de empresas únicas no recorte.

- Fórmula:
  - `qtdEmpresas = size(Set(row.empresa))`
- Campos usados:
  - título do card (`card.title` / `details.title`)

## 3.10 Responsável (distribuição)
**KPI =** distribuição por responsável da elaboração.

- Fórmula:
  - `countBy(row.responsavelElaboracao)` com fallback `Não informado`
- Campos usados:
  - `respons_vel_pela_elabora_o_do_documento_st`
  - `respons_vel_pela_execu_o_do_servi_o_st`
  - `respons_vel_pelo_controle_de_qualidade`
  - aliases mapeados

## 3.11 Fase do projeto (grupo)
**KPI =** distribuição por macrofase de projeto.

- Fórmula:
  - `faseProjeto = mapProjectPhaseGroup(row.faseAtual)`
  - `countBy(faseProjeto)`
- Regra de mapeamento atual (texto da fase):
  - `formulario|solicitacao` -> `Formulário Inicial`
  - `analise contratual` -> `Análise Contratual`
  - `triagem` -> `Triagem Técnica`
  - `agend|visita` -> `Agendamento de Visita`
  - `aguardando relatorio` -> `Aguardando Relatórios`
  - `elaboracao|demanda em elaboracao` -> `Demanda em Elaboração`
  - `controle de qualidade|rejeitado` -> `Controle de Qualidade`
  - `retorno|pendencia|cliente` -> `Aguardando Cliente`
  - `finalizada|finalizacao|finalizado` -> `Demanda Finalizada`
  - senão -> `Outras`
- Campos usados:
  - `faseAtual` (derivado de `phases_history.phase.name`)

---

## 4) Colunas da tabela "Por empresa" (Folha 2)

Estas colunas também são KPIs por linha:

- `Empresa` = `row.empresa`
- `Grupo` = `row.grupoEmpresa`
- `Fase` = `mapProjectPhaseGroup(row.faseAtual)`
- `Tempo na fase` = `row.agingDias`
- `Visita agendada` = regra da seção 3.1
- `Visita realizada` = regra da seção 3.2
- `Laudo emitido` = regra da seção 3.3
- `Prazo` = regra da seção 3.4/3.5

---

## 5) KPI calculado mas não exibido diretamente em card

- `qtdAepOuAtsElaboracao`
  - Fórmula: `count(rows tipoDemanda AEP/AET sem etapa PGR concluída)`
  - Usa:
    - `tipoDemanda` (heurística de campos)
    - `operational.stepper` (status da etapa `pgr`)

- `volumeTipoAnalise`
  - Fórmula: `countBy(tipoAnalise)` com fallback por `etiqueta_st`
  - Usa:
    - `objetivo_da_an_lise` / aliases de tipo de análise
    - `etiqueta_st`
