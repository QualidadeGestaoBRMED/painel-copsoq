# Design System — Painel NR-01 (BR MED)

Documento "vivo" descrevendo o padrão visual do projeto. Serve como referência para replicar o mesmo look & feel em outro projeto. Tudo aqui é derivado direto do código (`src/app/globals.css`, `tailwind.config.ts`, `src/components/ui/*`, `src/components/dashboard/*`, `src/app/layout.tsx`, `src/app/login/page.tsx`).

---

## 1. Stack e fundações

- **Framework**: Next.js 16 (App Router) + React 19, TypeScript.
- **Estilização**: Tailwind CSS 3.4 + `tailwindcss-animate` ausente — animações são feitas via `@keyframes` em `globals.css` ou utilitários `animate-pulse`.
- **Composição de classes**: `clsx` + `tailwind-merge`, expostos pelo helper `cn(...inputs)` em [src/lib/utils.ts](src/lib/utils.ts).
- **Variantes**: `class-variance-authority` (cva) — usado em `Button` e `Label`.
- **Primitivos headless**: `@radix-ui/react-slot` (`asChild`), `@radix-ui/react-label`.
- **Ícones**: `lucide-react` (apenas o que for usado, em `h-4 w-4` por padrão).
- **Gráficos**: `recharts` envolto por wrappers próprios em [src/components/ui/chart.tsx](src/components/ui/chart.tsx).
- **Idioma**: pt-BR em `<html lang="pt-BR">`; números formatados com `toLocaleString("pt-BR")`.

```
package.json (relevante)
  "@radix-ui/react-label", "@radix-ui/react-slot"
  "class-variance-authority", "clsx", "tailwind-merge"
  "lucide-react", "recharts"
  "tailwindcss"
```

---

## 2. Tokens (CSS variables + Tailwind)

Todos os tokens cromáticos são definidos em [src/app/globals.css](src/app/globals.css) como variáveis CSS no formato HSL **sem `hsl()`** (apenas `H S% L%`). O Tailwind os consome via `hsl(var(--token))` em [tailwind.config.ts](tailwind.config.ts).

### 2.1 Paleta (light)

| Token | HSL | Uso |
|---|---|---|
| `--background` | `0 0% 97%` | fundo da página |
| `--foreground` | `202 52% 20%` | texto principal (azul-petróleo escuro) |
| `--card` | `0 0% 100%` | superfície de cards/modais |
| `--card-foreground` | `202 52% 20%` | texto sobre `--card` |
| `--popover` | `0 0% 100%` | tooltips/popovers |
| `--popover-foreground` | `202 52% 20%` | texto sobre popover |
| `--primary` | `190 100% 28%` | **cor de marca** (ciano BR MED), CTAs, links |
| `--primary-foreground` | `0 0% 96%` | texto sobre primary |
| `--secondary` | `190 43% 65%` | ciano claro — destaques secundários |
| `--secondary-foreground` | `202 52% 20%` | texto sobre secondary |
| `--muted` | `0 0% 94%` | fundos suaves (skeleton, faixas) |
| `--muted-foreground` | `206 9% 48%` | texto secundário, helper |
| `--accent` | `190 54% 75%` | hover de itens, info |
| `--accent-foreground` | `202 52% 20%` | texto sobre accent |
| `--destructive` | `0 84.2% 60.2%` | erros, atraso |
| `--destructive-foreground` | `210 40% 98%` | texto sobre destructive |
| `--border` | `0 0% 84%` | bordas neutras |
| `--input` | `0 0% 84%` | borda de input |
| `--ring` | `190 100% 28%` | anel de foco (mesma cor da primary) |
| `--radius` | `0.5rem` | raio base — gera `lg=0.5rem`, `md=calc(.5rem-2px)`, `sm=calc(.5rem-4px)` |

### 2.2 Paleta (dark)

A versão `dark` é ativada por classe `.dark` no `<html>` (estratégia `darkMode: ["class"]`). Mantém a mesma marca em ciano mas escurece os fundos.

| Token | HSL |
|---|---|
| `--background` | `202 52% 20%` |
| `--foreground` | `210 30% 96%` |
| `--card` | `202 34% 26%` |
| `--popover` | `202 34% 26%` |
| `--primary` | `190 80% 36%` |
| `--secondary` | `190 30% 28%` |
| `--muted` | `202 28% 30%` |
| `--accent` | `190 34% 30%` |
| `--destructive` | `0 62.8% 30.6%` |
| `--border` / `--input` | `202 24% 30%` |
| `--ring` | `190 80% 36%` |

> Hoje o projeto não expõe toggle de tema em UI, mas a estrutura suporta — o seletor `.dark` na raiz já faz tudo funcionar.

### 2.3 Cores fora dos tokens

