import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const source = fileURLToPath(new URL("./assets/sterililog-app-mark.webp", import.meta.url));
const publicDir = new URL("../public/", import.meta.url);
const iconDir = new URL("icons/", publicDir);
await mkdir(iconDir, { recursive: true });

// The full master keeps the mark inside the maskable safe area. Standard
// icons use a tighter crop so the mark stays readable at small sizes.
const standardCrop = { left: 67, top: 47, width: 890, height: 890 };
function resizeIcon(size, maskable = false) {
  const image = sharp(source);
  if (!maskable) image.extract(standardCrop);
  return image.resize(size, size);
}

const sizes = [16, 32, 48];
const images = await Promise.all(sizes.map(size => resizeIcon(size).ensureAlpha().png().toBuffer()));
const directory = Buffer.alloc(6 + 16 * sizes.length);
directory.writeUInt16LE(1, 2); // ICO file type
directory.writeUInt16LE(sizes.length, 4);

let offset = directory.length;
for (const [index, size] of sizes.entries()) {
  const entry = 6 + index * 16;
  directory[entry] = size;
  directory[entry + 1] = size;
  directory.writeUInt16LE(1, entry + 4);
  directory.writeUInt16LE(32, entry + 6);
  directory.writeUInt32LE(images[index].length, entry + 8);
  directory.writeUInt32LE(offset, entry + 12);
  offset += images[index].length;
}

const icons = [
  { name: "icon-192.png", size: 192 },
  { name: "icon-512.png", size: 512 },
  { name: "maskable-512.png", size: 512, maskable: true },
  { name: "apple-touch-icon.png", size: 180 },
];
await Promise.all([
  writeFile(new URL("favicon.ico", publicDir), Buffer.concat([directory, ...images])),
  ...icons.map(async ({ name, size, maskable }) =>
    writeFile(new URL(name, iconDir), await resizeIcon(size, maskable).png({ palette: true, colours: 128 }).toBuffer())),
]);
