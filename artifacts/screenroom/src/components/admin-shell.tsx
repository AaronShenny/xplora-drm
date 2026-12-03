import { type ReactNode } from "react";
import { Link, useLocation, Redirect } from "wouter";
import { useClerk, Show } from "@clerk/react";
import { useGetScreenroomIdentity, getGetScreenroomIdentityQueryKey } from "@workspace/api-client-react";
import { LayoutDashboard, Users, Film, ScanSearch, ScrollText, LogOut, Lock } from "lucide-react";
import { Wordmark } from "@/components/brand";
import { Skeleton } from "@/components/ui/skeleton";
import { basePath, errMsg } from "@/lib/screen";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard },
  { href: "/admin/viewers", label: "Viewers", icon: Users },
  { href: "/admin/videos", label: "Copies", icon: Film },
  { href: "/admin/watermark", label: "Watermark lab", icon: ScanSearch },
  { href: "/admin/activity", label: "Activity", icon: ScrollText },
];

export function SignOutButton({ className }: { className?: string }) {
  const { signOut } = useClerk();
  return (
    <button type="button" data-testid="button-sign-out" className={cn("inline-flex items-center gap-2 text-sm", className)} onClick={() => signOut({ redirectUrl: basePath || "/" })}>
      <LogOut className="h-4 w-4" /> Sign out
    </button>
  );
}

function AdminGateInner({ children }: { children: ReactNode }) {
  const { data, isLoading, error, refetch } = useGetScreenroomIdentity({ query: { queryKey: getGetScreenroomIdentityQueryKey() } });
  if (isLoading)
    return (
      <div className="min-h-[100dvh] grid place-items-center">
        <div className="w-64 space-y-3"><Skeleton className="h-6 w-1/2" /><Skeleton className="h-4" /><Skeleton className="h-4 w-3/4" /></div>
      </div>
    );
  if (error || !data)
    return (
      <div className="min-h-[100dvh] grid place-items-center px-6 text-center">
        <div>
          <p className="font-display text-2xl">Could not confirm who you are.</p>
          <p className="mt-2 text-sm text-muted-foreground">{errMsg(error)}</p>
          <button className="mt-4 text-primary underline" onClick={() => refetch()} data-testid="button-retry-identity">Try again</button>
        </div>
      </div>
    );
  if (data.role !== "admin")
    return (
      <div className="min-h-[100dvh] grid place-items-center px-6 text-center">
        <div className="max-w-md">
          <Lock className="mx-auto h-8 w-8 text-primary" />
          <p className="mt-4 font-display text-3xl">The booth is staff only.</p>
          <p className="mt-2 text-sm text-muted-foreground">This account is not the event organizer. If you were invited to watch, your seat is in the screening lobby.</p>
          <div className="mt-6 flex justify-center gap-4">
            <Link href="/view" className="rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground" data-testid="link-view">Go to the lobby</Link>
            <SignOutButton className="text-muted-foreground" />
          </div>
        </div>
      </div>
    );
  return <Shell name={data.name}>{children}</Shell>;
}

export function AdminGate({ children }: { children: ReactNode }) {
  return (
    <>
      <Show when="signed-in"><AdminGateInner>{children}</AdminGateInner></Show>
      <Show when="signed-out"><Redirect to="/sign-in" /></Show>
    </>
  );
}

function Shell({ name, children }: { name: string; children: ReactNode }) {
  const [loc] = useLocation();
  return (
    <div className="min-h-[100dvh] md:grid md:grid-cols-[232px_1fr]">
      <aside className="relative flex flex-col bg-sidebar text-sidebar-foreground md:sticky md:top-0 md:h-[100dvh]">
        <div className="px-5 pb-4 pt-5"><Wordmark light href="/admin" /></div>
        <div className="perf mx-5 h-2 bg-[hsl(345_45%_20%)]" />
        <nav className="flex gap-1 overflow-x-auto px-3 py-4 md:flex-col">
          {NAV.map(({ href, label, icon: Icon }) => {
            const active = loc === href;
            return (
              <Link key={href} href={href} data-testid={`link-nav-${label.toLowerCase().replace(/ /g, "-")}`}
                className={cn("group flex shrink-0 items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors",
                  active ? "bg-sidebar-accent text-sidebar-primary" : "text-sidebar-foreground/70 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground")}>
                <Icon className="h-4 w-4" />
                {label}
                {active && <span className="ml-auto hidden h-1.5 w-1.5 rounded-full bg-sidebar-primary md:block" />}
              </Link>
            );
          })}
        </nav>
        <div className="mt-auto hidden border-t border-sidebar-border px-5 py-4 md:block">
          <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-sidebar-foreground/50">Organizer</p>
          <p className="truncate text-sm" data-testid="text-admin-name">{name}</p>
          <SignOutButton className="mt-3 text-sidebar-foreground/60 hover:text-sidebar-foreground" />
        </div>
      </aside>
      <main className="min-w-0 px-5 py-6 md:px-10 md:py-9">{children}</main>
    </div>
  );
}

export function PageHead({ kicker, title, sub, action }: { kicker: string; title: string; sub?: string; action?: ReactNode }) {
  return (
    <div className="rise mb-7 flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-primary">{kicker}</p>
        <h1 className="mt-1 font-display text-3xl md:text-4xl">{title}</h1>
        {sub && <p className="mt-2 max-w-2xl text-sm text-muted-foreground">{sub}</p>}
      </div>
      {action}
    </div>
  );
}