São raros e devem ser tratados como exceção (a regra é usar tokens):

- **Login** (gradiente de marca):
  - `linear-gradient(150deg, rgba(25,59,79,0.22) 0%, rgba(0,120,145,0.16) 100%)`
  - `#193b4f`, `#007891`, `#7ebfcc` (gradiente ciano-marca)
  - Botão Google: `#FFFFFF`, borda `#DADCE0`, hover `#F8F9FA`, texto `#1F1F1F`.
- **Status "Concluído"** (tabela): `border-sky-200 bg-sky-50 text-sky-700` — único uso de cores Tailwind diretas (sky-*) fora do token.

### 2.4 Tipografia

- Fonte: **não há `next/font`**; herda a stack default do sistema (sans-serif do Tailwind).
- `body { @apply antialiased }`.
- Tamanhos usados:
  - `text-xs` (12px) — labels, badges, metas
  - `text-sm` (14px) — corpo padrão, inputs, tabelas
  - `text-base` (16px) — títulos secundários
  - `text-lg` (18px) — `CardTitle` e cabeçalhos de seção
  - `text-xl` (20px) — título do header do dashboard, modal heading
  - `text-4xl` (36px) — `MetricCard.Value` (números grandes)
  - `text-[10px]` / `text-[11px]` — labels de footer, badges micro
- Pesos: `font-medium` (UI), `font-semibold` (títulos, labels fortes), `font-bold` (números grandes).
- Tracking: `tracking-tight` em títulos grandes; `tracking-wide` em `uppercase` de seção; `tracking-normal` quando precisa anular.
- Numbers/tabular: `font-mono font-medium tabular-nums` nos tooltips de gráfico para alinhamento.

### 2.5 Espaçamento & raio

- **Raio**: `--radius: 0.5rem`. Em prática:
  - `rounded-md` (padrão para cards de header, inputs, botões, badges, pills)
  - `rounded-lg` (cards principais, modal)
  - `rounded-full` (chips, dots, progress)
  - `rounded-2xl` (login card, balão de chat user/assistant)
- **Container**: `container { center: true; padding: 1rem; screens: { 2xl: 1400px } }`. Páginas adicionam wrapper `mx-auto flex w-full max-w-[1800px] flex-col gap-4` para o dashboard, ou seções com `max-w-md` no login.
- **Padding de cards**: `p-6` (CardHeader/CardContent default); `p-3` em mini-cards do modal; `p-4 sm:p-6` em header.
- **Gaps recorrentes**: `gap-2` (chips), `gap-3` (filtros), `gap-4` (grids principais), `space-y-3 / space-y-4` (seções verticais).

### 2.6 Sombras

- `shadow-sm` — cards e header.
- `shadow-md` — popovers/tooltips.
- `shadow-lg` — modal de detalhes.
- `shadow-xl` — chat sheet lateral.
- Customizada do login: `shadow-[0_18px_52px_rgba(10,25,35,0.22)]`.
- Customizada do popover do AI chip: `shadow-[0px_8px_20px_rgba(25,59,79,0.15)]`.
- "Borda interna" via `shadow-[inset_0_0_0_1px_hsl(var(--primary)/0.18)]` para destacar etapa atual no stepper.

### 2.7 Animações & keyframes

Definidos em `tailwind.config.ts` e `globals.css`:

- `animate-pulse` (do Tailwind) — skeletons, "digitando", dots.
- `animation: shimmer 2.8s linear infinite` — token registrado no Tailwind, usado pela utility `.premium-shimmer`.
- Componente `.ai-chip` (em `globals.css`) — chip do assistente com `::before` em gradiente e `::after` em shimmer.
  - Gradiente do chip: `linear-gradient(110deg, #193b4f 0%, #007891 45%, #7ebfcc 70%, #193b4f 100%)`.
  - Keyframes: `ai-fill` (preenche scaleX 0→1) + `ai-shimmer` (varre o brilho).
- Utility `.premium-shimmer` — gradiente cross-token para faixas de "carregando".
- Splash da home pulsa logo: `animate-pulse [animation-duration:3.2s] [animation-timing-function:ease-in-out]`.

### 2.8 Z-index

- `z-10` — popover do AI chip.
- `z-40` — overlay modal, overlay chat sheet, **cor de fundo do modal** (`bg-background/70 backdrop-blur-sm`).
- `z-50` — tooltip do `HoverTooltip`, painel do chat sheet, splash (na verdade `z-[90]`).

### 2.9 Foco/acessibilidade

Padrão recorrente em inputs, buttons, ícones interativos:

```
focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background
```

Para variações sutis também aparece `focus-visible:ring-primary/40`.

---

## 3. Reset / camadas base

`globals.css` resume:

