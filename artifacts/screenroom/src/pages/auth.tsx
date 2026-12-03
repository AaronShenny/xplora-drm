import { type ReactNode } from "react";
import { SignIn, SignUp } from "@clerk/react";
import { Wordmark } from "@/components/brand";
import { basePath } from "@/lib/screen";

function Frame({ note, children }: { note: ReactNode; children: ReactNode }) {
  return (
    <div className="relative grid min-h-[100dvh] bg-sidebar md:grid-cols-[1fr_1.1fr]">
      <div className="beam pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_30%_0%,hsl(38_62%_72%/.16),transparent_55%)]" />
      <div className="relative hidden flex-col justify-between p-10 text-sidebar-foreground md:flex">
        <Wordmark light />
        <div className="max-w-sm">
          <p className="font-display text-4xl leading-tight">Your seat is held by name.</p>
          <div className="mt-4 text-sm leading-relaxed text-sidebar-foreground/70">{note}</div>
        </div>
        <div className="perf h-3 w-40 bg-[hsl(345_45%_22%)]" />
      </div>
      <div className="relative flex items-center justify-center px-4 py-10">{children}</div>
    </div>
  );
}

export function SignInPage() {
  return (
    <Frame note="Sign in with the same verified email address your host added to the guest list.">
      <SignIn routing="path" path={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`} />
    </Frame>
  );
}

export function SignUpPage() {
  return (
    <Frame note={<>Creating an account does not grant entry. It only proves who you are. Your seat opens when your <strong className="text-sidebar-primary">verified email</strong> matches one on the organizer's list.</>}>
      <SignUp routing="path" path={`${basePath}/sign-up`} signInUrl={`${basePath}/sign-in`} />
    </Frame>
  );
}
