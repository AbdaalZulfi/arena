import { ClashMark } from '@/src/ui/ClashMark';

/** The Arena mark, "Clash" (PLAN.md 9.1). Small sizes drop the glow, which only muddies them. */
export function Mark({ size = 24, onDark }: { size?: number; /** It sits on something dark whatever the theme: the light swords. */ onDark?: boolean }) {
  return <ClashMark size={size} glow={size >= 40} onDark={onDark} />;
}