```css
@layer base {
  :root { /* tokens light */ }
  .dark { /* tokens dark */ }
  * { @apply border-border; }
  html, body { @apply bg-background text-foreground; }
  body { @apply antialiased; }
}
```

> **Importante**: `* { @apply border-border }` faz com que qualquer `border` use o token automaticamente. Replique no outro projeto.

---

## 4. Utilitário `cn`

```ts
// src/lib/utils.ts
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
```

Todos os componentes do projeto recebem `className` e o mesclam com `cn(base, condicional && "...", className)`. Adote esse padrão.

---

## 5. Primitivos UI ([src/components/ui/](src/components/ui/))

Para cada um listo: variantes, sizes/tons, classes base. O código pode ser copiado integralmente.

### 5.1 Button [button.tsx](src/components/ui/button.tsx)

Base:
```
inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md
text-sm font-medium transition-colors
focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring
focus-visible:ring-offset-2 focus-visible:ring-offset-background
disabled:pointer-events-none disabled:opacity-50
```

- **variant**:
  - `default`: `bg-primary text-primary-foreground hover:bg-primary/90`
  - `destructive`: `bg-destructive text-destructive-foreground hover:bg-destructive/90`
  - `outline`: `border border-primary bg-background text-primary hover:bg-accent hover:text-accent-foreground`
  - `secondary`: `bg-secondary text-secondary-foreground hover:bg-secondary/80`
  - `ghost`: `hover:bg-accent hover:text-accent-foreground`
- **size**: `default h-10 px-4 py-2`, `sm h-9 rounded-md px-3`, `lg h-11 rounded-md px-8`, `icon h-10 w-10`.
- `asChild` via `@radix-ui/react-slot` (`Slot`) — habilita usar `Button` como `<a>`/wrapper.

### 5.2 Input [input.tsx](src/components/ui/input.tsx)

```
h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground
placeholder:text-muted-foreground
file:border-0 file:bg-transparent file:text-sm file:font-medium
focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring
focus-visible:ring-offset-2 focus-visible:ring-offset-background
disabled:cursor-not-allowed disabled:opacity-50
```

Padrão de `<select>` (sem componente próprio) — usado em filtros:
```
h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground
focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring
focus-visible:ring-offset-2 focus-visible:ring-offset-background
```
Variante "compacta" em cabeçalhos de gráfico: `h-9 min-w-32`.

### 5.3 Label [label.tsx](src/components/ui/label.tsx)

`text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70`. Construído sobre `@radix-ui/react-label`.

### 5.4 Card [card.tsx](src/components/ui/card.tsx)

- `Card`: `rounded-lg border border-border bg-card text-card-foreground shadow-sm`
- `CardHeader`: `flex flex-col space-y-1.5 p-6`
- `CardTitle`: `text-lg font-semibold leading-none tracking-tight`
- `CardDescription`: `text-sm text-muted-foreground`
- `CardContent`: `p-6 pt-0`
- `CardFooter`: `flex items-center p-6 pt-0`

### 5.5 Badge [badge.tsx](src/components/ui/badge.tsx)

Base: `inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium`.

Variantes:
- `default`: `border-primary/40 bg-primary/10 text-primary` (positivo / em ação)
- `secondary`: `border-secondary/50 bg-secondary/20 text-foreground` (info amena)
- `outline`: `border-border bg-background text-foreground`
- `destructive`: `border-destructive/30 bg-destructive/10 text-destructive`
- `muted`: `border-border bg-muted text-muted-foreground`

### 5.6 StatusBadge [status-badge.tsx](src/components/ui/status-badge.tsx)

Pill colorida usada em colunas "Status", "Quórum", "Em dia/Atraso". Base: `inline-flex rounded-md px-2 py-1 text-xs`.

Tons (sem borda, fundo translúcido):
- `success`: `bg-primary/10 text-primary`
- `warning`: `bg-secondary/20 text-foreground`
- `destructive`: `bg-destructive/10 text-destructive`
- `muted`: `bg-muted text-muted-foreground`
- `info`: `bg-accent/20 text-foreground`
- `concluido` (azul "frio"): `border border-sky-200 bg-sky-50 text-sky-700`

### 5.7 Alert [alert.tsx](src/components/ui/alert.tsx)

Base: `rounded-md border px-3 py-2 text-sm`.

- `default`: `border-primary/30 bg-primary/10 text-primary`
- `warning`: `border-secondary/50 bg-secondary/15 text-foreground`
- `destructive`: `border-destructive/40 bg-destructive/10 text-destructive`

Subcomponentes: `AlertTitle` (`font-semibold`), `AlertDescription` (`mt-1 text-xs`).

### 5.8 Progress [progress.tsx](src/components/ui/progress.tsx)

Trilho: `h-2 overflow-hidden rounded-full bg-muted`. Barra: `h-full rounded-full bg-primary transition-all` + width inline `${value}%` clampada [0,100].

