"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import {
  useLocalParticipant,
  useParticipants,
  useTracks,
  useChat,
  VideoTrack,
} from "@livekit/components-react";
import { Track, createLocalVideoTrack } from "livekit-client";
import { Mic, MicOff, Video, VideoOff, MessageSquare, X, Send, Users, PhoneOff, Zap } from "lucide-react";

const QUALITY_OPTIONS = [
  { label: "4K (Ultra)", key: "4k",   width: 3840, height: 2160, bitrate: 8_000_000, fps: 30 },
  { label: "1080p (HD)", key: "1080", width: 1920, height: 1080, bitrate: 4_000_000, fps: 30 },
  { label: "720p",       key: "720",  width: 1280, height: 720,  bitrate: 2_000_000, fps: 30 },
] as const;
type QualityKey = typeof QUALITY_OPTIONS[number]["key"];

interface Props {
  stream: any;
  onEnd: () => void;
}

export default function ShowroomBroadcaster({ stream, onEnd }: Props) {
  const { localParticipant } = useLocalParticipant();
  const participants = useParticipants();
  const tracks = useTracks([Track.Source.Camera]);
  const { chatMessages, send } = useChat();

  const [isChatOpen, setIsChatOpen] = useState(false);
  const [msg, setMsg] = useState("");
  const [camOn, setCamOn] = useState(false);
  const [micOn, setMicOn] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [quality, setQuality] = useState<QualityKey>("1080");
  const [showQuality, setShowQuality] = useState(false);
  const chatRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const startTime = useRef(Date.now());

  // Timer
  useEffect(() => {
    const t = setInterval(() => setElapsed(Math.floor((Date.now() - startTime.current) / 1000)), 1000);
    return () => clearInterval(t);
  }, []);

  // Start camera with max quality
  const startCamera = useCallback(async (q: QualityKey) => {
    const preset = QUALITY_OPTIONS.find(o => o.key === q) || QUALITY_OPTIONS[1];
    try {
      await localParticipant.setCameraEnabled(false);
      const track = await createLocalVideoTrack({
        resolution: {
          width: preset.width,
          height: preset.height,
          frameRate: preset.fps,
        },
      });
      await localParticipant.publishTrack(track, {
        videoEncoding: {
          maxBitrate: preset.bitrate,
          maxFramerate: preset.fps,
        },
        simulcast: false, // OFF for max quality — one clear stream
      });
      setCamOn(true);
    } catch (err: any) {
      // Fallback to default
      await localParticipant.setCameraEnabled(true).catch(() => {});
      setCamOn(true);
    }
  }, [localParticipant]);

  // Auto-enable cam+mic on mount
  useEffect(() => {
    const timer = setTimeout(async () => {
      await startCamera("1080");
      try {
        await localParticipant.setMicrophoneEnabled(true);
        setMicOn(true);
      } catch {}
    }, 800);
    return () => clearTimeout(timer);
  }, [localParticipant]);

  // Scroll chat
  useEffect(() => {
    chatRef.current?.scrollTo({ top: chatRef.current.scrollHeight, behavior: "smooth" });
  }, [chatMessages]);

  const toggleCam = useCallback(async () => {
    if (!camOn) {
      await startCamera(quality);
    } else {
      await localParticipant.setCameraEnabled(false);
      setCamOn(false);
    }
  }, [camOn, quality, localParticipant, startCamera]);

  const changeQuality = useCallback(async (q: QualityKey) => {
    setQuality(q);
    setShowQuality(false);
    if (camOn) {
      await startCamera(q);
    }
  }, [camOn, startCamera]);

  const toggleMic = useCallback(async () => {
    const next = !micOn;
    await localParticipant.setMicrophoneEnabled(next);
    setMicOn(next);
  }, [micOn, localParticipant]);

  const sendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!msg.trim()) return;
    await send(msg.trim());
    setMsg("");
    inputRef.current?.focus();
  };

  const localTrack = tracks.find((t) => t.participant.isLocal && t.source === Track.Source.Camera);

  const fmt = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

  return (
    <div className="fixed inset-0 bg-black flex">
      {/* Main camera area */}
      <div className="flex-1 relative overflow-hidden">
        {/* Camera feed */}
        {camOn && localTrack ? (
          <VideoTrack trackRef={localTrack} className="absolute inset-0 w-full h-full object-cover scale-x-[-1]" />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-gray-900 to-black">
            <div className="flex flex-col items-center gap-4">
              <div className="w-32 h-32 rounded-full bg-gradient-to-br from-pink-500/20 to-red-600/20 border-2 border-white/10 flex items-center justify-center">
                <VideoOff className="w-12 h-12 text-white/20" />
              </div>
              <p className="text-white/30 text-sm">Kamera o'chirilgan</p>
            </div>
          </div>
        )}

        {/* Top overlay */}
        <div className="absolute top-0 left-0 right-0 z-20 bg-gradient-to-b from-black/70 to-transparent px-4 pt-4 pb-8">
          <div className="flex items-center justify-between">
            {/* Stream info */}
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1.5 bg-red-500 rounded-full px-3 py-1">
                <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                <span className="text-xs font-black text-white">LIVE</span>
              </div>
              <div className="flex items-center gap-1 bg-black/40 rounded-full px-2.5 py-1 backdrop-blur-sm">
                <Users className="w-3 h-3 text-white/70" />
                <span className="text-xs text-white/70 font-semibold">{participants.length}</span>
              </div>
              <div className="bg-black/40 rounded-full px-2.5 py-1 backdrop-blur-sm">
                <span className="text-xs text-white/70 font-mono">{fmt(elapsed)}</span>
              </div>
            </div>

            {/* End button */}
            <button
              onClick={onEnd}
              className="flex items-center gap-1.5 bg-red-600/90 hover:bg-red-500 rounded-full px-3 py-1.5 transition-colors"
            >
              <PhoneOff className="w-3.5 h-3.5 text-white" />
              <span className="text-xs font-bold text-white">Tugatish</span>
            </button>
          </div>
          <p className="mt-2 text-sm font-bold text-white truncate">{stream?.title}</p>
        </div>

        {/* Chat panel floating on right */}
        {isChatOpen && (
          <div className="absolute right-0 top-0 bottom-0 w-72 z-30 flex flex-col bg-black/80 backdrop-blur-xl border-l border-white/10">
            <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
              <div className="flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-pink-400" />
                <span className="text-sm font-bold">Chat</span>
              </div>
              <button onClick={() => setIsChatOpen(false)} className="text-white/40 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div ref={chatRef} className="flex-1 overflow-y-auto p-3 space-y-2">
              {chatMessages.length === 0 && (
                <p className="text-white/20 text-xs text-center mt-8">Hali xabar yo'q</p>
              )}
              {chatMessages.map((m, i) => (
                <div key={i} className={`flex flex-col ${m.from?.isLocal ? "items-end" : "items-start"}`}>
                  <span className="text-[10px] text-pink-400 font-bold mb-0.5">{m.from?.name || "Anonim"}</span>
                  <div className={`rounded-2xl px-3 py-2 max-w-[85%] text-sm ${m.from?.isLocal ? "bg-pink-600/70 text-white" : "bg-white/10 text-white/90"}`}>
                    {m.message}
                  </div>
                </div>
              ))}
            </div>
            <form onSubmit={sendChat} className="p-3 border-t border-white/10 flex gap-2">
              <input
                ref={inputRef}
                value={msg}
                onChange={(e) => setMsg(e.target.value)}
                placeholder="Xabar..."
                className="flex-1 bg-white/10 border border-white/10 rounded-xl px-3 py-2 text-sm text-white placeholder-white/30 outline-none focus:border-pink-500/50"
              />
              <button type="submit" className="bg-pink-600 hover:bg-pink-500 rounded-xl p-2 transition-colors">
                <Send className="w-4 h-4 text-white" />
              </button>
            </form>
          </div>
        )}

        {/* Quality picker */}
        {showQuality && (
          <div className="absolute bottom-28 left-1/2 -translate-x-1/2 z-40 bg-black/90 border border-white/15 rounded-2xl overflow-hidden backdrop-blur-xl shadow-2xl">
            {QUALITY_OPTIONS.map((opt) => (
              <button
                key={opt.key}
                onClick={() => changeQuality(opt.key)}
                className={`flex items-center justify-between gap-6 w-full px-5 py-3 text-sm font-bold transition-colors ${
                  quality === opt.key ? "bg-pink-600 text-white" : "text-white/70 hover:bg-white/10"
                }`}
              >
                <span>{opt.label}</span>
                {quality === opt.key && <Zap className="w-3.5 h-3.5 text-white" />}
              </button>
            ))}
          </div>
        )}

        {/* Bottom controls */}
        <div className="absolute bottom-0 left-0 right-0 z-20 bg-gradient-to-t from-black/80 to-transparent px-4 pb-6 pt-12">
          <div className="flex items-center justify-center gap-4">
            <CtrlBtn icon={camOn ? Video : VideoOff} active={camOn} onClick={toggleCam} label="Video" />
            <CtrlBtn icon={micOn ? Mic : MicOff} active={micOn} onClick={toggleMic} label="Ovoz" />
            <CtrlBtn
              icon={MessageSquare}
              active={isChatOpen}
              onClick={() => setIsChatOpen(!isChatOpen)}
              label="Chat"
              badge={chatMessages.length > 0 ? chatMessages.length : undefined}
            />
            <div className="flex flex-col items-center gap-1.5">
              <button
                onClick={() => setShowQuality(!showQuality)}
                className={`relative w-14 h-14 rounded-2xl border flex items-center justify-center transition-all active:scale-90 ${
                  showQuality ? "bg-white/20 border-white/20 text-white" : "bg-white/5 border-white/10 text-white/50"
                }`}
              >
                <span className="text-xs font-black">{quality === "4k" ? "4K" : quality === "1080" ? "HD" : "720"}</span>
              </button>
              <span className="text-[10px] text-white/40">Sifat</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function CtrlBtn({
  icon: Icon,
  active,
  onClick,
  label,
  badge,
}: {
  icon: any;
  active?: boolean;
  onClick: () => void;
  label: string;
  badge?: number;
}) {
  return (
    <div className="flex flex-col items-center gap-1.5">
      <button
        onClick={onClick}
        className={`relative w-14 h-14 rounded-2xl border flex items-center justify-center transition-all active:scale-90 ${
          active
            ? "bg-white/20 border-white/20 text-white"
            : "bg-white/5 border-white/10 text-white/50"
        }`}
      >
        <Icon className="w-6 h-6" />
        {badge !== undefined && (
          <span className="absolute -top-1 -right-1 w-4 h-4 bg-pink-500 rounded-full text-[9px] font-black flex items-center justify-center">
            {badge > 9 ? "9+" : badge}
          </span>
        )}
      </button>
      <span className="text-[10px] text-white/40">{label}</span>
    </div>
  );
}
