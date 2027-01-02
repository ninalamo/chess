"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Chess, type Square } from "chess.js";
import { ArrowLeft, Check, Clock, Copy, MessageCircle, Mic, MicOff, Music, Phone, Play, RotateCcw, Video, VideoOff, Volume2, VolumeX } from "lucide-react";
import { ChessBoard } from "@/components/ChessBoard";
import { getPokemonName, getPokemonSpriteUrl } from "@/lib/pokemon";
import {
  playCaptureSound,
  playCheckSound,
  playGameOverSound,
  playMoveSound,
  playPokemonCry,
  startBackgroundMusic,
  stopBackgroundMusic,
} from "@/lib/sound";
import { getPlayerAlias, getServerPlayerIdentity, getSupabaseClient } from "@/lib/supabase";
import type { GameRecord, GameStatus, PieceKey, PlayerColor } from "@/types/game";

const TURN_SECONDS = 30;
const GRACE_SECONDS = 10;

function computeNextStatus(chess: Chess): GameStatus {
  if (chess.isCheckmate()) return "checkmate";
  if (chess.isStalemate()) return "stalemate";
  if (chess.isDraw()) return "draw";
  return "active";
}

function GameRoomContent() {
  const params = useParams<{ code: string }>();
  const roomCode = (params?.code ?? "").toUpperCase();

  const [game, setGame] = useState<GameRecord | null>(null);
  const [playerId, setPlayerId] = useState<string>("");
  const [myAlias] = useState<string>(() => getPlayerAlias());
  const [presentAliases, setPresentAliases] = useState<Record<string, string>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [rivalJoinedNotice, setRivalJoinedNotice] = useState<string | null>(null);
  const [sfxEnabled, setSfxEnabled] = useState(true);
  const [musicEnabled, setMusicEnabled] = useState(false);
  const [timerEnabled, setTimerEnabled] = useState(true);
  const [secondsLeft, setSecondsLeft] = useState(TURN_SECONDS);
  const [inGracePeriod, setInGracePeriod] = useState(false);
  const [autoMoveNotice, setAutoMoveNotice] = useState<string | null>(null);
  const [resetNotice, setResetNotice] = useState<string | null>(null);
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [voiceMuted, setVoiceMuted] = useState(false);
  const [cameraEnabled, setCameraEnabled] = useState(false);
  const [cameraMuted, setCameraMuted] = useState(false);
  const [remoteCameraEnabled, setRemoteCameraEnabled] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState("Voice Chat");
  const [callState, setCallState] = useState<
    "idle" | "ringing" | "incoming" | "connected"
  >("idle");
  const [incomingCallerName, setIncomingCallerName] = useState("Trainer");
  const [chatOpen, setChatOpen] = useState(false);
  const [chatDraft, setChatDraft] = useState("");
  const [chatUnread, setChatUnread] = useState(0);
  const [chatStatus, setChatStatus] = useState("Disconnected");
  const [chatMessages, setChatMessages] = useState<
    Array<{ id: string; senderId: string; text: string; sentAt: number }>
  >([]);
  const [presentPlayerIds, setPresentPlayerIds] = useState<string[]>([]);
  const [showMatchControls, setShowMatchControls] = useState(false);
  const [attackCutScene, setAttackCutScene] = useState<{
    attackerPokemonId: number;
    defenderPokemonId: number;
  } | null>(null);
  const autoMovedForFenRef = useRef<string | null>(null);
  const moveInFlightRef = useRef(false);
  const startInFlightRef = useRef(false);
  const bothPlayersJoinedRef = useRef(false);
  const gameRef = useRef<GameRecord | null>(null);
  const localVoiceStreamRef = useRef<MediaStream | null>(null);
  const peerConnectionRef = useRef<RTCPeerConnection | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoStreamRef = useRef<MediaStream | null>(null);
  const voiceSignalHandlerRef = useRef<((payload: Record<string, unknown>) => void) | null>(null);
  const callTimeoutRef = useRef<number | null>(null);
  const channelRef = useRef<ReturnType<
    ReturnType<typeof getSupabaseClient>["channel"]
  > | null>(null);
  const chatChannelReadyRef = useRef(false);
  const chatOpenRef = useRef(false);

  useEffect(() => {
    return () => {
      stopBackgroundMusic();
    };
  }, []);

  const toggleMusic = () => {
    if (musicEnabled) {
      stopBackgroundMusic();
      setMusicEnabled(false);
    } else {
      startBackgroundMusic();
      setMusicEnabled(true);
    }
  };

  useEffect(() => {
    void getServerPlayerIdentity()
      .then(setPlayerId)
      .catch(() => setError("Could not establish player identity."));
  }, []);

  useEffect(() => {
    if (!roomCode) return;

    let isMounted = true;
    const supabase = getSupabaseClient();

    async function loadRoom() {
      setIsLoading(true);
      setError(null);
      const { data, error: fetchError } = await supabase
        .from("games")
        .select("*")
        .eq("room_code", roomCode)
        .maybeSingle();

      if (!isMounted) return;

      if (fetchError) {
        setError(fetchError.message);
      } else if (!data) {
        setError(`Room "${roomCode}" not found.`);
      } else {
        bothPlayersJoinedRef.current = Boolean(
          data.white_player_id && data.black_player_id
        );
        const loadedGame = data as GameRecord;
        gameRef.current = loadedGame;
        if (loadedGame.last_move?.reset && loadedGame.last_move.winner) {
          setResetNotice(
            `Game reset. Trainer ${loadedGame.last_move.winner === "w" ? "White" : "Black"} wins.`
          );
        }
        setGame(loadedGame);
      }
      setIsLoading(false);
    }

    loadRoom();

    const channel = supabase
      .channel(`game-room-${roomCode}`, {
        config: {
          presence: {
            key: playerId || "spectator",
          },
        },
      })
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "games",
          filter: `room_code=eq.${roomCode}`,
        },
        (payload) => {
          const nextGame = payload.new as GameRecord;
          const nextBothJoined = Boolean(
            nextGame.white_player_id && nextGame.black_player_id
          );
          if (nextBothJoined && !bothPlayersJoinedRef.current) {
            setRivalJoinedNotice(
              "A rival Trainer joined the arena. The battle is ready!"
            );
          }
          bothPlayersJoinedRef.current = nextBothJoined;
          gameRef.current = nextGame;
          if (nextGame.last_move?.reset && nextGame.last_move.winner) {
            setResetNotice(
              `Game reset. Trainer ${nextGame.last_move.winner === "w" ? "White" : "Black"} wins.`
            );
          }
          setGame(nextGame);
          const capture = nextGame.last_move;
          if (
            capture?.captured &&
            capture.attackerPokemonId &&
            capture.defenderPokemonId
          ) {
            setAttackCutScene({
              attackerPokemonId: capture.attackerPokemonId,
              defenderPokemonId: capture.defenderPokemonId,
            });
          }
        }
      )
      .on("presence", { event: "sync" }, () => {
        const state = channel.presenceState<{ alias?: string }>();
        setPresentPlayerIds(Object.keys(state));
        const aliases: Record<string, string> = {};
        for (const [id, entries] of Object.entries(state)) {
          const name = entries[0]?.alias?.trim();
          if (name) aliases[id] = name;
        }
        setPresentAliases(aliases);
      })
      .on("broadcast", { event: "timer_toggle" }, ({ payload }) => {
        const enabled = Boolean(
          (payload as { enabled?: boolean } | null)?.enabled
        );
        setTimerEnabled(enabled);
        if (enabled) {
          setSecondsLeft(TURN_SECONDS);
          setInGracePeriod(false);
        }
      })
      .on("broadcast", { event: "voice_signal" }, ({ payload }) => {
        voiceSignalHandlerRef.current?.(payload as Record<string, unknown>);
      })
      .on("broadcast", { event: "chat_message" }, ({ payload }) => {
        const message = payload as {
          from?: string;
          to?: string;
          text?: string;
          sentAt?: number;
        };
        if (
          !playerId ||
          !gameRef.current ||
          message.to !== playerId ||
          typeof message.from !== "string" ||
          (message.from !== gameRef.current.white_player_id &&
            message.from !== gameRef.current.black_player_id) ||
          message.from === playerId ||
          typeof message.text !== "string"
        ) {
          return;
        }
        const senderId = message.from;
        const text = message.text.trim().slice(0, 300);
        if (!text) return;
        setChatMessages((current) => [
          ...current.slice(-49),
          {
            id: `${message.sentAt ?? Date.now()}-${senderId}`,
            senderId,
            text,
            sentAt: message.sentAt ?? Date.now(),
          },
        ]);
        setChatUnread((current) => (chatOpenRef.current ? current : current + 1));
      })
      .subscribe(async (status) => {
        chatChannelReadyRef.current = status === "SUBSCRIBED";
        if (status === "SUBSCRIBED") {
          setChatStatus("Connected");
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          setChatStatus("Connection failed");
        } else if (status === "CLOSED") {
          setChatStatus("Disconnected");
        }
        if (status === "SUBSCRIBED" && playerId) {
          await channel.track({
            online_at: new Date().toISOString(),
            alias: myAlias || undefined,
          });
        }
      });

    channelRef.current = channel;

    return () => {
      isMounted = false;
      chatChannelReadyRef.current = false;
      channelRef.current = null;
      supabase.removeChannel(channel);
    };
  }, [roomCode, playerId, myAlias]);

  const playerColor: PlayerColor | null = useMemo(() => {
    if (!game || !playerId) return null;
    if (game.white_player_id === playerId) return "w";
    if (game.black_player_id === playerId) return "b";
    return null;
  }, [game, playerId]);

  const chessInstance = useMemo(() => {
    const c = new Chess();
    if (game?.fen) {
      try {
        c.load(game.fen);
      } catch {
        // Keep starting position
      }
    }
    return c;
  }, [game?.fen]);

  const isMyTurn =
    Boolean(game) &&
    game?.status === "active" &&
    playerColor !== null &&
    game.turn === playerColor;

  const bothPlayersJoined = Boolean(
    game?.white_player_id && game?.black_player_id
  );

  const sendVoiceSignal = (payload: Record<string, unknown>) => {
    channelRef.current?.send({
      type: "broadcast",
      event: "voice_signal",
      payload: {
        ...payload,
        from: playerId,
      },
    });
  };

  const createVoicePeer = () => {
    if (peerConnectionRef.current) return peerConnectionRef.current;

    const peer = new RTCPeerConnection({
      iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
    });
    peer.onicecandidate = (event) => {
      if (event.candidate) {
        sendVoiceSignal({
          type: "candidate",
          candidate: event.candidate.toJSON(),
          to: playerId === game?.white_player_id ? game?.black_player_id : game?.white_player_id,
        });
      }
    };
    peer.ontrack = (event) => {
      const stream = event.streams[0] ?? null;
      if (!stream) return;
      if (event.track.kind === "audio" && remoteAudioRef.current) {
        remoteAudioRef.current.srcObject = stream;
        void remoteAudioRef.current.play().catch(() => undefined);
      }
      if (event.track.kind === "video" && remoteVideoRef.current) {
        remoteVideoStreamRef.current = stream;
        setRemoteCameraEnabled(true);
        remoteVideoRef.current.srcObject = stream;
        void remoteVideoRef.current.play().catch(() => undefined);
      }
      if (event.track.kind === "video") {
        remoteVideoStreamRef.current = stream;
        setRemoteCameraEnabled(true);
      }
    };
    peer.onconnectionstatechange = () => {
      if (peer.connectionState === "connected") {
        setVoiceStatus("Connected");
      } else if (peer.connectionState === "disconnected") {
        setVoiceStatus("Rival disconnected");
      } else if (peer.connectionState === "failed") {
        setVoiceStatus("Connection failed");
      }
    };

    localVoiceStreamRef.current?.getTracks().forEach((track) => {
      if (track.kind === "audio") {
        track.enabled = !voiceMuted;
      }
      peer.addTrack(track, localVoiceStreamRef.current as MediaStream);
    });
    peerConnectionRef.current = peer;
    return peer;
  };

  const createVoiceOffer = async (target: string) => {
    if (!voiceEnabled || !playerId) return;
    const peer = createVoicePeer();
    if (peer.signalingState !== "stable") return;
    const offer = await peer.createOffer();
    await peer.setLocalDescription(offer);
    sendVoiceSignal({
      type: "offer",
      description: peer.localDescription?.toJSON(),
      to: target,
    });
  };

  useEffect(() => {
    voiceSignalHandlerRef.current = (payload) => {
      if (payload.to && payload.to !== playerId) return;
      if (!payload.from || payload.from === playerId) return;

      if (payload.type === "call_invite") {
        setIncomingCallerName(
          payload.from === game?.white_player_id
            ? presentAliases[payload.from as string] || "Trainer White"
            : presentAliases[payload.from as string] || "Trainer Black"
        );
        setCallState("incoming");
        setVoiceStatus("Incoming call");
        if (callTimeoutRef.current) window.clearTimeout(callTimeoutRef.current);
        callTimeoutRef.current = window.setTimeout(() => {
          sendVoiceSignal({ type: "call_cancel", to: String(payload.from) });
          setCallState("idle");
          setVoiceStatus("Call missed");
        }, 20000);
      }

      if (payload.type === "call_decline") {
        if (callTimeoutRef.current) window.clearTimeout(callTimeoutRef.current);
        disableVoiceChat();
        setVoiceStatus("Call declined");
        setCallState("idle");
      }

      if (payload.type === "call_cancel") {
        setCallState("idle");
        setVoiceStatus("Call missed");
      }

      if (payload.type === "call_end") {
        disableVoiceChat();
        setCallState("idle");
        setVoiceStatus("Call ended");
      }

      if (payload.type === "call_answer") {
        if (callTimeoutRef.current) window.clearTimeout(callTimeoutRef.current);
        setCallState("connected");
        setVoiceEnabled(true);
        setVoiceStatus("Connected");
        if (payload.withVideo === true) setRemoteCameraEnabled(true);
        void createVoiceOffer(String(payload.from));
      }

      if (payload.type === "offer" && payload.description) {
        void (async () => {
          const peer = createVoicePeer();
          await peer.setRemoteDescription(
            payload.description as RTCSessionDescriptionInit
          );
          const answer = await peer.createAnswer();
          await peer.setLocalDescription(answer);
          sendVoiceSignal({
            type: "answer",
            description: peer.localDescription?.toJSON(),
            to: String(payload.from),
          });
        })().catch(() => setVoiceStatus("Connection failed"));
      }

      if (payload.type === "answer" && payload.description) {
        void (async () => {
          const peer = peerConnectionRef.current;
          if (!peer) return;
          await peer.setRemoteDescription(
            payload.description as RTCSessionDescriptionInit
          );
        })().catch(() => setVoiceStatus("Connection failed"));
      }

      if (payload.type === "candidate" && payload.candidate) {
        void peerConnectionRef.current
          ?.addIceCandidate(payload.candidate as RTCIceCandidateInit)
          .catch(() => undefined);
      }
    };
    return () => {
      voiceSignalHandlerRef.current = null;
    };
  }, [voiceEnabled, playerId, playerColor, game, presentAliases]);

  const enableVoiceChat = async (withCamera = false) => {
    if (!bothPlayersJoined || !playerColor) {
      setError("Voice chat is available after both Trainers join.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: withCamera
          ? {
              width: { ideal: 640 },
              height: { ideal: 360 },
              facingMode: "user",
            }
          : false,
      });
      localVoiceStreamRef.current = stream;
      if (withCamera && localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
        void localVideoRef.current.play().catch(() => undefined);
      }
      localVoiceStreamRef.current.getAudioTracks().forEach((track) => {
        track.enabled = true;
      });
      if (withCamera && localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
        void localVideoRef.current.play().catch(() => undefined);
      }
      setVoiceMuted(false);
      setCameraEnabled(withCamera);
      setCameraMuted(false);
      setVoiceEnabled(false);
      setCallState("ringing");
      setVoiceStatus("Ringing…");
      const target =
        playerId === game?.white_player_id
          ? game?.black_player_id
          : game?.white_player_id;
      if (!target) throw new Error("Opponent unavailable");
      sendVoiceSignal({ type: "call_invite", to: target });
      if (callTimeoutRef.current) window.clearTimeout(callTimeoutRef.current);
      callTimeoutRef.current = window.setTimeout(() => {
        sendVoiceSignal({ type: "call_cancel", to: target });
        disableVoiceChat();
        setCallState("idle");
        setVoiceStatus("No answer");
      }, 20000);
    } catch {
      setVoiceStatus("Microphone unavailable");
      setError("Microphone access was denied or unavailable.");
    }
  };

  const answerIncomingCall = async (withVideo = false) => {
    if (!bothPlayersJoined || !playerColor) return;
    if (callTimeoutRef.current) {
      window.clearTimeout(callTimeoutRef.current);
      callTimeoutRef.current = null;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: withVideo
          ? {
              width: { ideal: 640 },
              height: { ideal: 360 },
              facingMode: "user",
            }
          : false,
      });
      stream.getAudioTracks().forEach((track) => {
        track.enabled = true;
      });
      localVoiceStreamRef.current = stream;
      if (withVideo && localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
        void localVideoRef.current.play().catch(() => undefined);
      }
      setVoiceMuted(false);
      setCameraEnabled(withVideo);
      setCameraMuted(false);
      setVoiceEnabled(true);
      setCallState("connected");
      setVoiceStatus("Connected");

      const callerId =
        playerId === game?.white_player_id
          ? game?.black_player_id
          : game?.white_player_id;
      if (callerId) {
        sendVoiceSignal({
          type: "call_answer",
          to: callerId,
          withVideo,
        });
      }
    } catch {
      setCallState("idle");
      setVoiceStatus("Microphone unavailable");
      setError("Microphone access was denied or unavailable.");
    }
  };

  const declineIncomingCall = () => {
    if (callTimeoutRef.current) {
      window.clearTimeout(callTimeoutRef.current);
      callTimeoutRef.current = null;
    }
    const callerId =
      playerId === game?.white_player_id
        ? game?.black_player_id
        : game?.white_player_id;
    if (callerId) {
      sendVoiceSignal({ type: "call_decline", to: callerId });
    }
    setCallState("idle");
    setVoiceStatus("Call declined");
  };

  const enableCameraChat = async () => {
    if (!bothPlayersJoined || !playerColor || !voiceEnabled) {
      setError("Join voice chat before enabling the camera.");
      return;
    }
    try {
      const videoStream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 640 },
          height: { ideal: 360 },
          facingMode: "user",
        },
        audio: false,
      });
      const videoTrack = videoStream.getVideoTracks()[0];
      if (!videoTrack) throw new Error("No camera track available");

      localVoiceStreamRef.current?.getVideoTracks().forEach((track) => track.stop());
      localVoiceStreamRef.current?.addTrack(videoTrack);
      localVoiceStreamRef.current?.getAudioTracks().forEach((track) => {
        track.enabled = !voiceMuted;
      });
      peerConnectionRef.current?.getSenders()
        .filter((sender) => sender.track?.kind === "audio")
        .forEach((sender) => {
          if (sender.track) sender.track.enabled = !voiceMuted;
        });

      if (localVideoRef.current) {
        localVideoRef.current.srcObject = localVoiceStreamRef.current;
        void localVideoRef.current.play().catch(() => undefined);
      }

      const peer = peerConnectionRef.current;
      if (peer) {
        peer.getSenders()
          .filter((sender) => sender.track?.kind === "video")
          .forEach((sender) => {
            void sender.replaceTrack(videoTrack);
          });
        if (!peer.getSenders().some((sender) => sender.track?.kind === "video")) {
          peer.addTrack(videoTrack, localVoiceStreamRef.current as MediaStream);
        }
        const offer = await peer.createOffer();
        await peer.setLocalDescription(offer);
        const target =
          playerId === game?.white_player_id
            ? game?.black_player_id
            : game?.white_player_id;
        if (target) {
          sendVoiceSignal({
            type: "offer",
            description: peer.localDescription?.toJSON(),
            to: target,
          });
        }
      }

      setCameraEnabled(true);
      setCameraMuted(false);
      setVoiceStatus("Connected");
    } catch {
      setCameraMuted(false);
      setCameraEnabled(false);
      setError("Camera access was denied or unavailable.");
    }
  };

  const disableVoiceChat = () => {
    if (callTimeoutRef.current) {
      window.clearTimeout(callTimeoutRef.current);
      callTimeoutRef.current = null;
    }
    localVoiceStreamRef.current?.getTracks().forEach((track) => track.stop());
    localVoiceStreamRef.current = null;
    peerConnectionRef.current?.close();
    peerConnectionRef.current = null;
    if (remoteAudioRef.current) remoteAudioRef.current.srcObject = null;
    if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
    if (localVideoRef.current) localVideoRef.current.srcObject = null;
    remoteVideoStreamRef.current = null;
    setVoiceMuted(false);
    setCameraEnabled(false);
    setCameraMuted(false);
    setRemoteCameraEnabled(false);
    setVoiceEnabled(false);
    setVoiceStatus("Voice Chat");
    setCallState("idle");
  };

  const endActiveCall = () => {
    const target =
      playerId === game?.white_player_id
        ? game?.black_player_id
        : game?.white_player_id;
    if (target) sendVoiceSignal({ type: "call_end", to: target });
    disableVoiceChat();
    setVoiceStatus("Call ended");
  };

  const toggleVoiceMute = () => {
    const nextMuted = !voiceMuted;
    localVoiceStreamRef.current?.getAudioTracks().forEach((track) => {
      track.enabled = !nextMuted;
    });
    setVoiceMuted(nextMuted);
  };

  const toggleCamera = () => {
    if (!cameraEnabled) return;
    const nextMuted = !cameraMuted;
    localVoiceStreamRef.current?.getVideoTracks().forEach((track) => {
      track.enabled = !nextMuted;
    });
    setCameraMuted(nextMuted);
  };

  useEffect(() => {
    if (cameraEnabled && localVideoRef.current && localVoiceStreamRef.current) {
      localVideoRef.current.srcObject = localVoiceStreamRef.current;
      void localVideoRef.current.play().catch(() => undefined);
    }
  }, [cameraEnabled, chatOpen]);

  useEffect(() => {
    if (remoteCameraEnabled && remoteVideoRef.current && remoteVideoStreamRef.current) {
      remoteVideoRef.current.srcObject = remoteVideoStreamRef.current;
      void remoteVideoRef.current.play().catch(() => undefined);
    }
  }, [remoteCameraEnabled, chatOpen]);

  useEffect(() => {
    return () => {
      localVoiceStreamRef.current?.getTracks().forEach((track) => track.stop());
      peerConnectionRef.current?.close();
    };
  }, []);

  const opponentId = useMemo(() => {
    if (!game || !playerColor) return null;
    return playerColor === "w" ? game.black_player_id : game.white_player_id;
  }, [game, playerColor]);

  const sendChatMessage = async () => {
    const text = chatDraft.trim().slice(0, 300);
    if (!text || !playerId || !opponentId || !playerColor) return;
    if (!chatChannelReadyRef.current || !channelRef.current) {
      setChatStatus("Connection failed");
      setError("Chat is not connected yet. Wait a moment and try again.");
      return;
    }
    const sentAt = Date.now();
    const sendResult = await channelRef.current.send({
      type: "broadcast",
      event: "chat_message",
      payload: {
        from: playerId,
        to: opponentId,
        text,
        sentAt,
      },
    });
    if (sendResult !== "ok") {
      setChatStatus("Connection failed");
      setError("Chat message could not be delivered.");
      return;
    }
    setChatMessages((current) => [
      ...current.slice(-49),
      {
        id: `${sentAt}-${playerId}`,
        senderId: playerId,
        text,
        sentAt,
      },
    ]);
    setChatDraft("");
  };

  const toggleChat = () => {
    setChatOpen((current) => {
      const next = !current;
      chatOpenRef.current = next;
      if (next) setChatUnread(0);
      return next;
    });
  };

  const opponentLeft = Boolean(
    game &&
      (game.status === "waiting" || game.status === "active") &&
      bothPlayersJoined &&
      opponentId &&
      presentPlayerIds.length > 0 &&
      !presentPlayerIds.includes(opponentId)
  );

  const statusText = useMemo(() => {
    if (!game) return "";
    if (game.status === "waiting") {
      return bothPlayersJoined
        ? "Both Trainers Ready — Waiting for Host to start the battle!"
        : "Waiting for a rival Trainer to join the arena…";
    }
    if (game.status === "checkmate") {
      const winner = game.turn === "w" ? "Black" : "White";
      return `Checkmate! Trainer ${winner} wins the battle!`;
    }
    if (game.status === "stalemate") return "Stalemate! The battle ends in a draw.";
    if (game.status === "draw") return "Draw! Well fought, Trainers.";

    const turnLabel =
      game.turn === "w" ? "Trainer White's Turn" : "Trainer Black's Turn";
    if (chessInstance.inCheck()) {
      return `${turnLabel} — Check!`;
    }
    return turnLabel;
  }, [game, bothPlayersJoined, chessInstance]);

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(roomCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleMove = async (
    from: string,
    to: string,
    promotion?: string,
    reason?: "timeout"
  ) => {
    if (!game || !isMyTurn || moveInFlightRef.current) return;
    moveInFlightRef.current = true;
    if (reason === "timeout") {
      setAutoMoveNotice(
        `Random move played: the ${TURN_SECONDS}-second turn timer and ${GRACE_SECONDS}-second grace period expired. A random legal move was selected for ${playerColor === "w" ? "White" : "Black"}.`
      );
    }
    setError(null);

    const nextChess = new Chess(game.fen);
    const defendingPiece = nextChess.get(to as Square);
    const moveResult = nextChess.move({
      from,
      to,
      promotion: promotion ?? "q",
    });

    if (!moveResult) {
      moveInFlightRef.current = false;
      return;
    }

    let captureDetails:
      | {
          captured: true;
          attackerPokemonId: number;
          defenderPokemonId: number;
        }
      | { captured: false } = { captured: false };

    if (moveResult.captured && defendingPiece) {
      const attackingConfig =
        moveResult.color === "w" ? game.white_config : game.black_config;
      const defendingConfig =
        defendingPiece.color === "w" ? game.white_config : game.black_config;
      const attackerPokemonId =
        attackingConfig[moveResult.piece as PieceKey];
      const defenderPokemonId =
        defendingConfig[defendingPiece.type as PieceKey];

      if (attackerPokemonId && defenderPokemonId) {
        captureDetails = {
          captured: true,
          attackerPokemonId,
          defenderPokemonId,
        };
        setAttackCutScene({
          attackerPokemonId,
          defenderPokemonId,
        });
      }
    }

    if (sfxEnabled) {
      const config = moveResult.color === "w" ? game.white_config : game.black_config;
      const movedPokemonId = config[moveResult.piece as PieceKey];
      if (movedPokemonId) {
        playPokemonCry(movedPokemonId);
      } else {
        playMoveSound();
      }

      if (nextChess.isCheckmate() || nextChess.isStalemate() || nextChess.isDraw()) {
        playGameOverSound();
      } else if (nextChess.inCheck()) {
        playCheckSound();
      } else if (moveResult.captured) {
        playCaptureSound();
      }
    }

    const nextStatus = computeNextStatus(nextChess);
    const nextTurn: PlayerColor = nextChess.turn();
    const nextFen = nextChess.fen();
    const lastMove = { from, to, ...captureDetails };

    // Optimistic update
    setGame({
      ...game,
      fen: nextFen,
      turn: nextTurn,
      status: nextStatus,
      last_move: lastMove,
    });

    try {
      const response = await fetch("/api/games", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          action: "move",
          gameId: game.id,
          from,
          to,
          promotion,
        }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(result.error ?? "Could not save move.");
        // Roll back optimistic state on failure
        setGame(game);
      }
    } catch {
      setError("Could not save move.");
      setGame(game);
    } finally {
      moveInFlightRef.current = false;
    }
  };

  const handleStartGame = async () => {
    if (!game || playerColor !== "w" || !bothPlayersJoined || startInFlightRef.current) return;
    startInFlightRef.current = true;
    setError(null);

    try {
      const response = await fetch("/api/games", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ action: "start", gameId: game.id }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(result.error ?? "Could not start game.");
        return;
      }
      setGame({ ...game, status: "active" });
    } catch {
      setError("Could not start game.");
    } finally {
      startInFlightRef.current = false;
    }
  };

  const handleResetGame = async () => {
    if (!game || !playerColor || !bothPlayersJoined) return;
    if (
      !window.confirm(
        "Reset the board and keep this room open? You will forfeit this match and the other Trainer will win."
      )
    ) {
      return;
    }
    setError(null);

    try {
      const response = await fetch("/api/games", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ action: "reset", gameId: game.id }),
      });
      const result = (await response.json()) as {
        error?: string;
        winner?: PlayerColor;
      };
      if (!response.ok) {
        setError(result.error ?? "Could not reset game.");
        return;
      }
      setResetNotice(
        `Game reset. Trainer ${result.winner === "w" ? "White" : "Black"} wins.`
      );
    } catch {
      setError("Could not reset game.");
    }
  };

  // Reset turn timer whenever the board position or active turn changes
  useEffect(() => {
    setSecondsLeft(TURN_SECONDS);
    setInGracePeriod(false);
  }, [game?.fen, game?.status]);

  useEffect(() => {
    if (!attackCutScene) return;
    const timeout = window.setTimeout(() => {
      setAttackCutScene(null);
    }, 1100);
    return () => window.clearTimeout(timeout);
  }, [attackCutScene]);

  // Countdown tick while game is active and timer is enabled
  useEffect(() => {
    if (!game || game.status !== "active" || !timerEnabled) return;

    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev > 1) return prev - 1;
        if (!inGracePeriod) {
          setInGracePeriod(true);
          return GRACE_SECONDS;
        }
        return 0;
      });
    }, 1000);

  return () => window.clearInterval(timer);
  }, [game, inGracePeriod, timerEnabled]);

  // Execute a random legal move when the grace period expires (active player only)
  useEffect(() => {
    if (
      !game ||
      game.status !== "active" ||
      !timerEnabled ||
      !isMyTurn ||
      !inGracePeriod ||
      secondsLeft > 0
    ) {
      return;
    }

    if (autoMovedForFenRef.current === game.fen) return;
    autoMovedForFenRef.current = game.fen;

    const c = new Chess(game.fen);
    const legalMoves = c.moves({ verbose: true });
    if (legalMoves.length === 0) return;

    const pick = legalMoves[Math.floor(Math.random() * legalMoves.length)];
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void handleMove(pick.from, pick.to, pick.promotion, "timeout");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game, timerEnabled, isMyTurn, inGracePeriod, secondsLeft]);

  useEffect(() => {
    if (!autoMoveNotice) return;
    const timeout = window.setTimeout(() => {
      setAutoMoveNotice(null);
    }, 7000);
    return () => window.clearTimeout(timeout);
  }, [autoMoveNotice]);

  useEffect(() => {
    if (!rivalJoinedNotice) return;
    const timeout = window.setTimeout(() => {
      setRivalJoinedNotice(null);
    }, 8000);
    return () => window.clearTimeout(timeout);
  }, [rivalJoinedNotice]);

  useEffect(() => {
    if (!resetNotice) return;
    const timeout = window.setTimeout(() => {
      setResetNotice(null);
    }, 9000);
    return () => window.clearTimeout(timeout);
  }, [resetNotice]);

  if (isLoading) {
    return (
      <main className="mx-auto flex min-h-screen max-w-2xl items-center justify-center p-6">
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Loading room {roomCode}…
        </p>
      </main>
    );
  }

  if (!game) {
    return (
      <main className="mx-auto flex min-h-screen max-w-lg flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="text-base font-semibold text-red-400">
          {error ?? "Game not found."}
        </p>
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2 text-sm font-bold text-slate-950"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Lobby
        </Link>
      </main>
    );
  }

  if (game.status !== "waiting" && game.status !== "active") {
    const winner =
      game.status === "checkmate"
        ? game.turn === "w"
          ? "Black"
          : "White"
        : null;
    return (
      <main className="relative flex min-h-screen w-full items-center justify-center bg-slate-950 p-6 text-center text-slate-100">
        <div className="w-full max-w-md rounded-2xl border border-slate-700/80 bg-slate-900/80 p-8 shadow-2xl">
          <h1 className="text-2xl font-extrabold text-amber-300">
            {winner ? `Trainer ${winner} Wins!` : "Arena Closed"}
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            Room{" "}
            <span className="font-mono font-bold tracking-widest text-white">
              {roomCode}
            </span>{" "}
            {winner
              ? "ended by forfeit. The arena is closed."
              : `has ended (${game.status}) and can no longer be accessed.`}
          </p>
          <Link
            href="/"
            className="mt-6 inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-5 py-2.5 text-sm font-bold text-white shadow-lg transition hover:bg-red-500"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Lobby
          </Link>
        </div>
      </main>
    );
  }

  const roleLabel =
    playerColor === "w"
      ? "Trainer White"
      : playerColor === "b"
      ? "Trainer Black"
      : "Spectator";

  const myColor: PlayerColor = playerColor === "b" ? "b" : "w";
  const oppColor: PlayerColor = myColor === "w" ? "b" : "w";
  const myKingId =
    myColor === "w" ? game.white_config.k : game.black_config.k;
  const oppKingId =
    oppColor === "w" ? game.white_config.k : game.black_config.k;
  const isOppTurn = game.status === "active" && game.turn === oppColor;

  const myDisplayName =
    myAlias.trim() ||
    (playerColor === "w"
      ? "Trainer White"
      : playerColor === "b"
      ? "Trainer Black"
      : "Spectator");
  const oppDisplayName =
    (opponentId && presentAliases[opponentId]) ||
    (oppColor === "w" ? "Trainer White" : "Trainer Black");

  return (
    <main className="relative min-h-screen w-full overflow-x-hidden bg-[#f5f5f7] px-2 py-2 text-[#1d1d1f] sm:px-3 sm:py-3 lg:px-4">
      <audio ref={remoteAudioRef} autoPlay playsInline />
      {(cameraEnabled || remoteCameraEnabled) && (
        <div className="fixed left-2 top-[5.25rem] z-[45] flex flex-col gap-2 sm:left-3 lg:left-4">
          {remoteCameraEnabled && (
            <video
              ref={remoteVideoRef}
              autoPlay
              playsInline
              className="h-32 w-44 rounded-xl border-2 border-emerald-400 bg-slate-950 object-contain shadow-2xl sm:h-40 sm:w-60"
            />
          )}
          {cameraEnabled && (
            <video
              ref={localVideoRef}
              autoPlay
              muted
              playsInline
              className="h-20 w-32 self-end rounded-xl border-2 border-slate-800 bg-slate-950 object-contain shadow-2xl sm:h-24 sm:w-36"
            />
          )}
        </div>
      )}
      {playerColor && (
        <>
          {chatOpen && (
            <section
              aria-label="Player chat"
              className="fixed bottom-[4.25rem] right-3 z-50 flex h-[29rem] w-[calc(100vw-1.5rem)] max-w-[24rem] flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-950 text-slate-100 shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-slate-800 px-3 py-2.5">
                <div>
                  <h2 className="text-sm font-bold">{oppDisplayName}</h2>
                  <p className="text-[11px] text-slate-400">
                    {chatStatus !== "Connected"
                      ? chatStatus
                      : voiceEnabled
                      ? voiceStatus
                      : bothPlayersJoined
                      ? "Private Trainer Chat"
                      : "Waiting for a rival"}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  {voiceEnabled ? (
                    <>
                      <button
                        type="button"
                        onClick={toggleVoiceMute}
                        title={voiceMuted ? "Unmute microphone" : "Mute microphone"}
                        className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-800 text-slate-200 transition hover:bg-slate-700"
                        aria-label={voiceMuted ? "Unmute microphone" : "Mute microphone"}
                      >
                        {voiceMuted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                      </button>
                      {cameraEnabled ? (
                        <button
                          type="button"
                          onClick={toggleCamera}
                          title={cameraMuted ? "Turn camera on" : "Turn camera off"}
                          className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-800 text-sky-200 transition hover:bg-slate-700"
                          aria-label={cameraMuted ? "Turn camera on" : "Turn camera off"}
                        >
                          {cameraMuted ? <VideoOff className="h-4 w-4" /> : <Video className="h-4 w-4" />}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void enableCameraChat()}
                          title="Start camera chat"
                          className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-800 text-sky-200 transition hover:bg-slate-700"
                          aria-label="Start camera chat"
                        >
                          <Video className="h-4 w-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={endActiveCall}
                        title="End call"
                        className="flex h-8 w-8 items-center justify-center rounded-full bg-red-500/20 text-red-200 transition hover:bg-red-500/30"
                        aria-label="End call"
                      >
                        <Phone className="h-4 w-4" />
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => void enableVoiceChat(false)}
                        disabled={!bothPlayersJoined}
                        title="Start call with voice"
                        className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-800 text-sky-200 transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
                        aria-label="Start call"
                      >
                        <Phone className="h-4 w-4" />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={toggleChat}
                    className="ml-1 rounded-lg px-1.5 py-1 text-lg text-slate-400 transition hover:bg-slate-800 hover:text-white"
                    aria-label="Close chat"
                  >
                    ×
                  </button>
                </div>
              </div>

              <div className="flex-1 space-y-2 overflow-y-auto px-3 py-3">
                {chatMessages.length === 0 ? (
                  <p className="py-8 text-center text-xs text-slate-500">
                    No messages yet.
                  </p>
                ) : (
                  chatMessages.map((message) => {
                    const mine = message.senderId === playerId;
                    return (
                      <div
                        key={message.id}
                        className={`flex ${mine ? "justify-end" : "justify-start"}`}
                      >
                        <div
                          className={`max-w-[82%] rounded-2xl px-3 py-2 text-xs leading-5 ${
                            mine
                              ? "rounded-br-sm bg-sky-600 text-white"
                              : "rounded-bl-sm bg-slate-800 text-slate-100"
                          }`}
                        >
                          {message.text}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  void sendChatMessage();
                }}
                className="flex gap-2 border-t border-slate-800 p-2"
              >
                <input
                  value={chatDraft}
                  onChange={(event) => setChatDraft(event.target.value)}
                  maxLength={300}
                  disabled={!bothPlayersJoined}
                  placeholder={
                    bothPlayersJoined ? "Message your rival…" : "Waiting for rival…"
                  }
                  className="min-w-0 flex-1 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white outline-none placeholder:text-slate-500 focus:border-sky-400"
                />
                <button
                  type="submit"
                  disabled={!bothPlayersJoined || !chatDraft.trim()}
                  className="rounded-xl bg-sky-600 px-3 py-2 text-xs font-bold text-white transition hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Send
                </button>
              </form>
            </section>
          )}

          <button
            type="button"
            onClick={toggleChat}
            className="fixed bottom-3 right-3 z-40 inline-flex min-h-11 items-center gap-2 rounded-full border border-slate-700 bg-slate-950 px-4 py-2 text-xs font-bold text-white shadow-2xl transition hover:border-sky-400"
            aria-expanded={chatOpen}
          >
            <MessageCircle className="h-4 w-4 text-sky-300" />
            Chat
            {chatUnread > 0 && (
              <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] text-white">
                {chatUnread > 9 ? "9+" : chatUnread}
              </span>
            )}
          </button>
        </>
      )}
      <div className="relative mx-auto flex w-full max-w-none flex-col gap-2 sm:gap-3">
        {/* Compact floating match controls */}
        <div className="sticky top-2 z-40 flex items-center justify-between gap-2 rounded-[1.25rem] border border-white/80 bg-white/85 px-3 py-2 shadow-[0_8px_30px_rgba(15,23,42,0.08)] backdrop-blur-xl sm:px-4">
          <Link
            href="/"
            className="inline-flex shrink-0 items-center gap-1.5 text-xs font-semibold text-slate-600 transition hover:text-[#1d1d1f] sm:text-sm"
          >
            <ArrowLeft className="h-4 w-4" />
            Lobby
          </Link>

          <div className="flex items-center gap-1.5">
            <span className="hidden rounded-lg border border-amber-400/30 bg-slate-900 px-2 py-1 font-mono text-xs font-bold tracking-[0.16em] text-amber-300 sm:inline">
              {roomCode}
            </span>
            <button
              type="button"
              onClick={() => setShowMatchControls((current) => !current)}
              aria-expanded={showMatchControls}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs font-semibold text-slate-200 transition hover:border-slate-500"
            >
              <Music className="h-3.5 w-3.5" />
              <span className="hidden xs:inline sm:inline">Controls</span>
            </button>
          </div>

          {showMatchControls && (
          <div className="absolute right-0 top-full mt-2 flex max-w-[calc(100vw-1rem)] flex-wrap justify-end gap-2 rounded-xl border border-slate-700 bg-slate-950/95 p-2 shadow-2xl backdrop-blur">
            {playerColor === "w" ? (
              <button
                type="button"
                onClick={() => {
                  const next = !timerEnabled;
                  setTimerEnabled(next);
                  if (next) {
                    setSecondsLeft(TURN_SECONDS);
                    setInGracePeriod(false);
                  }
                  void channelRef.current?.send({
                    type: "broadcast",
                    event: "timer_toggle",
                    payload: { enabled: next },
                  });
                }}
                title={timerEnabled ? "Disable turn timer" : "Enable turn timer"}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                  timerEnabled
                    ? "border-emerald-400/50 bg-emerald-500/15 text-emerald-200"
                    : "border-slate-700 bg-slate-800 text-slate-400 hover:bg-slate-700"
                }`}
              >
                <Clock className="h-3.5 w-3.5" />
                {timerEnabled ? "Timer On" : "Timer Off"}
              </button>
            ) : (
              <span
                title="Only the Host can toggle the timer"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/70 px-2.5 py-1 text-xs font-semibold text-slate-400"
              >
                <Clock className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">
                  {timerEnabled ? "Timer On" : "Timer Off"}
                </span>
              </span>
            )}
            <button
              type="button"
              onClick={toggleMusic}
              title={musicEnabled ? "Mute music" : "Play music"}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                musicEnabled
                  ? "border-amber-400/50 bg-amber-400/15 text-amber-200"
                  : "border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700"
              }`}
            >
              <Music className="h-3.5 w-3.5" />
              {musicEnabled ? "Music On" : "Music Off"}
            </button>
            <button
              type="button"
              onClick={() => setSfxEnabled((v) => !v)}
              title={sfxEnabled ? "Mute move sounds" : "Enable move sounds"}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs font-semibold text-slate-200 transition hover:bg-slate-700"
            >
              {sfxEnabled ? (
                <Volume2 className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <VolumeX className="h-3.5 w-3.5 text-slate-400" />
              )}
              SFX
            </button>
            {voiceEnabled ? (
              <>
                <button
                  type="button"
                  onClick={toggleVoiceMute}
                  title={voiceMuted ? "Unmute microphone" : "Mute microphone"}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                    voiceMuted
                      ? "border-slate-700 bg-slate-800 text-slate-400"
                      : "border-emerald-400/50 bg-emerald-500/15 text-emerald-200"
                  }`}
                >
                  {voiceMuted ? (
                    <MicOff className="h-3.5 w-3.5" />
                  ) : (
                    <Mic className="h-3.5 w-3.5" />
                  )}
                  {voiceMuted ? "Mic Muted" : "Mic On"}
                </button>
                {cameraEnabled && (
                  <button
                    type="button"
                    onClick={toggleCamera}
                    title={cameraMuted ? "Turn camera on" : "Turn camera off"}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                      cameraMuted
                        ? "border-slate-700 bg-slate-800 text-slate-400"
                        : "border-sky-400/50 bg-sky-500/15 text-sky-200"
                    }`}
                  >
                    {cameraMuted ? (
                      <VideoOff className="h-3.5 w-3.5" />
                    ) : (
                      <Video className="h-3.5 w-3.5" />
                    )}
                    {cameraMuted ? "Camera Off" : "Camera On"}
                  </button>
                )}
                <button
                  type="button"
                  onClick={endActiveCall}
                  className="inline-flex items-center gap-1 rounded-lg border border-red-400/50 bg-red-500/15 px-2.5 py-1 text-xs font-semibold text-red-200 transition hover:bg-red-500/25"
                >
                  <Phone className="h-3.5 w-3.5" />
                  End Call
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => void enableVoiceChat(false)}
                  disabled={!bothPlayersJoined}
                  title={
                    bothPlayersJoined
                      ? voiceStatus
                      : "Voice chat unlocks when both Trainers join"
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-sky-400/50 bg-sky-500/15 px-2.5 py-1 text-xs font-semibold text-sky-200 transition hover:bg-sky-500/25 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Mic className="h-3.5 w-3.5" />
                  {voiceStatus === "Microphone unavailable"
                    ? "Retry Voice"
                    : "Join Voice"}
                </button>
              </>
            )}
            {bothPlayersJoined && playerColor && (
              <button
                type="button"
                onClick={() => void handleResetGame()}
                title="Reset the board; the other Trainer wins this match"
                className="inline-flex items-center gap-1 rounded-lg border border-amber-400/50 bg-amber-500/15 px-2.5 py-1 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/25"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Game
              </button>
            )}
            <button
              type="button"
              onClick={handleCopyCode}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1 text-xs font-semibold text-slate-100 transition hover:border-amber-400/50 hover:bg-slate-700"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copy Room Code
                </>
              )}
            </button>
          </div>
          )}
        </div>

        {/* Floating match status */}
        <div
          className={`fixed bottom-3 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold shadow-2xl backdrop-blur sm:bottom-auto sm:left-auto sm:right-3 sm:top-20 sm:translate-x-0 sm:text-sm ${
            chessInstance.inCheck() && game.status === "active"
              ? "border-red-500/60 bg-red-950/70 text-red-200"
              : "border-slate-700/80 bg-slate-900/80 text-white"
          }`}
        >
          <span className="max-w-[14rem] truncate sm:max-w-[22rem]">
            {statusText}
          </span>
          {game.status === "active" && (
            <span
              className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-bold tabular-nums ${
                !timerEnabled
                  ? "border-slate-700 bg-slate-800 text-slate-400"
                  : inGracePeriod
                  ? "animate-pulse border-red-400 bg-red-600/30 text-red-100"
                  : secondsLeft <= 10
                  ? "border-amber-400/60 bg-amber-500/20 text-amber-200"
                  : "border-slate-700 bg-slate-800 text-slate-200"
              }`}
            >
              <Clock className="h-3 w-3" />
              {!timerEnabled
                ? "No Limit"
                : inGracePeriod
                ? `+${secondsLeft}s`
                : `${secondsLeft}s`}
            </span>
          )}
          <span className="hidden rounded-full border border-slate-700 bg-slate-800 px-2 py-0.5 text-xs text-amber-200 sm:inline">
            {roleLabel}
          </span>
        </div>

        {opponentLeft && (
          <div
            role="alert"
            className="rounded-xl border border-amber-400/60 bg-amber-950/70 px-4 py-2.5 text-center text-xs font-semibold text-amber-200"
          >
            Your opponent left the arena — waiting for them to rejoin…
          </div>
        )}

        {callState === "incoming" && (
          <div
            role="dialog"
            aria-label="Incoming voice call"
            className="fixed left-1/2 top-20 z-[70] flex w-[calc(100vw-2rem)] max-w-sm -translate-x-1/2 items-center justify-between gap-3 rounded-2xl border border-sky-400/60 bg-slate-950 px-4 py-3 text-white shadow-2xl"
          >
            <div>
              <p className="text-sm font-bold">Incoming call</p>
              <p className="mt-0.5 text-xs text-slate-400">
                {incomingCallerName} is calling
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={declineIncomingCall}
                className="rounded-full bg-red-600 px-3 py-2 text-xs font-bold text-white"
              >
                Decline
              </button>
              <button
                type="button"
                onClick={() => void answerIncomingCall(false)}
                className="rounded-full bg-sky-500 px-3 py-2 text-xs font-bold text-slate-950"
              >
                Answer
              </button>
              <button
                type="button"
                onClick={() => void answerIncomingCall(true)}
                className="rounded-full bg-emerald-500 px-3 py-2 text-xs font-bold text-slate-950"
              >
                Answer with Video
              </button>
            </div>
          </div>
        )}

        {callState === "ringing" && (
          <div
            role="status"
            className="fixed left-1/2 top-20 z-[70] flex -translate-x-1/2 items-center gap-2 rounded-full border border-sky-400/60 bg-slate-950 px-4 py-2 text-xs font-bold text-sky-200 shadow-2xl"
          >
            <span className="h-2 w-2 animate-pulse rounded-full bg-sky-400" />
            Calling {oppDisplayName}…
            <button
              type="button"
              onClick={disableVoiceChat}
              className="ml-1 rounded-full bg-red-600 px-2.5 py-1 text-[10px] text-white"
            >
              Cancel
            </button>
          </div>
        )}

        {rivalJoinedNotice && (
          <div
            role="status"
            aria-live="polite"
            className="rounded-xl border border-emerald-400/60 bg-emerald-950/80 px-4 py-3 text-center text-sm font-bold text-emerald-100 shadow-lg"
          >
            <span aria-hidden="true" className="mr-2">🎉</span>
            {rivalJoinedNotice}
          </div>
        )}

        {resetNotice && (
          <div
            role="status"
            aria-live="polite"
            className="rounded-xl border border-amber-400/60 bg-amber-950/80 px-4 py-3 text-center text-sm font-bold text-amber-100 shadow-lg"
          >
            {resetNotice}
          </div>
        )}

        {game.status === "active" && timerEnabled && inGracePeriod && (
          <div
            role="alert"
            className="animate-pulse rounded-xl border border-red-400/60 bg-red-950/75 px-4 py-2 text-center text-xs font-bold text-red-200"
          >
            {isMyTurn
              ? `Time's up! You have ${secondsLeft}s left before a random move is played for you.`
              : `Opponent's time is up — ${secondsLeft}s grace period remaining.`}
          </div>
        )}

        {autoMoveNotice && (
          <div
            role="status"
            aria-live="polite"
            className="rounded-xl border border-amber-400/50 bg-amber-950/80 px-4 py-3 text-center text-xs font-semibold leading-5 text-amber-100 shadow-lg"
          >
            <span className="mr-1.5 font-black text-amber-300">Auto-move:</span>
            {autoMoveNotice}
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-red-500/40 bg-red-950/60 px-4 py-2 text-xs text-red-200"
          >
            {error}
          </div>
        )}

        {/* Pre-game waiting lobby */}
        {game.status === "waiting" && playerColor && (
          <div className="fixed left-1/2 top-14 z-30 flex -translate-x-1/2 items-center gap-2 rounded-full border border-slate-700 bg-slate-950/90 px-2 py-1.5 shadow-2xl backdrop-blur sm:top-16">
            <span
              className={`h-2 w-2 rounded-full ${
                game.white_player_id ? "bg-emerald-400" : "bg-slate-500"
              }`}
              title="White player"
            />
            <span
              className={`h-2 w-2 rounded-full ${
                game.black_player_id ? "bg-emerald-400" : "bg-slate-500"
              }`}
              title="Black player"
            />
            {playerColor === "w" ? (
              <button
                type="button"
                onClick={handleStartGame}
                disabled={!bothPlayersJoined || game.status !== "waiting"}
                className="inline-flex items-center gap-1 rounded-full bg-red-600 px-3 py-1 text-xs font-bold text-white shadow-lg transition hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Play className="h-3.5 w-3.5" />
                Start
              </button>
            ) : (
              <span className="px-2 text-[11px] font-semibold text-amber-300">
                Waiting for Host
              </span>
            )}
          </div>
        )}

        {/* Gym Battle Court: Opponent HUD + Board + Player HUD */}
        <div
          className={`relative flex flex-col gap-3 transition-[padding] duration-200 ${
            chatOpen ? "lg:pr-[25.5rem]" : ""
          }`}
        >
          {/* Opponent Trainer Battle Card */}
          <div
            className={`flex items-center justify-between gap-3 rounded-[1.25rem] border px-3.5 py-2.5 transition ${
              isOppTurn
                ? "border-[#FFCB05] bg-white shadow-[0_8px_24px_rgba(251,191,36,0.16)]"
                : "border-slate-200 bg-white"
            }`}
          >
            <div className="flex items-center gap-2.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={getPokemonSpriteUrl(oppKingId)}
                alt={getPokemonName(oppKingId)}
                className="h-10 w-10 rounded-full border border-slate-700 bg-slate-800 object-contain p-0.5"
              />
              <div>
                <p className="max-w-[9rem] truncate text-[11px] font-bold text-[#1d1d1f] sm:max-w-none sm:text-xs">
                  {oppDisplayName}
                </p>
                <p className="text-[11px] text-slate-400">
                  Leader: {getPokemonName(oppKingId)}
                </p>
              </div>
            </div>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                isOppTurn
                  ? "bg-amber-400 text-slate-950"
                  : "bg-slate-800 text-slate-400"
              }`}
            >
              {isOppTurn ? "Thinking…" : "Waiting"}
            </span>
          </div>

          {/* Interactive board */}
          <ChessBoard
            fen={game.fen}
            playerColor={playerColor}
            isMyTurn={isMyTurn}
            isInteractive={game.status === "active"}
            whiteConfig={game.white_config}
            blackConfig={game.black_config}
            lastMove={game.last_move}
            onMove={handleMove}
            attackCutScene={attackCutScene}
          />

          {/* Player Trainer Battle Card */}
          <div
            className={`flex items-center justify-between gap-3 rounded-[1.25rem] border px-3.5 py-2.5 transition ${
              isMyTurn
                ? "border-[#4DAD5B] bg-white shadow-[0_8px_24px_rgba(77,173,91,0.14)]"
                : "border-slate-200 bg-white"
            }`}
          >
            <div className="flex items-center gap-2.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={getPokemonSpriteUrl(myKingId)}
                alt={getPokemonName(myKingId)}
                className="h-10 w-10 rounded-full border border-slate-700 bg-slate-800 object-contain p-0.5"
              />
              <div>
                <p className="max-w-[9rem] truncate text-[11px] font-bold text-[#1d1d1f] sm:max-w-none sm:text-xs">
                  {myDisplayName} (You)
                </p>
                <p className="text-[11px] text-slate-400">
                  Leader: {getPokemonName(myKingId)}
                </p>
              </div>
            </div>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                isMyTurn
                  ? "bg-emerald-400 text-slate-950"
                  : "bg-slate-800 text-slate-400"
              }`}
            >
              {isMyTurn ? "Your Move!" : "Standby"}
            </span>
          </div>
        </div>
      </div>
    </main>
  );
}

export default function GameRoomPage() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto flex min-h-screen max-w-2xl items-center justify-center p-6">
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Loading room…
          </p>
        </main>
      }
    >
      <GameRoomContent />
    </Suspense>
  );
}
