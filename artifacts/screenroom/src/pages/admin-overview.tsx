import { useState } from "react";
import { Link } from "wouter";
import { useUpdateScreenroomEvent, type Event } from "@workspace/api-client-react";
import { Save, ArrowUpRight } from "lucide-react";
import { PageHead } from "@/components/admin-shell";
import { Panel, Pill, ErrorState } from "@/components/brand";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { useDashboard, useRefreshDashboard } from "@/lib/use-dashboard";
import { ago, errMsg } from "@/lib/screen";

function EventForm({ event }: { event: Event }) {
  const [title, setTitle] = useState(event.title);
  const [description, setDescription] = useState(event.description);
  const [rulebookUrl, setRulebookUrl] = useState(event.rulebookUrl ?? "");
  const update = useUpdateScreenroomEvent();
  const refresh = useRefreshDashboard();
  const { toast } = useToast();
  const bad = !title.trim();

  const save = () =>
    update.mutate(
      { data: { title: title.trim(), description, rulebookUrl: rulebookUrl.trim(), startsAt: null, endsAt: null, status: "open", visibleWatermark: true } },
      { onSuccess: () => { refresh(); toast({ title: "Event saved" }); }, onError: (e) => toast({ title: "Could not save", description: errMsg(e), variant: "destructive" }) },
    );

  return (
    <div className="space-y-5">
      <div className="space-y-1.5">
        <Label htmlFor="title">Title</Label>
        <Input id="title" maxLength={100} value={title} onChange={(e) => setTitle(e.target.value)} data-testid="input-event-title" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="desc">Description</Label>
        <Textarea id="desc" rows={3} maxLength={1000} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What they are about to see, in a sentence or two." data-testid="input-event-description" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="rulebook">Rulebook link</Label>
        <Input id="rulebook" type="url" maxLength={2048} value={rulebookUrl}
          onChange={(e) => setRulebookUrl(e.target.value)} placeholder="Paste a Google Drive sharing link"
          data-testid="input-rulebook-url" />
        <p className="text-xs text-muted-foreground">Optional Google Drive or Google Docs link. Shown to invited viewers; clear this field to remove it.</p>
      </div>
      <p className="text-sm text-muted-foreground">Viewers can watch and replay whenever their access is active. Revoke access from the Viewers page.</p>
      <p className="rounded-md border border-border p-3 text-xs text-muted-foreground">Each guest sees their own viewer ID on the video. This is always on.</p>
      <div className="flex items-center gap-3">
        <Button onClick={save} disabled={!!bad || update.isPending} data-testid="button-save-event">
          <Save className="mr-1.5 h-4 w-4" />{update.isPending ? "Saving" : "Save event"}
        </Button>
        {bad && <span className="text-xs text-destructive">Title required.</span>}
      </div>
    </div>
  );
}

export default function AdminOverview() {
  const { data, isLoading, error, refetch } = useDashboard();
  if (error) return <ErrorState message={errMsg(error)} onRetry={() => refetch()} />;
  if (isLoading || !data)
    return <div className="space-y-4"><Skeleton className="h-10 w-72" /><div className="grid gap-4 md:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24" />)}</div><Skeleton className="h-96" /></div>;

  const { event, viewers, provider, trialCopyLimit, activity } = data;
  const stats = [
    { k: "Guests", v: viewers.length, s: `${viewers.filter((v) => v.active).length} active` },
    { k: "Shared video", v: event.videoId ? event.videoStatus : "none", s: event.videoId ?? "not selected" },
    { k: "Provider videos", v: `${provider.videoCount}/${trialCopyLimit}`, s: "video slots on account" },
    { k: "Authorizations", v: viewers.reduce((a, v) => a + v.views, 0), s: "not confirmed views" },
  ];

  return (
    <>
      <PageHead kicker="Settings" title={event.title} sub="Viewers have access until you revoke it." action={<Pill tone={event.videoStatus === "ready" ? "wine" : "muted"} testId="status-event">{event.videoStatus}</Pill>} />
      <div className="mb-6 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-card-border bg-border md:grid-cols-4">
        {stats.map((s) => (
          <div key={s.k} className="bg-card p-4">
            <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">{s.k}</p>
            <p className="mt-1 font-display text-3xl" data-testid={`text-stat-${s.k.toLowerCase().replace(/ /g, "-")}`}>{s.v}</p>
            <p className="text-xs text-muted-foreground">{s.s}</p>
          </div>
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <Panel kicker="Settings" title="The showing"><EventForm key={event.id} event={event} /></Panel>
        <div className="space-y-6">
          <Panel kicker="Video provider" title={provider.connected ? "Connected" : provider.configured ? "Configured, not reachable" : "Not configured"}>
            <p className="text-sm text-muted-foreground">{provider.message}</p>
            <p className="mt-3 text-xs text-muted-foreground">Provider trial excludes FairPlay, so some Apple devices and browsers may not play. Test on each guest's likely device.</p>
            <Link href="/admin/videos" className="mt-3 inline-flex items-center gap-1 text-sm text-primary" data-testid="link-manage-video">Manage video <ArrowUpRight className="h-3.5 w-3.5" /></Link>
          </Panel>
          <Panel kicker="Recent" title="Activity" action={<Link href="/admin/activity" className="text-xs text-primary" data-testid="link-all-activity">All</Link>}>
            {activity.length === 0 ? <p className="text-sm text-muted-foreground">Nothing recorded yet.</p> : (
              <ul className="space-y-2.5">
                {activity.slice(0, 5).map((a) => (
                  <li key={a.id} className="text-sm"><span>{a.message}</span><span className="block font-mono text-[11px] text-muted-foreground">{ago(a.createdAt)}</span></li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}
