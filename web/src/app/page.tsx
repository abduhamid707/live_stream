"use client";

import { useState, useEffect } from "react";
import { LiveKitRoom, RoomAudioRenderer } from "@livekit/components-react";
import "@livekit/components-styles";
import ShowroomViewer from "@/components/ShowroomViewer";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "https://livechat.logistic.org.uz/api";
const LK_URL = process.env.NEXT_PUBLIC_LIVEKIT_URL || "wss://shopla-hs1ye27s.livekit.cloud";

export default function ViewerPage() {
  const [streams, setStreams] = useState<any[]>([]);
  const [token, setToken] = useState("");
  const [stream, setStream] = useState<any>(null);
  const [displayName, setDisplayName] = useState("");
  const [joining, setJoining] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = () =>
      fetch(`${API_URL}/live/active`)
        .then((r) => r.json())
        .then(setStreams)
        .catch(() => {})
        .finally(() => setLoading(false));
    load();
    const t = setInterval(load, 8000);
    return () => clearInterval(t);
  }, []);

  const join = async (s: any) => {
    if (!displayName.trim()) {
      alert("Ismingizni kiriting");
      return;
    }
    setJoining(true);
    try {
      const res = await fetch(`${API_URL}/live/${s._id}/join?displayName=${encodeURIComponent(displayName)}`);
      const data = await res.json();
      if (data.token) {
        setToken(data.token);
        setStream(s);
      } else {
        alert("Efirga ulanib bo'lmadi");
      }
    } catch {
      alert("Server bilan bog'lanishda xatolik");
    } finally {
      setJoining(false);
    }
  };

  if (token && stream) {
    return (
      <LiveKitRoom
        video={false}
        audio={false}
        token={token}
        serverUrl={LK_URL}
        data-lk-theme="default"
        className="fixed inset-0 w-full h-full"
        onDisconnected={() => { setToken(""); setStream(null); }}
      >
        <ShowroomViewer stream={stream} viewerName={displayName} onLeave={() => { setToken(""); setStream(null); }} />
        <RoomAudioRenderer />
      </LiveKitRoom>
    );
  }

  return (
    <div className="min-h-screen bg-black text-white flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 bg-gradient-to-b from-black to-transparent">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-pink-500 to-red-500 flex items-center justify-center">
            <svg viewBox="0 0 24 24" fill="white" className="w-4 h-4"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 14.5v-9l6 4.5-6 4.5z"/></svg>
          </div>
          <span className="font-black text-lg tracking-tight">Live</span>
        </div>
        <div className="text-xs text-white/40">{streams.length} efir</div>
      </div>

      {/* Name input */}
      <div className="px-4 mb-4">
        <div className="bg-white/5 border border-white/10 rounded-2xl px-4 py-3 flex items-center gap-3">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" className="w-4 h-4 text-white/40 shrink-0"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg>
          <input
            type="text"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="Ismingizni kiriting..."
            className="bg-transparent flex-1 text-sm text-white placeholder-white/30 outline-none"
          />
        </div>
      </div>

      {/* Streams grid */}
      <div className="flex-1 px-4">
        {loading ? (
          <div className="grid grid-cols-2 gap-3">
            {[1,2,3,4].map(i => (
              <div key={i} className="aspect-[9/16] rounded-2xl bg-white/5 animate-pulse" />
            ))}
          </div>
        ) : streams.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-64 gap-4">
            <div className="w-20 h-20 rounded-full bg-white/5 flex items-center justify-center">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" className="w-8 h-8 text-white/20"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 10l4.553-2.069A1 1 0 0121 8.87v6.26a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>
            </div>
            <p className="text-white/30 text-sm">Hozircha faol efir yo'q</p>
            <button onClick={() => { setLoading(true); fetch(`${API_URL}/live/active`).then(r=>r.json()).then(setStreams).finally(()=>setLoading(false)); }} className="text-xs text-pink-400 border border-pink-500/30 rounded-full px-4 py-1.5">
              Yangilash
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            {streams.map((s) => (
              <button
                key={s._id}
                onClick={() => join(s)}
                disabled={joining}
                className="relative aspect-[9/16] rounded-2xl overflow-hidden bg-gradient-to-br from-gray-900 to-black border border-white/10 group"
              >
                {/* Gradient overlay */}
                <div className="absolute inset-0 bg-gradient-to-t from-black via-transparent to-transparent z-10" />

                {/* Center icon */}
                <div className="absolute inset-0 flex items-center justify-center z-5">
                  <div className="w-16 h-16 rounded-full bg-gradient-to-br from-pink-500/20 to-red-600/20 border border-white/10 flex items-center justify-center">
                    <svg viewBox="0 0 24 24" fill="white" className="w-6 h-6 opacity-60"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 14.5v-9l6 4.5-6 4.5z"/></svg>
                  </div>
                </div>

                {/* Bottom info */}
                <div className="absolute bottom-0 left-0 right-0 z-20 p-3">
                  <div className="flex items-center gap-1.5 mb-1.5">
                    <span className="flex items-center gap-1 bg-red-500 rounded-full px-2 py-0.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                      <span className="text-[10px] font-black text-white">LIVE</span>
                    </span>
                    <span className="text-[10px] text-white/60">
                      {Math.floor(Math.random() * 900) + 100} 👁
                    </span>
                  </div>
                  <p className="text-xs font-bold text-white leading-tight line-clamp-2 text-left">{s.title}</p>
                </div>

                {/* Hover effect */}
                <div className="absolute inset-0 bg-white/5 opacity-0 group-hover:opacity-100 transition-opacity z-30" />
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
