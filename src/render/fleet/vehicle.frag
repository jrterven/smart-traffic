#version 300 es
precision highp float;
// materials

in vec3 n, ray, local;
in vec2 st;
flat in int mat;
out vec4 result;

uniform vec3 paint;
uniform vec4 size;  // half length, half width, tire radius, spoke count
uniform vec4 motion; // wheel angle, brake, turn, ambient
uniform vec4 pose;
uniform bool transit;
uniform bool aero;

// Reflection field fixed in the street frame. The skyline breaks up the
// horizon band as the normal sweeps across curved sheet metal and glass.
vec3 environment(vec3 r) {
  float az = r.x*3. + r.y*2.;
  float row = floor(az*5.);
  float roof = .11+.18*fract(sin(row*14.2)*883.7);
  float edge = smoothstep(roof-.04,roof+.012,r.z);
  float stripe = smoothstep(.55,1.,sin(az*9.5));
  vec3 block = mix(vec3(.105,.155,.20),vec3(.25,.31,.335),stripe);
  vec3 sky = mix(vec3(1.,.985,.91),vec3(.29,.5,.75),smoothstep(.12,.95,r.z));
  vec3 reflection = mix(block,sky,edge);
  reflection += .26*smoothstep(.66,1.,sin(r.x*8.+r.y*9.+r.z*11.))*max(0.,r.z);
  return mix(vec3(.17,.165,.155),reflection,smoothstep(-.35,-.015,r.z));
}

vec3 wheel() {
  if (transit) {
    // Stamped steel rim with ten vents and a recessed hub.
    float theta = 6.2831853*st.x + motion.x;
    float vents = length(vec2(sin(5.*theta)*.15,st.y-.72));
    float metal = .57+.19*cos(theta*2.)+.07*sin(28.*st.y);
    metal *= mix(.16,1.,smoothstep(.082,.11,vents));
    if (st.y<.38) metal = .26+.18*cos(theta*10.);
    return vec3(.92,.96,1.)*metal;
  }
  // Anti-aliased split spokes over a recessed brake rotor.
  float t = (6.2831853*st.x + motion.x) * size.w;
  float r = st.y;
  if (aero) {
    if (size.w==10. || size.w==11.) {
      // Motion rotates the spokes over a fixed caliper on the S and X.
      float blade = fract(t/6.2831853+.12*r);
      float edge = abs(blade-.5);
      float aa = clamp(.45*fwidth(edge),.005,.12);
      float width = size.w==10. ? .218-.077*r : .245-.082*r;
      float metal = .165+.33*blade+.21*smoothstep(.58,.92,edge/width);
      metal *= .84+.26*sin(6.2831853*st.x);
      vec3 disc = vec3(.048+(.072+.022*cos(68.*r))*step(r,.803));
      if (size.w==10. && cos(6.2831853*st.x)<-.912 && r>.51 && r<.789)
        disc = vec3(.82,.052,.036);
      if (r<.246 || r>.938) return vec3(r<.14 ? .14 : .34);
      return mix(vec3(.94,.96,1.)*metal,disc,smoothstep(width-aa,width+aa,edge));
    }
    // Swept turbine blades and the pickup's straight, faceted wheel covers.
    bool angular = size.w == 7.;
    bool disc = size.w == 5.;
    float blade = fract(t/6.2831853 + (angular ? 0. : disc ? .17*r : .33*r*r));
    float edge = abs(blade-.5);
    float width = angular ? .33-.09*r : disc ? .475-.06*r : .334-.125*r;
    float aa = min(.13,.004+.42*fwidth(edge));
    float metal = angular ? .17+.11*step(.5,blade) : disc ? .15+.17*blade : .155+.33*blade;
    metal += (angular || disc ? .12 : .39)*smoothstep(width-.09,width,edge);
    metal = mix(metal,.063,smoothstep(width-aa,width+aa,edge));
    if (angular && r>.57 && r<.85 && edge<.1) metal = .056;
    if (r<.28) metal = r<.17 ? .127 : .22+.12*cos(t);
    if (r>.928) metal = angular || disc ? .135 : .39;
    return vec3(.9,.95,1.)*metal*(.82+.18*sin(6.2831853*st.x));
  }
  float a = abs(fract(t/6.2831853+.5)-.5);
  float w = max(.008,fwidth(a)*.45);
  float slot = abs(a-.093*r);
  float spoke = 1.-smoothstep(.049-w,.07+w,slot);
  float rim = max(smoothstep(.899,.937,r),1.-smoothstep(.206,.27,r));
  float shine = .42+.49*abs(sin(t*1.5+.41))+.26*sin(6.2831853*st.x);
  vec3 metal = vec3(.89,.93,1.) * shine;
  vec3 rotor = vec3(.08+.115*step(.34,r)+.02*sin(r*80.));
  vec3 c = mix(rotor,metal,spoke);
  c = mix(c,vec3(.77,.79,.84),rim);
  if (r<.12) c = vec3(.16,.17,.2);
  return c*(.55+.45*smoothstep(.0,.32,local.z));
}

