import { roboto, workSans } from "@/src/app/cliente/fonts";

// O texto base vira Roboto no <html>, não só no invólucro: os modais que abrem em portal, fora
// desta árvore, herdam a mesma fonte.
const FONTE = `html{font-family:${roboto.style.fontFamily},system-ui,-apple-system,"Segoe UI",Arial,sans-serif}`;

// O painel do cliente foi aprovado na escala de 110% (desktop). Em vez de `zoom` (que
// distorce vh e elementos fixed), a base tipográfica sobe 10% enquanto esta
// rota estiver montada — tudo medido em rem acompanha. Na impressão volta a 100%.
// Só do md (768px) em diante: no celular a escala normal já ocupa a tela, e os 10%
// a mais apertavam tudo nas larguras de 360px.
const ESCALA = "@media (min-width:768px){html{font-size:110%}}@media print{html{font-size:100%}}";

export default function ClienteLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={workSans.variable}>
      <style>{FONTE + ESCALA}</style>
      {children}
    </div>
  );
}
