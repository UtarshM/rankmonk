'use client';

import React, { useState } from 'react';
import {
  Share2,
  Clock,
  Sparkles,
  Image as ImageIcon,
  Send,
  CheckCircle2,
  AlertCircle,
  Trash2,
  ExternalLink,
  ChevronRight,
  Layers,
  RefreshCw,
  Plus,
  X,
  BookOpen
} from 'lucide-react';
import { UniversalZoomModal } from '@/components/ui/UniversalZoomModal';
const Instagram = ({ className = "w-5 h-5" }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect width="20" height="20" x="2" y="2" rx="5" ry="5"/>
    <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"/>
    <line x1="17.5" x2="17.51" y1="6.5" y2="6.5"/>
  </svg>
);

const Facebook = ({ className = "w-5 h-5" }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"/>
  </svg>
);

const Linkedin = ({ className = "w-5 h-5" }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z"/>
    <rect width="4" height="12" x="2" y="9"/>
    <circle cx="4" cy="4" r="2"/>
  </svg>
);

const Twitter = ({ className = "w-5 h-5" }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="currentColor">
    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
  </svg>
);

const META_BUSINESS_SUITE_URL = 'https://business.facebook.com/latest/composer';

interface SocialStudioProps {
  project: any;
  user: any;
  mediaAssets?: any[];
  /** Post handed over from Media Studio */
  initialDraft?: { text: string; imageUrl: string } | null;
  onNavigateToIntegrations?: () => void;
}

