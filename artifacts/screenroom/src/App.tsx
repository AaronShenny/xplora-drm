import { useEffect, useRef, type ReactNode } from "react";
import { ClerkProvider, Show, useClerk } from "@clerk/react";
import { publishableKeyFromHost } from "@clerk/react/internal";
import { shadcn } from "@clerk/themes";
import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { Route, Switch, Redirect, useLocation, Router as WouterRouter } from "wouter";
import { useGetScreenroomIdentity, getGetScreenroomIdentityQueryKey } from "@workspace/api-client-react";
import { ErrorBoundary } from "@/components/error-boundary";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Skeleton } from "@/components/ui/skeleton";
import { AdminGate } from "@/components/admin-shell";
import NotFound from "@/pages/not-found";
import Landing from "@/pages/landing";
import { SignInPage, SignUpPage } from "@/pages/auth";
import AdminOverview from "@/pages/admin-overview";
import AdminViewers from "@/pages/admin-viewers";
import AdminVideos from "@/pages/admin-videos";
import AdminWatermark from "@/pages/admin-watermark";
import AdminActivity from "@/pages/admin-activity";
import ViewPage from "@/pages/view";

const queryClient = new QueryClient();

const clerkPubKey = publishableKeyFromHost(
  window.location.hostname,
  import.meta.env.VITE_CLERK_PUBLISHABLE_KEY,
);

const clerkProxyUrl = import.meta.env.VITE_CLERK_PROXY_URL;

const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

function stripBase(path: string): string {
  return basePath && path.startsWith(basePath)
    ? path.slice(basePath.length) || "/"
    : path;
}

if (!clerkPubKey) {
  throw new Error("Missing VITE_CLERK_PUBLISHABLE_KEY in .env file");
}

const clerkAppearance = {
  theme: shadcn,
  cssLayerName: "clerk",
  options: {
    logoPlacement: "inside" as const,
    logoLinkUrl: basePath || "/",
    logoImageUrl: `${window.location.origin}${basePath}/logo.svg`,
  },
  variables: {
    colorPrimary: "hsl(347 64% 26%)",
    colorForeground: "hsl(345 30% 12%)",
    colorMutedForeground: "hsl(340 10% 38%)",
    colorDanger: "hsl(4 70% 44%)",
    colorBackground: "hsl(40 40% 98%)",
    colorInput: "hsl(38 33% 95%)",
    colorInputForeground: "hsl(345 30% 12%)",
    colorNeutral: "hsl(345 30% 12%)",
    fontFamily: "'Instrument Sans', sans-serif",
    borderRadius: "0.375rem",
  },
  elements: {
    rootBox: "w-full flex justify-center",
    cardBox: "bg-[hsl(40_40%_98%)] rounded-xl w-[420px] max-w-full overflow-hidden shadow-[0_30px_80px_-30px_rgba(0,0,0,.7)] border border-[hsl(38_62%_72%/.4)]",
    card: "!shadow-none !border-0 !bg-transparent !rounded-none",
    footer: "!shadow-none !border-0 !bg-transparent !rounded-none",
    headerTitle: "font-['Fraunces'] text-2xl text-[hsl(345_30%_12%)]",
    headerSubtitle: "text-[hsl(340_10%_38%)]",
    socialButtonsBlockButtonText: "text-[hsl(345_30%_12%)]",
    formFieldLabel: "text-[hsl(345_30%_16%)] font-medium",
    footerActionLink: "text-[hsl(347_64%_30%)] font-semibold",
    footerActionText: "text-[hsl(340_10%_38%)]",
    dividerText: "text-[hsl(340_10%_42%)]",
    identityPreviewEditButton: "text-[hsl(347_64%_30%)]",
    formFieldSuccessText: "text-[hsl(150_40%_28%)]",
    alertText: "text-[hsl(345_30%_12%)]",
    logoBox: "justify-center h-12",
    logoImage: "h-12 w-12",
    socialButtonsBlockButton: "border-[hsl(32_22%_80%)] bg-[hsl(38_33%_95%)]",
    formButtonPrimary: "bg-[hsl(347_64%_26%)] text-[hsl(38_50%_95%)] shadow-none",
    formFieldInput: "border-[hsl(32_20%_78%)] bg-[hsl(38_33%_95%)]",
    footerAction: "bg-transparent",
    dividerLine: "bg-[hsl(32_22%_84%)]",
    alert: "border-[hsl(4_70%_44%/.3)] bg-[hsl(4_70%_44%/.06)]",
    otpCodeFieldInput: "border-[hsl(32_20%_78%)] text-[hsl(345_30%_12%)]",
    formFieldRow: "gap-2",
    main: "gap-5",
  },
};

