export function buildNotchPaths(
  totalW: number,
  h: number,
  earR: number,
  bottomR: number
): { fillD: string; strokeD: string } {
  const W = Math.max(totalW, earR * 2 + 20);
  const H = Math.max(h, earR + 8);
  const E = earR;
  const R = Math.min(bottomR, Math.max(4, H - E));

  const fillD = [
    `M 0 0`,
    `L ${W} 0`,
    `A ${E} ${E} 0 0 0 ${W - E} ${E}`,
    `L ${W - E} ${H - R}`,
    `A ${R} ${R} 0 0 1 ${W - E - R} ${H}`,
    `L ${E + R} ${H}`,
    `A ${R} ${R} 0 0 1 ${E} ${H - R}`,
    `L ${E} ${E}`,
    `A ${E} ${E} 0 0 0 0 0`,
    `Z`,
  ].join(" ");

  const strokeD = [
    `M 0 0.5`,
    `A ${E + 0.5} ${E} 0 0 1 ${E + 0.5} ${E + 0.5}`,
    `L ${E + 0.5} ${H - R}`,
    `A ${R - 0.5} ${R - 0.5} 0 0 0 ${E + R} ${H - 0.5}`,
    `L ${W - E - R} ${H - 0.5}`,
    `A ${R - 0.5} ${R - 0.5} 0 0 0 ${W - E - 0.5} ${H - R}`,
    `L ${W - E - 0.5} ${E + 0.5}`,
    `A ${E + 0.5} ${E} 0 0 1 ${W} 0.5`,
  ].join(" ");

  return { fillD, strokeD };
}
