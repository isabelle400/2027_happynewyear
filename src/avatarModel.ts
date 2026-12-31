import * as T from 'three'

export type Point = [number, number, number]
const unit: Point = [1,1,1]
const primitiveCache = new Map<string, T.BufferGeometry>()
const dyes = new Map<number, T.Color>()
const q = new T.Quaternion()
const euler = new T.Euler()
const p = new T.Vector3()
const v = new T.Vector3()
const n = new T.Matrix3()

function dye(hex: number) {
  let c = dyes.get(hex)
  if (!c) {
    c = new T.Color(hex)
    dyes.set(hex, c)
  }
  return c
}

function ellipsoid(n: number, power: number) {
  const key = n + '-' + power
  let g = primitiveCache.get(key)
  if (g) return g
  g = new T.SphereGeometry(1,n,Math.max(4,Math.ceil(n*.58)))
  if (power !== 1) {
    // Superellipsoids give us soft square edges for packages, boots and mittens.
    const pos = g.getAttribute('position'), norm = g.getAttribute('normal')
    const pow = (a: number, b: number) => Math.abs(a) < 1e-6 ? 0 : Math.sign(a)*Math.pow(Math.abs(a),b)
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i), y=pos.getY(i), z=pos.getZ(i)
      pos.setXYZ(i,pow(x,power),pow(y,power),pow(z,power))
      const normal=p.set(pow(x,2-power),pow(y,2-power),pow(z,2-power)).normalize()
      norm.setXYZ(i,normal.x,normal.y,normal.z)
    }
  }
  primitiveCache.set(key,g)
  return g
}

function transform(x:number,y:number,z:number,scale:Point,twist:number,turn:number,pitch:number) {
  const mat = new T.Matrix4()
  q.setFromEuler(euler.set(pitch,turn,twist,'YXZ'))
  return mat.compose(p.set(x,y,z),q,v.set(...scale))
}

// Every decorative piece contributes to one indexed mesh. A rigid bone per piece
// allows blinking, arm waving and articulated steps without per-button draw calls.
export class Figure {
  simple: boolean
  private readonly positions: number[]=[]
  private readonly normals: number[]=[]
  private readonly colors: number[]=[]
  private readonly uvs: number[]=[]
  private readonly indices: number[]=[]
  private readonly joints: number[]=[]
  private readonly matrices=[new T.Matrix4()]
  bone=0
  constructor(simple=false) { this.simple=simple }

  push(x:number,y:number,z:number,scale:Point=unit,twist=0,turn=0,pitch=0) {
    this.matrices.push(this.current.clone().multiply(transform(x,y,z,scale,twist,turn,pitch)))
  }
  pop() { this.matrices.pop() }
  get current() { return this.matrices[this.matrices.length-1] }

