/**
 * Austauschbare Hintergrundbilder.
 * Eigene Fotos einfach unter public/images/ mit den folgenden Dateinamen ablegen.
 * Fehlt ein Foto, bleibt die gezeichnete Alpen-Silhouette sichtbar.
 */
export type BackgroundName = 'login' | 'dashboard' | 'kalender' | 'verwaltung';

export const BACKGROUND_FILES: Record<BackgroundName, string> = {
  login: 'images/login-hintergrund.jpg',
  dashboard: 'images/dashboard-hintergrund.jpg',
  kalender: 'images/kalender-hintergrund.jpg',
  verwaltung: 'images/verwaltung-hintergrund.jpg',
};

function Silhouette() {
  return (
    <svg className="absolute inset-x-0 bottom-0 h-[65%] w-full" viewBox="0 0 1600 600" preserveAspectRatio="xMidYMax slice" aria-hidden>
      <defs>
        <linearGradient id="m1" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2a5687" />
          <stop offset="1" stopColor="#12305a" />
        </linearGradient>
        <linearGradient id="m2" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1a3d68" />
          <stop offset="1" stopColor="#0b1f3a" />
        </linearGradient>
        <linearGradient id="m3" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0f2848" />
          <stop offset="1" stopColor="#060f1e" />
        </linearGradient>
      </defs>
      {/* Hintere Kette (Parsenn / Weissfluh) */}
      <path d="M0 330 L120 260 L210 300 L330 190 L420 250 L520 160 L610 230 L700 200 L820 120 L930 220 L1040 170 L1160 240 L1270 150 L1380 230 L1480 190 L1600 250 L1600 600 L0 600 Z" fill="url(#m1)" opacity="0.75" />
      {/* Mittlere Kette (Jakobshorn) */}
      <path d="M0 420 L140 330 L240 380 L360 280 L470 360 L600 300 L720 370 L860 290 L980 360 L1100 280 L1230 350 L1360 300 L1480 360 L1600 320 L1600 600 L0 600 Z" fill="url(#m2)" />
      {/* Wald / Vordergrund */}
      <path d="M0 520 L80 480 L180 500 L300 460 L420 500 L560 470 L700 505 L840 475 L980 500 L1120 465 L1260 500 L1400 470 L1600 500 L1600 600 L0 600 Z" fill="url(#m3)" />
    </svg>
  );
}

export function Background({ name, intensity = 'normal' }: { name: BackgroundName; intensity?: 'light' | 'normal' | 'strong' }) {
  const url = `${import.meta.env.BASE_URL}${BACKGROUND_FILES[name]}`;
  const overlay = {
    light: 'linear-gradient(180deg, rgba(6,15,30,0.25) 0%, rgba(6,15,30,0.35) 45%, rgba(6,15,30,0.75) 100%)',
    normal: 'linear-gradient(180deg, rgba(6,15,30,0.45) 0%, rgba(11,31,58,0.55) 50%, rgba(6,15,30,0.85) 100%)',
    strong: 'linear-gradient(180deg, rgba(6,15,30,0.65) 0%, rgba(11,31,58,0.75) 50%, rgba(6,15,30,0.92) 100%)',
  }[intensity];
  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden>
      {/* Himmel + Ersatz-Silhouette */}
      <div className="absolute inset-0" style={{ background: 'radial-gradient(120% 80% at 70% 0%, #3f79b8 0%, #1e4e8c 35%, #0b1f3a 75%)' }} />
      <div className="absolute inset-0 opacity-60" style={{ background: 'radial-gradient(40% 30% at 80% 18%, rgba(232,243,252,0.35), transparent 70%)' }} />
      <Silhouette />
      {/* Eigenes Foto (falls vorhanden) – deckt die Silhouette ab */}
      <div
        className="absolute inset-0 scale-105 bg-cover bg-center transition-opacity duration-700"
        style={{ backgroundImage: `url("${url}")` }}
      />
      <div className="absolute inset-0" style={{ background: overlay }} />
    </div>
  );
}
