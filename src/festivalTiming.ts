// The show is a function of the shared clock. A late joiner gets exactly the
// same active shells as a player who has been here from the start.
export const fuse = 0.94
export const life = 2.36
export type Shell = { id: number; peak: number }

export function random(seed: number) {
  let n = seed | 0
  return () => {
    n = (n + 0x6d2b79f5) | 0
    let x = Math.imul(n ^ (n >>> 15), 1 | n)
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296
  }
}

const rng = random(2027)
const peaks = [0, 0.17, 0.55, 0.9, 1.16, 1.6, 2, 2.22, 2.58]
for (let t = 3; t < 55; t += (t<17 ? 0.225 : 0.37) + rng() * (t<17 ? 0.126 : 0.34)) peaks.push(t)
for (let t = 55.3; t < 60; t += 0.27) peaks.push(t)

const score = peaks.map((peak, id) => ({ id, peak }))
const encore: Shell = { id: 0, peak: 0 }

export function eachShell(t: number, visit: (shell: Shell) => void) {
  if (t < 0 || !Number.isFinite(t)) return
  if (t < 63) {
    for (const shot of score) {
      if (shot.peak > t + fuse) break
      if (shot.peak + life >= t) visit(shot)
    }
  } else {
    const index = Math.floor((t - 63) / 8)
    encore.id = score.length + index
    encore.peak = 64 + index * 8
    if (t >= encore.peak - fuse && t <= encore.peak + life) visit(encore)
  }
}
