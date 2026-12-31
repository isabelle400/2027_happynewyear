import * as THREE from 'three'
import { eachShell, fuse, random, type Shell } from './festivalTiming'

// A single program shared by all shells. The velocity, drag, residual heat
// and particle age are evaluated on the GPU, including the trailing embers.
const burstVertex = /* glsl */ `
  attribute vec4 detail;
  uniform vec3 tint;
  uniform vec3 anchor;
  uniform vec2 aim;
  uniform float age;
  uniform float radius;
  uniform float variation;
  uniform float style;
  uniform float pixels;
  uniform float aspect;
  varying vec4 light;
  varying float flare;

  void main(){
    float tail = detail.x;
    float phase = detail.y + variation;
    float spice = detail.z;
    float type = detail.w;
    float t = age;
    float scale = 2.0 * anchor.z / projectionMatrix[1][1];
    vec3 base = vec3(anchor.x * aspect, 0.5 - anchor.y, 0.) * scale;
    base.z -= anchor.z;
    vec3 p = base;
    vec3 col = tint;
    float intensity = 1.0;
    float size = 1.0;
    flare = 0.;

    if (type < 0.5) {
      // Sample the motion at successively earlier times for long curved tails.
      float trail = tail * min(t * .90, .41 + .36 * spice);
      float a = max(t - trail, 0.);
      vec3 v = position;
      if (style > 1.5) {
        // A peony with dense filaments and a contrasting outer corona.
        v.xy *= .82 + .18 * step(.43, spice);
      } else if (style > .5) {
        // A sweeping willow.
        v.y = .66 * v.y + .28;
        v.x *= 1.06;
      }
      float expansion = 1.0 - exp(-2.35 * a);
      vec3 shift = v * expansion;
      shift.xy += vec2(.029, style > .5 && style < 1.5 ? -.28 : -.155) * a * a;
      shift.xy += .055 * tail * tail * vec2(sin(31. * phase + tail * 99.), cos(phase * 44. - tail * 33.));
      p += shift * radius * scale;
      float pulse = .52 + .48 * sin(phase * 317. + a * 18. + tail * 62.);
      float twinkle = mix(.42, 1.1, pulse);
      float heat = 1. - smoothstep(.58 + spice * .40, 1.4 + spice * .96, t);
      float core = 1. - step(.0001, tail);
      intensity = heat * mix(.58, 1.26, core) * twinkle * pow(1.0 - tail, 1.4);
      col = mix(tint, vec3(1.,.69,.27), smoothstep(.5, 1.8, t) * .72);
      col = mix(col, vec3(1.,.94,.75), core * .43 + .23 * (1. - expansion));
      if (style > 1.5 && spice < .30) col = vec3(1.,.88,.42);
      size = (4.2 + 5. * core + 3. * spice) * (1. - .55 * tail) * (.8 + .4 * pulse);
      intensity *= 1.48 * smoothstep(.015, .10, t);
    } else if (type < 1.5) {
      // The initial flash and a softer halo of lingering coloured smoke.
      size = 152. + 206. * min(1., max(0., t));
      intensity = .52 * exp(-max(t,0.) * 13.) + .085 * (1. - smoothstep(.1,1.6,t));
      flare = 1.;
    } else {
      // Rocket and its tapered tail. Let the heat die off after ignition.
      float a = t - .35 * tail;
      float r = clamp(1.0 + a / ${fuse}, 0.0, 1.0);
      float curve = r * (1.6 - .6 * r);
      p.xy += vec2(aim.x * aspect, anchor.y - aim.y) * (1. - curve) * scale;
      p.x += .0015 * sin(phase * 92. + r * 41.) * tail * scale;
      col = mix(tint, vec3(1.,.86,.41),.8);
      intensity = (1. - tail) * (.21 + .49 * spice) * smoothstep(0.,.27,r) * (1.-smoothstep(-.02,.055,a));
      size = tail < .002 ? 18.0 : 5.6;
    }
    gl_Position = projectionMatrix * vec4(p, 1.);
    gl_PointSize = clamp(size * pixels / 880., 1.4, 510.);
    light = vec4(col, intensity);
  }
`

