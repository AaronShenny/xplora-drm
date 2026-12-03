import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { PageHead } from "@/components/admin-shell";
import { Panel, Empty, ErrorState } from "@/components/brand";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useDashboard } from "@/lib/use-dashboard";
import { ago, errMsg, stamp } from "@/lib/screen";

export default function AdminActivity() {
  const { data, isLoading, error, refetch } = useDashboard();
  const [q, setQ] = useState("");
  const list = useMemo(() => (data?.activity ?? []).filter((a) => a.message.toLowerCase().includes(q.toLowerCase())), [data?.activity, q]);
  if (error) return <ErrorState message={errMsg(error)} onRetry={() => refetch()} />;
  return (
    <>
      <PageHead kicker="Audit" title="Activity" sub="Every grant, revoke, upload and playback authorization, newest first." />
      <Panel kicker={`${list.length} records`} title="Ledger" action={
        <div className="relative w-56"><Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" /><Input className="pl-8" placeholder="Filter" value={q} onChange={(e) => setQ(e.target.value)} data-testid="input-filter-activity" /></div>}>
        {isLoading ? <div className="space-y-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-9" />)}</div> :
          list.length === 0 ? <Empty title={q ? "No records match." : "The ledger is blank."} body={q ? "Try a different word." : "Actions taken by you and your guests will be recorded here."} /> : (
            <ol className="-my-2">
              {list.map((a) => (
                <li key={a.id} className="grid grid-cols-[1fr_auto] gap-4 border-b border-border/60 py-2.5 text-sm last:border-0" data-testid={`row-activity-${a.id}`}>
                  <span>{a.message}</span>
                  <span className="text-right font-mono text-[11px] text-muted-foreground" title={stamp(a.createdAt)}>{stamp(a.createdAt)}<span className="block">{ago(a.createdAt)}</span></span>
                </li>
              ))}
            </ol>
          )}
      </Panel>
    </>
  );
}
