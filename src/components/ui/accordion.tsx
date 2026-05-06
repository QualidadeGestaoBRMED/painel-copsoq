"use client";

import * as React from "react";

import { cn } from "@/src/lib/utils";

type AccordionContextValue = {
  openValues: string[];
  toggleValue: (value: string) => void;
};

const AccordionContext = React.createContext<AccordionContextValue | null>(null);
const AccordionItemContext = React.createContext<{ value: string; disabled?: boolean } | null>(null);

type AccordionProps = React.HTMLAttributes<HTMLDivElement> & {
  defaultValue?: string[];
};

export function Accordion({ defaultValue = [], className, children, ...props }: AccordionProps) {
  const [openValues, setOpenValues] = React.useState(defaultValue);

  const value = React.useMemo<AccordionContextValue>(
    () => ({
      openValues,
      toggleValue: (itemValue) => {
        setOpenValues((current) =>
          current.includes(itemValue)
            ? current.filter((valueItem) => valueItem !== itemValue)
            : [...current, itemValue],
        );
      },
    }),
    [openValues],
  );

  return (
    <AccordionContext.Provider value={value}>
      <div className={cn("space-y-3", className)} {...props}>
        {children}
      </div>
    </AccordionContext.Provider>
  );
}

type AccordionItemProps = React.HTMLAttributes<HTMLDivElement> & {
  value: string;
  disabled?: boolean;
};

export function AccordionItem({ value, disabled, className, children, ...props }: AccordionItemProps) {
  return (
    <AccordionItemContext.Provider value={{ value, disabled }}>
      <div className={cn(disabled && "opacity-60", className)} {...props}>
        {children}
      </div>
    </AccordionItemContext.Provider>
  );
}

type AccordionTriggerProps = React.ButtonHTMLAttributes<HTMLButtonElement>;

export function AccordionTrigger({ className, children, ...props }: AccordionTriggerProps) {
  const accordion = React.useContext(AccordionContext);
  const item = React.useContext(AccordionItemContext);
  const isOpen = Boolean(item && accordion?.openValues.includes(item.value));

  return (
    <button
      type="button"
      aria-expanded={isOpen}
      disabled={item?.disabled}
      onClick={() => item && accordion?.toggleValue(item.value)}
      className={cn(
        "flex w-full items-center justify-between gap-3 text-left outline-none transition-colors disabled:cursor-not-allowed",
        className,
      )}
      {...props}
    >
      {children}
      <svg
        aria-hidden="true"
        viewBox="0 0 20 20"
        className="h-4 w-4 shrink-0 text-muted-foreground transition-transform data-[open=true]:rotate-180"
        data-open={isOpen}
      >
        <path
          d="M5.5 7.5 10 12l4.5-4.5"
          fill="none"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="1.8"
        />
      </svg>
    </button>
  );
}

type AccordionContentProps = React.HTMLAttributes<HTMLDivElement>;

export function AccordionContent({ className, children, ...props }: AccordionContentProps) {
  const accordion = React.useContext(AccordionContext);
  const item = React.useContext(AccordionItemContext);
  const isOpen = Boolean(item && accordion?.openValues.includes(item.value));

  if (!isOpen) return null;

  return (
    <div className={cn("pt-3", className)} {...props}>
      {children}
    </div>
  );
}
