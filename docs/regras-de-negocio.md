Perfeito! Tenho informações suficientes para montar um relatório extremamente detalhado. Vou agora criar o documento final com todas as regras de negócio descobertas:

---

# RELATÓRIO COMPLETO DE REGRAS DE NEGÓCIO - PAINEL NR-01

## Seção 1 — Visão Geral do Sistema

### 1.1 Domínio e Propósito

O sistema é um **Painel de Monitoramento de Demandas NR-01** que funciona como uma camada analítica sobre o processo operacional **BRH-Q&G-PO-008 (Pipe Roadmap NR-01)**. NR-01 refere-se à **Norma Regulamentadora 1 - Saúde e Segurança Ocupacional**, especificamente sobre **Riscos Psicossociais**.

O painel não executa automações no Pipefy; ele:
- Lê cards e fases do Pipefy
- Aplica heurísticas para classificar etapas operacionais e status
- Estima tempos (lead time, aging, gargalos)
- Consolida indicadores gerenciais e de SLA

**Propósito executivo**: Permitir visibilidade centralizada sobre o portfólio de demandas NR-01 em andamento, com foco em:
- Identificar gargalos operacionais
- Monitorar SLAs por tipo de serviço
- Rastrear ciclos de vida por demanda
- Quantificar pesquisas COPSOQ ativas e quóruns atingidos
- Distribuir volume por tipo de serviço (AEP, AET, RDT, PGR, Mapeamento Psicossocial)

### 1.2 Fontes de Dados

**Pipe Pipefy Principal**: `Solicitação de Serviços - SST` (ID: `302370343`)
- Cards raiz que definem serviços contratados e metadados da empresa
- Cards filhos que representam execuções específicas (AEP, AET, RDT, Ajuste PGR)

**Pipe Pipefy de Pesquisa**: `COPSOQ` (ID: `306675128`)
- Cards de pesquisa COPSOQ que funcionam como um subfluxo da etapa de Pesquisa no Roadmap
- Usados para rastrear coleta de dados, quóruns e laudos técnicos

**Fases Monitoradas do Roadmap NR-01**:
- `315003799` - Triagem Técnica (Segurança do Trabalho)
- `315059815` - Agendamento de Visita Externa
- `315003819` - Aguardando Relatórios
- `315003820` - Demandas Aprovadas (Segurança do Trabalho)
- `315003798` - Demandas em Elaboração (Segurança do Trabalho)
- `315003806` - Controle de Qualidade (Segurança do Trabalho)
- `315003809` - Rejeitados pelo Controle de Qualidade (Segurança do Trabalho)
- `340702428` - Aguardando Apresentação ao Cliente - NR1
- `315351874` - Aguardando Aprovação (PGR)

### 1.3 Autenticação e Acesso

**Mecanismo**: Next.js Auth v4 com login Google
- Sessão via JWT (sem adapter de banco de dados)
- Domínio permitido: `@grupobrmed.com.br`
- Configurações em variáveis de ambiente: `AUTH_SECRET`, `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`

**Perfil de Usuário Implícito**: Gerentes, analistas e coordenadores de projetos NR-01 que precisam de visibilidade sobre o portfólio.

---

## Seção 2 — Modelo de Dados do Pipefy

### 2.1 Estrutura Hierárquica

O sistema trabalha com uma hierarquia de três níveis (presente em `nr1-case-graph.service.ts`):

```
1. rootCard (Card Pai no Roadmap)
   ├── Representa a demanda NR-01 contratada
   ├── Define tipo de serviço (AEP, AET, RDT, PGR, Mapeamento Psic.)
   ├── Contém metadados: empresa, tier, squad, grupo, gestor da conta
   └── ID do pipe: 302370343
   
2. executionCard (Card Filho no Roadmap ou mesmo card pai quando sem filhos)
   ├── Representa a execução específica de um tipo de demanda
   ├── Pode ser múltiplo (um para AEP, outro para AET, etc.)
   ├── Contém detalhes técnicos: datas, responsáveis, laudos
   └── ID do pipe: 302370343
   
3. relatedCopsoqCards (Cards Netos no COPSOQ)
   ├── Pesquisas técnicas vinculadas ao executionCard
   ├── Funcionam como gate da etapa "Pesquisa" no Roadmap
   ├── Contêm quóruns, histórico de fases, laudos COPSOQ
   └── ID do pipe: 306675128
```

### 2.2 Conceitos-Chave

**Card Pai (Root Card)**
- Único por empresa/grupo e serviço
- Campo discriminador: `tipo_de_documento` = `"ROADMAP NR 01"`
- Determina o serviço contratado via campos de tipo de demanda
- Exemplo: Uma empresa pode ter um card pai para "Pacote AEP -> AET" e outro para "RDT"

**Card Filho (Execution Card)**
- Criado quando há subdivisão de execução (AEP e AET em passos separados)
- Pode estar no mesmo pipe que o pai (linked como child_relation)
- Alternativamente, o pai pode servir como execution card se não há filhos
- Fase atual reflete progresso real da execução

**Pesquisa COPSOQ (Neto)**
- Ligada ao execution card via relação Pipefy explícita
- Se não há relação, o painel tenta descobrir por:
  - Campo de quórum preenchido
  - Fase contendo "copsoq", "pesquisa", "checklist", "quorum"
- **Importante**: O COPSOQ não é um processo independente; é um gate dentro de "Pesquisa"

### 2.3 Campos Principais Mapeados

O sistema suporta múltiplos IDs alternativos para cada conceito (por compatibilidade histórica). Referência completa em `pipefy.constants.ts` (FIELD_IDS):

| Conceito | Possíveis IDs de Campo |
|----------|------------------------|
| Tier | `informar_o_tier_que_pertence_o_cliente_formul_rio_inicial`, `informar_o_tier_que_pertence_o_cliente` |
| Squad | `informar_o_seu_squad` |
| Grupo Empresa | `new_informar_a_empresa_br_net` |
| Prazo AEP | `prazo_de_entrega_do_relat_rio` |
| Relatório AEP | `anexar_relat_rio_elaborado` |
| Quadro Ativos NR1 | `quadro_de_ativos_nr1` |
| Data Solicitação | `informar_data_e_hora_de_solicita_o_do_cliente_e_mail` |
| Visita Obrigatória | `ser_realizada_visita_externa_nr1`, `ser_necess_ria_visita_ao_cliente` |
| Data Visita Planejada | `informar_data_da_visita`, `informar_o_dia_da_visita`, `dia_da_visita`, `data_da_visita`, `data_visita_agendada` |
| Data Visita Realizada | `informar_data_da_realiza_o_da_visita`, `data_realizacao_visita`, `data_da_realizacao_da_visita` |
| Laudo Final | `anexar_relat_rio_elaborado`, `laudo_copsoq_aep`, `laudo_copsoq_aet`, `laudo_copsoq_mapeamento_psicossocial`, `anexar_laudo`, `anexar_laudo_aet` |
| Apresentação | `data_da_apresenta_o_rdt`, `data_da_apresenta_o_aep`, `data_da_apresenta_o_aet`, `data_da_apresenta_o_ajuste_de_pgr_altera_o` |
| Responsável Elaboração | `respons_vel_pela_elabora_o_do_documento_st`, `respons_vel_pela_execu_o_do_servi_o_st`, `respons_vel_pelo_controle_de_qualidade` e 4 aliases |
| Gestor Conta | 6 variações (account_manager, gestor_da_conta, etc.) |
| Tipo Demanda | `servi_o_solicitado_aet_aep`, `servi_o_solicitado_rdt`, `servi_o_solicitado_mapeamento_psicossocial_nr1`, `servi_o_solicitado_pgr`, 11 aliases |
| Quórum COPSOQ | `quorum_atingido`, `qu_rum_atingido_checklist`, `qu_rum_atingido_aet` |

### 2.4 Fases e Transições

O fluxo operacional (de acordo com BRH-Q&G-PO-008) segue:

```
Comercial:
  Formulário Inicial
  └─> Análise Contratual
  
Segurança:
  └─> Triagem Técnica (Segurança)
      ├─> Pendência Atendimento (se doc incompleta)
      │   └─> Aguardando Retorno do Cliente
      │       └─> Triagem Técnica (volta)
      └─> Agendamento de Visita Externa
          └─> (visita realizada)
          
Saúde (COPSOQ - subfluxo):
  └─> Em Pesquisa / Checklist (coleta ativa)
      └─> Avaliação (análise técnica)
          └─> Laudo (elaboração do laudo)
              └─> Finalizado / Arquivo
              
Segurança (continuação):
  └─> Demandas em Elaboração (AEP/AET/RDT)
      └─> Controle de Qualidade
          ├─> Rejeitados (volta para elaboração)
          └─> Aprovado
      
Final:
  └─> Aguardando Apresentação ao Cliente
      └─> PGR Reprovado pelo Cliente (volta)
      └─> Finalização do Roadmap NR-01
```

---

## Seção 3 — Classificação de Demanda

### 3.1 Tipos de Demanda (Enum)

O sistema reconhece 6 tipos (`FlowDemandType`):
- `AEP` — Análise Ergonômica Preliminar
- `AET` — Análise Ergonômica do Trabalho
- `RDT` — Revisão Documental Técnica
- `MAPEAMENTO PSIC.` — Mapeamento Psicossocial
- `PGR` — Programa de Gestão de Riscos
- `OUTROS` — Não classificado

Para pesquisas (COPSOQ), usa-se uma classificação menor (`PesquisaTipo`):
- `AEP`, `AET`, `PSICOSSOCIAL`

### 3.2 Regras de Classificação (demand-classification.service.ts)

