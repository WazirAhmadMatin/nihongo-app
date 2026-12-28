// How each kind of medal shines, and the GLSL that the coin (medalLight.js) and the shelf (medalFoil.js) share.
import { BADGE_FAMILY } from '../badges/frames'

// tint: its light, deep: the colour the light fades into (on a white card also the "ink" it is painted with)
// rainbow: how much of a hologram the foil is. The rest is for the light behind the coin.
export const LOOKS = {
  bronze: { tint: [1, .74, .42], deep: [.86, .4, .12], rainbow: 0, rays: .45, swirl: 0, petals: 0, embers: 1, stars: 0 },          // a fire's warmth, embers going up
  silver: { tint: [.86, .93, 1], deep: [.42, .56, .82], rainbow: .3, rays: .6, swirl: 0, petals: 0, embers: 0, stars: .5 },        // moonlight
  gold:   { tint: [1, .87, .45], deep: [.95, .6, .06], rainbow: .16, rays: 1, swirl: 0, petals: 0, embers: .5, stars: 0 },         // the sun
  sakura: { tint: [1, .72, .84], deep: [.93, .34, .58], rainbow: .4, rays: .25, swirl: 0, petals: 1, embers: 0, stars: .3 },       // a blossom that opens and closes
  secret: { tint: [.72, .66, 1], deep: [.36, .24, .78], rainbow: .7, rays: .1, swirl: 1, petals: 0, embers: 0, stars: 1 },         // a night sky
  legend: { tint: [1, .86, .5], deep: [.95, .52, .2], rainbow: .8, rays: 1, swirl: .4, petals: 0, embers: .6, stars: .8 },          // all of it
}
export const lookOf = (id, tier) => {
  const family = BADGE_FAMILY[id]
  return LOOKS[family === 'secret' || family === 'legend' ? family : tier] || LOOKS.gold
}

export const REFUSED = 'medalRefused'          // what the phone said when it refused a shader of the 3D medal, for the owner's page

export const TOOLS = `
float grain(vec2 p) { return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.55); }
float bell(float x) { return exp(-x * x); }
vec3 spectrum(float x) { return .5 + .5 * cos(6.2832 * (x + vec3(0., .33, .67))); }
// little points that flash one after another when the time or the angle changes. p: 1 = one grain
float glitter(vec2 p, float time, float lean) {
  vec2 cell = floor(p), v = fract(p) - .5 - (vec2(grain(cell + 3.), grain(cell + 7.)) - .5) * .5;
  float n = grain(cell), flash = max(0., sin(n * 40. + time * 1.9 + lean * 11.));
  flash *= flash; flash *= flash; flash *= flash;
  float cross_ = exp(-abs(v.x) * 26. - abs(v.y) * 7.) + exp(-abs(v.y) * 26. - abs(v.x) * 7.);
  return step(.7, n) * flash * flash * (exp(-dot(v, v) * 60.) + cross_ * .7);
}`

export const NOISE = `
float cloud(vec2 p) {
  vec2 i = floor(p), f = p - i; f = f * f * (3. - 2. * f);
  return mix(mix(grain(i), grain(i + vec2(1., 0.)), f.x), mix(grain(i + vec2(0., 1.)), grain(i + vec2(1., 1.)), f.x), f.y);
}`

// Light on the foil of a medal's face, painted over the picture. p: -1 to 1 on the face, y up. lean: how far it is turned.
// sweep: where the band of light is now, -1.6 to 1.6. Never so strong that the picture is hard to see.
export const FOIL = `
vec4 foil(vec2 p, float time, float lean, float sweep, vec3 tint, float rainbow) {
  float r = length(p), across = dot(p, vec2(.86, -.5));
  float band = bell((across - sweep) * 3.4), thin = bell((across - sweep + .46) * 12.) * .6;
  vec3 hue = spectrum(across * .75 + p.y * .3 + lean * 1.2);
  float film = rainbow * (.07 + .3 * band + .16 * smoothstep(.55, 1., r));
  float white = band * .34 + thin * .42 + .12 * smoothstep(.8, 1., r) * (.6 + .4 * dot(p, vec2(-.6, .8)));
  float star = glitter(p * 6.5 + 20., time, lean) * (.45 + .55 * band);
  float solid = clamp(film + white + star, 0., .85);
  vec3 color = (hue * film + mix(vec3(1.), tint, .3) * white + vec3(1.) * star) / max(film + white + star, 1e-3);
  return vec4(color, 1.) * solid * (1. - smoothstep(.96, 1., r));
}`
