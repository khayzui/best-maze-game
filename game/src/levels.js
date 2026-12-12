// The seven chambers of Lentera Terakhir. Nara, the lighthouse keeper's
// daughter, carries the last lit lantern through seven flooded gates
// before the dawn tide seals them; each chamber she clears lights one
// more beacon on the coast. Sizes, generators and guardian counts grow
// chamber by chamber; par values come from each maze's own solution.

export const LEVELS = [
  {
    name: 'Gerbang Bambu',
    story: 'Air pasang naik. Nara menyalakan lentera terakhir dan masuk gerbang pertama.',
    cols: 13, rows: 10, algo: 'backtracker', braid: 0.25,
    keys: 1, coins: 6, lanterns: 2, guards: 1, guardSpeed: 1.5,
    theme: { floorA: '#2e4a33', floorB: '#27402c', wall: '#5d7a45', wallTop: '#7ea35e', accent: '#b7e08a', fog: '#0a140c' },
  },
  {
    name: 'Batu Kapur',
    story: 'Dinding kapur menyimpan gema langkah penjaga. Pelan-pelan, Nara.',
    cols: 15, rows: 11, algo: 'prim', braid: 0.2,
    keys: 1, coins: 6, lanterns: 2, guards: 2, guardSpeed: 1.65,
    theme: { floorA: '#3c4148', floorB: '#33373e', wall: '#8a8f96', wallTop: '#b9bec6', accent: '#e8eef4', fog: '#0b0d10' },
  },
  {
    name: 'Sungai Bawah Tanah',
    story: 'Sungai gelap mengalir di bawah batu. Koin emas berkilau di genangan.',
    cols: 17, rows: 12, algo: 'kruskal', braid: 0.3,
    keys: 2, coins: 8, lanterns: 2, guards: 2, guardSpeed: 1.8,
    theme: { floorA: '#1d3550', floorB: '#182c44', wall: '#2f5d8a', wallTop: '#4d84b8', accent: '#7fd4ff', fog: '#060d16' },
  },
  {
    name: 'Hutan Lumut',
    story: 'Lumut menelan jejak. Peta di tangan Nara terisi selangkah demi selangkah.',
    cols: 19, rows: 13, algo: 'backtracker', braid: 0.35,
    keys: 2, coins: 8, lanterns: 3, guards: 3, guardSpeed: 1.95,
    theme: { floorA: '#243d2a', floorB: '#1e3323', wall: '#476b3f', wallTop: '#639157', accent: '#a8e063', fog: '#081108' },
  },
  {
    name: 'Candi Senja',
    story: 'Bata merah candi tua. Dua kunci, satu gerbang emas, waktu terus berjalan.',
    cols: 21, rows: 14, algo: 'prim', braid: 0.3,
    keys: 2, coins: 10, lanterns: 3, guards: 3, guardSpeed: 2.1,
    theme: { floorA: '#4a2c22', floorB: '#40261d', wall: '#9c5a3c', wallTop: '#c47f52', accent: '#ffb37a', fog: '#140a06' },
  },
  {
    name: 'Gua Kristal',
    story: 'Kristal ungu memantulkan cahaya lentera. Penjaga bayangan makin berani.',
    cols: 23, rows: 15, algo: 'kruskal', braid: 0.4,
    keys: 3, coins: 10, lanterns: 3, guards: 4, guardSpeed: 2.25,
    theme: { floorA: '#35224d', floorB: '#2c1c40', wall: '#6b4a9e', wallTop: '#8f6cc4', accent: '#d3a6ff', fog: '#0d0616' },
  },
  {
    name: 'Mercusuar Fajar',
    story: 'Gerbang terakhir. Nyalakan suar sebelum fajar, atau pantai gelap selamanya.',
    cols: 25, rows: 16, algo: 'backtracker', braid: 0.45,
    keys: 3, coins: 12, lanterns: 4, guards: 5, guardSpeed: 2.4,
    theme: { floorA: '#4d3d1a', floorB: '#423315', wall: '#a8842f', wallTop: '#d9b45c', accent: '#ffe9a3', fog: '#120d04' },
  },
];

export const MEDALS = [
  { id: 'cepat', label: 'Cepat', hint: 'Selesai di bawah waktu par' },
  { id: 'hemat', label: 'Hemat Langkah', hint: 'Langkah di bawah par' },
  { id: 'utuh', label: 'Tanpa Luka', hint: 'Tidak tersentuh penjaga' },
];

/** Par time and steps for a chamber, derived from its own solution length. */
export function parsFor(maze) {
  const steps = Math.round(maze.solutionSteps * 1.45) + 8;
  const time = Math.round(maze.solutionSteps / 2.6) + 18;
  return { steps, time };
}
