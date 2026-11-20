// Pemetaan scroll → keadaan cerita landing. Murni; dipakai scene 3D dan lapisan DOM agar keduanya selalu sinkron.

export const SECTIONS = [
  { id: "angkasa", label: "Angkasa", at: 0 },
  { id: "jaringan", label: "Jaringan", at: 1 / 3 },
  { id: "rantai", label: "Rantai blok", at: 2 / 3 },
] as const;

/** Kemajuan bidang pindai (0..1) dari kemajuan scroll cerita (0..1). */
export const scanFromScroll = (p: number): number => Math.max(0, Math.min(1, (p - 0.72) / 0.24));

/** Lapisan ke-i terlihat setelah bidang pindai melewati titik tengahnya (lapisan setebal jumlah byte-nya). */
export function revealedLayers(scan: number, bytes: number[]): boolean[] {
  const total = bytes.reduce((a, b) => a + b, 0);
  let acc = 0;
  return bytes.map((b) => {
    const center = (acc + b / 2) / total;
    acc += b;
    return scan >= center;
  });
}
