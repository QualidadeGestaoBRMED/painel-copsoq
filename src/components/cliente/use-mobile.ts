"use client";

import { useSyncExternalStore } from "react";

// Abaixo do md (768px) o painel do cliente troca de desenho: não é o desktop
// espremido, são componentes próprios de celular. Uma media query escolhe qual
// renderizar, para as duas versões não ficarem montadas ao mesmo tempo
// (animações e chamadas à API em dobro).
const QUERY = "(max-width: 767px)";

function subscribe(onChange: () => void) {
  const media = window.matchMedia(QUERY);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

export function useIsMobile() {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(QUERY).matches,
    // No servidor não há tela: o desktop é o desenho de referência.
    () => false,
  );
}
