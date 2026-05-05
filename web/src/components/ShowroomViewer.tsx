"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import {
  useParticipants,
  useTracks,
  useChat,
  VideoTrack,
  useLocalParticipant,
} from "@livekit/components-react";
import { Track } from "livekit-client";
import { Mic, MicOff, Video, VideoOff, MessageSquare, X, Send, Users, Heart, PhoneOff } from "lucide-react";

interface Props {
  stream: any;
  viewerName: string;
  onLeave: () => void;
}

export default function ShowroomViewer({ stream, viewerName, onLeave }: Props) {
  const { localParticipant } = useLocalParticipant();
  const participants = useParticipants();
  const tracks = useTracks([Track.Source.Camera]);
  const { chatMessages, send } = useChat();

  const [isChatOpen, setIsChatOpen] = useState(true);
  const [msg, setMsg] = useState("");
  const [hearts, setHearts] = useState<{ id: number; x: number }[]>([]);
  const [heartCount, setHeartCount] = useState(0);
  const chatRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  let heartId = useRef(0);

  // Scroll chat
  useEffect(() => {
    chatRef.current?.scrollTo({ top: chatRef.current.scrollHeight, behavior: "smooth" });
  }, [chatMessages]);

  const sendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!msg.trim()) return;
    await send(msg.trim());
    setMsg("");
    inputRef.current?.focus();
  };

  const addHeart = () => {
    const id = heartId.current++;
    const x = 20 + Math.random() * 60;
    setHearts((h) => [...h, { id, x }]);
    setHeartCount((c) => c + 1);
    setTimeout(() => setHearts((h) => h.filter((hh) => hh.id !== id)), 2000);
  };

  // Find broadcaster track
  const broadcasterTrack = tracks.find((t) => {
    const p = t.participant;
    return !p.isLocal && (p.identity.includes("seller") || p.metadata?.includes("seller"));
  }) || tracks.find((t) => !t.participant.isLocal);

  return (
    <div className="fixed inset-0 bg-black flex flex-col overflow-hidden">
      {/* Full screen video background */}
      <div className="absolute inset-0 z-0">
        {broadcasterTrack ? (
          <VideoTrack trackRef={broadcasterTrack} className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-gray-900 via-black to-gray-900 flex items-center justify-center">
            <div className="flex flex-col items-center gap-4">
              <div className="w-32 h-32 rounded-full border-2 border-white/10 bg-white/5 flex items-center justify-center">
                <div className="text-6xl">📹</div>
              </div>
              <p className="text-white/40 text-sm">Sotuvchi kamerasini yoqishini kuting...</p>
            </div>
          </div>
        )}
        {/* Dark gradient for readability */}
        <div className="absolute inset-0 bg-gradient-to-b from-black/50 via-transparent to-black/70" />
      </div>

      {/* Floating hearts animation */}
      <div className="absolute inset-0 z-10 pointer-events-none overflow-hidden">
        {hearts.map((h) => (
          <div
            key={h.id}
            className="absolute bottom-32 animate-bounce"
            style={{
              left: `${h.x}%`,
              animation: "floatHeart 2s ease-out forwards",
            }}
          >
            <Heart className="w-8 h-8 text-pink-500 fill-pink-500" />
          </div>
        ))}
      </div>

      {/* Top bar */}
      <div className="relative z-20 flex items-center justify-between px-4 pt-4 pb-2">
        <div className="flex items-center gap-2">
          {/* Broadcaster avatar */}
          <div className="w-10 h-10 rounded-full bg-gradient-to-br from-pink-500 to-red-600 flex items-center justify-center border-2 border-white/30">
            <span className="text-white font-black text-sm">{stream?.title?.[0] || "L"}</span>
          </div>
          <div>
            <p className="text-white font-bold text-sm leading-tight">{stream?.title || "Jonli efir"}</p>
            <div className="flex items-center gap-2">
              <span className="flex items-center gap-1 bg-red-500 rounded-full px-2 py-0.5">
                <span className="w-1 h-1 rounded-full bg-white animate-pulse" />
                <span className="text-[9px] font-black text-white">LIVE</span>
              </span>
              <span className="text-[10px] text-white/60 flex items-center gap-1">
                <Users className="w-2.5 h-2.5" /> {participants.length}
              </span>
            </div>
          </div>
        </div>

        <button
          onClick={onLeave}
          className="w-9 h-9 rounded-full bg-black/50 border border-white/20 flex items-center justify-center backdrop-blur-sm"
        >
          <X className="w-4 h-4 text-white" />
        </button>
      </div>

      {/* Right side actions */}
      <div className="absolute right-4 bottom-40 z-20 flex flex-col items-center gap-5">
        <button
          onClick={addHeart}
          className="flex flex-col items-center gap-1 group"
        >
          <div className="w-12 h-12 rounded-full bg-black/40 backdrop-blur-sm border border-white/10 flex items-center justify-center group-active:scale-90 transition-transform">
            <Heart className="w-5 h-5 text-pink-400 fill-pink-400" />
          </div>
          <span className="text-[10px] text-white/50">{heartCount > 0 ? (heartCount > 999 ? "999+" : heartCount) : "Yoqtir"}</span>
        </button>

        <button
          onClick={() => setIsChatOpen(!isChatOpen)}
          className="flex flex-col items-center gap-1"
        >
          <div className={`w-12 h-12 rounded-full backdrop-blur-sm border flex items-center justify-center transition-all ${isChatOpen ? "bg-pink-600 border-pink-500" : "bg-black/40 border-white/10"}`}>
            <MessageSquare className="w-5 h-5 text-white" />
          </div>
          <span className="text-[10px] text-white/50">Chat</span>
        </button>
      </div>

      {/* Chat messages floating on left/bottom */}
      {isChatOpen && (
        <div className="absolute bottom-24 left-0 right-16 z-20 px-4">
          <div className="max-h-48 overflow-y-auto space-y-1.5 scrollbar-hide" ref={chatRef}>
            {chatMessages.slice(-20).map((m, i) => (
              <div key={i} className="flex items-start gap-2 max-w-[85%]">
                <div className="shrink-0 w-5 h-5 rounded-full bg-gradient-to-br from-pink-500 to-purple-600 flex items-center justify-center">
                  <span className="text-[8px] font-black text-white">
                    {(m.from?.name || "A")[0].toUpperCase()}
                  </span>
                </div>
                <div className="bg-black/50 backdrop-blur-sm border border-white/10 rounded-2xl rounded-tl-none px-3 py-1.5">
                  <span className="text-pink-400 font-bold text-[10px]">{m.from?.name || "Anonim"} </span>
                  <span className="text-white/90 text-xs">{m.message}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Bottom chat input */}
      <div className="absolute bottom-0 left-0 right-0 z-20 px-4 pb-6 pt-2">
        <form onSubmit={sendChat} className="flex items-center gap-2">
          <input
            ref={inputRef}
            value={msg}
            onChange={(e) => setMsg(e.target.value)}
            placeholder="Xabar yozing..."
            className="flex-1 bg-black/60 backdrop-blur-xl border border-white/15 rounded-full px-4 py-3 text-sm text-white placeholder-white/30 outline-none focus:border-pink-500/50"
          />
          <button
            type="submit"
            className="w-11 h-11 bg-pink-600 hover:bg-pink-500 rounded-full flex items-center justify-center shrink-0 transition-colors"
          >
            <Send className="w-4 h-4 text-white" />
          </button>
        </form>
      </div>

      <style>{`
        @keyframes floatHeart {
          0% { transform: translateY(0) scale(1); opacity: 1; }
          100% { transform: translateY(-200px) scale(0.5); opacity: 0; }
        }
        .scrollbar-hide::-webkit-scrollbar { display: none; }
        .scrollbar-hide { -ms-overflow-style: none; scrollbar-width: none; }
      `}</style>
    </div>
  );
}
