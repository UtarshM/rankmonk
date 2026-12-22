'use client';

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { PlanTable } from '@/components/pricing/PlanTable';

interface PricingModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

export function PricingModal({ isOpen, onClose, onSuccess }: PricingModalProps) {
  const router = useRouter();
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  if (!isOpen || !mounted) return null;

  const handleSuccess = () => {
    onClose();
    if (onSuccess) onSuccess();
    else router.push('/dashboard');
  };

  const modalContent = (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 999999,
        backgroundColor: 'rgba(30, 18, 12, 0.75)',
        backdropFilter: 'blur(10px)',
        WebkitBackdropFilter: 'blur(10px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px',
        overflowY: 'auto'
      }}
    >
      <div
        style={{
          backgroundColor: '#fffcf7',
          border: '1px solid #e4d6c6',
          borderRadius: '24px',
          maxWidth: '1040px',
          width: '100%',
          maxHeight: '92vh',
          overflowY: 'auto',
          margin: 'auto',
          padding: '32px 28px',
          position: 'relative',
          boxShadow: '0 25px 60px -15px rgba(0, 0, 0, 0.45)',
          color: '#2b1b12'
        }}
      >
        {/* Dismiss Button */}
        <button
          onClick={onClose}
          style={{
            position: 'absolute',
            top: '16px',
            right: '16px',
            width: '34px',
            height: '34px',
            borderRadius: '50%',
            backgroundColor: '#f1e8dc',
            border: '1px solid #e4d6c6',
            color: '#2b1b12',
            fontWeight: 800,
            fontSize: '14px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            transition: 'background-color 0.2s ease',
            zIndex: 10
          }}
          aria-label="Close modal"
        >
          ✕
        </button>

        {/* Modal Header */}
        <div style={{ textAlign: 'center', marginBottom: '24px' }}>
          <div
            style={{
              width: '44px',
              height: '44px',
              backgroundColor: '#f1e8dc',
              border: '1px solid #d8c09e',
              borderRadius: '14px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 10px',
              color: '#c5a059',
              fontSize: '18px',
              fontWeight: 'bold'
            }}
          >
            ✦
          </div>
          <h2 style={{ fontFamily: 'var(--font-heading, serif)', fontSize: '1.75rem', fontWeight: 800, color: '#2b1b12', margin: '0 0 6px' }}>
            Subscribe to Access Rank Monk Console
          </h2>
          <p style={{ fontSize: '0.82rem', color: '#6f5a4c', maxWidth: '480px', margin: '0 auto 16px', lineHeight: 1.5 }}>
            Choose a plan to unlock humanized articles, SEO audits, and AI visibility tracking.
          </p>
        </div>

        <PlanTable onSuccess={handleSuccess} />
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
