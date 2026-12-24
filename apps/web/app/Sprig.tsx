// A small botanical sprig, drawn in the theme's colours. Purely decorative.
const LEAVES = [
  { x: 49, y: 140, a: -30, s: 1.0, t: 1 }, { x: 49, y: 130, a: -150, s: 1.0, t: 2 },
  { x: 52, y: 112, a: -40, s: 1.1, t: 3 }, { x: 52, y: 102, a: -140, s: 1.1, t: 1 },
  { x: 52, y: 84, a: -45, s: 1.0, t: 2 }, { x: 51, y: 74, a: -135, s: 1.0, t: 3 },
  { x: 48, y: 58, a: -50, s: 0.9, t: 1 }, { x: 48, y: 48, a: -130, s: 0.9, t: 2 },
  { x: 50, y: 34, a: -55, s: 0.75, t: 3 }, { x: 50, y: 26, a: -125, s: 0.75, t: 1 },
  { x: 54, y: 10, a: -90, s: 0.7, t: 2 },
];
const BERRIES = [[80, 100], [85, 94], [78, 93], [22, 50], [17, 45], [25, 44]];

export default function Sprig({ className = "", mirror = false }: { className?: string; mirror?: boolean }) {
  return (
    <svg className={`sprig ${className}`} viewBox="0 0 100 160" aria-hidden="true" focusable="false">
      <g transform={mirror ? "translate(100 0) scale(-1 1)" : undefined}>
        <path className="stem" d="M50 158 C 47 130 54 110 52 84 C 50 62 46 44 50 28 C 52 18 54 12 54 8" />
        <path className="stem" d="M52 112 C 62 108 72 104 80 100" />
        <path className="stem" d="M48 58 C 40 56 30 53 22 50" />
        {LEAVES.map((l, i) => (
          <path key={i} className={`t${l.t}`} d="M0 0 C 7 -7, 19 -7, 28 0 C 19 7, 7 7, 0 0Z"
            transform={`translate(${l.x} ${l.y}) rotate(${l.a}) scale(${l.s})`} />
        ))}
        {BERRIES.map(([cx, cy], i) => <circle key={i} className="t4" cx={cx} cy={cy} r="2.6" />)}
      </g>
    </svg>
  );
}