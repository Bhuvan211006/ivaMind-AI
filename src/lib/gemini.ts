import { GoogleGenAI } from '@google/genai';

const apiKey = process.env['GEMINI_API_KEY'];

export function isGeminiConfigured(): boolean {
  return Boolean(apiKey && apiKey.trim().length > 0 && apiKey !== 'MY_GEMINI_API_KEY');
}

export const ai = new GoogleGenAI({
  apiKey: apiKey || '',
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

export const VIVA_MODEL = 'gemini-3.5-flash-lite';
export const EMBEDDING_MODEL = 'gemini-embedding-2';

const RETRYABLE_STATUS_CODES = new Set([429, 500, 502, 503, 504]);

function isRetryableError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const status = (err as { status?: number }).status;
  if (typeof status === 'number' && RETRYABLE_STATUS_CODES.has(status)) return true;
  const msg = String((err as { message?: string }).message ?? '');
  return /429|503|UNAVAILABLE|RESOURCE_EXHAUSTED|ECONNRESET|ETIMEDOUT/i.test(msg);
}

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function runStructuredAgent<T>(params: {
  systemInstruction: string;
  prompt: string;
  schema: Record<string, unknown>;
  thinkingLevel?: 'low' | 'medium' | 'high';
}): Promise<T> {
  if (!isGeminiConfigured()) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please add a valid Gemini API key in Settings > Secrets.',
    );
  }

  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const interaction = await ai.interactions.create({
        model: VIVA_MODEL,
        input: params.prompt,
        system_instruction: params.systemInstruction,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: params.schema,
        },
        store: false,
      });

      const raw = interaction.output_text?.trim();
      if (!raw) {
        throw new Error('Empty structured response returned by Gemini agent.');
      }
      return JSON.parse(raw) as T;
    } catch (error) {
      lastError = error;
      if (attempt < 2 && isRetryableError(error)) {
        await sleep(500 * Math.pow(2, attempt));
        continue;
      }
      throw error;
    }
  }
  throw lastError;
}

export async function embedText(text: string): Promise<number[] | null> {
  if (!isGeminiConfigured()) return null;
  try {
    const result = await Promise.race([
      ai.models.embedContent({
        model: EMBEDDING_MODEL,
        contents: text,
        config: {
          outputDimensionality: 768,
        },
      }),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 4000)),
    ]);
    if (!result) return null;
    const values = result.embeddings?.[0]?.values;
    if (!values || values.length === 0) return null;
    return values.slice(0, 768);
  } catch (error) {
    console.warn('Embedding generation skipped:', error);
    return null;
  }
}
