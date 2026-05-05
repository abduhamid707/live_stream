"use client";

import React, { useState, useMemo, useEffect, useCallback, useRef } from "react";
import {
  useParticipants,
  useLocalParticipant,
  VideoTrack,
  useTracks,
  useChat,
  ChatEntry,
  formatChatMessageLinks,
  useRoomContext,
} from "@livekit/components-react";
import {
  Track,
  type Participant,
  type RemoteParticipant,
  type RemoteTrackPublication,
  type LocalTrackPublication,
  RoomEvent,
} from "livekit-client";
import {
  Mic,
  MicOff,
  Video as VideoIcon,
  VideoOff,
  MessageSquare,
  X,
  MoreVertical,
  Camera,
  Volume2,
  VolumeX,
  Maximize2,
  Users,
  Hand,
} from "lucide-react";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import {
  encodeLiveMsg,
  decodeLiveMsg,
  parseLocalRole,
  playLiveSound,
} from "@/lib/live/liveRoomUx";

/** LiveKit Participant has no getTracks(); use track publications instead. */
function hasActiveCameraPublication(p: Participant): boolean {
  const pub = p.getTrackPublication(Track.Source.Camera);
  if (!pub || pub.isMuted) return false;
  if ("isSubscribed" in pub) {
    const remote = pub as RemoteTrackPublication;
    return remote.isSubscribed && !!remote.track;
  }
  return !!(pub as LocalTrackPublication).track;
}

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

interface TelegramVideoChatProps {
  streamTitle?: string;
  onLeave?: () => void;
}

