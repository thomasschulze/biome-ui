/** Limbs that move: a few tubes in one geometry, rebuilt on the CPU every frame. */
import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Vector3 } from 'three/webgpu'

export class Tubes {
  readonly geometry = new BufferGeometry()
  private readonly position: Float32Array
  private readonly normal: Float32Array
  private readonly tangent = new Vector3()
  private readonly side = new Vector3(1, 0, 0)
  private readonly up = new Vector3()
  private readonly points: Vector3[]
  private readonly count: number
  private readonly rows: number
  private readonly round: number

  /** `along` holds the share of the length (x), the angle (y) and the number of the tube (z) for the shader. */
  constructor(count: number, rows: number, round: number) {
    this.count = count
    this.rows = rows
    this.round = round
    const n = count * rows * (round + 1)
    this.position = new Float32Array(n * 3)
    this.normal = new Float32Array(n * 3)
    this.points = Array.from({ length: rows }, () => new Vector3())
    const along = new Float32Array(n * 3)
    const index: number[] = []
    for (let k = 0, v = 0; k < count; k++)
      for (let i = 0; i < rows; i++)
        for (let j = 0; j <= round; j++, v++) {
          along.set([i / (rows - 1), j / round, k], v * 3)
          if (i < rows - 1 && j < round) index.push(v, v + 1, v + round + 1, v + 1, v + round + 2, v + round + 1)
        }
    this.geometry.setAttribute('position', new BufferAttribute(this.position, 3).setUsage(DynamicDrawUsage))
    this.geometry.setAttribute('normal', new BufferAttribute(this.normal, 3).setUsage(DynamicDrawUsage))
    this.geometry.setAttribute('along', new BufferAttribute(along, 3))
    this.geometry.setIndex(index)
  }

  set(tube: number, at: (t: number, out: Vector3) => void, radius: (t: number) => number): void {
    const { rows, round, tangent, side, up, points } = this
    for (let i = 0; i < rows; i++) at(i / (rows - 1), points[i] as Vector3)
    let v = tube * rows * (round + 1) * 3
    for (let i = 0; i < rows; i++) {
      const p = points[i] as Vector3
      tangent.copy(points[Math.min(i + 1, rows - 1)] as Vector3).sub(points[Math.max(i - 1, 0)] as Vector3)
      if (tangent.lengthSq() < 1e-12) tangent.set(0, 1, 0)
      tangent.normalize()
      // The frame of the last ring, turned as little as possible.
      if (i === 0) side.set(1, 0, 0.13)
      side.addScaledVector(tangent, -side.dot(tangent))
      if (side.lengthSq() < 1e-6) side.set(0, 0.2, 1).addScaledVector(tangent, -tangent.z)
      side.normalize()
      up.crossVectors(tangent, side)
      const r = radius(i / (rows - 1))
      for (let j = 0; j <= round; j++, v += 3) {
        const a = (j / round) * Math.PI * 2
        const [c, s] = [Math.cos(a), Math.sin(a)]
        const [x, y, z] = [side.x * c + up.x * s, side.y * c + up.y * s, side.z * c + up.z * s]
        this.normal[v] = x
        this.normal[v + 1] = y
        this.normal[v + 2] = z
        this.position[v] = p.x + x * r
        this.position[v + 1] = p.y + y * r
        this.position[v + 2] = p.z + z * r
      }
    }
  }

  done(): void {
    const { position, normal } = this.geometry.attributes
    if (position) position.needsUpdate = true
    if (normal) normal.needsUpdate = true
  }
  get tubes(): number {
    return this.count
  }
}

export const bezier = (a: Vector3, b: Vector3, c: Vector3, d: Vector3, t: number, out: Vector3): Vector3 => {
  const s = 1 - t
  return out
    .set(0, 0, 0)
    .addScaledVector(a, s * s * s)
    .addScaledVector(b, 3 * s * s * t)
    .addScaledVector(c, 3 * s * t * t)
    .addScaledVector(d, t * t * t)
}