#### 3.2.1 Normalização de Texto

**Função**: `normalizeClassText(value)`
- Remove acentos (NFD)
- Converte para minúscula
- Usa regex para detecção case-insensitive

#### 3.2.2 Classificação de Texto (classifyText)

Entrada: Uma string contendo descrição de demanda

Lógica:
1. Normaliza a string
2. Verifica presença de tokens:
   - `hasAet` = token "aet" OU "ats" OU full string "analise ergonomica do trabalho"
   - `hasAep` = token "aep" OU full string "analise ergonomica preliminar"
   - `hasPsic` = substring "mapeamento" OU "psicossocial"
3. Retorna:
   - Se `hasAet` e não `hasAep`: `"AET"`
   - Se `hasPsic` e não `hasAet`: `"PSICOSSOCIAL"`
   - Se `hasAep` e não `hasAet`: `"AEP"`
   - Caso contrário: `null`

**Nota importante**: A ordem de avaliação privilegia AET sobre AEP. Se uma string menciona ambos, AET vence.

#### 3.2.3 Classificação de Campos (classifyFields)

Entrada: Array de campos Pipefy (field.id, field.label, report_value)

Lógica procedimental:
```typescript
forEach field {
  if (field.report_value está vazio) continue;
  
  // Checagem 1: ID do campo em SET específico
  if (field.id em AET_FIELD_IDS) hasAet = true;
  if (field.id em AEP_FIELD_IDS) hasAep = true;
  if (field.id em PSIC_FIELD_IDS) hasPsic = true;
  
  // Checagem 2: Label normalizado
  if (label contém "aet" ou "ats" E label não contém ambos "aep" e "aet") hasAet = true;
  if (label contém "aep" E label não contém ambos "aep" e "aet") hasAep = true;
  if (label contém "mapeamento" ou "psicossocial") hasPsic = true;
  
  // Checagem 3: Valor do campo
  const valueType = classifyText(field.report_value);
  if (valueType === "AET") hasAet = true;
  if (valueType === "AEP") hasAep = true;
  if (valueType === "PSICOSSOCIAL") hasPsic = true;
}

return hasAet ? "AET" : hasPsic ? "PSICOSSOCIAL" : hasAep ? "AEP" : null;
```

**IDs de Campo Específicos** (`demand-classification.service.ts:linhas 8-42`):

```typescript
const AET_FIELD_IDS = [
  "qu_rum_atingido_aet",
  "relat_rio_copsoq_pdf_aet",
  "relat_rio_copsoq_excel_aet",
  "confirmar_envio_da_pesquisa_copsoq_aos_colaboradores_aet",
  "anexar_laudo_aet",
  "laudo_copsoq_aet",
  "confirmar_cria_o_de_card_aet",
  "criar_cards_filhos_solu_o_direcionada_aet",
];

const AEP_FIELD_IDS = [
  "laudo_copsoq_aep",
  "confirmar_cria_o_de_card_aep",
];

const PSIC_FIELD_IDS = [
  "laudo_copsoq_mapeamento_psicossocial",
  "servi_o_solicitado_mapeamento_psicossocial_nr1",
];

const RDT_FIELD_IDS = [
  "servi_o_solicitado_rdt",
  "confirmar_cria_o_de_card_rdt",
];

const PGR_FIELD_IDS = [
  "servi_o_solicitado_pgr",
  "confirmar_cria_o_de_card_pgr",
];
```

#### 3.2.4 Classificação de Serviço (classifyServiceText)

Entrada: String contendo descrição do serviço

Retorna array de `FlowDemandType` (pode ser múltiplo para pacotes):

```
1. Se contém "aep": adiciona "AEP"
2. Se contém "aet" ou "ats": adiciona "AET"
3. Se contém "rdt" ou "erd": adiciona "RDT"
4. Se contém "mapeamento" ou "psicossocial": adiciona "MAPEAMENTO PSIC."
5. Se contém "pgr": adiciona "PGR"
6. Ordena pelo array DEMAND_ORDER: ["AEP", "AET", "RDT", "MAPEAMENTO PSIC.", "PGR", "OUTROS"]
```

**Resultado para Pacotes**:
- `["AEP", "AET"]` → Label: `"Pacote AEP -> AET"`
- `["RDT"]` → Label: `"RDT"`
- `["AEP", "AET", "RDT"]` → Label: `"AEP -> AET -> RDT"`
- `[]` → Label: `"Aguardando definição"`

#### 3.2.5 Resolução do Plano de Serviço (resolveServicePlanFromRootCard)

**Função chave**: Lê campos do card pai e infere qual serviço foi contratado

Ordem de prioridade:
1. **Campos de serviço específico** (`SERVICE_FIELD_IDS`):
   - `criar_cards_filhos_nr1_oficial`
   - `criar_cards_filhos_nr1`
   - `servi_o_solicitado_aet_aep` — **Nota**: O valor preenchido é decisivo; um campo com nome "AET_AEP" mas valor "AET" só classifica como AET
   - `servi_o_solicitado_rdt`, `servi_o_solicitado_mapeamento_psicossocial_nr1`, `servi_o_solicitado_pgr`
   - `servi_o_que_ser_executado`
   - `tipo_de_tipo`, `tipo_de_demanda`, `tipo`, `tipo_de_documento_secundario`
   - Etiquetas de serviço

2. **Campos específicos por tipo**:
   - RDT, PGR, PSIC, AET, AEP (verifica presença + preenchimento)

3. **Fallback**: Classifica texto do título e campos concatenados

4. **Default final**: Se nada bater, retorna `"OUTROS"`

**Saída** (tipo `RoadmapServicePlan`):
```typescript
{
  demands: FlowDemandType[]; // Ex: ["AEP", "AET"]
  label: string;             // Ex: "Pacote AEP -> AET"
  source: string;            // Ex: "campo:servi_o_solicitado_aet_aep" ou "heuristica"
}
```

#### 3.2.6 Resolução de Tipo de Execução (resolveDemandTypeFromExecutionCard)

Entrada: Um card específico (filho ou pai sendo card único)

Saída: Um `FlowDemandType` (não array; singular)

Passos:
1. Verifica se campos têm tipo explícito (via `classifyFields`)
2. Se encontrou PSICOSSOCIAL nos campos: retorna `"MAPEAMENTO PSIC."`
3. Se encontrou AET/AEP/etc: retorna aquele tipo
4. Busca por IDs de campo específicos: se tem RDT_FIELD_IDS preenchido, retorna `"RDT"`; se tem PGR_FIELD_IDS, retorna `"PGR"`
5. Classifica texto do título + campos
6. Se texto classifica como PSICOSSOCIAL: retorna `"MAPEAMENTO PSIC."`
7. Se texto classifica como AET/AEP: retorna
8. Fallback para tokens no texto normalizado: se tem "rdt" ou "erd", retorna `"RDT"`; se tem "pgr", retorna `"PGR"`
9. Default: `"OUTROS"`

**Importante**: PGR é convertido para `"OUTROS"` na etapa de linha do dashboard (`pipefy-row.service.ts:628`). Razão: O dashboard foca em AEP/AET/RDT/Mapeamento Psic.; PGR é rastreado apenas como milestone de finalização.

### 3.3 Inferência de Tipo para COPSOQ (inferCopsoqTipoDemanda)

Para cards COPSOQ filhos:

1. Tenta classificar campos COPSOQ
2. Se não encontra: classifica texto do title + campos
3. **Fallback paramétrico**: Se nenhum tipo é identificado, usa fallback `"AEP"` por padrão (ou outro passado como argumento)

Retorna `PesquisaTipo` (AEP, AET, PSICOSSOCIAL).

---

## Seção 4 — Fluxo NR-01

### 4.1 Trilhas Operacionais Principais

De acordo com o diagrama BRH-Q&G-PO-008, o fluxo é dividido em **trilhas de suporte** (Comercial) e **trilhas de segurança** (ST):

**Trilha de Suporte**:
- Formulário Inicial
- Análise Contratual
- Pendência Atendimento (ciclo de volta com cliente)
- Aguardando Retorno do Cliente
- Demanda Finalizada Cliente

**Trilha de Segurança**:
- Triagem Técnica
- Agendamento de Visita Externa
- Aguardando Relatórios
- Pesquisa COPSOQ (subfluxo)
- Demandas em Elaboração
- Controle de Qualidade
- Rejeitados pelo CQ (volta para elaboração)
- Aguardando Apresentação ao Cliente
- PGR Reprovado pelo Cliente (volta para pendência)
- Enviar Demandas para Próxima Área
- Demandas Aprovadas
- Finalizações por tipo (RDT, AEP, AET, Ajuste PGR)

### 4.2 Pontos de Decisão Críticos

| Decisão | Critério | Ramificação |
|---------|----------|------------|
| **Documentação Completa?** | Campo ou audit da fase | Se não → Pendência Atendimento; Se sim → Agendamento |
| **Visita Obrigatória?** | Campo explícito OU (AEP/AET AND em Agendamento) | Se sim → Agendamento de Visita; Se não → Pesquisa |
| **Quórum Atingido?** | Campo quorum OR fase COPSOQ | Se não → Aguardando Relatórios; Se sim → Elaboração |
| **Laudo Aprovado CQ?** | Campo ou histórico de fase | Se não → Rejeitados; Se sim → Apresentação Cliente |
| **Cliente Aprovou?** | Transição para fase final | Se não → PGR Reprovado; Se sim → Finalizado |

### 4.3 Mapeamento de Macrofases do Modal

O painel projeta o fluxo em **macrofases** que variam por tipo de demanda (nr1-flow.service.ts:73-87):

