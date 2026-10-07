"use client";

import { LogOut } from "lucide-react";
import { useTransition } from "react";

import { signOutAction } from "@/src/app/auth-actions";
import { Button } from "@/src/components/ui/button";

// Botão de logout: apenas encerra a sessão ativa.
export function LogoutButton({ variant = "icone" }: { variant?: "icone" | "topo" }) {
  const [pending, startTransition] = useTransition();

  const handleClick = () => {
    startTransition(async () => {
      await signOutAction();
    });
  };

  if (variant === "topo") {
    return (
      <button
        type="button"
        onClick={handleClick}
        disabled={pending}
        className="rounded-md border border-white px-2.5 py-1 text-[0.8125rem] font-bold text-white transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 disabled:opacity-60"
      >
        Sair
      </button>
    );
  }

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
