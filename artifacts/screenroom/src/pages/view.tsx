import { useEffect, useRef, useState } from "react";
import { Redirect } from "wouter";
import { Show } from "@clerk/react";
import { useQueryClient } from "@tanstack/react-query";
import { useGetScreenroomViewing, getGetScreenroomViewingQueryKey, useStartScreenroomPlayback, useHeartbeatScreenroomPlayback, type Playback } from "@workspace/api-client-react";
import { Play, Lock, X } from "lucide-react";
import { SignOutButton } from "@/components/admin-shell";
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
        <span className="font-mono text-[11px] uppercase tracking-[0.2em]">Session {String(mm).padStart(2, "0")}:{String(ss).padStart(2, "0")}</span>
        <button onClick={() => onEnd("Playback stopped.")} className="inline-flex items-center gap-1 text-sm opacity-70 hover:opacity-100" data-testid="button-leave"><X className="h-4 w-4" />Leave</button>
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
  const [pb, setPb] = useState<Playback | null>(null);
  const [blocked, setBlocked] = useState<string | null>(null);

  const end = (reason: string) => {
    setPb(null);
    setBlocked(reason);
    qc.invalidateQueries({ queryKey: getGetScreenroomViewingQueryKey() });
  };

  if (pb) return <Player pb={pb} onEnd={end} />;

  return (
    <div className="flex min-h-[100dvh] flex-col bg-sidebar text-sidebar-foreground">
      <header className="flex items-center justify-between px-5 py-4">
        <span className="truncate text-sm text-sidebar-foreground/70" data-testid="text-event-title">{data?.title ?? ""}</span>
        <SignOutButton className="text-sidebar-foreground/60 hover:text-sidebar-foreground" />
      </header>
      <main className="flex flex-1 items-center justify-center px-6 pb-16">
        {isLoading ? (
          <Skeleton className="h-16 w-16 rounded-full bg-sidebar-accent" />
        ) : error || !data ? (
          <div className="text-center">
            <p className="text-lg">Could not load.</p>
            <p className="mt-1 text-sm text-sidebar-foreground/60">{errMsg(error)}</p>
            <button className="mt-4 text-sidebar-primary underline" onClick={() => refetch()} data-testid="button-retry-viewing">Try again</button>
          </div>
        ) : data.canWatch ? (
          <div className="flex flex-col items-center text-center">
            {blocked && <p className="mb-6 max-w-sm rounded-md border border-destructive/40 bg-destructive/15 px-4 py-2 text-sm" data-testid="text-blocked-reason">{blocked}</p>}
            <button disabled={start.isPending} data-testid="button-start-playback" aria-label="Play"
              onClick={() => { setBlocked(null); start.mutate({ data: { consent: true } }, { onSuccess: setPb, onError: (e) => setBlocked(errMsg(e, "Playback could not be started.")) }); }}
              className="grid h-24 w-24 place-items-center rounded-full bg-sidebar-primary text-sidebar-primary-foreground transition-transform hover:scale-105 disabled:opacity-50">
              <Play className="ml-1 h-9 w-9 fill-current" />
            </button>
            <p className="mt-4 font-medium">{start.isPending ? "Starting" : "Play"}</p>
            <p className="mt-6 max-w-xs text-xs text-sidebar-foreground/55" data-testid="text-play-notice">Do not record or share. Your viewer ID appears on the video.</p>
          </div>
        ) : (
          <div className="flex max-w-sm flex-col items-center text-center">
            <Lock className="h-6 w-6 text-sidebar-primary" />
            {blocked && <p className="mt-4 text-sm" data-testid="text-blocked-reason">{blocked}</p>}
            <p className="mt-4 text-sm text-sidebar-foreground/80" data-testid="text-viewing-message">{data.message}</p>
            <p className="mt-2 text-xs text-sidebar-foreground/50">This page checks again automatically.</p>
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