```typescript
const ROADMAP_STAGE_DEFS_BY_DEMAND = {
  RDT: [
    TRIAGEM_STAGE,
    AGUARDANDO_RELATORIOS_STAGE,
    LAUDO_STAGE,
    APRESENTACAO_STAGE,
  ],
  AEP: [
    TRIAGEM_STAGE,
    VISITA_STAGE,
    PESQUISA_STAGE,
    LAUDO_STAGE,
    APROVACAO_STAGE,
  ],
  AET: [
    TRIAGEM_STAGE,
    VISITA_STAGE,
    PESQUISA_STAGE,
    LAUDO_STAGE,
    APRESENTACAO_STAGE,
  ],
  PGR: [
    TRIAGEM_STAGE,
    { id: "pgr", label: "PGR / Aprovação", match: (name) => ... },
  ],
  "MAPEAMENTO PSIC.": [
    TRIAGEM_STAGE, VISITA_STAGE, PESQUISA_STAGE, LAUDO_STAGE, APRESENTACAO_STAGE,
  ],
  OUTROS: [
    TRIAGEM_STAGE, VISITA_STAGE, PESQUISA_STAGE, LAUDO_STAGE, APRESENTACAO_STAGE,
  ],
};
```

**Definições de Match**:
- `TRIAGEM_STAGE`: fase contém "triagem" OU "analise"
- `VISITA_STAGE`: fase contém "agend" OU "visita"
- `PESQUISA_STAGE`: fase contém "pesquisa" OU "copsoq"
- `AGUARDANDO_RELATORIOS_STAGE`: fase = "aguardando relatorio" ou "aguardando relatorios" (exato)
- `LAUDO_STAGE`: fase contém "relatorio" OU "laudo" OU "elaboracao" OU "controle de qualidade" (mas não "aguardando relatorio")
- `APROVACAO_STAGE`: fase contém "aprov" OU "apresentacao" OU "arquivo"
- `APRESENTACAO_STAGE`: fase contém "apresentacao" OU "aprov" OU "arquivo"

### 4.4 Stepper de 5 Etapas (Visão Simplificada)

O painel exibe um stepper com 5 etapas independente da macrofase:
1. **Kick-off**: Se data de solicitação foi preenchida
2. **Visita**: Se visita foi realizada (data OU anexo de relatório)
3. **Pesquisa**: Se quórum COPSOQ foi atingido
4. **Laudo**: Se laudo final foi anexado
5. **PGR**: Se PGR foi aprovado (campo)

**Status Possíveis** (`StepStatus`): `"concluido"`, `"em_andamento"`, `"gargalo"`, `"pendente"`

**Semáforo** (`StepColor`):
- `"verde"` = concluído
- `"amarelo"` = em andamento
- `"vermelho"` = gargalo (aging > SLA_DEFAULT de 5 dias)
- `"cinza"` = pendente

**Lógica de Cálculo** (`pipefy-row.service.ts:355-389`):
```
1. Determina o índice da etapa atual
2. Se está na etapa atual E aging > DEFAULT_SLA_DAYS (5): status = "gargalo" (vermelho)
3. Se está na etapa atual E aging <= 5: status = "em_andamento" (amarelo)
4. Se já passou pela etapa: status = "concluido" (verde)
5. Se não chegou: status = "pendente" (cinza)
```

### 4.5 Saúde Operacional (Health Classification)

Função `classifyHealth()` (`pipefy-row.service.ts:391-417`) classifica o status consolidado:

```
If (faseAtual contém "agendamento" AND visitaObrigatoria=true AND visitaDone=false):
    statusSaude = "Aguardando Agendamento", situacao = "TRAVADO"
    
Else if (faseAtual contém "aguardando relatorio" AND quorumAtingido=false AND relatorioAepDone=false):
    statusSaude = "Gargalo de Pesquisa", situacao = "TRAVADO"
    
Else if (faseAtual contém "aprovacao" AND agingDias > DEFAULT_SLA_DAYS):
    statusSaude = "Aguardando Aprovação Cliente", situacao = "TRAVADO"
    
Else:
    statusSaude = "No Prazo", situacao = "SAUDAVEL"
```

---

## Seção 5 — KPIs e Métricas

### 5.1 Tabela de Referência de KPIs

Cada KPI é definido em `kpi-definitions.ts` e calculado em `dashboard-metrics.service.ts`:

#### 5.1.1 Pesquisas Ativas (pesquisasAtivas)

**Definição**: Quantidade de cards COPSOQ em **coleta ativa** (respondendo questionário)

**Fórmula**:
```
Conta cards COPSOQ com:
  fase atual = "Em Pesquisa" OU "Checklist"
```

**Fonte**: Pipe COPSOQ, função `isCopsoqColetaAtiva()` em `pesquisa-snapshot.service.ts:49-53`

**Cálculo em dashboard-metrics.service.ts**:
```
pesquisaSnapshot?.porTipo?.AEP + porTipo?.AET + porTipo?.PSICOSSOCIAL
```

**Casos de Borda**:
- Se COPSOQ está indisponível, retorna `null`
- Se uma pesquisa está em "Avaliação" ou "Laudo", não conta como ativa (ativa = coleta, não técnica)

**Lead-bearing Code**: `pesquisa-snapshot.service.ts:49-54`; `dashboard-metrics.service.ts:276` (porTipo)

---

#### 5.1.2 Laudos de FRPS em Elaboração (laudosEmElaboracao)

**Definição**: Quantidade de cards COPSOQ que já saíram da coleta e estão em **análise técnica** ou **elaboração de laudo**, antes de Finalizado/Arquivo.

**Fórmula**:
```
Conta cards COPSOQ com:
  fase atual contém "avaliacao" OU "laudo"
```

Equivale conceitualmente a `COPSOQ em andamento − Pesquisas ativas`, mas é calculado por flag direta (`isLaudoEmElaboracao`) — não por subtração — para evitar divergência se os recortes mudarem.

**Fonte**: Pipe COPSOQ, função `isCopsoqLaudoEmElaboracao()` em `pesquisa-snapshot.service.ts`

**Diferença para Pesquisas Ativas**:
- "Pesquisas ativas" = apenas coleta (Em Pesquisa + Checklist)
- "Laudos de FRPS em elaboração" = etapas técnicas após a coleta (Avaliação + Laudo)

**Status**: `degraded` se COPSOQ falhar

---

#### 5.1.3 Cards Aguardando Visita Externa (cardsAguardandoVisita)

**Definição**: Demandas que precisam de visita externa mas ainda não a realizaram

**Fórmula**:
```
Conta linhas onde:
  visitaObrigatoria = true
  AND visitaRealizada = false
```

**Como visita é considerada realizada**:
- Há data preenchida em `visitaTecnica` (qualquer dos aliases), OU
- Há anexo em `relatorioAep` (regra operacional: anexo = evidência forte de visita)

**Como visita obrigatória é identificada**:
1. Primário: Campo explícito `visitaObrigatoria` = "Sim"
2. Fallback: `tipoDemanda in [AEP, AET] AND faseAtual contém "agendamento"` (pipefy-row.service.ts:649-651)
3. RDT não entra no fallback; precisa ser explícito

**Lead-bearing Code**: `pipefy-row.service.ts:648-657`, `dashboard-metrics.service.ts:278-280`

---

#### 5.1.4 TM Elaboração Laudo (tmElaboracaoLaudo)

**Definição**: Tempo médio (em dias úteis) que o COPSOQ leva na etapa de laudo

**Fórmula**:
```
Para cada card COPSOQ:
  se (entrouEmAvaliacao AND entrouEmFinalizado):
    dias = diffBusinessDays(
      phases_history[Avaliação].firstTimeIn,
      phases_history[Finalizado].firstTimeIn
    )
  
Retorna: média dos dias
```

**Média**: Feita sobre cards com base suficiente. Cards ainda abertos não usam "hoje" para não inflar.

**Quando Exibe "-"**: Sem cards com entrada confiável em Avaliação E Finalizado

**Lead-bearing Code**: `pesquisa-snapshot.service.ts:144-147` (cálculo individual); `dashboard-metrics.service.ts:295` (agregação)

---

#### 5.1.5 TM Elaboração AET/AEP (tmElaboracaoAetAep)

**Definição**: Tempo médio de elaboração para demandas AET/AEP

**Fórmula**:
```
Para cada linha onde tipoDemanda in [AEP, AET]:
  se (entrouEmElaboracao AND saiu de Elaboração):
    dias = diffBusinessDays(
      phases_history[Demandas em Elaboração].firstTimeIn,
      firstTimeIn(CQ / Apresentação / Aprovada)
    )
  
Retorna: média dos dias
```

**Source**: Roadmap NR-01 phases_history, calculado em `pipefy-row.service.ts:764-768`

**Quando Exibe "-"**: Sem base suficiente

**Lead-bearing Code**: `pipefy-row.service.ts:764-768` (tmElaboracaoLaudoDias)

---

#### 5.1.6 TM Relatório Visita (tmRelatorioVisita)

**Definição**: Tempo médio entre início do agendamento e realização da visita

**Fórmula**:
```
Para cada linha com visitaRealizada:
  dataInicio = firstTimeIn(Agendamento) OR firstTimeIn(Triagem)
  dataFim = visitaTecnica (data de realização)
  
  dias = diffBusinessDays(dataInicio, dataFim)
  
Retorna: média dos dias
```

**Nota Importante**: Anexo de relatório **confirma** que visita aconteceu para contagens operacionais, mas **não substitui** a data real da visita neste TM.

**Lead-bearing Code**: `pipefy-row.service.ts:770-772`

---

