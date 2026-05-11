"use server";

import { signOut } from "@/auth";

// Server action de logout. O componente cliente limpa o localStorage antes de
// chamar esta ação, para que dados sensíveis do dashboard saiam do navegador.
export async function signOutAction() {
  await signOut({ redirectTo: "/login" });
}