### 5.9 Accordion [accordion.tsx](src/components/ui/accordion.tsx)

Implementação interna (sem Radix Accordion) — context próprio com toggle múltiplo.
- `Accordion` (root): `space-y-3`.
- `AccordionItem` (`disabled` → `opacity-60`).
- `AccordionTrigger`: botão `flex w-full items-center justify-between gap-3 text-left transition-colors disabled:cursor-not-allowed`. Renderiza chevron SVG 16x16 que rotaciona com `data-[open=true]:rotate-180`.
- `AccordionContent`: `pt-3` (renderização condicional, não usa max-height animado).

### 5.10 HoverTooltip [hover-tooltip.tsx](src/components/ui/hover-tooltip.tsx)

Tooltip estática "no-JS" baseada em `group hover/focus`.

```
group relative inline-flex items-center
↳ <trigger />
↳ <span role="tooltip"
        className="pointer-events-none absolute top-full z-50 mt-2
                   rounded-md border border-border bg-popover p-3 text-left text-xs
                   text-popover-foreground opacity-0 shadow-md transition-opacity
                   duration-150 group-hover:opacity-100 group-focus-within:opacity-100"
        style={{ width: 288 }} />
```

Posicionamento:
- `side="center"` → `left-1/2 -translate-x-1/2`
- `side="left"` → `right-0`
- `side="right"` → `left-0`

### 5.11 Chart [chart.tsx](src/components/ui/chart.tsx)

Wrapper sobre recharts.

- `ChartContainer` — usa `ResizeObserver` para passar width/height ao child; injeta `--color-<key>` no style.
  - Override de cores: `[&_.recharts-cartesian-grid_line[stroke='#ccc']]:stroke-border/60 [&_.recharts-text]:fill-muted-foreground [&_.recharts-tooltip-cursor]:stroke-border`
- `ChartTooltipContent` — caixinha: `rounded-md border border-border bg-background px-3 py-2 text-xs shadow-sm`. Cada série mostra dot `h-2.5 w-2.5 rounded-sm` + nome + valor `tabular-nums`.
- `ChartLegendContent` — `flex flex-wrap items-center gap-3 text-xs`.

Convenção de cores por série: declarar `ChartConfig` com `color: "hsl(var(--primary|secondary|accent|destructive|...))"` e referenciar via `var(--color-<key>)` nas `<Bar />`/`<Cell />`.

---

## 6. Componentes compostos

### 6.1 Header do app ([dashboard-header.tsx](src/components/dashboard/dashboard-header.tsx))

Padrão de "barra de aplicação" usando um Card amplo:

```
<header className="rounded-lg border border-border bg-card p-4 shadow-sm sm:p-6">
  <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
    <div className="flex items-center gap-8 sm:gap-10">
      <img src="/marca-principal-cor-small.png" className="h-10 w-auto sm:h-11" />
      <p className="text-lg font-semibold text-foreground sm:text-xl">Título do Painel</p>
    </div>
    <div className="flex flex-wrap items-center justify-end gap-2">
      {/* badge "Última atualização" */}
      <span className="inline-flex items-center rounded-md border border-border bg-muted px-2 py-1 text-xs text-muted-foreground">
        Última atualização: 27/05/2026 11:00
      </span>
      {/* AI chip + LogoutButton */}
    </div>
  </div>
</header>
```

### 6.2 AI chip (botão do assistente)

Definido em `globals.css` (`.ai-chip`). Estado em repouso: pílula transparente com borda `muted-foreground/30`, texto em `muted-foreground`. No hover preenche com gradiente ciano-marca e ganha shimmer. Use junto de `lucide-react`'s `Sparkles` (`h-4 w-4`).

```tsx
<button type="button" className="ai-chip" aria-label="Abrir assistente">
  <Sparkles className="relative z-10 h-4 w-4" />
  <span className="relative z-10">Assistente de IA</span>
</button>
```

### 6.3 Filtros ([dashboard-filters.tsx](src/components/dashboard/dashboard-filters.tsx))

Card com grid responsivo:

```
<Card>
  <CardContent className="grid gap-3 pt-6 sm:grid-cols-2 xl:grid-cols-6">
    <div className="space-y-2">
      <Label>...</Label>
      <Input ... />  ou  <select className="h-10 w-full rounded-md ..."> ...
    </div>
  </CardContent>
</Card>
```

Cada coluna tem `space-y-2` entre label e controle. Convenção: opção "todos" no value, label "Todos" no texto.

### 6.4 MetricCard ([metric-card.tsx](src/components/dashboard/metric-card.tsx))

Card-composto via `Object.assign`:

