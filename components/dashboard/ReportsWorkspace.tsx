'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  FileText,
  Download,
  Share2,
  Calendar,
  Mail,
  CheckCircle2,
  AlertCircle,
  TrendingUp,
  Sparkles,
  Printer,
  Copy,
  Check,
  Clock,
  ArrowUpRight,
  ExternalLink,
  ShieldCheck,
  Send,
  Plus,
  Trash2,
  Layers,
  Globe,
  Settings,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  Eye,
  AlertTriangle,
  BarChart3,
  PieChart,
  Activity,
  ZoomIn,
  ZoomOut
} from 'lucide-react';
import { ExpandableText } from '@/components/ui/ExpandableText';

interface ReportMetrics {
  seoScore: number;
  grade: string;
  aeoScore: number | null;
  criticalCount: number;
  warningCount: number;
  passedCount: number;
  totalAudited: number;
  missingMetaCount: number;
  longTitleCount: number;
  duplicateTitleCount: number;
  missingAltCount: number | null;
  brokenCount: number;
  passedChecks: string[];
  crawledAt: string | null;
  pagesSnapshot: { url: string; title: string; metaDesc: string; statusCode: number | null; schemaTypes: string[]; geoScore: number | null }[];
}

interface ReportArchiveItem {
  id: string;
  title: string;
  date: string;
  metrics: ReportMetrics;
}

const gradeFor = (score: number) => (score >= 95 ? 'A+' : score >= 85 ? 'A' : score >= 75 ? 'B+' : score >= 65 ? 'B' : 'C');

const formatDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'Unknown date';

// Derive report numbers strictly from a real crawl result (lib/realCrawler.ts shape).
// Returns null when there is no crawl, so the UI shows an empty state instead of numbers.
function computeReportMetrics(audit: any, aeoScore: number | null): ReportMetrics | null {
  if (!audit || !Array.isArray(audit.pages) || audit.pages.length === 0 || typeof audit.seoScore !== 'number') return null;
  const issues: any[] = Array.isArray(audit.issues) ? audit.issues : [];
  const countImpact = (impact: string) => issues.filter((i) => i?.impact === impact).length;
  const criticalCount = audit.summary?.criticalCount ?? countImpact('Critical');
  const importantCount = audit.summary?.importantCount ?? countImpact('Important');
  const minorCount = audit.summary?.minorCount ?? countImpact('Minor');
  const passedCount = audit.summary?.passedCount ?? countImpact('Passed');

  const pages = audit.pages.map((p: any) => ({
    url: String(p.url || ''),
    title: String(p.title || ''),
    metaDesc: String(p.metaDesc || ''),
    statusCode: typeof p.status === 'number' ? p.status : (typeof p.statusCode === 'number' ? p.statusCode : null),
    schemaTypes: Array.isArray(p.schemaTypes) ? p.schemaTypes : [],
    geoScore: typeof p.geoScore === 'number' ? p.geoScore : null,
    missingAltCount: typeof p.missingAltCount === 'number' ? p.missingAltCount : null
  }));
  const okPages = pages.filter((p: any) => p.statusCode === null || p.statusCode < 400);
  const titleCounts: Record<string, number> = {};
  okPages.forEach((p: any) => {
    const t = p.title.toLowerCase().trim();
    if (t) titleCounts[t] = (titleCounts[t] || 0) + 1;
  });
  const altKnown = pages.filter((p: any) => p.missingAltCount !== null);

  return {
    seoScore: audit.seoScore,
    grade: gradeFor(audit.seoScore),
    aeoScore,
    criticalCount,
    warningCount: importantCount + minorCount,
    passedCount,
    totalAudited: criticalCount + importantCount + minorCount + passedCount,
    missingMetaCount: okPages.filter((p: any) => !p.metaDesc.trim()).length,
    longTitleCount: okPages.filter((p: any) => p.title.length > 65).length,
    duplicateTitleCount: okPages.filter((p: any) => titleCounts[p.title.toLowerCase().trim()] > 1).length,
    missingAltCount: altKnown.length > 0 ? altKnown.reduce((acc: number, p: any) => acc + p.missingAltCount, 0) : null,
    brokenCount: pages.filter((p: any) => p.statusCode !== null && p.statusCode >= 400).length,
    passedChecks: issues.filter((i) => i?.impact === 'Passed').map((i) => String(i.title || '')).filter(Boolean),
    crawledAt: audit.crawledAt || null,
    pagesSnapshot: pages.map(({ missingAltCount, ...rest }: any) => rest)
  };
}

interface ReportsWorkspaceProps {
  project?: any;
  user?: any;
  onNavigateToTab?: (tab: string) => void;
}

