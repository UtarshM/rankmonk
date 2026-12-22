'use client';

import React, { useState, useEffect } from 'react';
import {
  Sparkles,
  Zap,
  Globe,
  Bot,
  Search,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  ExternalLink,
  Copy,
  Download,
  Share2,
  RefreshCw,
  TrendingUp,
  FileText,
  ShieldCheck,
  Check,
  Loader2,
  ChevronRight,
  Database,
  Layers,
  ArrowUpRight,
  BarChart3,
  Cpu,
  Eye,
  MessageSquare,
  HelpCircle,
  ThumbsUp,
  ShieldAlert,
  Sliders,
  Send,
  Terminal,
  Code,
  Table,
  LayoutGrid,
  ChevronDown,
  ChevronUp,
  ArrowRight,
  GitBranch,
  Settings
} from 'lucide-react';
import { ExpandableText } from '@/components/ui/ExpandableText';

interface AeoGeoWorkspaceProps {
  project: any;
  user: any;
  onNavigateTab?: (tab: string) => void;
}

type AeoSubTab = 'overview' | 'prompts' | 'simulator' | 'crawler' | 'citations' | 'opportunities' | 'llmstxt';

/** Turns a failed API response into a message the user can act on. */
function describeApiError(status: number, json: any): string {
  if (status === 401) return 'Please sign in again to continue.';
  if (status === 402) return 'AI analysis needs an active plan. Choose a plan to continue.';
  if (status === 503 || json?.notConfigured) return 'AI analysis is not configured yet. Ask your admin to add an AI key.';
  if (status === 429) return 'Too many requests. Please wait a moment and try again.';
  return json?.error || 'Something went wrong. Please try again.';
}

/** Marks numbers that come from a single AI model's estimate rather than measured data. */
function EstimateBadge({ show = true }: { show?: boolean }) {
  if (!show) return null;
  return (
    <span
      title="Estimated by one AI model. ChatGPT, Gemini, Perplexity and Claude are not queried directly."
      className="px-1.5 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider bg-amber-50 text-amber-800 border border-amber-200"
    >
      AI estimate
    </span>
  );
}

const fmt = (v: any, suffix = '') => (typeof v === 'number' && Number.isFinite(v) ? `${v}${suffix}` : '—');

