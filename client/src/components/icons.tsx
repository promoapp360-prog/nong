// Icone semplici in linea (nessuna libreria esterna).
const base = { width: 24, height: 24, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;
export const BagIcon = (p: { className?: string }) => (
  <svg {...base} className={p.className}><path d="M5 8h14l-1 12H6L5 8Z" /><path d="M9 8V6a3 3 0 0 1 6 0v2" /></svg>
);
export const ScooterIcon = (p: { className?: string }) => (
  <svg {...base} className={p.className}><circle cx="6" cy="17" r="2.5" /><circle cx="18" cy="17" r="2.5" /><path d="M8.5 17H14l2-7h-3" /><path d="M16 10l1.2 4.5" /><path d="M6 14l-1-4H3" /></svg>
);
export const TableIcon = (p: { className?: string }) => (
  <svg {...base} className={p.className}><path d="M4 9h16" /><path d="M6 9v10M18 9v10" /><path d="M8 5h8" /><path d="M12 5v4" /></svg>
);
export const ClockIcon = (p: { className?: string }) => (
  <svg {...base} className={p.className}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
);
export const PinIcon = (p: { className?: string }) => (
  <svg {...base} className={p.className}><path d="M12 21s7-5.5 7-11a7 7 0 1 0-14 0c0 5.5 7 11 7 11Z" /><circle cx="12" cy="10" r="2.5" /></svg>
);
export const PhoneIcon = (p: { className?: string }) => (
  <svg {...base} className={p.className}><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2Z" /></svg>
);
export const MenuIcon = (p: { className?: string }) => (
  <svg {...base} className={p.className}><path d="M4 6h16M4 12h16M4 18h16" /></svg>
);
export const HomeIcon = (p: { className?: string }) => (
  <svg {...base} className={p.className}><path d="M4 11l8-7 8 7" /><path d="M6 10v10h12V10" /><path d="M10 20v-5h4v5" /></svg>
);
export const InfoIcon = (p: { className?: string }) => (
  <svg {...base} className={p.className}><circle cx="12" cy="12" r="9" /><path d="M12 11v6" /><path d="M12 7.5v.01" /></svg>
);
export const MODE_ICON = { PICKUP: BagIcon, DELIVERY: ScooterIcon, DINE_IN: TableIcon } as const;
