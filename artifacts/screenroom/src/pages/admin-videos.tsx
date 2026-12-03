import { useState } from "react";
import { useCheckScreenroomProvider, useRequestScreenroomUpload, usePrepareScreenroomCopies, type UploadInputContentType } from "@workspace/api-client-react";
import { RefreshCw, UploadCloud, AlertTriangle } from "lucide-react";
import { PageHead } from "@/components/admin-shell";
import { Panel, Pill, Empty, ErrorState } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { useDashboard, useRefreshDashboard } from "@/lib/use-dashboard";
import { ago, errMsg, fileProblem, mb, putFile } from "@/lib/screen";
import { cn } from "@/lib/utils";

export default function AdminVideos() {
  const { data, isLoading, error, refetch } = useDashboard();
  const check = useCheckScreenroomProvider();
  const request = useRequestScreenroomUpload();
  const prepare = usePrepareScreenroomCopies();
  const refresh = useRefreshDashboard();
  const { toast } = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [ack, setAck] = useState(false);
  const [phase, setPhase] = useState<"idle" | "ticket" | "upload" | "prepare">("idle");

  if (error) return <ErrorState message={errMsg(error)} onRetry={() => refetch()} />;
  if (isLoading || !data) return <div className="space-y-4"><Skeleton className="h-10 w-64" /><Skeleton className="h-40" /><Skeleton className="h-72" /></div>;

  const { provider, viewers, jobs, trialCopyLimit } = data;
  const remaining = Math.max(0, trialCopyLimit - provider.videoCount);
  const eligible = viewers.filter((v) => !v.videoId);
  const problem = fileProblem(file);
  const busy = phase !== "idle";
  const canGo = file && !problem && picked.length > 0 && picked.length <= remaining && ack && !busy;

  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length >= remaining ? p : [...p, id]));

  const run = async () => {
    if (!file) return;
    try {
      setPhase("ticket");
      const ticket = await request.mutateAsync({ data: { name: file.name, size: file.size, contentType: file.type as UploadInputContentType } });
      setPhase("upload");
      await putFile(ticket.uploadURL, file);
      setPhase("prepare");
      await prepare.mutateAsync({ data: { uploadId: ticket.id, viewerIds: picked, sampleOnlyAcknowledged: true } });
      toast({ title: "Preparation started", description: `${picked.length} personalized ${picked.length === 1 ? "copy" : "copies"} queued.` });
      setFile(null); setPicked([]); setAck(false);
      refresh();
    } catch (e) {
      toast({ title: "Preparation failed", description: errMsg(e), variant: "destructive" });
    } finally {
      setPhase("idle");
    }
  };

  return (
    <>
      <PageHead kicker="Projection booth" title="Personalized copies" sub="Upload one source; Screenroom prepares a separately marked copy for each selected guest." />

      <div className="mb-6 grid gap-6 lg:grid-cols-[1fr_1.2fr]">
        <Panel kicker="Provider" title={provider.connected ? "Connected" : "Not connected"}
          action={<Button variant="outline" size="sm" disabled={check.isPending} data-testid="button-check-provider"
            onClick={() => check.mutate(undefined, { onSuccess: (s) => { refresh(); toast({ title: "Provider synced", description: s.message }); }, onError: (e) => toast({ title: "Sync failed", description: errMsg(e), variant: "destructive" }) })}>
            <RefreshCw className={cn("mr-1 h-3.5 w-3.5", check.isPending && "animate-spin")} />Live sync</Button>}>
          <p className="text-sm text-muted-foreground" data-testid="text-provider-message">{provider.message}</p>
          <p className="mt-2 text-xs text-muted-foreground">Sync asks the provider directly and updates each copy's readiness.</p>
        </Panel>
        <Panel kicker="Trial protection" title={`${provider.videoCount} of ${trialCopyLimit} copies used`}>
          <div className="flex gap-1.5">
            {Array.from({ length: trialCopyLimit }).map((_, i) => (
              <div key={i} className={cn("h-10 flex-1 rounded-sm border", i < provider.videoCount ? "border-primary bg-primary" : i < provider.videoCount + picked.length ? "border-primary bg-primary/30" : "border-border bg-muted")} />
            ))}
          </div>
          <p className="mt-3 text-sm" data-testid="text-remaining-capacity">{remaining} {remaining === 1 ? "copy" : "copies"} remaining. Up to 10 guests can be listed, but this build limits the provider account to {trialCopyLimit} total videos at once, including existing videos and copies of removed guests.</p>
        </Panel>
      </div>

      <Panel kicker="New preparation" title="Upload and assign" className="mb-6">
        <div className="mb-5 flex gap-3 rounded-md border border-[hsl(38_50%_70%)] bg-accent/40 p-4 text-sm">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-accent-foreground" />
          <p>Use a harmless sample until you have verified playback and the watermark on every guest's device. Do not upload sensitive footage yet. The hidden mark is experimental and screen recording cannot be prevented.</p>
        </div>
        <div className="grid gap-6 lg:grid-cols-2">
          <div>
            <label className={cn("flex cursor-pointer flex-col items-center justify-center rounded-md border-2 border-dashed px-6 py-10 text-center transition-colors", file ? "border-primary/50 bg-primary/5" : "border-border hover:border-primary/40")}>
              <UploadCloud className="h-6 w-6 text-primary" />
              <span className="mt-2 text-sm font-medium">{file ? file.name : "Choose a video file"}</span>
              <span className="text-xs text-muted-foreground">{file ? mb(file.size) : "MP4, WebM or MOV, up to 100 MB"}</span>
              <input type="file" accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov" className="sr-only" disabled={busy} onChange={(e) => setFile(e.target.files?.[0] ?? null)} data-testid="input-video-file" />
            </label>
            {problem && <p className="mt-2 text-xs text-destructive">{problem}</p>}
          </div>
          <div>
            <p className="mb-2 font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">Guests without a copy &middot; pick up to {remaining}</p>
            {eligible.length === 0 ? <p className="text-sm text-muted-foreground">Every listed guest already has a copy, or no guests have been added.</p> : (
              <ul className="space-y-1.5">
                {eligible.map((v) => {
                  const on = picked.includes(v.id);
                  const locked = !on && picked.length >= remaining;
                  return (
                    <li key={v.id}>
                      <label className={cn("flex items-center gap-3 rounded-md border px-3 py-2 text-sm transition-colors", on ? "border-primary bg-primary/5" : "border-border", locked ? "opacity-45" : "cursor-pointer")}>
                        <Checkbox checked={on} disabled={locked || busy} onCheckedChange={() => toggle(v.id)} data-testid={`checkbox-viewer-${v.id}`} />
                        <span className="flex-1">{v.name}</span><span className="text-xs text-muted-foreground">{v.email}</span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
        <label className="mt-6 flex items-start gap-3 text-sm">
          <Checkbox checked={ack} onCheckedChange={(c) => setAck(c === true)} data-testid="checkbox-sample-ack" className="mt-0.5" />
          <span>This file is a harmless sample. I will not upload sensitive footage until playback and marking are verified.</span>
        </label>
        <Button className="mt-5" disabled={!canGo} onClick={run} data-testid="button-prepare">
          {phase === "ticket" ? "Requesting upload" : phase === "upload" ? "Uploading file" : phase === "prepare" ? "Queuing copies" : `Prepare ${picked.length || ""} ${picked.length === 1 ? "copy" : "copies"}`}
        </Button>
      </Panel>

      <Panel kicker="Jobs" title="Preparation progress">
        {jobs.length === 0 ? <Empty title="Nothing in the booth." body="Prepared copies will show their progress here, refreshed every few seconds." /> : (
          <ul className="divide-y divide-border">
            {jobs.map((j) => (
              <li key={j.id} className="py-3" data-testid={`row-job-${j.id}`}>
                <div className="flex items-center justify-between gap-3 text-sm">
                  <span>{j.message}</span>
                  <Pill tone={j.status === "failed" ? "danger" : j.status === "completed" ? "ink" : "wine"}>{j.status}</Pill>
                </div>
                <Progress value={j.total ? (j.completed / j.total) * 100 : 0} className="mt-2 h-1.5" />
                <p className="mt-1 font-mono text-[11px] text-muted-foreground">{j.completed}/{j.total} &middot; {ago(j.createdAt)}</p>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}