#### 5.1.7 Ciclo de Vida AEP (cicloVidaAep)

**Definição**: Tempo total do primeiromovimento AEP até finalização/aprovação cliente

**Fórmula**:
```
firstAepStart = primeiro phases_history que contém "aep"
finalClienteStart = primeiro phases_history que contém "aprov" OR "pgr" OR "cliente"

se ambas:
  dias = diffDaysBetween(firstAepStart, finalClienteStart)
```

**Dias Corridos**: Usa `diffDaysBetween()` que calcula dias úteis

**Quando Exibe "-"**: Sem marco inicial/final

**Lead-bearing Code**: `pipefy-row.service.ts:779-780`

---

#### 5.1.8 Ciclo de Vida AET

**Definição**: Idem AEP, mas com fases contendo "aet"

**Lead-bearing Code**: `pipefy-row.service.ts:781-782`

---

#### 5.1.9 Quórum Pesquisa (quorumPesquisa)

**Definição**: Percentual de cards COPSOQ (no recorte filtrado) com quórum atingido

**Fórmula**:
```
quorumAtingido = cards COPSOQ com campo quorum = "Sim" / "Atingido" / "OK"
quorumTotal = todos os cards COPSOQ no recorte

percentual = (quorumAtingido / quorumTotal) * 100
```

**Como Quórum é Detectado**: Campo COPSOQ normalizado via `toBoolLike()`:
- `"sim"`, `"true"`, `"atingido"`, `"ok"`, `"yes"` → true
- `"nao"`, `"false"`, `"pendente"`, `"no"`, `"nao atingido"` → false
- Outro → null

**Lead-bearing Code**: `pipefy-row.service.ts:255-261` (toBoolLike); `dashboard-metrics.service.ts:293-296`

---

#### 5.1.10 Iniciados x Completos (iniciadosCompletos)

**Definição**: Volume mensal de cards iniciados vs. finalizados, últimos 6 meses

**Fórmula**:
```
Para cada jornada (agrupada por rootCardId):
  dataInicio = toMonthKey(
    firstValidDate([dataInicioFluxo, dataSolicitacao])
  )
  dataFim = toMonthKey(dataFinalizacaoCliente)
  
  if (dataInicio em últimos 6 meses):
    iniciadosPorMes[dataInicio] += 1
  if (dataFim em últimos 6 meses):
    completosPorMes[dataFim] += 1
```

**Janela Temporal**: Últimos 6 meses calculados dinamicamente via `lastMonths(6)` (`dashboard-metrics.service.ts:86-97`)

**Lead-bearing Code**: `dashboard-metrics.service.ts:150-217` (buildMonthlyFlowAndDemandVolume)

---

#### 5.1.11 Volume por Tipo de Demanda (volumeTipoDemanda)

**Definição**: Distribuição de tipos de demanda dos **iniciados** nos últimos 6 meses

**Fórmula**:
```
Para cada jornada iniciada (em últimos 6 meses):
  demandTypes = serviceDemandTypes[demanda]
  
  forEach demandType:
    volumeTipoDemanda[demandType] += 1
```

**Importante**:
- Agrupa por **jornada** (rootCardId), não por linha individual
- Uma jornada com "Pacote AEP -> AET" soma 1 em AEP E 1 em AET
- PGR é somado em `"OUTROS"` para manter foco visual

**Lead-bearing Code**: `dashboard-metrics.service.ts:161-191` (demandTypesForJourney)

---

### 5.2 Big Numbers (Números Principais da Primeira Aba)

Função: `calculateBigNumbers()` em `dashboard-metrics.service.ts:264-431`

Retorna:
```typescript
{
  pesquisaSourceStatus: "ready" | "degraded",
  qtdAepOuAtsElaboracao: number,
  qtdPesquisasAtivas: number | null,
  pesquisasAtivasPorTipo: { AEP, AET, PSICOSSOCIAL },
  qtdLaudosEmElaboracao: number | null,
  laudosEmElaboracaoPorTipo: { AEP, AET, PSICOSSOCIAL },
  qtdAguardandoVisita: number,
  tmElaboracaoLaudo: number | null,
  tmElaboracaoAetAep: number | null,
  tmElaboracaoRelatorioVisita: number | null,
  cicloVidaAep: number | null,
  cicloVidaAet: number | null,
  quorumAtingido: number | null,
  quorumTotal: number | null,
  quorumPercent: number | null,
  volumeTipoAnalise: [[chave, count], ...],
  volumeTipoDemanda: { AEP, AET, RDT, "MAPEAMENTO PSIC.", PGR, OUTROS },
  fluxoMensal: [{ monthKey, month, iniciados, completos }, ...],
  fluxoComposicao: [FlowCompositionItem],
  qtdGrupos: number,
  qtdEmpresas: number,
  tierDistribution: [[tier, count], ...],
  squadDistribution: [[squad, count], ...],
  responsavelDistribution: [[responsavel, count], ...],
  faseProjetoDistribution: [[fase, count], ...],
  companyKpis: CompanyKpi[],
  companyTotals: {
    visitaAgendada: number,
    visitaRealizada: number,
    laudoEmitido: number,
    emDia: number,
    atraso: number,
  },
}
```

---

### 5.3 Company KPIs (Folha de Empresas)

Objeto `CompanyKpi`:

```typescript
{
  id: string,                  // ID da linha
  pipefyUrl: string,           // URL do card executionCard no Pipefy
  empresa: string,
  grupoEmpresa: string | null,
  servico: string,             // Label do tipo de demanda
  faseAtual: string | null,
  faseProjeto: ProjectPhaseGroup, // Mapeamento macroscópico da fase
  tempoNaFaseDias: number | null,
  visitaAplicavel: boolean,    // AEP/AET/Mapeamento = true; RDT = false
  visitaAgendada: boolean,     // tem data planejada OU visita obrigatória pendente
  visitaAgendadaMotivo: string, // Explicação legível
  visitaRealizada: boolean,
  visitaRealizadaMotivo: string,
  laudoEmitido: boolean,
  statusPrazo: "Em dia" | "Atraso",
  prazoMotivo: string,
  slaAtualDias: number | null,
  slaAtualLimiteDias: number | null,
}
```

**Mapeamento ProjectPhaseGroup** (`dashboard-metrics.service.ts:219-241`):

| Fase Normalizada | ProjectPhaseGroup |
|------------------|-------------------|
| contém "formulario" OU "solicitacao" | Formulário Inicial |
| contém "analise contratual" | Análise Contratual |
| contém "triagem" | Triagem Técnica |
| contém "agend" OU "visita" | Agendamento de Visita |
| = "aguardando relatorio(s)" | Aguardando Relatórios |
| contém "elaboracao" OU "demanda em elaboracao" | Demanda em Elaboração |
| contém "controle de qualidade" OU "rejeitado" | Controle de Qualidade |
| contém "retorno" OU "pendencia" OU "cliente" | Aguardando Cliente |
| contém "arquivo" | Arquivado |
| contém "finalizada" OU "finalizacao" OU "finalizado" OU "concluido" | Demanda Finalizada |
| outro | Outras |

---

### 5.4 Regras de Cálculo Transversais

#### 5.4.1 Dias Úteis

**Função**: `businessDaysBetweenDates()` em `pipefy-row.service.ts:78-91`

```
Conta apenas segunda a sexta (day !== 0 && day !== 6)
Não inclui feriados (regra atual não implementada; TODO potencial)
```

Também presente em `pesquisa-snapshot.service.ts:18-35` (diffBusinessDays).

**Importante**: A normalização de data usa `startOfDay()` para comparar apenas datas, não horas. Isso evita ambiguidade ao calcular diferenças.

#### 5.4.2 Normalização de Data

Função `parseDate()` em `pipefy-row.service.ts:263-302` suporta:
- ISO 8601 padrão
- Formato brasileiro: `DD/MM/YYYY`
- Formato textual português: `DD de [mês] de YYYY[, HH:MM]`
  - Exemplo: `5 de maio de 2026, 14:30`

#### 5.4.3 Booleanos Fuzzy

Função `toBoolLike()` em `pipefy-row.service.ts:255-261`:

```
Entrada normalizada:
  "nao", "false", "pendente", "no", "nao atingido" → false
  "sim", "true", "atingido", "ok", "yes" → true
  outro → null
```

#### 5.4.4 Filtros Inteligentes de Relatórios AEP

Campo `relatorioAep` (anexar_relat_rio_elaborado) serve duplo propósito:
- Conta como laudo final (regra em `pipefy-row.service.ts:634-635`)
- Confirma visita realizada (quando data não está preenchida)

---

## Seção 6 — Big Numbers (Números Principais da Tela)

### 6.1 Cartões Informativos da Primeira Página

O componente `DashboardBigNumbers` (`dashboard-big-numbers.tsx`) exibe 6 cartões:

1. **Pesquisas Ativas**
   - Exibe: número + distribuição por tipo (AEP/AET/Psicossocial)
   - KPI: `pesquisasAtivas`
   - Se COPSOQ falhar: exibe `null`

2. **Cards Aguardando Visita**
   - Exibe: número simples
   - KPI: `cardsAguardandoVisita`
   - Sempre disponível

3. **Laudos de FRPS em Elaboração**
   - Exibe: número + distribuição por tipo (AEP/AET/Psicossocial)
   - KPI: `laudosEmElaboracao`
   - Cards COPSOQ em fase de Avaliação ou Laudo
   - Se COPSOQ falhar: exibe `null`

4. **TM Elaboração Laudo COPSOQ**
   - Exibe: número em dias úteis ou "-"
   - KPI: `tmElaboracaoLaudo`

