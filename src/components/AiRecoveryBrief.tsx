import React, { useEffect, useState } from 'react';
import { Sparkles, RefreshCw, ExternalLink, AlertCircle, ShieldCheck } from 'lucide-react';
import { AiRequestError, fetchAiInfo, generateRecoveryBrief, type AiInfo } from '../services/aiService';

interface AiRecoveryBriefProps {
  portfolio: Record<string, unknown>;
}

export const AiRecoveryBrief: React.FC<AiRecoveryBriefProps> = ({ portfolio }) => {
  const [info, setInfo] = useState<AiInfo | null>(null);
  const [apiUnavailable, setApiUnavailable] = useState(false);
  const [model, setModel] = useState('');
  const [loading, setLoading] = useState(false);
  const [answer, setAnswer] = useState('');
  const [meta, setMeta] = useState<{ model?: string; requestId?: string | null; cost?: number | null } | null>(null);
  const [error, setError] = useState<{ message: string; code?: string; billingUrl?: string } | null>(null);

  useEffect(() => {
    let active = true;
    fetchAiInfo()
      .then((data) => {
        if (!active) return;
        setInfo(data);
        setApiUnavailable(false);
        const preferred = data.models.some((m) => m.id === data.defaultModel)
          ? data.defaultModel
          : data.models[0]?.id || '';
        setModel(preferred);
      })
      .catch(() => {
        if (!active) return;
        setApiUnavailable(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleGenerate = async () => {
    if (!model || loading) return;
    setLoading(true);
    setError(null);
    try {
      const result = await generateRecoveryBrief(model, portfolio);
      setAnswer(result.answer);
      setMeta({ model: result.model, requestId: result.requestId, cost: result.cost });
    } catch (err) {
      if (err instanceof AiRequestError) {
        setError({ message: err.message, code: err.code, billingUrl: err.billingUrl });
      } else {
        setError({
          message: 'Could not reach the AI service. Check that the API server is running.',
          code: 'network_error',
        });
      }
    } finally {
      setLoading(false);
    }
  };

  const needsCredit = error?.code === 'insufficient_quota' || error?.billingUrl;
  const notConfigured = info && !info.configured;

  return (
    <div className="p-5 sm:p-6 rounded-3xl bg-gradient-to-br from-indigo-50/90 via-white to-violet-50/80 dark:from-indigo-950/30 dark:via-zinc-950 dark:to-violet-950/30 border border-indigo-200/70 dark:border-indigo-800/50 shadow-sm">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-2xl bg-brand-gradient text-white flex items-center justify-center shadow-lg shadow-indigo-500/25 flex-shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white tracking-tight">
                AI Recovery Brief
              </h3>
              <span className="px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold uppercase tracking-wider">
                RouterPlus
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Get a short recovery brief from your dashboard metrics. No customer names or contact details are sent.
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <select
            aria-label="AI model"
            value={model}
            onChange={(e) => setModel(e.target.value)}
            disabled={!info?.models?.length || loading}
            className="px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-bold text-slate-700 dark:text-slate-200 outline-none focus:border-indigo-400 disabled:opacity-60"
          >
            {info?.models?.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
            {!info?.models?.length && <option value="">AI model</option>}
          </select>
          <button
            type="button"
            onClick={handleGenerate}
            disabled={loading || !model || !info || !info.configured}
            className="px-4 py-2 rounded-xl bg-brand-gradient text-white text-xs font-bold shadow-lg shadow-indigo-500/25 hover:opacity-90 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-1.5"
          >
            {loading ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                <span>Writing brief…</span>
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5" />
                <span>{answer ? 'Refresh Brief' : 'Generate Brief'}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {notConfigured && (
        <div className="mt-4 p-3 rounded-2xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <span>
            Set <b>ROUTERPLUS_API_KEY</b> in the server environment and restart the API to enable AI briefs.
          </span>
        </div>
      )}

      {apiUnavailable && (
        <div className="mt-4 p-3 rounded-2xl bg-slate-500/10 border border-slate-500/20 text-xs text-slate-600 dark:text-slate-300 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <span>The AI API server is not reachable. Start the server to use this feature.</span>
        </div>
      )}

      {error && (
        <div className="mt-4 p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <div className="space-y-1.5">
            <div>{error.message}</div>
            {needsCredit && (
              <a
                href={error.billingUrl || info?.billingUrl || 'https://app.routerplus.com/console/billing'}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-bold underline"
              >
                <span>Add RouterPlus credit</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        </div>
      )}

      {answer ? (
        <div className="mt-4 p-4 rounded-2xl bg-white/85 dark:bg-zinc-900/70 border border-indigo-100 dark:border-indigo-900/50">
          <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-200 whitespace-pre-wrap">{answer}</p>
          <div className="mt-3 pt-3 border-t border-slate-100 dark:border-zinc-800 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-slate-400">
            <span className="inline-flex items-center gap-1">
              <ShieldCheck className="w-3 h-3 text-emerald-500" />
              <span>Generated through RouterPlus</span>
            </span>
            {meta?.model && <span className="font-mono">{meta.model}</span>}
            {typeof meta?.cost === 'number' && <span>Cost: ${meta.cost.toFixed(4)}</span>}
            {meta?.requestId && <span className="font-mono">Request: {meta.requestId}</span>}
          </div>
        </div>
      ) : (
        !error && !notConfigured && !apiUnavailable && (
          <div className="mt-4 text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2">
            <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
            <span>Select a model and generate a brief from the current portfolio snapshot.</span>
          </div>
        )
      )}
    </div>
  );
};
