export interface AiModelOption {
  id: string;
  label: string;
  provider: string;
}

export interface AiInfo {
  ok: boolean;
  configured: boolean;
  defaultModel: string;
  models: AiModelOption[];
  billingUrl: string;
  creditNotice: string;
}

export interface AiBriefResult {
  answer: string;
  model: string;
  requestId?: string | null;
  cost?: number | null;
}

export class AiRequestError extends Error {
  code: string;
  billingUrl?: string;
  requestId?: string | null;

  constructor(message: string, code = 'ai_error', billingUrl?: string, requestId?: string | null) {
    super(message);
    this.name = 'AiRequestError';
    this.code = code;
    this.billingUrl = billingUrl;
    this.requestId = requestId;
  }
}

async function readJson(res: Response): Promise<any> {
  try {
    return await res.json();
  } catch {
    return {};
  }
}

export async function fetchAiInfo(): Promise<AiInfo> {
  const res = await fetch('/api/ai', { cache: 'no-store' });
  const data = await readJson(res);
  if (!res.ok) {
    throw new AiRequestError(data.message || 'The AI service is not available.', data.error || 'ai_unavailable');
  }
  return data as AiInfo;
}

export async function generateRecoveryBrief(
  model: string,
  portfolio: Record<string, unknown>
): Promise<AiBriefResult> {
  const res = await fetch('/api/ai/brief', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, portfolio }),
  });
  const data = await readJson(res);
  if (!res.ok || !data.success) {
    throw new AiRequestError(
      data.message || 'RouterPlus could not complete the AI brief.',
      data.error || 'routerplus_error',
      data.billingUrl,
      data.requestId
    );
  }
  return data as AiBriefResult;
}