const glowFragment = /* glsl */ `
  varying vec4 light;
  varying float flare;
  void main() {
    vec2 uv = gl_PointCoord * 2. - 1.;
    float d = dot(uv,uv);
    if(d>1.) discard;
    float v = exp(-d*4.6) * .38 + exp(-d*19.);
    if (flare > .5) v = exp(-d * 5.) * .41 + exp(-d*175.) * 1.6;
    gl_FragColor = vec4(light.rgb, min(1., light.a * v));
    #include <colorspace_fragment>
  }
`

function shellGeometry() {
  const rng = random(705)
  const vectors: number[] = []
  const details: number[] = []
  const g = new THREE.BufferGeometry()
  // Unit sphere, evenly distributed into a golden angle spiral. The outer
  // ring uses fewer deep sparks to balance the projected centre density.
  for (let i = 0; i < 126; i++) {
    const az = 2.39996323 * i + rng() * .096
    const z = rng() * 2 - 1
    const r = Math.sqrt(1 - z * z) * (.81 + rng() * .25)
    const phase = rng(), spice = rng()
    for (let j = 0; j < 20; j++) {
      vectors.push(r * Math.sin(az), r * Math.cos(az), z * .65)
      details.push((j / 20) ** 1.52, phase, spice, 0)
    }
  }
  // Halo and pre-ignition spark train have their own draw ranges.
  const halo = vectors.length / 3
  vectors.push(0, 0, 0)
  details.push(0, 0, 0, 1)
  for (let i = 0; i < 85; i++) {
    vectors.push(0, 0, 0)
    details.push(i / 85, rng(), rng(), 2)
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(vectors, 3))
  g.setAttribute('detail', new THREE.Float32BufferAttribute(details, 4))
  const flying = new THREE.BufferGeometry()
  const small = new THREE.BufferGeometry()
  for (const geo of [flying, small]) {
    geo.setAttribute('position', g.getAttribute('position'))
    geo.setAttribute('detail', g.getAttribute('detail'))
  }
  flying.setDrawRange(halo + 1, 85)
  small.setDrawRange(halo - 70 * 20, 70 * 20 + 1)
  g.setDrawRange(0, halo + 1)
  return { full: g, small, flying }
}

const additive = {
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  toneMapped: false,
} as const

function shellMaterial() {
  return new THREE.ShaderMaterial({
    ...additive,
    vertexShader: burstVertex, fragmentShader: glowFragment,
    uniforms: {
      age: { value: 0 }, radius: { value: 0 }, variation: { value: 0 },
      aspect: { value: 1 }, pixels: { value: 1 }, style: { value: 0 },
      tint: { value: new THREE.Color() },
      anchor: { value: new THREE.Vector3() },
      aim: { value: new THREE.Vector2() },
    }
  })
}

// Vector strokes keep the lettering independent of font downloads and the
// operating system. Dimensions are in units of cap height, y measured up.
type Glyph = [number, ...number[][]]
const glyphs: Record<string, Glyph> = {
  H: [.72, [0,0, 0,1], [.72,0, .72,1], [0,.51, .72,.51]],
  A: [.81, [0,0, .38,1, .43,1, .81,0], [.14,.36, .67,.36]],
  P: [.7, [0,0, 0,1, .42,1, .58,.965, .67,.88, .7,.73, .67,.60, .58,.515, .42,.48, 0,.48]],
  Y: [.81, [0,1, .405,.5, .81,1], [.405,.5, .405,0]],
  N: [.73, [0,0, 0,1, .73,0, .73,1]],
  E: [.64, [.64,1, 0,1, 0,0, .64,0], [0,.5, .57,.5]],
  W: [1.12, [0,1, .26,0, .30,0, .56,.83, .82,0, .86,0, 1.12,1]],
  R: [.72, [0,0, 0,1, .42,1, .58,.965, .67,.88, .7,.73, .67,.60, .58,.515, .42,.48, 0,.48], [.36,.48, .72,0]],
  ' ': [.16],
}

