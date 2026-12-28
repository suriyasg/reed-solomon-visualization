// Built-in 16×16 pixel-art payloads (256 bytes each = 1 byte per pixel),
// text presets, and crisp canvas renderers for lab.html.

export const PIXEL_PALETTE = [
  "#0f172a", // 0: deep navy sky
  "#1e293b", // 1: slate dark
  "#334155", // 2: slate mid
  "#94a3b8", // 3: silver
  "#cbd5e1", // 4: cool gray
  "#f8fafc", // 5: crisp white
  "#1d4ed8", // 6: deep cobalt
  "#2563eb", // 7: cobalt
  "#60a5fa", // 8: sky blue
  "#7c3aed", // 9: violet
  "#a78bfa", // a: lavender
  "#059669", // b: emerald
  "#34d399", // c: mint
  "#d97706", // d: amber
  "#fbbf24", // e: gold
  "#ef4444", // f: crimson
];

export function byteToPixelColor(byte) {
  const v = byte & 0xff;
  if (v < PIXEL_PALETTE.length) {
    return PIXEL_PALETTE[v];
  }
  // Out-of-palette byte (e.g., parity shard algebraic mix or silent bit-rot):
  // render a vivid deterministic hue so parity noise & corruption stand out immediately.
  const hue = (v * 137) % 360;
  const light = 46 + ((v & 0x03) * 8);
  return `hsl(${hue}, 82%, ${light}%)`;
}

function parsePixelArt(rows) {
  const bytes = new Uint8Array(256);
  if (rows.length !== 16) {
    throw new Error(`Expected 16 pixel rows, got ${rows.length}`);
  }
  for (let y = 0; y < 16; y += 1) {
    if (rows[y].length !== 16) {
      throw new Error(`Row ${y} must be 16 chars, got ${rows[y].length}`);
    }
    for (let x = 0; x < 16; x += 1) {
      const val = Number.parseInt(rows[y][x], 16);
      if (Number.isNaN(val)) {
        throw new Error(`Invalid hex pixel '${rows[y][x]}' at (${x}, ${y})`);
      }
      bytes[y * 16 + x] = val;
    }
  }
  return bytes;
}

export const PIXEL_ICONS = [
  {
    id: "satellite",
    name: "Voyager Probe",
    caption: "Deep-space telemetry icon · 256 B",
    bytes: parsePixelArt([
      "0000000000000e00",
      "0050000000000000",
      "0000000ee0000000",
      "000000e55e000000",
      "00000e5445e00000",
      "000000e55e000000",
      "0777700330077770",
      "0788733443378870",
      "0788733553378870",
      "0777700330077770",
      "0000000330000000",
      "00000003c0000000",
      "0000000330000000",
      "0000000000000500",
      "0000500000000000",
      "0000000000000000",
    ]),
  },
  {
    id: "shield",
    name: "Vault Shield",
    caption: "Fault-tolerant emblem · 256 B",
    bytes: parsePixelArt([
      "0000000000000000",
      "0000007777000000",
      "0000778888770000",
      "0077885555887700",
      "0078866666688700",
      "0078666bc6668700",
      "007866bccb668700",
      "007866bccb668700",
      "0078666cc6668700",
      "0007866666687000",
      "0007886666887000",
      "0000788668870000",
      "0000078888700000",
      "0000007777000000",
      "0000000770000000",
      "0000000000000000",
    ]),
  },
  {
    id: "rocket",
    name: "Launch Rocket",
    caption: "High-contrast sprite · 256 B",
    bytes: parsePixelArt([
      "0000000550000000",
      "0000005ee5000000",
      "0000055555500000",
      "0000055555500000",
      "0000054784500000",
      "0000054884500000",
      "0000055445500000",
      "0000055555500000",
      "0000755555570000",
      "0007755555577000",
      "0077744444477700",
      "0070022222200700",
      "000000fefe000000",
      "000000fddf000000",
      "0000000ee0000000",
      "0000000ff0000000",
    ]),
  },
];

export const TEXT_PRESETS = [
  "Reed-Solomon keeps data alive when nodes vanish!",
  "RAID 6 = Reed-Solomon fixed at m = 2 parity drives.",
  "GF(2^8) with poly 0x11d fits every byte cleanly.",
];

export function drawByteGridToCanvas(
  canvas,
  bytes,
  cols = 16,
  rows = 16,
  options = {}
) {
  if (!canvas) return;
  const { diffAgainst = null, highlightDiff = false, offline = false } = options;
  canvas.width = cols;
  canvas.height = rows;
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = false;

  if (offline) {
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(0, 0, cols, rows);
    ctx.strokeStyle = "#dc2626";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(1, 1);
    ctx.lineTo(cols - 1, rows - 1);
    ctx.moveTo(cols - 1, 1);
    ctx.lineTo(1, rows - 1);
    ctx.stroke();
    return;
  }

  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      const idx = y * cols + x;
      if (idx >= bytes.length) {
        ctx.fillStyle = "#334155";
        ctx.fillRect(x, y, 1, 1);
        continue;
      }
      const val = bytes[idx];
      if (highlightDiff && diffAgainst && idx < diffAgainst.length && val !== diffAgainst[idx]) {
        ctx.fillStyle = "#ff006e";
      } else {
        ctx.fillStyle = byteToPixelColor(val);
      }
      ctx.fillRect(x, y, 1, 1);
    }
  }
}

export function drawShardStripToCanvas(canvas, shardBytes, maxCols = 16) {
  if (!canvas) return;
  const len = shardBytes.length;
  const cols = Math.min(maxCols, Math.max(1, len));
  const rows = Math.max(1, Math.ceil(len / cols));
  drawByteGridToCanvas(canvas, shardBytes, cols, rows);
}
