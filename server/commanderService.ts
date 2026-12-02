import { GoogleGenAI } from '@google/genai';

export interface CommanderResult {
  status: number;
  payload: Record<string, unknown>;
}

function getConfiguredApiKey(): string | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return apiKey;
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = getConfiguredApiKey();
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

/** Returns server health and whether a valid GEMINI_API_KEY is configured. */
export function getHealthPayload(): { ok: true; apiKeyConfigured: boolean } {
  return {
    ok: true,
    apiKeyConfigured: Boolean(getConfiguredApiKey()),
  };
}

/** Validates a commander query payload and invokes Gemini with grounded telemetry. */
export async function executeCommanderRequest(
  rawBody: unknown
): Promise<CommanderResult> {
  try {
    const body = (
      rawBody && typeof rawBody === 'object' && !Array.isArray(rawBody)
        ? rawBody
        : {}
    ) as {
      question?: unknown;
      mode?: unknown;
      missionContext?: unknown;
    };

    const mode = body.mode === 'briefing' ? 'briefing' : 'qa';
    const rawQuestion =
      typeof body.question === 'string' ? body.question.trim() : '';

    if (!rawQuestion || rawQuestion.length > 1200) {
      return {
        status: 400,
        payload: {
          error:
            'Please provide a concise operational question between 1 and 1,200 characters.',
        },
      };
    }

    if (
      !body.missionContext ||
      typeof body.missionContext !== 'object' ||
      Array.isArray(body.missionContext)
    ) {
      return {
        status: 400,
        payload: {
          error:
            'Live mission context payload is required for grounded commander responses.',
        },
      };
    }

    const ai = getGeminiClient();
    if (!ai) {
      return {
        status: 503,
        payload: {
          error:
            'GEMINI_API_KEY is not configured on the server. Add GEMINI_API_KEY in AI Studio Secrets or deployment environment variables to enable Live Gemini AI Commander briefings.',
        },
      };
    }

    // Bound serialized context cleanly for fast, grounded inference
    const serializedContext = JSON.stringify(body.missionContext).slice(0, 24000);

    const systemInstruction = [
      'You are the DRISHTI-EO Tactical Mission Commander AI aligned with ISRO Disaster Management Support Programme (DMSP) and NDRF emergency operations.',
      'Answer strictly using the provided LIVE MISSION TELEMETRY JSON. Cite exact sector codes, road IDs, georeferencing MPE/RMSE meters, detected person counts, route distances, ETAs, custom hazard pins, and resource unit counts from the telemetry.',
      'Do not invent roads, facilities, or detections that are not in the JSON.',
      mode === 'briefing'
        ? 'Format your response as a concise, structured executive tactical briefing with clear uppercase section headers (SITUATION, LIFE-SAFETY PRIORITIES, ROUTE & HAZARD CONSTRAINTS, RECOMMENDED DISPATCH) and short scannable bullet points.'
        : 'Keep answers direct, tactical, and concise (3–6 short paragraphs or crisp bullets). Highlight actionable trade-offs and immediate next steps for the operator.',
    ].join(' ');

    const prompt = [
      'LIVE MISSION TELEMETRY (JSON):',
      serializedContext,
      '',
      mode === 'briefing'
        ? `BRIEFING DIRECTIVE: ${rawQuestion}`
        : `OPERATOR QUESTION: ${rawQuestion}`,
    ].join('\n');

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        systemInstruction,
      },
    });

    const answer = response.text?.trim();
    if (!answer) {
      return {
        status: 502,
        payload: {
          error: 'Gemini returned an empty response. Please try asking again.',
        },
      };
    }

    return {
      status: 200,
      payload: {
        answer,
        model: 'gemini-4-hydrogen',
        generatedAt: new Date().toISOString(),
      },
    };
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : 'Unexpected Gemini API error.';
    console.error('[POST /api/commander] Error:', message);
    return {
      status: 502,
      payload: {
        error: `Gemini AI Commander request failed: ${message}`,
      },
    };
  }
}
