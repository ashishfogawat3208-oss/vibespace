"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { springSnappy } from "@/components/MotionPrimitives";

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
  onSend: (text: string, media: SelectedChatMedia | null) => Promise<void>;
  onTyping?: () => void;
  sending: boolean;
  replyingTo: ReplyMessage | null;
  onCancelReply: () => void;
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
  sending,
  replyingTo,
  onCancelReply,
}: Props) {
  const [text, setText] = useState("");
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
    await onSend(text, media);
    setText("");
    setMedia(null);
  }

  return (
    <div className="mt-3 space-y-2.5">
      <AnimatePresence>
        {error && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 6 }}
            className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs sm:text-sm text-red-200 flex items-center justify-between gap-2"
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setError(null)}
              className="text-red-300 cursor-pointer"
            >
              ✕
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
            className="rounded-xl border border-purple-500/30 bg-purple-500/10 px-4 py-2.5 flex items-start justify-between gap-3"
          >
            <div className="min-w-0">
              <div className="text-xs text-purple-300 font-semibold">
                ↩ Replying
              </div>
              <div className="text-xs sm:text-sm text-white/80 truncate">
                {replyingTo.message || "📎 Media"}
              </div>
            </div>

            <button
              type="button"
              onClick={onCancelReply}
              className="text-red-300 hover:text-red-200 text-sm cursor-pointer shrink-0"
            >
              ✕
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
            className="rounded-xl bg-white/10 border border-white/10 px-3 py-2.5 flex justify-between items-center gap-3"
          >
            <div className="flex items-center gap-3 min-w-0">
              {media.type === "image" && (
                <img
                  src={previewUrl}
                  alt="selected"
                  className="h-11 w-11 rounded-lg object-cover shrink-0"
                />
              )}
              {media.type === "video" && (
                <video
                  src={previewUrl}
                  muted
                  className="h-11 w-16 rounded-lg object-cover bg-black shrink-0"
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
                <div className="truncate text-xs sm:text-sm text-white/85">
                  {media.type === "video"
                    ? `🎬 ${media.file.name}`
                    : media.type === "audio"
                    ? "🎙️ Voice note ready"
                    : media.file.name}
                </div>
                {media.durationSec !== undefined && (
                  <div className="text-[11px] text-purple-300">
                    Duration: {formatSeconds(media.durationSec)}
                    {media.type === "video" ? " / 1:00 max" : ""}
                  </div>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setMedia(null)}
              className="text-red-300 hover:text-red-200 text-sm cursor-pointer shrink-0"
            >
              ✕
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {recording ? (
        <motion.div
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-2xl border border-red-500/35 bg-red-500/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="h-3 w-3 rounded-full bg-red-500 animate-pulse shrink-0" />
            <span className="text-sm font-semibold text-red-200 tabular-nums shrink-0">
              Recording… {formatSeconds(recordSeconds)}
            </span>
            {/* Live mic input meter */}
            <div className="w-20 sm:w-28 h-2 rounded-full bg-black/40 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-emerald-400 to-purple-400 transition-all duration-75"
                style={{ width: `${Math.max(6, micLevel)}%` }}
              />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => finishRecording(false)}
              className="rounded-xl bg-white/10 hover:bg-white/15 px-3 py-1.5 text-xs font-medium cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => finishRecording(true)}
              className="rounded-xl bg-red-500 hover:bg-red-400 px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer"
            >
              ⏹ Done
            </button>
          </div>
        </motion.div>
      ) : (
        <div className="flex items-center gap-2 sm:gap-2.5">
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
            className="cursor-pointer rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 px-3 sm:px-3.5 py-3 text-base transition shrink-0"
          >
            📷
          </label>

          <button
            type="button"
            onClick={startRecording}
            title="Record voice note"
            aria-label="Record voice note"
            className="cursor-pointer rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 px-3 sm:px-3.5 py-3 text-base transition shrink-0"
          >
            🎙️
          </button>

          <input
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              if (e.target.value.trim()) onTyping?.();
            }}
            placeholder={
              replyingTo
                ? "Write a reply..."
                : "Message (photo, 1m video, voice)..."
            }
            className="flex-1 min-w-0 rounded-xl border border-white/10 bg-black/40 px-4 py-3 text-sm sm:text-base placeholder:text-white/35 focus:border-purple-400/60 outline-none"
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                send();
              }
            }}
          />

          <motion.button
            whileTap={{ scale: 0.94 }}
            transition={springSnappy}
            disabled={sending || (!text.trim() && !media)}
            onClick={send}
            className="rounded-xl bg-gradient-to-r from-purple-500 to-pink-500 px-4 sm:px-6 py-3 text-sm font-bold hover:opacity-95 disabled:opacity-45 transition cursor-pointer shrink-0"
          >
            {sending ? "..." : "Send"}
          </motion.button>
        </div>
      )}
    </div>
  );
}
