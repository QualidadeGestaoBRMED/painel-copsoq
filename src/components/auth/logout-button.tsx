"use client";

import { LogOut } from "lucide-react";
import { useTransition } from "react";

import { signOutAction } from "@/src/app/auth-actions";
import { Button } from "@/src/components/ui/button";

// Botão de logout: apenas encerra a sessão ativa.
export function LogoutButton() {
  const [pending, startTransition] = useTransition();

  const handleClick = () => {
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
