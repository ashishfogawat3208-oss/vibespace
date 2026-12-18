import { NextResponse } from "next/server";

type AiRequest = {
  task?: "caption" | "bio" | "ideas" | "rewrite" | "card";
  prompt?: string;
  mood?: string;
  tone?: string;
};

const MOOD_LINES: Record<string, string[]> = {
  "🌙 Midnight Thoughts": [
    "Quiet streets, loud thoughts, and peace in between.",
    "Some truths only show up after midnight.",
    "Late-night clarity feels softer than daytime noise.",
  ],
  "🔥 Motivated": [
    "Small disciplined steps outlast sudden bursts of hype.",
    "Focused on the process, not the applause.",
    "Showing up daily until effort turns into momentum.",
  ],
  "😌 Peaceful": [
    "Slow breath, warm light, nothing forced today.",
    "Protecting my calm like it is my best asset.",
    "Less rush, more presence in simple moments.",
  ],
  "😂 Funny": [
    "Running purely on iced coffee and questionable optimism.",
    "Said 'five more minutes' and skipped two whole eras.",
    "My brain has 27 tabs open and at least 4 are playing music.",
  ],
  "💔 Heartbroken": [
    "Learning to carry good memories without holding onto the hurt.",
    "Healing is quiet, uneven, and still worth every step.",
    "Outgrowing chapters takes courage before it brings relief.",
  ],
  "😤 Frustrated": [
    "Taking ten seconds to reset before reacting.",
    "Rough day, sharp lessons — resetting cleanly tomorrow.",
    "Not every roadblock deserves all my energy.",
  ],
};

function generateBuiltInResults({
  task,
  prompt,
  mood,
  tone,
}: Required<AiRequest>): {
  results: string[];
  cardTitle?: string;
  cardQuote?: string;
} {
  const cleanPrompt = prompt.trim();
  const moodLines = MOOD_LINES[mood] || MOOD_LINES["🌙 Midnight Thoughts"];
  const topic = cleanPrompt || "life lately";
  const toneTag = tone ? ` (${tone})` : "";

  if (task === "bio") {
    return {
      results: [
        `${mood.split(" ")[0]} Capturing real moods · ${topic} · Privacy-first on VibeSpace`,
        `${cleanPrompt || "Living slowly & honestly"} ✨ | ${mood}`,
        `Here for real conversations, zero noise · ${cleanPrompt || "Always evolving"}`,
      ],
    };
  }

  if (task === "ideas") {
    return {
      results: [
        `Share one honest lesson you learned about ${topic} this week (${mood}).`,
        `Post a 2-photo contrast of how your morning started vs how your night ended.`,
        `Ask your Close Friends: what small habit improved their mood around ${topic}?`,
      ],
    };
  }

  if (task === "rewrite") {
    const base = cleanPrompt || moodLines[0];
    return {
      results: [
        `${base} — honestly hitting different right now.`,
        `Just putting this out calmly: ${base.charAt(0).toLowerCase() + base.slice(1)}`,
        `${mood.split(" ")[0]} ${base} ✨`,
      ],
    };
  }

  if (task === "card") {
    const quote =
      cleanPrompt.length > 0
        ? cleanPrompt
        : moodLines[Math.floor(Date.now() / 1000) % moodLines.length];
    return {
      cardTitle: `${mood} · Vibe Card${toneTag}`,
      cardQuote: quote,
      results: [quote],
    };
  }

  // Default: caption
  if (cleanPrompt) {
    return {
      results: [
        `${cleanPrompt} — wrapped in ${mood} energy.`,
        `${moodLines[0]} (${cleanPrompt})`,
        `No filter, just real vibes about ${cleanPrompt} ✨`,
      ],
    };
  }

  return { results: moodLines };
}

export async function POST(req: Request) {
  let body: AiRequest;
  try {
    body = (await req.json()) as AiRequest;
  } catch {
    return NextResponse.json({ error: "Invalid request JSON." }, { status: 400 });
  }

  const task = body.task || "caption";
  const prompt = (body.prompt || "").slice(0, 320);
  const mood = body.mood || "🌙 Midnight Thoughts";
  const tone = body.tone || "authentic";

  const apiKey = process.env.GEMINI_API_KEY;
  if (apiKey) {
    try {
      const instruction =
        task === "card"
          ? `Generate 1 poetic short quote (max 140 chars) and a short 3-word title matching mood "${mood}", tone "${tone}", and user topic "${prompt || "daily reflection"}". Return JSON {"cardTitle":"...","cardQuote":"..."}.`
          : `You are VibeAI inside VibeSpace (a mood-based private social app). Task: ${task}. Mood: ${mood}. Tone: ${tone}. User input: "${prompt || "none"}". Return ONLY JSON {"results":["option 1","option 2","option 3"]} with 3 concise, human-sounding options under 180 chars each.`;

      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: instruction }] }],
            generationConfig: { responseMimeType: "application/json" },
          }),
        }
      );

      if (res.ok) {
        const payload = await res.json();
        const text =
          payload?.candidates?.[0]?.content?.parts?.[0]?.text || "";
        const parsed = JSON.parse(text);
        if (parsed?.cardQuote || Array.isArray(parsed?.results)) {
          return NextResponse.json({
            engine: "gemini",
            results: parsed.results || [parsed.cardQuote],
            cardTitle: parsed.cardTitle,
            cardQuote: parsed.cardQuote,
          });
        }
      }
    } catch {
      // Fallback cleanly to built-in VibeAI engine
    }
  }

  const local = generateBuiltInResults({ task, prompt, mood, tone });
  return NextResponse.json({
    engine: "vibe-engine",
    ...local,
  });
}
