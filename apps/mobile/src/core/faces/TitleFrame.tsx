import { useId } from 'react';
import Svg, { Circle, Defs, Ellipse, LinearGradient, Path, Polygon, RadialGradient, Stop } from 'react-native-svg';

/**
 * The metal-and-gem frame of the title a player wears (PLAN.md 9.3d, the "Arena title powers" canvas).
 * The colour says what kind of power the title's card has; gold is the season champion's alone. Drawn
 * on a 150 px grid and scaled, so every size is the same frame.
 */
export type Ornament = 'mane' | 'turtle' | 'thorns' | 'sparks' | 'crystals' | 'aegis' | 'wheel' | 'laurel';
export type FrameColour = 'steel' | 'amethyst' | 'ruby' | 'emerald' | 'sapphire' | 'gold';

export const FRAME_COLOURS: Record<FrameColour, { light: string; mid: string; dark: string }> = {
  steel: { light: '#F3F4F6', mid: '#9CA3AF', dark: '#374151' },
  amethyst: { light: '#E9D5FF', mid: '#A855F7', dark: '#4C1D95' },
  ruby: { light: '#FECACA', mid: '#EF4444', dark: '#7F1D1D' },
  emerald: { light: '#A7F3D0', mid: '#10B981', dark: '#064E3B' },
  sapphire: { light: '#BFDBFE', mid: '#3B82F6', dark: '#1E3A8A' },
  gold: { light: '#FEF3C7', mid: '#F59E0B', dark: '#78350F' },
};

export function frameColour(name: string | undefined): FrameColour {
  return name && name in FRAME_COLOURS ? (name as FrameColour) : 'steel';
}

const S = 150; // the drawing grid
const C = S / 2;
const R = C - 15; // the ring's radius

const at = (r: number, deg: number): [number, number] => {
  const a = (deg * Math.PI) / 180;
  return [C + r * Math.cos(a), C + r * Math.sin(a)];
};
const pts = (p: [number, number][]) => p.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');

