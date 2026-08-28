import * as React from "react";

import { cn } from "@/src/lib/utils";

const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<"input">>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        type={type}
        className={cn(
          // `read-only:` cobre tanto `readOnly` quanto `disabled` e é o sinal visual de
          // que ali não se edita: texto e borda apagados, sem depender de um aviso à parte.
          "h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground file:border-0 file:bg-transparent file:text-sm file:font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background read-only:border-input/60 read-only:bg-muted/40 read-only:text-muted-foreground read-only:placeholder:text-muted-foreground/60 disabled:cursor-not-allowed disabled:opacity-50",
          // Sem anel de foco nem cursor piscando em campo de leitura: os dois dizem
          // "digite aqui". O campo continua focável de propósito — é o que permite
          // selecionar e copiar o conteúdo, e o teclado ainda alcança.
          "read-only:caret-transparent read-only:focus-visible:ring-0 read-only:focus-visible:ring-offset-0",
          className,
        )}
        ref={ref}
        {...props}
      />
    );
  },
);
Input.displayName = "Input";

export { Input };