```tsx
<MetricCard>
  <MetricCard.Title>Texto pequeno do indicador <KpiInfoTooltip ... /></MetricCard.Title>
  <MetricCard.Value>123</MetricCard.Value>
  <MetricCard.Meta>Texto explicativo</MetricCard.Meta>
  {/* Opcional: mini-gráfico ChartContainer h-28 abaixo */}
</MetricCard>
```

Classes:
- Root: `flex h-full flex-col rounded-lg border border-border bg-card p-6 shadow-sm`
- Title: `flex items-start gap-2 text-sm font-medium leading-snug text-muted-foreground`
- Value: `mt-2 text-4xl font-bold leading-none tracking-tight text-foreground`
- Meta: `mt-1 text-xs text-muted-foreground`

### 6.5 KpiInfoTooltip ([kpi-info-tooltip.tsx](src/components/dashboard/kpi-info-tooltip.tsx))

Ícone "i" tipográfico circular + `HoverTooltip`:

```
<button className="inline-flex h-4 w-4 items-center justify-center rounded-full
                   border border-border/80 bg-background/70 text-[10px] font-semibold
                   text-muted-foreground transition-colors hover:border-primary/60
                   hover:text-primary focus-visible:outline-none focus-visible:ring-2
                   focus-visible:ring-primary/40">
  i
</button>
```

Conteúdo do tooltip: `<span className="block font-semibold text-foreground">{title}</span><span className="mt-1 block text-muted-foreground">{description}</span>`.

### 6.6 Tabela principal ([dashboard-table.tsx](src/components/dashboard/dashboard-table.tsx))

Sempre dentro de `<Card><CardContent className="p-0">` + scroll horizontal:

```
<div className="overflow-x-auto">
  <table className="w-full min-w-[980px] text-sm">
    <thead>
      <tr className="border-b border-border bg-muted/50 text-left text-xs uppercase tracking-wide text-muted-foreground">
        <th className="px-4 py-3">Coluna</th>
      </tr>
    </thead>
    <tbody>
      <tr className="cursor-pointer border-b border-border/70 hover:bg-muted/30">
        <td className="px-4 py-3 align-top">…</td>
      </tr>
    </tbody>
  </table>
</div>
```

Variações observadas:
- Linha "concluído" pintada em `bg-sky-50/80 hover:bg-sky-100/70`.
- Linha vazia: `<td className="px-4 py-8 text-center text-sm text-muted-foreground" colSpan={N}>Nenhum card encontrado.</td>`.
- Paginação no rodapé: `flex … border-t border-border px-4 py-3 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between` com selects/`Button variant="outline" size="sm"`.

Tabela "leve" (sem card wrapper) — usada no modal e em Linhas operacionais: `<thead><tr className="border-b text-left text-muted-foreground"><th className="px-2 py-2">…` e linhas `border-b`, células `px-2 py-2`. Empresa em `font-medium`.

Ordenação clicável no header:
```tsx
<button className="inline-flex items-center gap-1 text-xs uppercase tracking-wide text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:text-foreground">
  <span>Status</span>
  {/* ArrowUp / ArrowDown / ArrowUpDown — h-3 w-3 (opacity-50 quando inativo) */}
</button>
```

Pílulas de "steps" dentro de célula:
```
inline-flex items-center rounded-md px-2 py-0.5 text-xs transition-colors
```
+ classes de semáforo (verde/amarelo/cinza) calculadas externamente.

Etapa atual em destaque: `border border-primary font-semibold shadow-[inset_0_0_0_1px_hsl(var(--primary)/0.18)]`.

### 6.7 Modal de detalhes ([dashboard-details-modal.tsx](src/components/dashboard/dashboard-details-modal.tsx))

Modal próprio (sem Radix Dialog) — overlay clicável:

```tsx
<div
  className="fixed inset-0 z-40 flex items-center justify-center bg-background/70 p-4 backdrop-blur-sm"
  onClick={onClose}
>
  <div
    className="h-auto max-h-[88vh] w-full max-w-[1180px] overflow-y-auto rounded-lg border border-border bg-card p-4 text-card-foreground shadow-lg"
    onClick={(e) => e.stopPropagation()}
  >
    <div className="mb-4 flex items-start justify-between gap-3">
      <div>
        <h2 className="text-xl font-semibold">{título}</h2>
        <p className="text-sm text-muted-foreground">{subtítulo}</p>
      </div>
      <Button variant="outline" onClick={onClose}>Fechar</Button>
    </div>
    {/* Grid de 1-3 mini-cards de info + Accordion de fases + Card de histórico */}
  </div>
</div>
```

- Mini-cards informativos dentro do modal: `<Card className="shadow-none">` + `<CardContent className="p-3">`.
- Stepper vertical "timeline": dot circular absolutamente posicionado + linha vertical em `bg-border`:

