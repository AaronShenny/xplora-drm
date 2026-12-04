import { useEffect, useState } from "react";
import { useRequestScreenroomUpload, useVerifyScreenroomScreenshot, type UploadInputContentType, type VerificationResult } from "@workspace/api-client-react";
import { ImagePlus, AlertTriangle, X, Search } from "lucide-react";
import { PageHead } from "@/components/admin-shell";
import { Panel, Pill, Empty } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { errMsg, mb, putFile } from "@/lib/screen";
import { cn } from "@/lib/utils";

const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"];
const MAX_IMAGE = 10 * 1024 * 1024;
const HEX_RE = /^[a-f0-9]{16}$/;

const LABELS: Record<VerificationResult["status"], string> = {
  matched: "Visible ID matched",
  multiple: "Multiple IDs matched",
  no_match: "No registered ID matched",
  no_id: "No readable ID found",
};

function imageProblem(f: File | null): string | null {
  if (!f) return null;
  if (!IMAGE_TYPES.includes(f.type)) return "Use a PNG, JPEG or WebP image.";
  if (f.size > MAX_IMAGE) return "Images must be 10 MB or smaller.";
  if (f.size < 1) return "This file is empty.";
  return null;
}

export default function AdminVerification() {
  const request = useRequestScreenroomUpload();
  const verify = useVerifyScreenroomScreenshot();
  const { toast } = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [phase, setPhase] = useState<"idle" | "ticket" | "upload" | "verify">("idle");
  const [manual, setManual] = useState("");
  const [result, setResult] = useState<VerificationResult | null>(null);
  const [source, setSource] = useState<"image" | "manual" | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!file) { setPreview(null); return; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const problem = imageProblem(file);
  const busy = phase !== "idle" || verify.isPending;
  const id = manual.trim().toLowerCase();
  const idOk = HEX_RE.test(id);

  const runImage = async () => {
    if (!file || problem) return;
    setError(null); setResult(null); setSource("image");
    try {
      setPhase("ticket");
      const ticket = await request.mutateAsync({ data: { name: file.name, size: file.size, contentType: file.type as UploadInputContentType } });
      setPhase("upload");
      await putFile(ticket.uploadURL, file);
      setPhase("verify");
      const r = await verify.mutateAsync({ data: { uploadId: ticket.id } });
      setResult(r);
    } catch (e) {
      const m = errMsg(e);
      setError(m);
      toast({ title: "Check failed", description: m, variant: "destructive" });
    } finally {
      setPhase("idle");
    }
  };

  const runManual = () => {
    if (!idOk || busy) return;
    setError(null); setResult(null); setSource("manual");
    verify.mutate({ data: { watermarkId: id } }, {
      onSuccess: (r) => setResult(r),
      onError: (e) => { const m = errMsg(e); setError(m); toast({ title: "Lookup failed", description: m, variant: "destructive" }); },
    });
  };

  const clear = () => { setFile(null); setResult(null); setError(null); setSource(null); };

  return (
    <>
      <PageHead kicker="Verification" title="Check a screenshot" sub="Match a visible viewer ID in a leaked screenshot to a registered guest. This shows whose ID is on the image, not who pressed screenshot." />

      <div className="mb-6 flex gap-3 rounded-md border border-[hsl(38_50%_70%)] bg-accent/40 p-4 text-sm">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-accent-foreground" />
        <p>Images are read on the app server with local text recognition; nothing is sent to outside AI services. Files are kept private and deletion is attempted right after processing. A screenshot without a readable ID cannot identify anyone, and a visible ID can be cropped, edited or copied.</p>
      </div>

      <div className="mb-6 grid gap-6 lg:grid-cols-2">
        <Panel kicker="Option 1" title="Upload a screenshot"
          action={file ? <Button variant="ghost" size="sm" disabled={busy} onClick={clear} data-testid="button-clear-image"><X className="mr-1 h-3.5 w-3.5" />Clear</Button> : undefined}>
          {preview ? (
            <div className="overflow-hidden rounded-md border bg-muted">
              <img src={preview} alt="Screenshot preview" className="max-h-72 w-full object-contain" data-testid="img-preview" />
            </div>
          ) : null}
          <label className={cn("mt-3 flex cursor-pointer flex-col items-center justify-center rounded-md border-2 border-dashed px-6 py-6 text-center transition-colors first:mt-0", file ? "border-primary/50 bg-primary/5" : "border-border hover:border-primary/40", busy && "pointer-events-none opacity-60")}>
            <ImagePlus className="h-6 w-6 text-primary" />
            <span className="mt-2 text-sm font-medium" data-testid="text-file-name">{file ? file.name : "Choose an image"}</span>
            <span className="text-xs text-muted-foreground">{file ? mb(file.size) : "PNG, JPEG or WebP, up to 10 MB"}</span>
            <input type="file" accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp" className="sr-only" disabled={busy}
              onChange={(e) => { setFile(e.target.files?.[0] ?? null); setResult(null); setError(null); e.target.value = ""; }} data-testid="input-screenshot-file" />
          </label>
          {problem && <p className="mt-2 text-xs text-destructive" data-testid="text-file-problem">{problem}</p>}
          <Button className="mt-4" disabled={!file || !!problem || busy} onClick={runImage} data-testid="button-check-screenshot">
            {phase === "ticket" ? "Requesting upload" : phase === "upload" ? "Uploading privately" : phase === "verify" ? "Reading ID" : "Check screenshot"}
          </Button>
        </Panel>

        <Panel kicker="Option 2" title="Enter a readable ID">
          <form onSubmit={(e) => { e.preventDefault(); runManual(); }}>
            <p className="mb-3 text-sm text-muted-foreground">If text recognition misses it, type the 16-character ID you can read on the image.</p>
            <Input value={manual} maxLength={32} onChange={(e) => setManual(e.target.value)} placeholder="e.g. 3f9a0c71b2d4e865" className="font-mono" autoComplete="off" spellCheck={false} data-testid="input-watermark-id" />
            {manual && !idOk && <p className="mt-2 text-xs text-destructive">Exactly 16 characters, 0-9 and a-f.</p>}
            <Button type="submit" variant="outline" className="mt-4" disabled={!idOk || busy} data-testid="button-lookup-id">
              <Search className="mr-1 h-3.5 w-3.5" />{verify.isPending && source === "manual" ? "Looking up" : "Look up ID"}
            </Button>
          </form>
        </Panel>
      </div>

      <Panel kicker="Result" title={result ? LABELS[result.status] : "No check yet"}>
        {busy ? (
          <div className="space-y-3" data-testid="status-checking"><Skeleton className="h-5 w-1/3" /><Skeleton className="h-4" /><Skeleton className="h-4 w-2/3" /></div>
        ) : error ? (
          <div className="rounded-md border border-destructive/30 bg-destructive/5 p-4 text-sm" data-testid="text-error">
            <p className="font-medium text-destructive">Could not complete the check.</p>
            <p className="mt-1 text-muted-foreground">{error}</p>
            <Button size="sm" variant="outline" className="mt-3" onClick={source === "manual" ? runManual : runImage} disabled={source === "image" ? !file || !!problem : !idOk} data-testid="button-retry">Try again</Button>
          </div>
        ) : !result ? (
          <Empty title="Nothing checked." body="Upload a screenshot or enter a visible ID to compare it with registered viewers." />
        ) : (
          <ResultView r={result} />
        )}
      </Panel>
    </>
  );
}