  private add(g:T.BufferGeometry,color:number,mat:T.Matrix4,repeatU:number,repeatV:number) {
    const index=this.positions.length/3
    const c=dye(color)
    const vertices=g.getAttribute('position'), normals=g.getAttribute('normal'), uv=g.getAttribute('uv')
    mat.premultiply(this.current)
    n.getNormalMatrix(mat)
    for(let i=0;i<vertices.count;i++){
      p.fromBufferAttribute(vertices,i).applyMatrix4(mat)
      v.fromBufferAttribute(normals,i).applyMatrix3(n).normalize()
      this.positions.push(p.x,p.y,p.z)
      this.normals.push(v.x,v.y,v.z)
      const occlusion = 1+Math.min(0,v.y)*.19
      this.colors.push(Math.round(c.r*occlusion*255),Math.round(c.g*occlusion*255),Math.round(c.b*occlusion*255))
      if(!this.simple) {
        this.uvs.push(uv.getX(i)*repeatU,uv.getY(i)*repeatV)
        this.joints.push(this.bone,0,0,0)
      }
    }
    if(g.index) {
      const source=g.index.array
      for(let i=0;i<source.length;i++)this.indices.push(source[i]+index)
    } else for(let i=0;i<vertices.count;i++)this.indices.push(i+index)
  }
  ball(x:number,y:number,z:number,a:number,b:number,d:number,color:number,twist=0,turn=0,pitch=0,power=1) {
    const size=Math.max(a,b,d)
    const seg=this.simple?(size>.28?8:5):(size>=.38?24:size>.23?15:size>.087?11:size>.032?9:7)
    this.add(ellipsoid(seg,power),color,transform(x,y,z,[a,b,d],twist,turn,pitch),Math.max(a,d)*9,b*5)
  }
  tube(points:Point[],radius:number,color:number) {
    const curve=new T.CatmullRomCurve3(points.map(point=>new T.Vector3(...point)))
    const geometry=new T.TubeGeometry(curve,this.simple?3:points.length*2,radius,this.simple?4:6,false)
    this.add(geometry,color,new T.Matrix4(),2,radius*9)
    geometry.dispose()
  }
  ring(x:number,y:number,z:number,a:number,b:number,r:number,color:number,pitch=0,turn=0,twist=0) {
    const geometry=new T.TorusGeometry(a,r,this.simple?4:7,this.simple?9:(a>.24?28:16))
    this.add(geometry,color,transform(x,y,z,[1,b/a,1],twist,turn,pitch),a*10,r*11)
    geometry.dispose()
  }
  // Follow the material of the head instead of floating a decal in front of it.
  patch(width:number,bottom:(x:number)=>number,top:(x:number)=>number,
        surface:(x:number,y:number)=>number,zOffset:number,color:number) {
    const g=new T.BufferGeometry()
    const xyz:number[]=[], uv:number[]=[], indices:number[]=[]
    for(let i=0;i<=16;i++) {
      const t=i/8-1, x=width*t
      const low=bottom(t), high=top(t)
      for(let j=0;j<4;j++){
        const y=low+(high-low)*j/3
        xyz.push(x,y,surface(x,y)+zOffset)
        uv.push(i/64,j/16)
        const k=i*4+j
        if(i<16&&j<3)indices.push(k,k+4,k+1,k+1,k+4,k+5)
      }
    }
    g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    g.setIndex(indices)
    g.computeVertexNormals()
    this.add(g,color,new T.Matrix4(),1,1)
    g.dispose()
  }
  // Profile ordered from bottom centre to top centre. The local Y axis is up.
  lathe(profile:[number,number][],color:number,depth=1,ribs=0) {
    const steps=this.simple?9:ribs?4*ribs:24
    const g=new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),steps)
    if(ribs && !this.simple){
      const coords=g.getAttribute('position')
      for(let i=0;i<coords.count;i++) {
        const factor=1+.018*Math.cos(Math.floor(i/profile.length)*Math.PI*.5)
        coords.setXYZ(i,coords.getX(i)*factor,coords.getY(i),coords.getZ(i)*factor)
      }
      g.computeVertexNormals()
    }
    this.add(g,color,transform(0,0,0,[1,1,depth],0,0,0),7,2)
    g.dispose()
  }
  finish() {
    const g = new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(this.positions,3))
    g.setAttribute('normal',new T.Float32BufferAttribute(this.normals,3))
    g.setAttribute('color',new T.Uint8BufferAttribute(this.colors,3,true))
    if(!this.simple){
      g.setAttribute('uv',new T.Float32BufferAttribute(this.uvs,2))
      g.setAttribute('skinIndex',new T.Uint8BufferAttribute(this.joints,4))
      const weights=new Uint8Array(this.joints.length)
      for(let i=0;i<weights.length;i+=4)weights[i]=255
      g.setAttribute('skinWeight',new T.Uint8BufferAttribute(weights,4,true))
    }
    g.setIndex(this.indices)
    g.boundingSphere=new T.Sphere(new T.Vector3(0,.97,0),1.28)
    return g
  }
}

// A tiny repeating herringbone texture for wool. Detailing lives in the mipmapped
// albedo rather than thousands of separate stitches on each player.
function yarn() {
  const width=128
  const data=new Uint8Array(width*width*4)
  let seed=472
  for(let y=0;y<width;y++)for(let x=0;x<width;x++){
    seed=Math.imul(seed,1664525)+1013904223|0
    const u=(x%8)/8
    const h=Math.cos((y/8+Math.abs(u-.5)*1.28)*Math.PI*2)
    const thread=231 + 12*h - 6*Math.cos(2*Math.PI*u) + (seed>>>28)*.7
    const offset=(y*width+x)*4
    data[offset]=data[offset+1]=data[offset+2]=Math.min(255,thread)
    data[offset+3]=255
  }
  const texture=new T.DataTexture(data,width,width)
  texture.wrapS=texture.wrapT=T.RepeatWrapping
  texture.generateMipmaps=true
  texture.minFilter=T.LinearMipmapLinearFilter
  texture.magFilter=T.LinearFilter
  texture.needsUpdate=true
  return texture
}

const fullMaterial=new T.MeshStandardMaterial({vertexColors:true,map:yarn(),roughness:.86,metalness:0})
const lowMaterial=new T.MeshLambertMaterial({vertexColors:true})

type Joint = [number, number, number, number]
export function puppet(model:Figure,layout:Joint[],scale=1) {
  const root=new T.Group()
  const body = new T.Group()
  body.scale.setScalar(scale)
  root.add(body)
  const geometry=model.finish()
  const bones=layout.map(()=>new T.Bone())
  let rig:T.Skeleton|undefined
  if(model.simple){
    body.add(new T.Mesh(geometry,lowMaterial))
  } else {
    const mesh=new T.SkinnedMesh(geometry,fullMaterial)
    layout.forEach(([parent,x,y,z],i)=>{
      bones[i].position.set(x,y,z)
      if(parent<0)mesh.add(bones[i])
      else {
        const source=layout[parent]
        bones[i].position.sub(p.set(source[1],source[2],source[3]))
        bones[parent].add(bones[i])
      }
    })
    rig=new T.Skeleton(bones)
    mesh.bind(rig)
    mesh.boundingSphere=geometry.boundingSphere!.clone()
    body.add(mesh)
  }
  const dispose=()=>{
    root.removeFromParent()
    geometry.dispose()
    rig?.dispose()
    body.clear()
  }
  return {root,body,bones,dispose}
}

