"use client";

import { useEffect, useRef, useState } from "react";
import {
  Bot,
  Check,
  Copy,
  Download,
  Palette,
  Send,
  Sparkles,
  Wand2,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import LiquidGlassPicker from "@/components/LiquidGlassPicker";
import { vibrateTap } from "@/lib/haptics";
import { MOOD_OPTIONS } from "@/lib/moods";
import { supabase } from "@/lib/supabase";

type AiTask = "caption" | "bio" | "ideas" | "rewrite";

const CARD_PALETTES = [
  { name: "Obsidian Violet", c1: "#3b0764", c2: "#86198f", c3: "#090910" },
  { name: "Midnight Ocean", c1: "#0f172a", c2: "#0284c7", c3: "#090910" },
  { name: "Amber Dusk", c1: "#78350f", c2: "#be123c", c3: "#12090d" },
  { name: "Emerald Calm", c1: "#064e3b", c2: "#0f766e", c3: "#07100e" },
];

export default function VibeAiAndCardsPanel() {
  const { user, profile, refreshProfile } = useAuth();

  // VibeAI state
  const [task, setTask] = useState<AiTask>("caption");
  const [mood, setMood] = useState<string>(MOOD_OPTIONS[0]);
  const [tone, setTone] = useState("authentic");
  const [prompt, setPrompt] = useState("");
  const [aiResults, setAiResults] = useState<string[]>([]);
  const [aiLoading, setAiLoading] = useState(false);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // AI Vibe Card Generator state
  const [cardTopic, setCardTopic] = useState("");
  const [cardTitle, setCardTitle] = useState("Midnight Reflections");
  const [cardQuote, setCardQuote] = useState(
    "Quiet streets, calm breath, and zero rush."
  );
  const [paletteIdx, setPaletteIdx] = useState(0);
  const [cardLoading, setCardLoading] = useState(false);
  const [postingCard, setPostingCard] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const runVibeAi = async () => {
    vibrateTap(10);
    setAiLoading(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ task, prompt, mood, tone }),
      });
      const data = await res.json();
      setAiResults(Array.isArray(data.results) ? data.results : []);
    } finally {
      setAiLoading(false);
    }
  };

  const applyBio = async (bioText: string) => {
    if (!user) return;
    vibrateTap(10);
    await supabase.from("profiles").update({ bio: bioText }).eq("id", user.id);
    await refreshProfile();
    setStatusMsg("✓ Bio saved to your profile!");
  };

  const postCaption = async (captionText: string) => {
    if (!user) return;
    vibrateTap(12);
    await supabase.from("posts").insert([
      {
        text: captionText,
        mood,
        visibility: "public",
        user_id: user.id,
        username: profile?.username || user.user_metadata?.full_name || "Member",
        avatar: profile?.avatar || user.user_metadata?.avatar_url || "",
        email: user.email,
        comments: [],
        heart: 0,
        cry: 0,
        fire: 0,
        hug: 0,
        moon: 0,
      },
    ]);
    setStatusMsg("✓ Published directly to your Feed!");
  };

  // Draw AI Vibe Card on Canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const w = 900;
    const h = 900;
    canvas.width = w;
    canvas.height = h;

    const pal = CARD_PALETTES[paletteIdx] || CARD_PALETTES[0];
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, pal.c1);
    grad.addColorStop(0.55, pal.c2);
    grad.addColorStop(1, pal.c3);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle glowing aurora orbs
    const rad = ctx.createRadialGradient(220, 200, 20, 220, 200, 440);
    rad.addColorStop(0, "rgba(255,255,255,0.22)");
    rad.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, w, h);

    const rad2 = ctx.createRadialGradient(w - 180, h - 180, 20, w - 180, h - 180, 420);
    rad2.addColorStop(0, "rgba(236,72,153,0.18)");
    rad2.addColorStop(1, "rgba(236,72,153,0)");
    ctx.fillStyle = rad2;
    ctx.fillRect(0, 0, w, h);

    // Smooth rounded frosted glass frame
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(44, 44, w - 88, h - 88, 56);
    ctx.fillStyle = "rgba(255,255,255,0.04)";
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.22)";
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();

    // Title glass pill
    ctx.font = "700 24px system-ui, sans-serif";
    const titleText = cardTitle.toUpperCase();
    const titleMetrics = ctx.measureText(titleText);
    const pillW = Math.min(w - 184, titleMetrics.width + 44);
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(92, 92, pillW, 48, 24);
    ctx.fillStyle = "rgba(255,255,255,0.14)";
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.22)";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = "rgba(255,255,255,0.92)";
    ctx.fillText(titleText, 114, 124);

    // Wrapped Quote
    ctx.fillStyle = "#ffffff";
    ctx.font = "800 48px system-ui, sans-serif";
    const words = cardQuote.split(" ");
    const lines: string[] = [];
    let current = "";
    for (const word of words) {
      const test = current ? `${current} ${word}` : word;
      if (ctx.measureText(test).width > w - 190) {
        lines.push(current);
        current = word;
      } else {
        current = test;
      }
    }
    if (current) lines.push(current);

    let y = 330;
    for (const line of lines.slice(0, 6)) {
      ctx.fillText(line, 92, y);
      y += 66;
    }

    // Footer author & VibeSpace stamp
    ctx.fillStyle = "rgba(255,255,255,0.72)";
    ctx.font = "600 26px system-ui, sans-serif";
    const author = profile?.username || "VibeSpace Creator";
    ctx.fillText(`— ${author}`, 92, h - 120);
    ctx.fillStyle = "rgba(255,255,255,0.45)";
    ctx.font = "700 22px system-ui, sans-serif";
    ctx.fillText("VIBESPACE AI CARD", 92, h - 82);
  }, [cardQuote, cardTitle, paletteIdx, profile?.username]);

  const generateAiCard = async () => {
    vibrateTap(12);
    setCardLoading(true);
    try {
      const res = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          task: "card",
          prompt: cardTopic,
          mood,
          tone,
        }),
      });
      const data = await res.json();
      if (data.cardTitle) setCardTitle(data.cardTitle);
      if (data.cardQuote) setCardQuote(data.cardQuote);
    } finally {
      setCardLoading(false);
    }
  };

  const downloadCardPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    vibrateTap(10);
    const link = document.createElement("a");
    link.download = `vibespace-card-${Date.now()}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
  };

  const publishCardAsPost = async () => {
    const canvas = canvasRef.current;
    if (!canvas || !user || postingCard) return;
    vibrateTap(12);
    setPostingCard(true);

    try {
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/png")
      );
      if (!blob) throw new Error("Canvas export failed");

      const path = `${user.id}/aicard-${Date.now()}.png`;
      const { error: upErr } = await supabase.storage
        .from("post-images")
        .upload(path, blob, { contentType: "image/png" });
      if (upErr) throw new Error(upErr.message);

      const {
        data: { publicUrl },
      } = supabase.storage.from("post-images").getPublicUrl(path);

      await supabase.from("posts").insert([
        {
          text: cardQuote,
          mood,
          visibility: "public",
          image_url: publicUrl,
          user_id: user.id,
          username: profile?.username || user.user_metadata?.full_name || "Member",
          avatar: profile?.avatar || user.user_metadata?.avatar_url || "",
          email: user.email,
          comments: [],
          heart: 0,
          cry: 0,
          fire: 0,
          hug: 0,
          moon: 0,
        },
      ]);
      setStatusMsg("✓ AI Vibe Card published to Feed!");
    } finally {
      setPostingCard(false);
    }
  };

  return (
    <div className="space-y-6">
      <LiquidGlassPicker />

      {statusMsg && (
        <div className="rounded-2xl border border-emerald-400/30 bg-emerald-500/15 px-4 py-2.5 text-xs font-semibold text-emerald-200">
          {statusMsg}
        </div>
      )}

      {/* Feature #2: VibeAI Assistant */}
      <div className="glass-card rounded-3xl p-5 space-y-4">
        <div>
          <h2 className="text-lg font-black flex items-center gap-2">
            <Bot className="h-5 w-5 text-sky-300" />
            <span>VibeAI Studio</span>
          </h2>
          <p className="text-xs text-white/55 mt-0.5">
            Generate captions, profile bios, post ideas, or rewrite your thoughts.
          </p>
        </div>

        <div className="grid grid-cols-4 gap-1.5 rounded-2xl bg-white/5 p-1">
          {(
            [
              { id: "caption", label: "Captions" },
              { id: "bio", label: "Bios" },
              { id: "ideas", label: "Ideas" },
              { id: "rewrite", label: "Rewrite" },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTask(t.id)}
              className={`py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                task === t.id
                  ? "liquid-accent-btn text-white"
                  : "text-white/60 hover:text-white"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <select
            value={mood}
            onChange={(e) => setMood(e.target.value)}
            className="rounded-xl bg-black/50 border border-white/15 px-3 py-2 text-xs outline-none"
          >
            {MOOD_OPTIONS.map((m) => (
              <option key={m} value={m} className="bg-zinc-950">
                {m}
              </option>
            ))}
          </select>
          <select
            value={tone}
            onChange={(e) => setTone(e.target.value)}
            className="rounded-xl bg-black/50 border border-white/15 px-3 py-2 text-xs outline-none"
          >
            <option value="authentic" className="bg-zinc-950">Tone: Authentic</option>
            <option value="poetic" className="bg-zinc-950">Tone: Poetic</option>
            <option value="witty" className="bg-zinc-950">Tone: Witty</option>
            <option value="minimal" className="bg-zinc-950">Tone: Minimal</option>
          </select>
        </div>

        <textarea
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          rows={2}
          placeholder={
            task === "rewrite"
              ? "Paste text to polish..."
              : "Topic, moment, or keywords (optional)..."
          }
          className="w-full rounded-2xl bg-black/40 border border-white/15 p-3.5 text-sm outline-none focus:border-purple-400/60 resize-none"
        />

        <div className="flex flex-wrap gap-1.5">
          {["Midnight rain", "Quiet hustle", "Weekend glow", "Deep thoughts"].map(
            (chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => setPrompt(chip)}
                className="rounded-full bg-white/5 hover:bg-white/10 border border-white/10 px-2.5 py-1 text-[11px] font-medium text-white/70 hover:text-white transition cursor-pointer"
              >
                {chip}
              </button>
            )
          )}
        </div>

        <button
          type="button"
          disabled={aiLoading}
          onClick={runVibeAi}
          className="w-full inline-flex items-center justify-center gap-2 bg-gradient-to-r from-purple-500 via-fuchsia-500 to-pink-500 py-3 rounded-2xl text-sm font-bold shadow-lg active:scale-[0.98] transition cursor-pointer disabled:opacity-60"
        >
          <Sparkles className={`h-4 w-4 ${aiLoading ? "animate-pulse" : ""}`} />
          <span>{aiLoading ? "Thinking..." : "Generate with VibeAI"}</span>
        </button>

        {aiResults.length > 0 && (
          <div className="space-y-2.5 pt-1">
            {aiResults.map((res, idx) => (
              <div
                key={idx}
                className="rounded-2xl bg-white/5 border border-white/10 p-3.5 space-y-2.5"
              >
                <p className="text-sm text-white/95">{res}</p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(res);
                      setCopiedIdx(idx);
                      setTimeout(() => setCopiedIdx(null), 1500);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-1.5 text-xs font-semibold cursor-pointer"
                  >
                    {copiedIdx === idx ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-300" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                  {task === "bio" ? (
                    <button
                      type="button"
                      onClick={() => applyBio(res)}
                      className="rounded-xl bg-purple-500/25 border border-purple-400/40 px-3 py-1.5 text-xs font-semibold text-purple-100 cursor-pointer"
                    >
                      Use as Profile Bio
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => postCaption(res)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-purple-500/25 border border-purple-400/40 px-3 py-1.5 text-xs font-semibold text-purple-100 cursor-pointer"
                    >
                      <Send className="h-3 w-3" />
                      <span>Post to Feed</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Feature #12: AI Vibe Card Generator */}
      <div className="glass-card rounded-3xl p-5 space-y-4 border border-pink-400/25">
        <div>
          <h2 className="text-lg font-black flex items-center gap-2">
            <Palette className="h-5 w-5 text-pink-300" />
            <span>AI Vibe Card Generator</span>
          </h2>
          <p className="text-xs text-white/55 mt-0.5">
            Create personalized shareable mood artwork cards powered by VibeAI.
          </p>
        </div>

        <div className="flex gap-2">
          <input
            value={cardTopic}
            onChange={(e) => setCardTopic(e.target.value)}
            placeholder="Describe your vibe or let AI pick..."
            className="flex-1 rounded-xl bg-black/40 border border-white/15 px-3.5 py-2.5 text-sm outline-none"
          />
          <button
            type="button"
            disabled={cardLoading}
            onClick={generateAiCard}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white text-black px-4 py-2.5 text-xs font-bold active:scale-95 transition cursor-pointer shrink-0"
          >
            <Wand2 className="h-3.5 w-3.5" />
            <span>{cardLoading ? "..." : "AI Card"}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {CARD_PALETTES.map((p, idx) => (
            <button
              key={p.name}
              type="button"
              onClick={() => setPaletteIdx(idx)}
              className={`rounded-full px-3 py-1 text-[11px] font-semibold border cursor-pointer transition ${
                paletteIdx === idx
                  ? "bg-white/20 border-white text-white"
                  : "bg-white/5 border-white/10 text-white/60"
              }`}
            >
              {p.name}
            </button>
          ))}
        </div>

        <div className="flex justify-center">
          <canvas
            ref={canvasRef}
            className="w-full max-w-[320px] aspect-square rounded-3xl border border-white/15 shadow-2xl"
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={downloadCardPng}
            className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-white/10 hover:bg-white/15 border border-white/15 py-2.5 text-xs font-bold active:scale-95 transition cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Save PNG</span>
          </button>
          <button
            type="button"
            disabled={postingCard}
            onClick={publishCardAsPost}
            className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-gradient-to-r from-purple-500 to-pink-500 py-2.5 text-xs font-bold text-white shadow-lg active:scale-95 transition cursor-pointer disabled:opacity-55"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>{postingCard ? "Publishing..." : "Share Card to Feed"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
