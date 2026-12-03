import { type ReactNode } from "react";
import { SignIn, SignUp } from "@clerk/react";
import { basePath } from "@/lib/screen";

function Frame({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-white px-4 py-10">
      {children}
    </div>
  );
}

export function HomeSignIn() {
  return (
    <Frame>
      <SignIn routing="hash" signUpUrl={`${basePath}/sign-up`} />
    </Frame>
  );
}

export function SignInPage() {
  return (
    <Frame>
      <SignIn routing="path" path={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`} />
    </Frame>
  );
}

export function SignUpPage() {
  return (
    <Frame>
      <SignUp routing="path" path={`${basePath}/sign-up`} signInUrl={`${basePath}/sign-in`} />
    </Frame>
  );
}