```
<div className="relative pl-8">
  <span className="absolute left-[11px] top-8 h-[calc(100%-1rem)] w-px bg-border" />
  <span className="absolute left-0 top-3 h-5 w-5 rounded-full border-4 border-card {dotClass}" />
  <div className="rounded-md border {rowClass}">
    <AccordionTrigger className="px-3 py-2">...</AccordionTrigger>
    <AccordionContent className="px-3 pb-3 pt-0">...</AccordionContent>
  </div>
</div>
```

Cores do dot/linha por status (`STAGE_STYLE` em `dashboard-details-modal.tsx`):
- `done` → dot `border-primary bg-primary`, row `border-primary/30 bg-primary/10`, badge `default`.
- `current` → dot `border-secondary bg-secondary`, row `border-secondary/50 bg-secondary/20`, badge `secondary`.
- `pending` → dot `border-border bg-card`, row `border-border bg-background`, badge `muted`.
- `blocked` (override) → row `border-destructive/40 bg-destructive/10`, badge `destructive`.

Demanda "atrasada" ganha `border-l-4 border-l-destructive` no Card.

### 6.8 Chat lateral ([dashboard-chat-sheet.tsx](src/components/chat/dashboard-chat-sheet.tsx))

Sheet (drawer) à direita, sem libs externas:

```tsx
<div className="fixed inset-0 z-40 bg-background/40 backdrop-blur-sm" onClick={onClose} aria-hidden />
<aside
  role="dialog"
  className="fixed inset-y-0 right-0 z-50 flex w-full flex-col border-l border-border bg-card shadow-xl sm:w-[420px]"
>
  <header className="flex items-center justify-between border-b border-border px-4 py-3"> … </header>
  <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-4"> … </div>
  <ChatInput … />
</aside>
```

Ícone do header: `<span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 text-primary"><Sparkles className="h-4 w-4" /></span>`.

Indicador "consultando dados": `<span className="inline-flex h-2 w-2 animate-pulse rounded-full bg-primary" />` ao lado de texto `text-xs text-muted-foreground`.

### 6.9 Mensagens de chat ([chat-message.tsx](src/components/chat/chat-message.tsx))

Balão:
- User: `bg-primary text-primary-foreground` + alinhado à direita.
- Assistant: `bg-muted text-foreground` + alinhado à esquerda.
- Container: `max-w-[88%] rounded-2xl px-3 py-2 text-sm`.
- "Digitando": três dots `h-1.5 w-1.5 rounded-full bg-current animate-pulse` com `[animation-delay:0|150|300ms]`.

Mini-renderer markdown (bold/italic/code/links/listas) — copiável tal qual.

### 6.10 Chat input ([chat-input.tsx](src/components/chat/chat-input.tsx))

```
<form className="flex items-end gap-2 border-t border-border bg-card p-3" onSubmit={...}>
  <textarea
    rows={1}
    className="flex-1 resize-none rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm
               placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring
               disabled:cursor-not-allowed disabled:opacity-50"
  />
  <Button size="icon" type="submit"><Send className="h-4 w-4" /></Button>
</form>
```

Textarea auto-cresce até `160px` via `el.style.height = Math.min(scrollHeight, 160)`.

### 6.11 Chat empty state ([chat-empty-state.tsx](src/components/chat/chat-empty-state.tsx))

Padrão "primeira tela" com avatar circular + sugestões clicáveis:

```
<div className="flex flex-col items-center gap-4 py-8 text-center">
  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
    <Sparkles className="h-6 w-6" />
  </div>
  …
  {SUGGESTIONS.map(s => (
    <button className="rounded-md border border-border bg-card px-3 py-2 text-left text-xs text-foreground transition hover:border-primary hover:bg-accent">
      {s}
    </button>
  ))}
</div>
```

### 6.12 Login ([src/app/login/page.tsx](src/app/login/page.tsx))

Tela "glassmorphism" com gradiente de marca:

```
<main className="relative flex min-h-screen items-center justify-center overflow-hidden px-4 py-12">
  <div className="pointer-events-none absolute inset-0" style={{ backgroundImage: "linear-gradient(150deg, rgba(25,59,79,0.22) 0%, rgba(0,120,145,0.16) 100%), url('/degrade.png')", … }} />
  <div className="pointer-events-none absolute -left-12 top-[9%] h-60 w-60 rounded-full bg-white/10 blur-3xl" />
  <div className="pointer-events-none absolute -bottom-24 -right-24 h-[24rem] w-[24rem] rounded-full bg-[#007891]/30 blur-3xl" />

  <section className="relative w-full max-w-md overflow-hidden rounded-2xl
                      border border-white/30 bg-white/10 px-8 py-10
                      shadow-[0_18px_52px_rgba(10,25,35,0.22)] backdrop-blur-[24px]
                      sm:px-12 sm:py-11">
    <div className="pointer-events-none absolute inset-px rounded-[15px] border border-white/35" />
    <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-white/18 via-white/10 to-white/5" />
    {/* logo + h1 + Button (Google) */}
  </section>

  <p className="absolute bottom-4 text-[10px] tracking-wide text-white/60">© 2026 BR MED …</p>
</main>
```

