import { useState } from "react";
import { useCreateScreenroomViewer, useUpdateScreenroomViewer, useDeleteScreenroomViewer, type Viewer } from "@workspace/api-client-react";
import { Plus, Link2, Trash2, Check } from "lucide-react";
import { PageHead } from "@/components/admin-shell";
import { Panel, Pill, Empty, ErrorState } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { useDashboard, useRefreshDashboard } from "@/lib/use-dashboard";
import { ago, basePath, errMsg } from "@/lib/screen";

const MAX_VIEWERS = 10;

function AddViewer({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const create = useCreateScreenroomViewer();
  const refresh = useRefreshDashboard();
  const { toast } = useToast();
  const valid = name.trim() && /^\S+@\S+\.\S+$/.test(email.trim());
  const submit = () =>
    create.mutate({ data: { name: name.trim(), email: email.trim().toLowerCase() } }, {
      onSuccess: (v) => { refresh(); toast({ title: `${v.name} added to the list` }); setName(""); setEmail(""); onOpenChange(false); },
      onError: (e) => toast({ title: "Could not add guest", description: errMsg(e), variant: "destructive" }),
    });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">Add a guest</DialogTitle>
          <DialogDescription>They will sign up or sign in with this exact email, verify it, and land in the lobby. Nothing is emailed automatically.</DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (valid) submit(); }}>
          <div className="space-y-1.5"><Label htmlFor="vn">Name</Label><Input id="vn" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} data-testid="input-viewer-name" /></div>
          <div className="space-y-1.5"><Label htmlFor="ve">Email</Label><Input id="ve" type="email" value={email} onChange={(e) => setEmail(e.target.value)} data-testid="input-viewer-email" /></div>
          <DialogFooter><Button type="submit" disabled={!valid || create.isPending} data-testid="button-submit-viewer">{create.isPending ? "Adding" : "Add to list"}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Row({ v, onDelete }: { v: Viewer; onDelete: () => void }) {
  const update = useUpdateScreenroomViewer();
  const refresh = useRefreshDashboard();
  const { toast } = useToast();
  return (
    <tr className="border-b border-border/70 last:border-0 hover:bg-muted/40" data-testid={`row-viewer-${v.id}`}>
      <td className="py-3 pl-5 pr-3">
        <p className="font-medium">{v.name}</p>
        <p className="text-xs text-muted-foreground">{v.email}</p>
      </td>
      <td className="px-3 font-mono text-xs text-muted-foreground">{v.watermarkId}</td>
      <td className="px-3">{v.videoId ? <Pill tone="wine">{v.videoStatus}</Pill> : <Pill>no copy</Pill>}</td>
      <td className="px-3 text-sm">{v.views}<span className="block text-xs text-muted-foreground">{ago(v.lastViewedAt)}</span></td>
      <td className="px-3">
        <Switch checked={v.active} disabled={update.isPending} data-testid={`switch-active-${v.id}`}
          onCheckedChange={(active) => update.mutate({ id: v.id, data: { active } }, {
            onSuccess: () => { refresh(); toast({ title: active ? `${v.name} can authorize playback` : `${v.name} paused`, description: active ? undefined : "New sessions are blocked. A session already playing may continue briefly." }); },
            onError: (e) => toast({ title: "Could not update", description: errMsg(e), variant: "destructive" }),
          })} />
      </td>
      <td className="pr-5 text-right">
        <Button variant="ghost" size="icon" onClick={onDelete} data-testid={`button-delete-${v.id}`} aria-label="Remove guest"><Trash2 className="h-4 w-4 text-destructive" /></Button>
      </td>
    </tr>
  );
}

export default function AdminViewers() {
  const { data, isLoading, error, refetch } = useDashboard();
  const [adding, setAdding] = useState(false);
  const [target, setTarget] = useState<Viewer | null>(null);
  const [copied, setCopied] = useState(false);
  const del = useDeleteScreenroomViewer();
  const refresh = useRefreshDashboard();
  const { toast } = useToast();
  const link = `${window.location.origin}${basePath}/view`;

  if (error) return <ErrorState message={errMsg(error)} onRetry={() => refetch()} />;
  const viewers = data?.viewers ?? [];
  const full = viewers.length >= MAX_VIEWERS;

  return (
    <>
      <PageHead kicker="Guest list" title="Viewers" sub="Each guest uses the same lobby link with their own account. Access matches on verified email."
        action={<Button onClick={() => setAdding(true)} disabled={full || isLoading} data-testid="button-add-viewer"><Plus className="mr-1 h-4 w-4" />Add guest</Button>} />
      <div className="mb-6 flex flex-wrap items-center gap-3 rounded-lg border border-card-border bg-card px-5 py-3">
        <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">Lobby link</span>
        <code className="min-w-0 flex-1 truncate font-mono text-sm" data-testid="text-lobby-link">{link}</code>
        <Button variant="outline" size="sm" data-testid="button-copy-link" onClick={() => navigator.clipboard.writeText(link).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1600); })}>
          {copied ? <Check className="mr-1 h-3.5 w-3.5" /> : <Link2 className="mr-1 h-3.5 w-3.5" />}{copied ? "Copied" : "Copy link"}
        </Button>
        <span className="w-full text-xs text-muted-foreground">Send it yourself, by whatever channel you trust. Screenroom does not deliver invitations.</span>
      </div>
      <Panel kicker={`${viewers.length} of ${MAX_VIEWERS} seats`} title="On the list">
        {isLoading ? <div className="space-y-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-12" />)}</div> :
          viewers.length === 0 ? <Empty title="An empty house." body="Add the first guest by name and email. They will need to create an account with that same address." action={<Button onClick={() => setAdding(true)} data-testid="button-add-first-viewer">Add guest</Button>} /> : (
            <div className="-m-5 overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead><tr className="border-b border-border font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
                  <th className="py-2.5 pl-5 pr-3 font-normal">Guest</th><th className="px-3 font-normal">Mark ID</th><th className="px-3 font-normal">Copy</th><th className="px-3 font-normal">Authorizations</th><th className="px-3 font-normal">Access</th><th className="pr-5" />
                </tr></thead>
                <tbody>{viewers.map((v) => <Row key={v.id} v={v} onDelete={() => setTarget(v)} />)}</tbody>
              </table>
            </div>
          )}
      </Panel>
      <AddViewer open={adding} onOpenChange={setAdding} />
      <AlertDialog open={!!target} onOpenChange={(o) => !o && setTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display text-2xl">Remove {target?.name}?</AlertDialogTitle>
            <AlertDialogDescription>Their access is removed and new playback authorization is blocked. Their prepared video stays on the provider and still counts toward the trial limit. Their name-to-watermark mapping is retained for later sample comparisons. A session already playing may not stop instantly.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="button-cancel-delete">Keep</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-destructive-foreground" data-testid="button-confirm-delete"
              onClick={() => target && del.mutate({ id: target.id }, {
                onSuccess: () => { refresh(); toast({ title: "Guest removed" }); setTarget(null); },
                onError: (e) => toast({ title: "Could not remove", description: errMsg(e), variant: "destructive" }),
              })}>Remove access</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
