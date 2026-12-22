"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Camera,
  CornerUpLeft,
  EyeOff,
  Film,
  Mic,
  Paperclip,
  SendHorizontal,
  Sparkles,
  Square,
  X,
} from "lucide-react";
import { vibrateSelection, vibrateTap } from "@/lib/haptics";

export type SelectedChatMedia = {
  file: File;
  type: "image" | "video" | "audio";
  durationSec?: number;
};

type ReplyMessage = {
  id: number;
  message: string;
};

type Props = {
  onSend: (
    text: string,
    media: SelectedChatMedia | null,
    options?: { viewOnce?: boolean }
  ) => Promise<void>;
  onTyping?: () => void;
  onAiSuggest?: () => void;
  aiLoading?: boolean;
  allowWhisper?: boolean;
  sending: boolean;
  replyingTo: ReplyMessage | null;
  onCancelReply: () => void;
  sendButtonClass?: string;
};

const MAX_VIDEO_SECONDS = 60;
const MAX_AUDIO_SECONDS = 120;
const MAX_MEDIA_BYTES = 50 * 1024 * 1024;
const TARGET_SAMPLE_RATE = 24000;

function getVideoDuration(file: File): Promise<number> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.preload = "metadata";

    const cleanup = () => {
      URL.revokeObjectURL(url);
      video.removeAttribute("src");
    };

    video.onloadedmetadata = () => {
      const duration = video.duration;
      cleanup();
      resolve(duration);
    };

    video.onerror = () => {
      cleanup();
      reject(new Error("Could not read video metadata."));
    };

    video.src = url;
  });
}

function formatSeconds(sec: number) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function mergeAndDownsample(
  chunks: Float32Array[],
  inputSampleRate: number,
  targetSampleRate: number
): { samples: Float32Array; sampleRate: number } {
  const totalLength = chunks.reduce((acc, c) => acc + c.length, 0);
  const merged = new Float32Array(totalLength);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.length;
  }

  if (inputSampleRate <= targetSampleRate) {
    return { samples: merged, sampleRate: inputSampleRate };
  }

  const ratio = inputSampleRate / targetSampleRate;
  const outputLength = Math.floor(merged.length / ratio);
  const downsampled = new Float32Array(outputLength);

  for (let i = 0; i < outputLength; i++) {
    const srcIndex = i * ratio;
    const idx0 = Math.floor(srcIndex);
    const idx1 = Math.min(idx0 + 1, merged.length - 1);
    const frac = srcIndex - idx0;
    downsampled[i] = merged[idx0] * (1 - frac) + merged[idx1] * frac;
  }

  return { samples: downsampled, sampleRate: targetSampleRate };
}

function encodeWavBlob(samples: Float32Array, sampleRate: number): Blob {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  writeStr(36, "data");
  view.setUint32(40, samples.length * 2, true);

  let pos = 44;
  for (let i = 0; i < samples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(
      pos,
      clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff,
      true
    );
    pos += 2;
  }

  return new Blob([buffer], { type: "audio/wav" });
}

