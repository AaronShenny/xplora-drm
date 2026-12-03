import { useEffect, useRef, useState } from "react";
import { Link } from "wouter";
import { useUpdateScreenroomEvent, type Event } from "@workspace/api-client-react";
import { Save, ArrowUpRight } from "lucide-react";
import { PageHead } from "@/components/admin-shell";
import { Panel, Pill, ErrorState } from "@/components/brand";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { useDashboard, useRefreshDashboard } from "@/lib/use-dashboard";
import { ago, errMsg, fromLocalInput, toLocalInput } from "@/lib/screen";
import { cn } from "@/lib/utils";

const STATUSES = ["draft", "open", "closed"] as const;

function EventForm({ event }: { event: Event }) {
  const [title, setTitle] = useState(event.title);
  const [description, setDescription] = useState(event.description);
  const [startsAt, setStartsAt] = useState(toLocalInput(event.startsAt));
  const [endsAt, setEndsAt] = useState(toLocalInput(event.endsAt));
  const [status, setStatus] = useState(event.status);
  const [visibleWatermark, setVW] = useState(event.visibleWatermark);
  const init = useRef(event.id);
  useEffect(() => {
    if (init.current !== event.id) init.current = event.id;
  }, [event.id]);
  const update = useUpdateScreenroomEvent();
  const refresh = useRefreshDashboard();
  const { toast } = useToast();
  const bad = !title.trim() || (startsAt && endsAt && new Date(endsAt) <= new Date(startsAt));

  const save = () =>
    update.mutate(
      { data: { title: title.trim(), description, startsAt: fromLocalInput(startsAt), endsAt: fromLocalInput(endsAt), status, visibleWatermark } },
      { onSuccess: () => { refresh(); toast({ title: "Event saved" }); }, onError: (e) => toast({ title: "Could not save", description: errMsg(e), variant: "destructive" }) },
    );

  return (
    <div className="space-y-5">
      <div className="space-y-1.5">
        <Label htmlFor="title">Title</Label>
        <Input id="title" maxLength={100} value={title} onChange={(e) => setTitle(e.target.value)} data-testid="input-event-title" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="desc">Note for guests</Label>
        <Textarea id="desc" rows={3} maxLength={1000} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What they are about to see, in a sentence or two." data-testid="input-event-description" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="starts">Doors open</Label>
          <Input id="starts" type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} data-testid="input-event-starts" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="ends">Doors close</Label>
          <Input id="ends" type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} data-testid="input-event-ends" />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label>Status</Label>
        <div className="inline-flex rounded-md border border-border bg-muted p-1">
          {STATUSES.map((s) => (
            <button key={s} type="button" onClick={() => setStatus(s)} data-testid={`button-status-${s}`}
              className={cn("rounded px-4 py-1.5 text-sm capitalize transition-all", status === s ? "bg-card text-primary shadow-sm" : "text-muted-foreground hover:text-foreground")}>
              {s}
            </button>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">Draft and closed both block new playback. Open allows it within the window above, if set.</p>
      </div>
      <label className="flex items-start justify-between gap-4 rounded-md border border-border p-4">
        <span>
          <span className="block text-sm font-medium">Visible watermark</span>
          <span className="block text-xs text-muted-foreground">Overlay the guest's identity on their player. Deters casual sharing; does not stop recording.</span>
        </span>
        <Switch checked={visibleWatermark} onCheckedChange={setVW} data-testid="switch-visible-watermark" />
      </label>
      <div className="flex items-center gap-3">
        <Button onClick={save} disabled={!!bad || update.isPending} data-testid="button-save-event">
          <Save className="mr-1.5 h-4 w-4" />{update.isPending ? "Saving" : "Save event"}
        </Button>
        {bad && <span className="text-xs text-destructive">{!title.trim() ? "Title required." : "Doors must close after they open."}</span>}
      </div>
    </div>
  );
}

export default function AdminOverview() {
  const { data, isLoading, error, refetch } = useDashboard();
  if (error) return <ErrorState message={errMsg(error)} onRetry={() => refetch()} />;
  if (isLoading || !data)
    return <div className="space-y-4"><Skeleton className="h-10 w-72" /><div className="grid gap-4 md:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24" />)}</div><Skeleton className="h-96" /></div>;

  const { event, viewers, provider, trialCopyLimit, activity, watermarkStatus } = data;
  const prepared = viewers.filter((v) => v.videoId).length;
  const stats = [
    { k: "Guests", v: viewers.length, s: `${viewers.filter((v) => v.active).length} active` },
    { k: "Copies on provider", v: `${provider.videoCount}/${trialCopyLimit}`, s: `${Math.max(0, trialCopyLimit - provider.videoCount)} remaining in trial` },
    { k: "Assigned copies", v: prepared, s: `${viewers.length - prepared} guests without a copy` },
    { k: "Authorizations", v: viewers.reduce((a, v) => a + v.views, 0), s: "not confirmed views" },
  ];

  return (
    <>
      <PageHead kicker="Organizer booth" title={event.title} sub="Set the showing, then seat your guests." action={<Pill tone={event.status === "open" ? "wine" : "muted"} testId="status-event">{event.status}</Pill>} />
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
            <Link href="/admin/videos" className="mt-3 inline-flex items-center gap-1 text-sm text-primary" data-testid="link-manage-copies">Manage copies <ArrowUpRight className="h-3.5 w-3.5" /></Link>
          </Panel>
          <Panel kicker="Hidden watermark" title="Experimental">
            <p className="text-sm" data-testid="text-watermark-status">{watermarkStatus}</p>
            <p className="mt-2 text-xs text-muted-foreground">A spatial signal embedded during preprocessing. Not proven forensic protection.</p>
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