5. **Quórum Pesquisa**
   - Exibe: "X% (Y atingidos de Z totais)"
   - KPI: `quorumPesquisa` (percentual)
   - Se COPSOQ falhar: exibe `null`

6. **AEP/AET em Elaboração**
   - Exibe: número de cards
   - Filtrado: `tipoDemanda in [AEP, AET] AND faseAtual contém "elaboracao" AND nenhuma etapa PGR concluída`

---

### 6.2 Cartões de Métrica Secundária (Aba "Estatísticas")

Componente `DashboardMainKpis` exibe:

- **TM AET/AEP Elaboração**
- **TM Visita Externa**
- **Ciclo AEP**
- **Ciclo AET**
- **Iniciados x Completos** (gráfico de 6 meses)
- **Volume por Tipo de Demanda** (distribuição)
- **Distribuição por Tier**
- **Distribuição por Squad**
- **Distribuição por Responsável**
- **Distribuição por Fase**

Componente `DashboardCompanyKpis` exibe tabela de métricas por empresa:
- Visita Agendada / Realizada / Laudo Emitido
- Status de Prazo (Em dia / Atraso)
- Lead Time

---

## Seção 7 — Filtros e Agrupamentos

### 7.1 Filtros Disponíveis (DashboardFilters)

O painel suporta filtros sobre o dataset após sincronização:

```
1. Empresa (by grupoEmpresa se disponível, senão empresa)
2. Tier
3. Squad
4. Status de Prazo (Em dia / Atraso)
5. Tipo de Demanda
6. Fase Atual
7. Situação Operacional (SAUDAVEL / TRAVADO)
```

**Lógica de Aplicação**: AND entre todos; cada filtro reduz o dataset

**Interação**: Filtros são aplicados **após** a sincronização, não durante. Isso permite visualização dinâmica sem re-sync.

---

### 7.2 Agrupamentos

A tabela principal agrupa por:
1. **rootCardId**: Uma jornada = um card pai e seus filhos/pesquisas associados
2. **Tabela de Empresas**: Agrupa **linhas únicas** (deduplicadas por rootCardId) com score de representatividade

**Score de Representatividade** (`dashboard-page-client.tsx:73-85`):
```
score = 0
if (id === rootCardId) score += 1000      // Favorece card pai
if (temEtiqueta("nr1")) score += 200       // Favorece com tag NR1
if (tipoDemanda !== "OUTROS") score += 60  // Favorece classificado
if (relatedCopsoqCardIds.length > 0) score += 30  // Favorece com COPSOQ
if (!éfaseTemporaria) score += 20          // Favorece fases avançadas
```

---

## Seção 8 — Visualizações

### 8.1 Tabela Principal (DashboardTable)

Colunas e Regras:

| Coluna | Dados | Lógica |
|--------|-------|--------|
| **Empresa** | Nome + Tier + Squad + Etiquetas | Extração de `grupoEmpresa` ou `empresa` |
| **Status Global** | Stepper 5 etapas + Fases macro | Agregação de 5 macrofases do modal NR1Flow |
| **Quórum** | "Atingido" / "Pendente" / "-" | Baseado em `quorumAtingido` |
| **Prazo** | "No Prazo" / "Aguardando..." / "Atraso" | `statusSaude` da health classification |
| **Lead Time** | "X dias úteis" | `leadTimeTotalDays` do audit |

**Clique de Linha**: Abre modal `DashboardDetailsModal` com árvore NR1Flow completa

---

### 8.2 Modal de Detalhes (DashboardDetailsModal)

Exibe hierarquia completa da jornada:

```
Cabeçalho:
  [Empresa] — [Grupo] — [Lead Time Total]
  "Serviço: [Pacote AEP->AET]"

Árvore de Demandas:
  ├─ RDT
  │   ├─ Roadmap Stages: [Triagem] [Aguardando Rel.] [Laudo] [Apresentação]
  │   ├─ Status: Concluído / Em andamento / Pendente
  │   └─ Linked COPSOQ: [nenhum]
  │
  ├─ AEP
  │   ├─ Roadmap Stages: [Triagem] [Visita] [Pesquisa] [Laudo] [Aprovação]
  │   ├─ COPSOQ Stages (subfluxo): [Em Pesquisa] [Checklist] [Avaliação] [Laudo] [Finalizado]
  │   ├─ Status: Concluído / Em andamento / Pendente
  │   └─ Linked COPSOQ: [card IDs]
  │
  └─ AET
      ├─ Roadmap Stages: [Triagem] [Visita] [Pesquisa] [Laudo] [Apresentação]
      ├─ COPSOQ Stages: [Em Pesquisa] [Avaliação] [Laudo] [Finalizado] (sem Checklist)
      ├─ Status: Concluído / Em andamento / Pendente
      └─ Linked COPSOQ: [card IDs]
```

**Diferença AET vs AEP no COPSOQ**: AET não usa fase "Checklist" (3 fases vs. 5)

---

### 8.3 Tabela de Empresas (CompanyKpis Sheet)

Exibe uma linha por empresa com colunas:

| Coluna | Descrição |
|--------|-----------|
| Empresa | Nome + Grupo |
| Fase | `faseProjeto` mapeado |
| Tempo na Fase | `tempoNaFaseDias` |
| Visita Agendada | Booleano |
| Visita Realizada | Booleano |
| Laudo Emitido | Booleano |
| Prazo | "Em dia" / "Atraso" |

---

## Seção 9 — Pesquisas (Snapshot COPSOQ)

### 9.1 O que é Pesquisa Snapshot

Arquivo: `pesquisa-snapshot.service.ts`

Um **snapshot** é uma fotografia unificada de todos os cards COPSOQ encontrados durante a sincronização. Ele é construído uma única vez por sync (não por linha).

**Estrutura**:
```typescript
type PesquisaSnapshotPayload = {
  status: "ready" | "degraded",
  tmLaudoCopsoqDias: number | null,
  items: PesquisaSnapshotItem[],
};

type PesquisaSnapshotItem = {
  id: string,
  parentIds: string[],          // IDs dos cards pai (root ou execution)
  isAtiva: boolean,             // Em coleta ativa
  isColetaAtiva: boolean,       // Idem
  isEmAndamento: boolean,       // Coleta + análise
  tipo: "AEP" | "AET" | "PSICOSSOCIAL",
  faseAtual: string | null,
  quorumAtingido: boolean | null,
  empresa: string | null,
  tier: string | null,
  squad: string | null,
  grupoEmpresa: string | null,
  responsavelElaboracao: string | null,
  gestorConta: string | null,
  linkedParentId: string | null,
  tmLaudoCopsoqDias: number | null,
  phasesHistory: PhaseHistory[],
};
```

### 9.2 Construção do Snapshot

Função: `buildPesquisaSnapshot()` em `pesquisa-snapshot.service.ts:184-220`

Passos:
1. Monta mapa de **linked context**: qual root/execution SST gerou cada card COPSOQ (via relação Pipefy)
2. Para cada card COPSOQ encontrado:
   - Busca histórico de fases (apenas se está finalizado, para calcular TM Laudo)
   - Classifica tipo de demanda (inferido do card, fallback do execution parent, fallback do root, default AEP)
   - Extrai metadados (empresa, tier, squad, grupo, responsáveis)
   - Calcula TM Laudo se em Finalizado

3. Calcula **TM Laudo médio** para o snapshot inteiro via `avgNumbers()`

4. Retorna snapshot com status `"ready"` ou `"degraded"` (se falha)

### 9.3 Vinculação COPSOQ ao Roadmap

Arquivo: `nr1-case-graph.service.ts:130-142`

```
Para cada card COPSOQ:
  parentIds = relationCards(card.parent_relations).map(p => p.id)
  
  linkedDemandIds = parentIds
    .filter(id => está em Roadmap)
    .flatMap(id => {
      const children = childrenOf(id);
      return children.length === 1 ? [children[0].id] : [id];
    })
  
  if linkedDemandIds.empty:
    orphanCopsoqCards.push(card)
  else:
    forEach linkedDemandId:
      copsoqByDemandId[linkedDemandId].push(card)
```

**Regra de Deambiguação**: Se COPSOQ aponta para card pai (root) mas há apenas **um filho**, associa ao filho. Se há múltiplos filhos ou nenhum, associa ao root.

### 9.4 COPSOQ Órfão (Diagnóstico)

Cards COPSOQ que não conseguem ser vinculados a nenhum Roadmap são coletados em `orphanCopsoqCards`. Eles:
- Ainda são inclusos no snapshot para diagnóstico
- Aparecem em KPIs globais
- Não influenciam cálculos específicos da jornada

---

## Seção 10 — Regras Especiais e Casos de Borda

### 10.1 "Não Classificado" (OUTROS)

Quando nenhuma regra de classificação se aplica:
- PGR é convertido para `"OUTROS"` no nível de DashboardRow (painel foca em AEP/AET/RDT/Mapeamento)
- Exibido como `"Aguardando definição"`
- Afeta cálculos de volume e indicadores

**Regra**: Um card com apenas tag "PGR" ou campo `servi_o_solicitado_pgr` aparece como `"OUTROS"` na tabela, mas seus milestones (pgrConcluido) ainda são rastreados no stepper.

---

### 10.2 Relatório AEP como Dupla Função

Campo `anexar_relat_rio_elaborado` (`relatorioAep`) serve para:
1. **Confirmar visita realizada** (quando `visitaTecnica` não tem data)
2. **Marcar laudo final emitido**

**Precedência** (`pipefy-row.service.ts:634-635`):
```
laudoFinal = laudoFinalResolved?.value OR relatorioAep
```

