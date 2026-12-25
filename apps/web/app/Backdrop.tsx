import type { CSSProperties } from "react";
import { FlowerShapes, SprigShapes } from "./Sprig";

const tone = (petal: string, core: string) => ({ "--petal": petal, "--core": core }) as CSSProperties;

// A repeating pattern of sprigs, flowers and dots behind every screen.
export default function Backdrop() {
  return (
    <svg className="backdrop" width="100%" height="100%" aria-hidden="true" focusable="false">
      <defs>
        <symbol id="evn-sprig" className="sprig" viewBox="0 0 100 160"><SprigShapes /></symbol>
        <symbol id="evn-sprig-flip" className="sprig" viewBox="0 0 100 160"><SprigShapes mirror /></symbol>
        <symbol id="evn-flower" className="flower" viewBox="0 0 60 60"><FlowerShapes /></symbol>
        <pattern id="evn-pattern" width="340" height="340" patternUnits="userSpaceOnUse" patternTransform="scale(1.7)">
          <use href="#evn-sprig" x="24" y="20" width="46" height="74" transform="rotate(-14 47 57)" />
          <use href="#evn-flower" x="170" y="26" width="46" height="46" style={tone("var(--leaf-2)", "var(--leaf-1)")} />
          <use href="#evn-sprig-flip" x="252" y="110" width="40" height="64" transform="rotate(16 272 142)" />
          <use href="#evn-flower" x="40" y="190" width="34" height="34" style={tone("var(--leaf-4)", "var(--leaf-3)")} />
          <use href="#evn-sprig" x="150" y="200" width="44" height="70" transform="rotate(10 172 235)" />
          <use href="#evn-flower" x="262" y="262" width="30" height="30" style={tone("var(--leaf-1)", "var(--leaf-2)")} />
          <use href="#evn-sprig-flip" x="96" y="116" width="26" height="42" transform="rotate(-24 109 137)" />
          <circle className="t1" cx="130" cy="96" r="3" />
          <circle className="t3" cx="140" cy="86" r="2" />
          <circle className="t2" cx="226" cy="188" r="3" />
          <circle className="t4" cx="236" cy="198" r="2" />
          <circle className="t1" cx="20" cy="300" r="2.5" />
          <circle className="t2" cx="300" cy="40" r="2.5" />
          <circle className="t3" cx="206" cy="318" r="2" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#evn-pattern)" />
    </svg>
  );
}