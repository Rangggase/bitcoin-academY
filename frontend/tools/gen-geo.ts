// Mengubah peta daratan Natural Earth 1:110m (paket npm world-atlas, domain publik) menjadi titik pada bola. Dijalankan
// SAAT BUILD (npm.cmd run geo), bukan saat runtime. Keluaran: src/three/data/land.bin = Int16 [lat, lon] terkuantisasi
// (lat × 32767/90, lon × 32767/180), diurutkan sehingga awalan N titik pertama tetap tersebar rata (untuk kualitas rendah).
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const topojson = require("topojson-client");
const topo = JSON.parse(readFileSync(new URL("../node_modules/world-atlas/land-110m.json", import.meta.url), "utf8"));
const land = topojson.feature(topo, topo.objects.land);

type Ring = [number, number][];
const polygons: Ring[][] = [];
for (const f of land.features ?? [land]) {
  const g = f.geometry;
  if (g.type === "Polygon") polygons.push(g.coordinates);
  else if (g.type === "MultiPolygon") polygons.push(...g.coordinates);
}

function inRing(lon: number, lat: number, ring: Ring): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
const onLand = (lon: number, lat: number) => polygons.some((p) => inRing(lon, lat, p[0]) && !p.slice(1).some((hole) => inRing(lon, lat, hole)));

// Titik Fibonacci di bola: jarak antartitik hampir sama di seluruh permukaan.
const TOTAL = 72000;
const golden = Math.PI * (3 - Math.sqrt(5));
const pts: [number, number][] = [];
for (let i = 0; i < TOTAL; i++) {
  const y = 1 - (2 * (i + 0.5)) / TOTAL;
  const lat = (Math.asin(y) * 180) / Math.PI;
  let lon = (((i * golden) * 180) / Math.PI) % 360;
  if (lon > 180) lon -= 360;
  if (lat < -60) continue; // Antartika dilewati: memenuhi kutub bawah tanpa menambah makna
  if (onLand(lon, lat)) pts.push([lat, lon]);
}

// Urutan "bit-reversal" atas indeks agar setiap awalan tersebar rata (kualitas rendah memakai N titik pertama).
const bits = Math.ceil(Math.log2(pts.length));
const rev = (n: number) => parseInt(n.toString(2).padStart(bits, "0").split("").reverse().join(""), 2);
const order = Array.from({ length: 1 << bits }, (_, i) => rev(i)).filter((i) => i < pts.length);

const out = new Int16Array(order.length * 2);
order.forEach((idx, k) => {
  out[k * 2] = Math.round((pts[idx][0] / 90) * 32767);
  out[k * 2 + 1] = Math.round((pts[idx][1] / 180) * 32767);
});
writeFileSync(new URL("../src/three/data/land.bin", import.meta.url), Buffer.from(out.buffer));
console.log(`land.bin: ${order.length} titik, ${out.byteLength} byte (Natural Earth 1:110m, world-atlas)`);