**Visita Realizada** (`pipefy-row.service.ts:665-667`):
```
visitaRealizadaPorRelatorio = isFilled(relatorioAep)
visitaDone = isFilled(visitaTecnica) OR visitaRealizadaPorRelatorio
```

---

### 10.3 Visita Obrigatória — Fallback Heurístico

Regra em `pipefy-row.service.ts:648-657`:

```
visitaObrigatoriaFonte = "";

1. Se campo explícito = "Sim":
   visitaObrigatoria = true
   visitaObrigatoriaFonte = "campo"

2. Se nenhum campo explícito, aplica fallback:
   if (tipoDemanda in [AEP, AET] AND faseAtual contém "agendamento"):
     visitaObrigatoria = true
     visitaObrigatoriaFonte = "fallback-aep-aet-agendamento"

3. RDT não entra nesse fallback:
   if (tipoDemanda === "RDT"):
     visitaObrigatoria = (campo explícito === true)
     visitaObrigatoriaFonte = "nao-aplicavel" (se sem campo)
```

**Lead-bearing Code**: Exato em `pipefy-row.service.ts:648-657`

---

### 10.4 Atraso AEP (Prazo Vencido)

Regra em `pipefy-row.service.ts:662-663`:

```
dueDate = parseDate(entregaPrevistaAep)
aepAtrasado = Boolean(dueDate)
              AND !isFilled(laudoFinal)
              AND (dueDate.getTime() < Date.now())
```

Se verdadeiro, o status de prazo no CompanyKpi muda para "Atraso".

---

### 10.5 COPSOQ Pendente vs. Em Andamento

Arquivo: `pipefy-row.service.ts:658-660`

```
copsoqPendente = (statusCopsoq contém "em pesquisa" OR "checklist")
                 OR (quorumAtingido === false)
```

Se copsoqPendente = true, o card está bloqueado na etapa de Pesquisa.

---

### 10.6 Cards Filhos Ocultos

Arquivo: `nr1-case-graph.service.ts:57-59`

```
isHiddenExecutionChild(card) = 
  fieldValue(card, ["card_filho_ocutlo", "card_filho_oculto"]) = "Sim/OK"
```

Cards marcados como ocultos podem ser agrupados pelo título do pai mesmo sem relação explícita. Regra de compatibilidade.

---

### 10.7 Duração em Fases (Audit)

Arquivo: `pipefy-row.service.ts:437-503`

```
Para cada fase no histórico:
  if (fase atual):
    days = dateToDays(firstTimeIn)
      // Dias desde entrada até hoje
  else:
    days = diffDaysBetween(firstTimeIn, nextFirstTimeIn)
      // Dias entre entrada e saída
```

Se há `schedulePlanningDays` (data de visita planejada), isso sobrescreve duração de Agendamento para representar quando foi agendado.

---

### 10.8 Etapa Atual Index

Regra em `pipefy-row.service.ts:335-353`

Determina qual dos 5 passos do stepper é o "atual":

```
4. Se PGR foi feito: step 4
3. Se relatório AEP foi feito: step 3
2. Se fase contém "pesquisa" ou "copsoq": step 2
1. Se fase contém "agenda" ou "visita": step 1
0. Se fase contém "triagem" ou "analise": step 0
```

Se nenhuma regra bater: step 0 (triagem).

---

### 10.9 Aging Ajustado (Agendamento)

Arquivo: `pipefy-row.service.ts:747-748`

```
if (faseAtual contém "agendamento" AND schedulePlanningDays existe):
  agingAjustado = schedulePlanningDays
else:
  agingAjustado = agingDias
```

Isso faz o aging refletir tempo até a visita planejada, não tempo desde entrada em agendamento.

---

### 10.10 Quórum Fallback no Card Pai

Se o card pai tem campo de quórum preenchido (mesmo sem COPSOQ filho):

```
statusCopsoq = card_copsoq?.current_phase?.name
               OR (quorumRaw ? "Pesquisa (campo no card pai)" : null)
```

Permite rastrear quórum mesmo quando COPSOQ está desvinculado.

---

### 10.11 Feriados (TODO)

Documentação em `kpis-calculo-e-campos.md:66-74`:
> "Hoje o painel considera: segunda a sexta como dias úteis; sábado e domingo como não úteis; **não há tratamento de feriados na lógica atual.**"

---

### 10.12 Health Classification — Ordem de Prioridade

Arquivo: `pipefy-row.service.ts:391-417`

A saúde é avaliada nesta ordem (primeira condição verdadeira vence):

1. **Agendamento Travado**: Fase = agendamento AND visita obrigatória AND visita não realizada
2. **Gargalo de Pesquisa**: Fase = aguardando relatorio AND quórum não atingido AND laudo não feito
3. **Aprovação Atrasada**: Fase = aprovação AND aging > 5 dias
4. **No Prazo**: Default

---

## Seção 11 — Glossário de Domínio

| Termo | Definição |
|-------|-----------|
| **NR-01** | Norma Regulamentadora 1 (saúde ocupacional), foco em riscos psicossociais |
| **Roadmap NR-01** | Card pai no Pipefy que define a demanda contratada |
| **Card Pai** | Card raiz que define tipo de serviço e metadados da empresa |
| **Card Filho** | Card de execução específica (AEP, AET, RDT, etc.) |
| **COPSOQ** | Questionário para avaliação de riscos psicossociais; implementado como pipe separado no Pipefy |
| **Quórum** | Número mínimo de respostas do COPSOQ para validar amostra |
| **AEP** | Análise Ergonômica Preliminar; avaliação rápida de riscos ergonômicos |
| **AET** | Análise Ergonômica do Trabalho; avaliação profunda de ergonomia; pode seguir AEP |
| **RDT** | Revisão Documental Técnica; auditoria de documentação sem visita presencial |
| **PGR** | Programa de Gestão de Riscos; saída final do processo |
| **Mapeamento Psicossocial** | Análise integrada de riscos psicossociais (COPSOQ + recomendações) |
| **Pacote AEP -> AET** | Serviço contratado que começa com AEP e evolui para AET |
| **Macrofase** | Agrupamento visual de fases do Pipefy em 5-7 categorias (Triagem, Visita, Pesquisa, Laudo, Aprovação) |
| **Stepper** | Visualização dos 5 passos macro: Kick-off, Visita, Pesquisa, Laudo, PGR |
| **Lead Time** | Tempo total (dias úteis) desde criação até finalização |
| **Aging** | Tempo (dias úteis) gasto na fase atual |
| **SLA** | Service Level Agreement; prazo máximo recomendado para uma fase |
| **TM** | Tempo Médio (dias úteis) de um indicador |
| **Gargalo** | Situação em que aging > SLA (semáforo vermelho) |
| **Saúde** | Status operacional consolidado (SAUDAVEL vs. TRAVADO) |
| **Tier** | Nível de estratégia da empresa (T1, T2, etc.) |
| **Squad** | Equipe responsável pelo atendimento |
| **Grupo Empresa** | Holding ou grupo corporativo (BR NET, etc.) |
| **Responsável pela Elaboração** | Pessoa que produziu o laudo/relatório |
| **Gestor de Conta** | Gerente comercial do cliente |
| **Dias Úteis** | Segunda a sexta; exclui finais de semana e (teoricamente) feriados |

---

## Seção 12 — Pontos de Atenção e Dívidas Técnicas

### 12.1 TODOs Encontrados no Código

1. **Feriados não implementados** (kpis-calculo-e-campos.md e pipefy-row.service.ts)
   - Cálculos de dias úteis não excluem feriados brasileiros
   - Impacto: TMs e SLAs podem estar ligeiramente inflados

2. **Campo de Análise Ambíguo** (demand-classification.service.ts:129)
   - `servi_o_solicitado_aet_aep` pode ter ID contendo "AEP" e "AET", mas valor podendo ser apenas um
   - Código trata corretamente (lê o value, não o label)
   - Mas é fonte potencial de confusão futura

3. **Relatório AEP como Proxy de Visita** (pipefy-row.service.ts:667)
   - Usar anexo de relatório para confirmar visita é heurística operacional
   - Se alguém anex ar relatório sem visita real, métrica fica enviesada
   - Recomendação: documento explícito de protocolo operacional

### 12.2 Inconsistências Aparentes

1. **PGR desaparece no Nível de Linha**
   - Classificação marca PGR corretamente
   - Mas ao construir DashboardRow, PGR vira OUTROS
   - Painel ainda rastreia pgrConcluido no milestone
   - Razão: Design de UX para focar no processo técnico (AEP/AET/RDT/Mapeamento), não na finalização PGR

2. **Quórum pode vir de dois lugares**
   - Card COPSOQ filho (pipe 306675128)
   - Campo quorum no card pai SST
   - Se ambos preenchidos, card COPSOQ vence
   - Pode levar a inconsistência se valores divergem

3. **Fases de COPSOQ não têm IDs específicos**
   - São identificadas apenas por nome ("Em Pesquisa", "Checklist", etc.)
   - Se nome mudar no Pipefy, quebra
   - Recomendação: mapear fases por ID quando possível

### 12.3 Decisões de Design Questionáveis

1. **Average Absoluto sem Tratamento de Outliers**
   - `avgNumbers()` em `dashboard-metrics.service.ts` não remove outliers
   - Se um TM leva 200 dias e a maioria leva 5 dias, média fica 100+
   - Recomendação: implementar mediana ou quartis como alternativa

2. **Normalização de Grupo em três lugares**
   - `extractGroupName()` em `pipefy-row.service.ts`
   - `extractGroupName()` em `pesquisa-snapshot.service.ts`
   - Lógica duplicada e sem testes unitários visíveis

