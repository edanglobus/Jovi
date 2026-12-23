/** Where a sheet of frames stands at each moment: x and y of the sheet, in frames, as an animation reads them. */
export function frameSteps(order: readonly number[], columns: number) {
  const inputRange: number[] = [];
  const x: number[] = [];
  const y: number[] = [];
  order.forEach((frame, index) => {
    // Two points per frame, so it stands still and then jumps: no slide between frames.
    inputRange.push(index, index + 0.999);
    const column = frame % columns;
    const row = Math.floor(frame / columns);
    // 0, not -0.
    x.push(0 - column, 0 - column);
    y.push(0 - row, 0 - row);
  });
  return { inputRange, x, y };
}