export function TitleFrame({ ornament, colour, size }: { ornament: string; colour: string; size: number }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const m = FRAME_COLOURS[frameColour(colour)];
  const g = `url(#g${uid})`;
  const gem = `url(#j${uid})`;
  const ring = (w: number) => (
    <>
      <Circle cx={C} cy={C} r={R} fill="none" stroke={g} strokeWidth={w} />
      <Circle cx={C} cy={C} r={R - w / 2 - 0.5} fill="none" stroke={m.light} strokeOpacity={0.55} strokeWidth={1} />
      <Circle cx={C} cy={C} r={R + w / 2 + 0.5} fill="none" stroke={m.dark} strokeWidth={1} />
    </>
  );
  const diamond = (deg: number, s: number) => {
    const [x, y] = at(R, deg);
    return <Polygon points={pts([[x, y - s], [x + s * 0.75, y], [x, y + s], [x - s * 0.75, y]])} fill={gem} stroke={m.dark} strokeWidth={1.2} />;
  };
  const spikes = (n: number, from: number, to: number, half: number, lean = 0) =>
    Array.from({ length: n }, (_, i) => {
      const d = -90 + i * (360 / n);
      return <Polygon key={`s${i}`} points={pts([at(from, d - half), at(to, d + lean), at(from, d + half)])} fill={g} stroke={m.dark} strokeWidth={1} strokeLinejoin="round" />;
    });
  const shards = (n: number, r: number, big: [number, number], small: [number, number]) =>
    Array.from({ length: n }, (_, i) => {
      const d = -90 + i * (360 / n);
      const [L, W] = i % 2 === 0 ? big : small;
      const [x, y] = at(r, d);
      return <Polygon key={`d${i}`} points={`0,${-L} ${W},0 0,${L} ${-W},0`} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${d + 90})`} fill={g} stroke={m.dark} strokeWidth={0.9} />;
    });

  let back: React.ReactNode = null;
  let front: React.ReactNode = ring(6);
  switch (ornament) {
    case 'mane':
      back = spikes(22, R, C - 1, 8, 3);
      break;
    case 'thorns':
      back = spikes(18, R + 2, C - 1, 6, 4);
      front = <>{ring(7)}{diamond(-90, 10)}</>;
      break;
    case 'turtle':
      front = (
        <>
          {ring(6)}
          {Array.from({ length: 8 }, (_, i) => {
            const [x, y] = at(R, -90 + i * 45);
            const hex = Array.from({ length: 6 }, (_, k) => [x + 9.5 * Math.cos((k * Math.PI) / 3), y + 9.5 * Math.sin((k * Math.PI) / 3)] as [number, number]);
            return <Polygon key={`h${i}`} points={pts(hex)} fill={g} stroke={m.dark} strokeWidth={1.2} />;
          })}
        </>
      );
      break;
    case 'sparks':
      back = shards(12, R + 6, [9, 3.5], [5, 2.5]);
      front = <>{ring(6)}{diamond(-90, 9)}</>;
      break;
    case 'crystals':
      back = shards(12, R + 3, [13, 5], [6, 3]);
      front = <>{ring(6)}{diamond(-90, 9)}</>;
      break;
    case 'aegis':
      front = (
        <>
          {ring(11)}
          {Array.from({ length: 12 }, (_, i) => {
            const [x, y] = at(R, -75 + i * 30);
            return <Circle key={`r${i}`} cx={x} cy={y} r={2.2} fill={m.light} stroke={m.dark} strokeWidth={0.8} />;
          })}
          {diamond(-90, 10)}
        </>
      );
      break;
    case 'wheel':
      front = (
        <>
          {ring(9)}
          <Circle cx={C} cy={C} r={R} fill="none" stroke={m.dark} strokeWidth={9} strokeDasharray={`3 ${((2 * Math.PI * R) / 12 - 3).toFixed(1)}`} />
          <Polygon points={`${C - 9},2 ${C + 9},2 ${C},20`} fill={g} stroke={m.dark} strokeWidth={1.2} />
          {diamond(90, 8)}
        </>
      );
      break;
    case 'laurel': {
      const leaves: React.ReactNode[] = [];
      for (const side of [-1, 1]) {
        for (let i = 0; i < 9; i++) {
          const d = 90 + side * (22 + i * 17);
          const [x, y] = at(R + 4, d);
          leaves.push(<Ellipse key={`l${side}${i}`} cx={x} cy={y} rx={9.5} ry={4.2} rotation={d + 90 + side * 35} origin={`${x}, ${y}`} fill={g} stroke={m.dark} strokeWidth={0.8} />);
        }
      }
      back = leaves;
      const top = C - R;
      front = (
        <>
          {ring(5)}
          <Path d={`M${C - 16} ${top + 4}L${C - 18} ${top - 10}L${C - 8} ${top - 3}L${C} ${top - 13}L${C + 8} ${top - 3}L${C + 18} ${top - 10}L${C + 16} ${top + 4}Z`} fill={g} stroke={m.dark} strokeWidth={1.2} strokeLinejoin="round" />
          <Circle cx={C} cy={top - 1} r={2.6} fill={gem} />
        </>
      );
      break;
    }
  }

  return (
    <Svg width={size} height={size} viewBox={`0 0 ${S} ${S}`} style={{ position: 'absolute', left: 0, top: 0 }} pointerEvents="none">
      <Defs>
        <LinearGradient id={`g${uid}`} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={m.light} />
          <Stop offset="0.45" stopColor={m.mid} />
          <Stop offset="1" stopColor={m.dark} />
        </LinearGradient>
        <RadialGradient id={`j${uid}`} cx="35%" cy="30%" r="80%">
          <Stop offset="0" stopColor="#FFFFFF" />
          <Stop offset="0.35" stopColor={m.light} />
          <Stop offset="1" stopColor={m.mid} />
        </RadialGradient>
      </Defs>
      {back}
      {front}
    </Svg>
  );
}