function letterGeometry() {
  const rng = random(2711)
  const positions: number[] = []
  const details: number[] = []
  const tracking = .255
  function line(words: string, y: number) {
    const letters = [...words].map(l => glyphs[l])
    const width = letters.reduce((sum, [w]) => sum + w + tracking, -tracking)
    let left = -width / 2
    for (const [w, ...strokes] of letters) {
      for (const path of strokes) {
        for (let j = 0; j < path.length - 2; j += 2) {
          const dx = path[j + 2] - path[j], dy = path[j + 3] - path[j + 1]
          const steps = Math.ceil(Math.hypot(dx,dy) * 65)
          for (let k = 0; k < steps; k++) {
            for (let dust = 0; dust < 3; dust++) {
              const spread = [.025, .082, .20][dust]
              const x1 = left + path[j] + dx * (k / steps) + spread * (rng() - .5)
              const y1 = y + path[j+1] + dy * (k / steps) + spread * (rng() - .5)
              positions.push(x1, y1, .9 * (rng() - .5))
              details.push(rng(), dust, rng(), rng())
            }
          }
        }
      }
      left += w + tracking
    }
  }
  line('HAPPY', .16)
  line('NEW YEAR', -1.16)
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setAttribute('detail', new THREE.Float32BufferAttribute(details, 4))
  return geo
}


const letterVertex = /* glsl */ `
  attribute vec4 detail;
  uniform float age;
  uniform float motion;
  uniform float aspect;
  uniform float pixels;
  varying vec4 light;
  varying float star;
  void main(){
    float key = detail.x;
    float dust = detail.y;
    float flicker = detail.z;
    float speed = detail.w;
    float a = age;
    float progress = smoothstep(1.22 + .28 * key, 2.02 + .12 * flicker, a);
    float fall = max(0., a - 14.63 - .78 * flicker);
    float heat = mix(.76, .68 + .32 * sin(a * (4. + 4. * speed) + key * 211.), motion);
    float cap = min(.098, .135 * aspect);
    float w = min(.104, .108 * aspect);
    vec3 p = position;
    p.xy += .007 * motion * dust * vec2(sin(a * 1.8 + 67. * flicker), cos(a * 1.54 + 57. * key));
    p.xy *= vec2(w,cap);
    p.y += .293;
    p.z *= cap;
    vec3 source = vec3(.15 * sign(position.x), -.03, .15 + .05 * key);
    p = mix(source,p,mix(1.,progress,motion));
    p.y += (1. - progress) * progress * (.24 + speed * .55) * motion;
    p.y -= fall * fall * .16 * motion;
    p.x += fall * (flicker-.5) * .075 * motion;
    float z = 16.;
    float scale = 2. * z / projectionMatrix[1][1];
    // Construct targets in perspective space, including a small depth spread.
    p.xy *= 1. - p.z * scale / z;
    gl_Position = projectionMatrix * vec4(p * scale - vec3(0., 0., z), 1.);
    float alpha = .8;
    float grain = .108;
    vec3 col = vec3(1., .48, .055);
    if (dust > 1.5) {
      grain = .086;
      alpha = .44 * heat;
    } else if (dust > .5) {
      grain = .132;
      alpha = .66 * heat;
    } else {
      col = vec3(1.,.81,.32);
    }
    float sparkle = max(0.,sin(a * 4. + key * 83.));
    star = step(.96,flicker) * motion;
    if (star > .5) {
      col = vec3(1.,.89,.56);
      grain = .21 + .30 * sparkle;
      alpha = .36 + .64 * sparkle;
    }
    alpha *= smoothstep(1.25, 2.04, a) * (1. - smoothstep(.0,1.3,fall));
    // Small phones retain open counters inside the letters.
    float diameter = cap * pixels;
    alpha *= clamp(diameter / 62., .58, 1.);
    gl_PointSize = max(2., diameter * grain);
    light = vec4(col,alpha);
  }
`
const letterFragment = /* glsl */ `
  varying vec4 light;
  varying float star;
  void main(){
    vec2 u = abs(gl_PointCoord - .5) * 2.;
    float d = dot(u,u);
    if(d>1.) discard;
    float k = exp(-d*21.) + .25 * exp(-d*4.);
    if(star>.5) {
      float ray = pow(max(0.,1.-min(u.x,u.y)),38.) * (1. - sqrt(d));
      k = exp(-d*97.) + 1.45 * ray;
    }
    gl_FragColor = vec4(light.rgb,light.a * k);
    #include <colorspace_fragment>
  }
`

