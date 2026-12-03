import { useState } from "react";
import { useRequestScreenroomUpload, useExtractScreenroomWatermark, type ExtractionResult, type UploadInputContentType } from "@workspace/api-client-react";
import { FileVideo, Info } from "lucide-react";
import { PageHead } from "@/components/admin-shell";
import { Panel } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { errMsg, fileProblem, mb, putFile } from "@/lib/screen";
import { cn } from "@/lib/utils";

function Slot({ label, hint, file, onFile, id, disabled }: { label: string; hint: string; file: File | null; onFile: (f: File | null) => void; id: string; disabled: boolean }) {
  const p = fileProblem(file);
  return (
    <div>
      <label className={cn("flex cursor-pointer flex-col rounded-md border-2 border-dashed p-5 transition-colors", file ? "border-primary/50 bg-primary/5" : "border-border hover:border-primary/40")}>
        <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-primary">{label}</span>
        <span className="mt-3 flex items-center gap-2 text-sm font-medium"><FileVideo className="h-4 w-4" />{file ? file.name : "Choose file"}</span>
        <span className="mt-1 text-xs text-muted-foreground">{file ? mb(file.size) : hint}</span>
        <input type="file" accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov" className="sr-only" disabled={disabled} onChange={(e) => onFile(e.target.files?.[0] ?? null)} data-testid={`input-${id}`} />
      </label>
      {p && <p className="mt-1.5 text-xs text-destructive">{p}</p>}
    </div>
  );
}

export default function AdminWatermark() {
  const [ref, setRef] = useState<File | null>(null);
  const [cand, setCand] = useState<File | null>(null);
  const [step, setStep] = useState("");
  const [result, setResult] = useState<ExtractionResult | null>(null);
  const request = useRequestScreenroomUpload();
  const extract = useExtractScreenroomWatermark();
  const { toast } = useToast();
  const busy = !!step;
  const ready = ref && cand && !fileProblem(ref) && !fileProblem(cand) && !busy;

  const up = async (f: File) => {
    const t = await request.mutateAsync({ data: { name: f.name, size: f.size, contentType: f.type as UploadInputContentType } });
    await putFile(t.uploadURL, f);
    return t.id;
  };

  const run = async () => {
    if (!ref || !cand) return;
    setResult(null);
    try {
      setStep("Uploading original");
      const referenceUploadId = await up(ref);
      setStep("Uploading suspect sample");
      const candidateUploadId = await up(cand);
      setStep("Reading signal");
      setResult(await extract.mutateAsync({ data: { referenceUploadId, candidateUploadId } }));
    } catch (e) {
      toast({ title: "Comparison failed", description: errMsg(e), variant: "destructive" });
    } finally {
      setStep("");
    }
  };

  const pct = result ? Math.round(result.confidence * 1000) / 10 : 0;

  return (
    <>
      <PageHead kicker="Experimental" title="Watermark lab" sub="Compare the unmarked original against a suspect clip to read which guest's hidden mark it most resembles." />
      <div className="mb-6 flex gap-3 rounded-lg border border-border bg-muted/60 p-4 text-sm">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
        <p>Requires the exact original source and a candidate with the same frame alignment and resolution. Re-compression, cropping, scaling, or a camera or screen recording can destroy the signal and produce a wrong or empty match. Treat results as a lead, never as proof.</p>
      </div>
      <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        <Panel kicker="Inputs" title="Original and suspect">
          <div className="grid gap-4 sm:grid-cols-2">
            <Slot id="reference-file" label="A · Original" hint="The unmarked source you uploaded" file={ref} onFile={setRef} disabled={busy} />
            <Slot id="candidate-file" label="B · Suspect" hint="The clip found in the wild" file={cand} onFile={setCand} disabled={busy} />
          </div>
          <Button className="mt-5" disabled={!ready} onClick={run} data-testid="button-extract">{step || "Compare"}</Button>
        </Panel>
        <Panel kicker="Reading" title="Result">
          {!result ? (
            <div className="py-8 text-center text-sm text-muted-foreground">{busy ? <span className="animate-pulse">{step}</span> : "No comparison yet."}</div>
          ) : (
            <div data-testid="panel-result">
              <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">Closest guest</p>
              <p className="font-display text-3xl" data-testid="text-matched-viewer">{result.matchedViewerName ?? "No guest matched"}</p>
              <p className="mt-1 font-mono text-xs text-muted-foreground">Read ID {result.candidateId}</p>
              <div className="mt-5">
                <div className="flex justify-between text-xs"><span>Bit agreement</span><span className="font-mono" data-testid="text-confidence">{pct}%</span></div>
                <div className="mt-1.5 h-2 rounded-full bg-muted"><div className="h-2 rounded-full bg-foreground/70" style={{ width: `${pct}%` }} /></div>
                <p className="mt-2 text-xs text-muted-foreground">Share of embedded bits that agree with the closest ID. This is not a statistical confidence and 50% is what random noise looks like.</p>
              </div>
              {result.warning && <p className="mt-4 rounded-md border border-[hsl(38_50%_70%)] bg-accent/40 p-3 text-sm">{result.warning}</p>}
            </div>
          )}
        </Panel>
      </div>
    </>
  );
}