export function SocialStudio({ project, user, mediaAssets = [], initialDraft, onNavigateToIntegrations }: SocialStudioProps) {
  const [selectedPlatforms, setSelectedPlatforms] = useState<('instagram' | 'facebook' | 'linkedin' | 'twitter')[]>(['instagram']);
  const [postText, setPostText] = useState(initialDraft?.text || '');
  const [selectedMediaUrl, setSelectedMediaUrl] = useState(initialDraft?.imageUrl || '');
  const [previewPlatform, setPreviewPlatform] = useState<'instagram' | 'facebook' | 'linkedin' | 'twitter'>('instagram');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [mediaPickerOpen, setMediaPickerOpen] = useState(false);
  const [zoomImage, setZoomImage] = useState<string | null>(null);

  const brandName = project?.name || 'Your Brand';
  const domain = project?.domain || 'company.com';

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Copy the caption, then open Meta Business Suite to schedule or post it there
  const copyCaption = async () => {
    if (!postText.trim()) return false;
    try {
      await navigator.clipboard.writeText(postText);
      return true;
    } catch {
      return false;
    }
  };

  const handleCopyCaption = async () => {
    if (!postText.trim()) {
      showToast('Write a caption first.');
      return;
    }
    showToast((await copyCaption()) ? '✓ Caption copied.' : 'Could not copy. Select the text and copy it manually.');
  };

  const handleOpenMetaSuite = async () => {
    const copied = await copyCaption();
    window.open(META_BUSINESS_SUITE_URL, '_blank', 'noopener,noreferrer');
    showToast(copied ? '✓ Caption copied. Paste it in Meta Business Suite and pick a time.' : 'Meta Business Suite opened in a new tab.');
  };

  // Toggle platform selection in composer
  const togglePlatform = (p: 'instagram' | 'facebook' | 'linkedin' | 'twitter') => {
    if (selectedPlatforms.includes(p)) {
      if (selectedPlatforms.length > 1) {
        setSelectedPlatforms(selectedPlatforms.filter(item => item !== p));
      }
    } else {
      setSelectedPlatforms([...selectedPlatforms, p]);
    }
    setPreviewPlatform(p);
  };

  // AI Brand Voice caption: written by Claude on the server from this brand's profile
  const [isWritingCaption, setIsWritingCaption] = useState(false);
  const handleGenerateAiCaption = async () => {
    if (isWritingCaption) return;
    setIsWritingCaption(true);
    try {
      const res = await fetch('/api/ai/social-caption', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          platform: previewPlatform,
          brandName,
          domain,
          industry: project?.industry || project?.category || '',
          description: project?.brandPositioning || project?.summary || '',
          voiceTags: project?.voiceTags || [],
          topic: postText.trim()
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        showToast(data.error || 'Could not write a caption right now. Please try again.');
        return;
      }
      const tags = Array.isArray(data.hashtags) && data.hashtags.length ? `\n\n${data.hashtags.join(' ')}` : '';
      setPostText(`${data.caption}${tags}`);
      showToast('✨ Caption written in your brand voice. Edit it before posting.');
    } catch {
      showToast('Could not reach the AI writer. Check your connection and try again.');
    } finally {
      setIsWritingCaption(false);
    }
  };

  return (
    <div className="space-y-8 animate-fade-in max-w-6xl pb-16">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-[#2b1b12] text-[#fffcf7] px-4 py-3 rounded-2xl shadow-2xl border border-[#d8c09e] text-xs font-semibold flex items-center gap-2 animate-bounce">
          <Sparkles className="w-4 h-4 text-[#c5a059]" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Top Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="font-editorial text-3xl font-bold text-[#2b1b12]">Social Media Command Center</h1>
          <p className="text-xs text-[#6f5a4c]">Write posts for {brandName} here, then schedule them in Meta Business Suite</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleOpenMetaSuite}
            className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 text-white rounded-xl text-xs font-bold shadow-md transition-all cursor-pointer"
          >
            <Instagram className="w-3.5 h-3.5" />
            <span>Open Meta Business Suite</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* How it works */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[
          { n: '1', title: 'Write it here', text: 'Draft the caption, generate it in your brand voice, and attach an image from Media Studio.' },
          { n: '2', title: 'Copy & download', text: 'Copy the caption and download the image with one click.' },
          { n: '3', title: 'Schedule in Meta', text: 'Open Meta Business Suite, paste, add the image and pick a time for Instagram and Facebook.' },
        ].map(step => (
          <div key={step.n} className="bg-white border border-[#e4d6c6] rounded-2xl p-4 shadow-sm">
            <div className="w-7 h-7 rounded-full bg-[#2b1b12] text-[#fffcf7] text-xs font-bold flex items-center justify-center mb-2">{step.n}</div>
            <h4 className="text-xs font-bold text-[#2b1b12]">{step.title}</h4>
            <p className="text-[11px] text-[#6f5a4c] mt-1 leading-relaxed">{step.text}</p>
          </div>
        ))}
      </div>

      {/* 2. MAIN COMPOSER & LIVE REALISTIC PREVIEW (2-Column Layout) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column: Composer (7 cols) */}
        <div className="lg:col-span-7 bg-white border border-[#e4d6c6] rounded-3xl p-6 shadow-sm space-y-5">
          <div className="flex flex-wrap justify-between items-center gap-3 pb-4 border-b border-slate-100">
            <h3 className="font-bold text-sm text-[#2b1b12] flex items-center gap-2 whitespace-nowrap">
              <Share2 className="w-4 h-4 text-[#c5a059]" />
              Create Post
            </h3>

            {/* Target Channel Selector Pills */}
            <div className="flex flex-wrap gap-1.5 bg-[#f8f3ec] p-1 rounded-xl">
              {[
                { id: 'instagram' as const, label: 'Instagram', icon: Instagram },
                { id: 'facebook' as const, label: 'Facebook', icon: Facebook },
                { id: 'linkedin' as const, label: 'LinkedIn', icon: Linkedin },
                { id: 'twitter' as const, label: 'X', icon: Twitter },
              ].map(item => {
                const isSelected = selectedPlatforms.includes(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => togglePlatform(item.id)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[#2b1b12] text-[#fffcf7] shadow-sm'
                        : 'text-[#6f5a4c] hover:bg-[#f1e8dc]'
                    }`}
                  >
                    <item.icon className="w-3.5 h-3.5" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Caption Textarea */}
          <div className="space-y-2">
            <div className="flex justify-between items-center">
              <label className="text-[11px] font-bold text-[#6f5a4c] uppercase tracking-wider">
                Post Caption & Hashtags
              </label>
              <button
                type="button"
                onClick={handleGenerateAiCaption}
                disabled={isWritingCaption}
                className="flex items-center gap-1.5 text-xs font-bold text-purple-700 disabled:opacity-60 disabled:cursor-wait bg-purple-50 hover:bg-purple-100 px-3 py-1 rounded-lg border border-purple-200 transition-colors cursor-pointer"
              >
                <Sparkles className="w-3 h-3 text-purple-600" />
                <span>{isWritingCaption ? 'Writing…' : '✨ AI Brand Voice'}</span>
              </button>
            </div>

            <textarea
              rows={6}
              value={postText}
              onChange={(e) => setPostText(e.target.value)}
              placeholder={`Write your post or click "✨ AI Brand Voice". Rank Monk will format and optimize for ${selectedPlatforms.join(', ')}...`}
              className="w-full p-4 bg-[#f8f3ec] border border-[#e4d6c6] rounded-2xl text-xs text-[#2b1b12] focus:outline-none focus:border-[#c5a059] leading-relaxed resize-none"
            />

            <div className="flex justify-between text-[11px] text-[#6f5a4c] px-1 font-semibold">
              <span>{postText.length} characters</span>
              <span>
                {selectedPlatforms.includes('twitter') && `${280 - postText.length} chars left for X`}
              </span>
            </div>
          </div>

          {/* Media Attachment Selector */}
          <div className="space-y-2">
            <label className="text-[11px] font-bold text-[#6f5a4c] uppercase tracking-wider block">
              Media Attachment (Required for Instagram)
            </label>

            {selectedMediaUrl ? (
              <div className="relative rounded-2xl overflow-hidden border border-[#e4d6c6] bg-[#f8f3ec] p-2 flex items-center justify-between">
                <div
                  onClick={() => setZoomImage(selectedMediaUrl)}
                  className="flex items-center gap-3 cursor-zoom-in group"
                  title="Click to Zoom In & Inspect Full HD"
                >
                  <img
                    src={selectedMediaUrl}
                    alt="Attached"
                    className="w-14 h-14 rounded-xl object-cover border border-[#e4d6c6] group-hover:scale-105 transition-transform"
                  />
                  <div className="text-xs">
                    <span className="font-bold text-[#2b1b12] block">Visual Attached 🔍</span>
                    <span className="text-[10px] text-[#6f5a4c] truncate max-w-xs block">Click to inspect Full HD</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedMediaUrl('')}
                  className="p-2 hover:bg-[#e4d6c6] rounded-lg text-slate-500 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setMediaPickerOpen(true)}
                  className="p-3 border border-dashed border-[#c5a059] bg-[#f8f3ec]/60 hover:bg-[#f1e8dc] rounded-2xl flex items-center justify-center gap-2 text-xs font-bold text-[#2b1b12] transition-colors cursor-pointer"
                >
                  <ImageIcon className="w-4 h-4 text-[#c5a059]" />
                  <span>Choose from Media Studio</span>
                </button>

                <label className="p-3 border border-dashed border-[#e4d6c6] hover:bg-[#f8f3ec] rounded-2xl flex items-center justify-center gap-2 text-xs font-bold text-[#6f5a4c] transition-colors cursor-pointer">
                  <Plus className="w-4 h-4" />
                  <span>Upload from Computer</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        const url = URL.createObjectURL(file);
                        setSelectedMediaUrl(url);
                      }
                    }}
                  />
                </label>
              </div>
            )}
          </div>

          {/* Action Footer: hand off to Meta Business Suite */}
          <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row justify-end items-center gap-2.5">
            <button
              type="button"
              onClick={handleCopyCaption}
              className="w-full sm:w-auto px-4 py-2.5 bg-[#f8f3ec] hover:bg-[#f1e8dc] border border-[#e4d6c6] text-[#2b1b12] rounded-xl text-xs font-bold transition-all cursor-pointer"
            >
              Copy caption
            </button>
            {selectedMediaUrl && (
              <a
                href={selectedMediaUrl}
                download
                target="_blank"
                rel="noopener noreferrer"
                className="w-full sm:w-auto text-center px-4 py-2.5 bg-[#f8f3ec] hover:bg-[#f1e8dc] border border-[#e4d6c6] text-[#2b1b12] rounded-xl text-xs font-bold transition-all"
              >
                Download image
              </a>
            )}
            <button
              type="button"
              onClick={handleOpenMetaSuite}
              className="w-full sm:w-auto px-6 py-2.5 bg-[#2b1b12] hover:bg-[#3b2519] text-[#fffcf7] rounded-xl text-xs font-bold shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Schedule in Meta Business Suite</span>
            </button>
          </div>
        </div>

        {/* Right Column: Realistic Live Smartphone Preview (5 cols) */}
        <div className="lg:col-span-5 space-y-3">
          <div className="flex items-center justify-between px-1">
            <span className="text-[11px] font-bold text-[#6f5a4c] uppercase tracking-wider">
              Live Feed Preview ({previewPlatform})
            </span>
            <div className="flex gap-1">
              {(['instagram', 'facebook', 'linkedin', 'twitter'] as const).map(p => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPreviewPlatform(p)}
                  className={`p-1.5 rounded-lg text-xs transition-colors cursor-pointer ${
                    previewPlatform === p ? 'bg-[#2b1b12] text-white' : 'text-slate-400 hover:bg-[#f1e8dc]'
                  }`}
                  title={`Preview ${p}`}
                >
                  {p === 'instagram' && <Instagram className="w-3.5 h-3.5" />}
                  {p === 'facebook' && <Facebook className="w-3.5 h-3.5" />}
                  {p === 'linkedin' && <Linkedin className="w-3.5 h-3.5" />}
                  {p === 'twitter' && <Twitter className="w-3.5 h-3.5" />}
                </button>
              ))}
            </div>
          </div>

          {/* Instagram Realistic Post Card */}
          {previewPlatform === 'instagram' && (
            <div className="bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-md max-w-sm mx-auto font-sans">
              {/* Instagram Header */}
              <div className="p-3 flex items-center justify-between border-b border-slate-50">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-yellow-400 via-pink-500 to-purple-600 p-0.5">
                    <img
                      src={project?.faviconUrl || `https://www.google.com/s2/favicons?domain=${domain}&sz=128`}
                      alt="Brand"
                      className="w-full h-full rounded-full bg-white object-contain"
                    />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-900 leading-tight">
                      {brandName.toLowerCase().replace(/\s+/g, '_')}
                    </div>
                    <div className="text-[9px] text-slate-500">Just now</div>
                  </div>
                </div>
                <span className="text-slate-400 font-bold">•••</span>
              </div>

              {/* Instagram Image */}
              <div
                onClick={() => selectedMediaUrl && setZoomImage(selectedMediaUrl)}
                className={`aspect-square bg-slate-950 flex items-center justify-center overflow-hidden ${
                  selectedMediaUrl ? 'cursor-zoom-in group relative' : ''
                }`}
                title={selectedMediaUrl ? "Click to Zoom In & Inspect Full HD" : undefined}
              >
                {selectedMediaUrl ? (
                  <>
                    <img src={selectedMediaUrl} alt="Post" className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform" />
                    <div className="absolute bottom-2 right-2 px-2 py-0.5 rounded-md bg-black/70 text-white text-[10px] opacity-0 group-hover:opacity-100 transition-opacity">
                      🔍 Zoom
                    </div>
                  </>
                ) : (
                  <div className="text-center p-6 text-slate-400 space-y-2">
                    <ImageIcon className="w-10 h-10 mx-auto text-slate-600" />
                    <p className="text-xs">Attach an image to preview on Instagram</p>
                  </div>
                )}
              </div>

              {/* Instagram Actions */}
              <div className="p-3 space-y-2 text-xs">
                <div className="flex items-center justify-between text-slate-700">
                  <div className="flex items-center gap-3 text-lg">
                    <span>❤️</span>
                    <span>💬</span>
                    <span>↗️</span>
                  </div>
                  <span>🔖</span>
                </div>
                <div className="font-bold text-slate-900 text-[11px]">Preview</div>
                <div className="text-slate-800 text-xs leading-relaxed whitespace-pre-wrap">
                  <strong className="text-slate-900 mr-1.5">
                    {brandName.toLowerCase().replace(/\s+/g, '_')}
                  </strong>
                  {postText || 'Your compelling marketing caption and brand hashtags will appear here...'}
                </div>
              </div>
            </div>
          )}

          {/* LinkedIn Realistic Post Card */}
          {previewPlatform === 'linkedin' && (
            <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm max-w-sm mx-auto space-y-3 font-sans">
              <div className="flex items-center gap-2.5">
                <img
                  src={project?.faviconUrl || `https://www.google.com/s2/favicons?domain=${domain}&sz=128`}
                  alt="Brand"
                  className="w-10 h-10 rounded-lg object-contain border border-slate-200"
                />
                <div>
                  <div className="text-xs font-bold text-slate-900">{brandName}</div>
                  <div className="text-[10px] text-slate-500">{project?.industry || 'Technology'} • Just now 🌐</div>
                </div>
              </div>
              <div className="text-xs text-slate-800 whitespace-pre-wrap leading-relaxed">
                {postText || 'Your executive LinkedIn post and industry insight will display here...'}
              </div>
              {selectedMediaUrl && (
                <div
                  onClick={() => setZoomImage(selectedMediaUrl)}
                  className="rounded-xl overflow-hidden border border-slate-200 cursor-zoom-in group relative"
                  title="Click to Zoom In & Inspect Full HD"
                >
                  <img src={selectedMediaUrl} alt="Visual" className="w-full h-48 object-cover group-hover:scale-[1.02] transition-transform" />
                  <div className="absolute bottom-2 right-2 px-2 py-0.5 rounded-md bg-black/70 text-white text-[10px] opacity-0 group-hover:opacity-100 transition-opacity">
                    🔍 Zoom
                  </div>
                </div>
              )}
            </div>
          )}

          {/* X / Twitter Realistic Card */}
          {previewPlatform === 'twitter' && (
            <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm max-w-sm mx-auto space-y-2.5 font-sans">
              <div className="flex items-center gap-2.5">
                <img
                  src={project?.faviconUrl || `https://www.google.com/s2/favicons?domain=${domain}&sz=128`}
                  alt="Brand"
                  className="w-9 h-9 rounded-full object-contain border border-slate-200"
                />
                <div>
                  <div className="text-xs font-bold text-slate-900 flex items-center gap-1">
                    <span>{brandName}</span>
                    <span className="text-[10px] text-blue-500">✓</span>
                  </div>
                  <div className="text-[10px] text-slate-500">@{brandName.toLowerCase().replace(/\s+/g, '')}</div>
                </div>
              </div>
              <div className="text-xs text-slate-900 whitespace-pre-wrap leading-relaxed">
                {postText || 'Your high-velocity X post will display here...'}
              </div>
              {selectedMediaUrl && (
                <div
                  onClick={() => setZoomImage(selectedMediaUrl)}
                  className="rounded-2xl overflow-hidden border border-slate-200 cursor-zoom-in group relative"
                  title="Click to Zoom In & Inspect Full HD"
                >
                  <img src={selectedMediaUrl} alt="Media" className="w-full h-44 object-cover group-hover:scale-[1.02] transition-transform" />
                  <div className="absolute bottom-2 right-2 px-2 py-0.5 rounded-md bg-black/70 text-white text-[10px] opacity-0 group-hover:opacity-100 transition-opacity">
                    🔍 Zoom
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Facebook Post Card */}
          {previewPlatform === 'facebook' && (
            <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm max-w-sm mx-auto space-y-2.5 font-sans">
              <div className="flex items-center gap-2.5">
                <img
                  src={project?.faviconUrl || `https://www.google.com/s2/favicons?domain=${domain}&sz=128`}
                  alt="Brand"
                  className="w-10 h-10 rounded-full object-contain border border-slate-200"
                />
                <div>
                  <div className="text-xs font-bold text-slate-900">{brandName}</div>
                  <div className="text-[10px] text-slate-500">Just now • 🌐</div>
                </div>
              </div>
              <div className="text-xs text-slate-800 whitespace-pre-wrap leading-relaxed">
                {postText || 'Your Facebook Page update will appear here...'}
              </div>
              {selectedMediaUrl && (
                <div
                  onClick={() => setZoomImage(selectedMediaUrl)}
                  className="rounded-xl overflow-hidden border border-slate-200 cursor-zoom-in group relative"
                  title="Click to Zoom In & Inspect Full HD"
                >
                  <img src={selectedMediaUrl} alt="Visual" className="w-full h-48 object-cover group-hover:scale-[1.02] transition-transform" />
                  <div className="absolute bottom-2 right-2 px-2 py-0.5 rounded-md bg-black/70 text-white text-[10px] opacity-0 group-hover:opacity-100 transition-opacity">
                    🔍 Zoom
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Media Studio Picker Modal */}
      {mediaPickerOpen && (
        <div className="fixed inset-0 z-50 bg-[#2b1b12]/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-[#e4d6c6] rounded-3xl max-w-xl w-full p-6 shadow-2xl space-y-4 animate-scale-in">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <h3 className="font-editorial text-lg font-bold text-[#2b1b12]">Select Generated Media</h3>
              <button onClick={() => setMediaPickerOpen(false)} className="text-xs font-bold text-slate-400 hover:text-slate-800">
                ✕ Close
              </button>
            </div>

            {mediaAssets.length === 0 ? (
              <div className="text-center py-8 text-xs text-[#6f5a4c]">
                No media assets generated yet. Visit <strong>Media Studio</strong> to create branded visual posts!
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-3 max-h-80 overflow-y-auto p-1">
                {mediaAssets.map(asset => (
                  <div
                    key={asset.id}
                    onClick={() => {
                      setSelectedMediaUrl(asset.url);
                      setMediaPickerOpen(false);
                      showToast('Visual attached to composer!');
                    }}
                    className="border border-[#e4d6c6] rounded-xl overflow-hidden hover:border-[#c5a059] cursor-pointer transition-all hover:scale-105"
                  >
                    <img src={asset.url} alt="Asset" className="w-full aspect-square object-cover" />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Universal Asset Inspection & HD Zoom Lightbox */}
      <UniversalZoomModal
        isOpen={Boolean(zoomImage)}
        onClose={() => setZoomImage(null)}
        imageUrl={zoomImage}
        title={`${brandName} Social Visual Preview`}
        subtitle="1080p High-Resolution Post Asset"
      />
    </div>
  );
}
