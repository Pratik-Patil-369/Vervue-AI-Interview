import { ArrowRight } from 'lucide-react';
import type { Page } from '../types/interview';

export function AppHeader({ onNavigate }: { onNavigate: (page: Page) => void }) {
  return (
    <header className="topbar">
      <button className="brand" onClick={() => onNavigate('home')}>
        <img
          src="/vervue-logo.png"
          alt="Vervue"
          style={{
            height: 34,
            width: 'auto',
            borderRadius: 8,
            background: '#ffffff',
            padding: '3px 8px',
            objectFit: 'contain',
          }}
        />
      </button>
      <div className="top-actions">
        <span className="secure"><span /> Private interview workspace</span>
        <button className="text-btn" onClick={() => onNavigate('setup')}>New interview <ArrowRight size={15} /></button>
      </div>
    </header>
  );
}
