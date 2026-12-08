import { deflateSync, crc32 } from "node:zlib";
import { mkdir, writeFile } from "node:fs/promises";

const target = new URL("../public/icons/", import.meta.url);
await mkdir(target, { recursive: true });
const shield = [[50,19],[59,25],[70,29],[77,31],[77,49],[72,62],[63,72],[50,80],[37,72],[28,62],[23,49],[23,31],[30,29],[41,25],[50,19]];
const check = [[38,50],[47,59],[63,41]];
function distance(x, y, points) {
  return Math.min(...points.slice(1).map(([bx, by], i) => {
    const [ax, ay] = points[i];
    const dx = bx - ax, dy = by - ay;
    const f = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(x - ax - f * dx, y - ay - f * dy);
  }));
}
function chunk(type, bytes) {
  const all = Buffer.concat([Buffer.from(type), bytes]);
  const result = Buffer.alloc(all.length + 8);
  result.writeUInt32BE(bytes.length, 0);
  all.copy(result, 4);
  result.writeUInt32BE(crc32(all), result.length - 4);
  return result;
}
for (const [file, side, maskable] of [["icon-192.png",192,false],["icon-512.png",512,false],["maskable-512.png",512,true],["apple-touch-icon.png",180,false]]) {
  const row = side * 3 + 1;
  const bitmap = Buffer.alloc(side * row);
  const scale = maskable ? 0.68 : 0.79;
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      const pos = y * row + x * 3 + 1;
      const sx = (x / side * 100 - 50) / scale + 50;
      const sy = (y / side * 100 - 50) / scale + 50;
      const mark = Math.min(distance(sx, sy, shield), distance(sx, sy, check));
      const blend = Math.max(0, Math.min(1, (2.45 - mark) * side / 100));
      const shade = (x + y) / (side * 2);
      [13 + 5 * shade, 102 + 26 * shade, 93 + 20 * shade].forEach((colored, channel) => { bitmap[pos + channel] = Math.round(colored + (255 - colored) * blend); });
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(side, 0); header.writeUInt32BE(side, 4); header[8] = 8; header[9] = 2;
  await writeFile(new URL(file, target), Buffer.concat([Buffer.from("89504e470d0a1a0a","hex"),
    chunk("IHDR", header), chunk("IDAT", deflateSync(bitmap)), chunk("IEND", Buffer.alloc(0))]));
}