function snowField() {
  const count = 2400
  const rng = random(1227)
  const pos = new Float32Array(count * 3)
  for (let n = 0; n < pos.length; n++) pos[n] = rng()
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  const material = new THREE.ShaderMaterial({
    uniforms: { now: { value: 0 }, pixels: { value: 1 } },
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    vertexShader: /* glsl */ `
      uniform float now;
      uniform float pixels;
      varying float opacity;
      void main() {
        float t = now;
        float seed = position.x * 193.;
        // A toroidal volume, stationary with respect to the village. Fade at
        // the boundary so camera movement never reveals the wrapping seam.
        vec3 point = position * vec3(32.,19.,32.);
        point.y -= t * (.52 + .56 * position.z);
        point.x += t * .19 + sin(.71 * t + seed) * .62;
        point.z += .41 * cos(t * .57 + seed);
        point.xz = mod(point.xz - cameraPosition.xz + 16.,32.) - 16.;
        opacity = 1. - smoothstep(11.,15.9,length(point.xz));
        point.xz += cameraPosition.xz;
        point.y = mod(point.y,19.);
        opacity *= smoothstep(0.,.5,point.y) * (1. - smoothstep(16.,19.,point.y));
        vec4 eye = viewMatrix * vec4(point,1.);
        float distanceZ = -eye.z;
        opacity *= smoothstep(.62,2.0,distanceZ) * (.42 + .48 * position.y);
        gl_Position = projectionMatrix * eye;
        gl_PointSize = clamp((.018 + position.x * .037) * pixels / max(.5,distanceZ),1.5,16.);
      }
    `,
    fragmentShader: /* glsl */ `
      varying float opacity;
      void main() {
        float q = 2. * length(gl_PointCoord - .5);
        if(q>1.) discard;
        gl_FragColor = vec4(.95,.985,1.,(1.-smoothstep(.1,1.,q)) * opacity);
        #include <colorspace_fragment>
      }
    `,
  })
  return new THREE.Points(geometry, material)
}

const palette = [0xff982c, 0xff2153, 0x48ffdf, 0xce57ff, 0xffcc42, 0xff6633, 0x53afff]
const opening = [
  // Relative x, y from top, radius in units of screen height, palette index.
  [-.318, .155, .208, 0],
  [ .318, .166, .201, 1],
  [-.073, .23, .142, 2],
  [ .18, .30, .161, 4],
  [-.37, .32, .126, 1],
  [ .41, .33, .106, 2],
  [-.34, .13, .158, 0],
  [ .322, .14, .176, 1],
  [-.405, .324, .112, 2],
]