export default function ChatInput({
  onSend,
  onTyping,
  onAiSuggest,
  aiLoading = false,
  allowWhisper = false,
  sending,
  replyingTo,
  onCancelReply,
  sendButtonClass = "liquid-accent-btn text-white",
}: Props) {
  const [text, setText] = useState("");
  const [whisperMode, setWhisperMode] = useState(false);
  const [viewOnce, setViewOnce] = useState(false);
  const [media, setMedia] = useState<SelectedChatMedia | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Voice recording state
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [micLevel, setMicLevel] = useState(0);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const pcmChunksRef = useRef<Float32Array[]>([]);
  const maxPeakRef = useRef(0);
  const sampleRateRef = useRef(44100);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (!media) {
      setPreviewUrl(null);
      return;
    }

    const url = URL.createObjectURL(media.file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [media]);

  const cleanupAudioPipeline = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    try {
      processorRef.current?.disconnect();
    } catch {}
    try {
      sourceRef.current?.disconnect();
    } catch {}
    processorRef.current = null;
    sourceRef.current = null;

    if (audioCtxRef.current && audioCtxRef.current.state !== "closed") {
      audioCtxRef.current.close().catch(() => {});
    }
    audioCtxRef.current = null;

    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  };

  useEffect(() => {
    return () => cleanupAudioPipeline();
  }, []);

  const handleFileChange = async (file: File | null) => {
    setError(null);
    if (!file) return;

    if (file.size > MAX_MEDIA_BYTES) {
      setError("File must be under 50 MB.");
      return;
    }

    if (file.type.startsWith("image/")) {
      setMedia({ file, type: "image" });
      return;
    }

    if (file.type.startsWith("video/")) {
      try {
        const duration = await getVideoDuration(file);
        if (!Number.isFinite(duration) || duration > MAX_VIDEO_SECONDS) {
          setError(
            `Video duration must be within 1 minute (60s). Selected video is ${Math.ceil(
              duration || 0
            )}s.`
          );
          return;
        }
        setMedia({ file, type: "video", durationSec: duration });
      } catch {
        setError("Could not validate video duration. Please try another clip.");
      }
      return;
    }

    if (file.type.startsWith("audio/")) {
      setMedia({ file, type: "audio" });
      return;
    }

    setError("Unsupported file type. Choose an image, video (<=1m), or audio.");
  };

  const finishRecording = (save: boolean) => {
    const chunks = pcmChunksRef.current;
    const sampleRate = sampleRateRef.current;
    const peak = maxPeakRef.current;

    cleanupAudioPipeline();
    setRecording(false);
    setMicLevel(0);

    if (!save || chunks.length === 0) {
      pcmChunksRef.current = [];
      return;
    }

    if (peak < 0.002) {
      pcmChunksRef.current = [];
      setError(
        "No sound was detected from your microphone. Check your system mic input & mute switch."
      );
      return;
    }

    const { samples, sampleRate: outRate } = mergeAndDownsample(
      chunks,
      sampleRate,
      TARGET_SAMPLE_RATE
    );
    pcmChunksRef.current = [];

    const wavBlob = encodeWavBlob(samples, outRate);
    const durationSec = samples.length / outRate;
    const voiceFile = new File([wavBlob], `voice-note-${Date.now()}.wav`, {
      type: "audio/wav",
    });

    setMedia({ file: voiceFile, type: "audio", durationSec });
  };

  const startRecording = async () => {
    setError(null);
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      setError("Voice recording is not supported in this browser.");
      return;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;

    if (!AudioCtx) {
      setError("Web Audio API is unavailable in this browser.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      streamRef.current = stream;

      const ctx = new AudioCtx();
      if (ctx.state === "suspended") {
        await ctx.resume();
      }
      audioCtxRef.current = ctx;
      sampleRateRef.current = ctx.sampleRate;

      const source = ctx.createMediaStreamSource(stream);
      sourceRef.current = source;

      const processor = ctx.createScriptProcessor(4096, 1, 1);
      processorRef.current = processor;

      const silentGain = ctx.createGain();
      silentGain.gain.value = 0;

      pcmChunksRef.current = [];
      maxPeakRef.current = 0;

      processor.onaudioprocess = (event) => {
        const input = event.inputBuffer.getChannelData(0);
        const copy = new Float32Array(input.length);
        let sumSq = 0;
        let peak = 0;

        for (let i = 0; i < input.length; i++) {
          const v = input[i];
          copy[i] = v;
          sumSq += v * v;
          const abs = Math.abs(v);
          if (abs > peak) peak = abs;
        }

        if (peak > maxPeakRef.current) {
          maxPeakRef.current = peak;
        }

        const rms = Math.sqrt(sumSq / input.length);
        setMicLevel(Math.min(100, Math.round(rms * 350)));
        pcmChunksRef.current.push(copy);
      };

      source.connect(processor);
      processor.connect(silentGain);
      silentGain.connect(ctx.destination);

      setRecording(true);
      setRecordSeconds(0);

      timerRef.current = setInterval(() => {
        setRecordSeconds((prev) => {
          const next = prev + 1;
          if (next >= MAX_AUDIO_SECONDS) {
            finishRecording(true);
          }
          return next;
        });
      }, 1000);
    } catch {
      cleanupAudioPipeline();
      setError("Microphone permission denied or no mic input found.");
    }
  };

  async function send() {
    if ((!text.trim() && !media) || sending || recording) return;
    setError(null);
    const outgoing =
      whisperMode && text.trim() ? `[whisper]${text.trim()}` : text;
    const isMediaViewOnce =
      Boolean(media && (media.type === "image" || media.type === "video") && (viewOnce || whisperMode));
    await onSend(outgoing, media, { viewOnce: isMediaViewOnce });
    setText("");
    setWhisperMode(false);
    setViewOnce(false);
    setMedia(null);
  }

  return (
    <div className="pt-1 space-y-2">
      <AnimatePresence>
        {error && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 6 }}
            className="rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-2 text-xs sm:text-sm text-red-200 flex items-center justify-between gap-2"
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setError(null)}
              className="text-red-300 cursor-pointer"
              aria-label="Dismiss error"
            >
              <X className="h-4 w-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {replyingTo && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 6 }}
            className="rounded-2xl border border-purple-400/30 bg-purple-500/12 backdrop-blur-md px-4 py-2 flex items-center justify-between gap-3"
          >
            <div className="min-w-0">
              <div className="text-[11px] text-purple-300 font-semibold flex items-center gap-1.5">
                <CornerUpLeft className="h-3 w-3" />
                <span>Replying</span>
              </div>
              <div className="text-xs sm:text-sm text-white/85 truncate flex items-center gap-1.5">
                {!replyingTo.message && <Paperclip className="h-3.5 w-3.5 shrink-0" />}
                <span>{replyingTo.message || "Media attachment"}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={onCancelReply}
              className="text-white/60 hover:text-white cursor-pointer shrink-0 p-1"
              aria-label="Cancel reply"
            >
              <X className="h-4 w-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {previewUrl && media && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 6 }}
            className="rounded-2xl bg-white/10 backdrop-blur-md border border-white/12 px-3 py-2 flex justify-between items-center gap-3"
          >
            <div className="flex items-center gap-3 min-w-0">
              {media.type === "image" && (
                <img
                  src={previewUrl}
                  alt="selected"
                  className="h-11 w-11 rounded-xl object-cover shrink-0"
                />
              )}
              {media.type === "video" && (
                <video
                  src={previewUrl}
                  muted
                  className="h-11 w-16 rounded-xl object-cover bg-black shrink-0"
                />
              )}
              {media.type === "audio" && (
                <audio
                  src={previewUrl}
                  controls
                  className="h-8 w-48 sm:w-64 max-w-full"
                />
              )}

              <div className="min-w-0">
                <div className="truncate text-xs sm:text-sm text-white/85 flex items-center gap-1.5">
                  {media.type === "video" && <Film className="h-3.5 w-3.5 shrink-0 text-purple-300" />}
                  {media.type === "audio" && <Mic className="h-3.5 w-3.5 shrink-0 text-purple-300" />}
                  <span className="truncate">
                    {media.type === "audio" ? "Voice note ready" : media.file.name}
                  </span>
                </div>
                {media.durationSec !== undefined && (
                  <div className="text-[11px] text-purple-300">
                    Duration: {formatSeconds(media.durationSec)}
                    {media.type === "video" ? " / 1:00 max" : ""}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {allowWhisper && (media.type === "image" || media.type === "video") && (
                <button
                  type="button"
                  onClick={() => {
                    vibrateSelection();
                    setViewOnce((v) => !v);
                  }}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold border transition cursor-pointer ${
                    viewOnce
                      ? "liquid-pill text-sky-100"
                      : "bg-white/[0.06] border-white/12 text-white/65"
                  }`}
                >
                  <EyeOff className="h-3 w-3" />
                  <span>{viewOnce ? "View Once On" : "View Once"}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setMedia(null);
                  setViewOnce(false);
                }}
                className="text-white/65 hover:text-white cursor-pointer shrink-0 p-1"
                aria-label="Remove attachment"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {recording ? (
        <motion.div
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-full border border-red-500/40 bg-red-500/12 backdrop-blur-md px-4 py-2.5 flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="h-2.5 w-2.5 rounded-full bg-red-500 animate-pulse shrink-0" />
            <span className="text-xs sm:text-sm font-semibold text-red-200 tabular-nums shrink-0">
              {formatSeconds(recordSeconds)}
            </span>
            <div className="w-20 sm:w-28 h-1.5 rounded-full bg-black/40 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-emerald-400 to-purple-400 transition-all duration-75"
                style={{ width: `${Math.max(6, micLevel)}%` }}
              />
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => finishRecording(false)}
              className="rounded-full bg-white/10 hover:bg-white/15 px-3 py-1.5 text-xs font-medium cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => finishRecording(true)}
              className="inline-flex items-center gap-1.5 rounded-full bg-red-500 hover:bg-red-400 px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer"
            >
              <Square className="h-3 w-3 fill-current" />
              <span>Done</span>
            </button>
          </div>
        </motion.div>
      ) : (
        <div className="flex items-center gap-1.5 rounded-[28px] bg-white/[0.06] backdrop-blur-xl border border-white/12 p-1.5 shadow-xl shadow-black/40">
          <input
            id="chat-media-input"
            type="file"
            accept="image/*,video/*"
            className="hidden"
            onChange={(e) => {
              handleFileChange(e.target.files?.[0] || null);
              e.currentTarget.value = "";
            }}
          />

          <label
            htmlFor="chat-media-input"
            title="Attach photo or video (max 1 min)"
            aria-label="Attach photo or video"
            className="cursor-pointer h-10 w-10 rounded-full bg-white/[0.08] hover:bg-white/15 text-white/85 hover:text-white flex items-center justify-center active:scale-92 transition shrink-0"
          >
            <Camera className="h-[18px] w-[18px]" strokeWidth={1.9} />
          </label>

          <button
            type="button"
            onClick={startRecording}
            title="Record voice note"
            aria-label="Record voice note"
            className="cursor-pointer h-10 w-10 rounded-full bg-white/[0.08] hover:bg-white/15 text-white/85 hover:text-white flex items-center justify-center active:scale-92 transition shrink-0"
          >
            <Mic className="h-[18px] w-[18px]" strokeWidth={1.9} />
          </button>

          <input
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              if (e.target.value.trim()) onTyping?.();
            }}
            placeholder={
              whisperMode
                ? "Whisper (hidden until tapped)..."
                : replyingTo
                ? "Write a reply..."
                : "Message..."
            }
            className="flex-1 min-w-0 bg-transparent px-2.5 py-2 text-sm sm:text-base text-white placeholder:text-white/40 outline-none"
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                send();
              }
            }}
          />

          {allowWhisper && (
            <button
              type="button"
              onClick={() => {
                vibrateSelection();
                setWhisperMode((w) => !w);
              }}
              title="Whisper blur message (Android App exclusive)"
              aria-label="Toggle whisper blur message"
              className={`cursor-pointer h-9 w-9 rounded-full border flex items-center justify-center active:scale-92 transition shrink-0 ${
                whisperMode
                  ? "liquid-pill text-sky-100"
                  : "bg-white/[0.06] hover:bg-white/15 border-white/10 text-white/65"
              }`}
            >
              <EyeOff className="h-4 w-4" strokeWidth={2} />
            </button>
          )}

          {onAiSuggest && (
            <button
              type="button"
              disabled={aiLoading}
              onClick={() => {
                vibrateTap(8);
                onAiSuggest();
              }}
              title="VibeAI smart reply"
              aria-label="VibeAI smart reply"
              className="cursor-pointer h-9 w-9 rounded-full liquid-pill text-sky-200 flex items-center justify-center active:scale-92 transition shrink-0 disabled:opacity-50"
            >
              <Sparkles
                className={`h-4 w-4 ${aiLoading ? "animate-spin" : ""}`}
                strokeWidth={2}
              />
            </button>
          )}

          <button
            type="button"
            disabled={sending || (!text.trim() && !media)}
            onClick={send}
            aria-label="Send message"
            className={`h-10 w-10 rounded-full bg-gradient-to-r ${sendButtonClass} flex items-center justify-center shadow-lg hover:opacity-95 active:scale-90 disabled:opacity-40 transition cursor-pointer shrink-0`}
          >
            <SendHorizontal className="h-[18px] w-[18px]" strokeWidth={2.1} />
          </button>
        </div>
      )}
    </div>
  );
}
