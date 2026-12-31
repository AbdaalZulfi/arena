/**
 * How tall the phone's tab bar is (the system's bar under it included). The tabs' layout sets it; a page that
 * runs under the bar (a stage) keeps its own things clear of it with the same number.
 */
export function tabBarHeight(scale: number, insetBottom: number): number {
  // Small windows (split screen, pop-ups, small phones): icons only.
  return (scale < 0.9 ? 52 : Math.max(64, Math.round(68 * scale))) + insetBottom;
}
