import Svg, { Path } from 'react-native-svg';

import { ROLE_MARKS } from '@/src/ui/roleMarks';

export interface RoleMarkProps { size?: number; color?: string; /** Taken so that it stands where a lucide icon would; a mark is solid. */ strokeWidth?: number }

const made = new Map<string, (props: RoleMarkProps) => React.JSX.Element>();
/** The mark of a role's icon, the same one that is cut into the dice, as an icon to draw like lucide's. Null: it has none. */
export function roleMark(icon: string): ((props: RoleMarkProps) => React.JSX.Element) | null {
  const path = ROLE_MARKS[icon];
  if (!path) return null;
  let Mark = made.get(icon);
  if (!Mark) {
    Mark = ({ size = 24, color = 'currentColor' }: RoleMarkProps) => (
      <Svg width={size} height={size} viewBox="0 0 24 24"><Path d={path} fill={color} fillRule="evenodd" /></Svg>
    );
    made.set(icon, Mark);
  }
  return Mark;
}