function layout(shot: Shell, aspect: number, material: THREE.ShaderMaterial) {
  const { id, peak } = shot
  const next = random(id * 137 + 408)
  const sign = id % 2 ? 1 : -1
  const title = peak < 16.5
  const xLimit = Math.min(.47, .345 / aspect)
  let x = (next() - .5) * .79
  let y = .104 + next() * .296
  let r = .092 + next() * .125
  let color = Math.floor(next() * palette.length)
  if (id < opening.length) {
    ;[x,y,r,color] = opening[id]
    x = Math.sign(x) * Math.min(.435, Math.abs(x) * Math.min(1.4, Math.max(1., 1.6/aspect)))
  } else if (title) {
    x = sign * (.29 + .118 * next())
    y = .095 + .19 * next()
    r *= 1.13
    if (xLimit > .30) {
      x = sign * (.24 + next() * .16)
      y = id % 3 === 0 ? .075 : .417
    }
  }
  // Avoid obscuring the two central rows during the first salvo.
  if (title && peak > 1.8 && aspect < 1.28) {
    y = id % 2 === 0 ? .084 : .415
    r *= .68
  }
  const u = material.uniforms
  u.tint.value.setHex(palette[color])
  u.anchor.value.set(x, y, 29 + 8 * next())
  u.aim.value.set((next() - .5) * .18, .63 + .08 * next())
  u.radius.value = r * Math.min(1.04, .55 + .34 * aspect)
  u.style.value = id % 4 === 0 ? 1 : id % 3 === 0 ? 2 : 0
  u.variation.value = next()
}

export function createFestival(scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
  const group = new THREE.Group()
  group.name = 'Winter festival'
  scene.add(group)
  const snow = snowField()
  const geos = shellGeometry()
  const title = new THREE.Points(letterGeometry(), new THREE.ShaderMaterial({
    ...additive, depthTest: false, vertexShader: letterVertex, fragmentShader: letterFragment,
    uniforms: {
      age: { value: 0 }, motion: { value: 1 }, aspect: { value: 1 }, pixels: { value: 1 },
    },
  }))
  const resolution = new THREE.Vector2()
  function add(point: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>, order: number) {
    point.frustumCulled = false
    point.renderOrder = order
    point.onBeforeRender = renderer => {
      point.material.uniforms.pixels.value = renderer.getDrawingBufferSize(resolution).y
    }
    group.add(point)
  }
  add(snow, 10)
  add(title, 15)
  title.visible = false
  const shells = Array.from({ length: 14 }, () => {
    const points = new THREE.Points(geos.full, shellMaterial())
    add(points, 8)
    points.visible = false
    return { points, id: -1, aspect: -1 }
  })
  let stamp = 0
  let count = 0
  function show(shot: Shell) {
    const slot = shells[shot.id % shells.length]
    const { points } = slot
    const u = points.material.uniforms
    if (shot.id !== slot.id || slot.aspect !== camera.aspect) {
      layout(shot, camera.aspect, points.material)
      slot.aspect = camera.aspect
      slot.id = shot.id
    }
    const age = stamp - shot.peak
    u.age.value = age
    u.aspect.value = camera.aspect
    points.geometry = age < 0 ? geos.flying : camera.aspect < .9 || count >= 7 ? geos.small : geos.full
    points.visible = true
    count++
  }

  return {
    update(time: number, _delta: number, secondsFromMidnight: number, reduced: boolean) {
      stamp = secondsFromMidnight
      snow.visible = !reduced
      snow.geometry.setDrawRange(0, camera.aspect < .9 ? 1600 : 2400)
      snow.material.uniforms.now.value = time
      title.visible = stamp >= 1.25 && stamp <= 16.75
      if (title.visible) {
        const u = title.material.uniforms
        u.age.value = stamp
        u.motion.value = reduced ? 0 : 1
        u.aspect.value = camera.aspect
      }
      for (const { points } of shells) points.visible = false
      count = 0
      if (!reduced) eachShell(stamp, show)
    },
    dispose() {
      group.removeFromParent()
      snow.geometry.dispose()
      title.geometry.dispose()
      snow.material.dispose()
      title.material.dispose()
      for (const g of Object.values(geos)) g.dispose()
      for (const { points } of shells) points.material.dispose()
      group.clear()
    },
  }
}
