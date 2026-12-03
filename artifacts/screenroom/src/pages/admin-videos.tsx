import { useState } from "react";
import { useCheckScreenroomProvider, useRequestScreenroomUpload, useUploadScreenroomVideo, useSelectScreenroomVideo, type UploadInputContentType } from "@workspace/api-client-react";
import { RefreshCw, UploadCloud, AlertTriangle } from "lucide-react";
import { PageHead } from "@/components/admin-shell";
import { Panel, Pill, Empty, ErrorState } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { useDashboard, useRefreshDashboard } from "@/lib/use-dashboard";
import { ago, errMsg, fileProblem, mb, putFile } from "@/lib/screen";
import { cn } from "@/lib/utils";

const ID_RE = /^[a-zA-Z0-9_-]{1,200}$/;

export default function AdminVideos() {
  const { data, isLoading, error, refetch } = useDashboard();
  const check = useCheckScreenroomProvider();
  const request = useRequestScreenroomUpload();
  const upload = useUploadScreenroomVideo();
  const select = useSelectScreenroomVideo();
  const refresh = useRefreshDashboard();
  const { toast } = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [videoId, setVideoId] = useState("");
  const [phase, setPhase] = useState<"idle" | "ticket" | "upload" | "queue">("idle");

  if (error) return <ErrorState message={errMsg(error)} onRetry={() => refetch()} />;
  if (isLoading || !data) return <div className="space-y-4"><Skeleton className="h-10 w-64" /><Skeleton className="h-40" /><Skeleton className="h-72" /></div>;

  const { provider, jobs, trialCopyLimit, event } = data;
  const problem = fileProblem(file);
  const busy = phase !== "idle" || select.isPending;
  const full = provider.videoCount >= trialCopyLimit;
  const idOk = ID_RE.test(videoId.trim());

  const run = async () => {
    if (!file) return;
    try {
      setPhase("ticket");
      const ticket = await request.mutateAsync({ data: { name: file.name, size: file.size, contentType: file.type as UploadInputContentType } });
      setPhase("upload");
      await putFile(ticket.uploadURL, file);
      setPhase("queue");
      await upload.mutateAsync({ data: { uploadId: ticket.id } });
      toast({ title: "Upload queued", description: "Invited viewers can play when the new video is ready." });
      setFile(null);
    } catch (e) {
      toast({ title: "Upload failed", description: errMsg(e), variant: "destructive" });
    } finally {
      setPhase("idle");
      refresh();
    }
  };

  const choose = () =>
    select.mutate({ data: { videoId: videoId.trim() } }, {
      onSuccess: () => { setVideoId(""); refresh(); toast({ title: "Video selected", description: "Active viewers can play it as soon as it is ready." }); },
      onError: (e) => { refresh(); toast({ title: "Could not select video", description: errMsg(e), variant: "destructive" }); },
    });

  return (
    <>
      <PageHead kicker="Video" title="Shared video" sub="One video for all guests. Each guest sees their own viewer ID on it." />

      <div className="mb-6 grid gap-6 lg:grid-cols-2">
        <Panel kicker="Current" title={event.videoId ? "Video set" : "No video yet"}>
          {event.videoId ? (
            <div className="flex flex-wrap items-center gap-3">
              <code className="font-mono text-sm" data-testid="text-video-id">{event.videoId}</code>
              <Pill tone={event.videoStatus === "ready" ? "wine" : "muted"} testId="status-video">{event.videoStatus}</Pill>
            </div>
          ) : <p className="text-sm text-muted-foreground">Upload a file or enter an existing provider video ID below.</p>}
        </Panel>
        <Panel kicker="Provider" title={provider.connected ? "Connected" : "Not connected"}
          action={<Button variant="outline" size="sm" disabled={check.isPending} data-testid="button-check-provider"
            onClick={() => check.mutate(undefined, { onSuccess: (s) => { refresh(); toast({ title: "Provider synced", description: s.message }); }, onError: (e) => toast({ title: "Sync failed", description: errMsg(e), variant: "destructive" }) })}>
            <RefreshCw className={cn("mr-1 h-3.5 w-3.5", check.isPending && "animate-spin")} />Sync</Button>}>
          <p className="text-sm text-muted-foreground" data-testid="text-provider-message">{provider.message}</p>
          <p className="mt-2 text-sm" data-testid="text-provider-count">{provider.videoCount} of {trialCopyLimit} provider video slots used.</p>
        </Panel>
      </div>

      <div className="mb-6 flex gap-3 rounded-md border border-[hsl(38_50%_70%)] bg-accent/40 p-4 text-sm">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-accent-foreground" />
        <p>Replacing the video stops current playback. Invited viewers can play when the new video is ready. Old provider videos are kept, not deleted, and still use a slot.</p>
      </div>

      <div className="mb-6 grid gap-6 lg:grid-cols-2">
        <Panel kicker="Option 1" title="Upload a file">
          <label className={cn("flex cursor-pointer flex-col items-center justify-center rounded-md border-2 border-dashed px-6 py-8 text-center transition-colors", file ? "border-primary/50 bg-primary/5" : "border-border hover:border-primary/40")}>
            <UploadCloud className="h-6 w-6 text-primary" />
            <span className="mt-2 text-sm font-medium">{file ? file.name : "Choose a video file"}</span>
            <span className="text-xs text-muted-foreground">{file ? mb(file.size) : "MP4, WebM or MOV, up to 100 MB, under 5 min, up to 1080p"}</span>
            <input type="file" accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov" className="sr-only" disabled={busy} onChange={(e) => setFile(e.target.files?.[0] ?? null)} data-testid="input-video-file" />
          </label>
          {problem && <p className="mt-2 text-xs text-destructive">{problem}</p>}
          {full && <p className="mt-2 text-xs text-destructive">All provider video slots are used.</p>}
          <Button className="mt-4" disabled={!file || !!problem || busy || full} onClick={run} data-testid="button-upload-video">
            {phase === "ticket" ? "Requesting upload" : phase === "upload" ? "Uploading file" : phase === "queue" ? "Queuing" : "Upload"}
          </Button>
        </Panel>
        <Panel kicker="Option 2" title="Use an existing video">
          <form onSubmit={(e) => { e.preventDefault(); if (idOk && !busy) choose(); }}>
            <Input value={videoId} maxLength={200} onChange={(e) => setVideoId(e.target.value)} placeholder="VdoCipher video ID" className="font-mono" data-testid="input-video-id" />
            {videoId && !idOk && <p className="mt-2 text-xs text-destructive">Letters, numbers, dashes and underscores only.</p>}
            <Button type="submit" className="mt-4" disabled={!idOk || busy} data-testid="button-select-video">{select.isPending ? "Selecting" : "Use this video"}</Button>
          </form>
        </Panel>
      </div>

      <Panel kicker="Jobs" title="Upload progress">
        {jobs.length === 0 ? <Empty title="No jobs yet." body="Uploads show progress here, refreshed every few seconds." /> : (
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