function ResultView({ r }: { r: VerificationResult }) {
  const tone = r.status === "matched" ? "wine" : r.status === "multiple" ? "brass" : "muted";
  return (
    <div className="space-y-4">
      <Pill tone={tone} testId="status-verification">{LABELS[r.status]}</Pill>
      {r.warning && (
        <div className="flex gap-3 rounded-md border border-[hsl(38_50%_70%)] bg-accent/50 p-4 text-sm font-medium" data-testid="text-warning">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-accent-foreground" /><p>{r.warning}</p>
        </div>
      )}
      {r.matches.length > 0 && (
        <ul className="divide-y divide-border rounded-md border">
          {r.matches.map((m) => (
            <li key={m.watermarkId} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3" data-testid={`row-match-${m.watermarkId}`}>
              <div>
                <p className="font-medium" data-testid={`text-match-name-${m.watermarkId}`}>{m.viewerName}</p>
                <code className="font-mono text-xs text-muted-foreground">{m.watermarkId}</code>
              </div>
              <Pill tone={m.active ? "ink" : "muted"} testId={`status-match-active-${m.watermarkId}`}>{m.active ? "Active" : "Inactive"}</Pill>
            </li>
          ))}
        </ul>
      )}
      {r.status === "no_match" && <p className="text-sm text-muted-foreground">An ID was read, but it does not belong to any registered viewer. It may be misread, altered or invented.</p>}
      {r.status === "no_id" && <p className="text-sm text-muted-foreground">No readable viewer ID was found. Without one, this screenshot cannot identify anyone. If you can read an ID yourself, enter it in Option 2.</p>}
      {r.detectedIds.length > 0 && (
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">IDs read</p>
          <div className="mt-1 flex flex-wrap gap-2">
            {r.detectedIds.map((d) => <code key={d} className="rounded bg-muted px-2 py-0.5 font-mono text-xs" data-testid={`text-detected-${d}`}>{d}</code>)}
          </div>
        </div>
      )}
    </div>
  );
}
