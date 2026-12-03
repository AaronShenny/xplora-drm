/**
 * Experimental reference-assisted spatial watermark.
 * Not blind forensic watermarking. Requires time/frame alignment and an original.
 * No resilience guarantee for recordings, cropping, overlays, color changes or collusion.
 */
import { execFile } from "node:child_process";
import { promisify } from "node:util";
const exec = promisify(execFile);

export async function probeVideo(path: string) {
  const { stdout } = await exec("ffprobe", ["-v", "error", "-protocol_whitelist", "file,pipe", "-format_whitelist", "mov,matroska,webm", "-show_format", "-show_streams", "-of", "json", path], { timeout: 20000, maxBuffer: 1024 * 1024 });
  const data = JSON.parse(stdout);
  const stream = data.streams?.find((s: { codec_type: string }) => s.codec_type === "video");
  const duration = Number(data.format?.duration);
  if (!stream || !Number.isFinite(duration) || duration <= 0 || duration > 300 ||
    stream.width > 1920 || stream.height > 1080 || stream.width < 160 || stream.height < 90) {
    throw new Error("Use a valid sample up to five minutes, 1920×1080, with a minimum size of 160×90.");
  }
  return { duration, width: Number(stream.width), height: Number(stream.height) };
}
export function watermarkBits(id: string) {
  if (!/^[a-f0-9]{16}$/.test(id)) throw new Error("Invalid watermark identifier");
  return [...id].flatMap((c) => parseInt(c, 16).toString(2).padStart(4, "0").split("").map(Number));
}
export async function embedWatermark(input: string, output: string, id: string) {
  await probeVideo(input);
  const filters = watermarkBits(id).map((bit, i) =>
    `drawbox=x=iw*${i % 8}/8:y=ih*${Math.floor(i / 8)}/8:w=iw/8:h=ih/8:color=${bit ? "white" : "black"}@0.018:t=fill`);
  await exec("ffmpeg", [
    "-nostdin", "-y", "-v", "error", "-threads", "2", "-protocol_whitelist", "file,pipe", "-format_whitelist", "mov,matroska,webm", "-i", input,
    "-map", "0:v:0", "-map", "0:a:0?", "-vf", ["scale=720:1080:force_original_aspect_ratio=decrease:force_divisible_by=2", ...filters].join(","),
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "17", "-pix_fmt", "yuv420p",
    "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", "-map_metadata", "-1", output,
  ], { timeout: 240000, maxBuffer: 1024 * 1024 });
}
async function sampleMeans(path: string) {
  await probeVideo(path);
  const { stdout } = await exec("ffmpeg", [
    "-nostdin", "-v", "error", "-threads", "2", "-protocol_whitelist", "file,pipe", "-format_whitelist", "mov,matroska,webm", "-i", path,
    "-t", "12", "-vf", "fps=1,scale=64:64:flags=area,format=gray",
    "-an", "-f", "rawvideo", "-pix_fmt", "gray", "pipe:1",
  ], { encoding: "buffer", timeout: 30000, maxBuffer: 1024 * 1024 });
  const frames = Math.floor(stdout.length / 4096);
  if (frames < 2) throw new Error("Use at least two seconds of aligned sample footage.");
  const result = new Array<number>(64).fill(0);
  for (let frame = 0; frame < frames; frame++) {
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
      const i = Math.floor(y / 8) * 8 + Math.floor(x / 8);
      result[i]! += stdout[frame * 4096 + y * 64 + x]! / (frames * 64);
    }
  }
  return result;
}
export async function extractWatermark(reference: string, candidate: string) {
  const [ref, cmp] = await Promise.all([sampleMeans(reference), sampleMeans(candidate)]);
  const differences = ref.map((value, i) => cmp[i]! - value);
  const bits = differences.map((value) => value > 0 ? 1 : 0);
  let id = "";
  for (let i = 0; i < 64; i += 4) id += parseInt(bits.slice(i, i + 4).join(""), 2).toString(16);
  return { id, bits, meanSignal: differences.reduce((sum, value) => sum + Math.abs(value), 0) / 64 };
}
