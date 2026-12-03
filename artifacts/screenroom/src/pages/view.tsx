import { useEffect, useRef, useState } from "react";
import { Redirect } from "wouter";
import { Show } from "@clerk/react";
import { useQueryClient } from "@tanstack/react-query";
import { useGetScreenroomViewing, getGetScreenroomViewingQueryKey, useStartScreenroomPlayback, useHeartbeatScreenroomPlayback, type Playback } from "@workspace/api-client-react";
import { Play, Lock, X } from "lucide-react";
import { Wordmark } from "@/components/brand";
import { SignOutButton } from "@/components/admin-shell";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { errMsg } from "@/lib/screen";

function Player({ pb, onEnd }: { pb: Playback; onEnd: (reason: string) => void }) {
  const hb = useHeartbeatScreenroomPlayback();
  const hbRef = useRef(hb.mutateAsync);
  hbRef.current = hb.mutateAsync;
  const endRef = useRef(onEnd);
  endRef.current = onEnd;
  const [left, setLeft] = useState(() => new Date(pb.sessionEndsAt).getTime() - Date.now());

  useEffect(() => {
    const iv = setInterval(() => {
      hbRef.current({ data: { leaseId: pb.leaseId } })
        .then((r) => { if (!r.ok) endRef.current("Your session was ended by the server."); })
        .catch((e) => endRef.current(errMsg(e, "Your session could not be renewed.")));
    }, 15000);
    const ms = new Date(pb.sessionEndsAt).getTime() - Date.now();
    const to = setTimeout(() => endRef.current("Your session window has ended."), Math.max(0, ms));
    const tick = setInterval(() => setLeft(new Date(pb.sessionEndsAt).getTime() - Date.now()), 1000);
    return () => { clearInterval(iv); clearTimeout(to); clearInterval(tick); };
  }, [pb.leaseId, pb.sessionEndsAt]);

  const src = `https://player.vdocipher.com/v2/?otp=${encodeURIComponent(pb.otp)}&playbackInfo=${encodeURIComponent(pb.playbackInfo)}`;
  const mm = Math.max(0, Math.floor(left / 60000));
  const ss = Math.max(0, Math.floor((left % 60000) / 1000));
  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[hsl(345_40%_5%)]">
      <div className="flex items-center justify-between px-5 py-3 text-[hsl(38_40%_85%)]">
        <span className="font-mono text-[11px] uppercase tracking-[0.2em]">Now showing &middot; session {String(mm).padStart(2, "0")}:{String(ss).padStart(2, "0")}</span>
        <button onClick={() => onEnd("You left the screening.")} className="inline-flex items-center gap-1 text-sm opacity-70 hover:opacity-100" data-testid="button-leave"><X className="h-4 w-4" />Leave</button>
      </div>
      <div className="flex flex-1 items-center justify-center px-2 pb-4">
        <div className="aspect-video w-full max-w-[min(100%,calc((100dvh-80px)*16/9))]">
          <iframe src={src} title="Screening" className="h-full w-full border-0" allow="encrypted-media; fullscreen" allowFullScreen referrerPolicy="no-referrer" data-testid="iframe-player" />
        </div>
      </div>
    </div>
  );
}

