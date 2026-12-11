function fit(rows) {
  const width = Math.max(...rows.map((r) => r.length));
  return rows.map((r) => r.padEnd(width, "."));
}

export function makeCrescent(n) {
  const c = (n - 1) / 2;
  const r = n / 2 - 0.5;
  const cx2 = c + n * 0.24;
  const cy2 = c - n * 0.1;
  const r2 = r * 0.86;
  const rows = [];
  for (let y = 0; y < n; y++) {
    let row = "";
    for (let x = 0; x < n; x++) {
      const d1 = Math.hypot(x - c, y - c);
      const d2 = Math.hypot(x - cx2, y - cy2);
      if (d1 <= r && d2 > r2) {
        row += d1 > r - 1.5 ? "n" : "m";
      } else {
        row += ".";
      }
    }
    rows.push(row);
  }
  return rows;
}

export function makeSkyline(width, height, seed) {
  let s = seed;
  const rnd = () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
  const grid = Array.from({ length: height }, () => Array(width).fill("."));
  let x = 0;
  while (x < width) {
    const w = 8 + Math.floor(rnd() * 14);
    const h = 14 + Math.floor(rnd() * (height - 14));
    const right = Math.min(x + w, width);
    for (let bx = x; bx < right; bx++) {
      for (let by = height - h; by < height; by++) {
        grid[by][bx] = "b";
      }
    }
    for (let wx = x + 2; wx + 1 < right - 1; wx += 4) {
      for (let wy = height - h + 3; wy + 1 < height - 2; wy += 5) {
        const roll = rnd();
        const color = roll < 0.3 ? "w" : roll < 0.4 ? "y" : null;
        if (color) {
          grid[wy][wx] = color;
          grid[wy][wx + 1] = color;
          grid[wy + 1][wx] = color;
          grid[wy + 1][wx + 1] = color;
        }
      }
    }
    x += w + Math.floor(rnd() * 3);
  }
  return grid.map((row) => row.join(""));
}

export const CAT = {
  rows: fit([
    ".kk....kk",
    ".kpk..kpk",
    ".kkkkkkkk",
    ".kekkkkek",
    ".kkkkkkkkkkkkkkkkkk",
    ".kkkkkkkkkkgggkkkkkkk",
    ".kkkkkkkkkkkkkkkkkkkkk",
    ".kkkkkkkkkkkkkkkkkkkkkk",
    ".kkkkkkkkkkkkkkkkkkkkkkk",
    ".kkkkkkkkkkkkkkkkkkkkkkk",
    "..kkkkkkkkkkkkkkkkkkkkk",
  ]),
  palette: { k: "#3a2c63", g: "#5d4c94", e: "#9be8a0", p: "#f2a7c3" },
};

export const PLANT = {
  rows: fit([
    "......l",
    "....l.ll.l",
    "..l.llgl.ll.l",
    ".llgllgllgllg",
    "gllgggllgglllg",
    ".gggggggggggg",
    "..gggggggggg",
    "....gggggg",
    "......gg",
    "..tttttttttt",
    "...tttttttt",
    "...tttttttt",
    "...dddddddd",
    "....dddddd",
  ]),
  palette: { g: "#3a7a58", l: "#7fcf9a", t: "#e08fb0", d: "#9a5a82" },
};

export const CANDLE = {
  rows: fit([
    "..y",
    ".yyy",
    ".yoy",
    "..k",
    ".cccc",
    ".cscc",
    ".cccc",
    ".cccc",
    "dddddd",
  ]),
  palette: {
    y: "#f6d58e",
    o: "#f2a65a",
    k: "#0d0a1c",
    c: "#f3e8ff",
    s: "#cbb8e6",
    d: "#7b6e99",
  },
};

export const MUG = {
  rows: fit([
    ".oooooooo",
    ".occccccco",
    ".owwwwwwwo",
    ".owpppppwoo",
    ".owpppppwo.o",
    ".owwwwwwwoo",
    ".owwwwwwwo",
    ".oooooooo",
  ]),
  palette: { o: "#0d0a1c", w: "#f3e8ff", p: "#f2a7c3", c: "#6b3f56" },
};

export const SPARKLE = {
  rows: fit(["..s", "..s", "sssss", "..s", "..s"]),
  palette: { s: "#f8d3e1" },
};

export const MOON = {
  rows: makeCrescent(24),
  palette: { m: "#f8e9c8", n: "#e0c79a" },
};

export const SKYLINE = {
  rows: makeSkyline(480, 64, 7),
  palette: { b: "#241a40", w: "#f2a7c3", y: "#f6d58e" },
};