3. **Histórico de Fases Fetched Sob Demanda**
   - Só busca histórico completo se card está Finalizado (linha 63-65 em pesquisa-snapshot.service.ts)
   - Para cards abertos, TM Laudo fica null
   - Se TM é crítico, poderia ser prefetched em paralelo

### 12.4 Dependências Implícitas

1. **Modal NR1Flow depende de snapshot COPSOQ**
   - Se snapshot falha (status = degraded), modal fica incompleto
   - Sem fallback robusto

2. **Tabela deduplicação por representatividade**
   - Score é heurístico
   - Se regras mudam, exibição pode ficar estranha
   - Recomendação: documentar score visualmente na UI

3. **Filtros aplicados in-memory após sync**
   - Não há pré-indexação; cada filtro varre todas as linhas
   - Performance degradada com 10k+ linhas
   - Recomendação: implementar índices ou virtualization

### 12.5 Autenticação e Autorização

1. **Domain-only Auth**
   - Apenas `@grupobrmed.com.br` pode logar
   - Sem controle granular de permissões
   - Qualquer usuário do domínio vê todos os cards

2. **JWT sem refresh**
   - Sessão é JWTem memory (next-auth config)
   - Sem refresh token ou expiração explícita
   - Pode levar a sessão estale

### 12.6 Resiliência à Falha

1. **Health Check Básico**
   - Apenas valida que Pipefy responde (query `me { id }`)
   - Não valida permissões ou cotas

2. **Retry com Backoff Exponencial**
   - 4 tentativas com sleep `400 * 2^attempt` (400ms, 800ms, 1600ms, 3200ms)
   - Total: ~6 segundos de espera máxima
   - OK para falhas transitórias; inadequado para throttling (429)

3. **Concorrência Hardcoded**
   - Sempre 4 workers em paralelo
   - Não ajusta baseado em feedback da API
   - Pode causar 429 em picos

---

## Seção 13 — Estrutura de Dados Chave e Fluxo de Sincronização

### 13.1 Pipeline de Sincronização (syncDashboardUseCase)

```
1. healthCheck() → validar conexão Pipefy
2. fetchAllCardsByPhase() em paralelo para cada PHASE_ID
   └─ Retorna cards brutos do Roadmap (nivel root + discovery)
3. Filtra apenas cards com tipo_de_documento = "ROADMAP NR 01"
4. fetchCardDetails() em concorrência 4 para cada card descoberto
   └─ Carrega campos, histórico de fases, child_relations
5. addExecutionChildrenFromDetails() - expande filhos SST
6. addCopsoqChildrenFromDetails() - expande netos COPSOQ
7. fetchMissingRootCards() - recupera pais de filhos órfãos
8. buildNr1CaseGraph() - constrói hierarquia pai → filho → COPSOQ
9. buildPesquisaSnapshot() - fotografia global de COPSOQ
10. Para cada demanda no grafo:
    └─ worker pool (concorrência 4):
       ├─ getDetails(executionCard.id)
       ├─ getDetails(rootCard.id) [se diferente]
       └─ buildDashboardRow() → emite onRow()
```

**Cache**: `detailsById` reutiliza buscas durante a sincronização

**Callbacks de Progresso**:
- `onConnection(status, message)` — estado da conexão
- `onTotals(scanned, filtered, detailed)` — contadores
- `onRow(row)` — linha pronta
- `onCardError(cardId, message)` — erros por card (sem interromper)
- `onPesquisaSnapshot(snapshot)` — snapshot COPSOQ único por sync
- `shouldStop()` — permite cancelamento

### 13.2 Persistência em Cache

Arquivo: `dashboard-cache.data.ts` (presumido; não visto)

Pipeline do cliente:
1. Tenta carregar cache persistido (`fetchPersistedDashboardCache()`)
2. Se hit: exibe dados antigos + inicia sync em background
3. Após sync: salva novo cache (`savePersistedDashboardCache()`)
4. Usa lock `dashboard-cache/refresh-lock` para evitar múltiplos syncs simultâneos

**Auto-refresh**: A cada 10 minutos (`AUTO_SYNC_INTERVAL_MS = 600000ms`), se único tab pode claimar o lock.

---

### 13.3 Estruturas Principais (Types)

```typescript
// Hierarquia Pipefy
type CardNode = { id, title, pipe, current_phase, fields, parent_relations }
type CardDetails = CardNode + { phases_history, child_relations }
type ChildCard = CardDetails (neto no grafo)

// Grafo interno
type Nr1CaseGraph = {
  cases: Nr1Case[],
  allCopsoqCards: CardNode[],
  orphanCopsoqCards: CardNode[],
}
type Nr1Case = { rootCard, demands: Nr1CaseDemand[] }
type Nr1CaseDemand = { executionCard, relatedCopsoqCards, relationSource }

// Saída do Dashboard
type DashboardRow = {
  id, empresa, grupoEmpresa, tier, squad, etiqueta,
  faseAtual, agingDias,
  ...datas (dataSolicitacao, diaVisitaPlanejada, visitaTecnica, ...),
  ...flags (visitaObrigatoria, aepAtrasado, ...),
  tipoDemanda, serviceDemandTypes, servicePackageLabel,
  operational: { statusSaude, situacao, stepper, etapaAtualIndex },
  nr1Milestones: { visitaObrigatoria, visitaRealizada, copsoqPendente, ... },
  ... TMs (tmElaboracaoLaudoDias, cicloAepFinalizadoDias, ...),
  debugFields: [{ metric, source, fieldId, fieldLabel, value }, ...],
}

// Snapshot COPSOQ
type PesquisaSnapshotPayload = {
  status: "ready" | "degraded",
  tmLaudoCopsoqDias: number | null,
  items: PesquisaSnapshotItem[],
}
type PesquisaSnapshotItem = {
  id, parentIds[], isAtiva, isEmAndamento, tipo, faseAtual, quorumAtingido,
  empresa, tier, squad, grupoEmpresa, responsavelElaboracao, gestorConta,
  linkedParentId, tmLaudoCopsoqDias, phasesHistory,
}

// Modal (árvore completa de demanda)
type Nr1FlowTree = {
  title, group, leadTimeDays, servicePackageLabel, demands,
}
type Nr1FlowDemand = {
  type, label, status, planned,
  rootCardIds[], executionCardIds[], copsoqCardIds[],
  roadmapStages[], copsoqStages[],
  currentRoadmapPhase, currentCopsoqPhase,
  rowsCount, copsoqCount,
}
type Nr1FlowStage = { id, label, status: "done"|"current"|"pending", days }

// Métricas Grandes
type DashboardBigNumbers = {
  pesquisaSourceStatus, qtdAepOuAtsElaboracao, qtdPesquisasAtivas, ...
  volumeTipoAnalise, volumeTipoDemanda, fluxoMensal[], fluxoComposicao[],
  tierDistribution, squadDistribution, responsavelDistribution, faseProjetoDistribution,
  companyKpis[], companyTotals,
}
type CompanyKpi = {
  id, pipefyUrl, empresa, grupoEmpresa, servico, faseAtual, faseProjeto,
  tempoNaFaseDias, visitaAplicavel, visitaAgendada, visitaRealizada, laudoEmitido,
  statusPrazo, prazoMotivo, slaAtualDias, slaAtualLimiteDias,
}
```

---

## Seção 14 — Resumo Executivo de Regras Críticas

### 14.1 Top 10 Regras que Mais Impactam Interpretação

1. **Card Pai Define Tudo**: O tipo de serviço vem do card pai; filhos são execução daquele plano
2. **Tipo de Demanda é Fuzzy**: A classificação de um card depende de 4 heurísticas (campos, labels, valores, texto); ordem de precedência importa
3. **Visita Obrigatória tem Fallback**: Se nenhum campo explícito, AEP/AET em agendamento = visita obrigatória; RDT não
4. **COPSOQ é um Gate**: Não é processo paralelo; é subfluxo de "Pesquisa" que pode bloquear
5. **Relatório AEP é Duplo**: Confirma laudo final AND visita realizada (se data não preenchida)
6. **Dias Úteis, Não Corridos**: SLA e TMs todos usam dias úteis (seg-sex); feriados = TODO
7. **Health Tem Ordem**: Agendamento Travado > Gargalo Pesquisa > Aprovação Atrasada > No Prazo
8. **PGR Vira OUTROS**: Card classificado como PGR aparece como "OUTROS" em tabela, mas milestone é rastreado
9. **Pacotes São Sequenciais**: "Pacote AEP -> AET" significa AEP depois AET, não paralelos
10. **Deduplicação por Score**: Tabela exibe linha mais representativa por rootCardId (score: root > NR1 tag > tipo definido > COPSOQ linked > fase avançada)

### 14.2 Fluxo de Decisão Mínimo para Entender um Card

```
1. Qual é o rootCardId?
   ├─ Mesmo do card? → É um root
   └─ Diferente? → É um filho daquele root

2. Qual é o tipo de serviço contratado?
   └─ Leia servicePlan do root (resolveServicePlanFromRootCard)

3. Qual é o tipo de execução deste card?
   └─ Leia tipoDemanda do card (resolveDemandTypeFromExecutionCard)

4. Quais COPSOQ estão vinculados?
   └─ Leia relatedCopsoqCardIds (vêm do grafo)

5. Qual é a etapa atual?
   └─ Leia faseAtual + história para determinar macrofase

6. Está atrasado?
   ├─ Se aepAtrasado = true → Sim, prazo vencido sem laudo
   ├─ Se situacao = "TRAVADO" → Sim, bloqueado operacionalmente
   ├─ Se slaAtualDias > slaAtualLimiteDias → Sim, SLA excedido
   └─ Senão → Não, no prazo

7. Qual é o SLA da etapa atual?
   └─ Varia por situação (visita: 5d, pesquisa: 10d, elaboração: 15d, etc.)
```

