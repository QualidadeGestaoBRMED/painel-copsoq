"use client";

import { LogOut } from "lucide-react";
import { useTransition } from "react";

import { signOutAction } from "@/src/app/auth-actions";
import { Button } from "@/src/components/ui/button";
import { clearDashboardLocalCache } from "@/src/core/hooks/use-dashboard-cache";

// Botão de logout: limpa o cache do dashboard no localStorage antes de
// disparar a server action que invalida a sessão NextAuth.
export function LogoutButton() {
  const [pending, startTransition] = useTransition();

  const handleClick = () => {
    clearDashboardLocalCache();
    startTransition(async () => {
      await signOutAction();
    });
  };

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      onClick={handleClick}
      disabled={pending}
      title="Sair"
      aria-label="Sair"
      className="text-muted-foreground hover:bg-muted"
    >
      <LogOut className="h-4 w-4" />
    </Button>
  );
}
