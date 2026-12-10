/* Ilustrasi SVG orisinal bergaya 3D sederhana (tanpa aset berhak cipta). */
type P = { className?: string };

export function IlusKardus({ className }: P) {
  const box = (x: number, y: number, w: number, h: number) => (
    <g>
      <rect x={x} y={y} width={w} height={h} rx="4" fill="#F2B451" stroke="#B9782A" strokeWidth="2.5" />
      <rect x={x} y={y} width={w} height={h * 0.22} rx="4" fill="#F8CB72" stroke="#B9782A" strokeWidth="2.5" />
      <rect x={x + w / 2 - 6} y={y} width="12" height={h * 0.45} fill="#E8D7B5" opacity=".9" />
    </g>
  );
  return (
    <svg viewBox="0 0 120 100" className={className} aria-hidden>
      <ellipse cx="60" cy="94" rx="50" ry="5" fill="#000" opacity=".08" />
      {box(14, 50, 46, 42)}
      {box(60, 50, 46, 42)}
      {box(37, 10, 46, 40)}
    </svg>
  );
}

export function IlusMasuk({ className }: P) {
  return (
    <svg viewBox="0 0 120 100" className={className} aria-hidden>
      <ellipse cx="60" cy="94" rx="46" ry="5" fill="#000" opacity=".08" />
      <path d="M20 44h80v44a4 4 0 0 1-4 4H24a4 4 0 0 1-4-4z" fill="#3DBB5A" stroke="#1F7A35" strokeWidth="2.5" />
      <path d="M20 44 8 30h40l12 14zM100 44l12-14H72L60 44z" fill="#5ED27A" stroke="#1F7A35" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M20 44h80" stroke="#1F7A35" strokeWidth="2.5" />
      <path d="M52 4h16v22h12L60 48 40 26h12z" fill="#2FA84D" stroke="#1F7A35" strokeWidth="2.5" strokeLinejoin="round" />
    </svg>
  );
}

export function IlusKeluar({ className }: P) {
  return (
    <svg viewBox="0 0 120 100" className={className} aria-hidden>
      <ellipse cx="60" cy="94" rx="46" ry="5" fill="#000" opacity=".08" />
      <path d="M18 50h84v38a4 4 0 0 1-4 4H22a4 4 0 0 1-4-4z" fill="#EFAE4E" stroke="#A86A1E" strokeWidth="2.5" />
      <path d="M18 50 8 38h38l14 12zM102 50l10-12H74L60 50z" fill="#F8C676" stroke="#A86A1E" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M60 4 82 28H70v30H50V28H38z" fill="#E5262B" stroke="#A3161A" strokeWidth="2.5" strokeLinejoin="round" />
    </svg>
  );
}

export function IlusLimit({ className }: P) {
  return (
    <svg viewBox="0 0 120 100" className={className} aria-hidden>
      <ellipse cx="60" cy="94" rx="46" ry="5" fill="#000" opacity=".08" />
      <path d="M60 6 112 88H8z" fill="#E5262B" stroke="#A3161A" strokeWidth="3" strokeLinejoin="round" />
      <path d="M60 18 100 82H20z" fill="#F23B3F" />
      <rect x="54" y="34" width="12" height="30" rx="6" fill="#fff" />
      <circle cx="60" cy="74" r="6" fill="#fff" />
    </svg>
  );
}

export function IlusGudang({ className }: P) {
  return (
    <svg viewBox="0 0 220 150" className={className} aria-hidden>
      <path d="M8 146c4-30 18-44 30-40s4 22 8 40z" fill="#3FB85C" />
      <path d="M196 146c-2-34 10-50 18-46s0 26-4 46z" fill="#3FB85C" />
      <path d="M40 58 110 20l70 38v88H40z" fill="#EEF2F8" stroke="#2C3A5A" strokeWidth="3" strokeLinejoin="round" />
      <path d="M32 62 110 18l78 44" fill="none" stroke="#3B4A6B" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="70" y="72" width="80" height="74" fill="#2E3D5E" />
      {[80, 92, 104, 116, 128].map((y) => (
        <path key={y} d={`M70 ${y}h80`} stroke="#43547A" strokeWidth="2" />
      ))}
      <rect x="160" y="80" width="14" height="14" rx="2" fill="#2E3D5E" />
      {[
        [56, 116, 34, 30],
        [92, 110, 40, 36],
        [132, 116, 34, 30],
        [104, 82, 30, 28],
      ].map(([x, y, w, h], i) => (
        <g key={i}>
          <rect x={x} y={y} width={w} height={h} rx="3" fill="#F2B451" stroke="#B9782A" strokeWidth="2" />
          <rect x={x + w / 2 - 4} y={y} width="8" height={h * 0.4} fill="#E8D7B5" />
        </g>
      ))}
      <path d="M0 146h220" stroke="#2C3A5A" strokeWidth="2" opacity=".2" />
    </svg>
  );
}

export function IlusKosong({ className }: P) {
  return (
    <svg viewBox="0 0 120 100" className={className} aria-hidden>
      <ellipse cx="60" cy="92" rx="44" ry="5" fill="#000" opacity=".07" />
      <path d="M22 46h76v40a4 4 0 0 1-4 4H26a4 4 0 0 1-4-4z" fill="#D6E6FF" stroke="#7AA4E8" strokeWidth="2.5" />
      <path d="M22 46 12 30h40l8 16zM98 46l10-16H68l-8 16z" fill="#EAF2FF" stroke="#7AA4E8" strokeWidth="2.5" strokeLinejoin="round" />
      <circle cx="48" cy="66" r="3" fill="#7AA4E8" />
      <circle cx="72" cy="66" r="3" fill="#7AA4E8" />
      <path d="M50 78q10-6 20 0" fill="none" stroke="#7AA4E8" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}