void main() {
  vec3 V = normalize(ray);
  vec3 N = normalize(n+vec3(.000001));
  if (dot(N,V)<0.) N=-N;
  vec3 L = normalize(vec3(-.51,-.62,.94));
  vec3 R = reflect(-V,N);
  float day = motion.w;
  float l = max(0.,dot(N,L));
  float fresnel = pow(1.-max(0.,dot(N,V)),3.);
  float spec = max(0.,dot(R,L));
  vec3 env = environment(R);
  if (aero) {
    // Soften skyline reflections across the long unbroken glass and panels.
    vec3 band = mix(vec3(.13,.16,.19),vec3(.92,.97,1.),smoothstep(-.14,.32,R.z));
    band = mix(band,vec3(.28,.46,.68),smoothstep(.31,1.,R.z));
    env = mix(env,band,.82);
  }
  float ao = .55+.45*smoothstep(.08,.74,local.z);
  float key = (.51+.24*N.z+.37*l)*ao;
  float gloss = pow(spec,62.)*.51 + pow(spec,495.)*1.8;
  vec3 c;
  vec3 emission = vec3(0.);
  bool braking = motion.y>.5;
  if (mat==MAT_halo) {
    float facing = smoothstep(.0,.72,sign(local.x)*dot(V.xy,pose.zw));
    bool turn = motion.z*local.y>0.;
    bool front = local.x>0.;
    vec3 lamp = turn ? vec3(1.,.46,.018) : front ? vec3(.9,.955,1.) : vec3(1.,.052,.008);
    float power = turn ? .93 : front ? .76*(1.-day) : (braking ? .82-.47*day : .48*(1.-day));
    vec2 off = (st-.5)*2.;
    float glow = exp(-dot(off,off)*4.)*.6+exp(-dot(off,off)*56.)*.65;
    float a = facing*power*glow;
    result = vec4(lamp*a,a*.58);
    return;
  } else if (mat==MAT_shadow) {
    vec2 extent = size.xy;
    vec2 delta = abs(local.xy) - extent + .37;
    float contact = length(max(delta,0.)) + min(0.,max(delta.x,delta.y)) - .37;
    vec2 shift = vec2(.41,.48);
    vec2 offset = vec2(dot(shift,pose.zw),dot(shift,vec2(-pose.w,pose.z)));
    float shadow = length(max(abs(local.xy-offset) - extent + .36,0.))-.36;
    float alpha = .82*(1.-smoothstep(-.24,.225,contact)) + .34*day*(1.-smoothstep(-.18,.28,shadow));
    alpha = min(.9,alpha);
    result = vec4(vec3(.025,.024,.036)*alpha,alpha);
    return;
  } else if (mat==MAT_paint || mat==MAT_roof || mat==MAT_enamel) {
    vec3 albedo = mat==MAT_roof ? vec3(.044,.051,.063) : mat==MAT_enamel ? vec3(.88,.88,.851) : paint;
    float metallic = .27*(1.-smoothstep(.0,.94,max(albedo.r,max(albedo.g,albedo.b))));
    vec3 coat = albedo*(key+.18*pow(spec,9.));
    c = coat + (env-.24)*(.173+metallic*.43+fresnel*.25)*ao + gloss;
    c += vec3(.032,.038,.048)*N.z;
    if (aero && mat==MAT_paint) {
      if (size.w==7.) {
        // Broad satin reflections on flat stainless panels.
        float sheen = .16+.13*cos(local.x*1.93+R.x*3.2);
        c = paint*(.64+.19*l+.15*N.z+sheen)*ao + .095*env;
      } else {
        c += .084*pow(max(0.,1.-abs(R.z-.36)),8.)*ao;
        c *= .93;
      }
    }
  } else if (mat==MAT_display) {
    c = vec3(.1,.05,0.);
    emission = vec3(1.,.69,.14);
  } else if (mat>=MAT_aqua && mat<=MAT_yellow) {
    vec3 ink = mat==MAT_aqua ? vec3(.06,.86,.74) : mat==MAT_pink ? vec3(1.,.27,.56) :
      mat==MAT_blue ? vec3(.18,.37,.79) : mat==MAT_white ? vec3(1.) : vec3(1.,.78,.16);
    c = ink*(.54+.46*key) + env*.09 + gloss*.25;
  } else if (mat==MAT_glass || mat==MAT_screen || mat==MAT_darkGlass) {
    vec2 uv = st*2.-1.;
    if (aero && mat==MAT_screen) uv.y = -uv.y;
    float shade = 1.-smoothstep(.8,.99,max(abs(uv.x),abs(uv.y)));
    float reflection = .19+.52*fresnel+.175*st.y;
    c = vec3(.034,.057,.08)+reflection*env*vec3(.86,.94,1.) + gloss*.72;
    if (mat==MAT_screen) {
      // Headrests and a dark dashboard behind the curved windscreen.
      vec2 head = abs(vec2(abs(uv.x)-.51,min(0.,-uv.y-.23)))/vec2(.216,.36);
      float silhouette = 1.-smoothstep(.54,1.3,length(head));
      c *= 1.-.18*silhouette;
      c *= .44+.56*smoothstep(.07,.49,aero ? 1.-st.y : st.y);
      c += .018*smoothstep(.73,1.,cos(uv.x*8.+uv.y*4.));
    }
    c *= (.72+.28*shade)*(mat==MAT_darkGlass ? .55 : 1.);
    if (aero) {
      float sweep = local.x*.47+local.z*1.35+R.x*.87;
      float reflectionBand = smoothstep(.3,.96,sin(sweep*3.2));
      c = c*vec3(.77,.74,.69)+vec3(.074,.086,.105)*reflectionBand;
      if (mat==MAT_glass && local.x<0.) c *= .69;
    }
    if (transit) {
      // The high, tinted panes reflect the horizon above the dash.
      float band = smoothstep(.04,.71,st.y);
      c += (.08+.34*band)*env*vec3(.61,.83,.92);
      c += vec3(.054,.114,.138)*band;
      if (mat==MAT_screen) c += vec3(.06,.104,.12)*smoothstep(.04,.16,st.y);
    }
  } else if (mat==MAT_rim) {
    c = wheel();
  } else if (mat==MAT_chrome) {
    c = vec3(.24)+env*.78 + gloss;
  } else if (mat==MAT_headlight) {
    c = vec3(.84,.91,.965);
    emission = vec3(1.,.992,.938)*(1.14-day*.91);
  } else if (mat==MAT_stop) {
    c = vec3(.15,.027,.023);
    if (braking) emission=vec3(1.,.148,.054);
  } else if (mat==MAT_tail || mat==MAT_brake) {
    c = vec3(.52,.015,.025)*(.65+.7*key)+env*.063;
    emission = vec3(.42,.009,.004)*(1.15-day);
    if (mat==MAT_brake) emission += braking ? vec3(1.,.17,.054) : vec3(.42,.012,.003);
    if (braking) emission += vec3(.46,.015,.002);
  } else if (mat==MAT_blinker || mat==MAT_marker) {
    bool on = mat==MAT_marker || (motion.z*local.y>0.);
    if (!on) discard;
    c = vec3(.82,.42,.021);
    emission = vec3(1.,.48,.024);
  } else if (mat==MAT_plate) {
    float marking = step(.22,st.y)*step(st.y,.77)*step(.085,st.x)*step(st.x,.915)*step(.42,fract(st.x*8.));
    c = mix(vec3(.88,.89,.83),vec3(.1,.12,.14),marking);
  } else if (mat==MAT_grille) {
    float grille = smoothstep(.55,.86,sin(st.y*66.)*sin(st.x*122.));
    c = vec3(.048,.055,.066)+grille*.12;
  } else if (mat==MAT_rubber) {
    c = vec3(.063,.069,.078)*(.5+key)+vec3(.04)*l;
  } else {
    c = mat==MAT_seam ? paint*.28 : vec3(.036,.041,.048)+vec3(.085)*key+env*.066;
  }
  vec3 tint = mix(vec3(.218,.29,.42),vec3(1.),day);
  tint += vec3(.13,.022,-.065)*(1.-abs(day-.58))*step(.15,day)*step(day,.99);
  c = max(c,vec3(.022))*tint+emission;
  float haze = smoothstep(21.,115.,length(ray))*.41;
  result = vec4(mix(c,vec3(.72,.785,.86)*tint,haze),1.);
}
