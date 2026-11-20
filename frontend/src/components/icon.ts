// Ikon garis Lucide (ISC), diimpor per ikon (tree-shaking). Stroke 1,5px. Dekoratif (aria-hidden) kecuali diberi label.
import {
  AlertTriangle, Box, ChevronRight, CircleCheck, CircleX, Command, Copy, Eye, EyeOff, Hash, Info, Layers, Link, Lock, LockOpen,
  Network, Radio, Search, Settings, ShieldAlert, X, createElement,
} from "lucide";

const ICONS = {
  warn: AlertTriangle, cube: Box, chevron: ChevronRight, ok: CircleCheck, fail: CircleX, command: Command, copy: Copy,
  eye: Eye, eyeOff: EyeOff, hash: Hash, info: Info, layers: Layers, link: Link, lock: Lock, unlock: LockOpen,
  network: Network, live: Radio, search: Search, settings: Settings, shield: ShieldAlert, close: X,
} as const;
export type IconName = keyof typeof ICONS;
export const ICON_NAMES = Object.keys(ICONS) as IconName[];

export function icon(name: IconName, opts: { label?: string; size?: number; glow?: boolean } = {}): SVGElement {
  const size = String(opts.size ?? 18);
  const el = createElement(ICONS[name], { width: size, height: size, "stroke-width": "1.5", class: `icon${opts.glow ? " icon-glow" : ""}` });
  if (opts.label) {
    el.setAttribute("role", "img");
    el.setAttribute("aria-label", opts.label);
  } else {
    el.setAttribute("aria-hidden", "true");
    el.setAttribute("focusable", "false");
  }
  return el;
}
