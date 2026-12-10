import { useEffect, useState } from 'react';

type PromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };

let simpanan: PromptEvent | null = null;
const pendengar = new Set<() => void>();
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // tampilkan lewat tombol kita sendiri
    simpanan = e as PromptEvent;
    pendengar.forEach((f) => f());
  });
  window.addEventListener('appinstalled', () => {
    simpanan = null;
    pendengar.forEach((f) => f());
  });
}

export const sudahTerinstal = () =>
  window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

export const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent);

/** Status & aksi tombol "Instal Aplikasi". */
export function useInstal() {
  const [, setN] = useState(0);
  useEffect(() => {
    const f = () => setN((n) => n + 1);
    pendengar.add(f);
    return () => void pendengar.delete(f);
  }, []);
  return {
    terinstal: sudahTerinstal(),
    bisaPrompt: !!simpanan,
    instal: async () => {
      if (!simpanan) return false;
      await simpanan.prompt();
      const { outcome } = await simpanan.userChoice;
      simpanan = null;
      return outcome === 'accepted';
    },
  };
}
