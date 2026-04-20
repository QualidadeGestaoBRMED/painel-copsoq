import { Card, CardContent } from "@/src/components/ui/card";
import { Input } from "@/src/components/ui/input";
import { Label } from "@/src/components/ui/label";

type Props = {
  companySearch: string;
  onCompanySearch: (value: string) => void;
  squadFilter: string;
  onSquadFilter: (value: string) => void;
  squads: string[];
  tierFilter: string;
  onTierFilter: (value: string) => void;
  tiers: string[];
};

export function DashboardFilters({
  companySearch,
  onCompanySearch,
  squadFilter,
  onSquadFilter,
  squads,
  tierFilter,
  onTierFilter,
  tiers,
}: Props) {
  return (
    <Card>
      <CardContent className="grid gap-3 pt-6 sm:grid-cols-3">
        <div className="space-y-2">
          <Label htmlFor="company-search">Empresa</Label>
          <Input
            id="company-search"
            type="text"
            value={companySearch}
            onChange={(e) => onCompanySearch(e.target.value)}
            placeholder="Buscar por nome da empresa"
          />
        </div>
        <div className="space-y-2">
          <Label>Squad</Label>
          <select
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            value={squadFilter}
            onChange={(e) => onSquadFilter(e.target.value)}
          >
            {squads.map((s) => (
              <option key={s} value={s}>
                {s === "todos" ? "Todos" : s}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-2">
          <Label>Tier</Label>
          <select
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            value={tierFilter}
            onChange={(e) => onTierFilter(e.target.value)}
          >
            {tiers.map((t) => (
              <option key={t} value={t}>
                {t === "todos" ? "Todos" : t}
              </option>
            ))}
          </select>
        </div>
      </CardContent>
    </Card>
  );
}