export function ReportsWorkspace({ project, user, onNavigateToTab }: ReportsWorkspaceProps) {
  // Sync live project from localStorage so any changes made in Branding module or Brand Studio are immediately reflected
  const [liveProject, setLiveProject] = useState<any>(project);

  useEffect(() => {
    try {
      const activeRaw = localStorage.getItem('rankmonk_active_project');
      if (activeRaw) {
        const parsed = JSON.parse(activeRaw);
        if (parsed && typeof parsed === 'object') {
          setLiveProject(parsed);
          return;
        }
      }
      if (user?.email) {
        const userKey = `rankmonk_project_${user.email.toLowerCase()}`;
        const userRaw = localStorage.getItem(userKey);
        if (userRaw) {
          const parsed = JSON.parse(userRaw);
          if (parsed && typeof parsed === 'object') {
            setLiveProject(parsed);
            return;
          }
        }
      }
    } catch { }
    if (project) {
      setLiveProject(project);
    }
  }, [project, user?.email]);

  const activeProj = liveProject || project || {};
  const domain = activeProj?.domain || '';
  const cleanDomain = domain.replace(/^(https?:\/\/)?(www\.)?/, '').replace(/\/$/, '');
  const brandName = activeProj?.name || (cleanDomain ? cleanDomain.split('.')[0].toUpperCase() : 'Brand');

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [showScheduleSettings, setShowScheduleSettings] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);

  // Logo & Wordmark resolution matching BrandingStudio.tsx exactly
  const isBadPromo = activeProj?.logoUrl && (
    activeProj.logoUrl.includes('Frame_1171278262') ||
    activeProj.logoUrl.toLowerCase().includes('under1000') ||
    activeProj.logoUrl.toLowerCase().includes('under-1000') ||
    activeProj.logoUrl.toLowerCase().includes('grandchild-pill')
  );

  const displayLogo = (!logoFailed && activeProj?.logoUrl && !isBadPromo && !activeProj.logoUrl.includes('google.com/s2/favicons'))
    ? activeProj.logoUrl
    : (!logoFailed && activeProj?.faviconUrl && !activeProj.faviconUrl.includes('google.com/s2/favicons'))
      ? activeProj.faviconUrl
      : (cleanDomain.includes('giva.co') ? 'https://www.giva.co/cdn/shop/files/logo__3.png' : null);

  const displayWordmark = activeProj?.logoWordmarkUrl || null;

  const [zoomLevel, setZoomLevel] = useState<number>(100);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Real audit data: the crawl result SeoAuditWorkspace stores after /api/seo/audit,
  // plus an AI visibility score only if a real AEO batch result has been persisted.
  const readStoredAudit = (): any | null => {
    try {
      const raw = localStorage.getItem(`rankmonk_audit_${cleanDomain.toLowerCase()}`) || localStorage.getItem(`rankmonk_audit_${cleanDomain}`);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  };
  const readStoredAeoScore = (): number | null => {
    try {
      const d = cleanDomain.toLowerCase();
      // Same figure the AEO / GEO tab headlines: its prompt audit result, else its overview score.
      const raw = localStorage.getItem(`rankmonk_aeo_batch_${d}`) || localStorage.getItem(`rm_aeo_score_${d}`);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return typeof parsed?.overallAeoScore === 'number' ? parsed.overallAeoScore : null;
    } catch {
      return null;
    }
  };

  const [auditResult, setAuditResult] = useState<any | null>(null);
  const [storedAeoScore, setStoredAeoScore] = useState<number | null>(null);

  useEffect(() => {
    if (!cleanDomain) return;
    setAuditResult(readStoredAudit());
    setStoredAeoScore(readStoredAeoScore());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cleanDomain]);

  const liveMetrics = useMemo(
    () => computeReportMetrics(auditResult, storedAeoScore),
    [auditResult, storedAeoScore]
  );

  // Saved report snapshots. Stored under a new key: older versions saved snapshots that
  // contained placeholder numbers, so those are discarded rather than shown.
  const archiveKey = `rm_reports_archive_v2_${cleanDomain}`;
  const [archiveList, setArchiveList] = useState<ReportArchiveItem[]>([]);
  const [selectedReportId, setSelectedReportId] = useState<string>('live');

  useEffect(() => {
    if (!cleanDomain) return;
    setSelectedReportId('live');
    try {
      localStorage.removeItem(`rm_reports_archive_${cleanDomain}`);
      const saved = localStorage.getItem(archiveKey);
      const parsed = saved ? JSON.parse(saved) : [];
      setArchiveList(Array.isArray(parsed) ? parsed.filter((r: any) => r && r.metrics) : []);
    } catch {
      setArchiveList([]);
    }
  }, [cleanDomain, archiveKey]);

  const selectedReport = useMemo(
    () => (selectedReportId === 'live' ? null : archiveList.find((r) => r.id === selectedReportId) || null),
    [archiveList, selectedReportId]
  );

  const activeMetrics: (ReportMetrics & { auditDate: string; reportTitle: string }) | null = useMemo(() => {
    const m = selectedReport ? selectedReport.metrics : liveMetrics;
    if (!m) return null;
    return {
      ...m,
      auditDate: formatDate(m.crawledAt),
      reportTitle: selectedReport ? selectedReport.title : 'Latest SEO Audit'
    };
  }, [selectedReport, liveMetrics]);

  // Save a snapshot of the current real audit data (re-read fresh from storage)
  const handleGenerateNewReport = () => {
    const freshAudit = readStoredAudit();
    const freshAeo = readStoredAeoScore();
    setAuditResult(freshAudit);
    setStoredAeoScore(freshAeo);
    const metrics = computeReportMetrics(freshAudit, freshAeo);
    if (!metrics) {
      showToast('No audit data yet. Run an SEO audit first, then save a report.');
      return;
    }
    const now = new Date();
    const stamp = now.toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    const newReport: ReportArchiveItem = {
      id: `rep-${now.getTime()}`,
      title: `Report saved ${stamp}`,
      date: stamp,
      metrics
    };
    const nextList = [newReport, ...archiveList].slice(0, 20);
    setArchiveList(nextList);
    setSelectedReportId('live');
    try {
      localStorage.setItem(archiveKey, JSON.stringify(nextList));
    } catch { }
    showToast(`Report saved from the audit of ${formatDate(metrics.crawledAt)}.`);
  };

  // 1-Click Print & PDF Download Handler
  const handleDownloadPdf = () => {
    window.print();
  };

  return (
    <div className="space-y-4 sm:space-y-6 animate-fade-in pb-16 max-w-full overflow-x-hidden">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-[#2b1b12] text-white px-5 py-3 rounded-xl shadow-2xl flex items-center gap-3 border border-[#c5a059]/40 animate-slide-up text-xs font-medium">
          <CheckCircle2 className="w-4 h-4 text-[#c5a059] shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Embedded High-Fidelity Print Stylesheet for Flawless PDF Export */}
      <style jsx global>{`
        @media print {
          /* Hide non-report chrome during print/PDF generation */
          nav, header, aside, .no-print, button, .print-hide {
            display: none !important;
          }
          body {
            background: #ffffff !important;
            color: #111827 !important;
            margin: 0 !important;
            padding: 0 !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          #printable-executive-report {
            display: block !important;
            width: 100% !important;
            max-width: 100% !important;
            box-shadow: none !important;
            border: none !important;
            padding: 0 !important;
            margin: 0 !important;
          }
          .break-inside-avoid {
            break-inside: avoid !important;
            page-break-inside: avoid !important;
          }
        }
      `}</style>

      {/* 1. Header Section */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4 border-b border-[#e4d6c6] pb-4 sm:pb-6 no-print">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-[#c5a059]/20 text-[#8c6b2d] border border-[#c5a059]/30">
              Executive Reporting &amp; Archive
            </span>
            <span className="text-xs text-[#6f5a4c]">|</span>
            <span className="text-xs font-medium text-[#6f5a4c]">
              Domain: <strong className="text-[#2b1b12]">{cleanDomain}</strong>
            </span>
          </div>
          <h1 className="font-editorial text-2xl sm:text-3xl md:text-4xl font-bold text-[#2b1b12] break-words">
            Executive Growth &amp; Audit Reports
          </h1>
          <p className="text-xs md:text-sm text-[#6f5a4c] mt-1 max-w-2xl leading-relaxed">
            Built from your latest real site crawl: technical health, detected issues, and a prioritized action plan. Save snapshots to track progress over time.
          </p>
        </div>

        {/* Global Action Controls */}
        <div className="flex flex-wrap items-center gap-2 self-start md:self-auto shrink-0">
          <button
            type="button"
            onClick={handleGenerateNewReport}
            className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#2b1b12] text-white hover:bg-[#3d271a] transition-all text-xs font-bold shadow-sm cursor-pointer"
            title="Save a snapshot of your latest SEO audit to the report timeline"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#c5a059]" />
            <span>Save Report Snapshot</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadPdf}
            className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-[#d8c09e] bg-[#fffcf7] text-[#2b1b12] hover:bg-[#f8f3ec] transition-all text-xs font-bold shadow-2xs cursor-pointer"
            title="Download or Print Executive PDF"
          >
            <Download className="w-3.5 h-3.5 text-[#8c6b2d]" />
            <span>Download PDF</span>
          </button>

          <button
            type="button"
            onClick={() => setShowScheduleSettings(!showScheduleSettings)}
            className={`p-2.5 rounded-xl border transition-all cursor-pointer ${showScheduleSettings
              ? 'bg-[#c5a059] text-[#2b1b12] border-[#b89146]'
              : 'bg-[#fffcf7] text-[#6f5a4c] border-[#e4d6c6] hover:text-[#2b1b12]'
              }`}
            title="Scheduled email reports (coming soon)"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 2. Scheduled email delivery: not built yet, so say so honestly */}
      {showScheduleSettings && (
        <div className="p-4 sm:p-6 bg-gradient-to-r from-[#fbf8f3] via-[#f7f0e4] to-[#f4ebe0] border border-[#d6be96]/80 rounded-3xl shadow-sm space-y-3 no-print animate-slide-up">
          <div className="flex items-center gap-2">
            <Mail className="w-4 h-4 text-[#8c6b2d]" />
            <h3 className="font-editorial text-base font-bold text-[#2b1b12]">Scheduled Email Reports</h3>
            <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-black uppercase tracking-wider border border-amber-200">
              Coming soon
            </span>
          </div>
          <p className="text-xs text-[#6f5a4c] leading-relaxed max-w-2xl">
            Automatic weekly or monthly email delivery isn&apos;t available yet. For now, use <strong>Download PDF</strong> to save or share a report.
          </p>
          <button
            type="button"
            disabled
            className="py-2 px-3 rounded-xl bg-white border border-[#d6be96] text-[#6f5a4c] text-xs font-bold flex items-center gap-2 opacity-60 cursor-not-allowed"
            title="Email reports coming soon"
          >
            <Send className="w-3.5 h-3.5 text-[#8c6b2d]" />
            <span>Email reports coming soon</span>
          </button>
        </div>
      )}

      {/* 3. Navigation Controls & Past Reports Timeline Pills */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 border-b border-[#e4d6c6] pb-3 no-print">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5">
          <span className="text-[10px] sm:text-[11px] font-black uppercase tracking-wider text-[#8c6b2d] shrink-0">
            Reports:
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            {[
              { id: 'live', date: 'Latest audit', metrics: liveMetrics },
              ...archiveList
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelectedReportId(item.id)}
                className={`px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${selectedReportId === item.id
                  ? 'bg-[#2b1b12] text-white border-[#2b1b12] shadow-xs'
                  : 'bg-[#fffcf7] text-[#6f5a4c] border-[#e4d6c6] hover:bg-[#f8f3ec]'
                  }`}
              >
                <span>{item.date}</span>
                {item.metrics && (
                  <span className="text-[9.5px] sm:text-[10px] px-1.5 py-0.2 rounded bg-[#c5a059]/25 text-[#c5a059] font-mono font-black">
                    {item.metrics.grade} ({item.metrics.seoScore}%)
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 self-end sm:self-auto">
          {/* Universal Zoom In / Out Controls */}
          <div className="flex items-center rounded-xl bg-white border border-[#e4d6c6] p-0.5 shadow-2xs">
            <button
              type="button"
              onClick={() => setZoomLevel((prev) => Math.max(70, prev - 10))}
              disabled={zoomLevel <= 70}
              className="p-1.5 rounded-lg text-[#6f5a4c] hover:text-[#2b1b12] hover:bg-[#f8f3ec] disabled:opacity-30 cursor-pointer transition-colors"
              title="Zoom Out"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoomLevel(100)}
              className="px-2 text-[11px] font-mono font-bold text-[#2b1b12] hover:text-[#8c6b2d] cursor-pointer"
              title="Reset Zoom to 100%"
            >
              {zoomLevel}%
            </button>
            <button
              type="button"
              onClick={() => setZoomLevel((prev) => Math.min(130, prev + 10))}
              disabled={zoomLevel >= 130}
              className="p-1.5 rounded-lg text-[#6f5a4c] hover:text-[#2b1b12] hover:bg-[#f8f3ec] disabled:opacity-30 cursor-pointer transition-colors"
              title="Zoom In"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleDownloadPdf}
            className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl bg-[#2b1b12] text-white hover:bg-[#3d271a] text-xs font-bold transition-all cursor-pointer shadow-xs"
          >
            <Printer className="w-3.5 h-3.5 text-[#c5a059]" />
            <span>Print PDF</span>
          </button>
        </div>
      </div>

      {/* 4. THE LIVE PRINTABLE EXECUTIVE REPORT CANVAS (What renders in PDF & Viewport) */}
      <div className="w-full overflow-x-auto pb-4 transition-all flex flex-col items-center gap-3">
        {/* Past Report Inspection Notification Banner */}
        {selectedReport && activeMetrics && (
          <div className="max-w-5xl w-full bg-amber-50/95 border border-amber-300 text-amber-900 px-4 py-2.5 rounded-2xl text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 no-print shadow-2xs">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-amber-700 shrink-0" />
              <span>
                Viewing saved report ({selectedReport.date}) of the audit from <strong>{activeMetrics.auditDate}</strong> (Score: <strong>{activeMetrics.seoScore}%</strong> • Grade <strong>{activeMetrics.grade}</strong>)
              </span>
            </div>
            <button
              type="button"
              onClick={() => setSelectedReportId('live')}
              className="text-amber-800 hover:text-amber-950 font-bold underline cursor-pointer shrink-0 text-left sm:text-right"
            >
              Switch to Latest Audit →
            </button>
          </div>
        )}

        {!activeMetrics && (
          <div className="max-w-5xl w-full bg-white border border-dashed border-[#e4d6c6] rounded-3xl p-8 sm:p-12 text-center space-y-3">
            <FileText className="w-8 h-8 text-[#c5a059] mx-auto" />
            <h3 className="font-editorial text-lg font-bold text-[#2b1b12]">No audit data yet</h3>
            <p className="text-xs sm:text-sm text-[#6f5a4c] max-w-md mx-auto leading-relaxed">
              Reports are built from a real crawl of {cleanDomain || 'your site'}. Run an SEO audit to see this report.
            </p>
            {onNavigateToTab && (
              <button
                type="button"
                onClick={() => onNavigateToTab('audit')}
                className="px-4 py-2.5 rounded-xl bg-[#2b1b12] text-white hover:bg-[#3d271a] text-xs font-bold cursor-pointer"
              >
                Run SEO Audit
              </button>
            )}
          </div>
        )}

        {activeMetrics && (
        <div
          id="printable-executive-report"
          style={{
            transform: zoomLevel !== 100 ? `scale(${zoomLevel / 100})` : undefined,
            transformOrigin: 'top center'
          }}
          className="bg-white border border-[#e4d6c6] rounded-2xl sm:rounded-3xl p-3.5 sm:p-8 md:p-10 shadow-card max-w-5xl w-full mx-auto space-y-6 sm:space-y-8 text-[#2b1b12] transition-transform duration-200"
        >
        {/* REPORT COVER & HEADER */}
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b-2 border-[#2b1b12] pb-5 sm:pb-6">
          <div className="space-y-2">
            {displayLogo ? (
              /* Universal Logo Display for Any Website: Displays the official brand logo/wordmark without duplicate text */
              <div className="space-y-1.5">
                {displayWordmark ? (
                  <div className="flex items-center gap-2 max-h-12 sm:max-h-14">
                    <img
                      src={displayLogo}
                      alt={`${brandName} Mark`}
                      className="max-h-10 sm:max-h-12 w-auto object-contain filter drop-shadow-xs shrink-0"
                      onError={() => setLogoFailed(true)}
                    />
                    <img
                      src={displayWordmark}
                      alt={`${brandName} Wordmark`}
                      className="max-h-8 sm:max-h-9 w-auto object-contain filter drop-shadow-xs shrink-0"
                    />
                  </div>
                ) : (
                  <img
                    src={displayLogo}
                    alt={brandName}
                    className="max-h-10 sm:max-h-12 max-w-[200px] sm:max-w-[260px] w-auto object-contain filter drop-shadow-xs"
                    onError={() => setLogoFailed(true)}
                  />
                )}
                <div className="flex items-center gap-1.5 text-[11px] sm:text-xs text-[#6f5a4c] font-mono">
                  <Globe className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#8c6b2d]" />
                  <span>https://{cleanDomain}</span>
                </div>
              </div>
            ) : (
              /* Universal Fallback when no image logo exists: Monogram Tile + Brand Name Heading */
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl bg-[#2b1b12] text-[#c5a059] flex items-center justify-center font-bold text-sm sm:text-base shrink-0">
                  {brandName.slice(0, 2).toUpperCase()}
                </div>
                <div>
                  <h2 className="font-editorial text-xl sm:text-2xl md:text-3xl font-black text-[#2b1b12] tracking-tight">
                    {brandName}
                  </h2>
                  <div className="flex items-center gap-1.5 text-[11px] sm:text-xs text-[#6f5a4c] font-mono">
                    <Globe className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#8c6b2d]" />
                    <span>https://{cleanDomain}</span>
                  </div>
                </div>
              </div>
            )}
            <p className="text-[11px] sm:text-xs text-[#6f5a4c] font-medium max-w-lg leading-relaxed pt-0.5 sm:pt-1">
              Executive Organic Growth, Search Engine Optimization &amp; AI Citation Verification Audit.
            </p>
          </div>

          <div className="flex flex-row sm:flex-col items-center sm:items-end justify-between sm:justify-start gap-2 bg-[#f8f3ec] p-3 sm:p-4 rounded-xl sm:rounded-2xl border border-[#e4d6c6] shrink-0">
            <div className="flex flex-col sm:items-end">
              <span className="text-[9px] sm:text-[10px] font-black uppercase tracking-wider text-[#8c6b2d]">
                Audited &amp; Verified By Rank Monk
              </span>
              <span className="text-[10px] sm:text-[11px] font-mono text-[#6f5a4c] hidden sm:block">
                Audit Date: {activeMetrics.auditDate}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xl sm:text-2xl md:text-3xl font-black font-editorial text-[#2b1b12]">
                {activeMetrics.seoScore} / 100
              </span>
              <span className={`px-2 sm:px-2.5 py-0.5 rounded-full text-white font-black text-[11px] sm:text-xs ${
                activeMetrics.seoScore >= 85 ? 'bg-emerald-600' : activeMetrics.seoScore >= 75 ? 'bg-amber-600' : 'bg-rose-600'
              }`}>
                Grade {activeMetrics.grade}
              </span>
            </div>
          </div>
        </div>

        {/* SECTION 1: WEBSITE HEALTH SCORECARD */}
        <div className="space-y-2.5 sm:space-y-3 break-inside-avoid">
          <div className="flex items-center justify-between">
            <h3 className="font-editorial text-base sm:text-lg font-bold text-[#2b1b12] flex items-center gap-1.5 sm:gap-2">
              <TrendingUp className="w-4 h-4 sm:w-5 sm:h-5 text-[#8c6b2d]" />
              <span>Website Health Scorecard</span>
            </h3>
            <span className="text-[10px] sm:text-xs text-[#8c6b2d] font-bold bg-[#f8f3ec] px-2 sm:px-2.5 py-0.5 rounded-full border border-[#e4d6c6] shrink-0">
              {selectedReport ? `Saved report (${activeMetrics.auditDate})` : `Latest crawl (${activeMetrics.auditDate})`}
            </span>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3">
            <div className="p-2.5 sm:p-4 rounded-xl sm:rounded-2xl bg-[#fbf8f3] border border-[#e4d6c6] space-y-1">
              <span className="text-[9.5px] sm:text-[10px] font-bold uppercase tracking-tight sm:tracking-wider text-[#6f5a4c] block truncate">
                Overall SEO Health
              </span>
              <div className="flex flex-wrap items-baseline gap-1 sm:gap-2">
                <span className="text-xl sm:text-2xl font-black text-[#2b1b12]">{activeMetrics.seoScore}%</span>
                <span className="text-[10px] sm:text-xs font-bold text-amber-700 whitespace-nowrap">Grade {activeMetrics.grade}</span>
              </div>
              <p className="text-[9.5px] sm:text-[10.5px] text-[#6f5a4c] leading-tight truncate sm:whitespace-normal">
                {activeMetrics.totalAudited} checks · {activeMetrics.pagesSnapshot.length} pages
              </p>
            </div>

            <div className="p-2.5 sm:p-4 rounded-xl sm:rounded-2xl bg-[#fbf8f3] border border-[#e4d6c6] space-y-1">
              <span className="text-[9.5px] sm:text-[10px] font-bold uppercase tracking-tight sm:tracking-wider text-[#6f5a4c] block truncate">
                Critical On-Page Issues
              </span>
              <div className="flex flex-wrap items-baseline gap-1 sm:gap-2">
                <span className="text-xl sm:text-2xl font-black text-rose-700">{activeMetrics.criticalCount}</span>
                <span className="text-[10px] sm:text-xs font-bold text-rose-700 whitespace-nowrap">Needs Action</span>
              </div>
              <p className="text-[9.5px] sm:text-[10.5px] text-[#6f5a4c] leading-tight truncate sm:whitespace-normal">
                {activeMetrics.duplicateTitleCount} duplicate title tags
              </p>
            </div>

            <div className="p-2.5 sm:p-4 rounded-xl sm:rounded-2xl bg-[#fbf8f3] border border-[#e4d6c6] space-y-1">
              <span className="text-[9.5px] sm:text-[10px] font-bold uppercase tracking-tight sm:tracking-wider text-[#6f5a4c] block truncate">
                On-Page Warnings
              </span>
              <div className="flex flex-wrap items-baseline gap-1 sm:gap-2">
                <span className="text-xl sm:text-2xl font-black text-amber-700">{activeMetrics.warningCount}</span>
                <span className="text-[10px] sm:text-xs font-bold text-amber-700 whitespace-nowrap">In Progress</span>
              </div>
              <p className="text-[9.5px] sm:text-[10.5px] text-[#6f5a4c] leading-tight truncate sm:whitespace-normal">
                {activeMetrics.missingMetaCount} missing meta tags
              </p>
            </div>

            <div className="p-2.5 sm:p-4 rounded-xl sm:rounded-2xl bg-[#fbf8f3] border border-[#e4d6c6] space-y-1">
              <span className="text-[9.5px] sm:text-[10px] font-bold uppercase tracking-tight sm:tracking-wider text-[#6f5a4c] block truncate">
                AEO Citation Score
              </span>
              <div className="flex flex-wrap items-baseline gap-1 sm:gap-2">
                <span className="text-xl sm:text-2xl font-black text-[#2b1b12]">{activeMetrics.aeoScore !== null ? `${activeMetrics.aeoScore}%` : 'Not run yet'}</span>
              </div>
              <p className="text-[9.5px] sm:text-[10.5px] text-[#6f5a4c] leading-tight truncate sm:whitespace-normal">
                {activeMetrics.aeoScore !== null ? 'AI Visibility Score from your latest AEO / GEO audit' : 'Run the AEO / GEO audit to see this score'}
              </p>
            </div>
          </div>
        </div>

        {/* SECTION 2: VISUAL PERFORMANCE GRAPHS & AUDIT DISTRIBUTION DIAGRAMS */}
        <div className="space-y-3 sm:space-y-4 break-inside-avoid">
          <div className="flex items-center justify-between">
            <h3 className="font-editorial text-base sm:text-lg font-bold text-[#2b1b12] flex items-center gap-1.5 sm:gap-2">
              <BarChart3 className="w-4 h-4 sm:w-5 sm:h-5 text-[#8c6b2d]" />
              <span>Visual Performance Graphs &amp; Audit Distribution</span>
            </h3>
            <span className="text-[10px] sm:text-xs text-[#8c6b2d] font-mono">
              Universal Single View
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-4">
            {/* Visual Gauges: Circular Radial Meters */}
            <div className="lg:col-span-7 bg-[#fbf8f3] border border-[#e4d6c6] rounded-2xl p-3.5 sm:p-5 flex flex-col justify-between gap-4">
              <div className="flex items-center justify-between border-b border-[#e4d6c6]/70 pb-2.5">
                <span className="text-xs font-bold text-[#2b1b12] uppercase tracking-wide">
                  Health &amp; Citation Meter Gauges
                </span>
                <span className="text-[10px] sm:text-xs text-[#6f5a4c] font-mono">
                  Scale: 0 - 100
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:gap-6 py-1">
                {/* Gauge 1: SEO Health */}
                <div className="flex flex-col items-center text-center space-y-2">
                  <div className="relative w-24 h-24 sm:w-28 sm:h-28 flex items-center justify-center">
                    <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
                      <circle
                        cx="50"
                        cy="50"
                        r="38"
                        stroke="#e4d6c6"
                        strokeWidth="8"
                        fill="none"
                      />
                      <circle
                        cx="50"
                        cy="50"
                        r="38"
                        stroke={activeMetrics.seoScore >= 85 ? '#0f8b7d' : '#d97706'}
                        strokeWidth="8"
                        fill="none"
                        strokeDasharray={238.76}
                        strokeDashoffset={238.76 - (238.76 * activeMetrics.seoScore) / 100}
                        strokeLinecap="round"
                        className="transition-all duration-1000 ease-out"
                      />
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                      <span className="text-xl sm:text-2xl font-black font-editorial text-[#2b1b12] leading-none">
                        {activeMetrics.seoScore}
                      </span>
                      <span className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-[#6f5a4c] mt-0.5">
                        / 100
                      </span>
                    </div>
                  </div>
                  <div>
                    <span className="font-bold text-xs text-[#2b1b12] block">SEO Health Score</span>
                    <span className="text-[10px] sm:text-[11px] text-[#6f5a4c]">
                      {activeMetrics.seoScore >= 90 ? 'Excellent' : activeMetrics.seoScore >= 75 ? 'Good' : activeMetrics.seoScore >= 50 ? 'Fair' : 'Needs work'}
                    </span>
                  </div>
                </div>

                {/* Gauge 2: AEO Citation Readiness */}
                <div className="flex flex-col items-center text-center space-y-2">
                  <div className="relative w-24 h-24 sm:w-28 sm:h-28 flex items-center justify-center">
                    <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
                      <circle
                        cx="50"
                        cy="50"
                        r="38"
                        stroke="#e4d6c6"
                        strokeWidth="8"
                        fill="none"
                      />
                      <circle
                        cx="50"
                        cy="50"
                        r="38"
                        stroke="#14b8a6"
                        strokeWidth="8"
                        fill="none"
                        strokeDasharray={238.76}
                        strokeDashoffset={238.76 - (238.76 * (activeMetrics.aeoScore ?? 0)) / 100}
                        strokeLinecap="round"
                        className="transition-all duration-1000 ease-out"
                      />
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                      <span className="text-xl sm:text-2xl font-black font-editorial text-[#2b1b12] leading-none">
                        {activeMetrics.aeoScore ?? '—'}
                      </span>
                      <span className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-[#6f5a4c] mt-0.5">
                        / 100
                      </span>
                    </div>
                  </div>
                  <div>
                    <span className="font-bold text-xs text-[#2b1b12] block">AEO Citation Index</span>
                    <span className="text-[10px] sm:text-[11px] text-[#6f5a4c]">
                      {activeMetrics.aeoScore === null ? 'Not run yet' : activeMetrics.aeoScore >= 85 ? 'Strong' : activeMetrics.aeoScore >= 70 ? 'Fair' : 'Needs work'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Stacked Proportional Distribution Bar */}
              <div className="space-y-2 pt-2 border-t border-[#e4d6c6]/70">
                <div className="flex items-center justify-between text-[10px] sm:text-xs">
                  <span className="font-bold text-[#2b1b12]">Audit Check Proportions ({activeMetrics.totalAudited} Checks)</span>
                  <span className="font-mono text-[#6f5a4c]">
                    {activeMetrics.totalAudited > 0 ? Math.round((activeMetrics.passedCount / activeMetrics.totalAudited) * 100) : 0}% Passing
                  </span>
                </div>

                {/* The Multi-Segment Bar */}
                <div className="h-3.5 sm:h-4 w-full rounded-full bg-slate-100 overflow-hidden flex border border-[#e4d6c6]">
                  <div
                    style={{ width: `${activeMetrics.totalAudited > 0 ? (activeMetrics.criticalCount / activeMetrics.totalAudited) * 100 : 0}%` }}
                    className="bg-rose-500 h-full"
                    title={`Critical: ${activeMetrics.criticalCount}`}
                  />
                  <div
                    style={{ width: `${activeMetrics.totalAudited > 0 ? (activeMetrics.warningCount / activeMetrics.totalAudited) * 100 : 0}%` }}
                    className="bg-amber-400 h-full"
                    title={`Warnings: ${activeMetrics.warningCount}`}
                  />
                  <div
                    style={{ width: `${activeMetrics.totalAudited > 0 ? (activeMetrics.passedCount / activeMetrics.totalAudited) * 100 : 0}%` }}
                    className="bg-emerald-500 h-full"
                    title={`Passed: ${activeMetrics.passedCount}`}
                  />
                </div>

                {/* Legend */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[10px] sm:text-[10.5px]">
                  <span className="flex items-center gap-1.5 font-medium text-[#2b1b12]">
                    <span className="w-2 h-2 rounded-full bg-rose-500" />
                    <strong>{activeMetrics.criticalCount}</strong> Critical Issues
                  </span>
                  <span className="flex items-center gap-1.5 font-medium text-[#2b1b12]">
                    <span className="w-2 h-2 rounded-full bg-amber-400" />
                    <strong>{activeMetrics.warningCount}</strong> Warnings
                  </span>
                  <span className="flex items-center gap-1.5 font-medium text-[#2b1b12]">
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                    <strong>{activeMetrics.passedCount}</strong> Passed Checks
                  </span>
                </div>
              </div>
            </div>

            {/* Generative AI Engine Comparison Chart */}
            <div className="lg:col-span-5 bg-[#fbf8f3] border border-[#e4d6c6] rounded-2xl p-3.5 sm:p-5 flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between border-b border-[#e4d6c6]/70 pb-2.5">
                <span className="text-xs font-bold text-[#2b1b12] uppercase tracking-wide">
                  AI Engine Citations
                </span>
                <span className="text-[10px] sm:text-xs text-amber-800 font-bold bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">
                  Not in reports yet
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-[#6f5a4c] leading-relaxed py-2">
                Per-engine citation results (ChatGPT, Gemini, Perplexity, Claude) aren&apos;t included in reports yet. Run the AI visibility check in the AEO / GEO tab to see them.
              </p>
            </div>
          </div>
        </div>

        {/* SECTION 3: TECHNICAL SEO DIAGNOSTICS */}
        <div className="space-y-2.5 sm:space-y-3 break-inside-avoid">
          <div className="flex items-center justify-between">
            <h3 className="font-editorial text-base sm:text-lg font-bold text-[#2b1b12] flex items-center gap-1.5 sm:gap-2">
              <AlertTriangle className="w-4 h-4 sm:w-5 sm:h-5 text-amber-600" />
              <span>Technical SEO Diagnostics</span>
            </h3>
            <span className="text-[10px] sm:text-xs text-rose-800 font-bold bg-rose-50 px-2 sm:px-2.5 py-0.5 rounded-full border border-rose-200">
              {activeMetrics.criticalCount + activeMetrics.warningCount} Issues Detected
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 sm:gap-3 text-xs">
            {/* Issue 1: Missing Meta Descriptions */}
            <div className="p-2.5 sm:p-3.5 rounded-xl sm:rounded-2xl border border-amber-200 bg-amber-50/70 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-[#2b1b12] block text-[11.5px] sm:text-xs">
                    Meta Description Coverage: {activeMetrics.missingMetaCount} Missing
                  </span>
                  <span className="px-1.5 py-0.2 rounded bg-amber-200 text-amber-900 font-bold text-[9px]">
                    Medium Priority
                  </span>
                </div>
                <p className="text-[10.5px] sm:text-[11px] text-[#6f5a4c] mt-0.5 leading-relaxed">
                  Key landing pages lack custom meta summaries. Search bots fallback to raw body text, reducing CTR in organic SERPs.
                </p>
              </div>
            </div>

            {/* Issue 2: Duplicate Title Tags */}
            <div className="p-2.5 sm:p-3.5 rounded-xl sm:rounded-2xl border border-amber-200 bg-amber-50/70 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-[#2b1b12] block text-[11.5px] sm:text-xs">
                    Title Tag Uniqueness: {activeMetrics.duplicateTitleCount} Duplicates
                  </span>
                  <span className="px-1.5 py-0.2 rounded bg-amber-200 text-amber-900 font-bold text-[9px]">
                    Medium Priority
                  </span>
                </div>
                <p className="text-[10.5px] sm:text-[11px] text-[#6f5a4c] mt-0.5 leading-relaxed">
                  Multiple pages share matching &lt;title&gt; structures, leading to keyword cannibalization and diluted search ranking power.
                </p>
              </div>
            </div>

            {/* Issue 3: Missing Alt Text (only when the crawl measured it) */}
            {activeMetrics.missingAltCount !== null && (
            <div className="p-2.5 sm:p-3.5 rounded-xl sm:rounded-2xl border border-amber-200 bg-amber-50/70 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-[#2b1b12] block text-[11.5px] sm:text-xs">
                    Image Accessibility: {activeMetrics.missingAltCount} Missing Alt Attributes
                  </span>
                  <span className="px-1.5 py-0.2 rounded bg-amber-200 text-amber-900 font-bold text-[9px]">
                    Low Priority
                  </span>
                </div>
                <p className="text-[10.5px] sm:text-[11px] text-[#6f5a4c] mt-0.5 leading-relaxed">
                  Images without alt text miss Google Image indexing opportunities and reduce web accessibility compliance scores.
                </p>
              </div>
            </div>
            )}

            {/* Passed checks reported by the crawler */}
            {activeMetrics.passedChecks.length > 0 && (
            <div className="p-2.5 sm:p-3.5 rounded-xl sm:rounded-2xl border border-emerald-200 bg-emerald-50/60 flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-[#2b1b12] block text-[11.5px] sm:text-xs">
                    Passed Checks ({activeMetrics.passedChecks.length})
                  </span>
                </div>
                <ul className="text-[10.5px] sm:text-[11px] text-[#6f5a4c] mt-0.5 leading-relaxed list-disc pl-4">
                  {activeMetrics.passedChecks.map((t, i) => <li key={i}>{t}</li>)}
                </ul>
              </div>
            </div>
            )}
          </div>
        </div>

        {/* SECTION 4: LIVE CRAWL MATRIX (PAGE-BY-PAGE AUDIT TABLE) */}
        <div className="space-y-2.5 sm:space-y-3 break-inside-avoid">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
            <h3 className="font-editorial text-base sm:text-lg font-bold text-[#2b1b12] flex items-center gap-1.5 sm:gap-2">
              <Globe className="w-4 h-4 sm:w-5 sm:h-5 text-[#8c6b2d]" />
              <span>Crawl Matrix ({activeMetrics.pagesSnapshot.length} Pages Audited on {cleanDomain})</span>
            </h3>
            <span className="text-[10px] sm:text-xs font-mono text-[#6f5a4c]">
              Target: https://{cleanDomain}
            </span>
          </div>

          <div className="border border-[#e4d6c6] rounded-xl sm:rounded-2xl overflow-x-auto shadow-2xs">
            <table className="w-full text-left text-xs divide-y divide-[#e4d6c6]">
              <thead className="bg-[#f8f3ec] text-[#6f5a4c] font-bold text-[10px] sm:text-[11px] uppercase tracking-wider">
                <tr>
                  <th className="py-2.5 px-3">Page Route</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3">Title Tag</th>
                  <th className="py-2.5 px-3">Meta Description</th>
                  <th className="py-2.5 px-3">Schema</th>
                  <th className="py-2.5 px-3 text-right">GEO Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e4d6c6] bg-white text-[11px] sm:text-xs">
                {activeMetrics.pagesSnapshot.map((page, idx: number) => {
                  const hasMeta = Boolean(page.metaDesc && page.metaDesc.trim().length > 0);
                  const titleLen = (page.title || '').length;
                  const isTitleLong = titleLen > 65;
                  const isBroken = page.statusCode !== null && page.statusCode >= 400;

                  return (
                    <tr key={idx} className="hover:bg-[#fbf8f3] transition-colors">
                      <td className="py-2.5 px-3 font-mono text-[#2b1b12] font-semibold truncate max-w-[140px] sm:max-w-[200px]">
                        {page.url.replace(`https://${cleanDomain}`, '') || '/'}
                      </td>
                      <td className="py-2.5 px-3">
                        <span className={`px-2 py-0.5 rounded-md font-bold text-[10px] ${
                          isBroken ? 'bg-rose-100 text-rose-800' : 'bg-emerald-100 text-emerald-800'
                        }`}>
                          {page.statusCode ?? '—'} {isBroken ? 'Error' : 'OK'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        {isTitleLong ? (
                          <span className="text-amber-800 font-medium flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
                            <span>{titleLen} chars (Long)</span>
                          </span>
                        ) : (
                          <span className="text-emerald-800 font-medium flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                            <span>{titleLen} chars (OK)</span>
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        {hasMeta ? (
                          <span className="text-emerald-800 font-medium">✓ Present</span>
                        ) : (
                          <span className="text-rose-700 font-bold">❌ Missing</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[10.5px] text-[#6f5a4c]">
                        {page.schemaTypes && page.schemaTypes.length > 0 ? (
                          page.schemaTypes.join(', ')
                        ) : (
                          <span className="text-slate-400 italic">None</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-black font-editorial text-[#2b1b12]">
                        {page.geoScore !== null ? `${page.geoScore}%` : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* SECTION: COMPETITOR LANDSCAPE BENCHMARK */}
        {activeProj?.competitors && activeProj.competitors.length > 0 && (
          <div className="space-y-2.5 sm:space-y-3 break-inside-avoid">
            <div className="flex items-center justify-between">
              <h3 className="font-editorial text-base sm:text-lg font-bold text-[#2b1b12] flex items-center gap-1.5 sm:gap-2">
                <BarChart3 className="w-4 h-4 sm:w-5 sm:h-5 text-[#8c6b2d]" />
                <span>Competitor Landscape Benchmark ({activeProj.competitors.length} Monitored Competitors)</span>
              </h3>
              <span className="text-[10px] sm:text-xs font-mono text-[#6f5a4c]">
                Live Competitive Intelligence
              </span>
            </div>

            <div className="border border-[#e4d6c6] rounded-xl sm:rounded-2xl overflow-x-auto shadow-2xs">
              <table className="w-full text-left text-xs divide-y divide-[#e4d6c6]">
                <thead className="bg-[#f8f3ec] text-[#6f5a4c] font-bold text-[10px] sm:text-[11px] uppercase tracking-wider">
                  <tr>
                    <th className="py-2.5 px-3">Competitor</th>
                    <th className="py-2.5 px-3">Domain</th>
                    <th className="py-2.5 px-3">Positioning &amp; Key Focus</th>
                    <th className="py-2.5 px-3">Competitive Strength</th>
                    <th className="py-2.5 px-3 text-right">Est. Share</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e4d6c6] bg-white text-[11px] sm:text-xs">
                  {activeProj.competitors.map((comp: any, cIdx: number) => (
                    <tr key={cIdx} className="hover:bg-[#fbf8f3] transition-colors">
                      <td className="py-2.5 px-3 font-bold text-[#2b1b12]">
                        {comp.name}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-emerald-800">
                        {comp.domain}
                      </td>
                      <td className="py-2.5 px-3 text-[#6f5a4c] max-w-[240px]">
                        <ExpandableText text={comp.positioning || '—'} maxChars={35} />
                      </td>
                      <td className="py-2.5 px-3 text-[#2b1b12] max-w-[200px]">
                        <ExpandableText text={comp.strengths || 'Enterprise footprint'} maxChars={30} />
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-[#8c6b2d]">
                        {comp.share ? `${comp.share}%` : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* SECTION 5: PRIORITIZED ACTION PLAN */}
        <div className="space-y-2.5 sm:space-y-3 break-inside-avoid">
          <h3 className="font-editorial text-base sm:text-lg font-bold text-[#2b1b12] flex items-center gap-1.5 sm:gap-2">
            <Clock className="w-4 h-4 sm:w-5 sm:h-5 text-[#8c6b2d]" />
            <span>Prioritized Action Plan (Remediation Roadmap)</span>
          </h3>

          <div className="space-y-2 text-xs">
            {(() => {
              const actions = [
                activeMetrics.brokenCount > 0 && {
                  title: `Fix or redirect ${activeMetrics.brokenCount} broken page${activeMetrics.brokenCount > 1 ? 's' : ''}`,
                  desc: 'Pages returning 4xx/5xx errors waste crawl budget and break navigation. Repair them or add 301 redirects.'
                },
                activeMetrics.missingMetaCount > 0 && {
                  title: `Add meta descriptions to ${activeMetrics.missingMetaCount} page${activeMetrics.missingMetaCount > 1 ? 's' : ''}`,
                  desc: 'Write 150-160 character summaries so search engines show your message instead of random body text.'
                },
                (activeMetrics.duplicateTitleCount > 0 || activeMetrics.longTitleCount > 0) && {
                  title: `Fix title tags (${activeMetrics.duplicateTitleCount} duplicate, ${activeMetrics.longTitleCount} over 65 characters)`,
                  desc: 'Give each page a unique title and keep it short enough to display fully in search results.'
                },
                activeMetrics.missingAltCount !== null && activeMetrics.missingAltCount > 0 && {
                  title: `Add alt text to ${activeMetrics.missingAltCount} image${activeMetrics.missingAltCount > 1 ? 's' : ''}`,
                  desc: 'Descriptive alt text improves accessibility and image search visibility.'
                }
              ].filter(Boolean) as { title: string; desc: string }[];

              if (actions.length === 0) {
                return (
                  <div className="p-2.5 sm:p-3 bg-white border border-[#e4d6c6] rounded-xl text-[#6f5a4c]">
                    No outstanding actions from this audit.
                  </div>
                );
              }
              const colors = ['bg-rose-600 text-white', 'bg-amber-500 text-white', 'bg-[#c5a059] text-[#2b1b12]', 'bg-slate-500 text-white'];
              return actions.map((a, i) => (
                <div key={i} className="p-2.5 sm:p-3 bg-white border border-[#e4d6c6] rounded-xl flex items-start gap-2.5">
                  <span className={`w-4 h-4 sm:w-5 sm:h-5 rounded-full ${colors[i] || colors[3]} font-black text-[10px] sm:text-xs flex items-center justify-center shrink-0 mt-0.5`}>
                    {i + 1}
                  </span>
                  <div>
                    <span className="font-bold text-[#2b1b12] text-[11.5px] sm:text-xs">{a.title}</span>
                    <p className="text-[10.5px] sm:text-[11px] text-[#6f5a4c] mt-0.5 leading-relaxed">{a.desc}</p>
                  </div>
                </div>
              ));
            })()}
          </div>
        </div>

        {/* REPORT FOOTER SIGN-OFF */}
        <div className="border-t border-[#e4d6c6] pt-3.5 sm:pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-2 text-[10px] sm:text-[10.5px] text-[#6f5a4c] break-inside-avoid">
          <div>
            <span>Generated securely for <strong>{brandName}</strong> ({cleanDomain})</span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <span>Powered by <strong>Rank Monk Autonomous Growth Engine</strong></span>
            <span>•</span>
            <span>Confidential &amp; Proprietary</span>
          </div>
        </div>
      </div>
        )}
    </div>
  </div>
);
}

