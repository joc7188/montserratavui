import { verifyQuoteExists } from '../../src/lib/schema';

export interface VerifierInput {
  sourceName: string;
  sourceUrl: string;
  rawText: string;
}

export interface VerifierResult {
  verified: boolean;
  summary: string | null;
  quote: string | null;
  reason?: string;
}

/**
 * Optional fail-safe LLM verifier for unstructured official notices.
 * Only runs when GEMINI_API_KEY is set; never invents quotes and always
 * validates any extracted quote verbatim against rawText via verifyQuoteExists.
 */
export async function verifyOfficialNotice(input: VerifierInput): Promise<VerifierResult> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !input.rawText.trim()) {
    return {
      verified: false,
      summary: null,
      quote: null,
      reason: !apiKey ? 'GEMINI_API_KEY not configured' : 'Empty source text',
    };
  }

  try {
    const prompt = [
      'You are a strict fact-checker for montserratavui.cat.',
      'Extract ONE verbatim Catalan/Spanish/English quote from the official text below that confirms today’s status, plus a 1-sentence neutral summary.',
      'Respond ONLY as JSON: {"quote": "...", "summary": "..."}. If unclear, respond {"quote": null, "summary": null}.',
      `Source (${input.sourceName}):`,
      input.rawText.slice(0, 4000),
    ].join('\n\n');

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json', temperature: 0 },
        }),
        signal: AbortSignal.timeout(10000),
      }
    );

    if (!res.ok) {
      return { verified: false, summary: null, quote: null, reason: `HTTP ${res.status}` };
    }

    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
    const parsed = JSON.parse(text) as { quote?: string | null; summary?: string | null };

    if (!parsed.quote || !verifyQuoteExists(input.rawText, parsed.quote)) {
      return {
        verified: false,
        summary: null,
        quote: null,
        reason: 'Quote failed verbatim verification',
      };
    }

    return {
      verified: true,
      summary: parsed.summary ?? null,
      quote: parsed.quote,
    };
  } catch (err) {
    return {
      verified: false,
      summary: null,
      quote: null,
      reason: err instanceof Error ? err.message : String(err),
    };
  }
}