---

## Seção 15 — Conclusão

Este painel implementa um **modelo sofisticado de rastreamento de demandas NR-01** que:

- **Abraça Ambiguidade**: Usa múltiplas heurísticas para classificar demandas quando dados são incompletos
- **Suporta Evolução**: Múltiplos IDs de campo alternativos permitem compatibilidade com mudanças históricas do Pipefy
- **Mantém Contexto**: Hierarquia de 3 níveis (pai → filho → COPSOQ) preserva intenção do negócio
- **Oferece Granularidade**: Desde big numbers até debug fields em cada linha
- **É Resiliente**: Retry com backoff, worker pool, cache persistido, status degraded quando COPSOQ falha

**Pontos Fortes**:
- Arquitetura modular (use-cases, services, types)
- Normalização de dados robusto (acenta, datas, booleans fuzzy)
- Performance aceitável (concorrência 4, cache inteligente)
- UX clara (stepper visual, status consolidado, modal detalhado)

**Pontos Frágeis**:
- Feriados não tratados
- Sem índices para filtros em grande volume
- Deduplicação por score é heurística
- COPSOQ sem fallback robusto de degradação
- PGR desaparece na UI (confusa para usuários)

**Recomendações Futuras**:
1. Implementar suporte a feriados brasileiros
2. Documentar explicitamente o contrato operacional (quando laudo = visita realizada?)
3. Adicionar testes unitários para heurísticas de classificação
4. Implementar mediana/quartis junto a averages
5. Centralizar lógica de normalização de grupo
6. Adicionar índices de fase/tipo para filtros grandes

---

## Seção 16 — Assistente do Painel (Chat IA)

### 16.1 Propósito

Permite ao usuário fazer perguntas em linguagem natural sobre o **recorte filtrado** que está vendo no painel. O ícone (sparkle, à direita do header) abre um sheet lateral; o assistente responde com base no JSON enviado pelo cliente, citando empresas, datas e valores.

### 16.2 Pontos-chave

- **Provider**: OpenAI com **routing automático de modelo**. Cada pergunta é classificada por uma chamada curta ao `gpt-4o-mini` (~200 tokens, custo desprezível) que decide entre modelo barato (`OPENAI_CHAT_MODEL_FAST`, default `gpt-4o-mini`) ou capaz (`OPENAI_CHAT_MODEL_DEEP`, default `gpt-4o`). Override absoluto via `OPENAI_CHAT_MODEL`.
- **Arquitetura**: **tool calling** com 3 tools genéricas. O snapshot inteiro do recorte filtrado fica no servidor; o LLM acessa via funções. O modelo NÃO recebe o JSON cru — só system prompt + tool defs + um pequeno resumo dinâmico injetado como mensagem de usuário (preserva o prefixo cacheável).
- **Auth**: rota `POST /api/chat-dashboard` exige sessão NextAuth (mesma regra de domínio `@grupobrmed.com.br`).
- **Tools disponíveis** (`dashboard-chat-tools.service.ts`):
  - `obter_resumo_geral` — totalizadores prontos.
  - `diagnosticar_recorte` — compara filtrado vs painel inteiro (uso quando contagem retorna 0/inesperada).
  - `consultar` — SQL-like sobre o snapshot (filtros, groupBy, agregação, ordenação, limit, projeção).
- **Loop de tool calling**: até 6 iterações por request.
- **Streaming**: SSE com `{ delta }`, `{ tool }`, `{ done }` / `[DONE]`.

### 16.3 Otimizações de custo (token)

- **Prompt caching automático**: o prefixo (`SYSTEM_PROMPT` + `CHAT_TOOLS`) é **estável entre requests**; o resumo dinâmico do recorte foi movido para o final como `user` message. OpenAI cacheia prefixos ≥1024 tokens por TTL de 5min-1h (50% off no input cacheado).
- **Tool defs e system prompt enxutos**: lista de campos centralizada na descrição de `consultar` (sem duplicar no system prompt). Exemplos da tool reduzidos.
- **Limits agressivos no `consultar`**: default 15 itens (lista) e 30 grupos (groupBy); máximo 50 itens. Sem `projecao` explícita, lista vem com campos default enxutos (~7 campos por item em vez de 15).
- **Histórico truncado**: a route só envia as últimas 6 mensagens user/assistant. Conversa longa não cresce indefinidamente.
- **Telemetria**: cada chamada loga `{ event: "chat_usage", model, classification, promptTokens, completionTokens, cachedTokens, toolCalls, loop }` — facilita medir hit rate de cache e custo real.

### 16.4 Arquivos

- `src/components/chat/dashboard-chat-sheet.tsx` — sheet lateral (overlay + drawer + indicador de tool em uso).
- `src/components/chat/chat-message.tsx`, `chat-input.tsx`, `chat-empty-state.tsx`.
- `src/core/services/dashboard-snapshot-compactor.service.ts` — compactador (cliente → servidor).
- `src/core/services/dashboard-chat-tools.service.ts` — definições e execução das tools.
- `src/core/services/chat-router.service.ts` — `classifyQuestion(text)` → `{ model, classification }`.
- `src/app/api/chat-dashboard/route.ts` — rota OpenAI com routing + tool calling + streaming.

### 16.5 Limitações conhecidas

- Sem histórico persistido entre aberturas (cada sessão começa do zero) e o histórico in-session tem janela máxima de 6 mensagens.
- Renderização de markdown leve (negrito, itálico, `code`, links, listas) — sem tabelas.
- Snapshot trafega cliente → servidor a cada turno (não há cache do snapshot). Recortes muito grandes (10k+ demandas) podem atrasar o request HTTP, mas não afetam o limite da OpenAI graças ao tool calling.

---

## 17. Matchers de fase: armadilhas conhecidas

As macroetapas do modal e vários campos derivados são resolvidos por `includes()` sobre o nome
normalizado da fase. Alguns nomes do pipe SST colidem entre si. Levantamento feito em 05/08/2026
sobre o snapshot em produção (691 linhas, 500 delas AEP/AET/Mapeamento).

### 17.1 Corrigido: "Demandas Aprovadas" não é aprovação final

`Demandas Aprovadas (Segurança do Trabalho)` é fase de roteamento interno logo após a triagem —
cards passam segundos por ela. Como contém `aprov`, era capturada pela macroetapa final
`Aprovação`/`Apresentação`, que aparecia concluída ("0 dias") em cards que nunca chegaram lá.
Atingia 28 ramos; hoje o predicado `isRoteamentoDemandasAprovadas` (`src/core/utils/phases.ts`)
exclui a fase em `nr1-flow.service.ts` (Aprovação, Apresentação, PGR) e em `resolveCurrentStep`
(`pipefy-row.service.ts`), que a mandava direto para a última etapa do stepper.

### 17.2 Em aberto: `dataFinalizacaoCliente` conta fases não terminais

`finalClienteStart` (`pipefy-row.service.ts`) usa a primeira fase do histórico que contenha
`aprov` OU `pgr` OU `cliente`. Das 199 linhas com o campo preenchido: 164 vêm de
`Demandas Aprovadas`, 26 de `Aguardando Retorno do Cliente` (espera por documento, não
finalização) e apenas 9 de fases terminais de fato. O campo alimenta o KPI de fluxo mensal
(completos) em `dashboard-metrics.service.ts`. Corrigir muda números acompanhados pelo time —
decisão pendente sobre qual conjunto de fases define "demanda completa".

### 17.3 Em aberto: fase atual sem macroetapa correspondente

286 das 500 linhas AEP/AET/Mapeamento estão em fases que nenhuma macroetapa da jornada casa, então
nenhuma etapa do roadmap fica marcada como atual. A maior parte é `Aguardando Relatórios` (228),
que pela regra do fluxo é a **espera pelo resultado do COPSOQ** ("quórum atingido? se não →
Aguardando Relatórios"), confirmada nos dados: 199 desses cards têm a pesquisa ainda não
finalizada. As demais: `Pendência Atendimento` (20), `Pendência - ROADMAP` (12),
`Demanda Finalizada Cliente` (12), `Aguardando Retorno do Cliente` (10),
`Demandas do Dia` (4).

### 17.4 Em aberto: "Triagem ST" exibe o tempo da Análise Contratual

O matcher da triagem é `triagem` OU `analise`, e `histories.find` devolve a **primeira**
ocorrência do array — `Análise Contratual` sempre vem antes de `Triagem Técnica`. O ponto de
conclusão fica correto, mas a duração exibida é a da análise contratual (segundos) em vez da
triagem real (dias). Atinge as 500 linhas.

### 17.5 Dois "laudos" distintos

Não confundir:

- **`Laudo` do subfluxo COPSOQ**: fase do pipe de pesquisa (Em Pesquisa → Checklist → Avaliação →
  Laudo → Finalizado). É o laudo da pesquisa psicossocial.
- **`Laudo / Relatório` do roadmap**: macroetapa do pipe SST que corresponde a
  `Demandas em Elaboração` + `Controle de Qualidade`. É a produção técnica do AEP/AET.

`Aguardando Relatórios` não pertence a nenhum dos dois: é espera pelo COPSOQ, e o `LAUDO_STAGE` a
exclui explicitamente.

---

**Fim do Relatório**

Este documento consolida todas as regras de negócio, cálculos, fluxos e decisões arquiteturais do Painel NR-01. Serve como referência técnica e operacional para manutenção, expansão e treinamento de novos desenvolvedores.