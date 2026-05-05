/** LiveKit xona ichida publishData orqali yuboriladigan xabarlar (JSON) */
export type LiveRoomDataMsg =
  | { t: "policy"; open: boolean }
  | { t: "need_policy" }
  | { t: "hand"; raised: boolean; identity: string; name?: string }
  | { t: "approve"; identity: string };

const enc = new TextEncoder();
const dec = new TextDecoder();

export function encodeLiveMsg(msg: LiveRoomDataMsg): Uint8Array {
  return enc.encode(JSON.stringify(msg));
}

export function decodeLiveMsg(raw: Uint8Array): LiveRoomDataMsg | null {
  try {
    const o = JSON.parse(dec.decode(raw)) as LiveRoomDataMsg;
    if (!o || typeof o !== "object" || !("t" in o)) return null;
    return o;
  } catch {
    return null;
  }
}

export function parseLocalRole(metadata: string | undefined): "seller" | "viewer" {
  if (!metadata) return "viewer";
  try {
    const j = JSON.parse(metadata) as { role?: string };
    if (j.role === "seller") return "seller";
  } catch {
    /* ignore */
  }
  return "viewer";
}

/** Oddiy Web Audio — tashqi fayl kerak emas */
export function playLiveSound(kind: "raise" | "approve" | "mic" | "leave" | "deny") {
  if (typeof window === "undefined") return;
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.connect(g);
    g.connect(ctx.destination);

    const curves: Record<
      "raise" | "approve" | "mic" | "leave" | "deny",
      { f: number; d: number; type: OscillatorType }
    > = {
      raise: { f: 660, d: 0.12, type: "sine" },
      approve: { f: 880, d: 0.18, type: "triangle" },
      mic: { f: 520, d: 0.08, type: "square" },
      leave: { f: 180, d: 0.22, type: "sine" },
      deny: { f: 220, d: 0.1, type: "sawtooth" },
    };
    const c = curves[kind];
    osc.type = c.type;
    osc.frequency.setValueAtTime(c.f, ctx.currentTime);
    if (kind === "approve") {
      osc.frequency.exponentialRampToValueAtTime(1320, ctx.currentTime + 0.08);
    }
    g.gain.setValueAtTime(0.0001, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.12, ctx.currentTime + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + c.d);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + c.d + 0.02);
    setTimeout(() => ctx.close().catch(() => {}), 400);
  } catch {
    /* brauzer ovozni bloklagan bo‘lishi mumkin */
  }
}
