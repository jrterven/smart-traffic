#version 300 es
precision highp float;
// materials
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in float surface;
layout(location=3) in vec2 uv;

uniform vec3 eye;
uniform vec4 view; // horizontal direction, sine and cosine of pitch
uniform vec2 scale;
uniform vec4 pose; // centre, cosine and sine of heading
uniform vec3 steering; // front axle position, hub offset, steer angle
uniform vec4 size;

out vec3 n, ray, local;
out vec2 st;
flat out int mat;

void main() {
  mat2 rotation = mat2(pose.z, pose.w, -pose.w, pose.z);
  local = position;
  mat = int(surface);
  n = normal;
  if ((mat==MAT_rim || mat==MAT_rubber) && local.x>0. && local.z<=2.*size.z) {
    vec2 hub = vec2(steering.x,sign(local.y)*steering.y);
    float s = sin(steering.z), c = cos(steering.z);
    mat2 steer = mat2(c,s,-s,c);
    local.xy = hub + steer*(local.xy-hub);
    n.xy = steer * n.xy;
  }
  vec3 p = vec3(pose.xy + rotation * local.xy, local.z);
  n.xy = rotation * n.xy;
  st = uv;
  if (eye.z == 0.) {
    // Orthographic tiles for the map. Positive Y points down.
    ray = vec3(0.,0.,1.);
    gl_Position = vec4(p.xy*vec2(1.,-1.)*scale, .5-p.z*.25, 1.);
  } else {
    ray = eye-p;
    float along = dot(-ray.xy, view.xy);
    float depth = along*view.w + ray.z*view.z;
    vec2 screen = vec2(ray.x*view.y-ray.y*view.x, along*view.z-ray.z*view.w);
    if (mat==MAT_halo) {
      // A light faces outward. Occlude its halo behind nearer vehicles.
      screen += (uv-.5)*1.68;
      depth -= .136;
    }
    gl_Position = vec4(screen*scale, depth-1., depth);
  }
}