function Loading() {
  return (
    <div className="grid min-h-[100dvh] place-items-center bg-sidebar">
      <div className="w-56 space-y-3"><Skeleton className="h-5 w-1/2 bg-sidebar-accent" /><Skeleton className="h-3 bg-sidebar-accent" /></div>
    </div>
  );
}

function RoleRedirect() {
  const { data, isLoading, error } = useGetScreenroomIdentity({ query: { queryKey: getGetScreenroomIdentityQueryKey() } });
  if (isLoading) return <Loading />;
  if (error || !data) return <Redirect to="/view" />;
  return <Redirect to={data.role === "admin" ? "/admin" : "/view"} />;
}

function HomeRedirect() {
  return (
    <>
      <Show when="signed-in"><RoleRedirect /></Show>
      <Show when="signed-out"><Landing /></Show>
    </>
  );
}

function ClerkQueryClientCacheInvalidator() {
  const { addListener } = useClerk();
  const queryClient = useQueryClient();
  const prevUserIdRef = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    const unsubscribe = addListener(({ user }) => {
      const userId = user?.id ?? null;
      if (
        prevUserIdRef.current !== undefined &&
        prevUserIdRef.current !== userId
      ) {
        queryClient.clear();
      }
      prevUserIdRef.current = userId;
    });
    return unsubscribe;
  }, [addListener, queryClient]);

  return null;
}

function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>;
}

const admin = (C: () => ReactNode) => () => <AdminGate><C /></AdminGate>;
const AOverview = admin(AdminOverview);
const AViewers = admin(AdminViewers);
const AVideos = admin(AdminVideos);
const AWatermark = admin(AdminWatermark);
const AActivity = admin(AdminActivity);

function ClerkProviderWithRoutes() {
  const [, setLocation] = useLocation();

  return (
    <ClerkProvider
      publishableKey={clerkPubKey}
      proxyUrl={clerkProxyUrl}
      appearance={clerkAppearance}
      signInUrl={`${basePath}/sign-in`}
      signUpUrl={`${basePath}/sign-up`}
      localization={{
        signIn: { start: { title: "Take your seat", subtitle: "Sign in with the email your host listed" } },
        signUp: { start: { title: "Create your account", subtitle: "An account proves who you are. Your host's list decides entry." } },
      }}
      routerPush={(to) => setLocation(stripBase(to))}
      routerReplace={(to) => setLocation(stripBase(to), { replace: true })}
    >
      <QueryClientProvider client={queryClient}>
        <ClerkQueryClientCacheInvalidator />
        <TooltipProvider>
          <RoutedErrorBoundary>
            <Switch>
              <Route path="/" component={HomeRedirect} />
              <Route path="/sign-in/*?" component={SignInPage} />
              <Route path="/sign-up/*?" component={SignUpPage} />
              <Route path="/admin" component={AOverview} />
              <Route path="/admin/viewers" component={AViewers} />
              <Route path="/admin/videos" component={AVideos} />
              <Route path="/admin/watermark" component={AWatermark} />
              <Route path="/admin/activity" component={AActivity} />
              <Route path="/view" component={ViewPage} />
              <Route component={NotFound} />
            </Switch>
          </RoutedErrorBoundary>
          <Toaster />
        </TooltipProvider>
      </QueryClientProvider>
    </ClerkProvider>
  );
}

function App() {
  return (
    <WouterRouter base={basePath}>
      <ClerkProviderWithRoutes />
    </WouterRouter>
  );
}

export default App;
