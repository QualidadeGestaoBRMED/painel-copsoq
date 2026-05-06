# KPIs do Painel NR-01

Este documento explica, de forma mais humana, como o painel NR-01 lê o processo, quais KPIs ele exibe e quais campos e regras entram em cada cálculo.

Ele foi pensado para responder três perguntas:

1. O que cada KPI quer contar ou medir.
2. Como o painel decide esse valor.
3. Quais campos e lógicas do Pipefy sustentam essa leitura.

## Visão geral

O painel junta duas fontes:

- o **Roadmap NR-01**, que representa a jornada principal da empresa;
- o **COPSOQ**, que representa o subfluxo de pesquisa e análise técnica.

A leitura correta do painel é:

- existe **um único processo Roadmap** por empresa/grupo;
- o **card pai** define o serviço contratado;
- o **COPSOQ não é um segundo processo independente**;
- o COPSOQ funciona como um **gate dentro da etapa de Pesquisa**: ele pode destravar ou segurar o avanço de um ramo.

## Como o painel entende o processo

### 1. O card pai define o serviço

O tipo de serviço nasce no card pai do Roadmap.

Exemplos:

- se o serviço indicar `AEP + AET`, o painel entende que existe um **pacote sequencial**;
- se indicar apenas `AET`, o painel mostra apenas o ramo `AET`;
- se indicar `RDT`, `Mapeamento Psicossocial` ou `PGR`, o painel cria a trilha correspondente.

Quando o valor do serviço não está claro, o painel usa como apoio:

- campos de tipo de demanda;
- etiquetas;
- título do card;
- evidências encontradas no COPSOQ.

### 2. O COPSOQ entra como subfluxo

O COPSOQ é lido como parte da etapa `Pesquisa COPSOQ`.

Na prática:

- `Em Pesquisa` e `Checklist` significam coleta ativa;
- `Avaliação` e `Laudo` significam que o fluxo técnico ainda está em andamento;
- `Finalizado` significa que esse gate já não bloqueia mais o avanço daquele ramo.

### 3. O modal conta a história do processo

O modal não serve só para mostrar a fase atual. Ele tenta responder:

- qual serviço foi contratado;
- quais ramos estavam previstos desde o card pai;
- em qual etapa cada ramo está;
- se o bloqueio atual vem de visita, pesquisa, laudo ou aprovação;
- se o COPSOQ já concluiu ou ainda está segurando o Roadmap.

## Regras gerais de cálculo

### Dias úteis

Os indicadores de SLA e tempo médio usam **dias úteis**.

Hoje o painel considera:

- segunda a sexta como dias úteis;
- sábado e domingo como não úteis;
- não há tratamento de feriados na lógica atual.

### Visita obrigatória

Uma demanda passa a ser considerada como visita obrigatória quando:

- o campo específico de visita indica isso;
- ou, como fallback, a demanda é `AEP` ou `AET` e está em `Agendamento de Visita Externa`.

Importante:

- `RDT` não entra nesse fallback;
- para `RDT`, o painel só considera visita obrigatória se o campo vier explicitamente preenchido.

### Visita realizada

Uma visita é considerada realizada quando:

- existe data de realização da visita;
- ou existe anexo em `anexar_relat_rio_elaborado`.

Essa segunda regra existe porque, operacionalmente, o anexo do relatório já é uma evidência forte de que a visita aconteceu, mesmo que a data não tenha sido preenchida corretamente.

### Quórum e dependência COPSOQ

O painel considera que existe pendência de COPSOQ quando:

- o card está em `Em Pesquisa` ou `Checklist`;
- ou o campo de quórum está explicitamente pendente.

### SLA atual

O SLA mostrado no modal depende do gargalo atual do processo:

| Situação atual | SLA usado |
| --- | ---: |
| Visita obrigatória ainda não realizada | 5 dias úteis |
| COPSOQ pendente | 10 dias úteis |
| AEP/AET em elaboração sem laudo | 15 dias úteis |
| Aguardando apresentação | 16 dias úteis |
| PGR em elaboração | 5 dias úteis |
| Apresentação de PGR | 1 dia útil |

## KPIs da folha principal

### Pesquisas ativas

**O que responde**  
Quantas pesquisas COPSOQ ainda estão na fase de coleta.

**Como o painel calcula**  
Conta cards COPSOQ que estão em:

- `Em Pesquisa`
- `Checklist`

**Leitura correta**  
Esse KPI fala de **coleta ativa**, não de todo o fluxo técnico do COPSOQ.

### Cards aguardando visita externa

**O que responde**  
Quantas demandas ainda dependem de visita externa para continuar.

**Como o painel calcula**

```text
visitaObrigatoria = true
e
visitaRealizada = false
```

**Observações importantes**

- se a visita já aconteceu, mas o COPSOQ ainda está pendente, o card não entra aqui;
- a visita realizada pode ser confirmada por data de visita ou por anexo de relatório elaborado.

