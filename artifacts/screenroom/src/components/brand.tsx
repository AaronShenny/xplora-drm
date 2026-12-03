import { type ReactNode } from "react";
import { Link } from "wouter";
import { cn } from "@/lib/utils";

export function Mark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={cn("h-8 w-8", className)} aria-hidden>
      <rect width="64" height="64" rx="14" fill="#5b1424" />
      <path d="M14 46V22c6-6 12-6 18 0 6-6 12-6 18 0v24" fill="none" stroke="#e8c98a" strokeWidth="3.2" strokeLinecap="round" />
      <path d="M14 46h36" stroke="#e8c98a" strokeWidth="3.2" strokeLinecap="round" />
      <rect x="26" y="30" width="12" height="9" rx="2" fill="#f6efe2" />
      <path d="M29 30v-3a3 3 0 0 1 6 0v3" fill="none" stroke="#f6efe2" strokeWidth="2" />
    </svg>
  );
}

export function Wordmark({ light, href = "/" }: { light?: boolean; href?: string }) {
  return (
    <Link href={href} className="flex items-center gap-2.5" data-testid="link-home">
      <Mark />
      <span className={cn("font-display text-xl tracking-tight", light ? "text-[hsl(38_40%_92%)]" : "text-foreground")}>
        Screen<em className="italic text-[hsl(38_62%_60%)]">room</em>
      </span>
    </Link>
  );
}

export function Panel({ title, kicker, action, children, className }: { title?: string; kicker?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-lg border border-card-border bg-card shadow-[0_1px_0_hsl(32_22%_84%),0_12px_30px_-24px_hsl(345_50%_20%/.5)]", className)}>
      {(title || action) && (
        <header className="flex items-start justify-between gap-4 border-b border-border/70 px-5 py-3.5">
          <div>
            {kicker && <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">{kicker}</p>}
            {title && <h2 className="font-display text-lg leading-tight">{title}</h2>}
          </div>
          {action}
        </header>
      )}
      <div className="p-5">{children}</div>
    </section>
  );
}

export function Pill({ tone = "muted", children, testId }: { tone?: "muted" | "wine" | "brass" | "danger" | "ink"; children: ReactNode; testId?: string }) {
  const tones = {
    muted: "bg-muted text-muted-foreground border-border",
    wine: "bg-primary/10 text-primary border-primary/25",
    brass: "bg-accent/60 text-accent-foreground border-[hsl(38_50%_70%)]",
    danger: "bg-destructive/10 text-destructive border-destructive/30",
    ink: "bg-foreground text-background border-foreground",
  };
  return (
    <span data-testid={testId} className={cn("inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10.5px] uppercase tracking-wider", tones[tone])}>
      {children}
    </span>
  );
}

export function Empty({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-md border border-dashed border-border px-6 py-12 text-center">
      <div className="perf mb-4 h-3 w-24 rounded-sm bg-foreground/80" />
      <p className="font-display text-lg">{title}</p>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">{body}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="rounded-md border border-destructive/30 bg-destructive/5 p-5" data-testid="status-error">
      <p className="font-display text-lg text-destructive">The projector stalled.</p>
      <p className="mt-1 text-sm text-muted-foreground">{message}</p>
      {onRetry && (
        <button onClick={onRetry} className="mt-3 text-sm font-medium text-primary underline underline-offset-4" data-testid="button-retry">
          Try again
        </button>
      )}
    </div>
  );
}
