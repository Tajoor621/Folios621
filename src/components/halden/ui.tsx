import type { ReactNode } from "react";

export function Wordmark({ light = false }: { light?: boolean }) {
  return (
    <p className={light ? "text-sm font-medium tracking-widest text-brass" : "font-display text-2xl text-ivory"}>
      {light ? "HALDEN" : "Halden"}
    </p>
  );
}

export function Panel({ title, lede, children, action }: { title: string; lede: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="flex flex-col gap-4 px-4 py-5 md:px-8 md:py-8">
      <header className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-3xl text-ivory">{title}</h1>
          <p className="mt-2 max-w-prose text-sm leading-relaxed text-muted">{lede}</p>
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}

export function Notice({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="rounded-card border border-line bg-raised px-4 py-3 text-sm leading-relaxed text-ivory">
      {children}
    </p>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-2 text-sm text-muted">
      {label}
      {children}
    </label>
  );
}

export const fieldClass =
  "min-h-12 w-full rounded-xl border border-line bg-ink px-3 text-base text-ivory outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brass";

export function PrimaryButton({ children, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className={`min-h-12 rounded-xl bg-brass px-4 text-base font-semibold text-onbrass outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ivory disabled:opacity-50 ${props.className ?? ""}`}
    >
      {children}
    </button>
  );
}

export function QuietButton({ children, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className={`min-h-12 rounded-xl border border-line bg-raised px-4 text-base text-ivory outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brass disabled:opacity-50 ${props.className ?? ""}`}
    >
      {children}
    </button>
  );
}
