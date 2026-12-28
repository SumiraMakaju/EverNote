import type { CSSProperties, ReactNode } from "react";
import type { PaperId } from "@evernote/core";
import { Flower, SprigShapes } from "./Sprig";

export const TAPE_COLORS = ["#D49E8D", "#D9A441", "#8A9A6B", "#7FA8C9", "#8B4E8F", "#B5434B"];
export const NOTE_COLORS = ["#FFF3B0", "#F9D6D0", "#D5E6D0", "#D3E3F0", "#E9D9F0", "#FFFFFF"];

export const tapeStyle = (color: string): CSSProperties => ({
  background: `repeating-linear-gradient(135deg, ${color}E6 0 10px, ${color}A6 10px 20px)`,
});

export const PAPER_STYLE: Record<PaperId, CSSProperties> = {
  cream: { background: "#FBF4E6" },
  dots: { backgroundColor: "#FBF4E6", backgroundImage: "radial-gradient(#C9B79A 1.6px, transparent 1.6px)", backgroundSize: "26px 26px" },
  grid: { backgroundColor: "#FBF4E6", backgroundImage: "linear-gradient(#E1D5BD 1px, transparent 1px), linear-gradient(90deg, #E1D5BD 1px, transparent 1px)", backgroundSize: "32px 32px" },
  lined: { backgroundColor: "#FBF4E6", backgroundImage: "linear-gradient(#DCCFB6 1px, transparent 1px)", backgroundSize: "100% 36px" },
  kraft: { background: "#C9A87D" },
  blush: { background: "#F4DAD2" },
  sage: { background: "#D9E2CF" },
  night: { backgroundColor: "#232838", backgroundImage: "radial-gradient(#E8E4F0 1.2px, transparent 1.2px)", backgroundSize: "64px 64px" },
};

const vars = (v: Record<string, string>) => v as CSSProperties;
const GREEN = { "--stem": "#5d6b4a", "--leaf-1": "#6F8F5E", "--leaf-2": "#D49E8D", "--leaf-3": "#B08401", "--leaf-4": "#B5434B" };
const BLUE = { "--stem": "#5d6b4a", "--leaf-1": "#2D3A63", "--leaf-2": "#8B4E8F", "--leaf-3": "#8A8A3C", "--leaf-4": "#B5434B" };

export type Sticker = { id: string; label: string; ratio: number; draw: () => ReactNode };

const box = (w: number, h: number, children: ReactNode, cls?: string, style?: CSSProperties) => (
  <svg className={cls} style={style} viewBox={`0 0 ${w} ${h}`} width="100%" height="100%" preserveAspectRatio="xMidYMid meet" aria-hidden="true">{children}</svg>
);

export const STICKERS: Sticker[] = [
  { id: "sprig", label: "Green sprig", ratio: 1.6, draw: () => box(100, 160, <SprigShapes />, "sprig", vars(GREEN)) },
  { id: "sprig-blue", label: "Blue sprig", ratio: 1.6, draw: () => box(100, 160, <SprigShapes mirror />, "sprig", vars(BLUE)) },
  { id: "flower-rose", label: "Rose flower", ratio: 1, draw: () => <Flower petal="#D49E8D" core="#B08401" className="fill" /> },
  { id: "flower-plum", label: "Plum flower", ratio: 1, draw: () => <Flower petal="#8B4E8F" core="#D9A441" className="fill" /> },
  { id: "leaf", label: "Leaf", ratio: 0.6, draw: () => box(100, 60, <><path d="M5 30 C 25 2, 70 2, 95 30 C 70 58, 25 58, 5 30Z" fill="#6F8F5E" /><path d="M10 30 L 90 30" stroke="#4f6b41" strokeWidth="2" /></>) },
  { id: "star", label: "Star", ratio: 1, draw: () => box(100, 100, <polygon points="50,5 61,38 96,38 68,59 79,92 50,72 21,92 32,59 4,38 39,38" fill="#D9A441" stroke="#B08401" strokeWidth="2" strokeLinejoin="round" />) },
  { id: "heart", label: "Heart", ratio: 0.92, draw: () => box(100, 92, <path d="M50 88 C 10 58, 8 28, 30 20 C 42 16, 50 26, 50 32 C 50 26, 58 16, 70 20 C 92 28, 90 58, 50 88Z" fill="#D4707F" />) },
  { id: "moon", label: "Moon", ratio: 1, draw: () => box(100, 100, <path d="M62 8 A42 42 0 1 0 92 68 A34 34 0 0 1 62 8Z" fill="#E8C873" stroke="#B08401" strokeWidth="2" strokeLinejoin="round" />) },
  { id: "sun", label: "Sun", ratio: 1, draw: () => box(100, 100, <><g stroke="#D9A441" strokeWidth="5" strokeLinecap="round">{Array.from({ length: 12 }, (_, i) => <line key={i} x1="50" y1="8" x2="50" y2="20" transform={`rotate(${i * 30} 50 50)`} />)}</g><circle cx="50" cy="50" r="22" fill="#F0B94D" /></>) },
  { id: "berries", label: "Berries", ratio: 0.9, draw: () => box(100, 90, <><path d="M50 88 C 50 60, 48 40, 50 20" stroke="#5d6b4a" strokeWidth="2" fill="none" /><path d="M50 60 C 35 55, 25 45, 18 38 M50 48 C 62 44, 72 36, 80 28" stroke="#5d6b4a" strokeWidth="2" fill="none" /><circle cx="18" cy="36" r="9" fill="#B5434B" /><circle cx="82" cy="26" r="9" fill="#B5434B" /><circle cx="50" cy="16" r="9" fill="#8B4E8F" /></>) },
];

export const stickerById = (id?: string) => STICKERS.find((s) => s.id === id);