- Botão de Google é um `<Button>` re-estilizado: `h-11 w-full rounded-lg border border-[#DADCE0] bg-white px-4 text-[14px] font-medium text-[#1F1F1F] shadow-sm transition hover:bg-[#F8F9FA]`.
- Texto principal `text-[24px] font-bold tracking-tight text-white`; secundário `text-sm leading-7 text-white/80`.
- Mensagem de erro: `text-sm font-medium text-[#ffd8d8]`.

---

## 7. Layout do app

`<html lang="pt-BR">` + `<body className="min-h-screen bg-background text-foreground">`. O dashboard envolve tudo em:

```
<main className="min-h-screen bg-background">
  <div className="container py-6 sm:py-8">
    <div className="mx-auto flex w-full max-w-[1800px] flex-col gap-4">
      <DashboardHeader … />
      <DashboardFilters … />
      <DashboardBigNumbers … />
      <DashboardTable … />
    </div>
  </div>
  <DashboardDetailsModal … />
  <DashboardChatSheet … />
</main>
```

Splash inicial (4s) cobre a tela enquanto o snapshot é carregado:

```
<div className="fixed inset-0 z-[90] flex items-center justify-center bg-background">
  <img className="h-40 w-auto sm:h-44 animate-pulse [animation-duration:3.2s] [animation-timing-function:ease-in-out]" />
</div>
```

Metadata (em [layout.tsx](src/app/layout.tsx)): título "Painel NR-01", favicon `/logo_metadado.png`. Marca em três variantes em `/public`:
- `marca-principal-cor-small.png` — header (cores).
- `marca-principal-branco-small.png` — login (em fundo escuro).
- `marca-vertical-cor.png` — splash.
- `logo_metadado.png` — favicon.

> No outro projeto, troque os arquivos por equivalentes na mesma proporção e mantenha os mesmos nomes/caminhos para reaproveitar o CSS.

---

## 8. Padrões de estado

### 8.1 Loading / Skeleton

Convenção: bloco com `animate-pulse rounded bg-muted [animation-duration:1.8s]`. Para áreas maiores (gráficos), wrapper `rounded-md bg-muted [animation-timing-function:ease-in-out]`.

Exemplos:
- Title: `h-4 w-3/4 animate-pulse rounded bg-muted`
- Big number: `h-8 w-24 animate-pulse rounded bg-muted`
- Chart: `h-64 w-full animate-pulse rounded-md bg-muted`

Splash de boot: pulse no logo SVG vertical (sem cinza de skeleton).

### 8.2 Empty

Texto `text-muted-foreground` centralizado:
- Tabela: célula `colSpan` com `px-4 py-8 text-center text-sm text-muted-foreground`.
- Chat: ver §6.11.
- "Sem vínculo / -" como placeholder quando dado é nulo (sempre lowercase, sem reticências).

### 8.3 Error

Banners:
- Inline em forms: `<Alert variant="destructive">`.
- Tela ou bloco geral: texto `text-destructive`.
- No login: parágrafo `text-sm font-medium text-[#ffd8d8]`.

### 8.4 Hover/Pressed

- Linhas de tabela: `hover:bg-muted/30`.
- Botões `outline`: `hover:bg-accent hover:text-accent-foreground`.
- Linkificação em tabela: `text-foreground underline-offset-2 hover:text-primary hover:underline`.

### 8.5 Focus

Sempre via `focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background`. Para botões dentro de cards (i-tooltip), aceita-se `focus-visible:ring-primary/40`.

---

## 9. Padrões de interação

- **Pop-ups**: preferir `HoverTooltip` (CSS only) para descritivos pequenos; modal próprio quando precisa de scroll/conteúdo rico; sheet à direita para o chat.
- **Drawer/Sheet**: largura `w-full sm:w-[420px]`, `inset-y-0 right-0`, fundo `bg-card`, com `Esc` fechando (listener manual de `keydown`).
- **Modal**: overlay `bg-background/70 backdrop-blur-sm`, clique fora fecha (`onClick` do overlay + `stopPropagation` no conteúdo).
- **Paginação local**: pageSize select + dois botões `Anterior/Próxima` (`Button variant="outline" size="sm"`).
- **Auto-grow textarea**: ajuste manual de `style.height` em `useEffect` (sem biblioteca).
- **i18n/Datas**: `new Date(...).toLocaleString("pt-BR")`, `Intl.DateTimeFormat("pt-BR", { day, month, year })`.

