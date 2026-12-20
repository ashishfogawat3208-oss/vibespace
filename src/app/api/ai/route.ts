import { NextResponse } from "next/server";

type AiRequest = {
  task?: "caption" | "bio" | "ideas" | "rewrite" | "card" | "dm_reply";
  prompt?: string;
  mood?: string;
  tone?: string;
};

const MOOD_LINES: Record<string, string[]> = {
  "🌙 Midnight Thoughts": [
    "Quiet streets, calm pulse, and space to finally hear yourself think.",
    "Some truths only surface once the notifications go quiet.",
    "Late-night clarity lands softer than daytime noise.",
  ],
  "🔥 Motivated": [
    "Small disciplined reps quietly outperform sudden bursts of hype.",
    "Focused on the craft, not the applause.",
    "Consistent mornings turn quiet work into momentum.",
  ],
  "😌 Peaceful": [
    "Slow breath, warm light, nothing forced today.",
    "Protecting my peace like my favorite asset.",
    "Less rush, deeper presence in simple moments.",
  ],
  "😂 Funny": [
    "Running purely on iced coffee and questionable optimism.",
    "Said 'five more minutes' and skipped two whole eras.",
    "Brain has 27 tabs open and at least 4 are playing music.",
  ],
  "💔 Heartbroken": [
    "Learning to keep the fond memories without carrying the weight.",
    "Healing moves quietly, never in a straight line.",
    "Outgrowing chapters takes courage before it brings relief.",
  ],
  "😤 Frustrated": [
    "Stepping back for ten seconds before answering anything.",
    "Hard day, sharper perspective — resetting cleanly tomorrow.",
    "Not every setback deserves all of your bandwidth.",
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

  if (task === "dm_reply") {
    const snippet = cleanPrompt ? `"${cleanPrompt.slice(0, 60)}"` : "that";
    if (tone === "witty") {
      return {
        results: [
          `Honestly I respect ${snippet} way more than I probably should.`,
          `Okay wait, tell me the full story behind that right now.`,
          `Say less, I needed that energy today.`,
        ],
      };
    }
    if (tone === "poetic") {
      return {
        results: [
          `Hearing that really stayed with me — glad you shared it.`,
          `There's something really genuine about how you put that.`,
          `Appreciate you opening up like that, genuinely.`,
        ],
      };
    }
    return {
      results: [
        `I feel that completely — thanks for sharing ${cleanPrompt ? "that" : "this"} with me.`,
        `Honestly same here. How has your day been going otherwise?`,
        `Totally get what you mean — want to talk more about it?`,
      ],
    };
  }

  if (task === "bio") {
    return {
      results: [
        `Capturing real moods · ${topic} · Privacy-first on VibeSpace`,
        `${cleanPrompt || "Living slowly & honestly"} | ${mood}`,
        `Real conversations, zero noise · ${cleanPrompt || "Always evolving"}`,
      ],
    };
  }

  if (task === "ideas") {
    return {
      results: [
        `Share one honest lesson you learned about ${topic} this week (${mood}).`,
        `Post a calm before-vs-after reflection of how your day shifted.`,
        `Ask your Close Friends what small habit lifted their mood around ${topic}.`,
      ],
    };
  }

  if (task === "rewrite") {
    const base = cleanPrompt || moodLines[0];
    const lowerStart = base.charAt(0).toLowerCase() + base.slice(1);
    if (tone === "minimal") {
      return {
        results: [base, lowerStart.replace(/[.!?]+$/, "."), `${topic} — keeping it real.`],
      };
    }
    if (tone === "poetic") {
      return {
        results: [
          `${base} — lingering quietly long after the moment passes.`,
          `Putting this gently into words: ${lowerStart}`,
          `${base} · wrapped in stillness.`,
        ],
      };
    }
    return {
      results: [
        `${base} — hitting different right now.`,
        `Just putting this out honestly: ${lowerStart}`,
        `${base} (${mood})`,
      ],
    };
  }

  if (task === "card") {
    const quote =
      cleanPrompt.length > 0
        ? cleanPrompt
        : moodLines[Math.floor(Date.now() / 1000) % moodLines.length];
    return {
      cardTitle: cleanPrompt ? `${mood} Reflection` : mood,
      cardQuote: quote,
      results: [quote],
    };
  }

  // Default: caption
  if (cleanPrompt) {
    return {
      results: [
        `${cleanPrompt} — ${mood.toLowerCase()} energy.`,
        `${moodLines[0]} (${cleanPrompt})`,
        `Unfiltered thoughts on ${cleanPrompt}.`,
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
          ? `Generate 1 poetic short quote (max 140 chars) and a short 3-word title matching mood "${mood}", tone "${tone}", and topic "${prompt || "daily reflection"}". Avoid clichés and emojis. Return JSON {"cardTitle":"...","cardQuote":"..."}.`
          : task === "dm_reply"
          ? `You are VibeAI inside a private messenger. Given the incoming message "${prompt || "Hey!"}", generate 3 short, natural, human reply suggestions (max 120 chars each) matching tone "${tone}". Return JSON {"results":["...","...","..."]}.`
          : `You are VibeAI inside VibeSpace (a mood-based private social app). Task: ${task}. Mood: ${mood}. Tone: ${tone}. User input: "${prompt || "none"}". Return ONLY JSON {"results":["option 1","option 2","option 3"]} with 3 concise, natural options under 180 chars each.`;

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
        const text = payload?.candidates?.[0]?.content?.parts?.[0]?.text || "";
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
