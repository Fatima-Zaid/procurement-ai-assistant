import { memo } from "react";

function Sprite({ sprite, size = 4, className = "" }) {
  const { rows, palette } = sprite;
  const height = rows.length;
  const width = rows[0].length;
  const rects = [];

  rows.forEach((row, y) => {
    let x = 0;
    while (x < width) {
      const ch = row[x];
      if (!palette[ch]) {
        x += 1;
        continue;
      }
      let run = 1;
      while (x + run < width && row[x + run] === ch) {
        run += 1;
      }
      rects.push(
        <rect
          key={`${x}-${y}`}
          x={x}
          y={y}
          width={run}
          height={1}
          fill={palette[ch]}
        />
      );
      x += run;
    }
  });

  return (
    <svg
      className={`sprite ${className}`}
      viewBox={`0 0 ${width} ${height}`}
      width={width * size}
      height={height * size}
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      {rects}
    </svg>
  );
}

export default memo(Sprite);