---

## 10. Convenções de código UI

- Sempre exportar componentes nomeados (`export function` ou `export const`), com `displayName` quando usar `React.forwardRef`.
- Composição: padrão "Object.assign" para card-with-slots (`MetricCard.Title/Value/Meta`).
- `className` é sempre o **último prop combinável**, juntado por `cn()`.
- Em listas com `select` nativo + `Label` acima, usar `<label className="space-y-1 text-xs font-medium text-muted-foreground">Mês <select … /></label>` quando o `Label` do Radix não for necessário.
- Comentários em PT-BR explicando "porquê" (não "o quê") — observado em todos os componentes.
- Quando o pattern de tooltip aparece duas vezes, criar wrapper em `ui/` (ex.: `HoverTooltip` extraído de várias telas).

---

## 11. Checklist para portar a outro projeto

1. Copiar `tailwind.config.ts` e ajustar `content` para os caminhos do projeto novo.
2. Copiar `src/app/globals.css` (tokens light/dark + `.ai-chip` + `.premium-shimmer` + keyframes).
3. Adicionar dependências runtime: `@radix-ui/react-label`, `@radix-ui/react-slot`, `class-variance-authority`, `clsx`, `tailwind-merge`, `lucide-react` (e `recharts` se for usar gráficos).
4. Copiar [src/lib/utils.ts](src/lib/utils.ts) (`cn`).
5. Copiar os primitivos `src/components/ui/*` (button, card, badge, status-badge, input, label, alert, progress, accordion, hover-tooltip; e chart se precisar).
6. Para layout idêntico: `<body className="min-h-screen bg-background text-foreground antialiased">` e wrapper `container py-6 sm:py-8 → mx-auto flex w-full max-w-[1800px] flex-col gap-4`.
7. Replicar **assets de marca** em `/public` (logos `cor`, `branco`, `vertical`; favicon `metadado`; gradiente `degrade.png` para tela de login).
8. Reaproveitar:
   - Header de app (§6.1).
   - Filtros em grid (§6.3).
   - `MetricCard` para KPIs (§6.4).
   - `StatusBadge` para pills de status (§5.6).
   - Padrão de tabela em Card + scroll (§6.6).
   - Modal próprio (§6.7) e Sheet (§6.8) se não quiser adicionar Radix Dialog.
9. Acessibilidade: manter `aria-label` nos botões só de ícone, `role="dialog"` no sheet, `role="tooltip"` no HoverTooltip, foco visível com `--ring`.
10. Verificar que `* { @apply border-border }` está ativo no `@layer base` — é o que dá coesão de borda ao app inteiro.

---

## 12. Anti-padrões a evitar

- **Não** misturar cores Tailwind cruas (`text-blue-600`, `bg-red-100`) com tokens. Exceção tolerada: `sky-50/200/700` apenas para "Concluído" e os hex do botão Google. Tudo o mais deve passar por `--primary/--secondary/--destructive/--accent/--muted`.
- **Não** usar `text-gray-500` quando o intent é "secundário" — use `text-muted-foreground`.
- **Não** importar Radix Dialog/Sheet/Tooltip "por hábito": o projeto roda com implementação própria CSS-first. Só introduza se precisar de portais/foco-trap robusto.
- **Não** criar variantes de `Button` ad-hoc com classes inline; estenda `buttonVariants` (cva) se precisar de algo novo.
- **Não** colocar largura de tooltip por `className` (`w-72`): use a prop `width` do `HoverTooltip` (é `style={{ width }}`, evita conflito com `pointer-events-none`).

---

## 13. Resumo "olho clínico"

Quando bater o olho no Painel NR-01, o que define o estilo:

- **Cor de marca**: ciano-petróleo (`hsl(190 100% 28%)`), com texto `hsl(202 52% 20%)` em fundos quase-brancos `hsl(0 0% 97%)`.
- **Densidade média**: cards `p-6`, tabelas `px-4 py-3`, bordas em `border-border`, sombra `shadow-sm` discreta.
- **Pills e badges** translúcidos (`bg-*/10` ou `bg-*/20`), sem cores saturadas.
- **Tipografia compacta**: corpo `text-sm`, números grandes `text-4xl font-bold tracking-tight`.
- **Animações sutis**: shimmer e pulse para "carregando"; chip do AI com gradiente e shimmer no hover é a única "celebração visual".
- **Ícones lineares** do Lucide, sempre 16px (`h-4 w-4`) em contexto, 14px em badges.
- **Tooltip e modal feitos no CSS**, sem libs pesadas.

> Em uma frase: **superfícies brancas e arredondadas (rounded-md/lg), texto azul-petróleo, marca ciano só em CTAs/destaques, e estados (sucesso/atenção/erro) como pílulas translúcidas.**
