import React from 'react'
import { Link } from 'react-router-dom'
import { KronosLogo } from '@/assets/brand/KronosLogo'

export const PublicFooter: React.FC = () => {
  return (
    <footer className="bg-[#191923] text-[#F5F3FF] border-t border-[#2C2C3E] mt-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 grid grid-cols-1 md:grid-cols-12 gap-10">
        <div className="md:col-span-5 space-y-4">
          <KronosLogo symbolSize={32} showSubtitle inverted />
          <p className="text-sm text-[#B6B5CC] max-w-md leading-relaxed">
            Explainable multi-agent cybersecurity intelligence built to detect threats early, translate AI predictions into human terms, and guard IoT networks safely.
          </p>
          <div className="flex flex-wrap gap-2 pt-1 text-xs text-[#A1A0B8]">
            <span className="px-3 py-1 rounded-full bg-[#232332] border border-[#2C2C3E]">
              Two-Stage XGBoost
            </span>
            <span className="px-3 py-1 rounded-full bg-[#232332] border border-[#2C2C3E]">
              TreeSHAP Explainability
            </span>
            <span className="px-3 py-1 rounded-full bg-[#232332] border border-[#2C2C3E]">
              6 Coordinated Agents
            </span>
          </div>
        </div>

        <div className="md:col-span-2 space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[#A1A0B8]">
            Platform
          </h3>
          <ul className="space-y-2.5 text-sm text-[#D6D4EC]">
            <li><a href="#platform" className="hover:text-white transition-colors">Overview</a></li>
            <li><a href="#how-it-works" className="hover:text-white transition-colors">Architecture</a></li>
            <li><a href="#technology" className="hover:text-white transition-colors">XGBoost & SHAP</a></li>
            <li><a href="#research" className="hover:text-white transition-colors">CICIoT2023 Research</a></li>
          </ul>
        </div>

        <div className="md:col-span-2 space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[#A1A0B8]">
            Access
          </h3>
          <ul className="space-y-2.5 text-sm text-[#D6D4EC]">
            <li><Link to="/login" className="hover:text-white transition-colors">Sign In</Link></li>
            <li><Link to="/register" className="hover:text-white transition-colors">Create Account</Link></li>
            <li><Link to="/verify-otp" className="hover:text-white transition-colors">Verify Email</Link></li>
            <li><Link to="/forgot-password" className="hover:text-white transition-colors">Reset Password</Link></li>
          </ul>
        </div>

        <div className="md:col-span-3 space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[#A1A0B8]">
            Verified Design Principles
          </h3>
          <p className="text-xs text-[#A1A0B8] leading-relaxed">
            Built cleanly on verified CICIoT2023 evaluation metrics, deterministic TreeSHAP attributions, NIST SP 800-82 / MITRE ATT&amp;CK mappings, and reversible response controls.
          </p>
        </div>
      </div>

      <div className="border-t border-[#2C2C3E]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#A1A0B8]">
          <span>KRONOS PRISM — Intelligence beyond threats.</span>
          <span>Detect. Understand. Respond.</span>
        </div>
      </div>
    </footer>
  )
}