### Laudos de FRPS em elaboração

**O que responde**  
Quantos cards COPSOQ já saíram da coleta e estão em análise técnica ou elaboração de laudo.

**Como o painel calcula**  
Conta cards COPSOQ em:

- `Avaliação`
- `Laudo`

**Diferença para pesquisas ativas**

- `Pesquisas ativas` olha apenas a coleta (`Em Pesquisa`/`Checklist`);
- `Laudos de FRPS em elaboração` olha apenas as etapas técnicas posteriores à coleta.

Equivale conceitualmente a `COPSOQ em andamento − Pesquisas ativas`, mas a contagem é feita por flag direta (`isCopsoqLaudoEmElaboracao`) para evitar divergência caso a definição de "ativas" mude.

### TM Elaboração Laudo

**O que responde**  
Quanto tempo, em média, o COPSOQ leva na etapa de laudo.

**Como o painel calcula**

```text
diffBusinessDays(
  entrada na fase "Avaliação",
  entrada na fase "Finalizado"
)
```

Depois disso, o painel tira a média entre os cards com base suficiente.

**Quando aparece "-"**  
Quando o card não tem entrada confiável em `Avaliação` e também entrada em `Finalizado`. Cards ainda abertos não usam "hoje" nesse cálculo, para não inflar a média.

### TM visita externa

**O que responde**  
Quanto tempo, em média, o processo leva entre o começo do planejamento e a visita realizada.

**Como o painel calcula**

```text
diffBusinessDays(
  entrada em "Agendamento de Visita Externa" ou "Triagem",
  data real da visita
)
```

**Importante**  
O anexo do relatório confirma que a visita aconteceu para contagens operacionais, mas não substitui a data real da visita nesse KPI.

### Pesquisas com quórum atingido x pesquisas totais

**O que responde**  
Qual porcentagem das pesquisas já atingiu quórum.

**Como o painel calcula**

```text
(quorumAtingido / quorumTotal) * 100
```

### Iniciados x Completos

**O que responde**  
Como o volume de entrada e saída do fluxo se comportou nos últimos 6 meses.

**Como o painel calcula**

- `Iniciados`: mês de `dataInicioFluxo`, com fallback para `dataSolicitacao`;
- `Completos`: mês de `dataFinalizacaoCliente`.

### Volume por Tipo de Demanda

**O que responde**  
Como o volume do recorte atual se distribui entre os tipos de demanda.

**Como o painel calcula**

Ele conta a jornada unificada por:

```text
empresa/grupo normalizado + ramo de serviço
```

Nessa conta entram:

- ramos previstos pelo serviço do card pai;
- tipos encontrados no Roadmap;
- evidências explícitas do COPSOQ, como um `AET` detectado no filho.

**Como aparece no gráfico**

- `AEP`
- `AET`
- `RDT`
- `Mapeamento Psic.`
- `Não classificado`

Hoje `PGR` é somado em `Não classificado` para manter o foco visual no escopo principal do Roadmap + COPSOQ.

## KPIs da folha de empresas

### Visita agendada

**O que responde**  
Quantas empresas têm visita já planejada ou ainda precisam marcar visita obrigatória.

**Como o painel calcula**

```text
diaVisitaPlanejada preenchido
ou
(visitaObrigatoria = true e visitaRealizada = false)
```

### Visita realizada

**O que responde**  
Quantas empresas já passaram pela visita técnica.

**Como o painel calcula**

```text
visitaTecnica preenchida
ou
anexar_relat_rio_elaborado preenchido
```

### Laudo emitido

**O que responde**  
Quantas empresas já têm laudo ou relatório final anexado.

**Como o painel calcula**  
Verifica se existe valor preenchido em qualquer campo de laudo final.

### Em dia

**O que responde**  
Quantas empresas não apresentam sinal de atraso no cenário atual.

**Como o painel calcula**

- não está com prazo vencido;
- não está travada operacionalmente;
- não ultrapassou o SLA atual.

### Atraso

**O que responde**  
Quantas empresas estão com atraso ou travamento.

**Como o painel calcula**

- prazo AEP vencido;
- ou situação operacional travada;
- ou SLA atual acima do limite.

### Tier e Squad

**O que respondem**  
Mostram a distribuição do recorte por `Tier` e `Squad`.

## Colunas da tabela principal

### Empresa

Mostra:

- nome da empresa;
- `Tier`;
- `Squad`;
- etiquetas do card.

### Status global

Mostra o stepper resumido do Roadmap:

- `Kick-off`
- `Visita`
- `Pesquisa`
- `Laudo`
- `PGR`

Também mostra:

- fase atual do card;
- aging da fase;
- espera até visita, quando fizer sentido.

### Quórum

Mostra:

- `Atingido`
- `Pendente`
- `-`

E abaixo disso:

- status atual do vínculo COPSOQ, quando existir.

