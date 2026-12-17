// Coordinates in metres, +X forward, +Y passenger side, +Z up.
// The last two attributes are local UVs for glazing, lamps and wheel faces.
export const material = {
  paint: 0, trim: 1, chrome: 2, glass: 3, screen: 4, roof: 5, rubber: 6,
  rim: 7, headlight: 8, tail: 9, blinker: 10, plate: 11, grille: 12,
  enamel: 13, shadow: 14, marker: 15, darkGlass: 16, seam: 17, brake: 18,
  stop: 19, halo: 20,
  aqua: 21, pink: 22, blue: 23, white: 24, yellow: 25, display: 26,
} as const
export const stride = 9
export type Point = [number, number, number]
export type Surface = (u: number, v: number) => Point
export const mix = (x: number, y: number, t: number) => x + (y - x) * t

// Each patch shares vertices internally, with its own normals at creases.
export class Mesh {
  vertices: number[] = []
  indices: number[] = []

  patch(mat: number, nx: number, ny: number, pos: Surface) {
    const start = this.vertices.length / stride
    const row = nx + 1
    const data = this.vertices
    for (let j = 0; j <= ny; j++) {
      for (let i = 0; i <= nx; i++) {
        const u = i/nx, v = j/ny
        const [x,y,z] = pos(u,v)
        data.push(x,y,z,0,0,0,mat,u,v)
        const k = start + row*j+i
        if (i && j) this.indices.push(k-row-1,k-row,k,k-row-1,k,k-1)
      }
    }
    for (let j = 0; j <= ny; j++) {
      for (let i = 0; i <= nx; i++) {
        const k = (start + row*j+i) * stride
        const a = i ? k-stride : k, b = i===nx ? k : k+stride
        const c = j ? k-row*stride : k, d = j===ny ? k : k+row*stride
        const x = data[b]-data[a], y = data[b+1]-data[a+1], z = data[b+2]-data[a+2]
        const p = data[d]-data[c], q = data[d+1]-data[c+1], r = data[d+2]-data[c+2]
        const dx = y*r-z*q, dy = z*p-x*r, dz = x*q-y*p
        const size = Math.hypot(dx,dy,dz) || 1
        data[k+3] = dx/size
        data[k+4] = dy/size
        data[k+5] = dz/size
      }
    }
  }

  // A plinth with a rolled lip, e.g. a mirror, raised roof rail or spoiler.
  oval(mat: number, x: number, y: number, z: number, a: number, b: number, h: number) {
    this.patch(mat, 12, 6, (u,v) => {
      const t = 2*Math.PI*u, p = Math.PI*(v-0.5)*0.99
      return [x + a*Math.cos(p)*Math.cos(t), y + b*Math.cos(p)*Math.sin(t), z + h*Math.sin(p)]
    })
  }

  box(mat: number, x: number, y: number, z: number, length: number, width: number, height: number) {
    const a = length/2, b = width/2, h = height/2
    for (const sign of [-1,1]) {
      this.patch(mat,1,1,(u,v) => [x+sign*a, y+(2*u-1)*b, z+(2*v-1)*h])
      this.patch(mat,1,1,(u,v) => [x+(2*u-1)*a, y+sign*b, z+(2*v-1)*h])
      this.patch(mat,1,1,(u,v) => [x+(2*u-1)*a, y+(2*v-1)*b, z+sign*h])
    }
  }
}
