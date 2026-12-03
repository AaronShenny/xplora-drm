import { Link } from "wouter";
import { ArrowRight, KeyRound, Fingerprint, Timer, ShieldAlert } from "lucide-react";
import { Wordmark } from "@/components/brand";

const STEPS = [
  { n: "01", icon: KeyRound, t: "A list, not a link", b: "The organizer adds each guest by name and email. Signing up creates an account; only an email on the list gets a seat." },
  { n: "02", icon: Fingerprint, t: "One copy per seat", b: "Each guest is assigned their own prepared copy carrying an experimental hidden mark, plus an optional visible one." },
  { n: "03", icon: Timer, t: "One live session", b: "Playback runs on a short lease renewed every few seconds. One seat, one screen, one session at a time." },
];

export default function Landing() {
  return (
    <div className="min-h-[100dvh] overflow-hidden">
      <section className="relative bg-sidebar text-sidebar-foreground">
        <div className="beam pointer-events-none absolute -top-40 left-1/2 h-[720px] w-[900px] -translate-x-1/2 bg-[radial-gradient(ellipse_at_top,hsl(38_62%_72%/.22),transparent_60%)]" />
        <header className="relative mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
          <Wordmark light />
          <div className="flex items-center gap-5 text-sm">
            <Link href="/sign-in" className="text-sidebar-foreground/75 hover:text-sidebar-foreground" data-testid="link-sign-in">Sign in</Link>
            <Link href="/sign-up" className="rounded-full border border-sidebar-primary/50 px-4 py-1.5 text-sidebar-primary hover:bg-sidebar-primary hover:text-sidebar-primary-foreground transition-colors" data-testid="link-sign-up">Create account</Link>
          </div>
        </header>
        <div className="relative mx-auto max-w-6xl px-6 pb-28 pt-16 md:pt-24">
          <p className="rise font-mono text-[11px] uppercase tracking-[0.3em] text-sidebar-primary">Invitation only &middot; one showing</p>
          <h1 className="rise mt-5 max-w-4xl font-display text-5xl leading-[0.95] md:text-8xl" style={{ animationDelay: ".08s" }}>
            The lights go down <em className="italic text-sidebar-primary">for you alone.</em>
          </h1>
          <p className="rise mt-7 max-w-xl text-base text-sidebar-foreground/75 md:text-lg" style={{ animationDelay: ".16s" }}>
            Screenroom is a private screening room for a guest list you could count on two hands. The organizer decides who sits down, and each guest gets one focused viewing.
          </p>
          <div className="rise mt-10 flex flex-wrap gap-3" style={{ animationDelay: ".24s" }}>
            <Link href="/sign-in" className="group inline-flex items-center gap-2 rounded-full bg-sidebar-primary px-6 py-3 text-sm font-semibold text-sidebar-primary-foreground" data-testid="button-hero-sign-in">
              I have an invitation <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </Link>
            <Link href="/sign-up" className="inline-flex items-center rounded-full border border-sidebar-foreground/25 px-6 py-3 text-sm" data-testid="button-hero-sign-up">First time here</Link>
          </div>
        </div>
        <div className="perf h-4 bg-[hsl(345_45%_9%)]" />
      </section>

      <section className="mx-auto max-w-6xl px-6 py-20">
        <div className="grid gap-12 md:grid-cols-[1fr_1.4fr]">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-primary">How the door works</p>
            <h2 className="mt-3 font-display text-4xl leading-tight">An account gets you to the lobby. The list gets you a seat.</h2>
          </div>
          <ol className="divide-y divide-border border-y border-border">
            {STEPS.map(({ n, icon: Icon, t, b }) => (
              <li key={n} className="grid grid-cols-[3rem_1fr] gap-4 py-6">
                <span className="font-mono text-sm text-muted-foreground">{n}</span>
                <div>
                  <p className="flex items-center gap-2 font-display text-xl"><Icon className="h-4 w-4 text-primary" />{t}</p>
                  <p className="mt-1.5 text-sm text-muted-foreground">{b}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 pb-20">
        <div className="grid gap-6 rounded-lg border border-card-border bg-card p-8 md:grid-cols-[auto_1fr] md:p-10">
          <ShieldAlert className="h-7 w-7 text-primary" />
          <div>
            <h3 className="font-display text-2xl">Honest about the walls.</h3>
            <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted-foreground">
              Screenroom controls who is authorized to press play and when. It does not make copying impossible: a camera pointed at a screen still works, screen recording cannot be fully prevented, and a session already licensed may keep playing briefly after access is withdrawn. The hidden watermark is an experiment, not forensic proof.
            </p>
          </div>
        </div>
      </section>

      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-6 py-6 text-xs text-muted-foreground">
          <span className="font-mono uppercase tracking-[0.18em]">Screenroom &middot; private, unlisted</span>
          <span>Guests: sign in with the email your host added.</span>
        </div>
      </footer>
    </div>
  );
}