### Prazo

Mostra a saúde operacional consolidada, como:

- `No Prazo`
- `Aguardando Agendamento`
- `Gargalo de Pesquisa`
- `Aguardando Aprovação Cliente`

Também mostra o lead time total da linha.

## Colunas da tabela da folha de empresas

### Empresa

Nome da empresa no Roadmap.

### Grupo

Grupo BR NET associado ao card.

### Fase

Uma macroleitura da fase atual, por exemplo:

- `Triagem Técnica`
- `Agendamento de Visita`
- `Aguardando Relatórios`
- `Demanda em Elaboração`
- `Controle de Qualidade`
- `Aguardando Cliente`
- `Demanda Finalizada`

### Tempo na fase

Tempo atual da empresa na fase em que ela está.

### Visita agendada

Indica se já existe visita marcada ou se a visita obrigatória ainda está pendente.

### Visita realizada

Indica se já houve visita técnica, por data ou por evidência de relatório.

### Laudo emitido

Indica se já existe laudo final anexado.

### Prazo

Indica se a empresa está `Em dia` ou `Atraso`.

## Campos utilizados

### Campos principais do Roadmap

| Informação | Campos utilizados |
| --- | --- |
| Tipo de documento | `tipo_de_documento` |
| Tier | `informar_o_tier_que_pertence_o_cliente_formul_rio_inicial`, `informar_o_tier_que_pertence_o_cliente` |
| Squad | `informar_o_seu_squad` |
| Grupo BR NET | `new_informar_a_empresa_br_net` |
| Prazo AEP | `prazo_de_entrega_do_relat_rio` |
| Relatório AEP | `anexar_relat_rio_elaborado` |
| Quadro de ativos NR1 | `quadro_de_ativos_nr1` |
| Data de solicitação | `informar_data_e_hora_de_solicita_o_do_cliente_e_mail` |
| Visita obrigatória | `ser_realizada_visita_externa_nr1`, `ser_necess_ria_visita_ao_cliente` |
| Data planejada da visita | `informar_data_da_visita`, `informar_o_dia_da_visita`, `dia_da_visita`, `data_da_visita`, `data_visita_agendada` |
| Data realizada da visita | `informar_data_da_realiza_o_da_visita`, `data_realizacao_visita`, `data_da_realizacao_da_visita` |
| Laudo final | `anexar_relat_rio_elaborado`, `laudo_copsoq_aep`, `laudo_copsoq_aet`, `laudo_copsoq_mapeamento_psicossocial`, `anexar_laudo`, `anexar_laudo_aet` |
| Apresentação | `data_da_apresenta_o_rdt`, `data_da_apresenta_o_aep`, `data_da_apresenta_o_aet`, `data_da_apresenta_o_ajuste_de_pgr_altera_o` |
| Responsável | `respons_vel_pela_elabora_o_do_documento_st`, `respons_vel_pela_execu_o_do_servi_o_st`, `respons_vel_pelo_controle_de_qualidade` e aliases |
| Gestor da conta | `informar_o_respons_vel_pela_sua_conta_na_br_med_restored`, `informar_o_respons_vel_pela_sua_conta_na_br_med`, `gestor_da_conta`, `gestor_conta`, `gestor_do_cliente`, `account_manager` |
| Tipo de demanda | `servi_o_solicitado_aet_aep`, `servi_o_solicitado_rdt`, `servi_o_solicitado_mapeamento_psicossocial_nr1`, `servi_o_solicitado_pgr`, `servi_o_que_ser_executado`, `tipo_de_tipo`, `tipo_de_demanda`, `tipo`, `tipo_de_documento_secundario` |

### Campos principais do COPSOQ

| Informação | Campos utilizados |
| --- | --- |
| Quórum | `quorum_atingido`, `qu_rum_atingido_checklist`, `qu_rum_atingido_aet` |
| Evidência AET | `qu_rum_atingido_aet`, `relat_rio_copsoq_pdf_aet`, `relat_rio_copsoq_excel_aet`, `confirmar_envio_da_pesquisa_copsoq_aos_colaboradores_aet`, `anexar_laudo_aet`, `laudo_copsoq_aet`, `confirmar_cria_o_de_card_aet`, `criar_cards_filhos_solu_o_direcionada_aet` |
| Fase atual | `current_phase.name` |
| Histórico | `phases_history.phase.name`, `firstTimeIn`, `lastTimeOut`, `duration` |

## Referências do código

Os principais pontos de verdade hoje estão em:

- `src/core/constants/pipefy.constants.ts`
- `src/core/constants/kpi-definitions.ts`
- `src/core/services/pipefy-row.service.ts`
- `src/core/services/dashboard-metrics.service.ts`
- `src/core/services/nr1-flow.service.ts`
- `src/core/services/demand-classification.service.ts`

Se um KPI parecer estranho na tela, estes são os melhores lugares para validar a regra usada.