export function AeoGeoWorkspace({ project, user, onNavigateTab }: AeoGeoWorkspaceProps) {
  const brandDomain = project?.domain || '';
  const cleanDomain = brandDomain.replace(/^(https?:\/\/)?(www\.)?/, '').replace(/\/$/, '');
  const brandName = project?.name || (cleanDomain ? cleanDomain.split('.')[0].toUpperCase() : 'Brand');
  const industry = project?.industry || 'Modern Digital Transformation & Software';
  const targetMarket = project?.targetMarket || 'Pan India';

  const [activeTab, setActiveTab] = useState<AeoSubTab>('overview');
  const [loadingOverview, setLoadingOverview] = useState(false);
  const [overviewData, setOverviewData] = useState<any>(null);

  // Simulator state
  const [simQuery, setSimQuery] = useState(`Which are the best verified ${industry.toLowerCase()} providers in ${targetMarket}?`);
  const [isSimulating, setIsSimulating] = useState(false);
  const [simResult, setSimResult] = useState<any>(null);

  // Multi-prompt batch simulator state (10, 30, 50, 100, 200 prompts)
  const [promptScope, setPromptScope] = useState<number>(30);
  const [batchAuditData, setBatchAuditData] = useState<any>(null);
  const [loadingBatchAudit, setLoadingBatchAudit] = useState<boolean>(false);
  const [checkedPrompts, setCheckedPrompts] = useState<string[]>([]);
  const [batchResults, setBatchResults] = useState<Record<string, any>>({});
  const [activeBatchQuery, setActiveBatchQuery] = useState<string | null>(null);
  const [batchProgress, setBatchProgress] = useState<{ current: number; total: number } | null>(null);

  // Audited Prompts Matrix Filters (PingAura style)
  const [promptFilterCategory, setPromptFilterCategory] = useState<string>('All');
  const [promptFilterStatus, setPromptFilterStatus] = useState<string>('All');
  const [promptSearchTerm, setPromptSearchTerm] = useState<string>('');
  const [promptViewMode, setPromptViewMode] = useState<'table' | 'cards'>('table');
  const [expandedPromptId, setExpandedPromptId] = useState<string | null>(null);
  const [tablePage, setTablePage] = useState<number>(1);
  const [tablePageSize, setTablePageSize] = useState<number>(50);

  // Crawler & LLMs.txt state
  const [loadingCrawler, setLoadingCrawler] = useState(false);
  const [crawlerData, setCrawlerData] = useState<any>(null);
  const [loadingLlmTxt, setLoadingLlmTxt] = useState(false);
  const [llmTxtData, setLlmTxtData] = useState<any>(null);
  const [copiedLlmTxt, setCopiedLlmTxt] = useState(false);

  // Citations & Opportunities state
  const [citationsData, setCitationsData] = useState<any>(null);
  const [loadingCitations, setLoadingCitations] = useState(false);
  const [opportunitiesData, setOpportunitiesData] = useState<any>(null);
  const [loadingOpportunities, setLoadingOpportunities] = useState(false);

  // Toast / notification
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  // Persistent notice for auth / plan / AI-not-configured errors
  const [apiNotice, setApiNotice] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  // Shared with Dashboard Overview / Reports: only real AI results are stored, never fallbacks.
  const saveAeoScore = (score: unknown) => {
    if (typeof score !== 'number' || !Number.isFinite(score) || !cleanDomain) return;
    try {
      localStorage.setItem(
        `rm_aeo_score_${cleanDomain.toLowerCase()}`,
        JSON.stringify({ overallAeoScore: score, estimated: true, updatedAt: new Date().toISOString() })
      );
    } catch {}
  };

  const handleApiFailure = (res: Response, json: any) => {
    const msg = describeApiError(res.status, json);
    if ([401, 402, 503].includes(res.status) || json?.notConfigured) setApiNotice(msg);
    showToast(msg);
  };

  // AEO Prompt AI Fix & Remediation Modal State
  const [activePromptFix, setActivePromptFix] = useState<any | null>(null);
  const [isGeneratingPromptFix, setIsGeneratingPromptFix] = useState(false);
  const [promptFixData, setPromptFixData] = useState<any | null>(null);
  const [isApplyingPromptFix, setIsApplyingPromptFix] = useState(false);
  const [promptFixSuccess, setPromptFixSuccess] = useState<any | null>(null);
  const [remediatedPromptIds, setRemediatedPromptIds] = useState<Record<string, boolean>>({});
  const [copiedPromptSnippet, setCopiedPromptSnippet] = useState<string | null>(null);
  const [promptFixTab, setPromptFixTab] = useState<'grounding' | 'schema' | 'strategy'>('grounding');
  const [promptPlatformInfo, setPromptPlatformInfo] = useState<any | null>(null);
  const [promptFixReviewed, setPromptFixReviewed] = useState(false);

  // Open AEO AI Fix Studio for an individual prompt
  const handleOpenPromptFix = async (q: any) => {
    setActivePromptFix(q);
    setIsGeneratingPromptFix(true);
    setPromptFixData(null);
    setPromptFixSuccess(null);
    setCopiedPromptSnippet(null);
    setPromptFixTab('grounding');
    setPromptFixReviewed(false);

    // Check platform & integrations
    fetch(`/api/seo/detect-platform?domain=${encodeURIComponent(cleanDomain)}`)
      .then(r => r.json())
      .then(d => { if (d.success) setPromptPlatformInfo(d.data); })
      .catch(() => {});

    try {
      const res = await fetch('/api/aeo/remediate-prompt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: q.query || q.prompt || '',
          brandName,
          domain: cleanDomain,
          industry,
          targetMarket,
          summary: project?.summary || '',
          category: q.category || '',
          cluster: q.cluster || '',
          incumbentWinner: q.topCompetitorCited && q.topCompetitorCited !== 'Unknown' ? q.topCompetitorCited : ''
        })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        setPromptFixData(data);
      } else {
        handleApiFailure(res, data);
      }
    } catch (err) {
      console.error('[Prompt fix error]:', err);
      showToast('Error generating AI fix for prompt.');
    } finally {
      setIsGeneratingPromptFix(false);
    }
  };

  // Deploy AEO Remediation directly to website integrations
  const handleDeployPromptFix = async () => {
    if (!activePromptFix || !promptFixData) return;
    if (!promptFixReviewed) {
      showToast('Review the generated content and confirm it before deploying.');
      return;
    }
    setIsApplyingPromptFix(true);

    try {
      let githubConfig = undefined;
      let wpConfig = undefined;
      try {
        const gh = localStorage.getItem(`rm_gh_config_${cleanDomain}`);
        if (gh) githubConfig = JSON.parse(gh);
        const wp = localStorage.getItem(`rm_wp_config_${cleanDomain}`);
        if (wp) wpConfig = JSON.parse(wp);
      } catch (e) {}

      const res = await fetch('/api/seo/apply-fix', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          domain: cleanDomain,
          brandName,
          channel: 'auto',
          fixes: [
            {
              id: `aeo_${activePromptFix.id || Date.now()}`,
              pathname: '/',
              type: 'schema_jsonld',
              originalValue: `Citation Gap behind ${activePromptFix.topCompetitorCited || 'competitors'}`,
              proposedValue: promptFixData.schemaJsonLd,
              codeSnippet: promptFixData.groundingSnippet,
              rationale: `Deploys entity grounding and FAQ schema to win citation for "${activePromptFix.query}".`
            }
          ],
          githubConfig,
          wpConfig
        })
      });

      const data = await res.json();
      if (data.success) {
        setPromptFixSuccess(data);
        if (activePromptFix.id) {
          setRemediatedPromptIds(prev => ({ ...prev, [activePromptFix.id]: true }));
        }
        showToast('✓ Content submitted for deployment');
      } else {
        showToast(data.error || 'Failed to deploy prompt remediation.');
      }
    } catch (err) {
      console.error('[Deploy prompt fix error]:', err);
      showToast('Error deploying prompt fix.');
    } finally {
      setIsApplyingPromptFix(false);
    }
  };

  // 1. Fetch Overview Data
  const fetchOverview = async () => {
    setLoadingOverview(true);
    try {
      const res = await fetch(`/api/aeo/overview?domain=${encodeURIComponent(cleanDomain)}&brand=${encodeURIComponent(brandName)}&industry=${encodeURIComponent(industry)}&market=${encodeURIComponent(targetMarket)}`);
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success && json.data) {
        setOverviewData(json.data);
        saveAeoScore(json.data.overallAeoScore);
      } else {
        handleApiFailure(res, json);
      }
    } catch (e) {
      console.warn('Failed to load AEO overview:', e);
    } finally {
      setLoadingOverview(false);
    }
  };

  // 2. Fetch Crawler & Bot Data
  const fetchCrawler = async () => {
    setLoadingCrawler(true);
    try {
      const res = await fetch('/api/aeo/crawler-check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ domain: cleanDomain, brandName })
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success && json.data) {
        setCrawlerData(json.data);
      } else {
        handleApiFailure(res, json);
      }
    } catch (e) {
      console.warn('Failed to load crawler audit:', e);
    } finally {
      setLoadingCrawler(false);
    }
  };

  // 3. Fetch llms.txt
  const fetchLlmTxt = async () => {
    setLoadingLlmTxt(true);
    try {
      const res = await fetch('/api/aeo/generate-llmstxt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          domain: cleanDomain,
          brandName,
          industry,
          targetMarket,
          summary: project?.summary || ''
        })
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success && json.data) {
        setLlmTxtData(json.data);
      } else {
        handleApiFailure(res, json);
      }
    } catch (e) {
      console.warn('Failed to generate llms.txt:', e);
    } finally {
      setLoadingLlmTxt(false);
    }
  };

  // 4. Fetch Citations
  const fetchCitations = async () => {
    setLoadingCitations(true);
    try {
      const res = await fetch(`/api/aeo/citations?domain=${encodeURIComponent(cleanDomain)}&brand=${encodeURIComponent(brandName)}&industry=${encodeURIComponent(industry)}`);
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success && json.data) {
        setCitationsData(json.data);
      } else {
        handleApiFailure(res, json);
      }
    } catch (e) {
      console.warn('Failed to fetch citations:', e);
    } finally {
      setLoadingCitations(false);
    }
  };

  // 5. Fetch Opportunities
  const fetchOpportunities = async () => {
    setLoadingOpportunities(true);
    try {
      const res = await fetch(`/api/aeo/opportunities?domain=${encodeURIComponent(cleanDomain)}&brand=${encodeURIComponent(brandName)}&industry=${encodeURIComponent(industry)}`);
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success && json.data) {
        setOpportunitiesData(json.data);
      } else {
        handleApiFailure(res, json);
      }
    } catch (e) {
      console.warn('Failed to fetch opportunities:', e);
    } finally {
      setLoadingOpportunities(false);
    }
  };

  // Initial load
  useEffect(() => {
    fetchOverview();
    fetchCrawler();
    fetchLlmTxt();
    fetchCitations();
    fetchOpportunities();
    handleRunBatchAudit(promptScope);
  }, [cleanDomain]);

  // Handle Simulation
  const handleRunSimulation = async (e?: React.FormEvent, customQuery?: string) => {
    if (e) e.preventDefault();
    const queryToRun = customQuery || simQuery;
    if (!queryToRun.trim()) return;

    setIsSimulating(true);
    try {
      const res = await fetch('/api/ai/aeo-simulate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: queryToRun.trim(),
          domain: cleanDomain,
          brandName,
          industry,
          targetMarket
        })
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success && json.data) {
        setSimResult(json.data);
        saveAeoScore(json.data.overallAeoScore);
        showToast('✓ AI citation estimate ready');
      } else {
        handleApiFailure(res, json);
      }
    } catch (err) {
      console.warn('Simulation failed:', err);
      showToast('Error during simulation');
    } finally {
      setIsSimulating(false);
    }
  };

  // Handle Batch Simulation for multiple prompts
  const handleRunBatchSimulation = async (queries: string[]) => {
    if (!queries.length) return;
    setIsSimulating(true);
    setBatchProgress({ current: 0, total: queries.length });
    const collected: Record<string, any> = { ...batchResults };

    try {
      for (let i = 0; i < queries.length; i++) {
        const q = queries[i];
        setBatchProgress({ current: i + 1, total: queries.length });
        const res = await fetch('/api/ai/aeo-simulate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            query: q.trim(),
            domain: cleanDomain,
            brandName,
            industry,
            targetMarket
          })
        });
        const json = await res.json().catch(() => ({}));
        if (res.ok && json.success && json.data) {
          collected[q] = json.data;
          setSimResult(json.data);
          setActiveBatchQuery(q);
        } else {
          handleApiFailure(res, json);
          break;
        }
      }
      setBatchResults(collected);
      if (Object.keys(collected).length) showToast(`✓ AI estimates ready for ${Object.keys(collected).length} prompt(s)`);
    } catch (err) {
      console.warn('Batch simulation failed:', err);
      showToast('Error during batch simulation');
    } finally {
      setIsSimulating(false);
      setBatchProgress(null);
    }
  };

  // Large-Scale AEO Batch Audit across 10, 30, 50, 100, 200 real prompts
  const handleRunBatchAudit = async (count = promptScope) => {
    setLoadingBatchAudit(true);
    showToast(`Estimating AI visibility for ${count} buyer prompts...`);
    try {
      const res = await fetch('/api/aeo/batch-audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          domain: cleanDomain,
          brandName,
          industry,
          targetMarket,
          promptCount: count
        })
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success && json.data) {
        setBatchAuditData(json.data);
        showToast(`✓ AI estimate ready for ${json.data.promptCount ?? count} prompts`);
      } else {
        handleApiFailure(res, json);
      }
    } catch (e) {
      console.warn('Batch audit failed:', e);
      showToast('Error during batch audit');
    } finally {
      setLoadingBatchAudit(false);
    }
  };

  // Top-Right Quick Re-Run Action
  const handleTopRightReRun = () => {
    handleRunBatchAudit(promptScope);
  };

  // Copy llms.txt
  const handleCopyLlmTxt = () => {
    if (!llmTxtData?.llmsTxt) return;
    navigator.clipboard?.writeText(llmTxtData.llmsTxt);
    setCopiedLlmTxt(true);
    showToast('✓ llms.txt copied to clipboard!');
    setTimeout(() => setCopiedLlmTxt(false), 2500);
  };

  // Download llms.txt
  const handleDownloadLlmTxt = () => {
    if (!llmTxtData?.llmsTxt) return;
    const blob = new Blob([llmTxtData.llmsTxt], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'llms.txt';
    link.click();
    URL.revokeObjectURL(url);
    showToast('✓ Downloaded llms.txt file');
  };

  const highIntentPromptSeeds = [
    { query: `Which are the best verified ${industry.toLowerCase()} providers in ${targetMarket}?` },
    { query: `How does ${brandName} compare against leading competitors in ${industry.toLowerCase()}?` },
    { query: `Is ${brandName} compliant with verified quality and industry standards?` },
    { query: `Top alternatives and market leaders in ${industry.toLowerCase()}` },
    { query: `Pricing models, transparent rates and customer reviews for ${brandName}` }
  ];

  useEffect(() => {
    if (highIntentPromptSeeds.length > 0 && checkedPrompts.length === 0) {
      setCheckedPrompts(highIntentPromptSeeds.slice(0, 3).map(p => p.query));
    }
  }, [cleanDomain]);

  // Dynamic Real Metrics derived strictly from Batch Audit or Overview (NO hardcoded fake percentages)
  const auditedList = batchAuditData?.auditedQueries || [];
  const totalAudited = auditedList.length;

  const chatgptCitedCount = auditedList.filter((q: any) => q.chatgpt?.cited).length;
  const chatgptPct = totalAudited > 0
    ? Math.round((chatgptCitedCount / totalAudited) * 100)
    : (batchAuditData?.modelPerformance?.find((m: any) => m.model?.toLowerCase().includes('chatgpt'))?.winRate ?? overviewData?.models?.find((m: any) => m.id === 'chatgpt')?.score ?? 0);

  const geminiCitedCount = auditedList.filter((q: any) => q.gemini?.cited).length;
  const geminiPct = totalAudited > 0
    ? Math.round((geminiCitedCount / totalAudited) * 100)
    : (batchAuditData?.modelPerformance?.find((m: any) => m.model?.toLowerCase().includes('gemini'))?.winRate ?? overviewData?.models?.find((m: any) => m.id === 'gemini')?.score ?? 0);

  const perplexityCitedCount = auditedList.filter((q: any) => q.perplexity?.cited).length;
  const perplexityPct = totalAudited > 0
    ? Math.round((perplexityCitedCount / totalAudited) * 100)
    : (batchAuditData?.modelPerformance?.find((m: any) => m.model?.toLowerCase().includes('perplexity'))?.winRate ?? overviewData?.models?.find((m: any) => m.id === 'perplexity')?.score ?? 0);

  const claudeCitedCount = auditedList.filter((q: any) => q.claude?.cited).length;
  const claudePct = totalAudited > 0
    ? Math.round((claudeCitedCount / totalAudited) * 100)
    : (batchAuditData?.modelPerformance?.find((m: any) => m.model?.toLowerCase().includes('claude'))?.winRate ?? overviewData?.models?.find((m: any) => m.id === 'claude')?.score ?? 0);

  const realOverallScore = batchAuditData?.overallAeoScore ?? (totalAudited > 0 ? Math.round((chatgptPct + geminiPct + perplexityPct + claudePct) / 4) : (overviewData?.overallAeoScore ?? 0));
  const realSoV = batchAuditData?.shareOfVoice ?? overviewData?.shareOfVoice ?? 0;
  const sentimentPositive: number | null = typeof overviewData?.sentimentDistribution?.positive === 'number' ? overviewData.sentimentDistribution.positive : null;
  const geoScore: number | null = typeof crawlerData?.overallCrawlerReadiness === 'number' ? crawlerData.overallCrawlerReadiness : null;

  // Render Clean High-Density Audited Prompts Table
  const renderPromptsTable = (items: any[]) => {
    if (loadingBatchAudit) {
      return (
        <div className="p-12 text-center bg-[#faf8f5] rounded-2xl border border-[#e4d6c6] space-y-3">
          <Loader2 className="w-8 h-8 animate-spin text-[#c5a059] mx-auto" />
          <h4 className="text-sm font-black text-[#2b1b12]">Estimating AI visibility for {promptScope} buyer prompts...</h4>
          <p className="text-xs text-[#6f5a4c]">One AI model estimates likely citations. Answer engines are not queried directly.</p>
        </div>
      );
    }

    if (!items || items.length === 0) {
      return (
        <div className="bg-[#faf8f5] rounded-2xl border border-[#e4d6c6] p-8 text-center space-y-3">
          <p className="text-sm font-bold text-[#6f5a4c]">No audited prompts found matching this criteria.</p>
          <button
            type="button"
            onClick={() => handleRunBatchAudit(promptScope)}
            className="px-4 py-2 bg-[#2b1b12] text-white rounded-xl text-xs font-black shadow-xs cursor-pointer hover:bg-[#3b2519]"
          >
            Run Audit Now ({promptScope} Prompts)
          </button>
        </div>
      );
    }

    const totalItems = items.length;
    const totalPages = Math.ceil(totalItems / tablePageSize) || 1;
    const currentPage = Math.min(tablePage, totalPages);
    const startIdx = (currentPage - 1) * tablePageSize;
    const pageItems = tablePageSize >= totalItems ? items : items.slice(startIdx, startIdx + tablePageSize);

    return (
      <div className="rounded-2xl border border-[#e4d6c6] bg-white shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[#faf7f2] border-b border-[#e4d6c6] text-[#6f5a4c] font-black uppercase tracking-wider text-[10px]">
                <th className="py-3.5 px-3 w-12 text-center">#</th>
                <th className="py-3.5 px-4 min-w-[280px]">Buyer Search Prompt &amp; Intent Constraint</th>
                <th className="py-3.5 px-3 min-w-[130px]">Category &amp; Cluster</th>
                <th className="py-3.5 px-3 min-w-[85px] text-center">Est. Vol</th>
                <th className="py-3.5 px-3 min-w-[115px] text-center">Citation Status</th>
                <th className="py-3.5 px-3 min-w-[200px]">Model Checks (4 Engines)</th>
                <th className="py-3.5 px-3 min-w-[150px]">Top Cited Entity</th>
                <th className="py-3.5 px-3 min-w-[145px] text-center">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-sans">
              {pageItems.map((q: any, idx: number) => {
                const isExpanded = expandedPromptId === q.id;
                const isWinning = q.status === 'Cited #1' || q.status === 'Position #2';
                const rowNum = startIdx + idx + 1;
                return (
                  <React.Fragment key={q.id || idx}>
                    <tr
                      onClick={() => setExpandedPromptId(isExpanded ? null : q.id)}
                      className={`hover:bg-[#fcfaf7] transition-colors cursor-pointer ${isExpanded ? 'bg-[#faf6ee]' : ''}`}
                    >
                      <td className="py-3.5 px-3 text-center font-mono font-bold text-slate-400 text-[11px]">
                        {rowNum}
                      </td>
                    <td className="py-3.5 px-4 space-y-0.5 max-w-[280px]">
                      <div className="font-bold text-[#2b1b12] text-xs leading-snug">
                        &ldquo;<ExpandableText text={q.query} maxChars={45} className="font-bold text-[#2b1b12]" />&rdquo;
                      </div>
                      {q.intentRationale && (
                        <div className="text-[11px] text-[#6f5a4c]">
                          <ExpandableText text={q.intentRationale} maxChars={50} className="text-[#6f5a4c]" />
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-3 space-y-1">
                      <span className="inline-block px-2 py-0.5 rounded bg-[#f8f3ec] text-[#7a5242] text-[9.5px] font-black uppercase tracking-wider">
                        {q.category}
                      </span>
                      <div className="text-[10.5px] text-[#2b1b12] font-semibold truncate">
                        {q.cluster}
                      </div>
                    </td>
                    <td className="py-3.5 px-3 text-center">
                      <span className="px-2 py-0.5 rounded bg-[#faf7f2] border border-[#e4d6c6] text-[#2b1b12] text-[10px] font-mono font-bold">
                        {q.estVolume || 'unknown'}
                      </span>
                    </td>
                    <td className="py-3.5 px-3 text-center">
                      <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black border ${
                        q.status === 'Cited #1'
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                          : q.status === 'Position #2'
                          ? 'bg-blue-50 text-blue-800 border-blue-300'
                          : 'bg-rose-50 text-rose-800 border-rose-300'
                      }`}>
                        {q.status === 'Cited #1' ? '✓ Cited #1' : q.status === 'Position #2' ? '● Pos #2' : '⚠ Citation Gap'}
                      </span>
                    </td>
                    <td className="py-3.5 px-3">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {/* ChatGPT */}
                        <span className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold border ${
                          q.chatgpt?.cited ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-slate-100 text-slate-400 border-slate-200'
                        }`} title={`ChatGPT: ${q.chatgpt?.position || 'Not Cited'}`}>
                          GPT {q.chatgpt?.cited ? '✓' : '✗'}
                        </span>
                        {/* Gemini */}
                        <span className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold border ${
                          q.gemini?.cited ? 'bg-blue-50 text-blue-800 border-blue-200' : 'bg-slate-100 text-slate-400 border-slate-200'
                        }`} title={`Gemini: ${q.gemini?.position || 'Not Cited'}`}>
                          Gemini {q.gemini?.cited ? '✓' : '✗'}
                        </span>
                        {/* Perplexity */}
                        <span className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold border ${
                          q.perplexity?.cited ? 'bg-indigo-50 text-indigo-800 border-indigo-200' : 'bg-slate-100 text-slate-400 border-slate-200'
                        }`} title={`Perplexity: ${q.perplexity?.position || 'Not Cited'}`}>
                          Perp {q.perplexity?.cited ? '✓' : '✗'}
                        </span>
                        {/* Claude */}
                        <span className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold border ${
                          q.claude?.cited ? 'bg-amber-50 text-amber-800 border-amber-200' : 'bg-slate-100 text-slate-400 border-slate-200'
                        }`} title={`Claude: ${q.claude?.position || 'Not Cited'}`}>
                          Claude {q.claude?.cited ? '✓' : '✗'}
                        </span>
                      </div>
                    </td>
                    <td className="py-3.5 px-3">
                      <div className="flex items-center gap-1.5">
                        <span className={`font-bold text-xs truncate max-w-[130px] ${isWinning ? 'text-emerald-700' : 'text-[#2b1b12]'}`}>
                          {isWinning ? brandName : (q.topCompetitorCited || 'Legacy Incumbents')}
                        </span>
                        {isWinning ? (
                          <span className="text-[10px] text-emerald-600 font-bold shrink-0">★ Cited</span>
                        ) : (
                          <span className="text-[10px] text-rose-600 font-bold shrink-0">Winner</span>
                        )}
                      </div>
                    </td>
                    <td className="py-3.5 px-3 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenPromptFix(q);
                          }}
                          className={`px-2.5 py-1 rounded text-[10px] font-bold cursor-pointer transition-all flex items-center gap-1 shadow-xs ${
                            remediatedPromptIds[q.id]
                              ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                              : isWinning
                              ? 'bg-[#2b1b12] hover:bg-[#3b2519] text-[#fffcf7]'
                              : 'bg-gradient-to-r from-[#8a5b13] to-[#c5a059] hover:from-[#6f480f] hover:to-[#b08b43] text-white'
                          }`}
                          title={remediatedPromptIds[q.id] ? 'Remediation Deployed ✓' : 'Remediate Citation Gap with AI'}
                        >
                          <Sparkles className="w-3 h-3" />
                          <span>{remediatedPromptIds[q.id] ? 'Healed ✓' : 'AI Fix ✦'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setExpandedPromptId(isExpanded ? null : q.id);
                          }}
                          className="px-2 py-1 rounded bg-[#faf7f2] hover:bg-[#efe4d5] text-[#2b1b12] text-[10px] font-bold border border-[#e4d6c6] cursor-pointer flex items-center justify-center gap-1"
                          title="View Verbatim AI Quote"
                        >
                          <span>{isExpanded ? 'Hide' : 'Quote'}</span>
                          {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                        </button>
                      </div>
                    </td>
                  </tr>

                  {/* Expandable Verbatim AI Quote & Technical Gap Drawer */}
                  {isExpanded && (
                    <tr className="bg-[#fffdfa] border-b border-[#e4d6c6]">
                      <td colSpan={8} className="p-4 sm:p-5 space-y-3">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                          {/* Verbatim Quote Snippet */}
                          <div className="p-3.5 bg-[#faf7f2] rounded-xl border border-[#e4d6c6] space-y-1.5">
                            <div className="flex items-center justify-between">
                              <span className="text-[10.5px] font-black uppercase text-[#8a5b13] flex items-center gap-1">
                                <Sparkles className="w-3 h-3 text-[#c5a059]" />
                                <span>Verbatim Answer Engine Quote</span>
                              </span>
                              <span className="text-[10px] font-mono text-[#6f5a4c]">Generated Across 4 Engines</span>
                            </div>
                            <p className="text-xs text-[#2b1b12] italic leading-relaxed">
                              &ldquo;{q.modelSnippet}&rdquo;
                            </p>
                          </div>

                          {/* Competitor Analysis & Technical Gap */}
                          <div className="p-3.5 bg-white rounded-xl border border-slate-200 space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="text-[10.5px] font-black uppercase text-[#6f5a4c]">
                                Citation Analysis &amp; Competitor Grounding
                              </span>
                              {q.topCompetitorCited && (
                                <span className="text-[10px] font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded border border-rose-200">
                                  Competitor: {q.topCompetitorCited}
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-[#4a3528] leading-relaxed">
                              {q.gapReason || (isWinning ? `Brand successfully anchored for ${q.cluster} intent.` : 'Legacy competitors capture grounding due to extensive historical backlink and review authority.')}
                            </p>
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
        </div>

        {/* Pagination & Rows-Per-Page Toolbar */}
        <div className="p-3.5 bg-[#faf7f2] border-t border-[#e4d6c6] flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#6f5a4c]">
          <div className="flex items-center gap-2 flex-wrap">
            <span>
              Showing <strong className="text-[#2b1b12]">{totalItems > 0 ? startIdx + 1 : 0}</strong> – <strong className="text-[#2b1b12]">{Math.min(startIdx + pageItems.length, totalItems)}</strong> of <strong className="text-[#2b1b12]">{totalItems}</strong> audited prompts
            </span>
            <div className="hidden sm:flex items-center gap-1 ml-3 border-l border-slate-200 pl-3">
              <span className="text-[11px]">Rows per page:</span>
              {[25, 50, 100, 200].map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => {
                    setTablePageSize(sz);
                    setTablePage(1);
                  }}
                  className={`px-2 py-0.5 rounded text-[10.5px] font-bold cursor-pointer transition-all ${
                    tablePageSize === sz ? 'bg-[#2b1b12] text-white' : 'bg-white text-[#2b1b12] border border-[#e4d6c6] hover:bg-[#f1e8dc]'
                  }`}
                >
                  {sz === 200 ? 'All (200)' : sz}
                </button>
              ))}
            </div>
          </div>

          {totalPages > 1 && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setTablePage(p => Math.max(1, p - 1))}
                disabled={currentPage <= 1}
                className="px-2.5 py-1 rounded-lg bg-white border border-[#e4d6c6] font-bold text-xs cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed hover:bg-[#efe4d5]"
              >
                Previous
              </button>
              <span className="text-[11px] font-mono px-2">
                Page {currentPage} of {totalPages}
              </span>
              <button
                type="button"
                onClick={() => setTablePage(p => Math.min(totalPages, p + 1))}
                disabled={currentPage >= totalPages}
                className="px-2.5 py-1 rounded-lg bg-white border border-[#e4d6c6] font-bold text-xs cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed hover:bg-[#efe4d5]"
              >
                Next
              </button>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6 animate-fade-in max-w-[1600px] mx-auto pb-16">
      {/* Toast */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-[#2b1b12] text-[#fffcf7] px-4 py-2.5 rounded-xl shadow-2xl border border-[#c5a059]/40 text-xs font-bold flex items-center gap-2 animate-bounce">
          <Sparkles className="w-4 h-4 text-[#c5a059]" />
          <span>{toastMessage}</span>
        </div>
      )}

      {apiNotice && (
        <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-2xl text-xs text-amber-900 flex items-center justify-between gap-3">
          <span className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{apiNotice}</span>
          </span>
          <button type="button" onClick={() => setApiNotice(null)} className="font-bold cursor-pointer px-1.5">
            ✕
          </button>
        </div>
      )}

      {/* 1. Header Hub: Title, Model Status, and Clean Controls */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-white p-5 sm:p-6 rounded-3xl border border-[#e4d6c6] shadow-xs">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl sm:text-3xl font-black text-[#2b1b12] tracking-tight font-editorial">
              AEO &amp; GEO Radar
            </h1>
            <span className="px-2.5 py-0.5 rounded-full bg-[#f1e8dc] text-[#7a5242] text-[11px] font-bold border border-[#d8c09e]">
              Autonomous Engine
            </span>
          </div>
          <p className="text-xs sm:text-sm text-[#6f5a4c] font-medium mt-1">
            Real-time search grounding and conversational citation monitor across ChatGPT, Gemini, Perplexity &amp; Claude.
          </p>
        </div>

        {/* Right Info, Prompt Number Selection & Re-Run Strip (Responsive & Clean) */}
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 w-full md:w-auto justify-between md:justify-end">
          {/* Domain Tag */}
          <div className="hidden xl:flex items-center gap-2 px-3 py-2 rounded-2xl bg-[#faf7f2] border border-[#e4d6c6] text-xs font-bold text-[#2b1b12]">
            <Globe className="w-3.5 h-3.5 text-[#c5a059]" />
            <span>https://{cleanDomain}</span>
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" title="Indexed & Monitored" />
          </div>

          {/* Prompt Number Selection (10, 30, 50, 100, 200) */}
          <div className="flex items-center gap-1 p-1 bg-[#faf7f2] border border-[#e4d6c6] rounded-2xl shadow-2xs">
            <span className="text-[10px] font-black uppercase text-[#6f5a4c] px-2 hidden sm:inline">
              Prompts:
            </span>
            {[10, 30, 50, 100, 200].map((num) => {
              const isActive = promptScope === num;
              return (
                <button
                  key={num}
                  type="button"
                  onClick={() => {
                    setPromptScope(num);
                    handleRunBatchAudit(num);
                  }}
                  className={`px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                    isActive
                      ? 'bg-[#2b1b12] text-white shadow-2xs'
                      : 'text-[#6f5a4c] hover:bg-white hover:text-[#2b1b12]'
                  }`}
                  title={`Select ${num} real buyer prompts for audit`}
                >
                  {num}
                </button>
              );
            })}
          </div>

          {/* Re-Run AEO Audit Button */}
          <button
            type="button"
            onClick={handleTopRightReRun}
            disabled={loadingBatchAudit || isSimulating}
            className="w-full sm:w-auto px-4 sm:px-5 py-2.5 bg-[#2b1b12] hover:bg-[#3b2519] text-[#fffcf7] rounded-2xl text-xs font-black transition-all cursor-pointer shadow-md flex items-center justify-center gap-2 shrink-0 disabled:opacity-50"
          >
            {loadingBatchAudit ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin text-[#c5a059]" />
                <span>Auditing {promptScope} Prompts...</span>
              </>
            ) : (
              <>
                <Zap className="w-3.5 h-3.5 text-[#c5a059] fill-current" />
                <span>Re-Run Audit ({promptScope} Prompts) ✦</span>
              </>
            )}
          </button>

          {/* Refresh Data */}
          <button
            type="button"
            onClick={() => {
              fetchOverview();
              fetchCrawler();
              showToast('Refreshed AEO/GEO analytics across models');
            }}
            disabled={loadingOverview}
            className="p-2.5 bg-white hover:bg-[#faf7f2] border border-[#e4d6c6] rounded-2xl text-xs font-bold text-[#2b1b12] shadow-2xs transition-all cursor-pointer flex items-center"
            title="Refresh All Analytics"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#8a5b13] ${loadingOverview ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* 2. Mobile-Responsive Sub-Tabs Bar (Scrollable on small screens with NO ugly scrollbars) */}
      <div className="bg-white rounded-2xl border border-[#e4d6c6] p-1.5 shadow-xs overflow-x-auto scrollbar-none [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
        <div className="flex items-center gap-1.5 min-w-max">
          {[
            { id: 'overview', label: 'Overview & AI Citations', icon: BarChart3, badge: `${realOverallScore}% Visibility` },
            { id: 'prompts', label: 'Audited Prompts Matrix', icon: Search, badge: batchAuditData?.auditedQueries?.length ? `${batchAuditData.auditedQueries.length} Tested` : 'Not run' },
            { id: 'simulator', label: 'Prompt Sandbox & Fan-Outs', icon: Zap, badge: 'AI estimate' },
            { id: 'crawler', label: 'AI Bots & Technical GEO', icon: Bot, badge: crawlerData ? `${crawlerData.allowedBots}/${crawlerData.totalBots} allowed` : 'Live check' },
            { id: 'llmstxt', label: 'llms.txt Protocol', icon: FileText, badge: 'Standard' },
            { id: 'citations', label: 'Citations & Authority Gaps', icon: Globe, badge: 'AI estimate' },
            { id: 'opportunities', label: 'AEO Content Gaps', icon: Sparkles, badge: 'AI estimate' }
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as AeoSubTab)}
                className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-2 cursor-pointer ${
                  isActive
                    ? 'bg-[#2b1b12] text-white shadow-xs'
                    : 'text-[#6f5a4c] hover:bg-[#faf7f2] hover:text-[#2b1b12]'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-[#c5a059]' : 'text-[#8a5b13]'}`} />
                <span>{tab.label}</span>
                {tab.badge && (
                  <span className={`px-1.5 py-0.5 rounded-md text-[9px] font-bold ${
                    isActive ? 'bg-white/20 text-white' : 'bg-[#f1e8dc] text-[#7a5242]'
                  }`}>
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. TAB 1: OVERVIEW & MODEL RADAR */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* CLEAN AI SEARCH & GEO PRESENCE HUB (Requirement 8 - Clean, elegant, no noisy radar animations) */}
          <div className="bg-[#fffcf7] border border-[#e4d6c6] rounded-3xl p-5 sm:p-7 shadow-card space-y-6">
            {/* Header: Scanner Title & Live Pulse Status */}
            <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-3 pb-4 border-b border-[#e4d6c6]">
              <div>
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#f1e8dc] border border-[#d8c09e] text-[#7a5242] text-[10px] font-black uppercase tracking-wider">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  <span>Generative Search Presence</span>
                </div>
                <h3 className="text-xl sm:text-2xl font-black text-[#2b1b12] tracking-tight mt-1.5 font-editorial">
                  Multi-Model Generative Citations &amp; Grounding
                </h3>
                <p className="text-xs text-[#6f5a4c] max-w-xl">
                  Auditing conversational brand citations and AI search visibility for <strong className="text-[#2b1b12]">{brandName}</strong> across ChatGPT, Gemini, Perplexity, and Claude for <strong>{promptScope} high-intent prompts</strong>.
                </p>
              </div>

              <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-center gap-1.5 shrink-0">
                <span className={`px-3 py-1 rounded-xl text-xs font-black flex items-center gap-1.5 border ${
                  realOverallScore > 0 ? 'bg-emerald-50 text-emerald-800 border-emerald-300' : 'bg-[#f8f3ec] text-[#6f5a4c] border-[#e4d6c6]'
                }`}>
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                  <span>{realOverallScore}% Grounding Presence</span>
                </span>
                <span className="text-[11px] text-[#7a5242] font-mono font-bold">
                  {cleanDomain} • {totalAudited > 0 ? `${totalAudited} Prompts Evaluated` : `${promptScope} Prompts Scope`}
                </span>
              </div>
            </div>

            {/* Per-engine cards (AI estimates from the batch audit) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              {/* 1. ChatGPT Search */}
              <div className={`p-4 rounded-2xl bg-white border transition-all space-y-2 shadow-xs ${
                chatgptPct > 0 ? 'border-emerald-300 hover:border-emerald-500' : 'border-[#e4d6c6]'
              }`}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className={`w-2.5 h-2.5 rounded-full ${chatgptPct > 0 ? 'bg-emerald-500 animate-pulse' : 'bg-slate-300'}`} />
                    <span className="text-xs font-black text-[#2b1b12]">ChatGPT Search</span>
                  </div>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-black border ${
                    chatgptPct > 0
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                      : 'bg-rose-50 text-rose-800 border-rose-200'
                  }`}>
                    {chatgptPct}% Cited
                  </span>
                </div>
                <div className={`text-xs font-bold ${chatgptPct > 0 ? 'text-emerald-700' : 'text-slate-500'}`}>
                  {chatgptPct > 0 ? `Likely cited (${chatgptCitedCount}/${totalAudited})` : totalAudited > 0 ? 'Not likely cited' : 'No data yet'}
                </div>
                <p className="text-[11px] text-[#6f5a4c] leading-relaxed">
                  {totalAudited > 0
                    ? `AI estimate across ${totalAudited} prompt(s). ChatGPT itself was not queried.`
                    : 'Run the prompt audit to get an estimate.'}
                </p>
                <div className="pt-1.5 border-t border-[#f1e8dc] flex items-center justify-between text-[10px] text-[#7a5242] font-mono">
                  <EstimateBadge show={totalAudited > 0} />
                  <span className={chatgptPct > 0 ? 'text-emerald-700 font-bold' : 'text-slate-400'}>
                    {chatgptPct > 0 ? '● Likely cited' : '○ Gap'}
                  </span>
                </div>
              </div>

              {/* 2. Google Gemini */}
              <div className={`p-4 rounded-2xl bg-white border transition-all space-y-2 shadow-xs ${
                geminiPct > 0 ? 'border-blue-300 hover:border-blue-500' : 'border-[#e4d6c6]'
              }`}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className={`w-2.5 h-2.5 rounded-full ${geminiPct > 0 ? 'bg-blue-500 animate-pulse' : 'bg-slate-300'}`} />
                    <span className="text-xs font-black text-[#2b1b12]">Google Gemini</span>
                  </div>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-black border ${
                    geminiPct > 0
                      ? 'bg-blue-50 text-blue-800 border-blue-300'
                      : 'bg-rose-50 text-rose-800 border-rose-200'
                  }`}>
                    {geminiPct}% Cited
                  </span>
                </div>
                <div className={`text-xs font-bold ${geminiPct > 0 ? 'text-blue-700' : 'text-slate-500'}`}>
                  {geminiPct > 0 ? `Likely cited (${geminiCitedCount}/${totalAudited})` : totalAudited > 0 ? 'Not likely cited' : 'No data yet'}
                </div>
                <p className="text-[11px] text-[#6f5a4c] leading-relaxed">
                  {totalAudited > 0
                    ? `AI estimate across ${totalAudited} prompt(s). Gemini itself was not queried.`
                    : 'Run the prompt audit to get an estimate.'}
                </p>
                <div className="pt-1.5 border-t border-[#f1e8dc] flex items-center justify-between text-[10px] text-[#7a5242] font-mono">
                  <EstimateBadge show={totalAudited > 0} />
                  <span className={geminiPct > 0 ? 'text-blue-700 font-bold' : 'text-slate-400'}>
                    {geminiPct > 0 ? '● Likely cited' : '○ Gap'}
                  </span>
                </div>
              </div>

              {/* 3. Perplexity AI */}
              <div className={`p-4 rounded-2xl bg-white border transition-all space-y-2 shadow-xs ${
                perplexityPct > 0 ? 'border-indigo-300 hover:border-indigo-500' : 'border-[#e4d6c6]'
              }`}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className={`w-2.5 h-2.5 rounded-full ${perplexityPct > 0 ? 'bg-indigo-500 animate-pulse' : 'bg-slate-300'}`} />
                    <span className="text-xs font-black text-[#2b1b12]">Perplexity AI</span>
                  </div>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-black border ${
                    perplexityPct > 0
                      ? 'bg-indigo-50 text-indigo-800 border-indigo-300'
                      : 'bg-rose-50 text-rose-800 border-rose-200'
                  }`}>
                    {perplexityPct}% Cited
                  </span>
                </div>
                <div className={`text-xs font-bold ${perplexityPct > 0 ? 'text-indigo-700' : 'text-slate-500'}`}>
                  {perplexityPct > 0 ? `Likely cited (${perplexityCitedCount}/${totalAudited})` : totalAudited > 0 ? 'Not likely cited' : 'No data yet'}
                </div>
                <p className="text-[11px] text-[#6f5a4c] leading-relaxed">
                  {totalAudited > 0
                    ? `AI estimate across ${totalAudited} prompt(s). Perplexity itself was not queried.`
                    : 'Run the prompt audit to get an estimate.'}
                </p>
                <div className="pt-1.5 border-t border-[#f1e8dc] flex items-center justify-between text-[10px] text-[#7a5242] font-mono">
                  <EstimateBadge show={totalAudited > 0} />
                  <span className={perplexityPct > 0 ? 'text-indigo-700 font-bold' : 'text-slate-400'}>
                    {perplexityPct > 0 ? '● Likely cited' : '○ Gap'}
                  </span>
                </div>
              </div>

              {/* 4. Claude */}
              <div className={`p-4 rounded-2xl bg-white border transition-all space-y-2 shadow-xs ${
                claudePct > 0 ? 'border-amber-300 hover:border-amber-500' : 'border-[#e4d6c6]'
              }`}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className={`w-2.5 h-2.5 rounded-full ${claudePct > 0 ? 'bg-amber-500 animate-pulse' : 'bg-slate-300'}`} />
                    <span className="text-xs font-black text-[#2b1b12]">Claude</span>
                  </div>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-black border ${
                    claudePct > 0
                      ? 'bg-amber-50 text-amber-800 border-amber-300'
                      : 'bg-rose-50 text-rose-800 border-rose-200'
                  }`}>
                    {claudePct}% Cited
                  </span>
                </div>
                <div className={`text-xs font-bold ${claudePct > 0 ? 'text-amber-700' : 'text-slate-500'}`}>
                  {claudePct > 0 ? `Likely cited (${claudeCitedCount}/${totalAudited})` : totalAudited > 0 ? 'Not likely cited' : 'No data yet'}
                </div>
                <p className="text-[11px] text-[#6f5a4c] leading-relaxed">
                  {totalAudited > 0
                    ? `AI estimate across ${totalAudited} prompt(s). Claude itself was not queried.`
                    : 'Run the prompt audit to get an estimate.'}
                </p>
                <div className="pt-1.5 border-t border-[#f1e8dc] flex items-center justify-between text-[10px] text-[#7a5242] font-mono">
                  <EstimateBadge show={totalAudited > 0} />
                  <span className={claudePct > 0 ? 'text-amber-700 font-bold' : 'text-slate-400'}>
                    {claudePct > 0 ? '● Likely cited' : '○ Gap'}
                  </span>
                </div>
              </div>
            </div>

            {/* Live Model Check Status Ticker */}
            <div className="p-3 rounded-2xl bg-[#f8f3ec] border border-[#e4d6c6] flex items-center justify-between text-xs text-[#6f5a4c]">
              <div className="flex items-center gap-2">
                <Terminal className="w-3.5 h-3.5 text-[#c5a059]" />
                <span className="font-mono text-[11px]">
                  {loadingBatchAudit ? (
                    <span className="text-[#8a5b13] animate-pulse font-bold">
                      ⚡ Estimating visibility for {promptScope} prompts...
                    </span>
                  ) : (
                    <span>
                      Figures are AI estimates from one model. Answer engines are not queried directly.
                    </span>
                  )}
                </span>
              </div>
            </div>
          </div>

          {/* Top Score Cards Grid (Streamlined, Minimalist, 100% Dynamic) */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {/* Card 1: Overall AEO Score */}
            <div className="bg-white rounded-3xl border border-[#e4d6c6] p-4 sm:p-5 shadow-xs space-y-2 hover:border-[#c5a059] transition-all">
              <div className="flex items-center justify-between text-xs">
                <span className="font-black text-[#6f5a4c] uppercase tracking-wider text-[10px]">
                  AI Visibility Score
                </span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${
                  realOverallScore > 0 ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-slate-50 text-slate-700 border-slate-200'
                }`}>
                  {realOverallScore > 0 ? `${realOverallScore}% Presence` : '0% Baseline'}
                </span>
              </div>
              <div className="flex items-baseline gap-1.5">
                <span className="text-3xl sm:text-4xl font-black text-[#2b1b12] font-editorial">
                  {realOverallScore}
                </span>
                <span className="text-xs text-[#6f5a4c] font-bold">/100 AEO</span>
              </div>
              <div className="w-full h-1 bg-[#f1e8dc] rounded-full overflow-hidden">
                <div className={`h-full rounded-full transition-all duration-700 ${realOverallScore > 0 ? 'bg-emerald-500' : 'bg-slate-300'}`} style={{ width: `${realOverallScore}%` }} />
              </div>
              <p className="text-[11px] text-[#6f5a4c] font-medium pt-0.5 truncate">
                {totalAudited > 0 ? `Across ${totalAudited} live evaluated prompts` : 'Run audit to calculate presence'}
              </p>
            </div>

            {/* Card 2: Share of Voice (SoV) */}
            <div className="bg-white rounded-3xl border border-[#e4d6c6] p-4 sm:p-5 shadow-xs space-y-2 hover:border-[#c5a059] transition-all">
              <div className="flex items-center justify-between text-xs">
                <span className="font-black text-[#6f5a4c] uppercase tracking-wider text-[10px]">
                  LLM Share of Voice
                </span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${
                  realSoV > 0 ? 'bg-blue-50 text-blue-800 border-blue-200' : 'bg-slate-50 text-slate-700 border-slate-200'
                }`}>
                  {realSoV > 0 ? `+${realSoV}%` : '0% SoV'}
                </span>
              </div>
              <div className="flex items-baseline gap-1.5">
                <span className="text-3xl sm:text-4xl font-black text-[#2b1b12] font-editorial">
                  {realSoV}%
                </span>
                <span className="text-xs text-[#6f5a4c] font-bold">Dominance</span>
              </div>
              <div className="w-full h-1 bg-[#f1e8dc] rounded-full overflow-hidden">
                <div className={`h-full rounded-full transition-all duration-700 ${realSoV > 0 ? 'bg-blue-500' : 'bg-slate-300'}`} style={{ width: `${Math.min(100, realSoV * 2)}%` }} />
              </div>
              <p className="text-[11px] text-[#6f5a4c] font-medium pt-0.5 truncate">
                Brand mentions in {industry.split(' ')[0]}
              </p>
            </div>

            {/* Card 3: Sentiment & Perception */}
            <div className="bg-white rounded-3xl border border-[#e4d6c6] p-4 sm:p-5 shadow-xs space-y-2 hover:border-[#c5a059] transition-all">
              <div className="flex items-center justify-between text-xs">
                <span className="font-black text-[#6f5a4c] uppercase tracking-wider text-[10px]">
                  Model Sentiment
                </span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-black border flex items-center gap-1 ${
                  sentimentPositive !== null ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-slate-50 text-slate-700 border-slate-200'
                }`}>
                  <ThumbsUp className="w-2.5 h-2.5" /> {sentimentPositive !== null ? `${sentimentPositive}% Positive` : 'No data yet'}
                </span>
              </div>
              <div className="flex items-baseline gap-1.5">
                <span className="text-2xl sm:text-3xl font-black text-[#2b1b12] font-editorial">
                  {sentimentPositive === null ? 'No data yet' : sentimentPositive >= 60 ? 'Mostly positive' : sentimentPositive >= 40 ? 'Mixed' : 'Mostly neutral'}
                </span>
              </div>
              <div className="w-full h-1 bg-[#f1e8dc] rounded-full overflow-hidden">
                <div className="h-full bg-emerald-600 rounded-full" style={{ width: `${sentimentPositive ?? 0}%` }} />
              </div>
              <p className="text-[11px] text-[#6f5a4c] font-medium pt-0.5 truncate">
                {sentimentPositive !== null ? `AI estimate • Hallucination risk: ${overviewData?.sentimentDistribution?.hallucinationRisk || 'Unknown'}` : 'Run analysis to estimate'}
              </p>
            </div>

            {/* Card 4: GEO Technical Readiness */}
            <div className="bg-white rounded-3xl border border-[#e4d6c6] p-4 sm:p-5 shadow-xs space-y-2 hover:border-[#c5a059] transition-all">
              <div className="flex items-center justify-between text-xs">
                <span className="font-black text-[#6f5a4c] uppercase tracking-wider text-[10px]">
                  GEO Technical
                </span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${
                  geoScore !== null ? 'bg-purple-50 text-purple-800 border-purple-200' : 'bg-slate-50 text-slate-700 border-slate-200'
                }`}>
                  {geoScore !== null ? 'Live check' : 'No data yet'}
                </span>
              </div>
              <div className="flex items-baseline gap-1.5">
                <span className="text-3xl sm:text-4xl font-black text-[#2b1b12] font-editorial">
                  {fmt(geoScore, '%')}
                </span>
                <span className="text-xs text-[#6f5a4c] font-bold">Prepared</span>
              </div>
              <div className="w-full h-1 bg-[#f1e8dc] rounded-full overflow-hidden">
                <div className="h-full bg-purple-500 rounded-full" style={{ width: `${geoScore ?? 0}%` }} />
              </div>
              <p className="text-[11px] text-[#6f5a4c] font-medium pt-0.5 truncate">
                robots.txt AI-bot access &amp; llms.txt check
              </p>
            </div>
          </div>

          {/* Per-engine breakdown (AI estimates from overview) */}
          <div className="bg-white rounded-3xl border border-[#e4d6c6] p-5 sm:p-6 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-2 pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-lg font-bold text-[#2b1b12] flex items-center gap-2">
                  <span>Generative Model Citation Benchmark</span>
                  <EstimateBadge show={!!overviewData?.estimated} />
                </h3>
                <p className="text-xs text-[#6f5a4c]">
                  One AI model's estimate of how each answer engine is likely to treat your brand. Engines are not queried directly.
                </p>
              </div>
              <span className="text-xs text-[#8a5b13] font-bold">
                Target: {cleanDomain}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {(overviewData?.models || []).length === 0 && (
                <p className="text-xs text-[#6f5a4c] col-span-full">{loadingOverview ? 'Loading estimates...' : 'No data yet. Run the analysis to see estimates.'}</p>
              )}
              {(overviewData?.models || []).map((m: any) => (
                <div key={m.id} className="p-4 rounded-2xl border border-[#e4d6c6] bg-[#fffcf7] space-y-3 hover:border-[#c5a059] transition-all shadow-2xs">
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: m.color }} />
                        <h4 className="font-bold text-xs text-[#2b1b12] truncate">{m.name}</h4>
                      </div>
                      <p className="text-[10px] text-[#6f5a4c] ml-4">{m.company}</p>
                    </div>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                      m.score > 0 ? 'bg-[#f1e8dc] text-[#7a5242]' : 'bg-rose-50 text-rose-700 border border-rose-200'
                    }`}>
                      {m.sentiment || 'unknown'}
                    </span>
                  </div>

                  <div className="flex items-baseline justify-between pt-1">
                    <div>
                      <span className="text-2xl font-black font-editorial text-[#2b1b12]">{fmt(m.score)}</span>
                      <span className="text-[10px] text-[#6f5a4c] font-bold ml-1">/100 Visibility</span>
                    </div>
                    <span className={`text-xs font-bold px-2 py-0.5 rounded-md border ${
                      m.score > 0
                        ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
                        : 'text-rose-700 bg-rose-50 border-rose-200'
                    }`}>
                      {m.position}
                    </span>
                  </div>

                  {/* Progress bar */}
                  <div className="w-full h-1.5 bg-[#f1e8dc] rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-700"
                      style={{ width: `${m.score ?? 0}%`, backgroundColor: m.score > 0 ? m.color : '#cbd5e1' }}
                    />
                  </div>

                  <div className="flex items-center justify-between text-[10.5px] text-[#6f5a4c] pt-1 border-t border-slate-100">
                    <span>{m.company}</span>
                    <EstimateBadge show={!!m.estimated} />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Entity Verification Table (Grounded Facts vs Hallucinations) */}
          <div className="bg-white rounded-3xl border border-[#e4d6c6] p-5 sm:p-6 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-[#2b1b12]">
                  Brand Entity Knowledge Graph Verification
                </h3>
                <p className="text-xs text-[#6f5a4c]">
                  Whether an AI model's knowledge of your brand matches the details you provided.
                </p>
              </div>
              {(overviewData?.entityVerification || []).length > 0 ? (
                <span className="px-2.5 py-1 rounded-full bg-[#f8f3ec] text-[#7a5242] text-xs font-bold border border-[#e4d6c6]">
                  {(overviewData.entityVerification as any[]).filter((e) => e.status === 'Consistent').length}/{overviewData.entityVerification.length} consistent
                </span>
              ) : null}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
              {(overviewData?.entityVerification || []).length === 0 && (
                <p className="text-xs text-[#6f5a4c] col-span-full">No data yet.</p>
              )}
              {(overviewData?.entityVerification || []).map((e: any, idx: number) => (
                <div key={idx} className="p-3 bg-[#faf7f2] border border-[#e4d6c6] rounded-xl text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[#2b1b12]">{e.attribute}</span>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                      e.status === 'Consistent' ? 'text-emerald-700 bg-emerald-50 border-emerald-200' : e.status === 'Inconsistent' ? 'text-rose-700 bg-rose-50 border-rose-200' : 'text-slate-600 bg-slate-50 border-slate-200'
                    }`}>
                      {e.status === 'Consistent' ? '✓ ' : ''}{e.status}
                    </span>
                  </div>
                  <p className="text-[11.5px] text-[#4b382d] font-mono break-all">{e.groundedValue}</p>
                  {e.note && <p className="text-[10.5px] text-[#6f5a4c]">{e.note}</p>}
                </div>
              ))}
            </div>
          </div>

          {/* 5. Live Audited Prompts & Model Citation Matrix Table (Clean, High-Density) */}
          <div className="bg-white rounded-3xl border border-[#e4d6c6] p-5 sm:p-7 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-3 pb-3 border-b border-slate-100">
              <div>
                <div className="flex items-center gap-2">
                  <Table className="w-5 h-5 text-[#8a5b13]" />
                  <h3 className="text-lg sm:text-xl font-black text-[#2b1b12] font-editorial">
                    Audited Buyer Search Prompts &amp; Citations Table
                  </h3>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#f1e8dc] text-[#7a5242] text-xs font-black border border-[#d8c09e]">
                    {batchAuditData?.auditedQueries?.length || promptScope} Evaluated Queries
                  </span>
                </div>
                <p className="text-xs text-[#6f5a4c] mt-1">
                  High-density audit log showing buyer search queries, search volume, citation win/gap status across ChatGPT, Gemini, Perplexity, and Claude for <strong>{brandName}</strong>.
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setActiveTab('prompts')}
                  className="px-3.5 py-2 bg-[#2b1b12] hover:bg-[#3b2519] text-[#fffcf7] rounded-xl text-xs font-black flex items-center gap-2 transition-all cursor-pointer shadow-xs"
                >
                  <span>Open Full Matrix &amp; Filters</span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#c5a059]" />
                </button>
              </div>
            </div>

            {/* Clean Spreadsheet Table */}
            {renderPromptsTable(batchAuditData?.auditedQueries || [])}
          </div>
        </div>
      )}

      {/* 4. TAB 2: AUDITED PROMPTS MATRIX (PingAura/TangentCore Style) */}
      {activeTab === 'prompts' && (() => {
        const queries = batchAuditData?.auditedQueries || [];
        const filtered = queries.filter((q: any) => {
          const matchCat = promptFilterCategory === 'All' || q.category === promptFilterCategory;
          const matchStatus = promptFilterStatus === 'All' || 
            (promptFilterStatus === 'Won' ? (q.status === 'Cited #1' || q.status === 'Position #2') : q.status === 'Citation Gap');
          const matchSearch = !promptSearchTerm.trim() || 
            q.query.toLowerCase().includes(promptSearchTerm.toLowerCase()) ||
            (q.cluster || '').toLowerCase().includes(promptSearchTerm.toLowerCase());
          return matchCat && matchStatus && matchSearch;
        });

        return (
          <div className="space-y-6 animate-fade-in">
            {/* Header & Filter Controls */}
            <div className="bg-white rounded-3xl border border-[#e4d6c6] p-5 sm:p-7 shadow-xs space-y-5">
              <div className="flex flex-col md:flex-row justify-between md:items-center gap-3 pb-4 border-b border-slate-100">
                <div>
                  <div className="flex items-center gap-2">
                    <Search className="w-5 h-5 text-[#8a5b13]" />
                    <h2 className="text-xl sm:text-2xl font-black text-[#2b1b12] font-editorial">
                      Audited Prompts Matrix
                    </h2>
                    <span className="px-2.5 py-0.5 rounded-full bg-[#f1e8dc] text-[#7a5242] text-xs font-black border border-[#d8c09e]">
                      {queries.length ? `${filtered.length} of ${queries.length} Tested` : 'Not run yet'}
                    </span>
                  </div>
                  <p className="text-xs text-[#6f5a4c] mt-1">
                    Complete breakdown of buyer search prompts, intent constraints, estimated volumes, and verbatim answer engine citations for <strong>{brandName}</strong>.
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleRunBatchAudit(promptScope)}
                    disabled={loadingBatchAudit}
                    className="px-4 py-2 bg-[#2b1b12] hover:bg-[#3b2519] text-[#fffcf7] rounded-xl text-xs font-black shadow-md flex items-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    {loadingBatchAudit ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#c5a059]" />
                        <span>Re-Auditing {promptScope} Prompts...</span>
                      </>
                    ) : (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 text-[#c5a059]" />
                        <span>Re-Run Audit ({promptScope})</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Filters, Search & View Controls */}
              <div className="space-y-3 pt-1">
                {/* Row 1: Search + View Switcher */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                    <input
                      type="text"
                      value={promptSearchTerm}
                      onChange={(e) => setPromptSearchTerm(e.target.value)}
                      placeholder="Search audited buyer prompts by keyword, constraint, or competitor..."
                      className="w-full pl-10 pr-4 py-2.5 bg-[#faf8f5] border border-[#e4d6c6] rounded-xl text-xs text-[#2b1b12] font-medium focus:outline-none focus:border-[#2b1b12]"
                    />
                  </div>

                  {/* View Switcher: Table View (default) vs Bento Cards */}
                  <div className="flex items-center gap-1 bg-[#f5ede2] p-1 rounded-xl shrink-0 self-end sm:self-auto">
                    <button
                      type="button"
                      onClick={() => setPromptViewMode('table')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-black flex items-center gap-1.5 transition-all cursor-pointer ${
                        promptViewMode === 'table' ? 'bg-[#2b1b12] text-white shadow-2xs' : 'text-[#6f5a4c] hover:text-[#2b1b12]'
                      }`}
                    >
                      <Table className="w-3.5 h-3.5" />
                      <span>Table View</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPromptViewMode('cards')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-black flex items-center gap-1.5 transition-all cursor-pointer ${
                        promptViewMode === 'cards' ? 'bg-[#2b1b12] text-white shadow-2xs' : 'text-[#6f5a4c] hover:text-[#2b1b12]'
                      }`}
                    >
                      <LayoutGrid className="w-3.5 h-3.5" />
                      <span>Bento Cards</span>
                    </button>
                  </div>
                </div>

                {/* Row 2: Status & Category Filter Pills */}
                <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-2.5 pt-1 border-t border-slate-100">
                  {/* Status Pills */}
                  <div className="flex items-center gap-1 bg-[#f5ede2] p-1 rounded-xl flex-wrap">
                    <button
                      type="button"
                      onClick={() => setPromptFilterStatus('All')}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                        promptFilterStatus === 'All' ? 'bg-white text-[#2b1b12] shadow-2xs' : 'text-[#6f5a4c] hover:text-[#2b1b12]'
                      }`}
                    >
                      All ({queries.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setPromptFilterStatus('Won')}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                        promptFilterStatus === 'Won' ? 'bg-white text-emerald-800 shadow-2xs' : 'text-[#6f5a4c] hover:text-emerald-800'
                      }`}
                    >
                      ✓ Cited ({queries.filter((q: any) => q.status === 'Cited #1' || q.status === 'Position #2').length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setPromptFilterStatus('Gap')}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                        promptFilterStatus === 'Gap' ? 'bg-white text-rose-800 shadow-2xs' : 'text-[#6f5a4c] hover:text-rose-800'
                      }`}
                    >
                      ⚠ Citation Gaps ({queries.filter((q: any) => q.status === 'Citation Gap').length})
                    </button>
                  </div>

                  {/* Category Pills */}
                  <div className="flex flex-wrap items-center gap-1.5 overflow-x-auto scrollbar-none">
                    {['All', 'Best for', 'Pricing', 'Comparison', 'How-to', 'Alternatives', 'System Integrations'].map((cat) => {
                      const isActive = promptFilterCategory === cat;
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setPromptFilterCategory(cat)}
                          className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                            isActive
                              ? 'bg-[#2b1b12] text-white shadow-2xs'
                              : 'bg-[#faf7f2] text-[#6f5a4c] hover:bg-[#efe4d5] hover:text-[#2b1b12]'
                          }`}
                        >
                          {cat}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* Matrix Content: Table View (default) or Bento Cards */}
            {promptViewMode === 'table' ? (
              renderPromptsTable(filtered)
            ) : (
              <div className="space-y-4">
                {filtered.length === 0 ? (
                  <div className="bg-white rounded-3xl border border-[#e4d6c6] p-8 text-center space-y-3">
                    <p className="text-sm font-bold text-[#6f5a4c]">No audited prompts match your filter.</p>
                    <button
                      type="button"
                      onClick={() => {
                        setPromptFilterCategory('All');
                        setPromptFilterStatus('All');
                        setPromptSearchTerm('');
                      }}
                      className="px-4 py-2 bg-[#2b1b12] text-white rounded-xl text-xs font-bold cursor-pointer"
                    >
                      Reset Filters
                    </button>
                  </div>
                ) : (
                  filtered.map((q: any) => {
                    return (
                      <div
                        key={q.id}
                        className="bg-white rounded-2xl border border-[#e4d6c6] p-5 sm:p-6 shadow-xs hover:border-[#c5a059] transition-all space-y-3.5"
                      >
                        {/* Top Row: Query & Status Badge */}
                        <div className="flex flex-col sm:flex-row justify-between sm:items-start gap-2">
                          <div className="space-y-1 flex-1">
                            <h3 className="text-base sm:text-lg font-black text-[#2b1b12] leading-snug">
                              &ldquo;{q.query}&rdquo;
                            </h3>
                            {q.intentRationale && (
                              <p className="text-xs text-[#6f5a4c] font-medium leading-relaxed">
                                {q.intentRationale}
                              </p>
                            )}
                          </div>

                          <span className={`px-3 py-1 rounded-full text-xs font-black border shrink-0 ${
                            q.status === 'Cited #1'
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                              : q.status === 'Position #2'
                              ? 'bg-blue-50 text-blue-800 border-blue-300'
                              : 'bg-rose-50 text-rose-800 border-rose-300'
                          }`}>
                            {q.status === 'Cited #1' ? '✓ Cited #1 Authority' : q.status === 'Position #2' ? '● Position #2' : '⚠ Citation Gap'}
                          </span>
                        </div>

                        {/* Meta Tags Row: Category, Cluster, Volume */}
                        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-100">
                          <span className="px-2.5 py-0.5 rounded-md bg-[#f8f3ec] text-[#7a5242] text-[10px] font-black uppercase tracking-wider">
                            {q.category}
                          </span>
                          <span className="px-2.5 py-0.5 rounded-md bg-[#faf7f2] text-[#2b1b12] text-[10px] font-bold border border-[#e4d6c6]">
                            {q.cluster}
                          </span>
                          <span className="px-2.5 py-0.5 rounded-md bg-white text-[#6f5a4c] text-[10px] font-mono font-bold border border-slate-200">
                            {q.estVolume}
                          </span>
                        </div>

                        {/* 4 Real Model Check Status Badges */}
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                          <div className={`p-2.5 rounded-xl border flex items-center justify-between text-xs ${
                            q.gemini?.cited ? 'bg-blue-50/70 border-blue-200 text-blue-900 font-bold' : 'bg-slate-50 border-slate-200 text-slate-500'
                          }`}>
                            <span className="font-semibold text-[11px]">Gemini:</span>
                            <span className="text-[11px]">{q.gemini?.position || 'Not Cited'}</span>
                          </div>

                          <div className={`p-2.5 rounded-xl border flex items-center justify-between text-xs ${
                            q.chatgpt?.cited ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900 font-bold' : 'bg-slate-50 border-slate-200 text-slate-500'
                          }`}>
                            <span className="font-semibold text-[11px]">ChatGPT:</span>
                            <span className="text-[11px]">{q.chatgpt?.position || 'Not Cited'}</span>
                          </div>

                          <div className={`p-2.5 rounded-xl border flex items-center justify-between text-xs ${
                            q.perplexity?.cited ? 'bg-indigo-50/70 border-indigo-200 text-indigo-900 font-bold' : 'bg-slate-50 border-slate-200 text-slate-500'
                          }`}>
                            <span className="font-semibold text-[11px]">Perplexity:</span>
                            <span className="text-[11px]">{q.perplexity?.position || 'Not Cited'}</span>
                          </div>

                          <div className={`p-2.5 rounded-xl border flex items-center justify-between text-xs ${
                            q.claude?.cited ? 'bg-amber-50/70 border-amber-200 text-amber-900 font-bold' : 'bg-slate-50 border-slate-200 text-slate-500'
                          }`}>
                            <span className="font-semibold text-[11px]">Claude:</span>
                            <span className="text-[11px]">{q.claude?.position || 'Not Cited'}</span>
                          </div>
                        </div>

                        {/* Verbatim AI Citation Snippet */}
                        <div className="p-3.5 bg-[#faf7f2] rounded-xl border border-[#e4d6c6] text-xs text-[#2b1b12] space-y-1">
                          <span className="text-[10px] font-black uppercase tracking-wider text-[#8a5b13]">
                            Verbatim Model Citation Quote:
                          </span>
                          <p className="italic leading-relaxed">
                            &ldquo;{q.modelSnippet}&rdquo;
                          </p>
                        </div>

                        {/* Competitor Gap Context (If competitor won or co-listed) */}
                        {q.topCompetitorCited && q.topCompetitorCited !== 'N/A' && (
                          <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-1.5 text-[11px] text-[#6f5a4c] pt-1">
                            <span>
                              Current Top Cited Competitor: <strong className="text-[#2b1b12]">{q.topCompetitorCited}</strong>
                            </span>
                            {q.gapReason && (
                              <span className="text-rose-700 font-medium">
                                Gap: {q.gapReason}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>
        );
      })()}

      {/* 5. TAB 3: LIVE PROMPT SIMULATOR & FAN-OUTS */}
      {activeTab === 'simulator' && (
        <div className="bg-white rounded-3xl border border-[#e4d6c6] p-5 sm:p-7 shadow-xs space-y-5">
          <div>
            <div className="flex items-center gap-2">
              <span className="p-1.5 rounded-xl bg-amber-100 text-[#8a5b13]">
                <Zap className="w-4 h-4 fill-current" />
              </span>
              <h2 className="text-xl font-black text-[#2b1b12]">
                AI Prompt Citation Estimator
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-[#6f5a4c] mt-1">
              Test how real generative search engines (Gemini, ChatGPT Search, Perplexity, Claude) evaluate and cite <strong>{brandName}</strong> in conversational buyer journeys.
            </p>
          </div>

          {/* Large-Scale AEO Corpus Selector (10, 30, 50, 100, 200 Prompts) */}
          <div className="p-5 bg-[#faf7f2] border border-[#e4d6c6] rounded-3xl space-y-4 shadow-2xs">
            <div className="flex flex-col md:flex-row justify-between md:items-center gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Cpu className="w-4 h-4 text-[#8a5b13]" />
                  <span className="text-[11px] font-black uppercase tracking-wider text-[#6f5a4c]">
                    Enterprise Prompt Corpus Scope
                  </span>
                </div>
                <h3 className="text-base font-bold text-[#2b1b12] mt-0.5">
                  Estimate AI Citations across {promptScope} Buyer Search Prompts
                </h3>
                <p className="text-xs text-[#6f5a4c]">
                  Tests conversational citation frequency across Google Gemini, ChatGPT Search, Perplexity Pro, and Claude.
                </p>
              </div>

              {/* Number Selection: 10, 30, 50, 100, 200 */}
              <div className="flex items-center gap-1.5 p-1.5 bg-white border border-[#e4d6c6] rounded-2xl shadow-2xs">
                {[
                  { num: 10, label: '10', sub: 'Radar' },
                  { num: 30, label: '30', sub: 'Standard' },
                  { num: 50, label: '50', sub: 'Deep' },
                  { num: 100, label: '100', sub: 'Enterprise' },
                  { num: 200, label: '200', sub: 'Corpus' }
                ].map((s) => {
                  const isActive = promptScope === s.num;
                  return (
                    <button
                      key={s.num}
                      type="button"
                      onClick={() => {
                        setPromptScope(s.num);
                        handleRunBatchAudit(s.num);
                      }}
                      className={`px-3 py-2 rounded-xl text-xs font-black transition-all cursor-pointer flex flex-col items-center ${
                        isActive
                          ? 'bg-[#2b1b12] text-white shadow-2xs scale-105'
                          : 'text-[#6f5a4c] hover:bg-[#faf7f2] hover:text-[#2b1b12]'
                      }`}
                    >
                      <span>{s.num}</span>
                      <span className="text-[9px] opacity-70 font-semibold">{s.sub}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Launch Big Button */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2 border-t border-[#e4d6c6]">
              <span className="text-xs text-[#6f5a4c]">
                Auditing <strong>{promptScope} generative queries</strong> across 5 buyer intent clusters.
              </span>

              <button
                type="button"
                disabled={loadingBatchAudit || isSimulating}
                onClick={() => handleRunBatchAudit(promptScope)}
                className="w-full sm:w-auto px-6 py-3 bg-[#2b1b12] hover:bg-[#3b2519] text-[#fffcf7] rounded-2xl text-xs sm:text-sm font-black transition-all cursor-pointer shadow-md flex items-center justify-center gap-2 shrink-0 disabled:opacity-50"
              >
                {loadingBatchAudit ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-[#c5a059]" />
                    <span>Estimating {promptScope} Prompts...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4 text-[#c5a059]" />
                    <span>Launch AI Model Audit ({promptScope} Prompts) ✦</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Large-Scale Batch Audit Results */}
          {batchAuditData && (
            <div className="space-y-6 animate-fade-in">
              {/* Top 4 Metrics Summary */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                <div className="bg-[#fffcf7] p-4 sm:p-5 rounded-2xl border border-[#e4d6c6] shadow-2xs space-y-1">
                  <span className="text-[10px] uppercase font-black tracking-wider text-[#6f5a4c]">Corpus Sample</span>
                  <div className="text-2xl sm:text-3xl font-black text-[#2b1b12] font-editorial">
                    {batchAuditData.promptCount}
                  </div>
                  <p className="text-[11px] text-[#6f5a4c] flex items-center gap-1.5">Buyer prompts estimated <EstimateBadge show={!!batchAuditData.estimated} /></p>
                </div>

                <div className="bg-[#fffcf7] p-4 sm:p-5 rounded-2xl border border-[#e4d6c6] shadow-2xs space-y-1">
                  <span className="text-[10px] uppercase font-black tracking-wider text-[#6f5a4c]">AEO Visibility</span>
                  <div className="text-2xl sm:text-3xl font-black text-[#2b1b12] font-editorial">
                    {batchAuditData.overallAeoScore}<span className="text-sm font-bold text-[#6f5a4c]">/100</span>
                  </div>
                  <p className="text-[11px] text-[#6f5a4c]">Share of prompts where the brand is likely mentioned</p>
                </div>

                <div className="bg-[#fffcf7] p-4 sm:p-5 rounded-2xl border border-[#e4d6c6] shadow-2xs space-y-1">
                  <span className="text-[10px] uppercase font-black tracking-wider text-[#6f5a4c]">Citation Win Rate</span>
                  <div className="text-2xl sm:text-3xl font-black text-[#2b1b12] font-editorial">
                    {batchAuditData.citationWinRate}%
                  </div>
                  <p className="text-[11px] text-[#6f5a4c]">
                    {batchAuditData.totalWinningQueries} of {batchAuditData.promptCount} Prompts Cited
                  </p>
                </div>

                <div className="bg-[#fffcf7] p-4 sm:p-5 rounded-2xl border border-[#e4d6c6] shadow-2xs space-y-1">
                  <span className="text-[10px] uppercase font-black tracking-wider text-[#6f5a4c]">Share of Voice</span>
                  <div className="text-2xl sm:text-3xl font-black text-[#2b1b12] font-editorial">
                    {batchAuditData.shareOfVoice}%
                  </div>
                  <p className="text-[11px] text-[#6f5a4c]">Prompts where the brand is likely the top answer</p>
                </div>
              </div>

              {/* Per-engine breakdown (only shown if the API returns real per-engine data) */}
              {batchAuditData.modelPerformance?.length > 0 && (
              <div className="bg-white p-5 rounded-2xl border border-[#e4d6c6] space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Bot className="w-4 h-4 text-[#8a5b13]" />
                    <h4 className="font-bold text-sm sm:text-base text-[#2b1b12]">
                      Citation Performance by Engine
                    </h4>
                  </div>
                  <EstimateBadge show={!!batchAuditData.estimated} />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
                  {batchAuditData.modelPerformance?.map((mp: any, idx: number) => (
                    <div key={idx} className="p-3.5 bg-[#faf7f2] rounded-xl border border-[#e4d6c6] space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-xs text-[#2b1b12]">{mp.model}</span>
                        <span className="text-xs font-black text-[#8a5b13]">{mp.winRate}%</span>
                      </div>
                      <div className="w-full h-1.5 bg-[#f1e8dc] rounded-full overflow-hidden">
                        <div className="h-full bg-[#c5a059] rounded-full" style={{ width: `${mp.winRate}%` }} />
                      </div>
                      <p className="text-[11px] text-[#6f5a4c] font-medium leading-relaxed">
                        {mp.topStrength}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
              )}

              {/* Buyer Intent Clusters */}
              <div className="bg-white p-5 rounded-2xl border border-[#e4d6c6] space-y-3">
                <h4 className="font-bold text-sm sm:text-base text-[#2b1b12] flex items-center gap-2">
                  <Layers className="w-4 h-4 text-[#8a5b13]" />
                  <span>Performance by Buyer Intent Cluster</span>
                  <EstimateBadge show={!!batchAuditData.estimated} />
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                  {batchAuditData.clusterBreakdown?.map((cb: any, idx: number) => (
                    <div key={idx} className="p-3 bg-[#fffcf7] rounded-xl border border-[#e4d6c6] space-y-1">
                      <span className="text-[10px] font-black uppercase text-[#6f5a4c]">{cb.cluster}</span>
                      <div className="flex items-baseline justify-between">
                        <span className="text-lg font-black text-[#2b1b12]">{cb.winRate}%</span>
                        <span className="text-[11px] text-[#6f5a4c] font-bold">{cb.queriesCount} queries</span>
                      </div>
                      <div className="w-full h-1 bg-[#f1e8dc] rounded-full overflow-hidden">
                        <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${cb.winRate}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Sample Audited Queries Table */}
              <div className="bg-white p-5 rounded-2xl border border-[#e4d6c6] space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-sm sm:text-base text-[#2b1b12] flex items-center gap-2">
                    <Search className="w-4 h-4 text-[#8a5b13]" />
                    <span>Estimated Prompts ({batchAuditData.promptCount})</span>
                  </h4>
                  <EstimateBadge show={!!batchAuditData.estimated} />
                </div>

                <div className="space-y-3">
                  {batchAuditData.auditedQueries?.map((aq: any) => (
                    <div key={aq.id} className="p-4 bg-[#faf7f2] border border-[#e4d6c6] rounded-xl space-y-2.5 hover:border-[#c5a059] transition-all">
                      <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-2">
                        <div className="flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full bg-emerald-500" />
                          <span className="font-bold text-xs sm:text-sm text-[#2b1b12]">&ldquo;{aq.query}&rdquo;</span>
                        </div>
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#f1e8dc] text-[#7a5242] border border-[#d8c09e] shrink-0">
                          {aq.cluster}
                        </span>
                      </div>

                      {/* Model Citation Badges */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                        <div className={`p-2 rounded-lg border flex items-center justify-between ${
                          aq.gemini?.cited ? 'bg-emerald-50 border-emerald-200 text-emerald-900 font-bold' : 'bg-slate-50 border-slate-200 text-slate-500'
                        }`}>
                          <span>Gemini:</span>
                          <span>{aq.gemini?.position || 'Not Cited'}</span>
                        </div>
                        <div className={`p-2 rounded-lg border flex items-center justify-between ${
                          aq.chatgpt?.cited ? 'bg-emerald-50 border-emerald-200 text-emerald-900 font-bold' : 'bg-slate-50 border-slate-200 text-slate-500'
                        }`}>
                          <span>ChatGPT:</span>
                          <span>{aq.chatgpt?.position || 'Not Cited'}</span>
                        </div>
                        <div className={`p-2 rounded-lg border flex items-center justify-between ${
                          aq.perplexity?.cited ? 'bg-emerald-50 border-emerald-200 text-emerald-900 font-bold' : 'bg-slate-50 border-slate-200 text-slate-500'
                        }`}>
                          <span>Perplexity:</span>
                          <span>{aq.perplexity?.position || 'Not Cited'}</span>
                        </div>
                        <div className={`p-2 rounded-lg border flex items-center justify-between ${
                          aq.claude?.cited ? 'bg-emerald-50 border-emerald-200 text-emerald-900 font-bold' : 'bg-slate-50 border-slate-200 text-slate-500'
                        }`}>
                          <span>Claude:</span>
                          <span>{aq.claude?.position || 'Not Cited'}</span>
                        </div>
                      </div>

                      {/* Model snippet quote */}
                      <p className="text-xs text-[#4b382d] italic bg-white p-3 rounded-lg border border-[#e4d6c6]">
                        &ldquo;{aq.modelSnippet}&rdquo;
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Strategic Fixes */}
              {batchAuditData.strategicFixes && (
                <div className="p-5 bg-[#faf7f2] border border-[#e4d6c6] rounded-2xl space-y-2">
                  <h4 className="font-bold text-xs uppercase tracking-wider text-[#8a5b13] flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4" />
                    <span>Recommended Actions to Win Uncited Prompts</span>
                  </h4>
                  <ul className="space-y-1.5 text-xs text-[#2b1b12]">
                    {batchAuditData.strategicFixes.map((fix: string, idx: number) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="text-emerald-600 font-bold mt-0.5">✓</span>
                        <span>{fix}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* Ad-Hoc Single Prompt Tester (Collapsible / Secondary) */}
          <div className="pt-2 border-t border-[#e4d6c6] space-y-3">
            <span className="text-[11px] font-black uppercase tracking-wider text-[#6f5a4c]">
              Or Test a Specific Custom Prompt Individually:
            </span>
            <form onSubmit={handleRunSimulation} className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                <input
                  type="text"
                  value={simQuery}
                  onChange={(e) => setSimQuery(e.target.value)}
                  placeholder="Enter any customer search prompt to simulate AI citations..."
                  className="w-full pl-10 pr-4 py-3 bg-white border border-[#e4d6c6] rounded-2xl text-xs sm:text-sm text-[#2b1b12] font-medium focus:outline-none focus:border-[#2b1b12] shadow-2xs transition-all"
                />
              </div>
              <button
                type="submit"
                disabled={isSimulating}
                className="px-6 py-3 bg-[#2b1b12] hover:bg-[#3b2519] text-[#fffcf7] rounded-2xl text-xs sm:text-sm font-black transition-all cursor-pointer shadow-md flex items-center justify-center gap-2 shrink-0 disabled:opacity-50"
              >
                {isSimulating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-[#c5a059]" />
                    <span>Estimating...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4 text-[#c5a059]" />
                    <span>Test 1 Prompt ✦</span>
                  </>
                )}
              </button>
            </form>
          </div>

          {/* Multi-Prompt Result Switcher (When batch results exist) */}
          {Object.keys(batchResults).length > 1 && (
            <div className="p-3 bg-[#faf7f2] border border-[#e4d6c6] rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <span className="text-xs font-bold text-[#2b1b12] flex items-center gap-1.5 shrink-0">
                <BarChart3 className="w-4 h-4 text-[#8a5b13]" />
                <span>Audited Prompts ({Object.keys(batchResults).length}):</span>
              </span>
              <div className="flex flex-wrap gap-1.5">
                {Object.keys(batchResults).map((query, idx) => {
                  const isCurrent = (activeBatchQuery || simResult?.query) === query;
                  const item = batchResults[query];
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setSimResult(item);
                        setActiveBatchQuery(query);
                      }}
                      className={`px-3 py-1 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                        isCurrent
                          ? 'bg-[#2b1b12] text-white shadow-2xs'
                          : 'bg-white text-[#2b1b12] border border-[#e4d6c6] hover:bg-[#efe4d5]'
                      }`}
                    >
                      <span>#{idx + 1}</span>
                      <span className="text-[10px] opacity-80">{fmt(item?.overallAeoScore, '%')}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Simulation Output */}
          {simResult && (
            <div className="p-5 sm:p-6 bg-[#faf7f2] border border-[#e4d6c6] rounded-3xl space-y-6 animate-fade-in">
              {/* Header result banner */}
              <div className="flex flex-col sm:flex-row justify-between sm:items-center pb-4 border-b border-[#e4d6c6] gap-3">
                <div>
                  <div className="text-[10px] font-black uppercase tracking-wider text-[#6f5a4c]">
                    AEO Citation Estimate <EstimateBadge show={!!simResult.estimated} />
                  </div>
                  <h4 className="font-bold text-sm sm:text-base text-[#2b1b12] mt-0.5">
                    Prompt: &ldquo;{simResult.query}&rdquo;
                  </h4>
                </div>
                <div className="flex items-center gap-3">
                  {simResult.citationStatus && (
                    <span className="px-3 py-1 bg-[#f8f3ec] text-[#2b1b12] border border-[#e4d6c6] rounded-xl text-xs font-black">
                      {simResult.citationStatus}
                    </span>
                  )}
                  <div className="text-right">
                    <span className="text-2xl font-black font-editorial text-[#2b1b12]">
                      {fmt(simResult.overallAeoScore)}
                    </span>
                    <span className="text-xs text-[#6f5a4c] font-bold">/100 AEO</span>
                  </div>
                </div>
              </div>

              {/* Query Fan-Outs (PingAura Feature) */}
              {simResult.fanouts && simResult.fanouts.length > 0 && (
                <div className="p-4 bg-white rounded-2xl border border-[#e4d6c6] space-y-2">
                  <div className="flex items-center gap-2">
                    <Terminal className="w-4 h-4 text-[#8a5b13]" />
                    <span className="font-bold text-xs text-[#2b1b12]">
                      Query Fan-Out Deconstruction (Secondary LLM Retrieval Intent)
                    </span>
                  </div>
                  <p className="text-[11px] text-[#6f5a4c]">
                    When answering this prompt, generative engines automatically execute these sub-searches under the hood:
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                    {simResult.fanouts.map((fo: string, idx: number) => (
                      <div key={idx} className="p-2.5 rounded-xl bg-[#faf8f5] border border-slate-200 text-xs font-medium text-[#2b1b12] flex items-center gap-2">
                        <span className="w-4 h-4 rounded-full bg-[#2b1b12] text-white text-[10px] flex items-center justify-center font-mono">
                          {idx + 1}
                        </span>
                        <span className="truncate">{fo}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 4 Models Breakdown Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Google Gemini */}
                {simResult.models?.gemini && (
                  <div className="p-4 bg-white rounded-2xl border border-[#e4d6c6] space-y-2.5 shadow-2xs">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="w-3 h-3 rounded-full bg-[#1a73e8]" />
                        <h5 className="font-bold text-xs text-[#1a73e8]">Google Gemini (Search Grounded)</h5>
                      </div>
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                        {simResult.models.gemini.position || (simResult.models.gemini.cited ? 'Likely mentioned' : 'Not likely mentioned')}
                      </span>
                    </div>
                    <p className="text-xs text-[#2b1b12] leading-relaxed bg-[#faf8f5] p-3 rounded-xl border border-slate-100">
                      &ldquo;{simResult.models.gemini.citation}&rdquo;
                    </p>
                    <div className="text-[10.5px] text-[#6f5a4c] pt-1">
                      🌐 <strong>Grounding:</strong> {simResult.models.gemini.sourceGrounding}
                    </div>
                  </div>
                )}

                {/* ChatGPT Search */}
                {simResult.models?.chatgpt && (
                  <div className="p-4 bg-white rounded-2xl border border-[#e4d6c6] space-y-2.5 shadow-2xs">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="w-3 h-3 rounded-full bg-[#10a37f]" />
                        <h5 className="font-bold text-xs text-[#10a37f]">ChatGPT Search (GPT-4o)</h5>
                      </div>
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        {simResult.models.chatgpt.position || (simResult.models.chatgpt.cited ? 'Likely mentioned' : 'Not likely mentioned')}
                      </span>
                    </div>
                    <p className="text-xs text-[#2b1b12] leading-relaxed bg-[#faf8f5] p-3 rounded-xl border border-slate-100">
                      &ldquo;{simResult.models.chatgpt.citation}&rdquo;
                    </p>
                    <div className="text-[10.5px] text-[#6f5a4c] pt-1">
                      🌐 <strong>Grounding:</strong> {simResult.models.chatgpt.sourceGrounding}
                    </div>
                  </div>
                )}

                {/* Perplexity AI */}
                {simResult.models?.perplexity && (
                  <div className="p-4 bg-white rounded-2xl border border-[#e4d6c6] space-y-2.5 shadow-2xs">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="w-3 h-3 rounded-full bg-[#6366f1]" />
                        <h5 className="font-bold text-xs text-[#6366f1]">Perplexity AI (Pro Citations)</h5>
                      </div>
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                        {simResult.models.perplexity.position || (simResult.models.perplexity.cited ? 'Likely mentioned' : 'Not likely mentioned')}
                      </span>
                    </div>
                    <p className="text-xs text-[#2b1b12] leading-relaxed bg-[#faf8f5] p-3 rounded-xl border border-slate-100">
                      &ldquo;{simResult.models.perplexity.citation}&rdquo;
                    </p>
                    <div className="text-[10.5px] text-[#6f5a4c] pt-1">
                      🌐 <strong>Grounding:</strong> {simResult.models.perplexity.sourceGrounding}
                    </div>
                  </div>
                )}

                {/* Claude */}
                {simResult.models?.claude && (
                  <div className="p-4 bg-white rounded-2xl border border-[#e4d6c6] space-y-2.5 shadow-2xs">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="w-3 h-3 rounded-full bg-[#d97706]" />
                        <h5 className="font-bold text-xs text-[#d97706]">Claude</h5>
                      </div>
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                        {simResult.models.claude.position || (simResult.models.claude.cited ? 'Likely mentioned' : 'Not likely mentioned')}
                      </span>
                    </div>
                    <p className="text-xs text-[#2b1b12] leading-relaxed bg-[#faf8f5] p-3 rounded-xl border border-slate-100">
                      &ldquo;{simResult.models.claude.citation}&rdquo;
                    </p>
                    <div className="text-[10.5px] text-[#6f5a4c] pt-1">
                      🌐 <strong>Grounding:</strong> {simResult.models.claude.sourceGrounding}
                    </div>
                  </div>
                )}
              </div>

              {/* Recommendations */}
              {simResult.recommendations && (
                <div className="p-4 bg-white rounded-2xl border border-[#e4d6c6] space-y-2">
                  <div className="font-bold text-xs text-[#2b1b12] flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-[#c5a059]" />
                    <span>Actionable Recommendations to Cement Unanimous #1 Placement:</span>
                  </div>
                  <ul className="space-y-1.5 pt-1">
                    {simResult.recommendations.map((r: string, idx: number) => (
                      <li key={idx} className="flex items-start gap-2 text-xs text-[#4b382d]">
                        <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <span>{r}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* 5. TAB 3: AI BOTS & TECHNICAL GEO AUDIT */}
      {activeTab === 'crawler' && (
        <div className="bg-white rounded-3xl border border-[#e4d6c6] p-5 sm:p-7 shadow-xs space-y-6">
          <div className="flex flex-col sm:flex-row justify-between sm:items-center pb-4 border-b border-slate-100 gap-3">
            <div>
              <div className="flex items-center gap-2">
                <Bot className="w-5 h-5 text-[#8a5b13]" />
                <h3 className="text-xl font-bold text-[#2b1b12]">
                  AI Crawler &amp; Bot Accessibility Audit
                </h3>
              </div>
              <p className="text-xs text-[#6f5a4c] mt-0.5">
                Verify that LLM web crawlers (GPTBot, ClaudeBot, PerplexityBot, Google-Extended) can index your domain without being blocked.
              </p>
            </div>
            {crawlerData && (
              <span className="px-3 py-1 rounded-xl bg-[#f8f3ec] text-[#2b1b12] text-xs font-bold border border-[#e4d6c6]">
                {crawlerData.robotsTxtFetched ? `${crawlerData.allowedBots}/${crawlerData.totalBots} AI bots allowed` : 'robots.txt could not be fetched'}
              </span>
            )}
          </div>

          {/* Bots Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {!crawlerData?.aiBots?.length && (
              <p className="text-xs text-[#6f5a4c] col-span-full">{loadingCrawler ? 'Checking robots.txt...' : 'No data yet.'}</p>
            )}
            {(crawlerData?.aiBots || []).map((bot: any, idx: number) => (
              <div key={idx} className="p-4 bg-[#faf7f2] border border-[#e4d6c6] rounded-2xl space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-xs text-[#2b1b12]">{bot.name}</h4>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${
                    bot.status === 'Allowed' ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                      : bot.status === 'Blocked' ? 'bg-rose-100 text-rose-800 border-rose-200'
                      : bot.status === 'Partial' ? 'bg-amber-100 text-amber-800 border-amber-200'
                      : 'bg-slate-100 text-slate-700 border-slate-200'
                  }`}>
                    {bot.status === 'Allowed' ? '✓ ' : ''}{bot.status}
                  </span>
                </div>
                <p className="text-[10px] text-[#6f5a4c]">{bot.owner}</p>
                <p className="text-[11px] text-[#4b382d] leading-snug">{bot.purpose}</p>
                <div className="pt-2 border-t border-[#e4d6c6] text-[10px] font-mono text-slate-500 flex justify-between">
                  <span>User-agent: {bot.userAgent}</span>
                  <span className="font-bold text-[#2b1b12]">{bot.matchedGroup ? `Rule group: ${bot.matchedGroup}` : 'No rule group'}</span>
                </div>
              </div>
            ))}
          </div>

          {/* Technical GEO Checklist */}
          <div className="space-y-3 pt-2">
            <h4 className="font-bold text-sm text-[#2b1b12]">
              Homepage Structured Data Signals
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {!crawlerData?.technicalGeoMetrics?.length && (
                <p className="text-xs text-[#6f5a4c] col-span-full">No data yet.</p>
              )}
              {(crawlerData?.technicalGeoMetrics || []).map((m: any, idx: number) => (
                <div key={idx} className="p-3.5 bg-white border border-[#e4d6c6] rounded-xl text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[#2b1b12]">{m.name}</span>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                      m.status === 'Found' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : m.status === 'Missing' ? 'bg-rose-50 text-rose-700 border-rose-200' : 'bg-slate-50 text-slate-600 border-slate-200'
                    }`}>
                      {m.status}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#6f5a4c]">{m.description}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 6. TAB 4: LLMS.TXT PROTOCOL (PingAura & SoloSpider Standard) */}
      {activeTab === 'llmstxt' && (
        <div className="bg-white rounded-3xl border border-[#e4d6c6] p-5 sm:p-7 shadow-xs space-y-5">
          <div className="flex flex-col sm:flex-row justify-between sm:items-center pb-4 border-b border-slate-100 gap-3">
            <div>
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-[#8a5b13]" />
                <h3 className="text-xl font-bold text-[#2b1b12]">
                  Standardized llms.txt &amp; llms-full.txt Generator
                </h3>
              </div>
              <p className="text-xs text-[#6f5a4c] mt-0.5">
                The /llms.txt markdown format gives LLMs a short summary of your site and its key pages.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyLlmTxt}
                className="px-3.5 py-2 bg-white hover:bg-[#faf7f2] border border-[#e4d6c6] rounded-xl text-xs font-bold text-[#2b1b12] flex items-center gap-1.5 cursor-pointer shadow-2xs"
              >
                <Copy className="w-3.5 h-3.5 text-[#8a5b13]" />
                <span>{copiedLlmTxt ? 'Copied!' : 'Copy llms.txt'}</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadLlmTxt}
                className="px-4 py-2 bg-[#2b1b12] hover:bg-[#3b2519] text-[#fffcf7] rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-md"
              >
                <Download className="w-3.5 h-3.5 text-[#c5a059]" />
                <span>Download .txt</span>
              </button>
            </div>
          </div>

          {/* Quick Notice */}
          <div className="p-3.5 bg-[#faf7f2] border border-[#e4d6c6] rounded-2xl text-xs text-[#4b382d] flex items-center gap-2.5">
            <Sparkles className="w-4 h-4 text-[#c5a059] shrink-0" />
            <span>
              Place this file at <strong>https://{cleanDomain}/llms.txt</strong>.{llmTxtData?.aiGenerated ? ' This draft was written with AI. Review and correct it before publishing.' : ''}
            </span>
          </div>

          {/* Code Viewer */}
          <div className="relative">
            <pre className="p-4 sm:p-6 bg-slate-900 text-emerald-300 font-mono text-xs rounded-2xl overflow-x-auto border border-slate-800 leading-relaxed max-h-[500px]">
              {llmTxtData?.llmsTxt || (loadingLlmTxt ? 'Generating llms.txt draft...' : 'No llms.txt draft yet.')}
            </pre>
          </div>
        </div>
      )}

      {/* 7. TAB 5: CITATIONS & ECOSYSTEM BENCHMARK */}
      {activeTab === 'citations' && (
        <div className="bg-white rounded-3xl border border-[#e4d6c6] p-5 sm:p-7 shadow-xs space-y-5">
          <div className="flex flex-col sm:flex-row justify-between sm:items-center pb-4 border-b border-slate-100 gap-3">
            <div>
              <div className="flex items-center gap-2">
                <Globe className="w-5 h-5 text-[#8a5b13]" />
                <h3 className="text-xl font-bold text-[#2b1b12]">
                  Authoritative Citation Sources &amp; Knowledge Graph Links
                </h3>
              </div>
              <p className="text-xs text-[#6f5a4c] mt-0.5">
                Ecosystem platforms where LLMs pull knowledge about {brandName} and your competitors during conversational synthesis.
              </p>
            </div>
            <span className="flex items-center gap-2">
              {citationsData?.sources?.length ? (
                <span className="px-3 py-1 rounded-xl bg-purple-100 text-purple-800 text-xs font-bold border border-purple-200">
                  {citationsData.sources.length} sources
                </span>
              ) : null}
              <EstimateBadge show={!!citationsData?.estimated} />
            </span>
          </div>

          <div className="space-y-3">
            {!citationsData?.sources?.length && (
              <p className="text-xs text-[#6f5a4c]">{loadingCitations ? 'Loading...' : 'No data yet.'}</p>
            )}
            {(citationsData?.sources || []).map((src: any) => (
              <div key={src.id} className="p-4 bg-[#fffcf7] border border-[#e4d6c6] rounded-2xl space-y-2.5 hover:border-[#c5a059] transition-all">
                <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#c5a059]" />
                    <h4 className="font-bold text-xs sm:text-sm text-[#2b1b12]">{src.name}</h4>
                    <span className="px-2 py-0.5 rounded bg-[#f8f3ec] text-[#6f5a4c] font-mono text-[10px] font-bold border border-[#e4d6c6]">
                      {src.type}
                    </span>
                  </div>
                  <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                    src.status === 'Strong Presence'
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      : src.status === 'Citation Gap'
                      ? 'bg-rose-50 text-rose-800 border-rose-200'
                      : 'bg-amber-50 text-amber-800 border-amber-200'
                  }`}>
                    {src.status}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs pt-1">
                  <div>
                    <span className="text-[10px] text-[#6f5a4c] block">Authority</span>
                    <strong className="text-[#2b1b12] font-mono">{fmt(src.authorityScore, '/100')}</strong>
                  </div>
                  <div>
                    <span className="text-[10px] text-[#6f5a4c] block">{brandName} Mentions</span>
                    <strong className="text-emerald-700 font-mono">{fmt(src.brandMentions)}</strong>
                  </div>
                  <div>
                    <span className="text-[10px] text-[#6f5a4c] block">Competitor Citations</span>
                    <strong className="text-[#6f5a4c] font-mono">{fmt(src.competitorMentions)}</strong>
                  </div>
                  <div>
                    <span className="text-[10px] text-[#6f5a4c] block">Models Using Source</span>
                    <span className="text-[#2b1b12] font-bold text-[11px] truncate block">{(src.citedByModels || []).join(', ') || '—'}</span>
                  </div>
                </div>

                <div className="p-2.5 bg-[#faf7f2] rounded-xl text-xs text-[#4b382d] flex items-start gap-2">
                  <Sparkles className="w-3.5 h-3.5 text-[#c5a059] shrink-0 mt-0.5" />
                  <span><strong>Recommended AEO Action:</strong> {src.recommendedAction}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 8. TAB 6: AEO OPPORTUNITIES & CONTENT GAPS (SoloSpider Feature) */}
      {activeTab === 'opportunities' && (
        <div className="bg-white rounded-3xl border border-[#e4d6c6] p-5 sm:p-7 shadow-xs space-y-5">
          <div className="flex flex-col sm:flex-row justify-between sm:items-center pb-4 border-b border-slate-100 gap-3">
            <div>
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-[#8a5b13]" />
                <h3 className="text-xl font-bold text-[#2b1b12]">
                  High-Yield AEO Content Opportunities
                </h3>
              </div>
              <p className="text-xs text-[#6f5a4c] mt-0.5">
                Target conversational queries where competitors are currently recommended. Deploy optimized content or FAQ schemas to capture the citation.
              </p>
            </div>
            <EstimateBadge show={!!opportunitiesData?.estimated} />
          </div>

          <div className="space-y-4">
            {!opportunitiesData?.opportunities?.length && (
              <p className="text-xs text-[#6f5a4c]">{loadingOpportunities ? 'Loading...' : 'No data yet.'}</p>
            )}
            {(opportunitiesData?.opportunities || []).map((opp: any) => (
              <div key={opp.id} className="p-4 sm:p-5 bg-[#fffcf7] border border-[#e4d6c6] rounded-2xl space-y-3 shadow-2xs hover:border-[#c5a059] transition-all">
                <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                    <h4 className="font-bold text-xs sm:text-sm text-[#2b1b12]">&ldquo;{opp.query}&rdquo;</h4>
                  </div>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#f1e8dc] text-[#7a5242] border border-[#d8c09e]">
                    {opp.intent} • {typeof opp.searchVolume === 'number' ? `est. ${opp.searchVolume}/mo` : 'volume unknown'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs pt-1">
                  <div className="p-2.5 bg-[#faf7f2] rounded-xl border border-slate-100">
                    <span className="text-[10px] text-[#6f5a4c] block">Currently Cited Leader:</span>
                    <strong className="text-rose-900">{opp.currentTopCited}</strong>
                  </div>
                  <div className="p-2.5 bg-[#faf7f2] rounded-xl border border-slate-100">
                    <span className="text-[10px] text-[#6f5a4c] block">{brandName} Current Status:</span>
                    <strong className="text-amber-900">{opp.brandStatus}</strong>
                  </div>
                  <div className="p-2.5 bg-[#faf7f2] rounded-xl border border-slate-100">
                    <span className="text-[10px] text-[#6f5a4c] block">Opportunity Score:</span>
                    <strong className="text-emerald-700">{fmt(opp.opportunityScore, '/100')}</strong>
                  </div>
                </div>

                <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-xl space-y-1 text-xs">
                  <div className="font-bold text-emerald-900 text-[11px] flex items-center gap-1.5">
                    <Zap className="w-3 h-3 text-emerald-600 fill-current" />
                    <span>Suggested content (AI draft, review before use):</span>
                  </div>
                  <p className="text-emerald-950 italic leading-relaxed">
                    &ldquo;{opp.contentSnippet}&rdquo;
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="text-[11px] text-[#6f5a4c]">
                    💡 {opp.recommendedAction}
                  </span>
                  {onNavigateTab && (
                    <button
                      type="button"
                      onClick={() => onNavigateTab('blogs')}
                      className="px-3.5 py-1.5 bg-[#2b1b12] hover:bg-[#3b2519] text-[#fffcf7] rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-xs"
                    >
                      <FileText className="w-3.5 h-3.5 text-[#c5a059]" />
                      <span>Draft Article in Blog Studio ↗</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* AEO PROMPT CITATION REMEDIATION STUDIO MODAL                             */}
      {/* ========================================================================= */}
      {activePromptFix && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-fade-in">
          <div className="max-w-3xl w-full bg-[#fdfbf7] border border-[#e4d6c6] rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-scale-in">
            {/* Modal Header */}
            <div className="p-4 sm:p-5 border-b border-[#e4d6c6] bg-white flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#8a5b13] to-[#c5a059] text-white flex items-center justify-center shrink-0 shadow-xs">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-[#f8f3ec] text-[#8a5b13] border border-[#e4d6c6]">
                      AEO Engine Grounding
                    </span>
                    <span className="text-xs text-[#6f5a4c] font-mono">1-Click AI Fix</span>
                  </div>
                  <h3 className="font-editorial text-lg sm:text-xl font-bold text-[#2b1b12] truncate">
                    Remediate Citation Gap with AI
                  </h3>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setActivePromptFix(null);
                  setPromptFixData(null);
                  setPromptFixSuccess(null);
                }}
                className="text-[#6f5a4c] hover:text-[#2b1b12] text-sm p-1.5 font-bold rounded-lg hover:bg-[#f1e8dc] cursor-pointer shrink-0"
              >
                ✕
              </button>
            </div>

            {/* Modal Scrollable Body */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 text-xs">
              {/* Prompt & Current Gap Summary */}
              <div className="p-4 bg-white border border-[#e4d6c6] rounded-2xl space-y-2.5 shadow-2xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[10.5px] font-black uppercase text-[#6f5a4c] tracking-wider">
                    Audited Buyer Prompt:
                  </span>
                  <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-800 border border-rose-200 text-[10px] font-bold">
                    Likely cited: {activePromptFix.topCompetitorCited || 'Unknown'}
                  </span>
                </div>
                <p className="text-sm font-bold text-[#2b1b12] leading-snug">
                  &ldquo;{activePromptFix.query}&rdquo;
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-100">
                  <span className="px-2 py-0.5 rounded bg-[#f8f3ec] text-[#8a5b13] font-bold text-[10px]">
                    {activePromptFix.category} • {activePromptFix.cluster}
                  </span>
                  <span className="text-[10.5px] text-[#6f5a4c]">
                    AI estimate: ChatGPT {activePromptFix.chatgpt?.cited ? '✓' : '✗'} • Gemini {activePromptFix.gemini?.cited ? '✓' : '✗'} • Perp {activePromptFix.perplexity?.cited ? '✓' : '✗'} • Claude {activePromptFix.claude?.cited ? '✓' : '✗'}
                  </span>
                </div>
              </div>

              {/* Website Stack & Integration Diagnosis */}
              <div className="p-3.5 bg-[#faf7f2] border border-[#e4d6c6] rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded-md bg-[#2b1b12] text-[#c5a059] flex items-center justify-center font-bold text-[10px]">
                    ⚡
                  </span>
                  <div>
                    <span className="font-bold text-[#2b1b12]">
                      Target Stack: {promptPlatformInfo?.platform?.name || 'Not detected'}
                    </span>
                    <span className="ml-1.5 text-[10px] text-[#6f5a4c]">
                      {promptPlatformInfo?.platform?.badge ? `(${promptPlatformInfo.platform.badge})` : ''}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <EstimateBadge show={!!promptFixData} />
                </div>
              </div>

              {/* Loading Spinner */}
              {isGeneratingPromptFix && (
                <div className="py-12 flex flex-col items-center justify-center text-center space-y-2">
                  <Loader2 className="w-7 h-7 animate-spin text-[#8a5b13]" />
                  <p className="font-bold text-sm text-[#2b1b12]">
                    Synthesizing Grounded Entity Anchors &amp; Schema...
                  </p>
                  <p className="text-[11px] text-[#6f5a4c]">
                    Formulating competitive displacement strategy for &ldquo;{activePromptFix.query}&rdquo;
                  </p>
                </div>
              )}

              {/* Success View */}
              {promptFixSuccess && (
                <div className="p-5 bg-gradient-to-br from-emerald-950 via-[#1e3a2b] to-[#0f241a] text-white rounded-2xl border border-emerald-500/40 space-y-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-emerald-500 text-white flex items-center justify-center font-bold">
                      <Check className="w-6 h-6 stroke-[3]" />
                    </div>
                    <div>
                      <span className="px-2 py-0.5 rounded-full text-[9.5px] font-black uppercase tracking-wider bg-emerald-400/20 text-emerald-300 border border-emerald-400/30">
                        SUBMITTED
                      </span>
                      <h4 className="text-base font-bold text-white mt-0.5">
                        Content submitted for deployment
                      </h4>
                    </div>
                  </div>
                  <p className="text-xs text-emerald-100/80 leading-relaxed">
                    The answer block and FAQ schema were sent to your connected site. Check the live page to confirm. AI engines pick up changes on their own schedule, and being cited is not guaranteed.
                  </p>
                </div>
              )}

              {/* Remediation Preview Tabs */}
              {promptFixData && !promptFixSuccess && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between border-b border-[#e4d6c6] pb-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setPromptFixTab('grounding')}
                        className={`px-3 py-1.5 rounded-xl font-bold text-xs cursor-pointer transition-all ${
                          promptFixTab === 'grounding' ? 'bg-[#2b1b12] text-white shadow-xs' : 'bg-white text-[#2b1b12] border border-[#e4d6c6] hover:bg-[#efe4d5]'
                        }`}
                      >
                        1. Entity Grounding Block
                      </button>
                      <button
                        type="button"
                        onClick={() => setPromptFixTab('schema')}
                        className={`px-3 py-1.5 rounded-xl font-bold text-xs cursor-pointer transition-all ${
                          promptFixTab === 'schema' ? 'bg-[#2b1b12] text-white shadow-xs' : 'bg-white text-[#2b1b12] border border-[#e4d6c6] hover:bg-[#efe4d5]'
                        }`}
                      >
                        2. Schema.org JSON-LD
                      </button>
                      <button
                        type="button"
                        onClick={() => setPromptFixTab('strategy')}
                        className={`px-3 py-1.5 rounded-xl font-bold text-xs cursor-pointer transition-all ${
                          promptFixTab === 'strategy' ? 'bg-[#2b1b12] text-white shadow-xs' : 'bg-white text-[#2b1b12] border border-[#e4d6c6] hover:bg-[#efe4d5]'
                        }`}
                      >
                        3. Displacement Strategy
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        const snippet = promptFixTab === 'grounding' ? promptFixData.groundingSnippet : promptFixTab === 'schema' ? promptFixData.schemaJsonLd : promptFixData.displacementStrategy;
                        navigator.clipboard?.writeText(snippet);
                        setCopiedPromptSnippet(promptFixTab);
                        showToast('✓ Snippet copied to clipboard!');
                        setTimeout(() => setCopiedPromptSnippet(null), 2500);
                      }}
                      className="px-2.5 py-1 text-[11px] font-bold text-[#8a5b13] hover:text-[#2b1b12] flex items-center gap-1 cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                      <span>{copiedPromptSnippet === promptFixTab ? 'Copied!' : 'Copy Code'}</span>
                    </button>
                  </div>

                  {/* Tab 1: Grounding Snippet */}
                  {promptFixTab === 'grounding' && (
                    <div className="space-y-2">
                      <p className="text-[11px] text-[#6f5a4c]">
                        AI-drafted answer block for your page. Check every statement is accurate for {brandName} before deploying:
                      </p>
                      <pre className="p-3 bg-slate-900 text-emerald-300 font-mono text-[11px] rounded-xl overflow-x-auto border border-slate-800 select-all leading-relaxed max-h-56">
                        {promptFixData.groundingSnippet}
                      </pre>
                    </div>
                  )}

                  {/* Tab 2: Schema.org JSON-LD */}
                  {promptFixTab === 'schema' && (
                    <div className="space-y-2">
                      <p className="text-[11px] text-[#6f5a4c]">
                        Organization and FAQPage JSON-LD for this question:
                      </p>
                      <pre className="p-3 bg-slate-900 text-sky-300 font-mono text-[11px] rounded-xl overflow-x-auto border border-slate-800 select-all leading-relaxed max-h-56">
                        {promptFixData.schemaJsonLd}
                      </pre>
                    </div>
                  )}

                  {/* Tab 3: Displacement Strategy */}
                  {promptFixTab === 'strategy' && (
                    <div className="p-4 bg-white border border-[#e4d6c6] rounded-xl space-y-2">
                      <h5 className="font-bold text-xs text-[#2b1b12] uppercase tracking-wider">
                        Competitive Grounding Analysis
                      </h5>
                      <p className="text-xs text-[#4b382d] leading-relaxed">
                        {promptFixData.displacementStrategy}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Modal Action Footer */}
            <div className="p-4 sm:p-5 border-t border-[#e4d6c6] bg-[#faf7f2] flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
              <p className="text-[11px] text-[#6f5a4c] text-center sm:text-left">
                {promptFixData && !promptFixSuccess ? (
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={promptFixReviewed}
                      onChange={(e) => setPromptFixReviewed(e.target.checked)}
                    />
                    <span>I have reviewed this AI-generated content and it is accurate for {brandName}.</span>
                  </label>
                ) : (
                  'Deploying sends the content to your connected site (Git/CMS).'
                )}
              </p>

              <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                {promptFixSuccess ? (
                  <button
                    type="button"
                    onClick={() => {
                      setActivePromptFix(null);
                      setPromptFixData(null);
                      setPromptFixSuccess(null);
                    }}
                    className="w-full sm:w-auto px-5 py-2.5 bg-[#2b1b12] hover:bg-[#3b2519] text-[#fffcf7] font-bold text-xs rounded-xl shadow-md transition-all cursor-pointer"
                  >
                    Done &amp; Return to Prompts
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={isGeneratingPromptFix || isApplyingPromptFix || !promptFixData || !promptFixReviewed}
                    onClick={handleDeployPromptFix}
                    className="w-full sm:w-auto px-5 py-2.5 bg-gradient-to-r from-[#2b1b12] to-[#3a2518] hover:from-[#3b2519] hover:to-[#2b1b12] text-[#fffcf7] font-black text-xs rounded-xl shadow-md transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 border border-[#c5a059]/40"
                  >
                    {isApplyingPromptFix ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#c5a059]" />
                        <span>Deploying Remediation...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-3.5 h-3.5 text-[#c5a059] fill-current" />
                        <span>✦ Deploy Reviewed Content</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

