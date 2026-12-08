// Frame outlines for each tier, shared by the flat medal (SVG) and the 3D coin
// (three.js), so both look the same. Points are in units where the face circle
// has radius 0.8 and the frame reaches about 1.

const N = 240

function polar(r) {
  const pts = []
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2 - Math.PI / 2       // start at the top
    const k = r(a + Math.PI / 2)
    pts.push([Math.cos(a) * k, Math.sin(a) * k])
  }
  return pts
}

export const OUTLINES = {
  // a coin with a scalloped edge
  bronze: () => polar(a => 0.96 + 0.05 * Math.pow(Math.abs(Math.cos(9 * a)), 0.6)),
  // a sunburst rosette with 16 rounded points
  gold: () => polar(a => {
    const c = Math.abs(Math.cos(8 * a))
    return 0.93 + 0.17 * Math.pow(c, 3)
  }),
  // a five-petal blossom (one petal on top)
  sakura: () => polar(a => {
    const c = Math.abs(Math.cos(2.5 * a))
    return 0.9 + 0.2 * Math.sqrt(c)
  }),
  // a shield: flat top with rounded corners, sides curving to a point
  silver: () => {
    const pts = []
    const top = -0.98, w = 1.02, bottom = 2.36
    // top edge with a small dip in the middle
    for (let i = 0; i <= 40; i++) { const t = i / 40; const x = -w + 0.18 + (2 * w - 0.36) * t; pts.push([x, top + 0.07 * Math.sin(Math.PI * t)]) }
    // top-right corner
    for (let i = 0; i <= 10; i++) { const a = -Math.PI / 2 + (i / 10) * (Math.PI / 2); pts.push([w - 0.18 + Math.cos(a) * 0.18, top + 0.18 + Math.sin(a) * 0.18]) }
    // right side down to the point
    for (let i = 1; i <= 60; i++) { const t = i / 60; pts.push([w * (1 - Math.pow(t, 3)), top + 0.18 + (bottom - 0.18) * t]) }
    // left side back up
    for (let i = 59; i >= 0; i--) { const t = i / 60; pts.push([-w * (1 - Math.pow(t, 3)), top + 0.18 + (bottom - 0.18) * t]) }
    // top-left corner
    for (let i = 0; i <= 10; i++) { const a = Math.PI + (i / 10) * (Math.PI / 2); pts.push([-w + 0.18 + Math.cos(a) * 0.18, top + 0.18 + Math.sin(a) * 0.18]) }
    return pts.map(([x, y]) => [x, y + 0.02])
  },
}
OUTLINES.locked = OUTLINES.bronze

// Ribbon colour by badge family
export const FAMILY_RIBBON = {
  streak: ['#ff7a3d', '#d4521a'],
  accuracy: ['#4a90ff', '#2a62c9'],
  speed: ['#ffc533', '#d99a00'],
  review: ['#2cc08a', '#178a60'],
  rescue: ['#ff6f9f', '#d1426f'],
}

export const BADGE_FAMILY = {
  warm_paws: 'streak', one_week: 'streak', monthly_master: 'streak', hundred_days: 'streak', year_cat: 'streak',
  sharp_whiskers: 'accuracy', perfect_pounce: 'accuracy', clean_paws: 'accuracy', unbroken_thread: 'accuracy', comeback_cat: 'accuracy',
  quick_kitten: 'speed', cheetah_cub: 'speed', cheetah: 'speed', lightning_cheetah: 'speed',
  inbox_zero: 'review', clean_week: 'review', long_memory: 'review', elephant_cat: 'review', old_friend: 'review',
  phoenix_cat: 'rescue', dragon_cat: 'rescue', never_give_up: 'rescue', iron_paws: 'rescue',
  nap_day: 'streak', rescued: 'rescue', nap_used: 'streak',
}

// One ribbon tail (the left one; the right is mirrored): x right, y down, V-cut at the end
export const RIBBON_TAIL = [[-0.42, 0.45], [-0.08, 0.45], [-0.2, 1.42], [-0.36, 1.26], [-0.58, 1.38]]

export function svgPath(pts, cx, cy, s) {
  return pts.map(([x, y], i) => `${i ? 'L' : 'M'}${(cx + x * s).toFixed(2)} ${(cy + y * s).toFixed(2)}`).join(' ') + 'Z'
}
