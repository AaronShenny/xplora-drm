import { formatDistanceToNow, format } from "date-fns";

export const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

export function errMsg(e: unknown, fallback = "Something went wrong."): string {
  if (!e) return fallback;
  const anyE = e as { data?: { error?: string; message?: string }; message?: string };
  return anyE.data?.error || anyE.data?.message || anyE.message || fallback;
}

export function ago(iso: string | null | undefined) {
  if (!iso) return "never";
  try {
    return formatDistanceToNow(new Date(iso), { addSuffix: true });
  } catch {
    return iso;
  }
}

export function stamp(iso: string | null | undefined) {
  if (!iso) return "—";
  try {
    return format(new Date(iso), "d MMM yyyy, HH:mm");
  } catch {
    return iso;
  }
}

export function toLocalInput(iso: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

export function fromLocalInput(v: string) {
  return v ? new Date(v).toISOString() : null;
}

export const ACCEPTED = ["video/mp4", "video/webm", "video/quicktime"] as const;
export const MAX_BYTES = 104857600;

export function fileProblem(f: File | null): string | null {
  if (!f) return null;
  if (!ACCEPTED.includes(f.type as (typeof ACCEPTED)[number])) return "Only MP4, WebM or MOV files are accepted.";
  if (f.size > MAX_BYTES) return "File is larger than 100 MB.";
  if (f.size < 1) return "File is empty.";
  return null;
}

export function mb(n: number) {
  return `${(n / 1048576).toFixed(1)} MB`;
}

export async function putFile(url: string, file: File) {
  const res = await fetch(url, { method: "PUT", body: file, headers: { "Content-Type": file.type } });
  if (!res.ok) throw new Error(`Upload to storage failed (${res.status}).`);
}
