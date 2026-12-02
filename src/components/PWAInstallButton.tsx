import React from 'react';
import { Download } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { canInstall, isInstalled, promptInstall } = usePWAInstall();

  if (!canInstall || isInstalled) return null;

  return (
    <button
      onClick={promptInstall}
      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl app-accent-btn font-bold text-xs cursor-pointer whitespace-nowrap shrink-0"
      title="Install aplikasi ke perangkat agar dapat dibuka cepat & offline"
    >
      <Download className="w-3.5 h-3.5" />
      <span className="hidden sm:inline">Install Offline App</span>
    </button>
  );
};