function Lobby() {
  const qc = useQueryClient();
  const { data, isLoading, error, refetch } = useGetScreenroomViewing({ query: { queryKey: getGetScreenroomViewingQueryKey(), refetchInterval: 10000 } });
  const start = useStartScreenroomPlayback();
  const [consent, setConsent] = useState(false);
  const [pb, setPb] = useState<Playback | null>(null);
  const [blocked, setBlocked] = useState<string | null>(null);

  const end = (reason: string) => {
    setPb(null);
    setBlocked(reason);
    qc.invalidateQueries({ queryKey: getGetScreenroomViewingQueryKey() });
  };

  if (pb) return <Player pb={pb} onEnd={end} />;

  return (
    <div className="relative min-h-[100dvh] bg-sidebar text-sidebar-foreground">
      <div className="beam pointer-events-none absolute inset-x-0 top-0 h-[520px] bg-[radial-gradient(ellipse_at_top,hsl(38_62%_72%/.18),transparent_60%)]" />
      <header className="relative mx-auto flex max-w-4xl items-center justify-between px-6 py-6">
        <Wordmark light href="/view" />
        <SignOutButton className="text-sidebar-foreground/60 hover:text-sidebar-foreground" />
      </header>
      <main className="relative mx-auto max-w-2xl px-6 pb-20 pt-10">
        {isLoading ? (
          <div className="space-y-4"><Skeleton className="h-4 w-32 bg-sidebar-accent" /><Skeleton className="h-14 w-3/4 bg-sidebar-accent" /><Skeleton className="h-24 bg-sidebar-accent" /></div>
        ) : error || !data ? (
          <div className="text-center">
            <p className="font-display text-3xl">The lobby is unreachable.</p>
            <p className="mt-2 text-sm text-sidebar-foreground/60">{errMsg(error)}</p>
            <button className="mt-4 text-sidebar-primary underline" onClick={() => refetch()} data-testid="button-retry-viewing">Try again</button>
          </div>
        ) : (
          <div className="rise">
            <p className="font-mono text-[11px] uppercase tracking-[0.28em] text-sidebar-primary">Good evening, {data.viewerName || "guest"}</p>
            <h1 className="mt-3 font-display text-5xl leading-[1] md:text-6xl" data-testid="text-event-title">{data.title}</h1>
            {data.description && <p className="mt-5 text-sidebar-foreground/75">{data.description}</p>}
            <div className="perf my-8 h-3 bg-[hsl(345_45%_9%)]" />
            {blocked && <p className="mb-5 rounded-md border border-destructive/40 bg-destructive/15 px-4 py-3 text-sm" data-testid="text-blocked-reason">{blocked}</p>}
            <p className="text-sm text-sidebar-foreground/80" data-testid="text-viewing-message">{data.message}</p>
            {data.canWatch ? (
              <div className="mt-6 space-y-5">
                <label className="flex items-start gap-3 text-sm text-sidebar-foreground/80">
                  <Checkbox checked={consent} onCheckedChange={(c) => setConsent(c === true)} className="mt-0.5 border-sidebar-primary data-[state=checked]:bg-sidebar-primary data-[state=checked]:text-sidebar-primary-foreground" data-testid="checkbox-consent" />
                  <span>I will watch alone and not record or share this screening. I understand my copy carries marks tied to my name and that my session is logged.</span>
                </label>
                <button disabled={!consent || start.isPending} data-testid="button-start-playback"
                  onClick={() => { setBlocked(null); start.mutate({ data: { consent: true } }, { onSuccess: setPb, onError: (e) => setBlocked(errMsg(e, "Playback could not be authorized.")) }); }}
                  className="group inline-flex items-center gap-3 rounded-full bg-sidebar-primary px-7 py-3.5 font-semibold text-sidebar-primary-foreground transition-all hover:gap-4 disabled:opacity-40">
                  <Play className="h-4 w-4 fill-current" />{start.isPending ? "Dimming the lights" : "Take your seat"}
                </button>
                <p className="text-xs text-sidebar-foreground/50">One live session per guest. Some Apple devices may not be supported.</p>
              </div>
            ) : (
              <div className="mt-6 flex items-center gap-3 rounded-md border border-sidebar-border px-4 py-3 text-sm text-sidebar-foreground/70">
                <Lock className="h-4 w-4 text-sidebar-primary" />The doors are not open to this account right now. This page checks again every few seconds.
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

export default function ViewPage() {
  return (
    <>
      <Show when="signed-in"><Lobby /></Show>
      <Show when="signed-out"><Redirect to="/sign-in" /></Show>
    </>
  );
}