export default function TelegramVideoChat({ streamTitle, onLeave }: TelegramVideoChatProps) {
  const participants = useParticipants();
  const { localParticipant } = useLocalParticipant();
  const [isChatOpen, setIsChatOpen] = useState(false);
  const room = useRoomContext();
  const isSeller = useMemo(
    () => parseLocalRole(localParticipant.metadata) === "seller",
    [localParticipant.metadata],
  );
  const [policyOpen, setPolicyOpen] = useState(true);
  const policyOpenRef = useRef(true);
  useEffect(() => {
    policyOpenRef.current = policyOpen;
  }, [policyOpen]);
  const [raisedHands, setRaisedHands] = useState<{ identity: string; name: string }[]>([]);
  const [localApproved, setLocalApproved] = useState(false);
  const [handRaised, setHandRaised] = useState(false);
  const localParticipantRef = useRef(localParticipant);
  useEffect(() => {
    localParticipantRef.current = localParticipant;
  }, [localParticipant]);

  const canUseMedia = isSeller || policyOpen || localApproved;

  const broadcastPolicy = useCallback(
    (open: boolean) => {
      setPolicyOpen(open);
      policyOpenRef.current = open;
      room.localParticipant.publishData(encodeLiveMsg({ t: "policy", open }), { reliable: true }).catch(() => {});
    },
    [room],
  );

  const onDataReceived = useCallback(
    (payload: Uint8Array, participant?: RemoteParticipant) => {
      const msg = decodeLiveMsg(payload);
      if (!msg) return;

      if (isSeller) {
        if (msg.t === "need_policy" && participant) {
          room.localParticipant
            .publishData(encodeLiveMsg({ t: "policy", open: policyOpenRef.current }), {
              reliable: true,
              destinationIdentities: [participant.identity],
            })
            .catch(() => {});
        }
        if (msg.t === "hand" && msg.identity) {
          setRaisedHands((prev) => {
            const rest = prev.filter((h) => h.identity !== msg.identity);
            if (msg.raised) return [...rest, { identity: msg.identity, name: msg.name || msg.identity }];
            return rest;
          });
        }
        return;
      }

      if (msg.t === "policy") {
        setPolicyOpen(msg.open);
        if (!msg.open) {
          setLocalApproved(false);
          setHandRaised(false);
          const lp = localParticipantRef.current;
          lp.setCameraEnabled(false).catch(() => {});
          lp.setMicrophoneEnabled(false).catch(() => {});
        }
      }
      if (msg.t === "approve" && msg.identity === localParticipantRef.current.identity) {
        setLocalApproved(true);
        setHandRaised(false);
        playLiveSound("approve");
      }
    },
    [isSeller, room],
  );

  useEffect(() => {
    if (!room) return;
    room.on(RoomEvent.DataReceived, onDataReceived);
    return () => {
      room.off(RoomEvent.DataReceived, onDataReceived);
    };
  }, [room, onDataReceived]);

  useEffect(() => {
    if (!room || room.state !== "connected") return;
    if (!isSeller) {
      const t = setTimeout(() => {
        room.localParticipant.publishData(encodeLiveMsg({ t: "need_policy" }), { reliable: true }).catch(() => {});
      }, 450);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => {
      room.localParticipant
        .publishData(encodeLiveMsg({ t: "policy", open: policyOpenRef.current }), { reliable: true })
        .catch(() => {});
    }, 500);
    return () => clearTimeout(t);
  }, [room, room?.state, isSeller]);

  const approveViewer = useCallback(
    (identity: string) => {
      room.localParticipant
        .publishData(encodeLiveMsg({ t: "approve", identity }), { reliable: true })
        .catch(() => {});
      setRaisedHands((h) => h.filter((x) => x.identity !== identity));
      playLiveSound("approve");
    },
    [room],
  );

  const toggleRaiseHand = useCallback(() => {
    if (isSeller || policyOpen || localApproved) return;
    const next = !handRaised;
    setHandRaised(next);
    const lp = localParticipant;
    room.localParticipant
      .publishData(
        encodeLiveMsg({
          t: "hand",
          raised: next,
          identity: lp.identity,
          name: lp.name || lp.identity,
        }),
        { reliable: true },
      )
      .catch(() => {});
    if (next) playLiveSound("raise");
  }, [handRaised, isSeller, policyOpen, localApproved, localParticipant, room]);

  // Spotlight logic
  const mainParticipant = useMemo(() => {
    const seller = participants.find(
      (p) => p.identity.includes("seller") || p.metadata === "seller",
    );
    const isSellerVideoOn = seller ? hasActiveCameraPublication(seller) : false;

    if (seller && isSellerVideoOn) return seller;

    const activeCameraParticipant = participants.find((p) => {
      if (p === seller) return false;
      return hasActiveCameraPublication(p);
    });

    return activeCameraParticipant || seller || participants[0];
  }, [participants]);

  const otherParticipants = participants.filter(p => p.sid !== mainParticipant?.sid);

  const handleLeave = () => {
    playLiveSound("leave");
    if (onLeave) onLeave();
    room.disconnect();
  };

  const toggleCamera = async () => {
    const wantOn = !localParticipant.isCameraEnabled;
    if (!isSeller && wantOn && !canUseMedia) {
      playLiveSound("deny");
      alert("Kamera: avval sotuvchidan ruxsat oling yoki qo‘lingizni ko‘taring.");
      return;
    }
    try {
      await localParticipant.setCameraEnabled(wantOn);
    } catch (err: any) {
      if (err.name === "NotAllowedError") {
        alert("Kameraga ruxsat berilmagan. Browser sozlamalaridan ruxsat bering.");
      }
    }
  };

  const toggleMic = async () => {
    const wantOn = !localParticipant.isMicrophoneEnabled;
    if (!isSeller && wantOn && !canUseMedia) {
      playLiveSound("deny");
      alert("Mikrofon: avval sotuvchidan ruxsat oling yoki qo‘lingizni ko‘taring.");
      return;
    }
    try {
      await localParticipant.setMicrophoneEnabled(wantOn);
      if (wantOn && localParticipant.isMicrophoneEnabled) playLiveSound("mic");
    } catch (err: any) {
      if (err.name === "NotAllowedError") {
        alert("Mikrofonga ruxsat berilmagan. Browser sozlamalaridan ruxsat bering.");
      }
    }
  };

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-[#080c14] font-sans text-white lg:flex-row">
      {/* Video maydoni — chat ochiq bo‘lsa mobil: yuqori qism, desktop: chap/yon to‘liq balandlik */}
      <div
        className={cn(
          "relative min-h-0 min-w-0",
          isChatOpen
            ? "flex min-h-[38dvh] flex-[1.15] lg:min-h-0 lg:flex-1"
            : "min-h-0 flex-1",
        )}
      >
        <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden opacity-30">
          <div className="absolute left-[-10%] top-[-20%] h-[60%] w-[60%] animate-pulse rounded-full bg-blue-900/40 blur-[160px]" />
          <div className="absolute bottom-[-20%] right-[-10%] h-[60%] w-[60%] animate-pulse rounded-full bg-indigo-900/40 blur-[160px]" />
        </div>

        <div className="absolute inset-0 z-10 box-border">
          {mainParticipant && (
            <ParticipantTile
              participant={mainParticipant}
              isMain
              isSeller={
                mainParticipant.identity.includes("seller") ||
                mainParticipant.metadata === "seller"
              }
            />
          )}
        </div>

        <header className="absolute left-0 right-0 top-0 z-40 flex items-start justify-between gap-2 bg-gradient-to-b from-black/80 via-black/35 to-transparent px-3 pb-10 pt-3 sm:px-5 sm:pb-12 sm:pt-4 lg:px-6 lg:pb-14">
          <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
            <div className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5 shadow-lg backdrop-blur-xl sm:flex sm:h-11 sm:w-11">
              <Users className="h-5 w-5 text-blue-400" />
            </div>
            <div className="min-w-0 drop-shadow-lg">
              <h3 className="truncate text-base font-extrabold tracking-tight sm:text-lg lg:text-xl">
                {streamTitle || "Jonli efir"}
              </h3>
              <div className="mt-0.5 flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-red-500/40 bg-red-500/20 px-2 py-0.5">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-red-500" />
                  <span className="text-[10px] font-black uppercase tracking-widest text-red-400">
                    Live
                  </span>
                </span>
                <span className="text-[11px] font-semibold text-white/55 sm:text-xs">
                  {participants.length} ishtirokchi
                </span>
              </div>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setIsChatOpen(!isChatOpen)}
              aria-expanded={isChatOpen}
              aria-label={isChatOpen ? "Chatni yopish" : "Chatni ochish"}
              className={cn(
                "flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 shadow-lg backdrop-blur-xl transition-all sm:h-11 sm:w-11 sm:rounded-2xl",
                isChatOpen
                  ? "scale-105 border-blue-400/50 bg-blue-600 text-white"
                  : "bg-white/10 text-white/90 hover:bg-white/15",
              )}
            >
              <MessageSquare className="h-5 w-5" />
            </button>
            <button
              type="button"
              className="hidden h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-white/70 shadow-lg backdrop-blur-xl hover:bg-white/10 sm:flex sm:h-11 sm:w-11 sm:rounded-2xl"
              aria-label="Qo‘shimcha"
            >
              <MoreVertical className="h-5 w-5" />
            </button>
          </div>
        </header>

        {isSeller && (
          <div className="pointer-events-auto absolute left-2 top-[4.25rem] z-40 max-w-[min(calc(100%-1rem),15rem)] rounded-2xl border border-white/10 bg-black/60 p-2.5 shadow-xl backdrop-blur-xl sm:left-3 sm:top-[4.75rem] sm:max-w-[17rem] sm:rounded-[1.25rem] sm:p-3 md:top-[5rem] lg:top-[5.25rem]">
            <p className="mb-2 text-[9px] font-black uppercase tracking-widest text-white/40">Mijozlar kamera / ovoz</p>
            <button
              type="button"
              role="switch"
              aria-checked={policyOpen}
              onClick={() => broadcastPolicy(!policyOpen)}
              className="flex w-full items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-left transition-colors hover:bg-white/10"
            >
              <span className="text-xs font-bold text-white/90">
                {policyOpen ? "Erkin rejim" : "Moderatsiya"}
              </span>
              <span
                className={cn(
                  "relative h-6 w-11 shrink-0 rounded-full transition-colors",
                  policyOpen ? "bg-blue-600" : "bg-white/20",
                )}
              >
                <span
                  className={cn(
                    "absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform",
                    policyOpen ? "left-5" : "left-0.5",
                  )}
                />
              </span>
            </button>
            <p className="mt-1.5 text-[10px] leading-snug text-white/45">
              {policyOpen
                ? "Barcha mijozlar o‘zi kamera va mikrofoni yoqa oladi."
                : "Faqat ruxsat berganingizdan keyin yoqiladi. Qo‘l ko‘targanlarni pastdan tasdiqlang."}
            </p>
            {!policyOpen && raisedHands.length > 0 && (
              <ul
                className="mt-2 max-h-28 space-y-1 overflow-y-auto border-t border-white/10 pt-2"
                style={{ scrollbarWidth: "thin" }}
              >
                {raisedHands.map((h) => (
                  <li
                    key={h.identity}
                    className="flex items-center justify-between gap-2 rounded-lg bg-white/5 px-2 py-1.5"
                  >
                    <span className="min-w-0 truncate text-[11px] font-semibold text-white/90">{h.name}</span>
                    <button
                      type="button"
                      onClick={() => approveViewer(h.identity)}
                      className="shrink-0 rounded-lg bg-blue-600 px-2 py-1 text-[10px] font-bold text-white hover:bg-blue-500"
                    >
                      Ruxsat
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {!isSeller && !policyOpen && !localApproved && (
          <div
            className={cn(
              "pointer-events-auto absolute left-2 z-[45] sm:left-3",
              isChatOpen
                ? "bottom-[10.25rem] sm:bottom-[10.75rem] lg:bottom-[8rem]"
                : "bottom-[8rem] sm:bottom-[8.5rem] lg:bottom-[9rem]",
            )}
          >
            <div className="relative flex flex-col items-center">
              {handRaised && (
                <>
                  <span className="absolute inset-0 animate-ping rounded-full bg-blue-500/30" />
                  <span className="absolute -inset-2 rounded-full border-2 border-blue-400/40 animate-pulse" />
                </>
              )}
              <button
                type="button"
                onClick={toggleRaiseHand}
                className={cn(
                  "relative flex h-12 w-12 items-center justify-center rounded-full border-2 shadow-[0_8px_32px_rgba(0,0,0,0.4)] transition-transform active:scale-95 sm:h-14 sm:w-14",
                  handRaised
                    ? "border-amber-400/80 bg-amber-500/30 text-amber-100"
                    : "border-blue-400/60 bg-blue-600 text-white hover:bg-blue-500",
                )}
                aria-pressed={handRaised}
                aria-label={handRaised ? "Qo‘lni tushirish" : "Gaplashish uchun qo‘l ko‘taring"}
              >
                <Hand className={cn("h-6 w-6 sm:h-7 sm:w-7", handRaised && "motion-safe:animate-bounce")} />
              </button>
              {handRaised && (
                <span className="mt-1.5 max-w-[9rem] text-center text-[10px] font-semibold text-white/50">
                  Sotuvchi javobini kuting
                </span>
              )}
            </div>
          </div>
        )}

        {otherParticipants.length > 0 && (
          <div
            className={cn(
              "pointer-events-auto absolute left-2 right-2 z-40 flex h-[4.5rem] items-center gap-2 overflow-x-auto overflow-y-visible pb-1 scrollbar-hide sm:left-3 sm:right-3 sm:h-24 sm:gap-3",
              isChatOpen
                ? "bottom-[5.75rem] sm:bottom-[6.25rem] lg:bottom-[6.75rem]"
                : "bottom-[5.75rem] sm:bottom-[6.5rem] lg:bottom-[7rem]",
            )}
          >
            {otherParticipants.map((p) => (
              <div
                key={p.sid}
                className="h-full w-[7.5rem] shrink-0 overflow-hidden rounded-2xl border border-white/15 bg-black/30 shadow-lg sm:w-[8.5rem] sm:rounded-3xl"
              >
                <ParticipantTile
                  participant={p}
                  isSeller={
                    p.identity.includes("seller") || p.metadata === "seller"
                  }
                />
              </div>
            ))}
          </div>
        )}

        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-50 flex justify-center px-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-6 sm:px-4 sm:pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div className="pointer-events-auto flex items-center gap-2 rounded-2xl border border-white/10 bg-black/45 px-2 py-2 shadow-[0_12px_40px_rgba(0,0,0,0.45)] backdrop-blur-xl sm:gap-3 sm:rounded-[2rem] sm:px-4 sm:py-3">
            <ControlButton
              icon={localParticipant.isCameraEnabled ? VideoIcon : VideoOff}
              label="Video"
              active={localParticipant.isCameraEnabled}
              onClick={toggleCamera}
            />
            <ControlButton
              icon={localParticipant.isMicrophoneEnabled ? Mic : MicOff}
              label={localParticipant.isMicrophoneEnabled ? "Ovoz" : "Mute"}
              active={localParticipant.isMicrophoneEnabled}
              isMain
              onClick={toggleMic}
            />
            <ControlButton
              icon={localParticipant.isCameraEnabled ? Camera : Maximize2}
              label={localParticipant.isCameraEnabled ? "Aylantir" : "Keng"}
              onClick={() => {}}
            />
            <ControlButton
              icon={X}
              label="Chiqish"
              variant="danger"
              onClick={handleLeave}
            />
          </div>
        </div>
      </div>

      {/* Chat — mobil: pastki panel; lg+: o‘ng ustun (video ustiga chiqmaydi) */}
      {isChatOpen && (
        <aside className="flex min-h-0 min-w-0 flex-1 flex-col border-t border-white/10 bg-[#0b0f18] shadow-[0_-12px_48px_rgba(0,0,0,0.35)] animate-in slide-in-from-bottom duration-300 lg:h-full lg:max-h-none lg:w-[min(100%,28rem)] lg:flex-none lg:animate-in lg:slide-in-from-right lg:duration-300 lg:border-l lg:border-t-0 lg:shadow-none xl:w-[32rem]">
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 px-3 py-2.5 sm:px-4 sm:py-3">
            <div className="flex min-w-0 items-center gap-2 sm:gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-blue-500/25 bg-blue-600/15 sm:h-10 sm:w-10">
                <MessageSquare className="h-4 w-4 text-blue-400 sm:h-5 sm:w-5" />
              </div>
              <div className="min-w-0">
                <h4 className="truncate text-sm font-bold sm:text-base">
                  Jonli chat
                </h4>
                <p className="truncate text-[10px] text-white/40 sm:text-[11px]">
                  Xabarlar xonadoshlarga real vaqtda yetadi
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsChatOpen(false)}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white/50 transition-colors hover:bg-white/10 hover:text-white"
              aria-label="Chatni yopish"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="lk-live-chat-host relative flex min-h-0 flex-1 flex-col overflow-hidden">
            {/*
              LiveKit <Chat /> props.className ni o‘zi yoza olmaydi — faqat "lk-chat" qoladi.
              Shuning uchun stillarni ota .lk-live-chat-host .lk-chat orqali beramiz.
            */}
            <LiveKitChatPanel />
            <style>{`
                .lk-live-chat-host .lk-chat {
                  display: flex !important;
                  flex-direction: column !important;
                  align-items: stretch !important;
                  width: 100% !important;
                  max-width: none !important;
                  min-width: 0 !important;
                  height: 100% !important;
                  min-height: 0 !important;
                  grid-template-rows: none !important;
                  grid-template-columns: none !important;
                  border: none !important;
                  background: transparent !important;
                  overflow: hidden !important;
                }
                .lk-live-chat-host .lk-chat-header {
                  display: none !important;
                  height: 0 !important;
                  min-height: 0 !important;
                  margin: 0 !important;
                  padding: 0 !important;
                  overflow: hidden !important;
                  visibility: hidden !important;
                  position: absolute !important;
                  width: 1px !important;
                  clip: rect(0,0,0,0) !important;
                }
                .lk-live-chat-host ul.lk-chat-messages {
                  flex: 1 1 auto !important;
                  min-height: 0 !important;
                  max-height: none !important;
                  overflow-y: auto !important;
                  overflow-x: hidden !important;
                  display: flex !important;
                  flex-direction: column !important;
                  justify-content: flex-end !important;
                  gap: 0.65rem !important;
                  padding: 0.75rem 1rem 0.5rem !important;
                  margin: 0 !important;
                  list-style: none !important;
                  scrollbar-width: thin;
                  scrollbar-color: rgba(255,255,255,0.12) transparent;
                }
                .lk-live-chat-host li.lk-chat-entry {
                  display: flex !important;
                  flex-direction: column !important;
                  align-items: flex-start !important;
                  gap: 0.35rem !important;
                  box-sizing: border-box !important;
                  min-width: min(12rem, 100%) !important;
                  max-width: min(92%, 22rem) !important;
                  width: auto !important;
                  padding: 0.65rem 0.85rem !important;
                  border-radius: 14px !important;
                  background: rgba(255,255,255,0.07) !important;
                  border: 1px solid rgba(255,255,255,0.1) !important;
                  align-self: flex-start !important;
                  margin: 0 !important;
                }
                .lk-live-chat-host li.lk-chat-entry[data-lk-message-origin="local"] {
                  align-self: flex-end !important;
                  background: rgba(59, 130, 246, 0.2) !important;
                  border-color: rgba(59, 130, 246, 0.35) !important;
                }
                .lk-live-chat-host .lk-meta-data {
                  display: flex !important;
                  flex-wrap: wrap !important;
                  align-items: center !important;
                  gap: 0.35rem 0.5rem !important;
                  width: 100% !important;
                  margin: 0 !important;
                  padding: 0 !important;
                  white-space: normal !important;
                }
                .lk-live-chat-host .lk-participant-name {
                  margin: 0 !important;
                  margin-top: 0 !important;
                  color: #93c5fd !important;
                  font-weight: 700 !important;
                  font-size: 11px !important;
                  letter-spacing: 0.02em !important;
                }
                .lk-live-chat-host .lk-timestamp {
                  margin-left: auto !important;
                  color: rgba(255,255,255,0.4) !important;
                  font-size: 10px !important;
                  font-weight: 500 !important;
                  font-variant-numeric: tabular-nums !important;
                }
                .lk-live-chat-host .lk-message-body {
                  display: block !important;
                  width: 100% !important;
                  min-width: 0 !important;
                  margin: 0 !important;
                  padding: 0 !important;
                  color: rgba(255,255,255,0.95) !important;
                  font-size: 14px !important;
                  line-height: 1.45 !important;
                  word-break: normal !important;
                  overflow-wrap: break-word !important;
                  white-space: pre-wrap !important;
                }
                .lk-live-chat-host .lk-message-attachements:empty {
                  display: none !important;
                }
                .lk-live-chat-host .lk-chat-form {
                  flex-shrink: 0 !important;
                  margin-top: auto !important;
                  padding: 0.75rem 1rem max(0.75rem, env(safe-area-inset-bottom)) !important;
                  background: rgba(0,0,0,0.35) !important;
                  border-top: 1px solid rgba(255,255,255,0.1) !important;
                  display: flex !important;
                  align-items: center !important;
                  gap: 0.65rem !important;
                }
                .lk-live-chat-host .lk-chat-form-input {
                  flex: 1 !important;
                  min-width: 0 !important;
                  background: rgba(0,0,0,0.45) !important;
                  border: 1px solid rgba(255,255,255,0.14) !important;
                  color: white !important;
                  border-radius: 14px !important;
                  padding: 0.75rem 1rem !important;
                  font-size: 14px !important;
                  outline: none !important;
                }
                .lk-live-chat-host .lk-chat-form-input:focus {
                  border-color: rgba(59,130,246,0.55) !important;
                  box-shadow: 0 0 0 2px rgba(59,130,246,0.15) !important;
                }
                .lk-live-chat-host .lk-chat-form-button {
                  flex-shrink: 0 !important;
                  background: #2563eb !important;
                  color: white !important;
                  border: none !important;
                  border-radius: 14px !important;
                  padding: 0.65rem 1.1rem !important;
                  font-weight: 700 !important;
                  font-size: 13px !important;
                }
                .lk-live-chat-host .lk-chat-form-button:hover:not(:disabled) {
                  background: #1d4ed8 !important;
                }
                .lk-live-chat-host .lk-chat-link {
                  color: #93c5fd !important;
                  text-decoration: underline !important;
                }
             `}</style>
          </div>
        </aside>
      )}
    </div>
  );
}

function participantDisplayName(participant: {
  name?: string;
  identity: string;
  isLocal?: boolean;
}) {
  const base = (participant.name && participant.name.trim()) || participant.identity;
  return participant.isLocal ? `${base} (Siz)` : base;
}

function LiveKitChatPanel() {
  const { chatMessages, send, isSending } = useChat();
  const inputRef = useRef<HTMLInputElement>(null);
  const ulRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    ulRef.current?.scrollTo({ top: ulRef.current.scrollHeight });
  }, [chatMessages]);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const raw = inputRef.current?.value.trim();
    if (!raw) return;
    await send(raw);
    if (inputRef.current) {
      inputRef.current.value = "";
      inputRef.current.focus();
    }
  }

  return (
    <>
      <ul ref={ulRef} className="lk-list lk-chat-messages">
        {chatMessages.map((msg, idx, allMsg) => {
          const hideName = idx >= 1 && allMsg[idx - 1].from === msg.from;
          const hideTimestamp = idx >= 1 && msg.timestamp - allMsg[idx - 1].timestamp < 60_000;
          return (
            <ChatEntry
              key={msg.id ?? idx}
              hideName={hideName}
              hideTimestamp={hideName === false ? false : hideTimestamp}
              entry={msg}
              messageFormatter={formatChatMessageLinks}
            />
          );
        })}
      </ul>
      <form className="lk-chat-form" onSubmit={handleSubmit}>
        <input
          className="lk-form-control lk-chat-form-input"
          disabled={isSending}
          ref={inputRef}
          type="text"
          placeholder="Xabar yozing…"
          autoComplete="off"
          onInput={(ev) => ev.stopPropagation()}
          onKeyDown={(ev) => ev.stopPropagation()}
          onKeyUp={(ev) => ev.stopPropagation()}
        />
        <button type="submit" className="lk-button lk-chat-form-button" disabled={isSending}>
          Yuborish
        </button>
      </form>
    </>
  );
}

function ParticipantTile({ participant, isSeller, isMain }: { participant: any; isSeller: boolean; isMain?: boolean }) {
  const tracks = useTracks([Track.Source.Camera, Track.Source.Microphone]);
  const pTracks = tracks.filter(t => t.participant.sid === participant.sid);
  const cameraTrack = pTracks.find(t => t.source === Track.Source.Camera);
  const pub = cameraTrack?.publication;
  const isVideoEnabled = participant.isLocal
    ? !!pub && !pub.isMuted
    : !!pub && "isSubscribed" in pub && (pub as RemoteTrackPublication).isSubscribed && !pub.isMuted;
  const isMicEnabled = participant.isMicrophoneEnabled;
  const [showControls, setShowControls] = useState(false);
  const [volume, setVolume] = useState(1);

  return (
    <div 
      className={cn(
        "relative w-full h-full overflow-hidden transition-all duration-700 ease-in-out group",
        isMain ? "bg-[#080c14]" : "rounded-3xl border border-white/10 bg-white/5 shadow-2xl backdrop-blur-sm"
      )}
      onMouseEnter={() => setShowControls(true)}
      onMouseLeave={() => setShowControls(false)}
    >
      {/* Video Stream */}
      <div className="absolute inset-0 z-0">
        {isVideoEnabled && cameraTrack ? (
          <VideoTrack trackRef={cameraTrack} className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#111827] via-[#080c14] to-black">
             <div className={cn(
               "relative rounded-full flex items-center justify-center border-2 border-white/10 shadow-2xl transition-transform duration-500",
               participant.isSpeaking && "scale-110",
               isMain ? "w-40 h-40 bg-blue-600/10" : "w-16 h-16 bg-white/5"
             )}>
                <span className={cn(
                  "font-black text-white select-none transition-all",
                  isMain ? "text-7xl" : "text-xl"
                )}>
                    {participant.name?.[0] || participant.identity[0]}
                </span>
                
                {/* Speaking Ripples */}
                {participant.isSpeaking && (
                    <>
                        <div className="absolute inset-0 rounded-full border border-blue-500/50 animate-ping opacity-50" />
                        <div className="absolute inset-[-10px] rounded-full border border-blue-500/20 animate-pulse opacity-30" />
                    </>
                )}
             </div>
             {isMain && !isVideoEnabled && (
                 <p className="mt-8 text-white/40 font-bold uppercase tracking-[0.2em] text-sm animate-pulse">Kamera o'chirilgan</p>
             )}
          </div>
        )}
      </div>

      {/* Info Tag Overlay */}
      <div className={cn(
          "absolute z-20 flex min-w-0 items-center gap-2 border border-white/10 bg-black/55 shadow-xl backdrop-blur-xl transition-all duration-300 sm:gap-3",
          isMain
            ? "bottom-auto left-3 right-3 top-14 max-w-md rounded-2xl p-3 sm:left-4 sm:top-16 sm:max-w-sm sm:rounded-[1.25rem] sm:p-3.5 md:top-[4.5rem] lg:top-[4.75rem]"
            : "bottom-2 left-2 right-2 max-w-[calc(100%-0.5rem)] origin-bottom-left scale-[0.92] rounded-xl p-2 sm:bottom-3 sm:left-3 sm:right-auto sm:max-w-[min(100%,11rem)] sm:scale-95 sm:rounded-2xl sm:p-2.5",
      )}>
        <div className="min-w-0 flex-1 flex flex-col">
            <span className={cn("truncate font-black tracking-tight", isMain ? "text-lg" : "text-sm")}>
                {participantDisplayName(participant)}
            </span>
            {isSeller && (
                <div className="flex items-center gap-1.5 mt-0.5">
                    <div className="w-1.5 h-1.5 rounded-full bg-blue-500" />
                    <span className="text-[10px] font-black text-blue-400 uppercase tracking-widest">Sotuvchi</span>
                </div>
            )}
        </div>
        <div className={cn(
            "shrink-0 p-2 rounded-xl transition-colors",
            isMicEnabled ? "bg-white/5" : "bg-red-500/20"
        )}>
           {isMicEnabled ? <Mic className="w-4 h-4 text-white/40" /> : <MicOff className="w-4 h-4 text-red-500" />}
        </div>
      </div>

      {/* Participant Actions (Mute/Volume) - Hidden for local user */}
      {showControls && !participant.isLocal && (
        <div
          className={cn(
            "absolute z-30 max-w-[calc(100%-0.5rem)] animate-in fade-in zoom-in duration-300",
            isMain ? "top-6 right-3 sm:right-6" : "bottom-11 left-1/2 w-[calc(100%-10px)] -translate-x-1/2 px-0",
          )}
        >
          <div
            className={cn(
              "border border-white/10 bg-black/75 shadow-2xl backdrop-blur-xl",
              isMain ? "flex items-center gap-3 rounded-[24px] p-3 sm:gap-4 sm:p-4" : "flex flex-col gap-2 rounded-2xl p-2.5",
            )}
          >
            <div className={cn("flex min-w-0 items-center", isMain ? "gap-3" : "w-full gap-2")}>
              <button
                type="button"
                className="shrink-0 rounded-xl bg-white/5 p-2 transition-colors hover:bg-white/10"
              >
                {volume === 0 ? <VolumeX className="h-4 w-4 text-red-500" /> : <Volume2 className="h-4 w-4" />}
              </button>
              <input
                type="range"
                min="0"
                max="1"
                step="0.1"
                value={volume}
                onChange={(e) => setVolume(parseFloat(e.target.value))}
                className={cn(
                  "h-1.5 cursor-pointer appearance-none rounded-full bg-white/10 accent-blue-500",
                  isMain ? "w-24" : "min-w-0 flex-1",
                )}
              />
            </div>
          </div>
        </div>
      )}

      {/* Speaking border highlighting */}
      {participant.isSpeaking && (
        <div className={cn(
            "absolute inset-0 pointer-events-none z-30 transition-all duration-500 border-blue-500/60 shadow-[inset_0_0_40px_rgba(59,130,246,0.2)]",
            isMain ? "border-[8px]" : "border-4 rounded-3xl"
        )} />
      )}
    </div>
  );
}

interface ControlButtonProps {
  icon: any;
  label: string;
  active?: boolean;
  onClick: () => void;
  isMain?: boolean;
  variant?: "secondary" | "danger";
}

function ControlButton({ icon: Icon, label, active, onClick, isMain, variant = "secondary" }: ControlButtonProps) {
  return (
    <div className="flex flex-col items-center gap-1 sm:gap-2">
      <button
        type="button"
        onClick={onClick}
        className={cn(
          "relative flex h-11 w-11 items-center justify-center rounded-xl transition-all duration-200 active:scale-95 sm:h-14 sm:w-14 sm:rounded-[22px]",
          isMain
            ? "border-none bg-blue-600 text-white shadow-[0_10px_24px_rgba(37,99,235,0.35)] hover:bg-blue-500 sm:shadow-[0_15px_30px_rgba(37,99,235,0.4)]"
            : "border border-white/10 bg-white/10 text-white/70 hover:bg-white/15 hover:text-white",
          !isMain && active && "border-blue-500/40 bg-white/15 text-blue-300",
          variant === "danger" &&
            "border-red-500/30 bg-red-500/15 text-red-400 hover:bg-red-600 hover:text-white",
        )}
      >
        <Icon className={cn(isMain ? "h-5 w-5 sm:h-7 sm:w-7" : "h-4 w-4 sm:h-6 sm:w-6")} />
      </button>
      <span className="max-w-[4.5rem] truncate text-center text-[8px] font-bold uppercase tracking-wide text-white/35 sm:max-w-none sm:text-[9px] sm:tracking-[0.12em]">
        {label}
      </span>
    </div>
  );
}
