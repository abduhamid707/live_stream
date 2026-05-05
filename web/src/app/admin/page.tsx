"use client";

import { useState } from "react";
import { LiveKitRoom, RoomAudioRenderer } from "@livekit/components-react";
import "@livekit/components-styles";
import ShowroomBroadcaster from "@/components/ShowroomBroadcaster";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "https://livechat.logistic.org.uz/api";
const LK_URL = process.env.NEXT_PUBLIC_LIVEKIT_URL || "wss://shopla-hs1ye27s.livekit.cloud";

export default function AdminPage() {
  const [title, setTitle] = useState("");
  const [token, setToken] = useState("");
  const [stream, setStream] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState<"setup" | "live">("setup");

  const goLive = async () => {
    if (!title.trim()) {
      alert("Efir sarlavhasini kiriting");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/live/start`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title }),
      });
      const data = await res.json();
      if (data.token) {
        setToken(data.token);
        setStream(data.stream);
        setStep("live");
      } else {
        alert("Efirni boshlashda xatolik: " + JSON.stringify(data));
      }
    } catch (e: any) {
      alert("Server xatosi: " + e.message);
    } finally {
      setLoading(false);
    }
  };

  const endLive = () => {
    setToken("");
    setStream(null);
    setStep("setup");
  };

  if (step === "live" && token) {
    return (
      <LiveKitRoom
        video={true}
        audio={true}
        token={token}
        serverUrl={LK_URL}
        data-lk-theme="default"
        className="fixed inset-0 w-full h-full"
        onDisconnected={endLive}
      >
        <ShowroomBroadcaster stream={stream} onEnd={endLive} />
        <RoomAudioRenderer />
      </LiveKitRoom>
    );
  }

  return (
    <div className="min-h-screen bg-black text-white flex flex-col items-center justify-center p-6">
      {/* Background */}
      <div className="fixed inset-0 z-0">
        <div className="absolute inset-0 bg-gradient-to-br from-pink-900/20 via-black to-purple-900/20" />
        <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-pink-500/10 rounded-full blur-[120px]" />
        <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-purple-500/10 rounded-full blur-[120px]" />
      </div>

      <div className="relative z-10 w-full max-w-sm">
        {/* Logo */}
        <div className="flex flex-col items-center mb-10">
          <div className="w-20 h-20 rounded-3xl bg-gradient-to-br from-pink-500 to-red-600 flex items-center justify-center shadow-2xl shadow-pink-500/30 mb-4">
            <svg viewBox="0 0 24 24" fill="white" className="w-10 h-10"><path d="M17 10.5V7a1 1 0 00-1-1H4a1 1 0 00-1 1v10a1 1 0 001 1h12a1 1 0 001-1v-3.5l4 4v-11l-4 4z"/></svg>
          </div>
          <h1 className="text-3xl font-black tracking-tight">Live Studio</h1>
          <p className="text-white/40 text-sm mt-1">Jonli efirni boshlang</p>
        </div>

        {/* Form */}
        <div className="bg-white/5 border border-white/10 rounded-3xl p-6 backdrop-blur-xl">
          <div className="mb-5">
            <label className="text-xs font-bold text-white/50 uppercase tracking-wider mb-2 block">Efir sarlavhasi</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && goLive()}
              placeholder="Masalan: Yangi kolleksiya — Bugun 50% chegirma!"
              className="w-full bg-black/60 border border-white/10 rounded-2xl px-4 py-4 text-white placeholder-white/20 text-sm outline-none focus:border-pink-500/60 transition-colors"
            />
          </div>

          {/* Tips */}
          <div className="bg-white/3 rounded-2xl p-4 mb-5 border border-white/5">
            <p className="text-[11px] text-white/40 font-semibold mb-2 uppercase tracking-wider">Tavsiyalar</p>
            <ul className="space-y-1.5">
              {["Yaxshi yoritilgan joy tanlang", "Internet tezligini tekshiring", "Kamera va mikrofonni oldindan sozlang"].map((tip, i) => (
                <li key={i} className="flex items-start gap-2 text-xs text-white/50">
                  <span className="text-pink-400 mt-0.5">✓</span>
                  {tip}
                </li>
              ))}
            </ul>
          </div>

          <button
            onClick={goLive}
            disabled={loading}
            className="w-full bg-gradient-to-r from-pink-500 to-red-600 hover:from-pink-400 hover:to-red-500 disabled:opacity-50 text-white font-black py-4 rounded-2xl text-base shadow-2xl shadow-pink-500/20 transition-all active:scale-95 flex items-center justify-center gap-3"
          >
            {loading ? (
              <div className="w-5 h-5 border-2 border-white/40 border-t-white rounded-full animate-spin" />
            ) : (
              <>
                <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                Efirni Boshlash
              </>
            )}
          </button>
        </div>

        <p className="text-center text-white/20 text-xs mt-4">Kamera va mikrofonga ruxsat berishni unutmang</p>
      </div>
    </div>
  );
}
