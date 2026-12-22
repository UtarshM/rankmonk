import { BedrockRuntimeClient, ConverseCommand, type ContentBlock } from '@aws-sdk/client-bedrock-runtime';

/** Shared AWS Bedrock text helper: tries each model in turn and returns the first answer that parses. */

export const TEXT_MODELS = {
  sonnet: 'us.anthropic.claude-sonnet-4-6',
  haiku: 'us.anthropic.claude-haiku-4-5-20251001-v1:0',
  novaPro: 'us.amazon.nova-pro-v1:0'
} as const;

export function bedrockClient(): BedrockRuntimeClient | null {
  const token = process.env.AWS_BEARER_TOKEN_BEDROCK || process.env.VITE_BEDROCK_API_KEY;
  if (!token) return null;
  process.env.AWS_BEARER_TOKEN_BEDROCK = token;
  return new BedrockRuntimeClient({ region: process.env.AWS_REGION || 'us-east-1' });
}

/** Parses the JSON object in a model reply, repairing raw line breaks and trailing commas inside it. */
export function parseModelJson<T = any>(text: string): T | null {
  const cleaned = text.replace(/```(?:json)?/gi, '').replace(/```/g, '');
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  const raw = cleaned.slice(start, end + 1);
  try {
    return JSON.parse(raw);
  } catch {}
  // Escape control characters that appear inside string literals, then drop trailing commas.
  let out = '';
  let inString = false;
  let escaped = false;
  for (const ch of raw) {
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      else if (ch === '\n') { out += '\\n'; continue; }
      else if (ch === '\r') continue;
      else if (ch === '\t') { out += '\\t'; continue; }
    } else if (ch === '"') inString = true;
    out += ch;
  }
  try {
    return JSON.parse(out.replace(/,\s*([}\]])/g, '$1'));
  } catch {
    return null;
  }
}

export async function converseJson<T = any>(
  content: ContentBlock[] | string,
  opts: { models?: string[]; maxTokens?: number; temperature?: number } = {}
): Promise<{ data: T; model: string } | null> {
  const client = bedrockClient();
  if (!client) return null;
  const blocks: ContentBlock[] = typeof content === 'string' ? [{ text: content }] : content;
  const textOnly: ContentBlock[] = blocks.filter((b) => 'text' in b && b.text);
  const models = opts.models || [TEXT_MODELS.sonnet, TEXT_MODELS.haiku, TEXT_MODELS.novaPro];
  for (const modelId of models) {
    try {
      const res = await client.send(
        new ConverseCommand({
          modelId,
          // Nova and some fallbacks reject image blocks; send them text only.
          messages: [{ role: 'user', content: modelId.includes('anthropic') ? blocks : textOnly }],
          inferenceConfig: { maxTokens: opts.maxTokens ?? 2000, temperature: opts.temperature ?? 0.5 }
        })
      );
      const text = (res.output?.message?.content || []).map((c) => ('text' in c ? c.text : '')).join('');
      const data = parseModelJson<T>(text);
      if (data && typeof data === 'object') return { data, model: modelId };
      console.warn('[bedrock] unparseable reply from', modelId);
    } catch (e) {
      console.warn('[bedrock] model failed', modelId, (e as Error).message?.slice(0, 160));
    }
  }
  return null;
}
