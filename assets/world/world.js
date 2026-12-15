/* COPY of deck/show/skins/main/world/world.js (the deck is the source of truth: re-copy from there, never edit here). Loaded by the standalone screen only (screen.js, mountSky), never by phones or the embed. */
(() => {
  // world/src/shaders.js
  var HASH = `
uint pcg(uint v){ uint s = v*747796405u + 2891336453u; uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
float h(uint i, uint k){ return float(pcg(i*16u + k)) * (1.0/4294967295.0); }
`;
  var PARTICLE_VS = `#version 300 es
precision highp float; precision highp int;
uniform highp sampler2D uFromP; uniform highp sampler2D uFromA;
uniform highp sampler2D uToP;   uniform highp sampler2D uToA;
uniform int uTexW;
uniform mat4 uViewProj; uniform mat4 uView;
uniform float uTime, uDrift, uT0, uStagger, uDurMin, uDurVar, uSwirl;
uniform vec4 uLinesF[10]; uniform vec4 uLinesT[10];
uniform vec4 uChartF; uniform vec4 uChartT;      // x0, x1, yBase, yScale (world)
uniform float uRevealF, uRevealT, uRelaxF, uRelaxT;
uniform vec4 uPulse[4];                           // origin xyz, t0
uniform float uPulseS[4];
uniform vec4 uBurst;                              // centre xyz, amount
uniform float uString; uniform float uTravZ, uToZ;
uniform vec4 uVia; uniform vec3 uViaSpread; uniform float uFlightGlow; uniform float uArriveDim;
uniform vec3 uMatterTint; uniform vec3 uMatterAlt; uniform float uMatterMix;
uniform float uTint, uDim, uGain, uFocus, uAperture, uPxScale, uDist, uSizeMul; uniform vec2 uPoleW;
uniform vec4 uZones[24]; uniform float uZoneW[24];
out vec3 vCol; out float vSoft;
${HASH}
vec3 flow(vec3 p, float t){
  float s = 0.0021;
  return vec3(sin(p.y*s*1.3 + t*0.23) + sin(p.z*s*0.7 - t*0.13 + 1.7),
              sin(p.z*s*1.1 + t*0.17 + 2.1) + sin(p.x*s*0.9 + t*0.11),
              sin(p.x*s*1.2 - t*0.19 + 0.5) + sin(p.y*s*0.8 + t*0.15 + 3.0));
}
float herm(float p0, float p1, float m0, float m1, float u){
  float u2=u*u, u3=u2*u;
  return (2.0*u3-3.0*u2+1.0)*p0 + (u3-2.0*u2+u)*m0 + (-2.0*u3+3.0*u2)*p1 + (u3-u2)*m1;
}
float curveY(vec4 L, float s){
  float mid = (L.z - L.x)*0.5;
  if (s < 0.5) return herm(L.x, L.y, (L.y-L.x), mid, s*2.0);
  return herm(L.y, L.z, mid, (L.z-L.y), s*2.0-1.0);
}
// evaluates a formation's home position for particle id at time t
vec3 evalHome(vec4 P, vec4 A, uint id, bool isTo, out float bright, out float cls, out float vis){
  float m = floor(A.x); float prm = fract(A.x);
  cls = floor(P.w*0.5); bright = P.w - cls*2.0; vis = 1.0;
  vec3 p = P.xyz;
  float ph = h(id, 9u)*6.2831;
  vec3 wob = vec3(sin(uDrift*0.7+ph), cos(uDrift*0.53+ph*1.3), sin(uDrift*0.41+ph*0.7));
  if (m > 5.5) {                       // ordered static (mode 6): A.y = drift amplitude, A.z = sweep order
    p += flow(p, uDrift)*A.y + wob*A.y*0.35;
  } else if (m < 0.5) {                       // static + drift (A.y = amplitude)
    p += flow(p, uDrift)*A.y + wob*A.y*0.35;
  } else if (m < 1.5) {                // orbit about centre A.yzw
    float w = (prm - 0.5)*0.9;
    vec2 r = p.xy - A.yz; float rl = length(r);
    float a = w*uDrift*(220.0/(90.0 + rl));
    float c = cos(a), s = sin(a);
    p.xy = A.yz + vec2(c*r.x - s*r.y, s*r.x + c*r.y);
    p += wob*3.0;
  } else if (m < 2.5) {                // chart stream: A.y line, A.z phase, A.w speed
    int li = int(A.y + 0.5);
    vec4 L = isTo ? uLinesT[li] : uLinesF[li];
    vec4 C = isTo ? uChartT : uChartF;
    float rev = isTo ? uRevealT : uRevealF;
    float s = fract(A.z + uDrift*A.w);
    float lineRev = clamp(rev*1.25 - L.w*0.25, 0.0, 1.0);
    vis = smoothstep(lineRev, lineRev - 0.04, s) ;
    if (lineRev >= 0.999) vis = 1.0;
    p = vec3(mix(C.x, C.y, s), C.z + curveY(L, s)*C.w, 0.0) + P.xyz;
    p.y += sin(s*40.0 + uDrift*1.3 + ph)*1.2;
    bright *= 0.55 + 0.45*smoothstep(0.0, 0.08, s)*smoothstep(1.0, 0.92, s);
  } else if (m < 3.5) {                // glyph: relax towards A.yzw unless edge
    float edge = step(0.4, prm);
    float relax = isTo ? uRelaxT : uRelaxF;
    float rr = clamp(relax*1.6 - h(id, 10u)*0.6, 0.0, 1.0);
    rr = rr*rr*(3.0-2.0*rr)*(1.0-edge);
    vec3 dst = A.yzw + flow(A.yzw, uDrift)*26.0 + wob*10.0;
    p = mix(p + wob*0.6, dst, rr);
    cls = rr > 0.5 ? 0.0 : 5.0;          // 5 = gathering glyph: never masked          // a glyph point is part of the title (unmasked) until it relaxes away
    float gl = pow(0.5 + 0.5*sin(uTime*1.7 + ph*7.0), 8.0);
    float keep = step(0.7, prm);         // words: a few stars stay inside the strokes and settle, dimmer
    bright *= mix(1.0, mix(mix(0.55, 0.0, smoothstep(0.0, 0.6, relax)), mix(1.0, 0.38, smoothstep(0.0, 0.6, relax)), keep), edge);
    if (keep > 0.5) cls = 5.0;
  } else if (m > 4.5) {                // string: A.y = position along the string (0..1)
    float s = A.y; float env = sin(3.14159*s);
    float k1 = sin(3.14159*s*3.0 + uDrift*0.6)*0.6 + sin(3.14159*s*7.0 - uDrift*0.9)*0.4;
    p.y += uString*env*k1*(0.55 + 0.45*sin(uTime*13.0 + s*23.0));
    p.y += env*sin(3.14159*s*2.0 + uDrift*0.35)*5.0;
    p += wob*1.5;
  } else {                             // flow ribbon: A.y x0, A.z length, A.w speed
    float s = fract(h(id, 11u) + uDrift*A.w);
    float x = A.y + s*A.z;
    p.x = x;
    p.y += sin(x*0.0042 + uDrift*0.55 + P.z*0.004)*26.0 + sin(x*0.011 - uDrift*0.9)*7.0;
    p.z += cos(x*0.003 + uDrift*0.4)*40.0;
    bright *= sin(3.14159*s);
  }
  return p;
}
float easeFlight(float p){
  float q = p < 0.5 ? 4.0*p*p*p : 1.0 - pow(-2.0*p + 2.0, 3.0)*0.5;
  return q;   // no overshoot: nothing ever reverses
}
void main(){
  int idx = gl_VertexID; uint id = uint(idx);
  ivec2 tc = ivec2(idx % uTexW, idx / uTexW);
  vec4 FP = texelFetch(uFromP, tc, 0), FA = texelFetch(uFromA, tc, 0);
  vec4 TP = texelFetch(uToP, tc, 0),   TA = texelFetch(uToA, tc, 0);
  float ba, ca, va, bb, cb, vb;
  vec3 a = evalHome(FP, FA, id, false, ba, ca, va);
  vec3 b = evalHome(TP, TA, id, true, bb, cb, vb);
  bool cosm = cb > 3.5 && cb < 4.5;          // far stars (class 4; 5 = gathering glyph) travel with the camera (they barely move)
  if (cosm) { ca = 0.0; cb = 0.0; a.z -= uTravZ; b.z -= uTravZ; }
  else b.z -= uToZ;                           // a section's new matter waits ahead, in the distance
  float r1 = h(id, 1u), r2 = h(id, 2u);
  // a gather into words: glyphs assemble in reading order, spines first (the order rides in fract of the relax depth)
  bool gath = cb > 4.5 && floor(TA.x) > 2.5 && floor(TA.x) < 3.5;
  float ord = gath ? fract(TA.w) : 0.0;
  if (gath) { r1 = ord*0.85 + r1*0.15; r2 = r2*0.4; }
  if (floor(TA.x) > 5.5) r1 = TA.z;                    // mode 6: an ordered sweep (A.z = order)
  float p = clamp((uTime - uT0 - r1*uStagger)/(uDurMin + r2*uDurVar), 0.0, 1.0);
  float e = easeFlight(p);
  vec3 pos = mix(a, b, e);
  if (gath) {                                          // streams: paths converge early and bend round the pole into the word
    vec2 rp0 = mix(a.xy, b.xy, 0.5) - uPoleW; vec3 tg = vec3(-rp0.y, rp0.x, 0.0)/max(length(rp0), 1.0);
    float L0 = length(b - a);
    vec3 c = mix(a, b, 0.72) + tg*min(L0*0.2, 420.0) + vec3(h(id,3u)-0.5, h(id,4u)-0.5, 0.0)*min(L0*0.05, 60.0);
    float u = e; pos = (1.0-u)*(1.0-u)*a + 2.0*(1.0-u)*u*c + u*u*b;
  }
  if (uVia.w > 0.0) {                  // plate change: matter travels with the camera through a shared current
    vec3 c = uVia.xyz + (vec3(h(id,13u) + h(id,16u), h(id,14u) + h(id,17u), h(id,15u) + h(id,18u)) - 1.0)*uViaSpread;
    float u = clamp(e, 0.0, 1.0);
    vec3 bz = (1.0-u)*(1.0-u)*a + 2.0*(1.0-u)*u*c + u*u*b;
    pos = mix(pos, bz + (b - mix(a, b, u))*(e - u), uVia.w);
  }
  vec3 d = b - a; float L = length(d);
  if (!gath && L > 1.0 && p > 0.0 && p < 1.0) {
    // matter travels along the ring family: the path bows round the sky's pole (one direction for all), with a little scatter
    vec2 rp = mix(a.xy, b.xy, 0.5) - uPoleW; vec3 tang = vec3(-rp.y, rp.x, 0.0)/max(length(rp), 1.0);
    vec3 rd = normalize(vec3(h(id,3u)-0.5, h(id,4u)-0.5, h(id,5u)-0.5) + 1e-4);
    vec3 side = normalize(tang*2.2 + cross(normalize(d), rd)*0.6 + 1e-5);
    pos += side*sin(3.14159*p)*min(L*0.22, 520.0)*uSwirl;
  }
  float sp = smoothstep(0.0, 1.0, p);
  float bright = mix(ba*va, bb*vb, sp) * (1.0 + uFlightGlow*6.75*p*(1.0 - p)*(1.0 - p)*smoothstep(10.0, 80.0, length(b - a)));
  if (gath) bright *= 1.0 + 0.55*(1.0 - ord)*sin(3.14159*p);       // the leading stars arrive first and brightest
  float cls = (cb > 4.5 || p >= 0.5) ? cb : ca;   // matter gathering into words is never masked on its way (no dark holes)
  bright *= 1.0 - 0.85*uArriveDim*smoothstep(0.45, 0.95, p);   // the destination only lights up as the camera arrives
  // pulses: spherical ripples
  for (int i = 0; i < 4; i++) {
    float age = uTime - uPulse[i].w;
    if (age > 0.0 && age < 3.5) {
      vec3 dv = pos - uPulse[i].xyz; float dl = length(dv) + 1e-3;
      float R = age*1100.0;
      float w = exp(-pow((dl - R)/170.0, 2.0))*exp(-age*0.9)*uPulseS[i];
      pos += dv/dl*w*42.0;
      bright *= 1.0 + 1.6*w;
    }
  }
  if (uBurst.w > 0.001) {
    vec3 dv = pos - uBurst.xyz; float dl = length(dv) + 1e-3;
    float k = uBurst.w*smoothstep(1400.0, 200.0, dl)*(floor(TA.x) > 4.5 ? 0.12 : 1.0);
    vec3 dir = normalize(vec3(dv.xy, dv.z*0.3) + 1e-4);
    pos += dir*k*(70.0 + dl*0.38)*(0.7 + 0.6*h(id,12u));
    bright *= 1.0 + k*0.9;
  }
  vec4 vp = uView*vec4(pos, 1.0);
  float depth = -vp.z;
  vec4 clip = uViewProj*vec4(pos, 1.0);
  if (depth < 40.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; vCol = vec3(0.0); vSoft = 0.0; return; }
  gl_Position = clip;
  // text zones (stage px)
  vec2 sp2 = (clip.xy/clip.w*0.5 + 0.5)*vec2(1920.0, 1080.0); sp2.y = 1080.0 - sp2.y;
  float mask = 0.0;
  for (int i = 0; i < 24; i++) {
    if (uZoneW[i] <= 0.0) continue;
    vec4 z = uZones[i];
    vec2 c = (z.xy + z.zw)*0.5, hs = (z.zw - z.xy)*0.5;
    vec2 q = abs(sp2 - c)/(hs + 70.0); q = q*q; q = q*q;          // a rounded superellipse round the text: no corners, no straight cut
    float e = pow(q.x + q.y, 0.25);
    mask = max(mask, uZoneW[i]*(1.0 - smoothstep(0.8, 1.6, e)));
  }
  if (cls < 0.5) bright *= 1.0 - 0.9*mask*(1.0 - sqrt(sin(3.14159*clamp(p, 0.0, 1.0))));
  else if (cls > 5.5) bright *= 1.0 - 0.67*mask*(1.0 - sqrt(sin(3.14159*clamp(p, 0.0, 1.0))));   // mass formations (atmosphere, class 6) fall to about a third under words, never in flight   // only resting ambient matter and the river give way; a formation is drawn where it is given
  // size & depth of field
  float r6 = h(id, 6u), r7 = h(id, 7u), r8 = h(id, 8u);
  float base = mix(1.3, 2.9, r6*r6);
  if (r7 > 0.985) base *= 2.2;
  float persp = uDist/depth;
  float sharp = base*persp*uSizeMul;
  float coc = uAperture*abs(depth - uFocus)/depth*(depth > uFocus ? 0.45 : 1.0);
  float size = sqrt(sharp*sharp + coc*coc);
  size = min(size, 46.0);
  float alpha = bright*clamp((sharp*sharp)/(size*size), 0.025, 1.0);
  if (r7 < 0.06 && cls < 1.5) { size = min(size*10.0 + 8.0, 70.0); alpha = bright*0.011*clamp(uDist*1.6/depth, 0.15, 1.0); }   // gas: soft nebular glow
  alpha *= smoothstep(40.0, 260.0, depth);
  alpha *= clamp(uDist*2.0/depth, 0.4, 1.0);          // aerial falloff: distant clusters never blow out
  // colour: amber -> gold -> warm white by energy
  float en = clamp(r8*0.75 + bright*0.35, 0.0, 1.0);
  vec3 amber = vec3(1.0, 0.706, 0.369), gold = vec3(1.0, 0.816, 0.541), white = vec3(1.0, 0.953, 0.863);
  vec3 col = en < 0.5 ? mix(amber, gold, en*2.0) : mix(gold, white, en*2.0 - 1.0);
  col = mix(col, uMatterAlt, uMatterMix*(1.0 - en*0.6)) * uMatterTint;
  col = mix(col, vec3(0.72, 0.84, 1.0), uTint*0.5);
  if (cls > 1.5 && cls < 2.5) col = vec3(0.50, 0.89, 0.83);
  if (cls > 2.5 && cls < 3.5) col = vec3(1.0, 0.42, 0.34);
  vCol = col*alpha*uDim*uGain;
  vSoft = clamp(coc/(sharp + 0.001)*0.5, 0.0, 1.0);
  gl_PointSize = max(size*uPxScale, 1.0);
  if (size*uPxScale < 1.0) vCol *= size*uPxScale*size*uPxScale;
}`;
  var PARTICLE_FS = `#version 300 es
precision mediump float;
in vec3 vCol; in float vSoft;
out vec4 o;
void main(){
  vec2 q = gl_PointCoord*2.0 - 1.0; float r2 = dot(q, q);
  if (r2 > 1.0) discard;
  float sharp = exp(-r2*4.5);
  float bokeh = smoothstep(1.0, 0.72, r2)*(0.55 + 0.45*r2);
  float f = mix(sharp, bokeh*0.6, vSoft);
  o = vec4(vCol*f, 1.0);
}`;
  var SPRITE_VS = `#version 300 es
precision highp float;
layout(location=0) in vec2 aQ;
layout(location=1) in vec4 iPos;   // xyz, screen flag
layout(location=2) in vec4 iShape; // size(stage px), type, param, rot
layout(location=3) in vec4 iCol;
uniform mat4 uViewProj; uniform mat4 uView; uniform float uDist;
out vec2 vQ; out vec4 vShape; out vec4 vCol2;
void main(){
  float c = cos(iShape.w), s = sin(iShape.w);
  vec2 q = vec2(c*aQ.x - s*aQ.y, s*aQ.x + c*aQ.y);
  vQ = aQ; vShape = iShape; vCol2 = iCol;
  if (iPos.w > 0.5) {
    vec2 st = iPos.xy + q*iShape.x*0.5;
    gl_Position = vec4(st.x/960.0 - 1.0, 1.0 - st.y/540.0, 0.0, 1.0);
  } else {
    vec4 vp = uView*vec4(iPos.xyz, 1.0);
    float depth = max(-vp.z, 1.0);
    vec4 clip = uViewProj*vec4(iPos.xyz, 1.0);
    float px = iShape.x*0.5*uDist/depth;
    clip.xy += q*px*clip.w*vec2(1.0/960.0, 1.0/540.0);
    gl_Position = clip;
    if (-vp.z < 50.0) gl_Position = vec4(2.0,2.0,2.0,1.0);
  }
}`;
  var SPRITE_FS = `#version 300 es
precision highp float;
in vec2 vQ; in vec4 vShape; in vec4 vCol2;
out vec4 o;
void main(){
  vec2 q = vQ; float r = length(q);
  int t = int(vShape.y + 0.5); float prm = vShape.z;
  float f = 0.0;
  float halo = exp(-r*5.5)*0.55 + exp(-r*r*60.0)*0.0;
  if (t == 0) {                 // star: core + halo + rays(prm)
    float core = exp(-r*r*160.0)*1.6;
    float rays = (exp(-abs(q.y)*90.0)*exp(-abs(q.x)*3.2) + exp(-abs(q.x)*90.0)*exp(-abs(q.y)*3.2))*prm;
    vec2 d = vec2(q.x + q.y, q.x - q.y)*0.7071;
    rays += (exp(-abs(d.y)*120.0)*exp(-abs(d.x)*6.0) + exp(-abs(d.x)*120.0)*exp(-abs(d.y)*6.0))*prm*0.35;
    f = core + halo;            // no cross-shaped flares anywhere
  } else if (t == 1) {          // crescent: lit disc minus shifted disc (prm = phase)
    float rc = 0.2;
    float dA = smoothstep(rc, rc - 0.012, r);
    float dB = smoothstep(rc*1.0, rc*1.0 - 0.012, length(q - vec2(rc*0.62*prm, -rc*0.3*prm)));
    float rim = exp(-pow((r - rc)/0.007, 2.0))*0.45;
    f = dA*(1.0 - dB)*1.5 + rim + exp(-r*8.0)*0.22;
  } else if (t == 2) {          // faint ring only
    float rc = 0.2;
    f = exp(-pow((r - rc)/0.008, 2.0))*0.85 + exp(-r*12.0)*0.06;
  } else if (t == 3) {          // soft orb
    f = exp(-r*r*50.0)*1.2 + exp(-r*6.0)*0.35;
  } else if (t == 4) {          // ring + small dot (next)
    float rc = 0.22;
    f = exp(-pow((r - rc)/0.016, 2.0))*1.0 + exp(-r*r*400.0)*0.6 + exp(-r*6.0)*0.12;
  } else if (t == 6) {          // out-of-focus mote near the lens: soft disc with a brighter rim
    f = smoothstep(0.62, 0.2, r)*0.8;
  } else {                      // disc light (beat lamp): crisp disc + glow
    float rc = 0.12;
    f = smoothstep(rc, rc - 0.02, r)*1.2 + exp(-r*6.0)*0.4*prm;
  }
  f *= smoothstep(1.0, 0.8, r);
  o = vec4(vCol2.rgb*f*vCol2.a, 1.0);
}`;
  var QUAD_VS = `#version 300 es
layout(location=0) in vec2 aQ;
out vec2 vUv;
void main(){ vUv = aQ*0.5 + 0.5; gl_Position = vec4(aQ, 0.0, 1.0); }`;
  var PREFILTER_FS = `#version 300 es
precision mediump float;
in vec2 vUv; uniform sampler2D uTex; uniform vec2 uTexel; uniform float uThr;
out vec4 o;
void main(){
  vec3 c = texture(uTex, vUv + uTexel*vec2(-0.5,-0.5)).rgb + texture(uTex, vUv + uTexel*vec2(0.5,-0.5)).rgb
         + texture(uTex, vUv + uTexel*vec2(-0.5,0.5)).rgb + texture(uTex, vUv + uTexel*vec2(0.5,0.5)).rgb;
  c *= 0.25;
  float l = max(c.r, max(c.g, c.b));
  float k = smoothstep(uThr*0.3, uThr*1.6, l);
  o = vec4(c*k, 1.0);
}`;
  var DOWN_FS = `#version 300 es
precision mediump float;
in vec2 vUv; uniform sampler2D uTex; uniform vec2 uTexel;
out vec4 o;
void main(){
  vec3 c = texture(uTex, vUv).rgb*4.0;
  c += texture(uTex, vUv + uTexel*vec2(-1.0,-1.0)).rgb + texture(uTex, vUv + uTexel*vec2(1.0,-1.0)).rgb;
  c += texture(uTex, vUv + uTexel*vec2(-1.0,1.0)).rgb + texture(uTex, vUv + uTexel*vec2(1.0,1.0)).rgb;
  o = vec4(c/8.0, 1.0);
}`;
  var UP_FS = `#version 300 es
precision mediump float;
in vec2 vUv; uniform sampler2D uTex; uniform vec2 uTexel; uniform sampler2D uBase; uniform float uMix;
out vec4 o;
void main(){
  vec3 c = texture(uTex, vUv + uTexel*vec2(-1.0, 0.0)).rgb*2.0 + texture(uTex, vUv + uTexel*vec2(1.0, 0.0)).rgb*2.0
         + texture(uTex, vUv + uTexel*vec2(0.0, -1.0)).rgb*2.0 + texture(uTex, vUv + uTexel*vec2(0.0, 1.0)).rgb*2.0
         + texture(uTex, vUv + uTexel*vec2(-1.0,-1.0)).rgb + texture(uTex, vUv + uTexel*vec2(1.0,-1.0)).rgb
         + texture(uTex, vUv + uTexel*vec2(-1.0, 1.0)).rgb + texture(uTex, vUv + uTexel*vec2(1.0, 1.0)).rgb;
  c /= 12.0;
  o = vec4(texture(uBase, vUv).rgb + c*uMix, 1.0);
}`;
  var SKY_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform float uTime; uniform vec3 uCam;
uniform vec2 uPole; uniform float uSpacing, uRingA, uRot, uTicks, uRadial, uNotes, uLayer2, uFade;
uniform float uPhase, uHiG, uHiA, uNear;
uniform float uTrailLen, uTrailA, uDensity, uDawn, uBandA; uniform vec2 uBandDir; uniform float uBandOff;
uniform vec3 uLineCol;
uniform vec4 uBodies[5]; uniform float uBodyA;
uniform vec4 uWaves[12];
uniform vec2 uScrH; uniform float uWaveW, uWaveL;
uniform float uPxScale;
out vec4 o;
// a wave's distance: from its point, or (source x offset by 1e5) from the screen's frame, so rings leave the frame
float wdist(vec4 w, vec2 st){ if (w.z < 50000.0) return length(st - w.zw); vec2 q = abs(st - vec2(w.z - 100000.0, w.w)) - uScrH + 18.0; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 18.0; }
float h1(float n){ return fract(sin(n*12.9898)*43758.5453); }
float h2(float n){ return fract(sin(n*78.233)*12345.6789); }
const float BAND = 2.3;       // radial pitch of the trail lanes (stage px)
vec3 starCol(float u){ return u < 0.62 ? vec3(0.78, 0.86, 1.0) : u < 0.86 ? vec3(1.0, 0.95, 0.86) : u < 0.96 ? vec3(1.0, 0.8, 0.58) : vec3(1.0, 0.66, 0.42); }
void main(){
  vec2 st = vec2(vUv.x*1920.0, (1.0 - vUv.y)*1080.0);
  vec2 dv = st - uPole; float d = length(dv);
  float ang = atan(dv.y, dv.x);
  float aa = max(fwidth(d), 0.4);
  vec3 col = vec3(0.0);
  // milky way: a band of denser stars crossing the trails
  float bandD = dot(st, uBandDir) - uBandOff;
  float band = exp(-bandD*bandD/(2.0*240.0*240.0));
  // trails: lanes of radius BAND; three slots per lane, each maybe a star
  float lane0 = floor(d/BAND);
  vec2 tc = vec2(960.0, 540.0) - uPole; float angC = atan(tc.y, tc.x) + uTrailLen*0.5;
  for (int j = -1; j <= 1; j++) {
    float lane = lane0 + float(j);
    if (lane < 1.0) continue;
    float rc = (lane + 0.5)*BAND;
    float rd = abs(d - rc);
    for (int sl = 0; sl < 3; sl++) {
      float id = lane*3.0 + float(sl);
      float u = h1(id), v = h2(id + 1.7), w2 = h1(id + 3.1);
      float dens = uDensity*(0.5 + 0.45*band);
      if (u > dens) continue;
      float mag = pow(h2(id + 5.3), 5.0);                       // steep: many faint, few bright
      // heads only where they can be seen: the visible part of this circle (far poles stay as dense as near ones)
      float span = min(6.2832, 2600.0/max(rc, 1.0) + uTrailLen*1.6);
      float head = angC + (fract(h1(id + 9.1) + uRot/span) - 0.5)*span;      // heads travel along their arcs, wrapping out of sight
      float len = uTrailLen*(0.6 + 0.8*v) + 0.002;
      float da = mod(head - ang + 6.2832*4.0, 6.2832);           // angle behind the head
      if (da > len + 0.02) continue;
      float wpx = mix(1.6, 1.0, mag) + mag*1.2;                 // faint slightly soft, bright crisp + wider
      float prof = 1.0 - smoothstep(wpx*0.5 - aa*0.5, wpx*0.5 + aa, rd);
      prof += 0.18*mag*exp(-rd*rd/(2.0*3.0*3.0));              // small halo on the bright ones
      float tail = clamp(1.0 - da/len, 0.0, 1.0); tail = tail*tail*(0.35 + 0.65*tail);
      float hd = da*d; float headP = exp(-(hd*hd + rd*rd)/(2.0*(1.0 + 1.6*mag)*(1.0 + 1.6*mag)))*(0.6 + 2.6*mag);
      float dawnK = smoothstep(uDawn - 0.15, uDawn + 0.05, w2);   // dawn washes the stars out one by one
      float tw = 1.0 - 0.45*mag*(0.5 + 0.5*sin(uTime*(1.3 + 2.1*v) + id*1.7));   // the bright ones twinkle
      float b = (0.30 + 0.7*mag)*(prof*tail + headP*tw)*dawnK;
      col += starCol(h2(id + 7.7))*b;
    }
  }
  float wv0 = 0.0;
  for (int i = 0; i < 12; i++) { if (uWaves[i].y <= 0.0) continue; float ds = wdist(uWaves[i], st); wv0 += uWaves[i].y*exp(-pow((ds - uWaves[i].x)/uWaveW, 2.0)); }
  col *= uTrailA*(1.0 + 1.2*wv0)*smoothstep(30.0, 240.0, d);   // the pole is a star, never a disc of converging lanes
  col += uLineCol*wv0*uWaveL;
  col += vec3(0.55, 0.6, 0.85)*band*uBandA*0.06;
  // staves: a few complete five-line groups, steadier and brighter than the trails
  float k = (d - uPhase)/uSpacing; float kr = floor(k + 0.5); float slot = mod(kr, 6.0);
  float grp = floor((kr + 0.001)/6.0);
  float use = step(slot, 4.5)*step(0.5, kr)*step(mod(grp, 4.0), 0.5);
  float hi = (uHiG >= 0.0 && abs(grp - uHiG) < 0.5) ? 1.0 : 0.0;
  use = max(use, hi*step(slot, 4.5));
  float dpx = abs(k - kr)*uSpacing;
  float line = (1.0 - smoothstep(0.85 - aa*0.5, 0.85 + aa*0.75, dpx)) + 0.25*exp(-dpx*dpx/(2.0*4.0*4.0));
  float wv = 0.0;
  for (int i = 0; i < 12; i++) { if (uWaves[i].y <= 0.0) continue; float ds = wdist(uWaves[i], st); wv += uWaves[i].y*exp(-pow((ds - uWaves[i].x)/(uWaveW*1.13), 2.0)); }
  float la = line*use*(hi > 0.5 ? uHiA : uRingA)*mix(1.0, 0.45 + 1.4*exp(-d/700.0), uNear);
  if (uTicks > 0.0 && use > 0.0 && slot < 0.5) {
    float stepA = 0.0436; float arc = abs(fract((ang + uRot)/stepA + 0.5) - 0.5)*stepA*d;
    la += (1.0 - smoothstep(0.8, 0.8 + aa, arc))*(1.0 - smoothstep(7.0, 9.0, dpx))*uRingA*uTicks;
  }
  if (uRadial > 0.0) {
    float stepA = 0.2618; float arc = abs(fract((ang + uRot)/stepA + 0.5) - 0.5)*stepA*d;
    la += (1.0 - smoothstep(0.8, 0.8 + max(fwidth(arc), 0.4), arc))*uRadial*uRingA*0.8*smoothstep(uSpacing*4.0, uSpacing*10.0, d);
  }
  la *= 1.0 + 1.1*min(wv, 1.2);
  la *= smoothstep(60.0, 200.0, d);                // the staves are quiet near the pole (tool words sit there)
  // the map: bodies as ring sources, the same line language
  if (uBodyA > 0.0) {
    for (int i = 0; i < 5; i++) {
      vec4 B = uBodies[i]; if (B.z <= 0.0) continue;
      float db = length(st - B.xy); if (db > B.z + 8.0) continue;
      float kb = db/26.0, kbr = floor(kb + 0.5), dbp = abs(kb - kbr)*26.0, ab = max(fwidth(db), 0.5);
      float ln = (1.0 - smoothstep(0.85 - ab*0.5, 0.85 + ab*0.75, dbp))*step(0.5, kbr);
      float rim = 1.0 - smoothstep(1.2, 1.2 + ab*1.5, abs(db - B.z));
      la += uBodyA*(ln*0.55*smoothstep(B.z, B.z*0.55, db)*(0.6 + 0.4*B.w) + rim*(1.2 + 0.8*B.w));
    }
  }
  col += uLineCol*la;
  o = vec4(col*uFade, 1.0);
}`;
  var COMPOSITE_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uScene; uniform sampler2D uBloom; uniform sampler2D uSky;
uniform float uBloomK, uTime, uGrain, uBgDim, uExposure;
uniform vec2 uCam;
uniform vec4 uZones[24]; uniform float uZoneW[24]; uniform float uZoneDark;
uniform vec4 uQuiet[8]; uniform float uQuietN;   // data pictures: the trails step back round them (sky only)
uniform vec4 uGlowRect; uniform float uGlow;
uniform vec3 uVeilCol; uniform float uHorizonY, uRefl, uStars, uSkyOn, uVeilOn; uniform float uScreenOn;
uniform vec3 uZenith, uHorizon, uGlowCol; uniform float uGlowS; uniform vec2 uGlowPos; uniform vec3 uWarmCol; uniform float uWarm;
uniform vec3 uReflTint;
out vec4 o;
float vh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7)))*43758.5453); }
float glowAt(vec2 st){
  vec2 c = (uGlowRect.xy + uGlowRect.zw)*0.5, hs = (uGlowRect.zw - uGlowRect.xy)*0.5;
  vec2 q = abs(st - c) - hs; float dd = length(max(q, 0.0));
  return exp(-dd/120.0)*step(0.001, dd);
}
void main(){
  vec2 st = vec2(vUv.x*1920.0, (1.0 - vUv.y)*1080.0);
  float mask = 0.0;
  for (int i = 0; i < 24; i++) {
    if (uZoneW[i] <= 0.0) continue;
    vec4 z = uZones[i]; vec2 c = (z.xy + z.zw)*0.5, hs = (z.zw - z.xy)*0.5;
    vec2 q = abs(st - c)/(hs + 90.0); q = q*q; q = q*q;
    float e = pow(q.x + q.y, 0.25);
    mask = max(mask, uZoneW[i]*(1.0 - smoothstep(0.75, 1.7, e)));   // soft gaussian: no visible edge
  }
  float qm = 0.0;
  for (int i = 0; i < 8; i++) { if (float(i) >= uQuietN) break; vec4 z = uQuiet[i]; vec2 q = abs(st - (z.xy + z.zw)*0.5) - (z.zw - z.xy)*0.5; float dd = length(max(q, 0.0)); qm = max(qm, exp(-dd*dd/(2.0*150.0*150.0))); }
  vec4 sky = texture(uSky, vUv);
  sky.rgb *= 1.0 - 0.62*qm;
  // the hour: a graded night with the afterglow where the sun is below the edge
  float up = clamp(1.0 - st.y/1080.0, 0.0, 1.0);
  vec3 bg = mix(uHorizon, uZenith, smoothstep(0.0, 0.9, up));
  float gd = length((st - uGlowPos)/vec2(1.6, 1.0));
  bg += uGlowCol*uGlowS*(exp(-gd/760.0)*0.6 + exp(-gd/260.0)*0.3);
  float sOut = 1.0;
  if (uScreenOn > 0.0) { vec2 c2 = (uGlowRect.xy + uGlowRect.zw)*0.5, h2 = (uGlowRect.zw - uGlowRect.xy)*0.5; vec2 q2 = abs(st - c2) - h2; sOut = smoothstep(4.0, 36.0, length(max(q2, 0.0)) + min(max(q2.x, q2.y), 0.0)); }
  bg *= 1.0 - 0.1*mask;                                           // the hour's light steps back under words too
  if (uSkyOn > 0.5) bg += mix(sky.rgb, sky.rgb*vec3(1.1, 0.85, 0.65), uWarm*0.6)*(1.0 - 0.67*mask)*sOut;
  bg *= uBgDim;
  vec3 sc = texture(uScene, vUv).rgb + texture(uBloom, vUv).rgb*uBloomK;
  // water below the horizon: a mirrored, rippled, blurred copy of the lit scene and the screen glow
  vec3 refl = vec3(0.0);
  float hd = st.y - uHorizonY;
  if (uRefl > 0.0 && hd > 0.0) {
    float rip = sin(st.y*0.09 + uTime*1.3)*2.2*(1.0 + hd*0.02) + sin(st.x*0.021 - uTime*0.7)*1.5;
    vec2 rs = vec2(st.x + rip, uHorizonY - hd*1.08 + sin(st.x*0.013 + uTime*0.9)*hd*0.03);
    vec2 ruv = vec2(rs.x/1920.0, 1.0 - rs.y/1080.0);
    if (ruv.y < 1.0) refl = (texture(uScene, ruv).rgb*0.35 + texture(uBloom, ruv).rgb*1.1)*uReflTint;
    if (uGlow > 0.0) {   // the screen in the water: only a wide, fully feathered glow (no occluder, no rippled edge)
      vec2 gc = (uGlowRect.xy + uGlowRect.zw)*0.5, gh = (uGlowRect.zw - uGlowRect.xy)*0.5;
      vec2 gq = abs(vec2(st.x, uHorizonY - hd) - gc) - gh;
      float gd = length(max(gq, 0.0));
      refl += vec3(1.0, 0.82, 0.6)*exp(-gd*gd/(2.0*160.0*160.0))*uGlow*0.12;
    }
    refl *= uRefl*exp(-hd/300.0)*(1.0 - 0.7*mask)*smoothstep(0.0, 40.0, hd);
    refl *= 0.75 + 0.25*sin(st.y*0.55 + rip);
  }
  sc *= 1.0 - 0.35*uZoneDark*mask;
  if (uGlow > 0.0 && uScreenOn > 0.0) sc *= 0.05 + 0.95*sOut;     // nothing glows through a dark or fading video
  if (uGlow > 0.0) {                  // a screen in a dark room: faint spill round it, a warm pool of light below it (breathes with the clip)
    sc += vec3(1.0, 0.80, 0.55)*glowAt(st)*uGlow*0.025;
    vec2 gc = (uGlowRect.xy + uGlowRect.zw)*0.5, gh = (uGlowRect.zw - uGlowRect.xy)*0.5;
    vec2 pq = (st - vec2(gc.x, uGlowRect.w + 70.0))/vec2(gh.x*0.62, 95.0);
    float below = smoothstep(uGlowRect.w + 6.0, uGlowRect.w + 40.0, st.y);
    sc += vec3(1.0, 0.72, 0.45)*exp(-dot(pq, pq))*below*uGlow*0.16;
  }
  vec3 col = 0.9*(1.0 - exp(-(sc + refl)*uExposure/0.9));       // soft knee: matter never clips to white
  col = bg*(1.0 - col) + col;
  vec3 kn = 0.8 + 0.155*(1.0 - exp(-max(col - 0.8, 0.0)/0.155)); col = mix(col, kn, step(0.8, col));   // soft knee above 0.8: the frame rolls off below 245/255
  float vig = smoothstep(1.45, 0.35, length((vUv - 0.5)*vec2(1.25, 1.0)));
  col *= mix(0.82, 1.0, vig);
  // per-pixel integer hash dither (triangular), full resolution, no pattern
  uvec2 ip = uvec2(gl_FragCoord.xy) + uvec2(uint(fract(uTime*0.37)*997.0)*13u, 7u);
  uint hsh = ip.x*1973u + ip.y*9277u; hsh = (hsh ^ (hsh >> 13u))*1274126177u; hsh ^= hsh >> 16u;
  uint hs2 = hsh*747796405u + 2891336453u; hs2 ^= hs2 >> 15u;
  float d1 = float(hsh & 65535u)/65535.0, d2 = float(hs2 & 65535u)/65535.0;
  col += (d1 + d2 - 1.0)*(uGrain + 1.0/255.0);
  o = vec4(col, 1.0);
}`;
  var THREAD_VS = `#version 300 es
precision highp float;
layout(location=0) in vec2 aQ;
layout(location=1) in vec4 iA;   // xyz, screen flag
layout(location=2) in vec4 iB;   // xyz, width px
layout(location=3) in vec4 iC;
uniform mat4 uViewProj;
out float vAcross; out vec4 vCol;
vec3 toScreen(vec3 p, bool scr, out bool ok){
  ok = true;
  if (scr) return vec3(p.x, p.y, 0.0);
  vec4 c = uViewProj*vec4(p, 1.0); if (c.w < 30.0) ok = false;
  vec2 n = c.xy/c.w; return vec3((n.x*0.5 + 0.5)*1920.0, (0.5 - n.y*0.5)*1080.0, 0.0);
}
void main(){
  bool oa, ob; bool scr = iA.w > 0.5;
  vec2 a = toScreen(iA.xyz, scr, oa).xy, b = toScreen(iB.xyz, scr, ob).xy;
  vec2 d = b - a; float L = max(length(d), 1e-3); vec2 dir = d/L, nrm = vec2(-dir.y, dir.x);
  float w = iB.w*3.0;
  vec2 p = mix(a, b, aQ.x*0.5 + 0.5) + nrm*aQ.y*w + dir*aQ.x*w*0.35;
  vAcross = aQ.y*3.0; vCol = iC;
  gl_Position = (oa && ob) ? vec4(p.x/960.0 - 1.0, 1.0 - p.y/540.0, 0.0, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}`;
  var THREAD_FS = `#version 300 es
precision mediump float;
in float vAcross; in vec4 vCol; out vec4 o;
void main(){ float d = abs(vAcross); float f = exp(-d*d*5.0)*1.2 + exp(-d*1.4)*0.28; o = vec4(vCol.rgb*vCol.a*f, 1.0); }`;

  // world/src/formations.js
  var N = 512 * 384;
  var SC = N / 98304;
  var EXACT = 4096;
  function toWorld(sx, sy, z = 0) {
    return [sx - 960, 540 - sy, z];
  }
  function pcg(v) {
    const s = Math.imul(v >>> 0, 747796405) + 2891336453 >>> 0;
    const w = Math.imul((s >>> (s >>> 28) + 4 ^ s) >>> 0, 277803737) >>> 0;
    return (w >>> 22 ^ w) >>> 0;
  }
  var hash = (i, k) => pcg(i * 16 + k >>> 0) / 4294967295;
  function rng(seed) {
    let a = seed >>> 0;
    const r = () => {
      a = a + 1831565813 >>> 0;
      let t = a;
      t = Math.imul(t ^ t >>> 15, t | 1);
      t ^= t + Math.imul(t ^ t >>> 7, t | 61);
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
    r.n = () => {
      let u = 0;
      while (u === 0) u = r();
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(6.2831853 * r());
    };
    return r;
  }
  var seedOf = (s) => {
    let h = 2166136261;
    for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    return h >>> 0;
  };
  var PERM = (() => {
    const r = rng(7), M = N - EXACT, p = new Uint32Array(M);
    for (let i = 0; i < M; i++) p[i] = EXACT + i;
    for (let i = M - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      const t = p[i];
      p[i] = p[j];
      p[j] = t;
    }
    return p;
  })();
  var LOW = (() => {
    const p = new Uint32Array(EXACT);
    for (let i = 0; i < EXACT; i++) p[i] = i;
    return p;
  })();
  var COSMOS = Math.round(N * 0.15);
  var cosmosCache = null;
  function cosmos() {
    if (cosmosCache) return cosmosCache;
    const r = rng(11), P = new Float32Array(COSMOS * 4);
    for (let k = 0; k < COSMOS; k++) {
      const z = -1500 - Math.pow(r(), 0.7) * 6e3, spread = (1500 - z) / 1500;
      P.set([(r() - 0.5) * 2300 * spread, (r() - 0.3) * 1300 * spread, z, r() < 0.05 ? 0.9 + r() * 0.6 : 0.2 + r() * 0.45], k * 4);
    }
    return cosmosCache = P;
  }
  var BUF = [{ P: new Float32Array(N * 4), A: new Float32Array(N * 4) }, { P: new Float32Array(N * 4), A: new Float32Array(N * 4) }, { P: new Float32Array(N * 4), A: new Float32Array(N * 4) }];
  var bufI = 0;
  var FB = class {
    constructor(meta = {}) {
      const b = BUF[bufI++ % BUF.length];
      this.P = b.P;
      this.A = b.A;
      this.meta = meta;
      const c = cosmos();
      for (let k = 0; k < COSMOS; k++) {
        const i = PERM[k] * 4;
        this.P[i] = c[k * 4];
        this.P[i + 1] = c[k * 4 + 1];
        this.P[i + 2] = c[k * 4 + 2];
        this.P[i + 3] = 8 + Math.min(1.99, c[k * 4 + 3]);
        this.A[i] = 0;
        this.A[i + 1] = 6;
        this.A[i + 2] = 0;
        this.A[i + 3] = 0;
      }
      this.ptr = COSMOS;
      this.low = 0;
    }
    get left() {
      return PERM.length - this.ptr;
    }
    take(n) {
      n = Math.max(0, Math.min(Math.round(n * SC), PERM.length - this.ptr));
      const out = PERM.subarray(this.ptr, this.ptr + n);
      this.ptr += n;
      return out;
    }
    takeRaw(n) {
      n = Math.max(0, Math.min(Math.round(n), PERM.length - this.ptr));
      const out = PERM.subarray(this.ptr, this.ptr + n);
      this.ptr += n;
      return out;
    }
    // exactly n indices that every tier draws
    exact(n) {
      n = Math.max(0, Math.min(Math.round(n), EXACT - this.low));
      const out = LOW.subarray(this.low, this.low + n);
      this.low += n;
      return out;
    }
    // stage coords; cls: 0 warm masked, 1 warm unmasked, 2 teal/accent2, 3 accent
    put(i, sx, sy, z, cls, bright, mode = 0, prm = 0, a1 = 0, a2 = 0, a3 = 0) {
      const o = i * 4;
      this.P[o] = sx - 960;
      this.P[o + 1] = 540 - sy;
      this.P[o + 2] = z;
      this.P[o + 3] = cls * 2 + Math.min(1.99, Math.max(0, bright));
      this.A[o] = mode + prm;
      this.A[o + 1] = a1;
      this.A[o + 2] = a2;
      this.A[o + 3] = a3;
    }
    done() {
      return { P: this.P, A: this.A, meta: this.meta };
    }
  };
  function catmull(pts, u, out) {
    const n = pts.length - 1, f = Math.min(n - 1e-6, u * n), k = Math.floor(f), t = f - k;
    const p0 = pts[Math.max(0, k - 1)], p1 = pts[k], p2 = pts[k + 1], p3 = pts[Math.min(n, k + 2)];
    for (let d = 0; d < 3; d++) out[d] = 0.5 * (2 * p1[d] + (-p0[d] + p2[d]) * t + (2 * p0[d] - 5 * p1[d] + 4 * p2[d] - p3[d]) * t * t + (-p0[d] + 3 * p1[d] - 3 * p2[d] + p3[d]) * t * t * t);
    return out;
  }
  var RIVER = [[2700, 1500, 1e3], [1700, 800, -100], [1100, 470, -1e3], [300, 120, -2100], [-900, -350, -3400], [-2400, -900, -5200]];
  var tmp3 = [0, 0, 0];
  function river(fb, n, r, gain = 1) {
    for (const i of fb.take(n)) {
      const u = Math.pow(r(), 0.85);
      const c = catmull(RIVER, u, tmp3);
      const wid = 120 + 380 * (1 - u) + 70 * Math.sin(u * 9);
      let a = r.n();
      const b = r.n();
      if (Math.abs(a - 0.35 - 0.3 * Math.sin(u * 13)) < 0.22 && r() < 0.8) a += a > 0.35 ? 0.4 : -0.4;
      const core = Math.exp(-Math.pow((u - 0.3) / 0.1, 2));
      const br = (0.4 + 0.9 * core * Math.exp(-a * a * 0.5) + 0.3 * r()) * (1 - 0.9 * Math.min(1, Math.max(0, (u - 0.45) / 0.55))) * gain;
      fb.put(i, c[0] + a * wid * 0.5 + b * wid * 0.25, c[1] - a * wid * 0.6 + b * wid * 0.25, c[2] + b * wid * 1.1, 0, br, 0, 0, 14);
    }
  }
  function cloud(fb, n, r, cx, cy, cz, sx, sy, sz, b0, b1, drift2 = 14, cls = 0) {
    for (const i of fb.take(n)) fb.put(i, cx + r.n() * sx, cy + r.n() * sy, cz + r.n() * sz, cls, b0 + r() * (b1 - b0), 0, 0, drift2);
  }
  function sprinkle(fb, n, r, b0 = 0.1, b1 = 0.4) {
    for (const i of fb.take(n)) {
      const z = -300 - r() * 3500, s = (1500 - z) / 1500;
      fb.put(i, 960 + (r() - 0.5) * 2200 * s, 540 + (r() - 0.5) * 1300 * s, z, 0, b0 + r() * (b1 - b0), 0, 0, 14);
    }
  }
  function band(fb, n, r, y, thick, b0, b1, mode5 = false) {
    for (const i of fb.take(n)) {
      const sx = -260 + r() * 2440, halo2 = r() < 0.35;
      fb.put(i, sx, y + r.n() * (halo2 ? thick * 4 : thick), r.n() * (halo2 ? 90 : 14), 0, halo2 ? b0 * 0.6 : b0 + r() * (b1 - b0), mode5 ? 5 : 0, 0, mode5 ? (sx + 260) / 2440 : 4, 0, 0);
    }
  }
  function ambient(fb, section2, budget) {
    const r = rng(seedOf("amb" + section2));
    const n = Math.min(budget, fb.left / SC);
    switch (section2) {
      case "A":
        river(fb, n * 0.62, r, 1.1);
        break;
      case "B":
        cloud(fb, n * 0.3, r, 700, 260, -3e3, 900, 260, 600, 0.12, 0.35, 14);
        break;
      // no gold river: the trails carry B
      case "C":
        cloud(fb, n * 0.4, r, 960, 840, -900, 1100, 60, 700, 0.12, 0.5, 4);
        break;
      case "D":
      case "E":
        cloud(fb, n * 0.18, r, 1350, 260, -2400, 1300, 360, 600, 0.1, 0.35, 16);
        cloud(fb, n * 0.2, r, 400, 900, -2200, 900, 200, 500, 0.12, 0.4, 16);
        break;
      case "F":
        cloud(fb, n * 0.4, r, 1500, 500, -2800, 700, 500, 700, 0.12, 0.42, 14);
        break;
      case "G":
        cloud(fb, n * 0.3, r, 960, 300, -2600, 1300, 300, 600, 0.15, 0.5, 18);
        break;
      default:
        band(fb, n * 0.22, r, 960, 7, 0.15, 0.4);
        break;
    }
    sprinkle(fb, Math.min(n * 0.35, fb.left / SC), r, 0.08, 0.35);
  }
  function rest(fb) {
    const r = rng(99);
    for (const i of fb.exact(EXACT)) fb.put(i, 960 + (r() - 0.5) * 6e3, 540 + (r() - 0.5) * 3600, -6e3 - r() * 2e3, 0, 0.03, 0, 0, 10);
    for (const i of fb.takeRaw(fb.left)) {
      const z = -2500 - r() * 4e3, s = (1500 - z) / 1500;
      fb.put(i, 960 + (r() - 0.5) * 2e3 * s, 540 + (r() - 0.5) * 1200 * s, z, 0, 0.05 + 0.15 * r(), 0, 0, 10);
    }
  }
  function title(fb, p, glyphPts, arc, settled) {
    const arcY = (x) => arc ? arc.py - Math.sqrt(Math.max(0, arc.r * arc.r - (x - arc.px) * (x - arc.px))) : null;
    const r = rng(seedOf("title")), R = p.rect || { x: 260, y: 330, w: 1400, h: 380 };
    const restY = R.y + R.h + 60;
    const G = glyphPts ? glyphPts.length / 3 : 0;
    if (settled) {
    } else if (G) {
      for (const i of fb.take(32e3)) {
        const g = Math.floor(r() * G), gx = glyphPts[g * 3] + (r() - 0.5) * 1.6, gy = glyphPts[g * 3 + 1] + (r() - 0.5) * 1.6;
        const toLine = false;
        const dx = toLine ? 1120 + r() * 640 : 960 + (r() - 0.5) * 9e3, dy = toLine ? (arc ? arcY(dx) : restY) + r.n() * 2.5 : 540 + (r() - 0.5) * 5e3, dz = toLine ? r.n() * 20 : -4e3 - r() * 3e3;
        fb.put(i, gx, gy, (r() - 0.5) * 3, 1, 0.62, 3, 0.1, dx - 960, 540 - dy, Math.floor(dz) + glyphPts[g * 3 + 2] * 0.999);
      }
    } else {
      for (const i of fb.take(2e4)) fb.put(i, R.x + r() * R.w, R.y + R.h * 0.5 + r.n() * R.h * 0.25, r.n() * 40, 1, 0.7, 3, 0.1, R.x + r() * R.w - 960, 540 - (restY + r.n() * 6), r.n() * 30);
    }
    for (const i of fb.take(6e3)) {
      const a = r.n(), x = 1050 + r() * 830, y = arc ? arcY(x) : restY, fade = Math.min(1, (x - 1050) / 260) * Math.min(1, (1880 - x) / 260);
      fb.put(i, x, y + a * 2.5, r.n() * 10, 1, (0.1 + 0.22 * Math.exp(-a * a)) * fade, 0, 0, 2);
    }
    fb.meta.glyph = true;
  }
  function map(fb, p) {
    const fields = p.fields || [];
    const tot = fields.reduce((s, f) => s + f.r * f.r, 0) || 1;
    fields.forEach((f, di) => {
      const r = rng(seedOf("disc" + f.id));
      const n = 32e3 * f.r * f.r / tot;
      const strong = p.strong === f.id, gain = p.strong ? strong ? 1.25 : 0.8 : 1, prm = Math.min(0.99, Math.max(0.01, 0.5 + (di % 2 ? -0.09 : 0.1) / 0.9)), c = toWorld(f.cx, f.cy, 0);
      for (const i of fb.take(n)) {
        const k = r();
        let rad, ang = r() * 6.2832, b;
        if (k < 0.62) {
          const keepIn = r() >= 0.6;
          rad = f.r * Math.pow(r(), 0.5);
          b = keepIn ? (0.06 + 0.12 * r() * r()) * (rad < f.r * 0.3 ? 0.7 : 1) : 0;
        } else if (k < 0.72) {
          rad = f.r * (0.12 + 0.85 * r());
          ang = (r() < 0.5 ? 0 : 3.1416) + Math.log(rad / f.r + 0.08) * 2.2 + r.n() * 0.3 + di;
          b = 0.2 + 0.25 * r();
        } else if (k < 0.92) {
          rad = f.r * (1 + r.n() * 8e-3);
          b = 0.42 + 0.3 * r() * r();
        } else {
          rad = Math.abs(r.n()) * f.r * 0.22;
          b = (0.45 + 0.35 * r()) * 0.6;
        }
        fb.put(i, f.cx + Math.cos(ang) * rad, f.cy + Math.sin(ang) * rad, k < 0.72 ? r.n() * f.r * 0.3 : r.n() * 4, 1, b * gain * (p.open === false ? 0.85 : 1) * (p.strong ? 1 : 1.15), 1, prm, c[0], c[1], c[2]);
      }
    });
  }
  function halves(fb, p) {
    const r = rng(seedOf("halves")), R = p.rect || { x: 200, y: 420, w: 1520, h: 14 }, sx = R.x + R.w * (p.split || 0.5), q = 1 - 0.6 * (p.quiet || 0);
    for (const i of fb.take(9e3)) {
      const left = r() < (p.split || 0.5);
      const x0 = left ? R.x : sx + 6, x1 = left ? sx - 6 : R.x + R.w;
      const lit = (left ? 0 : 1) === (p.lit || 0);
      const u = r(), soft = Math.sin(Math.PI * (0.02 + 0.96 * u));
      fb.put(i, x0 + u * (x1 - x0), R.y + R.h / 2 + r.n() * R.h * 0.5, r.n() * 14, 6, (lit ? 0.3 + 0.3 * r() * r() : 0.08 + 0.1 * r()) * q * soft, 0, 0, 2);
    }
  }
  function compare(fb, p) {
    const r = rng(seedOf("compare"));
    [p.a, p.b].forEach((d, k) => {
      if (!d) return;
      for (const i of fb.take(3e4 * (d.r * d.r) / (250 * 250))) {
        const rad = d.r * Math.sqrt(r()), a = r() * 6.2832;
        fb.put(i, d.x + Math.cos(a) * rad, d.y + Math.sin(a) * rad, r.n() * 12, 1, rad > d.r * 0.96 ? 0.9 : 0.3 + 0.25 * r(), 0, 0, 2);
      }
    });
  }
  function crowd(fb, p) {
    const r = rng(seedOf("crowd"));
    if (p.from) cloud(fb, 5e3, r, p.from.x + 90, p.from.y + 40, -40, 140, 50, 40, 0.15, 0.35, 6);
    if (p.to) cloud(fb, 5e3, r, p.to.x + 90, p.to.y + 40, -40, 140, 50, 40, 0.15, 0.35, 6);
  }
  function evalHomeCPU(F, i, ctx, out) {
    const o = i * 4, P = F.P, A = F.A;
    const m = Math.floor(A[o]), prm = A[o] - m;
    out[0] = P[o];
    out[1] = P[o + 1];
    out[2] = P[o + 2];
    if (m === 1) {
      const w = (prm - 0.5) * 0.9, rx = out[0] - A[o + 1], ry = out[1] - A[o + 2], rl = Math.hypot(rx, ry);
      const a = w * ctx.drift * (220 / (90 + rl)), c = Math.cos(a), s = Math.sin(a);
      out[0] = A[o + 1] + c * rx - s * ry;
      out[1] = A[o + 2] + s * rx + c * ry;
    } else if (m === 3) {
      let rr = Math.min(1, Math.max(0, ctx.relax * 1.6 - hash(i, 10) * 0.6));
      rr = rr * rr * (3 - 2 * rr);
      out[0] += (A[o + 1] - out[0]) * rr;
      out[1] += (A[o + 2] - out[1]) * rr;
      out[2] += (A[o + 3] - out[2]) * rr;
    } else if (m === 4) {
      const s = ((hash(i, 11) + ctx.drift * A[o + 3]) % 1 + 1) % 1;
      out[0] = A[o + 1] + s * A[o + 2];
    }
  }
  function orbitPrm(rl, v) {
    const w = v / Math.max(1, rl * 220 / (90 + rl));
    return Math.min(0.99, Math.max(0.01, 0.5 + w / 0.9));
  }
  function riverRing(fb, n, pole, anchor, strength = 1, seed = "river", avoid = null) {
    const r = rng(seedOf(seed)), px = pole[0], py = pole[1];
    const R = Math.hypot(anchor[0] - px, anchor[1] - py), a0 = Math.atan2(anchor[1] - py, anchor[0] - px);
    const span = Math.min(6.2832, 3400 / Math.max(R, 1));
    const c = toWorld(px, py, 0);
    for (const i of fb.take(n)) {
      const u = r() - 0.5, a = a0 + u * span, core = Math.exp(-u * u * 9);
      const wid = 70 + 60 * Math.sin(u * 7 + 1) + 30 * r(), off = r.n() * wid * (r() < 0.25 ? 2.6 : 1);
      let rr = R + off + 40 * Math.sin(u * 11);
      if (avoid) for (let k = 0; k < avoid.length; k++) {
        const z = avoid[k], inside = (q) => {
          const X = px + Math.cos(a) * q, Y = py + Math.sin(a) * q;
          return X > z.x - 60 && X < z.x + z.w + 60 && Y > z.y - 60 && Y < z.y + z.h + 60;
        };
        if (!inside(rr)) continue;
        let up = rr, dn = rr;
        while (inside(up) && up - rr < 900) up += 12;
        while (inside(dn) && rr - dn < 900) dn -= 12;
        rr = up - rr < rr - dn ? up + r() * 30 : dn - r() * 30;
      }
      const x = px + Math.cos(a) * rr, y = py + Math.sin(a) * rr;
      const b = (0.14 + 0.5 * core * Math.exp(-off * off / (2 * wid * wid)) + 0.2 * r() * r()) * strength;
      fb.put(i, x, y, r.n() * 140, 0, b, 1, orbitPrm(rr, 5), c[0], c[1], c[2]);
    }
  }
  function masses(fb, p) {
    const items = p.items || [];
    items.forEach((it, k) => {
      const r = rng(seedOf("mass" + k + (it.kind || "cloud"))), kind = it.kind || "cloud", lit = it.lit === void 0 ? 1 : it.lit, cls = 6;
      if (kind === "cloud") {
        const w = it.w || 360, h = it.h || 200, n = it.n || 9e3;
        for (const i of fb.take(n * 0.7)) {
          const g = r.n(), q = r.n();
          fb.put(i, it.x + g * w * 0.19, it.y + q * h * 0.19, r.n() * 30, cls, (0.12 + 0.32 * Math.exp(-(g * g + q * q) / 2) + 0.22 * r() * r()) * (0.25 + 0.75 * lit), 0, 0, 5);
        }
      } else if (kind === "ring") {
        const R = (it.w || 220) / 2;
        for (const i of fb.take(1100)) {
          const a = r() * 6.2832, rr = R + r.n() * 3;
          fb.put(i, it.x + Math.cos(a) * rr, it.y + Math.sin(a) * rr, r.n() * 4, 1, (0.14 + 0.22 * r() * r()) * (0.4 + 0.6 * lit), 0, 0, 1.5);
        }
      } else if (kind === "frame") {
        const w = it.w || 420, h = it.h || 260, R2 = w * 0.9, cy = it.y + R2 - h * 0.15;
        for (const i of fb.take(900)) {
          const u = r() - 0.5, a = -Math.PI / 2 + u * (w / R2), rr = R2 + r.n() * 2;
          fb.put(i, it.x + Math.cos(a) * rr, cy + Math.sin(a) * rr, r.n() * 4, 1, (0.05 + 0.12 * r() * r()) * Math.cos(u * Math.PI) * (0.4 + 0.6 * lit), 0, 0, 1);
        }
      } else if (kind === "spark") {
        for (const i of fb.take(900)) {
          const g = Math.abs(r.n());
          fb.put(i, it.x + r.n() * 7, it.y + r.n() * 7, r.n() * 8, 3, (0.4 + 0.8 * Math.exp(-g * g)) * (0.3 + 0.7 * lit), 0, 0, 1.5);
        }
      }
    });
  }
  function columns(fb, p) {
    const xs = p.xs || [], st = p.state || [], y0 = p.y0 || 600, y1 = p.y1 || 700, h = Math.max(20, y1 - y0);
    xs.forEach((x, k) => {
      const r = rng(seedOf("col" + k)), s = st[k] || "lit", sink = s === "sink" ? 40 : 0;
      const g = s === "lit" ? 1 : s === "wait" ? 0.42 : s === "sink" ? 0.7 : 0.28;
      const n = 260 + h * 2.2;
      for (const i of fb.take(n)) {
        const v = r(), core = r() < 0.55, dx = core ? r.n() * 7 : r.n() * 22, taper = Math.sin(Math.PI * (0.03 + 0.94 * v));
        fb.put(i, x + dx, y0 + sink - h * 0.12 + v * h * 1.24, r.n() * 30, 6, (core ? 0.22 + 0.34 * r() * r() : 0.08 + 0.14 * r()) * g * taper, 0, 0, 1.5);
      }
    });
  }
  function effect(fb, p) {
    const pairs = p.pairs || [], n = p.n || 900;
    pairs.forEach((q, k) => {
      const r = rng(seedOf("eff" + k)), sd = q.sd || 60, h = q.h || 70, cls2 = q.cat ? 3 : 1;
      for (let c = 0; c < 2; c++) {
        const cx = q.x + (c ? q.d * sd : 0);
        for (const i of fb.take(n)) {
          const g = r.n(), v = r.n();
          fb.put(i, cx + g * sd, q.y + v * h * 0.3 + (c ? 3 : -3), r.n() * 8, c ? 1 : 2, 0.16 + 0.34 * Math.exp(-g * g / 2), 0, 0, 0.6);
        }
      }
      if (q.ci) {
        const lo = q.x + q.ci[0] * sd, hi = q.x + q.ci[1] * sd;
        for (const i of fb.take(700)) fb.put(i, lo + r() * (hi - lo), q.y + h * 0.62 + r.n() * 2, 0, cls2, 0.28 + 0.2 * r(), 0, 0, 0.4);
      }
    });
  }
  var clamp01 = (v) => v < 0 ? 0 : v > 1 ? 1 : v;
  function crowdMany(fb, p, out) {
    const n = Math.min(p.n | 0, 3600), k = p.lit === void 0 ? n : p.lit | 0, R = p.rect || { x: 560, y: 380, w: 800, h: 300 }, C = Math.max(1, p.clusters | 0 || 1);
    const r = rng(seedOf("crowd" + n + "x" + C)), ghost = p.ghost ? 0.3 : 1;
    const centres = [];
    const cols = Math.ceil(Math.sqrt(C * R.w / R.h)), rows = Math.ceil(C / cols);
    for (let c = 0; c < C; c++) {
      const cx = C === 1 ? R.x + R.w / 2 : R.x + (c % cols + 0.5 + (r() - 0.5) * 0.5) * R.w / cols, cy = C === 1 ? R.y + R.h / 2 : R.y + (Math.floor(c / cols) + 0.5 + (r() - 0.5) * 0.4) * R.h / rows;
      centres.push([cx, cy]);
    }
    const spread = C === 1 ? [R.w * 0.3, R.h * 0.3] : [R.w / cols * 0.22, R.h / rows * 0.22];
    const M = Math.min(C, p.marked | 0), mk = new Uint8Array(C);
    let st = 7;
    while (C % st === 0 && st < C) st += 2;
    for (let q = 0; q < M; q++) mk[q * st % C] = 1;
    let j = 0;
    for (const i of fb.exact(n)) {
      const ci = j % C, c = centres[ci], lit = j < k;
      j++;
      const x = c[0] + r.n() * spread[0], y = c[1] + r.n() * spread[1], hi = M ? mk[ci] ? 1.9 : 0.85 : 1.5 + 0.45 * r();
      fb.put(i, x, y, r.n() * 6, lit ? 1 : 0, (lit ? hi : 0.35) * ghost, 6, 0, 0.8, clamp01((x - R.x) / R.w), 0);
    }
    if (out) out.mk = mk;
    if (out) {
      out.centres = centres;
      out.spread = spread;
    }
  }
  function sides2(fb, p) {
    const share = p.share === void 0 ? 0.5 : p.share, tot = 18e3, rs = (p.r || 120) / 120;
    [[p.a, 1 - share, p.aKind], [p.b, share, p.bKind]].forEach(([d, sh, kind], k) => {
      if (!d) return;
      const r = rng(seedOf("side" + k)), n = tot * Math.max(0.04, sh);
      if (kind === "flash") {
        for (const i of fb.take(700)) {
          const g = Math.abs(r.n());
          const a = r() * 6.2832, rr = (10 + g * 46) * rs;
          fb.put(i, d.x + Math.cos(a) * rr, d.y + Math.sin(a) * rr, r.n() * 10, 6, (0.12 + 0.3 * r() * r()) * Math.exp(-g * 0.6), 0, 0, 1);
        }
      } else if (kind === "build") {
        for (const i of fb.take(n)) {
          const g = r.n(), v = Math.abs(r.n());
          fb.put(i, d.x + g * 110 * rs, d.y + (60 - v * 60) * rs, r.n() * 30, 6, (0.12 + 0.32 * Math.exp(-g * g / 2)) * Math.exp(-v * 0.6), 0, 0, 3);
        }
      } else cloud(fb, n, r, d.x, d.y, 0, 120 * rs, 100 * rs, 60, 0.25, 0.75, 8, 6);
    });
  }
  function words(fb, p, glyphPts, settled) {
    const G = glyphPts ? glyphPts.length / 3 : 0;
    if (!G) return;
    const r = rng(seedOf("words" + G)), keep = p.mode === "release" ? 0 : p.keep === void 0 ? 0.15 : p.keep, n = Math.min(24e3, G * 2.2);
    const mode = p.mode || "hold";
    fb.meta.relaxAt = mode === "release" ? 1 : p.slow ? 4.2 : 2.8;
    fb.meta.relaxDur = mode === "release" ? 1.4 : p.slow ? 2.4 : 1.6;
    if (mode === "pourSrc") {
      const F2 = p.from || [{ x: 960, y: 900 }], r3 = rng(seedOf("pour"));
      for (const i of fb.take(n)) {
        const q = F2[Math.floor(r3() * F2.length)];
        fb.put(i, q.x + r3.n() * 9, q.y + r3.n() * 9, r3.n() * 6, 5, 0.1, 0, 0, 0.3);
      }
      fb.meta.glyph = false;
      return;
    }
    if (settled && mode === "release") return;
    if (settled) {
      const r2 = rng(seedOf("wordsK" + G));
      for (const i of fb.take(n * keep)) {
        const g = Math.floor(r2() * G);
        fb.put(i, glyphPts[g * 3] + (r2() - 0.5) * 1.6, glyphPts[g * 3 + 1] + (r2() - 0.5) * 1.6, (r2() - 0.5) * 6, 5, 0.34, 0, 0, 0.4);
      }
      return;
    }
    for (const i of fb.take(n)) {
      const g = Math.floor(r() * G), gx = glyphPts[g * 3] + (r() - 0.5) * 1.6, gy = glyphPts[g * 3 + 1] + (r() - 0.5) * 1.6, stay = r() < keep;
      const dx = 960 + (r() - 0.5) * 9e3, dy = 540 + (r() - 0.5) * 5e3, dz = -4e3 - r() * 3e3;
      fb.put(i, gx, gy, (r() - 0.5) * 3, 1, 0.62, 3, stay ? 0.85 : 0.1, dx - 960, 540 - dy, Math.floor(dz) + glyphPts[g * 3 + 2] * 0.999);
    }
    fb.meta.glyph = true;
  }
  function halo(fb, R, kind) {
    const r = rng(seedOf("halo")), q = kind === "tool" ? 0.5 : kind === "still" ? 0.6 : 1;
    for (const i of fb.take(1400)) {
      const side = r(), d = 28 + Math.abs(r.n()) * 150;
      let x, y;
      if (side < 0.25) {
        x = R.x + r() * R.w;
        y = R.y - d;
      } else if (side < 0.5) {
        x = R.x - d;
        y = R.y + r() * R.h;
      } else if (side < 0.75) {
        x = R.x + R.w + d;
        y = R.y + r() * R.h;
      } else {
        x = R.x + r() * R.w;
        y = R.y + R.h + d;
      }
      fb.put(i, x, y, r.n() * 120, 1, (0.04 + 0.16 * Math.exp(-d / 90)) * q * r(), 0, 0, 6);
    }
    if (kind === "still") return;
    for (const i of fb.take(5200)) {
      const u = r.n() * 0.34, dy = Math.abs(r.n()) * 70 + Math.abs(r.n()) * 30, x = R.x + R.w * (0.5 + u);
      fb.put(i, x, R.y + R.h + 34 + dy, r.n() * 80 - 40, 0, (0.06 + 0.3 * Math.exp(-dy / 55)) * Math.exp(-u * u * 4) * q, 0, 0, 4);
    }
  }

  // world/src/engine.js
  var TEX_W = 512;
  var N_MAX = 512 * 384;
  var TIERS = [
    { n: N_MAX, scale: 1, bloom: true, refl: true, sky: 1, trails: 1.25, blv: 5, bloomMul: 1.35, name: "ultra" },
    { n: 147456, scale: 1, bloom: true, refl: true, sky: 1, trails: 1.12, blv: 5, bloomMul: 1.2, name: "max" },
    { n: 98304, scale: 1, bloom: true, refl: true, sky: 1, trails: 1, name: "high" },
    { n: 98304, scale: 1, bloom: true, refl: false, sky: 0.5, trails: 1, name: "sky\xBD" },
    { n: 98304, scale: 1, bloom: true, refl: false, sky: 0.5, trails: 0.7, name: "trails70" },
    { n: 65536, scale: 1, bloom: true, refl: false, sky: 0.5, trails: 0.55, name: "mid" },
    { n: 45056, scale: 0.8, bloom: true, refl: false, sky: 0.5, trails: 0.45, name: "low" },
    { n: 28672, scale: 0.7, bloom: false, refl: false, sky: 0.5, trails: 0.35, name: "min" }
  ];
  var MOODS = {
    B: { zenith: [0.016, 0.016, 0.06], horizon: [0.075, 0.05, 0.15], glowCol: [1, 0.6, 0.42], glow: 0.16, horizonY: 1012, ground: [6e-3, 6e-3, 0.018], veilCol: [0.32, 0.26, 0.62], veil: 0.42, veilScale: 1, curtain: 0, shaft: 0, grat: 0, stars: 1, refl: 0.55, reflTint: [0.9, 0.85, 1], matterTint: [1, 0.96, 0.92], matterAlt: [0.85, 0.8, 1], matterMix: 0.15 },
    D: { zenith: [5e-3, 0.012, 0.045], horizon: [0.035, 0.06, 0.15], glowCol: [0.45, 0.6, 1], glow: 0.18, horizonY: 975, ground: [4e-3, 8e-3, 0.02], veilCol: [0.3, 0.42, 0.75], veil: 0.22, veilScale: 0.7, curtain: 0, shaft: 0, grat: 0, stars: 1.6, refl: 0.8, reflTint: [0.85, 0.92, 1], matterTint: [1, 1, 1], matterAlt: [0.78, 0.86, 1], matterMix: 0.6 },
    F: { zenith: [0, 0.03, 0.04], horizon: [0.02, 0.11, 0.12], glowCol: [0.35, 0.85, 0.78], glow: 0.16, horizonY: 1030, ground: [0, 0.01, 0.012], veilCol: [0.2, 0.55, 0.52], veil: 0.16, veilScale: 0.6, curtain: 0, shaft: 0, grat: 1, stars: 1.3, refl: 0.4, reflTint: [0.8, 1, 0.95], matterTint: [1, 1, 1], matterAlt: [0.72, 0.95, 0.92], matterMix: 0.45 },
    G: { zenith: [0.05, 0.025, 0.06], horizon: [0.34, 0.14, 0.11], glowCol: [1, 0.56, 0.3], glow: 0.55, horizonY: 905, ground: [0.025, 0.01, 0.012], veilCol: [0.85, 0.42, 0.38], veil: 0.42, veilScale: 1.2, curtain: 0.55, shaft: 0, grat: 0, stars: 0.4, refl: 0.9, reflTint: [1, 0.85, 0.7], matterTint: [1, 0.9, 0.8], matterAlt: [1, 0.72, 0.66], matterMix: 0.3 },
    H: { zenith: [0.03, 0.015, 0.035], horizon: [0.17, 0.08, 0.12], glowCol: [0.8, 0.45, 0.52], glow: 0.26, horizonY: 1012, ground: [0.012, 6e-3, 0.012], veilCol: [0.5, 0.3, 0.42], veil: 0.2, veilScale: 0.5, curtain: 0, shaft: 0, grat: 0, stars: 0.8, refl: 0.5, reflTint: [1, 0.85, 0.9], matterTint: [1, 0.94, 0.93], matterAlt: [0.95, 0.76, 0.82], matterMix: 0.4 },
    C: { zenith: [6e-3, 6e-3, 0.01], horizon: [0.018, 0.016, 0.02], glowCol: [1, 0.8, 0.6], glow: 0.05, horizonY: 798, ground: [4e-3, 4e-3, 5e-3], veilCol: [0.55, 0.48, 0.38], veil: 0.05, veilScale: 0.8, curtain: 0, shaft: 0.32, grat: 0, stars: 0.15, refl: 0.7, reflTint: [1, 0.9, 0.8], matterTint: [1, 0.95, 0.88], matterAlt: [1, 1, 1], matterMix: 0 },
    I: { zenith: [4e-3, 4e-3, 8e-3], horizon: [0.03, 0.03, 0.05], glowCol: [0.9, 0.7, 0.6], glow: 0.1, horizonY: 960, ground: [2e-3, 2e-3, 4e-3], veilCol: [0.2, 0.2, 0.3], veil: 0.04, veilScale: 0.5, curtain: 0, shaft: 0, grat: 0, stars: 0.6, refl: 0.4, reflTint: [1, 1, 1], matterTint: [1, 1, 1], matterAlt: [1, 1, 1], matterMix: 0 },
    A: { zenith: [0.06, 0.03, 0.07], horizon: [0.42, 0.18, 0.14], glowCol: [1, 0.48, 0.34], glow: 0.6, horizonY: 930, ground: [0.03, 0.012, 0.012], veilCol: [0.9, 0.5, 0.35], veil: 0.3, veilScale: 1, curtain: 0.3, shaft: 0, grat: 0, stars: 0.3, refl: 0.8, reflTint: [1, 0.85, 0.7], matterTint: [1, 0.92, 0.85], matterAlt: [1, 0.6, 0.5], matterMix: 0.2 }
  };
  var moodClone = (m) => JSON.parse(JSON.stringify(m));
  var moodLerpInto = (o, a, b, t) => {
    for (const k in b) {
      if (Array.isArray(b[k])) {
        for (let i = 0; i < b[k].length; i++) o[k][i] = a[k][i] + (b[k][i] - a[k][i]) * t;
      } else o[k] = a[k] + (b[k] - a[k]) * t;
    }
    return o;
  };
  function compile(gl, type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) + "\n" + src.split("\n").map((l, i) => i + 1 + ": " + l).join("\n"));
    return s;
  }
  function program(gl, vs, fs) {
    const p = gl.createProgram();
    gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vs));
    gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const info = gl.getActiveUniform(p, i);
      const name = info.name.replace(/\[0\]$/, "");
      u[name] = gl.getUniformLocation(p, info.name);
    }
    return { p, u };
  }
  var World = class {
    constructor(canvas, opts = {}) {
      this.canvas = canvas;
      this.opts = opts;
      this.tier = opts.tier || 0;
      this.quiet = new Float32Array(32);
      this.quietN = 0;
      this.zones = new Float32Array(96);
      this.zoneW = new Float32Array(24);
      this.zoneWC = new Float32Array(24);
      this.pulseBuf = new Float32Array([0, 0, 0, -99, 0, 0, 0, -99, 0, 0, 0, -99, 0, 0, 0, -99]);
      this.pulseS = new Float32Array(4);
      this.pulseI = 0;
      this.via0 = new Float32Array(4);
      this.via3 = new Float32Array(3);
      this.lost = false;
      this.flags = { sky: true, veils: true, refl: true, threads: true, bokeh: false };
      this.moodFrom = MOODS.B;
      this.moodTo = MOODS.B;
      this.moodT0 = -1e9;
      this.moodName = "B";
      canvas.addEventListener("webglcontextlost", (e) => {
        e.preventDefault();
        this.lost = true;
        opts.onLost && opts.onLost();
      });
      canvas.addEventListener("webglcontextrestored", () => {
        this.init();
        this.lost = false;
        this.reupload();
        opts.onRestored && opts.onRestored();
      });
      this.init();
    }
    init() {
      const gl = this.canvas.getContext("webgl2", { antialias: false, alpha: false, depth: false, stencil: false, premultipliedAlpha: false, preserveDrawingBuffer: !!this.opts.preserve, powerPreference: "high-performance" });
      if (!gl) throw new Error("WebGL2 unavailable");
      this.gl = gl;
      this.half = !!gl.getExtension("EXT_color_buffer_half_float") || !!gl.getExtension("EXT_color_buffer_float");
      gl.getExtension("EXT_color_buffer_float");
      this.progP = program(gl, PARTICLE_VS, PARTICLE_FS);
      this.progS = program(gl, SPRITE_VS, SPRITE_FS);
      this.progPre = program(gl, QUAD_VS, PREFILTER_FS);
      this.progDown = program(gl, QUAD_VS, DOWN_FS);
      this.progUp = program(gl, QUAD_VS, UP_FS);
      this.progComp = program(gl, QUAD_VS, COMPOSITE_FS);
      this.progSky = program(gl, QUAD_VS, SKY_FS);
      this.progT = program(gl, THREAD_VS, THREAD_FS);
      this.quadVao = gl.createVertexArray();
      gl.bindVertexArray(this.quadVao);
      const qb = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, qb);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      this.spriteVao = gl.createVertexArray();
      gl.bindVertexArray(this.spriteVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, qb);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      this.spriteBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.spriteBuf);
      this.spriteData = new Float32Array(512 * 12);
      gl.bufferData(gl.ARRAY_BUFFER, this.spriteData.byteLength, gl.DYNAMIC_DRAW);
      for (let i = 0; i < 3; i++) {
        gl.enableVertexAttribArray(1 + i);
        gl.vertexAttribPointer(1 + i, 4, gl.FLOAT, false, 48, i * 16);
        gl.vertexAttribDivisor(1 + i, 1);
      }
      this.threadVao = gl.createVertexArray();
      gl.bindVertexArray(this.threadVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, qb);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      this.threadBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.threadBuf);
      this.threadData = new Float32Array(2048 * 12);
      gl.bufferData(gl.ARRAY_BUFFER, this.threadData.byteLength, gl.DYNAMIC_DRAW);
      for (let i = 0; i < 3; i++) {
        gl.enableVertexAttribArray(1 + i);
        gl.vertexAttribPointer(1 + i, 4, gl.FLOAT, false, 48, i * 16);
        gl.vertexAttribDivisor(1 + i, 1);
      }
      this.emptyVao = gl.createVertexArray();
      gl.bindVertexArray(null);
      const H2 = N_MAX / TEX_W;
      const mk = () => {
        const t = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, TEX_W, H2);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        return t;
      };
      this.tex = [[mk(), mk()], [mk(), mk()]];
      this.fromSlot = 0;
      this.toSlot = 1;
      this.buildTargets();
    }
    buildTargets() {
      const gl = this.gl;
      const T = TIERS[this.tier];
      const W2 = Math.round(1920 * T.scale), H2 = Math.round(1080 * T.scale);
      this.canvas.width = W2;
      this.canvas.height = H2;
      this.W = W2;
      this.H = H2;
      const fmt = this.half ? [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT] : [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE];
      const rt = (w, h) => {
        const t = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texImage2D(gl.TEXTURE_2D, 0, fmt[0], w, h, 0, fmt[1], fmt[2], null);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        const f = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, f);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
        return { t, f, w, h };
      };
      if (this.rts) for (const r of this.rts) {
        gl.deleteTexture(r.t);
        gl.deleteFramebuffer(r.f);
      }
      this.scene = rt(W2, H2);
      this.bl = [rt(W2 >> 1, H2 >> 1), rt(W2 >> 2, H2 >> 2), rt(W2 >> 3, H2 >> 3), rt(W2 >> 4, H2 >> 4), rt(W2 >> 5, H2 >> 5)];
      this.blUp = [rt(W2 >> 1, H2 >> 1), rt(W2 >> 2, H2 >> 2), rt(W2 >> 3, H2 >> 3), rt(W2 >> 4, H2 >> 4)];
      this.sky = rt(Math.round(1920 * T.sky), Math.round(1080 * T.sky));
      this.rts = [this.scene, ...this.bl, ...this.blUp, this.sky];
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    // World.mood(name): cross-evolve the sky, light and matter tint over `dur` seconds (never a cut)
    mood(name, now, { instant = false, dur = 2.8 } = {}) {
      const to = MOODS[name] || MOODS.B;
      this.moodFrom = instant ? to : moodClone(this.moodAt(now));
      this.moodTo = to;
      this.moodT0 = now;
      this.moodDur = dur;
      this.moodName = name;
    }
    moodAt(now) {
      const t = Math.min(1, Math.max(0, (now - this.moodT0) / (this.moodDur || 2.8)));
      this._mo = moodLerpInto(this._mo || moodClone(this.moodTo), this.moodFrom, this.moodTo, t * t * (3 - 2 * t));
      return this._mo;
    }
    setTier(t) {
      this.tier = Math.max(0, Math.min(TIERS.length - 1, t));
      this.buildTargets();
    }
    upload(slot, f) {
      const gl = this.gl;
      const H2 = N_MAX / TEX_W;
      gl.bindTexture(gl.TEXTURE_2D, this.tex[slot][0]);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, TEX_W, H2, gl.RGBA, gl.FLOAT, f.P);
      gl.bindTexture(gl.TEXTURE_2D, this.tex[slot][1]);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, TEX_W, H2, gl.RGBA, gl.FLOAT, f.A);
    }
    reupload() {
      if (this.fromF) this.upload(this.fromSlot, this.fromF);
      if (this.toF) this.upload(this.toSlot, this.toF);
    }
    flightEnd() {
      const fl = this.flight;
      return fl ? this.t0 + fl.stagger + fl.durMin + fl.durVar : -1e9;
    }
    // move the field to formation f, departing at t0, with flight params; ctx gives CPU mirror uniforms at time `now`
    setFormation(f, t0, flight, now, ctx) {
      if (!this.toF) {
        this.fromF = f;
        this.toF = f;
        this.upload(0, f);
        this.upload(1, f);
        this.t0 = -1e9;
        this.flight = flight;
        return;
      }
      if (now >= this.flightEnd()) {
        this.fromF = this.toF;
        const s = this.fromSlot;
        this.fromSlot = this.toSlot;
        this.toSlot = s;
      } else {
        const snap = this.snapshot(now, ctx);
        this.fromF = snap;
        this.upload(this.fromSlot, snap);
      }
      this.toF = f;
      this.upload(this.toSlot, f);
      this.t0 = t0;
      this.flight = flight;
    }
    snapshot(now, ctx) {
      const N2 = N_MAX, P = new Float32Array(N2 * 4), A = new Float32Array(N2 * 4);
      const fl = this.flight, a = [0, 0, 0], b = [0, 0, 0];
      const F = this.fromF, T = this.toF;
      for (let i = 0; i < N2; i++) {
        const r1 = hash(i, 1), r2 = hash(i, 2);
        let p = (now - this.t0 - r1 * fl.stagger) / (fl.durMin + r2 * fl.durVar);
        p = p < 0 ? 0 : p > 1 ? 1 : p;
        const q = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
        evalHomeCPU(F, i, ctx.from, a);
        evalHomeCPU(T, i, ctx.to, b);
        const o = i * 4;
        if (fl.via) {
          const k = fl.viaK, c = [fl.via[0] + (hash(i, 13) + hash(i, 16) - 1) * fl.spread[0], fl.via[1] + (hash(i, 14) + hash(i, 17) - 1) * fl.spread[1], fl.via[2] + (hash(i, 15) + hash(i, 18) - 1) * fl.spread[2]];
          for (let d = 0; d < 3; d++) {
            const lin = a[d] + (b[d] - a[d]) * q, bz = (1 - q) * (1 - q) * a[d] + 2 * (1 - q) * q * c[d] + q * q * b[d];
            P[o + d] = lin + (bz - lin) * k;
          }
        } else {
          P[o] = a[0] + (b[0] - a[0]) * q;
          P[o + 1] = a[1] + (b[1] - a[1]) * q;
          P[o + 2] = a[2] + (b[2] - a[2]) * q;
        }
        P[o + 3] = p < 0.5 ? F.P[o + 3] : T.P[o + 3];
        A[o] = 0;
        A[o + 1] = 14;
        A[o + 2] = 0;
        A[o + 3] = 0;
      }
      return { P, A, meta: { snapshot: true } };
    }
    pulse(origin, t, strength = 1) {
      const i = this.pulseI++ % 4;
      this.pulseBuf[i * 4] = origin[0];
      this.pulseBuf[i * 4 + 1] = origin[1];
      this.pulseBuf[i * 4 + 2] = origin[2];
      this.pulseBuf[i * 4 + 3] = t;
      this.pulseS[i] = strength;
    }
    setQuiet(list) {
      this.quiet.fill(0);
      this.quietN = Math.min(8, list.length);
      for (let i = 0; i < this.quietN; i++) this.quiet.set(list[i], i * 4);
    }
    setZoneFade(f) {
      if (!this.zoneWt) return;
      for (let i = 0; i < 24; i++) {
        this.zoneW[i] = (this.zoneWt[i] || 0) * f[i];
        this.zoneWC[i] = (this.zoneWCt[i] || 0) * f[i];
      }
    }
    setTextZones(list) {
      this.zoneW.fill(0);
      this.zoneWC.fill(0);
      this.zoneWt = this.zoneWt || new Float32Array(24);
      this.zoneWCt = this.zoneWCt || new Float32Array(24);
      this.zoneWt.fill(0);
      this.zoneWCt.fill(0);
      list.slice(0, 24).forEach((z, i) => {
        this.zones.set([z.x0, z.y0, z.x1, z.y1], i * 4);
        this.zoneW[i] = z.w;
        this.zoneWC[i] = z.wc ?? z.w;
        this.zoneWt[i] = z.w;
        this.zoneWCt[i] = z.wc ?? z.w;
      });
    }
    // frame: { now, drift, view, viewProj, camXY, dim, gain, tint, focus, aperture, burst, sprites[], fromMeta, toMeta, bloomK, glow }
    // GPU time per frame where the browser exposes a timer query (EXT_disjoint_timer_query_webgl2); otherwise null
    gpuBegin() {
      const gl = this.gl;
      if (this.tq === void 0) this.tq = gl.getExtension("EXT_disjoint_timer_query_webgl2") || null;
      if (!this.tq || this.qOpen) return;
      this.qPend = this.qPend || [];
      if (this.qPend.length > 3) return;
      const q = gl.createQuery();
      gl.beginQuery(this.tq.TIME_ELAPSED_EXT, q);
      this.qOpen = q;
    }
    gpuEnd() {
      const gl = this.gl;
      if (!this.tq) return;
      if (this.qOpen) {
        gl.endQuery(this.tq.TIME_ELAPSED_EXT);
        this.qPend.push(this.qOpen);
        this.qOpen = null;
      }
      while (this.qPend.length && gl.getQueryParameter(this.qPend[0], gl.QUERY_RESULT_AVAILABLE)) {
        const q = this.qPend.shift();
        if (!gl.getParameter(this.tq.GPU_DISJOINT_EXT)) {
          const ms = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6;
          this.gpuMs = this.gpuMs == null ? ms : this.gpuMs * 0.9 + ms * 0.1;
        }
        gl.deleteQuery(q);
      }
    }
    render(fr2) {
      if (this.lost) return;
      const gl = this.gl, T = TIERS[this.tier];
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.scene.f);
      gl.viewport(0, 0, this.W, this.H);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      const P = this.progP, u = P.u;
      gl.useProgram(P.p);
      const tx = [this.tex[this.fromSlot][0], this.tex[this.fromSlot][1], this.tex[this.toSlot][0], this.tex[this.toSlot][1]];
      ["uFromP", "uFromA", "uToP", "uToA"].forEach((n, i) => {
        gl.activeTexture(gl.TEXTURE0 + i);
        gl.bindTexture(gl.TEXTURE_2D, tx[i]);
        gl.uniform1i(u[n], i);
      });
      gl.uniform1i(u.uTexW, TEX_W);
      gl.uniformMatrix4fv(u.uViewProj, false, fr2.viewProj);
      gl.uniformMatrix4fv(u.uView, false, fr2.view);
      const fl = this.flight || { stagger: 0, durMin: 1, durVar: 0, swirl: 0 };
      gl.uniform1f(u.uTime, fr2.now);
      gl.uniform1f(u.uDrift, fr2.drift);
      gl.uniform1f(u.uT0, this.t0);
      gl.uniform1f(u.uStagger, fl.stagger);
      gl.uniform1f(u.uDurMin, fl.durMin);
      gl.uniform1f(u.uDurVar, fl.durVar);
      gl.uniform1f(u.uSwirl, fl.swirl);
      const mf = fr2.fromCtx, mt = fr2.toCtx;
      gl.uniform4fv(u.uLinesF, mf.lines);
      gl.uniform4fv(u.uLinesT, mt.lines);
      gl.uniform4fv(u.uChartF, mf.chart);
      gl.uniform4fv(u.uChartT, mt.chart);
      gl.uniform1f(u.uRevealF, mf.reveal);
      gl.uniform1f(u.uRevealT, mt.reveal);
      gl.uniform1f(u.uRelaxF, mf.relax);
      gl.uniform1f(u.uRelaxT, mt.relax);
      gl.uniform4fv(u.uPulse, this.pulseBuf);
      gl.uniform1fv(u.uPulseS, this.pulseS);
      gl.uniform4fv(u.uBurst, fr2.burst);
      gl.uniform1f(u.uString, fr2.string || 0);
      gl.uniform1f(u.uTravZ, fr2.travZ || 0);
      gl.uniform1f(u.uToZ, fr2.toZ || 0);
      gl.uniform4fv(u.uVia, this.via0);
      gl.uniform3fv(u.uViaSpread, this.via3);
      gl.uniform1f(u.uFlightGlow, fl.glow ?? 0.45);
      gl.uniform1f(u.uArriveDim, fr2.arriveDim || 0);
      const M = this.moodAt(fr2.now);
      this.curMood = M;
      gl.uniform3fv(u.uMatterTint, M.matterTint);
      gl.uniform3fv(u.uMatterAlt, M.matterAlt);
      gl.uniform1f(u.uMatterMix, M.matterMix);
      gl.uniform1f(u.uTint, fr2.tint);
      gl.uniform1f(u.uDim, fr2.dim);
      gl.uniform1f(u.uGain, fr2.gain * (T.n > 98304 ? Math.pow(98304 / T.n, 0.85) : 1));
      gl.uniform1f(u.uFocus, fr2.focus);
      gl.uniform1f(u.uAperture, fr2.aperture);
      gl.uniform1f(u.uPxScale, T.scale);
      gl.uniform1f(u.uDist, fr2.dist);
      gl.uniform1f(u.uSizeMul, fr2.sizeMul || 1);
      if (fr2.sky) gl.uniform2f(u.uPoleW, fr2.sky.pole[0] - 960, 540 - fr2.sky.pole[1]);
      gl.uniform4fv(u.uZones, this.zones);
      gl.uniform1fv(u.uZoneW, this.zoneW);
      gl.bindVertexArray(this.emptyVao);
      gl.drawArrays(gl.POINTS, 0, T.n);
      const ns2 = Math.min(fr2.ns || 0, 512);
      if (ns2) {
        const d = fr2.spriteData;
        gl.useProgram(this.progS.p);
        gl.uniformMatrix4fv(this.progS.u.uViewProj, false, fr2.viewProj);
        gl.uniformMatrix4fv(this.progS.u.uView, false, fr2.view);
        gl.uniform1f(this.progS.u.uDist, fr2.dist);
        gl.bindVertexArray(this.spriteVao);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.spriteBuf);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, d, 0, ns2 * 12);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, ns2);
      }
      const nt2 = this.flags.threads ? Math.min(fr2.nt || 0, 2048) : 0;
      if (nt2) {
        const d = fr2.threadData;
        gl.useProgram(this.progT.p);
        gl.uniformMatrix4fv(this.progT.u.uViewProj, false, fr2.viewProj);
        gl.bindVertexArray(this.threadVao);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.threadBuf);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, d, 0, nt2 * 12);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, nt2);
      }
      gl.disable(gl.BLEND);
      gl.bindVertexArray(this.quadVao);
      const pass = (prog, target, src, setup) => {
        gl.bindFramebuffer(gl.FRAMEBUFFER, target ? target.f : null);
        gl.viewport(0, 0, target ? target.w : this.W, target ? target.h : this.H);
        gl.useProgram(prog.p);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, src.t);
        gl.uniform1i(prog.u.uTex, 0);
        if (prog.u.uTexel) gl.uniform2f(prog.u.uTexel, 1 / src.w, 1 / src.h);
        setup && setup(prog.u);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      };
      let bloomTex = null;
      if (T.bloom && fr2.bloomK > 0) {
        pass(this.progPre, this.bl[0], this.scene, (uu) => gl.uniform1f(uu.uThr, fr2.bloomThr || 0.25));
        const LV = T.blv || 4;
        for (let i = 1; i < LV; i++) pass(this.progDown, this.bl[i], this.bl[i - 1]);
        let src = this.bl[LV - 1];
        for (let i = LV - 2; i >= 0; i--) {
          pass(this.progUp, this.blUp[i], src, (uu) => {
            gl.activeTexture(gl.TEXTURE1);
            gl.bindTexture(gl.TEXTURE_2D, this.bl[i].t);
            gl.uniform1i(uu.uBase, 1);
            gl.uniform1f(uu.uMix, 1);
          });
          src = this.blUp[i];
        }
        bloomTex = this.blUp[0];
      }
      const M2 = this.curMood;
      if (this.flags.sky) {
        const K = this.progSky.u;
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.sky.f);
        gl.viewport(0, 0, this.sky.w, this.sky.h);
        gl.useProgram(this.progSky.p);
        gl.uniform1f(K.uTime, fr2.grainT);
        gl.uniform3fv(K.uCam, fr2.cam3 || [0, 0, 0]);
        const SK = fr2.sky;
        gl.uniform3fv(K.uZenith, M2.zenith);
        gl.uniform3fv(K.uHorizon, M2.horizon);
        gl.uniform3fv(K.uGlowCol, M2.glowCol);
        gl.uniform1f(K.uGlow, M2.glow);
        gl.uniform2fv(K.uGlowPos, M2.glowPos);
        gl.uniform2fv(K.uPole, SK.pole);
        gl.uniform1f(K.uSpacing, M2.spacing);
        gl.uniform1f(K.uRingA, M2.ringA * (this.flags.veils ? 1 : 0));
        gl.uniform1f(K.uRot, SK.rot);
        gl.uniform1f(K.uTicks, M2.ticks);
        gl.uniform1f(K.uRadial, M2.radial);
        gl.uniform1f(K.uNotes, M2.notes * SK.notes);
        gl.uniform1f(K.uLayer2, M2.layer2);
        gl.uniform1f(K.uFade, SK.fade);
        gl.uniform4fv(K.uBodies, SK.bodies);
        gl.uniform1f(K.uBodyA, SK.bodyA);
        gl.uniform4fv(K.uWaves, SK.waves);
        gl.uniform2f(K.uScrH, SK.scrH[0], SK.scrH[1]);
        gl.uniform1f(K.uWaveW, SK.waveW);
        gl.uniform1f(K.uWaveL, SK.waveL);
        gl.uniform1f(K.uPxScale, T.sky);
        gl.uniform1f(K.uTrailLen, (M2.trailLen + SK.creep) * (SK.lenMul || 1));
        gl.uniform1f(K.uTrailA, M2.trailA * (this.flags.trails === false ? 0 : 1));
        gl.uniform1f(K.uDensity, T.trails ?? 1);
        gl.uniform1f(K.uDawn, M2.dawn);
        gl.uniform1f(K.uBandA, M2.bandA);
        gl.uniform2fv(K.uBandDir, M2.bandDir);
        gl.uniform1f(K.uBandOff, M2.bandOff);
        gl.uniform3fv(K.uLineCol, M2.lineCol);
        gl.uniform1f(K.uPhase, SK.phase);
        gl.uniform1f(K.uHiG, SK.hiG);
        gl.uniform1f(K.uHiA, SK.hiA);
        gl.uniform1f(K.uNear, M2.near);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      const C = this.progComp;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, this.W, this.H);
      gl.useProgram(C.p);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.scene.t);
      gl.uniform1i(C.u.uScene, 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, bloomTex ? bloomTex.t : this.bl[3].t);
      gl.uniform1i(C.u.uBloom, 1);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, this.sky.t);
      gl.uniform1i(C.u.uSky, 2);
      gl.uniform3fv(C.u.uVeilCol, M2.lineCol);
      gl.uniform1f(C.u.uScreenOn, fr2.screenOn || 0);
      gl.uniform3fv(C.u.uWarmCol, fr2.warmCol);
      gl.uniform3fv(C.u.uZenith, M2.zenith);
      gl.uniform3fv(C.u.uHorizon, M2.horizon);
      gl.uniform3fv(C.u.uGlowCol, M2.glowCol);
      gl.uniform1f(C.u.uGlowS, M2.glow);
      gl.uniform2fv(C.u.uGlowPos, M2.glowPos);
      gl.uniform1f(C.u.uWarm, fr2.warm || 0);
      gl.uniform1f(C.u.uHorizonY, M2.horizonY + (fr2.horizonShift || 0));
      gl.uniform1f(C.u.uRefl, T.refl && this.flags.refl ? M2.refl : 0);
      gl.uniform1f(C.u.uStars, M2.stars);
      gl.uniform1f(C.u.uSkyOn, this.flags.sky ? 1 : 0);
      gl.uniform1f(C.u.uVeilOn, this.flags.veils ? 1 : 0);
      gl.uniform3fv(C.u.uReflTint, M2.reflTint);
      gl.uniform1f(C.u.uBloomK, bloomTex ? fr2.bloomK * (T.bloomMul || 1) : 0);
      gl.uniform1f(C.u.uTime, fr2.grainT);
      gl.uniform1f(C.u.uGrain, 0.016);
      gl.uniform1f(C.u.uBgDim, fr2.bgDim || 1);
      gl.uniform1f(C.u.uExposure, fr2.exposure || 1.2);
      gl.uniform2f(C.u.uCam, fr2.camXY[0], fr2.camXY[1]);
      gl.uniform4fv(C.u.uQuiet, this.quiet);
      gl.uniform1f(C.u.uQuietN, this.quietN);
      gl.uniform4fv(C.u.uZones, this.zones);
      gl.uniform1fv(C.u.uZoneW, this.zoneWC);
      gl.uniform1f(C.u.uZoneDark, fr2.zoneDark ?? 0.6);
      gl.uniform4fv(C.u.uGlowRect, fr2.glowRect || [0, 0, 0, 0]);
      gl.uniform1f(C.u.uGlow, fr2.glow || 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
  };

  // world/src/stub.js
  function makeStub() {
    "use strict";
    var W2 = 1920, H2 = 1080;
    var MOODS2 = {
      // ground tone, amount of light, speed of drift, warmth (0 cool .. 1 warm)
      bright: { base: [30, 22, 17], light: 0.62, speed: 1, warm: 1 },
      light: { base: [24, 19, 15], light: 0.46, speed: 0.7, warm: 0.85 },
      calm: { base: [18, 14, 12], light: 0.32, speed: 0.35, warm: 0.75 },
      deep: { base: [10, 8, 7], light: 0.16, speed: 0.22, warm: 0.6 },
      low: { base: [13, 11, 10], light: 0.2, speed: 0.2, warm: 0.45 },
      still: { base: [13, 11, 10], light: 0.2, speed: 0, warm: 0.45 }
    };
    var host2, lo, lx, hi, hx, raf2 = 0, last = 0;
    var freezeAmbient = /[?&]still=1/.test(location.search);
    var amb2 = 0;
    var mood = { cur: copyMood(MOODS2.calm), to: MOODS2.calm, name: "calm" };
    var tokens = {};
    var forms2 = {}, olds = [];
    var zones2 = [], emph2 = {}, links2 = {}, lights2 = { n: 0, rects: [] }, screen = { rect: null, shown: 0 };
    var crowdSky = { joined: 0, checkedIn: 0, seats: 9 };
    var pulseV = 0, level = 0, levelS2 = 0, rhythm = null, lastBeatKey2 = "", rings = [], stillOn2 = false, hold = 0;
    function copyMood(m) {
      return { base: m.base.slice(), light: m.light, speed: m.speed, warm: m.warm };
    }
    function now() {
      return performance.now();
    }
    function clamp2(v, a, b) {
      return v < a ? a : v > b ? b : v;
    }
    function ease(t) {
      t = clamp2(t, 0, 1);
      return 1 - Math.pow(1 - t, 3);
    }
    function easeIO(t) {
      t = clamp2(t, 0, 1);
      return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    }
    function readTokens2() {
      var cs = getComputedStyle(document.documentElement), g = function(n, d) {
        return (cs.getPropertyValue(n) || "").trim() || d;
      };
      tokens = {
        accent: g("--accent", "#f3b56f"),
        ink: g("--ink", "#f4ede3"),
        goal: g("--cat-goal", "#f3b56f"),
        process: g("--cat-process", "#86cfc4"),
        relation: g("--cat-relation", "#ee9cb3"),
        toolGround: g("--tool-ground", ""),
        pro: g("--cat-pro", "#a9b8ff"),
        full: g("--v-full", "#f3d2a2"),
        part: g("--v-part", "#c8a27a"),
        none: g("--v-none", "rgba(244,237,227,.42)")
      };
    }
    function col(name) {
      return tokens[name] || name || tokens.accent;
    }
    function rgba(c, a) {
      if (c[0] === "#") {
        var n = parseInt(c.slice(1), 16);
        return "rgba(" + (n >> 16 & 255) + "," + (n >> 8 & 255) + "," + (n & 255) + "," + a + ")";
      }
      var m = /rgba?\(([^,]+),([^,]+),([^,)]+)/.exec(c);
      return m ? "rgba(" + m[1] + "," + m[2] + "," + m[3] + "," + a + ")" : c;
    }
    function t0For(o) {
      return o && o.instant ? -1e9 : now();
    }
    function drawGround(t) {
      var m = mood.cur, k = 0.5;
      lx.setTransform(k, 0, 0, k, 0, 0);
      lx.globalCompositeOperation = "source-over";
      lx.fillStyle = "rgb(" + m.base.map(Math.round).join(",") + ")";
      lx.fillRect(0, 0, W2, H2);
      lx.globalCompositeOperation = "lighter";
      var L = m.light * (1 + 0.6 * pulseV + 0.5 * levelS2) + hold;
      blob(960 + 420 * Math.sin(amb2 * 0.07), 520 + 160 * Math.sin(amb2 * 0.05 + 1), 900, [196, 132, 84], 0.22 * L * (0.6 + 0.4 * m.warm));
      blob(560 + 300 * Math.cos(amb2 * 0.045), 760 + 120 * Math.sin(amb2 * 0.06), 760, [96, 92, 120], 0.13 * L);
      blob(1440 + 200 * Math.sin(amb2 * 0.05 + 2), 300 + 100 * Math.cos(amb2 * 0.04), 640, [168, 110, 86], 0.12 * L);
      if (screen.shown > 0.01 && screen.rect) {
        var r = screen.rect, a = screen.shown * (0.12 + 0.35 * levelS2 + 0.25 * pulseV);
        blob(r.x + r.w / 2, r.y + r.h / 2, Math.max(r.w, r.h) * 0.75, [210, 150, 100], a);
      }
      lights2.rects.forEach(function(rc, i) {
        if (i < lights2.n) blob(rc.x + rc.w / 2, rc.y + rc.h / 2, 60, [243, 181, 111], 0.18);
      });
      lx.globalCompositeOperation = "source-over";
      zones2.forEach(function(z) {
        var cx = z.x + z.w / 2, cy = z.y + z.h / 2, rx = z.w / 2 + 80, ry = z.h / 2 + 60;
        lx.save();
        lx.translate(cx, cy);
        lx.scale(1, ry / rx);
        var g = lx.createRadialGradient(0, 0, rx * 0.4, 0, 0, rx);
        var b = m.base.map(Math.round).join(",");
        g.addColorStop(0, "rgba(" + b + ",.5)");
        g.addColorStop(1, "rgba(" + b + ",0)");
        lx.fillStyle = g;
        lx.beginPath();
        lx.arc(0, 0, rx, 0, 6.2832);
        lx.fill();
        lx.restore();
      });
    }
    function blob(x, y, r, c, a) {
      if (a <= 2e-3) return;
      var g = lx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, "rgba(" + c[0] + "," + c[1] + "," + c[2] + "," + a + ")");
      g.addColorStop(1, "rgba(" + c[0] + "," + c[1] + "," + c[2] + ",0)");
      lx.fillStyle = g;
      lx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    function drawForm(f, t) {
      try {
        FORMS[f.name](f.params || {}, t - f.t0, t, amb2);
      } catch (e) {
      }
    }
    function softMass(x, y, rx, ry, a) {
      var g = hx.createRadialGradient(x, y, 0, x, y, Math.max(rx, ry));
      g.addColorStop(0, rgba(tokens.accent, a));
      g.addColorStop(1, rgba(tokens.accent, 0));
      hx.save();
      hx.translate(x, y);
      hx.scale(rx / Math.max(rx, ry), ry / Math.max(rx, ry));
      hx.translate(-x, -y);
      hx.fillStyle = g;
      hx.fillRect(x - Math.max(rx, ry), y - Math.max(rx, ry), 2 * Math.max(rx, ry), 2 * Math.max(rx, ry));
      hx.restore();
    }
    var FORMS = {
      none: function() {
      },
      river: function() {
      },
      seats: function() {
      },
      words: function() {
      },
      // the crisp DOM text is the settled picture; the calm world adds nothing
      effect: function(p, e) {
        var k = ease(e / 1200);
        (p.pairs || []).forEach(function(q) {
          var sd = q.sd || 60, h = q.h || 70;
          softMass(q.x, q.y, sd * 2, h * 0.5, 0.16 * k);
          softMass(q.x + q.d * sd * k, q.y, sd * 2, h * 0.5, 0.22 * k);
        });
      },
      masses: function(p, e) {
        var k = ease(e / 1e3);
        (p.items || []).forEach(function(it) {
          var lit = it.lit === void 0 ? 1 : it.lit, w = it.w || 360, h = it.h || 200;
          if (it.kind === "ring") {
            hx.strokeStyle = rgba(tokens.ink, 0.25 * k);
            hx.lineWidth = 1;
            hx.beginPath();
            hx.arc(it.x, it.y, w / 2, 0, 6.2832);
            hx.stroke();
          } else if (it.kind === "frame") {
            var R2 = w * 0.9;
            hx.strokeStyle = rgba(tokens.ink, 0.14 * k);
            hx.lineWidth = 1;
            hx.beginPath();
            hx.arc(it.x, it.y + R2 - h * 0.15, R2, -Math.PI / 2 - w / (2 * R2), -Math.PI / 2 + w / (2 * R2));
            hx.stroke();
          } else if (it.kind === "spark") dot(it.x, it.y, 0.8 * k * lit, 5);
          else softMass(it.x, it.y, w / 2, h / 2, 0.2 * k * (0.3 + 0.7 * lit));
        });
      },
      columns: function(p, e) {
        FORMS.split({ xs: p.xs, y0: p.y0, y1: p.y1, lit: p.light }, e);
      },
      constellation: function(p, e) {
        var pts = p.points || [], st = p.stagger || 110;
        pts.forEach(function(q, i) {
          dot(q.x, q.y, clamp2((e - i * st) / 300, 0, 1) * 0.8, 4);
        });
        var k = clamp2((e - pts.length * st) / 300, 0, 1);
        hx.strokeStyle = rgba(tokens.ink, 0.35 * k);
        hx.lineWidth = 1;
        (p.lines || []).forEach(function(l) {
          var a = pts[l[0]], b = pts[l[1]];
          if (!a || !b) return;
          hx.beginPath();
          hx.moveTo(a.x, a.y);
          hx.lineTo(b.x, b.y);
          hx.stroke();
        });
      },
      title: function(p, e, t, a) {
        var r = p.rect || { x: 260, y: 330, w: 1400, h: 380 }, cx = r.x + r.w / 2, base = r.y + r.h + 50;
        var settle = ease((e - 1900) / 1400), N2 = 90, arrived = 0;
        hx.globalCompositeOperation = "lighter";
        hx.lineCap = "round";
        for (var i = 0; i < N2; i++) {
          var u = i * 0.618034 % 1, ang = Math.PI * (1.05 + 0.9 * u) + (i % 2 ? Math.PI * 0.95 : 0);
          var sx = 960 + Math.cos(ang) * 1300, sy = 540 + Math.sin(ang) * 900;
          var ex = 60 + i * 0.381966 % 1 * 1800, ey = base;
          var mx = (sx + ex) / 2 + (ey - sy) * 0.35 * (i % 2 ? 1 : -1), my = (sy + ey) / 2 - (ex - sx) * 0.12;
          var t0 = 150 + i % 15 * 70 + i % 4 * 40, dur = 900 + i % 5 * 90, k = (e - t0) / dur;
          if (k >= 1) {
            arrived++;
            continue;
          }
          if (k <= 0) continue;
          var kk = ease(k), tail = 0.22;
          for (var j = 0; j < 6; j++) {
            var s0 = Math.max(0, kk - tail * (j + 1) / 6), s1 = Math.max(0, kk - tail * j / 6);
            var q0 = bez(sx, sy, mx, my, ex, ey, s0), q1 = bez(sx, sy, mx, my, ex, ey, s1);
            hx.strokeStyle = rgba(tokens.accent, 0.75 * (1 - j / 6) * (0.4 + 0.6 * kk));
            hx.lineWidth = 2.2 * (1 - j / 7);
            hx.beginPath();
            hx.moveTo(q0.x, q0.y);
            hx.lineTo(q1.x, q1.y);
            hx.stroke();
          }
        }
        var fill = arrived / N2, flash = e > 1500 && e < 3100 ? Math.sin(Math.PI * (e - 1500) / 1600) : 0;
        hold = 0.55 * flash;
        var span = Math.max(fill, settle), x0 = cx - 960 * span - 200 * settle, x1 = cx + 960 * span + 200 * settle;
        var g = hx.createLinearGradient(x0, 0, x1, 0);
        g.addColorStop(0, rgba(tokens.accent, 0));
        g.addColorStop(0.5, rgba(tokens.accent, 0.55 + 0.4 * flash));
        g.addColorStop(1, rgba(tokens.accent, 0));
        hx.strokeStyle = g;
        hx.lineWidth = 1.4 + 2 * flash;
        hx.beginPath();
        hx.moveTo(x0, base);
        hx.lineTo(x1, base);
        hx.stroke();
        var pool = hx.createRadialGradient(cx, base, 0, cx, base, 700);
        pool.addColorStop(0, rgba(tokens.accent, 0.13 * span + 0.16 * flash));
        pool.addColorStop(1, rgba(tokens.accent, 0));
        hx.save();
        hx.translate(0, base);
        hx.scale(1, 0.3);
        hx.fillStyle = pool;
        hx.fillRect(cx - 700, -700, 1400, 1400);
        hx.restore();
        for (var m = 0; m < 34; m++) {
          var mx2 = 80 + m * 0.7548 % 1 * 1760, my2 = base - 6 - m * 0.5698 % 1 * 90;
          hx.fillStyle = rgba(tokens.accent, 0.3 * settle * (0.55 + 0.45 * Math.sin(a * 0.5 + m * 1.7)));
          hx.beginPath();
          hx.arc(mx2, my2, 1.4 + m % 3 * 0.5, 0, 6.2832);
          hx.fill();
        }
        hx.globalCompositeOperation = "source-over";
      },
      halves: function(p, e) {
        var r = p.rect || { x: 200, y: 420, w: 1520, h: 14 }, k = ease(e / 1100), sx = r.x + r.w * (p.split || 0.5), gap = 10;
        hx.globalAlpha = 1 - 0.6 * (p.quiet || 0);
        var seg = [[r.x, sx - gap / 2], [sx + gap / 2, r.x + r.w]];
        seg.forEach(function(s, i) {
          var x1 = s[0] + (s[1] - s[0]) * clamp2(k * 2 - i * 0.5, 0, 1);
          var lit = i === (p.lit || 0);
          hx.fillStyle = lit ? rgba(tokens.accent, 0.95) : rgba(tokens.ink, 0.14);
          roundRect(hx, s[0], r.y, Math.max(0, x1 - s[0]), r.h, r.h / 2);
          hx.fill();
          if (lit) {
            hx.save();
            hx.shadowColor = rgba(tokens.accent, 0.8);
            hx.shadowBlur = 30;
            roundRect(hx, s[0], r.y, Math.max(0, x1 - s[0]), r.h, r.h / 2);
            hx.fill();
            hx.restore();
          }
        });
        hx.globalAlpha = 1;
      },
      rail: function(p, e) {
        var n = p.n || 7, k = ease(e / 900);
        for (var i = 0; i < n; i++) {
          var x = p.x, y = p.y + i * p.gap, st = (p.states || [])[i], cur = [].concat(p.current === void 0 ? [] : p.current).indexOf(i) >= 0, r = 9;
          var a = clamp2(k * 1.6 - i * 0.08, 0, 1);
          hx.globalAlpha = a;
          if (cur) {
            var g = hx.createRadialGradient(x, y, 0, x, y, 46);
            g.addColorStop(0, rgba(tokens.accent, 0.45));
            g.addColorStop(1, rgba(tokens.accent, 0));
            hx.fillStyle = g;
            hx.fillRect(x - 46, y - 46, 92, 92);
          }
          hx.lineWidth = 2;
          var c = st === "full" ? tokens.full : st === "part" ? tokens.part : st === "none" ? tokens.none : cur ? tokens.accent : rgba(tokens.ink, 0.4);
          hx.strokeStyle = c;
          hx.beginPath();
          hx.arc(x, y, r, 0, 6.2832);
          hx.stroke();
          if (st === "full") {
            hx.fillStyle = c;
            hx.beginPath();
            hx.arc(x, y, r, 0, 6.2832);
            hx.fill();
          } else if (st === "part") {
            hx.fillStyle = c;
            hx.beginPath();
            hx.arc(x, y, r, 0, Math.PI);
            hx.closePath();
            hx.fill();
          } else if (!st && cur) {
            hx.fillStyle = tokens.accent;
            hx.beginPath();
            hx.arc(x, y, 4, 0, 6.2832);
            hx.fill();
          }
          hx.globalAlpha = 1;
        }
      },
      metronome: function(p, e) {
        if (!p.points || p.run === false) return;
        var period = (p.period || 1) * 1e3, lead = (p.lead || 1) * period, i = Math.floor((e - lead) / period);
        if (e < lead || i >= p.points.length) return;
        var ph = (e - lead) % period / period, q = p.points[i], a = 0.55 * (1 - ph * 0.7);
        var g = hx.createRadialGradient(q.x, q.y, 0, q.x, q.y, 150);
        g.addColorStop(0, rgba(tokens.accent, a));
        g.addColorStop(1, rgba(tokens.accent, 0));
        hx.globalCompositeOperation = "lighter";
        hx.fillStyle = g;
        hx.fillRect(q.x - 150, q.y - 150, 300, 300);
        hx.globalCompositeOperation = "source-over";
      },
      compare: function(p, e) {
        [p.a, p.b].forEach(function(d, i) {
          if (!d) return;
          var k = ease((e - i * 250) / 1200), r = d.r * Math.sqrt(k);
          if (r <= 0) return;
          var g = hx.createRadialGradient(d.x, d.y, 0, d.x, d.y, r);
          g.addColorStop(0, rgba(tokens.accent, i ? 0.42 : 0.34));
          g.addColorStop(0.85, rgba(tokens.accent, i ? 0.24 : 0.16));
          g.addColorStop(1, rgba(tokens.accent, i ? 0.5 : 0.42));
          hx.fillStyle = g;
          hx.beginPath();
          hx.arc(d.x, d.y, r, 0, 6.2832);
          hx.fill();
          hx.strokeStyle = rgba(tokens.accent, 0.7);
          hx.lineWidth = 1.5;
          hx.stroke();
        });
      },
      map: function(p, e) {
        var k = ease(e / 1400);
        (p.fields || []).forEach(function(f, i) {
          var r = f.r * (0.9 + 0.1 * k), strong = p.strong === f.id;
          hx.globalAlpha = clamp2(k * 1.4 - i * 0.1, 0, 1);
          hx.fillStyle = rgba(strong ? tokens.accent : tokens.ink, strong ? 0.14 : 0.035);
          hx.beginPath();
          hx.arc(f.cx, f.cy, r, 0, 6.2832);
          hx.fill();
          hx.strokeStyle = rgba(strong ? tokens.accent : tokens.ink, strong ? 0.8 : 0.32);
          hx.lineWidth = strong ? 2.5 : 1.5;
          hx.stroke();
          hx.globalAlpha = 1;
        });
        (p.marks || []).forEach(function(m) {
          dot(m.x, m.y, m.dim ? 0.45 : 1);
        });
      },
      split: function(p, e) {
        var k = ease(e / 900);
        (p.xs || []).forEach(function(x, i) {
          var lit = p.lit === i, g = hx.createLinearGradient(0, p.y0, 0, p.y1);
          g.addColorStop(0, rgba(lit ? tokens.accent : tokens.ink, 0));
          g.addColorStop(0.5, rgba(lit ? tokens.accent : tokens.ink, (lit ? 0.6 : 0.18) * k));
          g.addColorStop(1, rgba(lit ? tokens.accent : tokens.ink, 0));
          hx.strokeStyle = g;
          hx.lineWidth = lit ? 2 : 1;
          hx.beginPath();
          hx.moveTo(x, p.y0);
          hx.lineTo(x, p.y1);
          hx.stroke();
        });
      },
      crowd: function(p, e) {
        if (!p.from || !p.to) {
          var R = p.rect, nn = R ? Math.min(p.n || 0, 400) : 0;
          for (var q = 0; q < nn; q++) dot(R.x + q * 0.618034 % 1 * R.w, R.y + (q * 0.381966 + q * 0.0137) % 1 * R.h, q < (p.lit == null ? nn : p.lit) ? 0.6 : 0.2, 3);
          return;
        }
        var n = p.n || 31, mv = p.move || 0, k = easeIO((e - 600) / 1800);
        for (var i = 0; i < n; i++) {
          var cols = 8, fx = p.from.x + i % cols * 26, fy = p.from.y + Math.floor(i / cols) * 26;
          var j = i, tx = p.to.x + j % cols * 26, ty = p.to.y + Math.floor(j / cols) * 26;
          var m = i < mv ? k : 0;
          dot(fx + (tx - fx) * m, fy + (ty - fy) * m, i < mv ? 0.95 : 0.5, 5);
        }
      },
      sides: function(p, e) {
        var k = ease(e / 1200);
        [p.a, p.b].forEach(function(d) {
          if (!d) return;
          var g = hx.createRadialGradient(d.x, d.y, 0, d.x, d.y, 300);
          g.addColorStop(0, rgba(tokens.accent, 0.22 * k));
          g.addColorStop(1, rgba(tokens.accent, 0));
          hx.fillStyle = g;
          hx.fillRect(d.x - 300, d.y - 300, 600, 600);
        });
      }
    };
    function bez(x0, y0, x1, y1, x2, y2, s) {
      var u = 1 - s;
      return { x: u * u * x0 + 2 * u * s * x1 + s * s * x2, y: u * u * y0 + 2 * u * s * y1 + s * s * y2 };
    }
    function dot(x, y, a, r) {
      r = r || 7;
      var g = hx.createRadialGradient(x, y, 0, x, y, r * 5);
      g.addColorStop(0, rgba(tokens.accent, 0.5 * a));
      g.addColorStop(1, rgba(tokens.accent, 0));
      hx.fillStyle = g;
      hx.fillRect(x - r * 5, y - r * 5, r * 10, r * 10);
      hx.fillStyle = rgba("#fff7ea", a);
      hx.beginPath();
      hx.arc(x, y, r * 0.55, 0, 6.2832);
      hx.fill();
    }
    function roundRect(c, x, y, w, h, r) {
      r = Math.min(r, w / 2, h / 2);
      c.beginPath();
      c.moveTo(x + r, y);
      c.arcTo(x + w, y, x + w, y + h, r);
      c.arcTo(x + w, y + h, x, y + h, r);
      c.arcTo(x, y + h, x, y, r);
      c.arcTo(x, y, x + w, y, r);
      c.closePath();
    }
    function drawEmph(t) {
      Object.keys(emph2).forEach(function(id) {
        var e = emph2[id], a = e.out ? 1 - ease((t - e.out) / 450) : 1, k = ease((t - e.t0 - (e.delay || 0)) / 520);
        if (e.out && a <= 0) {
          delete emph2[id];
          return;
        }
        if (k <= 0) return;
        var r = e.rect, c = col(e.cat || "accent");
        hx.globalAlpha = a;
        if (e.style === "underline") {
          var y = r.y + r.h + 4;
          hx.save();
          hx.shadowColor = rgba(c, 0.9);
          hx.shadowBlur = 14;
          hx.strokeStyle = rgba(c, 0.95);
          hx.lineWidth = 3;
          hx.lineCap = "round";
          hx.beginPath();
          hx.moveTo(r.x, y);
          hx.lineTo(r.x + r.w * k, y);
          hx.stroke();
          hx.restore();
        } else if (e.style === "halo" || e.style === "spot") {
          var cx = r.x + r.w / 2, cy = r.y + r.h / 2, R = Math.max(r.w, r.h) * (e.style === "spot" ? 0.9 : 0.75) + 40;
          hx.save();
          hx.translate(cx, cy);
          hx.scale(1, Math.min(1, (r.h + 80) / (r.w + 80)) * 1.4);
          var g = hx.createRadialGradient(0, 0, 0, 0, 0, R);
          g.addColorStop(0, rgba(c, (e.style === "spot" ? 0.34 : 0.24) * k));
          g.addColorStop(1, rgba(c, 0));
          hx.globalCompositeOperation = "lighter";
          hx.fillStyle = g;
          hx.fillRect(-R, -R, 2 * R, 2 * R);
          hx.restore();
          hx.globalCompositeOperation = "source-over";
        } else if (e.style === "point") {
          hx.globalAlpha = a * k;
          dot(r.x - 26, r.y + r.h / 2, 1);
        }
        hx.globalAlpha = 1;
      });
      Object.keys(links2).forEach(function(id) {
        var l = links2[id], a = l.out ? 1 - ease((t - l.out) / 450) : 1, k = easeIO((t - l.t0 - (l.delay || 0)) / 800);
        if (l.out && a <= 0) {
          delete links2[id];
          return;
        }
        if (k <= 0) return;
        var f = l.from, to = l.to, p0 = edgePoint(f, to), p1 = edgePoint(to, f);
        var mx = (p0.x + p1.x) / 2, my = (p0.y + p1.y) / 2 - Math.abs(p1.x - p0.x) * 0.12 - 30;
        hx.save();
        hx.globalAlpha = a;
        hx.strokeStyle = rgba(col(l.cat || "accent"), 0.85);
        hx.lineWidth = 1.6;
        hx.shadowColor = rgba(col(l.cat || "accent"), 0.8);
        hx.shadowBlur = 10;
        hx.beginPath();
        var N2 = 40;
        for (var i = 0; i <= N2 * k; i++) {
          var s = i / N2, x = (1 - s) * (1 - s) * p0.x + 2 * (1 - s) * s * mx + s * s * p1.x, y = (1 - s) * (1 - s) * p0.y + 2 * (1 - s) * s * my + s * s * p1.y;
          if (i) hx.lineTo(x, y);
          else hx.moveTo(x, y);
        }
        hx.stroke();
        hx.restore();
        if (k >= 1) {
          hx.globalAlpha = a;
          dot(p1.x, p1.y, 0.8, 4);
          hx.globalAlpha = 1;
        }
      });
    }
    function edgePoint(r, other) {
      var cx = r.x + r.w / 2, cy = r.y + r.h / 2, ox = other.x + other.w / 2, oy = other.y + other.h / 2, dx = ox - cx, dy = oy - cy;
      var sx = dx ? (r.w / 2 + 10) / Math.abs(dx) : Infinity, sy = dy ? (r.h / 2 + 10) / Math.abs(dy) : Infinity, s = Math.min(sx, sy);
      return { x: cx + dx * s, y: cy + dy * s };
    }
    function drawRings(t) {
      rings = rings.filter(function(g) {
        return t - g.t0 < 1400;
      });
      rings.forEach(function(g) {
        var k = (t - g.t0) / 1400, r = screen.rect;
        if (!r) return;
        var grow = 10 + 140 * ease(k) * (g.accent ? 1.5 : 1);
        hx.strokeStyle = rgba(tokens.accent, (1 - k) * (g.accent ? 0.5 : 0.28) * (0.5 + levelS2));
        hx.lineWidth = g.accent ? 3 : 1.5;
        roundRect(hx, r.x - grow, r.y - grow, r.w + 2 * grow, r.h + 2 * grow, 28 + grow);
        hx.stroke();
      });
    }
    function drawSky() {
      for (var i = 0; i < crowdSky.seats; i++) {
        var x = 960 + (i - (crowdSky.seats - 1) / 2) * 120 + 18 * Math.sin(amb2 * 0.2 + i), y = 46 + 10 * Math.sin(amb2 * 0.15 + i * 1.3);
        var a = i < crowdSky.checkedIn ? 0.55 : i < crowdSky.joined ? 0.22 : 0.06;
        hx.fillStyle = rgba(tokens.accent, a);
        hx.beginPath();
        hx.arc(x, y, 2.2, 0, 6.2832);
        hx.fill();
      }
    }
    function frame2() {
      raf2 = requestAnimationFrame(frame2);
      var t = now(), dt = Math.min(0.1, (t - (last || t)) / 1e3);
      last = t;
      var m = mood.cur, to = mood.to, f = 1 - Math.pow(0.02, dt);
      for (var i = 0; i < 3; i++) m.base[i] += (to.base[i] - m.base[i]) * f;
      m.light += (to.light - m.light) * f;
      m.speed += (to.speed - m.speed) * f;
      m.warm += (to.warm - m.warm) * f;
      if (!freezeAmbient && !stillOn2) amb2 += dt * m.speed;
      pulseV *= Math.pow(0.04, dt);
      levelS2 += (level - levelS2) * Math.min(1, dt * 12);
      screen.shown += ((screen.rect ? 1 : 0) - screen.shown) * f;
      hold = 0;
      hx.clearRect(0, 0, W2, H2);
      olds = olds.filter(function(f2) {
        var a = clamp2(1 - (t - f2.tOut) / 600, 0, 1);
        if (a <= 0) return false;
        hx.globalAlpha = a;
        drawForm(f2, t);
        hx.globalAlpha = 1;
        return true;
      });
      Object.keys(forms2).forEach(function(k) {
        drawForm(forms2[k], t);
      });
      if (screen.rect && screen.kind === "tool" && /^#[0-9a-f]{3,8}$/i.test(tokens.toolGround)) {
        var sr = screen.rect;
        hx.fillStyle = rgba(tokens.toolGround, Math.min(1, screen.shown * 1.4));
        roundRect(hx, sr.x, sr.y, sr.w, sr.h, sr.radius || 0);
        hx.fill();
      }
      drawSky();
      drawRings(t);
      drawEmph(t);
      drawGround(t);
    }
    return {
      mount: function(h, opts) {
        host2 = h;
        opts = opts || {};
        lo = document.createElement("canvas");
        lo.width = W2 / 2;
        lo.height = H2 / 2;
        lo.className = "world-ground";
        hi = document.createElement("canvas");
        hi.width = W2;
        hi.height = H2;
        hi.className = "world-marks";
        [lo, hi].forEach(function(c) {
          c.style.cssText = "position:absolute;left:0;top:0;width:1920px;height:1080px";
          host2.appendChild(c);
        });
        lx = lo.getContext("2d");
        hx = hi.getContext("2d");
        if (!lx || !hx) throw new Error("canvas 2D unavailable");
        readTokens2();
        cancelAnimationFrame(raf2);
        frame2();
      },
      mood: function(name, o) {
        var m = MOODS2[name] || MOODS2.calm;
        mood.name = name;
        mood.to = m;
        if (o && o.instant) mood.cur = copyMood(m);
        readTokens2();
      },
      form: function(name, params, o) {
        o = o || {};
        var slot = o.slot || "main", f = forms2[slot];
        if (!FORMS[name]) name = "none";
        params = params || {};
        if (f && f.name === name) {
          f.params = params;
          if (o.instant) f.t0 = -1e9;
          else if (o.restart) f.t0 = now();
          return;
        }
        if (f && !o.instant) {
          f.tOut = now();
          olds.push(f);
        }
        if (name === "none") {
          delete forms2[slot];
          return;
        }
        forms2[slot] = { name, params, t0: t0For(o) };
      },
      zones: function(rects) {
        zones2 = (rects || []).slice();
      },
      emph: function(items, o) {
        var t = now(), seen = {};
        (items || []).forEach(function(it) {
          seen[it.id] = 1;
          var e = emph2[it.id];
          if (e && !e.out && e.style === it.style) {
            e.rect = it.rect;
            e.cat = it.cat;
            if (o && o.instant) e.t0 = -1e9;
            return;
          }
          emph2[it.id] = { rect: it.rect, style: it.style, cat: it.cat, delay: it.delay || 0, t0: o && o.instant ? -1e9 : t };
        });
        Object.keys(emph2).forEach(function(id) {
          if (!seen[id] && !emph2[id].out) {
            if (o && o.instant) delete emph2[id];
            else emph2[id].out = t;
          }
        });
      },
      link: function(items, o) {
        var t = now(), seen = {};
        (items || []).forEach(function(it) {
          seen[it.id] = 1;
          var l = links2[it.id];
          if (l && !l.out) {
            l.from = it.from;
            l.to = it.to;
            if (o && o.instant) l.t0 = -1e9;
            return;
          }
          links2[it.id] = { from: it.from, to: it.to, cat: it.cat, delay: it.delay || 0, t0: o && o.instant ? -1e9 : t };
        });
        Object.keys(links2).forEach(function(id) {
          if (!seen[id] && !links2[id].out) {
            if (o && o.instant) delete links2[id];
            else links2[id].out = t;
          }
        });
      },
      pulse: function(s) {
        pulseV = Math.max(pulseV, clamp2(s === void 0 ? 0.4 : s, 0, 1));
      },
      // the v4 one-shots: nothing to draw in this calm picture, but the documented numbers come back
      wave: function(o) {
        o = o || {};
        var f = o.from, sp = o.speed || 600;
        if (f && typeof f === "object") return { x: f.w != null ? f.x + f.w / 2 : f.x, y: f.h != null ? f.y + f.h / 2 : f.y, speed: sp };
        return { x: 960, y: 540, speed: sp };
      },
      carry: function(o) {
        return (o && o.delay || 0) + 1e3;
      },
      comet: function() {
      },
      accent: function() {
      },
      voice: function() {
      },
      rhythm: function(st) {
        rhythm = st;
        if (!st) return;
        var key = st.cycle + ":" + st.beat;
        if (key !== lastBeatKey2 && st.phase < 0.5) {
          lastBeatKey2 = key;
          rings.push({ t0: now(), accent: !!st.accent });
          if (rings.length > 12) rings.shift();
        }
      },
      people: function(st) {
        if (st) crowdSky = { joined: st.joined || 0, checkedIn: st.checkedIn || 0, seats: st.seats || 9 };
      },
      level: function(v) {
        level = clamp2(v || 0, 0, 1);
      },
      lights: function(n, o) {
        lights2 = { n, rects: o && o.rects || [], layout: o && o.layout };
      },
      screen: function(rect, o) {
        screen.rect = rect || null;
        screen.kind = o && o.kind || "media";
        if (o && o.instant) screen.shown = rect ? 1 : 0;
        if (!rect) rings = [];
      },
      still: function(on) {
        stillOn2 = !!on;
        if (on) {
          pulseV = 0;
          rings = [];
          level = 0;
        }
      },
      /* for tests: is anything still moving that should settle? */
      _debug: { freeze: function(on) {
        freezeAmbient = !!on;
      }, state: function() {
        return { forms: Object.keys(forms2).map(function(k) {
          return k + ":" + forms2[k].name;
        }), emph: Object.keys(emph2), links: Object.keys(links2), zones: zones2.length, mood: mood.name };
      } }
    };
  }

  // world/src/main.js
  var W = 1920;
  var H = 1080;
  var PEOPLE = Array.from({ length: 9 }, () => [0, 0]);
  var PC = [1792, 104];
  var P_JA = [0.1, -0.14, 0.06, 0.16, -0.08, 0.12, -0.05, 0.15, -0.11];
  var P_JR = [1, 0.93, 1.05, 0.97, 1.06, 0.95, 1.03, 0.92, 1];
  var P_B = [1, 0.72, 0.9, 0.62, 1.12, 0.8, 0.95, 0.68, 0.86];
  var P_VIS = new Float32Array(9).fill(1);
  var P_SPOTS = [[1792, 104], [1792, 540], [128, 540], [1792, 976], [128, 104]];
  var P_CORNER = [1852, 44];
  function inFree(s, m, zonesOnly) {
    const R = zonesOnly ? null : screenR;
    if (R && s[0] > R.x - m && s[0] < R.x + R.w + m && s[1] > R.y - m && s[1] < R.y + R.h + m) return false;
    for (let i = 0; i < zones.length; i++) {
      const z = zones[i];
      if (s[0] > z.x - m && s[0] < z.x + z.w + m && s[1] > z.y - m && s[1] < z.y + z.h + m) return false;
    }
    return true;
  }
  function placePeople() {
    if (section === "I") {
      const nn = forms.nine && forms.nine.params || {}, ncx = nn.cx || 960, nw = nn.w || 900, ny = nn.y || 120, ns2 = nn.sag || 110, hw = nw / 2, R2 = (hw * hw + ns2 * ns2) / (2 * ns2), cy2 = ny + R2;
      for (let i = 0; i < 9; i++) {
        const x = ncx - hw + i * nw / 8 + (i > 0 && i < 8 ? P_JA[i] * 30 : 0), dx = x - ncx;
        PEOPLE[i][0] = x;
        PEOPLE[i][1] = cy2 - Math.sqrt(R2 * R2 - dx * dx);
        P_VIS[i] = 1;
      }
      PC[0] = ncx;
      PC[1] = ny + ns2 * 0.5;
      return;
    }
    if (section === "G") {
      const g = seatsGeo();
      for (let i = 0; i < 9; i++) {
        const a = Math.PI - i * Math.PI / 8;
        PEOPLE[i][0] = g.cx + Math.cos(a) * g.r;
        PEOPLE[i][1] = g.cy - Math.sin(a) * g.r;
        P_VIS[i] = inFree(PEOPLE[i], 0, true) ? inFree(PEOPLE[i], 40, true) ? 1 : 0.4 : 0.15;
      }
      PC[0] = g.cx;
      PC[1] = g.cy;
      return;
    }
    let c = null;
    for (let k = 0; k < P_SPOTS.length; k++) if (inFree(P_SPOTS[k], 80)) {
      c = P_SPOTS[k];
      break;
    }
    const r = c ? section === "I" ? 74 : 50 : 30;
    if (!c) c = P_CORNER;
    const cx = c[0], cy = c[1] + r * 0.5;
    PC[0] = cx;
    PC[1] = c[1];
    for (let i = 0; i < 9; i++) {
      const a = Math.PI - (i + (i > 0 && i < 8 ? P_JA[i] : 0)) * Math.PI / 8, rr = r * P_JR[i];
      PEOPLE[i][0] = cx + Math.cos(a) * rr;
      PEOPLE[i][1] = cy - Math.sin(a) * rr;
      P_VIS[i] = inFree(PEOPLE[i], 24, true) ? 1 : 0.2;
    }
  }
  var clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
  var eOut = (x) => 1 - Math.pow(1 - clamp(x), 3);
  var eIO = (x) => {
    x = clamp(x);
    return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  };
  var nowS = () => performance.now() / 1e3;
  var BASE = {
    zenith: [0.02, 0.02, 0.05],
    horizon: [0.05, 0.04, 0.09],
    glowCol: [1, 0.6, 0.4],
    glow: 0,
    glowPos: [1920, 1080],
    lineCol: [1, 0.92, 0.82],
    spacing: 32,
    ringA: 0.096,
    ticks: 0,
    radial: 0,
    notes: 0,
    layer2: 0.28,
    pole: [960, 2800],
    near: 0,
    trailLen: 0.1,
    trailA: 0.55,
    dawn: 0,
    bandA: 1,
    bandDir: [0.6, 0.8],
    bandOff: 900,
    stars: 0.8,
    refl: 0,
    horizonY: 2e3,
    reflTint: [1, 1, 1],
    matterTint: [1, 1, 1],
    matterAlt: [1, 1, 1],
    matterMix: 0,
    veilCol: [0, 0, 0],
    veil: 0,
    veilScale: 1,
    curtain: 0,
    shaft: 0,
    grat: 0,
    ground: [0, 0, 0]
  };
  var hour = (o) => Object.assign(JSON.parse(JSON.stringify(BASE)), o);
  var POLE_MODE = { A: "screen", C: "screen", G: "people" };
  for (const k of Object.keys(MOODS)) delete MOODS[k];
  Object.assign(MOODS, {
    // the hour as real light; poles close enough that every trail family visibly bows (sagitta >= ~100 px across the stage)
    A: hour({ trailLen: 0.0524, zenith: [0.05, 0.05, 0.13], horizon: [0.16, 0.09, 0.2], glowCol: [1, 0.55, 0.35], glow: 0.42, glowPos: [1960, 1160], spacing: 30, ringA: 0.25, near: 1, notes: 1, layer2: 0.25, pole: [960, 540], matterTint: [1, 0.95, 0.9] }),
    B: hour({ trailLen: 0.1396, zenith: [0.045, 0.05, 0.12], horizon: [0.17, 0.09, 0.18], glowCol: [1, 0.55, 0.32], glow: 0.48, glowPos: [-100, 1160], spacing: 32, ringA: 0.22, layer2: 0.27, pole: [1750, 4100], matterTint: [1, 0.96, 0.92] }),
    C: hour({ trailLen: 0.2618, zenith: [0.035, 0.035, 0.05], horizon: [0.05, 0.045, 0.065], glow: 0, spacing: 36, ringA: 0.18, near: 1, layer2: 0, pole: [960, 540], stars: 0.15 }),
    D: hour({ trailLen: 0.4363, zenith: [0.04, 0.06, 0.15], horizon: [0.06, 0.1, 0.22], glowCol: [0.45, 0.6, 1], glow: 0.14, glowPos: [1920, 0], lineCol: [0.86, 0.9, 1], spacing: 32, ringA: 0.24, layer2: 0.27, pole: [-800, 900], stars: 1.4, matterAlt: [0.8, 0.87, 1], matterMix: 0.55 }),
    E: hour({ trailLen: 0.6109, zenith: [0.035, 0.07, 0.14], horizon: [0.05, 0.11, 0.19], glowCol: [0.45, 0.7, 1], glow: 0.12, glowPos: [1920, 0], lineCol: [0.82, 0.92, 1], spacing: 32, ringA: 0.24, layer2: 0.27, pole: [-600, -900], stars: 1.4, matterAlt: [0.78, 0.9, 1], matterMix: 0.5 }),
    F: hour({ trailLen: 0.8727, zenith: [0.02, 0.07, 0.09], horizon: [0.04, 0.13, 0.15], glowCol: [0.4, 0.85, 0.85], glow: 0.2, glowPos: [-260, 420], lineCol: [0.76, 0.95, 0.94], spacing: 30, ringA: 0.25, ticks: 1, radial: 1, layer2: 0.22, pole: [-260, 420], stars: 1.6, matterAlt: [0.74, 0.95, 0.93], matterMix: 0.45 }),
    G: hour({ trailLen: 1.2217, zenith: [0.05, 0.035, 0.07], horizon: [0.09, 0.05, 0.08], glowCol: [1, 0.55, 0.3], glow: 0.48, glowPos: [1501.9, 457.7], lineCol: [1, 0.88, 0.74], spacing: 32, ringA: 0.25, near: 0.6, layer2: 0.25, pole: [1501.9, 457.7], matterTint: [1, 0.92, 0.84] }),
    H: hour({ trailLen: 1.6581, zenith: [0.06, 0.08, 0.14], horizon: [0.12, 0.14, 0.2], glowCol: [0.6, 0.7, 1], glow: 0.12, glowPos: [960, 1150], lineCol: [0.85, 0.88, 0.95], spacing: 44, ringA: 0.18, layer2: 0.2, pole: [960, -1400], stars: 0.7 }),
    I: hour({ trailLen: 1.6581, zenith: [0.07, 0.08, 0.15], horizon: [0.25, 0.18, 0.2], glowCol: [1, 0.7, 0.5], glow: 0.5, glowPos: [-80, 1150], lineCol: [0.95, 0.9, 0.88], spacing: 48, ringA: 0.12, layer2: 0.12, pole: [960, -1400], dawn: 0.35, trailA: 0.5 }),
    DAWN: hour({ trailLen: 1.6581, zenith: [0.1, 0.11, 0.18], horizon: [0.32, 0.24, 0.24], glowCol: [1, 0.74, 0.55], glow: 0.7, glowPos: [-80, 1150], lineCol: [0.95, 0.9, 0.88], spacing: 48, ringA: 0.08, layer2: 0.08, pole: [960, -1400], dawn: 1.05 })
  });
  var ENERGY = {
    bright: { speed: 1.25, veil: 1.1, breathe: 1.2, gain: 1.08 },
    light: { speed: 1, veil: 1, breathe: 1, gain: 1 },
    calm: { speed: 0.7, veil: 0.9, breathe: 0.8, gain: 0.95 },
    deep: { speed: 0.4, veil: 0.7, breathe: 0.6, gain: 0.85 },
    low: { speed: 0.45, veil: 0.75, breathe: 0.6, gain: 0.85 },
    still: { speed: 0, veil: 0.8, breathe: 0, gain: 0.9 }
  };
  var eng = null;
  var stub = null;
  var host = null;
  var raf = 0;
  var freeze = false;
  var stillOn = false;
  var dbgEl = null;
  var dbgOn = false;
  var section = "B";
  var energy = "light";
  var en = { speed: 1, veil: 1, breathe: 1, gain: 1 };
  var enTo = ENERGY.light;
  var amb = 0;
  var drift = 0;
  var lastT = 0;
  var ema = 16.7;
  var slowSince = -1;
  var graceUntil = 0;
  var fastSince = -1;
  var govOff = false;
  var noRender = false;
  var pinned = false;
  var throttle = 0;
  var lastDraw = -1;
  var cpuMs = 0;
  var vsMin = 16.7;
  var ceilTier = 0;
  var ceilUntil = -1;
  var forms = {};
  var zones = [];
  var screenR = null;
  var screenKind = "media";
  var screenShown = 0;
  var toolPlate = null;
  var emph = /* @__PURE__ */ new Map();
  var links = /* @__PURE__ */ new Map();
  var lights = { n: 0, rects: [], layout: "bottom" };
  var rhythmS = null;
  var levelV = 0;
  var levelS = 0;
  var lastBeatKey = "";
  var sparks = [];
  var tok = {};
  var partKey = "";
  var fT0 = -1e9;
  var fFromT0 = -1e9;
  var toForm = null;
  var fromForm = null;
  var titleT0 = -1e9;
  var spriteData = new Float32Array(512 * 12);
  var threadData = new Float32Array(2048 * 12);
  var ns = 0;
  var nt = 0;
  var ctxF = { lines: new Float32Array(40), chart: new Float32Array(4), reveal: 1, relax: 1, drift: 0 };
  var ctxT = { lines: new Float32Array(40), chart: new Float32Array(4), reveal: 1, relax: 1, drift: 0 };
  var proj = new Float32Array(16);
  var view = new Float32Array(16);
  var vp = new Float32Array(16);
  var fr = {
    warmCol: new Float32Array([1, 0.68, 0.42]),
    warm: 0,
    now: 0,
    drift: 0,
    view,
    viewProj: vp,
    camXY: [0, 0],
    cam3: [0, 0, 1500],
    dist: 1500,
    dim: 1,
    gain: 2.3,
    tint: 0,
    string: 0,
    focus: 1500,
    aperture: 14,
    burst: new Float32Array(4),
    spriteData,
    threadData,
    ns: 0,
    nt: 0,
    fromCtx: ctxF,
    toCtx: ctxT,
    bloomK: 1.6,
    bloomThr: 0.12,
    grainT: 0,
    zoneDark: 0.55,
    exposure: 1.3,
    bgDim: 1,
    glow: 0,
    glowRect: new Float32Array(4),
    open: 0,
    shaftSrc: [260, -420],
    horizonShift: 0,
    arriveDim: 0,
    sizeMul: 1
  };
  var zoneList = [];
  var peopleN = 0;
  var peopleT = [];
  var warmV = 0;
  var titleArc = null;
  var skyRot = 0;
  var SKY_V = 12;
  var timeAcc = { t0: -1e9, dur: 2.5 };
  var sky = { creep: 0, phase: 0, hiG: -1, hiA: 0, pole: new Float32Array([960, 2800]), rot: 0, notes: 0, fade: 1, bodies: new Float32Array(20), bodyA: 0, waves: new Float32Array(48), scrH: new Float32Array([1, 1]), waveW: 30, waveL: 0.16 };
  fr.sky = sky;
  var NWAVE = 12;
  var waveR0 = new Float32Array(12);
  var waveT = new Float64Array(NWAVE).fill(-99);
  var waveS = new Float32Array(NWAVE);
  var waveV = new Float32Array(NWAVE);
  var waveX = new Float32Array(NWAVE);
  var waveY = new Float32Array(NWAVE);
  var poleFrom = [960, 2800];
  var poleT0 = -1e9;
  var poleCur = [960, 2800];
  function poleTarget() {
    const mode = POLE_MODE[section] || (section === "E" && energy === "deep" ? "screen" : null);
    if (mode === "screen" && screenR) return [screenR.x + screenR.w / 2, screenR.y + screenR.h / 2];
    if (mode === "people") {
      const g = seatsGeo();
      return [g.cx, g.cy];
    }
    return (MOODS[sectionMood()] || MOODS.B).pole;
  }
  var voiceV = 0;
  var voiceS = 0;
  var voiceSlow = 0;
  var voiceT = -1e9;
  var voiceRing = -1e9;
  function voiceRings(t) {
    if (t - voiceT > 0.5 || section !== "G" || stillOn) return;
    voiceS += (voiceV - voiceS) * 0.25;
    voiceSlow += (voiceV - voiceSlow) * 0.03;
    if (voiceS - voiceSlow > 0.12 && t - voiceRing > 0.34) {
      voiceRing = t;
      addWave(t, 0.4 + 1.3 * voiceS, seatPos(Math.floor(t * 3)).slice());
    }
  }
  var SEATS0 = { cx: 1501.9, cy: 457.7, r: 184.6 };
  var seatPt = [0, 0];
  function seatsGeo() {
    const s = forms.seats && forms.seats.params;
    return s && s.cx != null ? s : SEATS0;
  }
  function seatPos(i) {
    const g = seatsGeo(), a = Math.PI - i % 9 * Math.PI / 8;
    seatPt[0] = g.cx + Math.cos(a) * g.r;
    seatPt[1] = g.cy - Math.sin(a) * g.r;
    return seatPt;
  }
  function peopleSrc() {
    if (section === "G" || screenR && screenKind === "tool") {
      const g = seatsGeo();
      return [g.cx, g.cy];
    }
    return PC;
  }
  function addWave(t, s, src, speed = 420, r0 = 0) {
    let i = 0;
    for (let k = 1; k < NWAVE; k++) if (waveT[k] < waveT[i]) i = k;
    waveT[i] = t;
    waveS[i] = s;
    waveX[i] = src[0];
    waveY[i] = src[1];
    waveV[i] = speed;
    waveR0[i] = r0;
  }
  var TRAVEL = { D: 1700, dur: 2.6 };
  var travel = null;
  var travZ = 0;
  var toZ = 0;
  function endTravel() {
    travel = null;
    travZ = 0;
    toZ = 0;
  }
  function hex(c, d) {
    c = (c || "").trim();
    if (!c) return d;
    if (c[0] === "#") {
      const n = parseInt(c.length === 4 ? c.slice(1).split("").map((x) => x + x).join("") : c.slice(1, 7), 16);
      return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255, 1];
    }
    const m = /rgba?\(([^,]+),([^,]+),([^,)]+)(?:,([^)]+))?/.exec(c);
    return m ? [+m[1] / 255, +m[2] / 255, +m[3] / 255, m[4] === void 0 ? 1 : +m[4]] : d;
  }
  function readTokens() {
    const cs = getComputedStyle(document.documentElement), g = (n, d) => hex(cs.getPropertyValue(n), d);
    tok = {
      accent: g("--accent", [0.95, 0.71, 0.44, 1]),
      ink: g("--ink", [0.96, 0.93, 0.89, 1]),
      goal: g("--cat-goal", [0.95, 0.71, 0.44, 1]),
      process: g("--cat-process", [0.53, 0.81, 0.77, 1]),
      relation: g("--cat-relation", [0.93, 0.61, 0.7, 1]),
      pro: g("--cat-pro", [0.66, 0.72, 1, 1]),
      full: g("--v-full", [0.95, 0.82, 0.64, 1]),
      part: g("--v-part", [0.78, 0.64, 0.48, 1]),
      none: g("--v-none", [0.96, 0.93, 0.89, 0.42]),
      toolGround: (cs.getPropertyValue("--tool-ground") || "").trim()
    };
  }
  var catCol = (c) => tok[c] || tok.accent;
  function spr(x, y, z, screen, size, type, param, rot, c, a) {
    if (ns >= 512 || a <= 2e-3) return;
    const o = ns++ * 12;
    spriteData[o] = x;
    spriteData[o + 1] = y;
    spriteData[o + 2] = z;
    spriteData[o + 3] = screen;
    spriteData[o + 4] = size;
    spriteData[o + 5] = type;
    spriteData[o + 6] = param;
    spriteData[o + 7] = rot;
    spriteData[o + 8] = c[0];
    spriteData[o + 9] = c[1];
    spriteData[o + 10] = c[2];
    spriteData[o + 11] = a;
  }
  var sprS = (sx, sy, size, type, param, c, a, z = 0) => spr(sx - 960, 540 - sy, z - travZ, 0, size, type, param, 0, c, a);
  function thr(ax, ay, bx, by, w, c, a, z = 0) {
    if (nt >= 2048 || a <= 2e-3) return;
    const o = nt++ * 12;
    threadData[o] = ax - 960;
    threadData[o + 1] = 540 - ay;
    threadData[o + 2] = z - travZ;
    threadData[o + 3] = 0;
    threadData[o + 4] = bx - 960;
    threadData[o + 5] = 540 - by;
    threadData[o + 6] = z - travZ;
    threadData[o + 7] = w;
    threadData[o + 8] = c[0];
    threadData[o + 9] = c[1];
    threadData[o + 10] = c[2];
    threadData[o + 11] = a;
  }
  var glyphCanvas = null;
  var fontWait = {};
  function sampleGlyphs(p) {
    if (!p || !p.lines || !p.lines.length) return null;
    if (document.fonts && document.fonts.check) for (const ln of p.lines) {
      if (!ln || !ln.font || !ln.text) continue;
      let ok = true;
      try {
        ok = document.fonts.check(ln.font, ln.text);
      } catch (e) {
        ok = true;
      }
      if (!ok && !fontWait[ln.font + ln.text]) {
        fontWait[ln.font + ln.text] = 1;
        document.fonts.load(ln.font, ln.text).then(() => {
          partKey = "";
          rebuildParticles(nowS(), false);
        }, () => {
        });
      }
    }
    glyphCanvas = glyphCanvas || document.createElement("canvas");
    glyphCanvas.width = W;
    glyphCanvas.height = H;
    const g = glyphCanvas.getContext("2d", { willReadFrequently: true });
    g.clearRect(0, 0, W, H);
    g.fillStyle = "#fff";
    g.textBaseline = "alphabetic";
    let bx0 = W, by0 = H, bx1 = 0, by1 = 0;
    for (const ln of p.lines) {
      if (!ln || !ln.rect || !ln.text) continue;
      g.font = ln.font;
      try {
        g.letterSpacing = ln.letterSpacing && ln.letterSpacing !== "normal" ? ln.letterSpacing : "0px";
      } catch (e) {
      }
      const m = g.measureText(ln.text), asc = m.fontBoundingBoxAscent || m.actualBoundingBoxAscent, des = m.fontBoundingBoxDescent || m.actualBoundingBoxDescent;
      const base = ln.rect.y + (ln.rect.h - (asc + des)) / 2 + asc;
      g.fillText(ln.text, ln.rect.x, base);
      bx0 = Math.min(bx0, ln.rect.x);
      by0 = Math.min(by0, ln.rect.y);
      bx1 = Math.max(bx1, ln.rect.x + Math.max(ln.rect.w, m.width));
      by1 = Math.max(by1, ln.rect.y + ln.rect.h);
    }
    bx0 = Math.max(0, Math.floor(bx0));
    by0 = Math.max(0, Math.floor(by0));
    bx1 = Math.min(W, Math.ceil(bx1));
    by1 = Math.min(H, Math.ceil(by1));
    if (bx1 <= bx0 || by1 <= by0) return null;
    const img = g.getImageData(bx0, by0, bx1 - bx0, by1 - by0).data, w = bx1 - bx0, hh = by1 - by0, pts = [];
    const A = (x, y) => x < 0 || y < 0 || x >= w || y >= hh ? 0 : img[(y * w + x) * 4 + 3];
    const L = p.lines.filter((ln) => ln && ln.rect && ln.text), nl = Math.max(1, L.length);
    for (let y = 0; y < hh; y += 2) for (let x = 0; x < w; x += 2) {
      if (A(x, y) <= 140) continue;
      let d = 0;
      for (let k = 0; k < 8; k++) {
        const an = k * 0.785398;
        if (A(x + Math.round(Math.cos(an) * 4), y + Math.round(Math.sin(an) * 4)) > 140) d++;
      }
      if (d < 6 && (x + y) % 4) continue;
      const sx = bx0 + x, sy = by0 + y;
      let li = 0, bestD = 1e9;
      for (let j = 0; j < L.length; j++) {
        const r2 = L[j].rect, dd = Math.abs(sy - (r2.y + r2.h / 2));
        if (dd < bestD) {
          bestD = dd;
          li = j;
        }
      }
      const r = L[li].rect, xf = clamp((sx - r.x) / Math.max(1, r.w));
      pts.push(sx, sy, clamp((li + xf) / nl * 0.82 + (1 - d / 8) * 0.18));
    }
    return pts.length ? new Float32Array(pts) : null;
  }
  function formKey(f) {
    if (!f) return "none";
    const p = f.params || {};
    switch (f.name) {
      case "title":
      case "words":
        return f.name + "|" + JSON.stringify(p.rect || null) + "|" + (p.lines || []).map((l) => l.text + JSON.stringify(l.rect)).join(",") + "|" + p.keep + "|" + p.mode;
      case "map":
        return "map|" + JSON.stringify(p.fields || []) + "|" + p.strong + "|" + p.open;
      case "crowd":
        return "crowd|" + (p.rect || p.n > 0 ? JSON.stringify([p.n, p.lit, p.rect, p.clusters, p.ghost, p.marked]) : "") + JSON.stringify([p.from, p.to]);
      case "masses":
        return "masses|" + JSON.stringify((p.items || []).map((it) => [it.x, it.y, it.w, it.h, it.kind, it.lit, it.cat, it.n]));
      case "columns":
        return "columns|" + JSON.stringify([p.xs, p.y0, p.y1, p.state]);
      case "split":
        return "columns|" + JSON.stringify([p.xs, p.y0, p.y1, null]);
      case "effect":
        return "effect|" + JSON.stringify([p.pairs, p.n]);
      case "sides":
        return "sides|" + JSON.stringify([p.a, p.b, p.share, p.aKind, p.bKind, p.r]);
      case "river":
        return "river|" + p.strength;
      case "halves":
      case "compare":
        return f.name + "|" + JSON.stringify(p);
      default:
        return "none";
    }
  }
  var PART = { title: 1, words: 1, map: 1, halves: 1, split: 1, compare: 1, sides: 1, crowd: 1, metronome: 1, masses: 1, columns: 1, effect: 1, river: 1 };
  var partSlots = [];
  function collectParts() {
    partSlots.length = 0;
    for (const k in forms) if (k !== "rail" && PART[forms[k].name]) partSlots.push(k);
    partSlots.sort((a, b) => a === "main" ? -1 : b === "main" ? 1 : a < b ? -1 : a > b ? 1 : 0);
    return partSlots;
  }
  function mainForm() {
    if (forms.main) return forms.main;
    for (const k in forms) if (k !== "rail" && PART[forms[k].name]) return forms[k];
    return null;
  }
  function hasForm(name) {
    for (const k in forms) if (forms[k].name === name) return forms[k];
    return null;
  }
  var crowdGeo = {};
  var RIVER_ANCHOR = { A: [960, 760], B: [960, 820], C: [960, 830], D: [960, 800], E: [960, 800], F: [1200, 840], G: [960, 860], H: [960, 820], I: [960, 840] };
  function rebuildParticles(now, instant) {
    let zk = "";
    for (let i = 0; i < zones.length; i++) zk += (zones[i].x / 40 | 0) + "," + (zones[i].y / 40 | 0) + "," + (zones[i].w / 40 | 0) + "," + (zones[i].h / 40 | 0) + ";";
    const slotsP = collectParts();
    let key = section + "~" + zk + (screenR ? "@" + Math.round(screenR.x) + "," + Math.round(screenR.y) + "," + Math.round(screenR.w) + "," + Math.round(screenR.h) + screenKind : "");
    for (const k of slotsP) key += "#" + k + ":" + formKey(forms[k]) + (forms[k].name === "words" || forms[k].name === "title" ? instant || now - forms[k].t0 > 4.5 ? ":settled" : ":" + forms[k].t0 : "");
    if (key === partKey || !eng) return;
    if (travel) endTravel();
    const fb = new FB({});
    let isTitle = false, fresh = false, riverS = 1, any = false;
    titleArc = null;
    for (const k of slotsP) {
      const m = forms[k], nm = m.name, P = m.params || {}, settled = instant || now - m.t0 > 4.5;
      if (nm === "title") {
        const pl2 = MOODS.B.pole;
        titleArc = { x: 1500, y: 660 };
        titleArc.r = Math.hypot(titleArc.x - pl2[0], titleArc.y - pl2[1]);
        titleArc.px = pl2[0];
        titleArc.py = pl2[1];
        title(fb, P, settled && now - m.t0 > 4.5 ? null : sampleGlyphs(P), titleArc, settled && now - m.t0 > 4.5);
        isTitle = true;
        if (!settled || instant) fresh = true;
        any = true;
      } else if (nm === "words") {
        words(fb, P, sampleGlyphs(P), settled && P.mode !== "pourSrc");
        if (!settled) fresh = true;
      } else if (nm === "map") {
        map(fb, P);
        any = true;
      } else if (nm === "halves") {
        halves(fb, P);
        any = true;
      } else if (nm === "split") {
        columns(fb, { xs: P.xs, y0: P.y0, y1: P.y1, state: (P.xs || []).map((x, i) => P.lit == null || P.lit === i ? "lit" : "dim") });
        any = true;
      } else if (nm === "columns") {
        columns(fb, P);
        any = true;
      } else if (nm === "compare") {
        compare(fb, P);
        any = true;
      } else if (nm === "sides") {
        sides2(fb, P);
        any = true;
      } else if (nm === "masses") {
        masses(fb, P);
        any = true;
      } else if (nm === "metronome") {
        masses(fb, { items: (P.points || []).map((q) => ({ x: q.x, y: q.y, w: 70, h: 46, n: 700, lit: 0.55 })) });
        any = true;
      } else if (nm === "effect") {
        effect(fb, P);
        any = true;
      } else if (nm === "crowd") {
        if (P.n > 200 && !P.from) crowdMany(fb, P, crowdGeo[k] = {});
        else if (P.rect) masses(fb, { items: [{ x: P.rect.x + P.rect.w / 2, y: P.rect.y + P.rect.h / 2, w: P.rect.w * 1.3, h: P.rect.h * 1.2, lit: 0.35, n: 3e3 }] });
        else crowd(fb, P);
        any = true;
      } else if (nm === "river") riverS = P.strength === void 0 ? 1 : P.strength;
    }
    if (screenR) {
      halo(fb, screenR, screenKind);
      any = true;
    }
    let pl = (MOODS[section] || MOODS.B).pole || [960, 2800];
    if (pl[1] > -200 && pl[1] < 1300) pl = [pl[0], 2700];
    riverRing(fb, (any ? 9e3 : 26e3) * riverS, pl, RIVER_ANCHOR[section] || [960, 800], any ? 0.6 : 1, "river" + section, zones);
    ambient(fb, section, any ? 3e4 : 34e3);
    rest(fb);
    const ql = [];
    for (const k in forms) {
      const m = forms[k], P = m.params || {};
      if (m.name === "effect") for (const q of P.pairs || []) {
        const sd = q.sd || 60, a = Math.min(q.x, q.x + q.d * sd) - 2.5 * sd, b = Math.max(q.x, q.x + q.d * sd) + 2.5 * sd;
        ql.push([a, q.y - (q.h || 70), b, q.y + (q.h || 70)]);
      }
      else if (m.name === "crowd" && P.rect) {
        ql.push([P.rect.x, P.rect.y, P.rect.x + P.rect.w, P.rect.y + P.rect.h]);
        if (P.to) ql.push([P.to.x, P.to.y, P.to.x + P.to.w, P.to.y + P.to.h]);
      } else if (m.name === "masses") for (const it of P.items || []) ql.push([it.x - (it.w || 360) / 2, it.y - (it.h || it.w || 200) / 2, it.x + (it.w || 360) / 2, it.y + (it.h || it.w || 200) / 2]);
      else if (m.name === "columns" && P.xs && P.xs.length) ql.push([Math.min(...P.xs) - 40, P.y0, Math.max(...P.xs) + 40, P.y1 + 40]);
      else if (m.name === "constellation" && P.points && P.points.length) {
        let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
        for (const q of P.points) {
          x0 = Math.min(x0, q.x);
          y0 = Math.min(y0, q.y);
          x1 = Math.max(x1, q.x);
          y1 = Math.max(y1, q.y);
        }
        ql.push([x0 - 40, y0 - 40, x1 + 40, y1 + 40]);
      } else if (m.name === "sides" && P.a && P.b) {
        ql.push([P.a.x - 160, P.a.y - 130, P.a.x + 160, P.a.y + 130]);
        ql.push([P.b.x - 160, P.b.y - 130, P.b.x + 160, P.b.y + 130]);
      }
    }
    eng.setQuiet(ql);
    const f = fb.done();
    const sectionOnly = partKey.split("#")[0] !== section ? false : partKey.slice(section.length) === key.slice(section.length);
    const secChange = !instant && !!toForm && partKey && partKey.split("#")[0] !== key.split("#")[0];
    const fl = nextFl ? nextFl : fresh ? { stagger: 0.75, durMin: 0.7, durVar: 0.5, swirl: 0.35 } : secChange ? { stagger: 0.5, durMin: 1.4, durVar: 0.6, swirl: 0.25 } : sectionOnly ? { stagger: 1, durMin: 1.2, durVar: 0.8, swirl: 0.4 } : { stagger: 0.6, durMin: 0.9, durVar: 0.7, swirl: 0.6 };
    partKey = key;
    if (instant || !toForm) {
      eng.fromF = null;
      eng.toF = null;
      eng.setFormation(f, -1e9, fl, now, null);
      fromForm = f;
      toForm = f;
      fT0 = now - 100;
      fFromT0 = fT0;
    } else {
      setCtx(ctxF, fromForm, fFromT0, now);
      setCtx(ctxT, toForm, fT0, now);
      eng.setFormation(f, now, fl, now, { from: ctxF, to: ctxT });
      fromForm = eng.fromF.meta.snapshot ? eng.fromF : toForm;
      fFromT0 = fT0;
      toForm = f;
      fT0 = now;
    }
    const tf = hasForm("title");
    if (isTitle && tf && now - tf.t0 < 0.5) {
      titleT0 = instant ? now - 100 : now;
      if (!instant) {
        const R = tf.params.rect || { x: 260, y: 330, w: 1400, h: 380 };
        addWave(now + 0.3, 1.4, [-200, R.y + R.h + 80], 4400);
      }
    }
  }
  function setCtx(c, f, t0, now) {
    c.drift = drift;
    c.reveal = 1;
    c.relax = f && f.meta && f.meta.glyph ? clamp((now - t0 - (f.meta.relaxAt || 2.6)) / (f.meta.relaxDur || 1.6)) : 1;
  }
  function camera(t) {
    const sx = 0, sy = 0;
    const D = 1500, n = 20, f = 4e4, E0 = sx, E1 = sy, E2 = D - travZ;
    const l = (-sx - 960) * n / D, r = (-sx + 960) * n / D, bo = (-sy - 540) * n / D, tp = (-sy + 540) * n / D;
    proj.fill(0);
    proj[0] = 2 * n / (r - l);
    proj[5] = 2 * n / (tp - bo);
    proj[8] = (r + l) / (r - l);
    proj[9] = (tp + bo) / (tp - bo);
    proj[10] = -(f + n) / (f - n);
    proj[11] = -1;
    proj[14] = -2 * f * n / (f - n);
    view.fill(0);
    view[0] = 1;
    view[5] = 1;
    view[10] = 1;
    view[15] = 1;
    view[12] = -E0;
    view[13] = -E1;
    view[14] = -E2;
    for (let c = 0; c < 4; c++) for (let rr = 0; rr < 4; rr++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += proj[k * 4 + rr] * view[c * 4 + k];
      vp[c * 4 + rr] = s;
    }
    fr.cam3[0] = E0;
    fr.cam3[1] = E1;
    fr.cam3[2] = travZ;
    fr.camXY[0] = E0;
    fr.camXY[1] = E1;
    fr.dist = D;
    fr.focus = D;
  }
  var WHITE = [1, 0.96, 0.9];
  var WARM = [1, 0.84, 0.6];
  function drawForms(t) {
    const rail = forms.rail;
    if (rail && rail.name === "rail") {
      const p = rail.params, k = eOut((t - rail.t0) / 0.9), cur = [].concat(p.current === void 0 ? [] : p.current);
      for (let i = 0; i < (p.n || 7); i++) {
        const x = p.x, y = p.y + i * p.gap, st = (p.states || [])[i], a = clamp(k * 1.6 - i * 0.08), isCur = cur.indexOf(i) >= 0;
        const sp = spring(t - (ST.rail && ST.rail.stT[i] || -1e9), 0.16);
        if (st === "full") sprS(x, y, 150 * sp, 0, 0.85, tok.full, 1.1 * a);
        else if (st === "part") sprS(x, y, 150 * sp, 1, 0.7, tok.part, 1.1 * a);
        else if (st === "none") sprS(x, y, 150 * sp, 2, 0, tok.none, 0.9 * a);
        else sprS(x, y, 56, 3, 0, WARM, 0.55 * a);
        if (isCur) sprS(x, y, 110, 4, 0, tok.accent, 0.9 * a);
        if (i < (p.n || 7) - 1) thr(x, y + 30, x, y + p.gap - 30, 1, tok.process, 0.28 * a);
      }
    }
    for (const k in forms) if (k !== "rail" || forms[k].name !== "rail") drawOne(forms[k], t);
  }
  function drawOne(m, t) {
    if (!m || m.name === "rail") return;
    const p = m.params || {}, e = t - m.t0;
    if (m.name === "map") {
      (p.marks || []).forEach((mk, i) => {
        const k = eOut((e - 0.25 - i * 0.05) / 0.9);
        if (k <= 0) return;
        sprS(mk.x, mk.y, mk.dim ? 90 : 150, 0, mk.dim ? 0.3 : 0.6, tok.accent, (mk.dim ? 0.6 : 1.1) * k);
        sprS(mk.x, mk.y, 36, 3, 0, WHITE, (mk.dim ? 0.35 : 0.7) * k);
      });
      if (p.open && p.open.x != null) sprS(p.open.x, p.open.y + Math.sin(amb * 0.6) * 6, p.open.lit ? 150 : 120, p.open.lit ? 0 : 2, 0.4, tok.accent, p.open.lit ? 1 : 0.8);
    } else if (m.name === "metronome" && p.points && p.run !== false) {
      const period = p.period || 1, lead = (p.lead || 1) * period, i = Math.floor((e - lead) / period);
      p.points.forEach((q, j) => sprS(q.x, q.y, 54, 3, 0, WARM, j < i ? 0.42 : 0.22));
      if (e >= lead && i < p.points.length) {
        const ph = (e - lead) % period / period, q = p.points[i], pr = p.points[Math.max(0, i - 1)], s = i > 0 ? eIO(Math.min(1, ph / 0.35)) : 1;
        const x = pr.x + (q.x - pr.x) * s, y = pr.y + (q.y - pr.y) * s;
        sprS(x, y, 46, 0, 0, WHITE, 0.95 * (1 - ph * 0.4));
        sprS(x, y, 170, 3, 0, tok.accent, 0.35 * (1 - ph * 0.6));
      }
    } else if (m.name === "crowd" && p.from && p.to) {
      const n = p.n || 31, mv = p.move || 0, k = eIO((e - 0.6) / 1.8);
      for (let i = 0; i < n; i++) {
        const cols = 8, fx = p.from.x + i % cols * 26, fy = p.from.y + Math.floor(i / cols) * 26, tx = p.to.x + i % cols * 26, ty = p.to.y + Math.floor(i / cols) * 26, mm = i < mv ? k : 0;
        sprS(fx + (tx - fx) * mm, fy + (ty - fy) * mm, i < mv ? 44 : 34, 3, 0, i < mv ? tok.accent : WARM, i < mv ? 1 : 0.55);
      }
    } else if (m.name === "compare") {
      [p.a, p.b].forEach((d, i) => {
        if (!d) return;
        const k = eOut((e - i * 0.25) / 1.2);
        const N2 = 48;
        for (let j = 0; j < N2; j++) {
          const a0 = j / N2 * 6.2832 * k, a1 = (j + 1) / N2 * 6.2832 * k;
          thr(d.x + Math.cos(a0) * d.r, d.y + Math.sin(a0) * d.r, d.x + Math.cos(a1) * d.r, d.y + Math.sin(a1) * d.r, 1.2, tok.accent, 0.6);
        }
      });
    } else if (m.name === "halves") {
      const R = p.rect || { x: 200, y: 420, w: 1520, h: 14 }, sx = R.x + R.w * (p.split || 0.5), k = eOut(e / 1.1), q = 1 - 0.6 * (p.quiet || 0);
      const lit = p.lit || 0, x0 = lit ? sx + 8 : R.x, x1 = lit ? R.x + R.w : sx - 8;
      thr(x0, R.y + R.h / 2, x0 + (x1 - x0) * k, R.y + R.h / 2, 2.2, tok.accent, 0.9 * q);
    } else if (m.name === "split") {
      (p.xs || []).forEach((x, i) => thr(x, p.y0, x, p.y1, p.lit === i ? 1.6 : 0.9, p.lit === i ? tok.accent : WARM, (p.lit === i ? 0.7 : 0.25) * eOut(e / 0.9)));
    }
  }
  function drawAccents(t) {
    emph.forEach((it, id) => {
      const a = it.out ? 1 - eOut((t - it.out) / 0.45) : 1, k = eOut((t - it.t0 - (it.delay || 0) / 1e3) / 0.52);
      if (it.out && a <= 0) {
        emph.delete(id);
        return;
      }
      if (k <= 0) return;
      const r = it.rect, c = catCol(it.cat);
      if (it.style === "underline") {
        const y = r.y + r.h + 6;
        thr(r.x, y, r.x + r.w * k, y, 1.6, c, 1 * a);
      } else if (it.style === "halo" || it.style === "spot") {
        const R = Math.max(r.w, r.h) * (it.style === "spot" ? 1.4 : 1.15) + 60;
        sprS(r.x + r.w / 2, r.y + r.h / 2, R, 3, 0, c, (it.style === "spot" ? 0.32 : 0.22) * k * a, -10);
      } else if (it.style === "point") {
        sprS(r.x - 26, r.y + r.h / 2, 90, 0, 0.5, c, 1.1 * k * a);
      }
    });
    links.forEach((l, id) => {
      const a = l.out ? 1 - eOut((t - l.out) / 0.45) : 1, k = eIO((t - l.t0 - (l.delay || 0) / 1e3) / 0.8);
      if (l.out && a <= 0) {
        links.delete(id);
        return;
      }
      if (k <= 0) return;
      const p0 = edge(l.from, l.to, ep0), p1 = edge(l.to, l.from, ep1), mx = (p0[0] + p1[0]) / 2, my = (p0[1] + p1[1]) / 2 - Math.abs(p1[0] - p0[0]) * 0.12 - 30, c = catCol(l.cat);
      const N2 = 32;
      let px = p0[0], py = p0[1];
      for (let i = 1; i <= N2 * k; i++) {
        const s = i / N2, x = (1 - s) * (1 - s) * p0[0] + 2 * (1 - s) * s * mx + s * s * p1[0], y = (1 - s) * (1 - s) * p0[1] + 2 * (1 - s) * s * my + s * s * p1[1];
        thr(px, py, x, y, 1.2, c, 0.85 * a);
        px = x;
        py = y;
      }
      if (k >= 1) sprS(p1[0], p1[1], 50, 0, 0.3, c, 0.9 * a);
    });
  }
  var ep0 = [0, 0];
  var ep1 = [0, 0];
  function edge(r, o, out) {
    const cx = r.x + r.w / 2, cy = r.y + r.h / 2, dx = o.x + o.w / 2 - cx, dy = o.y + o.h / 2 - cy, sx = dx ? (r.w / 2 + 10) / Math.abs(dx) : 1e9, sy = dy ? (r.h / 2 + 10) / Math.abs(dy) : 1e9, s = Math.min(sx, sy);
    out[0] = cx + dx * s;
    out[1] = cy + dy * s;
    return out;
  }
  var lightT = new Float64Array(8).fill(-1e9);
  function drawLights(t) {
    if (lights.layout === "hidden") return;
    for (let i = 0; i < lights.rects.length; i++) {
      const r = lights.rects[i];
      const lit = i < lights.n, sp = lit ? spring(t - lightT[i], 0.18) : 1;
      sprS(r.x + r.w / 2, r.y + r.h / 2, (lit ? 120 : 50) * sp, 3, 0, lit ? tok.accent : WARM, lit ? 0.55 : 0.12, 4);
      if (lit && t - lightT[i] < 0.9) sprS(r.x + r.w / 2, r.y + r.h / 2, 70 * sp, 0, 0.6, WHITE, 0.9 * (1 - (t - lightT[i]) / 0.9), 4);
    }
  }
  function drawRhythm(t) {
    const R = screenR;
    if (!R || screenShown < 0.05) return;
    for (let s = sparks.length - 1; s >= 0; s--) {
      const g = sparks[s], k = (t - g.t0) / 1.4;
      if (k >= 1) {
        sparks.splice(s, 1);
        continue;
      }
      const n = g.accent === "all" ? 28 : g.accent ? 16 : 8, grow = 30 + 170 * eOut(k) * (g.accent === "all" ? 1.6 : 1), fade = (1 - k) * (0.5 + levelS);
      const cx = R.x + R.w / 2, cy = R.y + R.h / 2;
      for (let j = 0; j < n; j++) {
        const ang = j / n * 6.2832 + g.seed, ca = Math.cos(ang), sa = Math.sin(ang);
        const ex = R.w / 2 + grow, ey = R.h / 2 + grow, sc = 1 / Math.max(Math.abs(ca) / ex, Math.abs(sa) / ey);
        const c = j % 3 === 0 ? tok.accent : j % 3 === 1 ? WARM : WHITE;
        sprS(cx + ca * sc, cy + sa * sc, g.accent === "all" ? 70 : 46, 0, 0.5, c, (g.accent === "all" ? 1.5 : 1) * fade, 20);
      }
    }
  }
  function spring(e, os) {
    if (e < 0) return 0;
    if (e > 0.72) return 1;
    const grow = Math.min(1, e / 0.07);
    return grow * (1 + os * Math.exp(-4.6 * e) * Math.sin(6.2832 * 4.2 * e));
  }
  var COMETS = Array.from({ length: 48 }, () => ({ on: false, x0: 0, y0: 0, x1: 0, y1: 0, cx: 0, cy: 0, t0: 0, dur: 0.9, c: null, ring: true, rung: false }));
  function bowCtrl(x0, y0, x1, y1, out) {
    const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1;
    let nx = -dy / L, ny = dx / L;
    const px = poleCur[0] - mx, py = poleCur[1] - my;
    if (nx * px + ny * py < 0) {
      nx = -nx;
      ny = -ny;
    }
    const b = Math.min(0.22 * L, 260);
    out[0] = mx - nx * b;
    out[1] = my - ny * b;
    return out;
  }
  var ctl = [0, 0];
  function addComet(t, x0, y0, x1, y1, dur, c, ring) {
    let k = 0;
    for (let i = 0; i < COMETS.length; i++) if (!COMETS[i].on) {
      k = i;
      break;
    } else if (COMETS[i].t0 < COMETS[k].t0) k = i;
    const m = COMETS[k];
    bowCtrl(x0, y0, x1, y1, ctl);
    m.on = true;
    m.x0 = x0;
    m.y0 = y0;
    m.x1 = x1;
    m.y1 = y1;
    m.cx = ctl[0];
    m.cy = ctl[1];
    m.t0 = t;
    m.dur = dur;
    m.c = c || WARM;
    m.ring = ring !== false;
    m.rung = false;
  }
  var qx = (m, s) => (1 - s) * (1 - s) * m.x0 + 2 * (1 - s) * s * m.cx + s * s * m.x1;
  var qy = (m, s) => (1 - s) * (1 - s) * m.y0 + 2 * (1 - s) * s * m.cy + s * s * m.y1;
  function drawComets(t) {
    for (let i = 0; i < COMETS.length; i++) {
      const m = COMETS[i];
      if (!m.on) continue;
      const e = (t - m.t0) / m.dur;
      if (e < 0) continue;
      if (e >= 1) {
        if (m.ring && !m.rung) {
          addWave(m.t0 + m.dur, 0.55, [m.x1, m.y1], 600);
          m.rung = true;
        }
        if (e > 1.4) m.on = false;
      }
      const s = eIO(Math.min(1, e)), fade = e > 1 ? 1 - (e - 1) / 0.4 : 1;
      for (let j = 0; j < 10; j++) {
        const sj = Math.max(0, s - j * 0.028);
        const a = (j === 0 ? 1.2 : 0.55 * (1 - j / 10)) * fade;
        sprS(qx(m, sj), qy(m, sj), j === 0 ? 44 : 24 - j * 1.8, j === 0 ? 0 : 3, 0, j < 2 ? WHITE : m.c, a * 0.8);
      }
    }
  }
  var CARRIES = Array.from({ length: 16 }, () => ({ on: false, x0: 0, y0: 0, x1: 0, y1: 0, cx: 0, cy: 0, t0: 0, c: null }));
  function drawCarries(t) {
    for (const m of CARRIES) {
      if (!m.on) continue;
      const e = t - m.t0;
      if (e < 0) continue;
      if (e > 2.4) {
        m.on = false;
        continue;
      }
      const k = eOut(e / 0.5), a = e < 1.2 ? 0.8 : 0.8 * (1 - (e - 1.2) / 1.2), N2 = 28;
      let px = m.x0, py = m.y0;
      for (let i = 1; i <= N2 * k; i++) {
        const s = i / N2, x = qx(m, s), y = qy(m, s);
        thr(px, py, x, y, 1.1, m.c, a);
        px = x;
        py = y;
      }
    }
  }
  function ptOf(r, out) {
    if (!r) {
      out[0] = poleCur[0];
      out[1] = poleCur[1];
      out[2] = 0;
      return out;
    }
    if (r.w != null) {
      out[0] = r.x + r.w / 2;
      out[1] = r.y + r.h / 2;
      out[2] = Math.min(r.w, r.h) / 2;
    } else {
      out[0] = r.x;
      out[1] = r.y;
      out[2] = 0;
    }
    return out;
  }
  var PT0 = [0, 0, 0];
  var PT1 = [0, 0, 0];
  var ST = {};
  function slotState(k) {
    return ST[k] || (ST[k] = { lightX: null, lightFrom: null, lightT: -1e9, lights: null, key: "", moveT: -1e9, prevMove: 0, streamT: -1e9, prevShare: null, pts: null, prevPts: null, ptsT: -1e9, stT: [], prevStates: null });
  }
  function crowdLights(m, k) {
    const p = m.params, S2 = slotState(k), key = JSON.stringify([p.n, p.rect, p.to, p.clusters]);
    if (S2.key === key && S2.lights) return S2.lights;
    const n = Math.min(200, p.n | 0), R = p.rect || { x: 560, y: 400, w: 400, h: 160 }, To = p.to || R, out = [];
    const cols = Math.max(1, Math.round(Math.sqrt(n * R.w / Math.max(1, R.h)))), rows = Math.ceil(n / cols);
    const tc = Math.max(1, Math.round(Math.sqrt(n * To.w / Math.max(1, To.h)))), trs = Math.ceil(n / tc);
    for (let i = 0; i < n; i++) {
      const h1 = hash(i, 21) * 1.5 - 0.25, h2 = hash(i, 22) * 1.5 - 0.25;
      out.push({
        x: R.x + (i % cols + 0.5 + (h1 - 0.5) * 0.5) * R.w / cols,
        y: R.y + (Math.floor(i / cols) + 0.5 + (h2 - 0.5) * 0.5) * R.h / rows,
        tx: To.x + (i % tc + 0.5 + (hash(i, 23) - 0.5) * 0.95) * To.w / tc,
        ty: To.y + (Math.floor(i / tc) + 0.5 + (hash(i, 24) - 0.5) * 0.95) * To.h / trs,
        b: 0.75 + 0.5 * hash(i, 25)
      });
    }
    S2.key = key;
    S2.lights = out;
    return out;
  }
  function drawData(t) {
    for (const k in forms) {
      const m = forms[k], p = m.params || {}, e = t - m.t0, S2 = slotState(k);
      if (m.name === "effect") {
        (p.pairs || []).forEach((q, i) => {
          const sd = q.sd || 60, h = q.h || 70, part = m.partT != null ? eIO((t - m.partT) / 2.2) : 1, x2 = q.x + q.d * sd * part, a = clamp((e - 0.8) / 0.8);
          thr(q.x, q.y - h * 0.62, q.x, q.y + h * 0.62, 1, tok.process, 0.55 * a);
          thr(x2, q.y - h * 0.62, x2, q.y + h * 0.62, 1.2, WARM, 0.7 * a * clamp((t - (m.partT || m.t0)) / 0.6));
          if (i === 0) {
            const sy = q.y + h * 0.95;
            thr(q.x, sy, q.x + sd, sy, 1, WHITE, 0.45 * a);
            thr(q.x, sy - 5, q.x, sy + 5, 1, WHITE, 0.45 * a);
            thr(q.x + sd, sy - 5, q.x + sd, sy + 5, 1, WHITE, 0.45 * a);
          }
        });
      } else if (m.name === "crowd" && p.rect && p.n <= 200) {
        const L = crowdLights(m, k), n = L.length, lit = p.lit === void 0 ? n : p.lit, mv = Math.min(n, p.move | 0), R = p.rect;
        if (mv !== S2.prevMove) {
          S2.moveT = m.pt > -1e8 ? m.pt : -1e9;
          S2.prevMove = mv;
        }
        for (let i = 0; i < n; i++) {
          const q = L[i], on = p.sweep && m.t0 > -1e8 ? clamp((e - 0.3 - 1.2 * (q.x - R.x) / Math.max(1, R.w)) / 0.25) : 1;
          let x = q.x, y = q.y;
          if (i < mv) {
            const s = eIO((t - S2.moveT - 0.4 - i * 0.07) / 1.6);
            bowCtrl(q.x, q.y, q.tx, q.ty, ctl);
            ctl[1] += (hash(i, 26) - 0.5) * 160;
            ctl[0] += (hash(i, 27) - 0.5) * 120;
            x = (1 - s) * (1 - s) * q.x + 2 * (1 - s) * s * ctl[0] + s * s * q.tx;
            y = (1 - s) * (1 - s) * q.y + 2 * (1 - s) * s * ctl[1] + s * s * q.ty;
          }
          const isLit = i < lit, g = p.ghost ? 0.3 : 1;
          sprS(x, y, isLit ? 52 : 34, isLit ? 0 : 3, isLit ? 0.25 : 0, isLit ? i < mv ? tok.accent : WHITE : WARM, (isLit ? 0.95 * q.b : 0.35) * on * g);
        }
      } else if (m.name === "crowd" && crowdGeo[k] && crowdGeo[k].centres && p.marked) {
        const G2 = crowdGeo[k], a = m.t0 > -1e8 ? clamp((e - 0.5) / 0.8) : 1;
        const C2 = G2.centres.length;
        for (let i = 0; i < C2; i++) {
          if (!G2.mk || !G2.mk[i]) continue;
          const c = G2.centres[i];
          sprS(c[0], c[1], Math.max(G2.spread[0], G2.spread[1]) * 6.5, 2, 0, tok.accent, 0.16 * a);
        }
      } else if (m.name === "columns" || m.name === "split") {
        const xs = p.xs || [], li = m.name === "split" ? p.lit : p.light;
        if (li != null && xs[li] != null) {
          const tx = xs[li], ty = (p.y1 || 700) + 26;
          if (S2.lightX == null || m.t0 < -1e8) {
            S2.lightX = tx;
            S2.lightFrom = tx;
          }
          if (tx !== S2.lightX) {
            S2.lightFrom = S2.lightX;
            S2.lightX = tx;
            S2.lightT = m.pt > -1e8 ? m.pt : -1e9;
          }
          const s = eIO((t - S2.lightT) / 1.4), x = S2.lightFrom + (S2.lightX - S2.lightFrom) * s, y = ty - Math.sin(Math.PI * s) * 120;
          sprS(x, y, 64, 0, 0, WARM, 0.85);
        }
        const mid = ((p.y0 || 600) + (p.y1 || 700)) / 2, a = m.t0 > -1e8 ? clamp((e - 0.6) / 0.9) : 1;
        (p.threads || []).forEach((th) => {
          const xa = xs[th[0]], xb = xs[th[1]];
          if (xa == null || xb == null) return;
          const N2 = 20, c = catCol(th[2]);
          let px = xa, py = mid;
          bowCtrl(xa, mid, xb, mid, ctl);
          for (let i = 1; i <= N2 * a; i++) {
            const s = i / N2, x = (1 - s) * (1 - s) * xa + 2 * (1 - s) * s * ctl[0] + s * s * xb, y = (1 - s) * (1 - s) * mid + 2 * (1 - s) * s * ctl[1] + s * s * mid;
            thr(px, py, x, y, 1, c, 0.6);
            px = x;
            py = y;
          }
        });
        if (p.gather) xs.forEach((x) => thr(x, mid, p.gather.x, p.gather.y, 1, tok.accent, 0.5 * a));
      } else if (m.name === "masses") {
        const it = p.items || [];
        (p.threads || []).forEach((th) => {
          const A = it[th[0]], B = it[th[1]];
          if (!A || !B) return;
          const a = m.t0 > -1e8 ? clamp((e - 0.8) / 0.9) : 1, N2 = 24, c = catCol(th[2]);
          bowCtrl(A.x, A.y, B.x, B.y, ctl);
          let px = A.x, py = A.y;
          for (let i = 1; i <= N2 * a; i++) {
            const s = i / N2, x = (1 - s) * (1 - s) * A.x + 2 * (1 - s) * s * ctl[0] + s * s * B.x, y = (1 - s) * (1 - s) * A.y + 2 * (1 - s) * s * ctl[1] + s * s * B.y;
            thr(px, py, x, y, 1.1, c, 0.6);
            px = x;
            py = y;
          }
        });
        if (p.seq && m.t0 > -1e8) p.seq.forEach((ix, j) => {
          const A = it[ix];
          if (!A) return;
          const pe = e - 0.9 - j * 0.9;
          if (pe < 0 || pe > 1.2) return;
          const g = Math.sin(Math.PI * clamp(pe / 1.2));
          sprS(A.x, A.y, Math.max(A.w || 360, A.h || 200) * 1.3, 3, 0, tok.accent, 0.55 * g);
          if (pe < 0.05) addWave(t, 0.5, [A.x, A.y], 600);
        });
        it.forEach((A) => {
          if (A.kind === "spark") sprS(A.x, A.y, 70, 0, 0.5, tok.accent, (A.lit === void 0 ? 1 : A.lit) * clamp(m.t0 > -1e8 ? (e - 0.3) / 0.5 : 1));
        });
      } else if (m.name === "sides") {
        const sh = p.share === void 0 ? 0.5 : p.share;
        if (S2.prevShare !== null && sh > S2.prevShare && p.stream && m.pt > -1e8) S2.streamT = m.pt;
        S2.prevShare = sh;
        if (p.a && p.b) {
          const se = t - S2.streamT, a = clamp(m.t0 > -1e8 ? (e - 0.4) / 0.8 : 1);
          bowCtrl(p.a.x, p.a.y, p.b.x, p.b.y, ctl);
          const cx = ctl[0], cy = ctl[1];
          for (let i = 1, px = p.a.x, py = p.a.y; i <= 24; i++) {
            const s = i / 24, x = (1 - s) * (1 - s) * p.a.x + 2 * (1 - s) * s * cx + s * s * p.b.x, y = (1 - s) * (1 - s) * p.a.y + 2 * (1 - s) * s * cy + s * s * p.b.y;
            thr(px, py, x, y, 0.9, WARM, (p.stream ? 0.35 : 0.18) * a);
            px = x;
            py = y;
          }
          if (se >= 0 && se < 3) for (let j = 0; j < 16; j++) {
            const s = (se - j * 0.11) / 0.9;
            if (s < 0 || s > 1) continue;
            const ss = eIO(s), x = (1 - ss) * (1 - ss) * p.a.x + 2 * (1 - ss) * ss * cx + ss * ss * p.b.x, y = (1 - ss) * (1 - ss) * p.a.y + 2 * (1 - ss) * ss * cy + ss * ss * p.b.y;
            sprS(x, y, 44, 0, 0.3, j % 3 ? WARM : WHITE, 0.9 * Math.sin(Math.PI * s));
          }
          if (p.aKind === "flash") {
            const fk = m.t0 > -1e8 && e < 1.4 ? 1 - e / 1.4 : 0;
            sprS(p.a.x, p.a.y, 16, 0, 0, WHITE, 0.55 + 0.4 * fk);
            sprS(p.a.x, p.a.y, 150 + 120 * fk, 3, 0, WARM, 0.06 + 0.14 * fk);
          }
        }
      } else if (m.name === "constellation") {
        const P = p.points || [], st = (p.stagger || 110) / 1e3, ent = m.t0 > -1e8;
        if (S2.pts !== P) {
          S2.prevPts = S2.pts;
          S2.pts = P;
          S2.ptsT = m.pt > -1e8 ? m.pt : -1e9;
        }
        P.forEach((q, i) => {
          const a = ent ? clamp((e - i * st) / 0.35) : 1;
          let x = q.x, y = q.y;
          const o = S2.prevPts && S2.prevPts[i];
          if (o && (o.x !== q.x || o.y !== q.y)) {
            const s = eIO((t - S2.ptsT) / 0.9);
            x = o.x + (q.x - o.x) * s;
            y = o.y + (q.y - o.y) * s;
          }
          sprS(x, y, q.size || 60, 0, 0.4, q.cat ? catCol(q.cat) : WHITE, 1 * a);
        });
        const l0 = P.length * st;
        (p.lines || []).forEach((ln) => {
          const A = P[ln[0]], B = P[ln[1]];
          if (!A || !B) return;
          const k2 = ent ? eOut((e - l0) / 0.3) : 1;
          if (k2 <= 0) return;
          thr(A.x, A.y, A.x + (B.x - A.x) * k2, A.y + (B.y - A.y) * k2, 1, WHITE, 0.55);
        });
      } else if (m.name === "rail") {
        const sts = p.states || [];
        if (S2.prevStates !== sts) {
          if (S2.prevStates) {
            for (let i = 0; i < sts.length; i++) if (sts[i] !== S2.prevStates[i]) S2.stT[i] = m.pt > -1e8 ? m.pt : -1e9;
          }
          S2.prevStates = sts;
        }
      }
    }
  }
  function runPhases(t) {
    for (const k in forms) {
      const m = forms[k];
      if (m.next && t >= m.next.at) {
        const nx = m.next;
        m.next = null;
        m.params = nx.params;
        m.pt = t;
        if (nx.partT) m.partT = t;
        nextFl = nx.fl;
        rebuildParticles(t, false);
        nextFl = null;
      }
    }
  }
  var nextFl = null;
  var burstT = -1e9;
  var iSwingT = -1e9;
  var FL_SLIDE = { stagger: 0.35, durMin: 1.5, durVar: 0.5, swirl: 0 };
  var FL_FAST = { stagger: 0.25, durMin: 0.3, durVar: 0.15, swirl: 0 };
  function frame() {
    raf = requestAnimationFrame(frame);
    const t = nowS(), dt = lastT ? Math.min(0.1, t - lastT) : 1 / 60;
    lastT = t;
    for (const k in en) en[k] += (enTo[k] - en[k]) * Math.min(1, dt * 2);
    if (!freeze && stillOn && section === "I") {
      const pdx = 960 - poleCur[0], pdy = 540 - poleCur[1];
      skyRot += dt * SKY_V * 0.5 / Math.max(260, Math.sqrt(pdx * pdx + pdy * pdy));
    }
    if (!freeze && !stillOn) {
      amb += dt * en.speed;
      drift += dt * en.speed;
      const pdx = 960 - poleCur[0], pdy = 540 - poleCur[1];
      skyRot += dt * SKY_V * (0.6 + 0.4 * en.speed) / Math.max(260, Math.sqrt(pdx * pdx + pdy * pdy));
    }
    levelS += (levelV - levelS) * Math.min(1, dt * 12);
    screenShown += ((screenR ? 1 : 0) - screenShown) * Math.min(1, dt * 3);
    if (!eng || eng.lost) return;
    const dms = dt * 1e3;
    ema = ema * 0.92 + dms * 0.08;
    vsMin = Math.min(vsMin * 1.0005, Math.max(4, dms));
    if (t < graceUntil || t - fT0 < 1.2 || freeze || govOff) {
      slowSince = -1;
      fastSince = -1;
    } else if (ema > 20) {
      fastSince = -1;
      if (slowSince < 0) slowSince = t;
      else if (t - slowSince > 2 && eng.tier < TIERS.length - 1) {
        ceilTier = eng.tier + 1;
        ceilUntil = t + 90;
        eng.setTier(eng.tier + 1);
        slowSince = -1;
        ema = 16.7;
        graceUntil = t + 2;
      }
    } else {
      slowSince = -1;
      if (eng.tier > 0 && ema < vsMin * 1.15 && (t > ceilUntil || eng.tier - 1 >= ceilTier)) {
        if (fastSince < 0) fastSince = t;
        else if (t - fastSince > 4) {
          eng.setTier(eng.tier - 1);
          fastSince = -1;
          graceUntil = t + 2;
        }
      } else fastSince = -1;
    }
    if (travel) {
      travZ = TRAVEL.D * eIO((t - travel.t0) / TRAVEL.dur);
      if (t >= travel.rebase && t >= eng.flightEnd()) endTravel();
    }
    fr.travZ = travZ;
    fr.toZ = toZ;
    camera(amb);
    ns = 0;
    nt = 0;
    runPhases(t);
    for (let i = 0; i < 24; i++) zoneFade[i] = eOut((t - zoneT[i] - 0.15) / 0.9);
    eng.setZoneFade(zoneFade);
    if (poleCur[0] > 40 && poleCur[0] < 1880 && poleCur[1] > 40 && poleCur[1] < 1040 && !(screenR && screenKind === "media")) {
      sprS(poleCur[0], poleCur[1], 34, 0, 0, WHITE, 0.6);
      sprS(poleCur[0], poleCur[1], 180, 3, 0, WARM, 0.06);
    }
    if (t - burstT < 1.2) {
      const g = seatsGeo(), e = t - burstT, sp = spring(e, 0.07), f = 1 - e / 1.2;
      sprS(g.cx, g.cy, 160 * sp, 0, 0, WARM, 0.55 * f * f);
      sprS(g.cx, g.cy, 900 * sp, 3, 0, tok.accent, 0.16 * f);
      for (let i = 0; i < 9; i++) {
        const q = seatPos(i), s2 = spring(e - 0.04 * i, 0.2);
        sprS(q[0], q[1], 110 * s2, 0, 0.5, WHITE, 0.9 * f);
      }
    }
    drawForms(t);
    drawData(t);
    drawAccents(t);
    drawLights(t);
    drawRhythm(t);
    drawComets(t);
    drawCarries(t);
    const pHide = false, gTool = screenR && screenKind === "tool" && section === "G";
    const inG = section === "G";
    for (let i = 0; i < peopleN && i < 9 && !pHide; i++) {
      const k = t >= (peopleT[i] || -1e9) ? 1 : 0, g = inG ? 1.6 : 1, b = inG ? 1 : P_B[i];
      sprS(PEOPLE[i][0], PEOPLE[i][1], ((inG ? 72 : 30 + 16 * b) + 30 * voiceS) * spring(t - (peopleT[i] || -1e9), 0.2), 0, 0.3, inG ? tok.accent : WARM, (0.7 + 0.6 * voiceS) * k * g * b * P_VIS[i] * (gTool ? 0.55 : 1));
    }
    if (inG) {
      const g = seatsGeo(), e = t - burstT, A = e >= 0 && e < 0.75 ? 16 * Math.exp(-4.2 * e) : 0, N2 = 56;
      let px = 0, py = 0;
      for (let k = 0; k <= N2; k++) {
        const s = k / N2, a = Math.PI - s * Math.PI, dsp = A * Math.sin(6.2832 * 3.4 * e - 9.4 * s) * Math.sin(Math.PI * s), rr = g.r + dsp;
        const x = g.cx + Math.cos(a) * rr, y = g.cy - Math.sin(a) * rr;
        if (k) thr(px, py, x, y, 0.9 + (A > 0 ? 0.6 : 0), WARM, 0.32 + (A > 0 ? 0.4 * Math.exp(-3 * e) : 0));
        px = x;
        py = y;
      }
    }
    if (section === "I" && peopleN > 1) {
      const e = t - iSwingT, A = stillOn ? 0 : 9 * voiceS + (e >= 0 && e < 3 ? 7 * Math.exp(-1.2 * e) * Math.sin(6.2832 * 0.7 * e) : 0), n9 = Math.min(9, peopleN);
      for (let i = 0; i + 1 < n9; i++) for (let s = 0; s < 4; s++) {
        const u0 = (i + s / 4) / (n9 - 1), u1 = (i + (s + 1) / 4) / (n9 - 1), d0 = A * Math.sin(Math.PI * u0) * Math.sin(6.2832 * 2.2 * t + u0 * 6), d1 = A * Math.sin(Math.PI * u1) * Math.sin(6.2832 * 2.2 * t + u1 * 6);
        const ax = PEOPLE[i][0] + (PEOPLE[i + 1][0] - PEOPLE[i][0]) * s / 4, ay = PEOPLE[i][1] + (PEOPLE[i + 1][1] - PEOPLE[i][1]) * s / 4, bx = PEOPLE[i][0] + (PEOPLE[i + 1][0] - PEOPLE[i][0]) * (s + 1) / 4, by = PEOPLE[i][1] + (PEOPLE[i + 1][1] - PEOPLE[i][1]) * (s + 1) / 4;
        thr(ax, ay + d0, bx, by + d1, 0.8, WARM, 0.42);
      }
    }
    let strAmp = 6;
    if (rhythmS) {
      const ph = rhythmS.phase || 0;
      strAmp += (rhythmS.accent === "all" ? 40 : rhythmS.accent ? 24 : 14) * Math.exp(-ph * 4);
    }
    setCtx(ctxF, fromForm, fFromT0, t);
    setCtx(ctxT, toForm, fT0, t);
    const M = eng.moodAt(t);
    fr.now = t;
    fr.drift = drift;
    fr.grainT = amb;
    fr.string = strAmp;
    fr.ns = ns;
    fr.nt = nt;
    fr.gain = 2.3 * en.gain * (1 + 0.25 * levelS) * (1 - 0.55 * clamp(M.dawn || 0));
    fr.open = mainForm() && mainForm().name === "title" ? 0.7 * eIO((t - titleT0 - 0.8) / 3) : 0;
    fr.glow = screenR && screenKind === "media" ? screenShown * (0.7 + 0.9 * levelS) : screenR && screenKind === "still" ? screenShown * 0.45 : 0;
    if (screenR) {
      fr.glowRect[0] = screenR.x;
      fr.glowRect[1] = screenR.y;
      fr.glowRect[2] = screenR.x + screenR.w;
      fr.glowRect[3] = screenR.y + screenR.h;
    }
    fr.dim = 1;
    fr.aperture = 14 + 5 * Math.sin(amb * 0.05) + 3 * Math.sin(amb * 0.023 + 1);
    const pt = poleTarget(), gk = eIO((t - poleT0) / 2.6);
    poleCur[0] = poleFrom[0] + (pt[0] - poleFrom[0]) * gk;
    poleCur[1] = poleFrom[1] + (pt[1] - poleFrom[1]) * gk;
    sky.pole[0] = poleCur[0];
    sky.pole[1] = poleCur[1];
    sky.rot = skyRot;
    sky.lenMul = 1 + 1.5 * Math.sin(Math.PI * clamp((t - timeAcc.t0) / timeAcc.dur));
    sky.creep = Math.min(0.12, amb * 6e-5);
    sky.notes = rhythmS ? 1 : 0.4;
    sky.fade = 1;
    sky.waveW = section === "A" ? 64 : 30;
    sky.waveL = section === "A" ? 0.08 : 0.16;
    if (screenR) {
      sky.scrH[0] = screenR.w / 2;
      sky.scrH[1] = screenR.h / 2;
    }
    for (let i = 0; i < NWAVE; i++) {
      const age = t - waveT[i], life = Math.min(5, 2600 / waveV[i]);
      sky.waves[i * 4] = waveR0[i] + age * waveV[i];
      sky.waves[i * 4 + 1] = age >= 0 && age < life ? waveS[i] * (1 - age / life) : 0;
      sky.waves[i * 4 + 2] = waveX[i];
      sky.waves[i * 4 + 3] = waveY[i];
    }
    voiceRings(t);
    const mf = mainForm();
    sky.bodyA = 0;
    sky.bodies.fill(0);
    if (mf && mf.name === "map") {
      sky.bodyA = 0.13 * eOut((t - mf.t0) / 1.4);
      (mf.params.fields || []).slice(0, 5).forEach((f, i) => {
        sky.bodies[i * 4] = f.cx;
        sky.bodies[i * 4 + 1] = f.cy;
        sky.bodies[i * 4 + 2] = f.r;
        sky.bodies[i * 4 + 3] = mf.params.strong === f.id ? 1 : 0;
      });
    }
    sky.phase = 0;
    sky.hiG = -1;
    sky.hiA = 0;
    if (mf && mf.name === "title" && titleArc) {
      const sp = M.spacing, d = Math.hypot(titleArc.x - poleCur[0], titleArc.y - poleCur[1]), g = Math.floor(d / (6 * sp));
      sky.phase = d - (6 * g + 2) * sp;
      sky.hiG = g;
      sky.hiA = 0.27 + 0.14 * Math.exp(-Math.max(0, t - titleT0 - 0.3) / 1.5);
    }
    warmV *= Math.exp(-dt * 1.2);
    fr.warm = warmV;
    fr.sky = sky;
    fr.screenOn = screenR && screenKind === "media" ? 1 : 0;
    M.veil = M.veil;
    eng.veilMul = en.veil;
    if (!noRender && !(throttle && t - lastDraw < throttle)) {
      lastDraw = t;
      const c0 = performance.now();
      if (dbgOn) eng.gpuBegin();
      eng.render(fr);
      if (dbgOn) eng.gpuEnd();
      cpuMs = cpuMs * 0.9 + (performance.now() - c0) * 0.1;
    }
    if (dbgOn && dbgEl && (t * 4 | 0) !== dbgEl._t) {
      dbgEl._t = t * 4 | 0;
      const T = TIERS[eng.tier];
      dbgEl.textContent = `world ${(1e3 / ema).toFixed(0)} fps \xB7 frame ${ema.toFixed(1)} ms \xB7 gpu ${eng.gpuMs == null ? "n/a" : eng.gpuMs.toFixed(1) + " ms"} \xB7 submit ${cpuMs.toFixed(1)} ms \xB7 tier ${T.name}${govOff ? " (pinned)" : ""} \xB7 ${T.n} pts \xB7 ${ns} sprites \xB7 ${nt} threads \xB7 section ${section} \xB7 ${energy}${stillOn ? " \xB7 still" : ""} \xB7 [ ] tier`;
    }
  }
  function applyZones() {
    placePeople();
    zoneList.length = 0;
    for (const z of zones) zoneList.push({ x0: z.x, y0: z.y, x1: z.x + z.w, y1: z.y + z.h, w: 1 });
    if (screenR && screenKind === "tool") zoneList.unshift({ x0: screenR.x, y0: screenR.y, x1: screenR.x + screenR.w, y1: screenR.y + screenR.h, w: 0.55 });
    zoneList.sort((a, b) => (b.x1 - b.x0) * (b.y1 - b.y0) - (a.x1 - a.x0) * (a.y1 - a.y0));
    const t = nowS();
    for (let i = 0; i < zoneList.length && i < 24; i++) {
      const z = zoneList[i], k = Math.round(z.x0 / 8) + "," + Math.round(z.y0 / 8) + "," + Math.round(z.x1 / 8) + "," + Math.round(z.y1 / 8);
      zoneT[i] = zoneSeen[k] != null ? zoneSeen[k] : t;
      zoneSeenNext[k] = zoneT[i];
    }
    for (const k in zoneSeen) delete zoneSeen[k];
    for (const k in zoneSeenNext) {
      zoneSeen[k] = zoneSeenNext[k];
      delete zoneSeenNext[k];
    }
    for (let i = zoneList.length; i < 24; i++) zoneT[i] = -1e9;
    if (eng) eng.setTextZones(zoneList);
  }
  var zoneT = new Float64Array(24).fill(-1e9);
  var zoneFade = new Float32Array(24);
  var zoneSeen = {};
  var zoneSeenNext = {};
  function sectionMood() {
    if (stillOn && section === "I") return "DAWN";
    if (section === "E" && energy === "deep") return "C";
    return MOODS[section] ? section : "B";
  }
  function updateToolPlate() {
    if (!host) return;
    const g = tok.toolGround, c = hex(g, null), opaque = !!(c && c[3] >= 0.99);
    if (screenR && screenKind === "tool" && opaque) {
      if (!toolPlate) {
        toolPlate = document.createElement("div");
        toolPlate.style.cssText = "position:absolute;pointer-events:none;border-radius:28px;transition:opacity .5s";
        host.appendChild(toolPlate);
      }
      Object.assign(toolPlate.style, { left: screenR.x + "px", top: screenR.y + "px", width: screenR.w + "px", height: screenR.h + "px", background: g, opacity: "1", borderRadius: (screenR.radius || 28) + "px" });
    } else if (toolPlate) toolPlate.style.opacity = "0";
  }
  var api = {
    mount(h, opts) {
      host = h;
      opts = opts || {};
      freeze = !!opts.still || /[?&]still=1/.test(location.search);
      readTokens();
      placePeople();
      try {
        const cv = document.createElement("canvas");
        cv.width = W;
        cv.height = H;
        cv.className = "world-gl";
        cv.style.cssText = "position:absolute;left:0;top:0;width:1920px;height:1080px;display:block";
        host.appendChild(cv);
        eng = new World(cv, { onLost() {
          cancelAnimationFrame(raf);
        }, onRestored() {
          partKey = "";
          toForm = null;
          rebuildParticles(nowS(), true);
          cancelAnimationFrame(raf);
          frame();
        } });
        eng.flags.bokeh = false;
        eng.setTier(2);
        const qt = /[?&]tier=([\w½]+)/.exec(location.search);
        if (qt) {
          const want = isNaN(+qt[1]) ? TIERS.findIndex((T) => T.name === qt[1]) : +qt[1];
          if (want >= 0 && want < TIERS.length) {
            eng.setTier(want);
            govOff = true;
            pinned = true;
            if (TIERS[want].name === "min") throttle = 0.08;
          }
        }
        const t = nowS();
        graceUntil = t + 4;
        eng.mood(sectionMood(), t, { instant: true });
        rebuildParticles(t, true);
        camera(0);
        ns = 0;
        nt = 0;
        fr.now = t;
        eng.render(fr);
        dbgEl = document.createElement("div");
        dbgEl.style.cssText = "position:absolute;left:16px;top:12px;font:600 15px/1.2 monospace;color:#9fe;background:rgba(0,0,0,.55);padding:6px 9px;display:none;z-index:5;pointer-events:none";
        host.appendChild(dbgEl);
        addEventListener("keydown", (e) => {
          if (e.key === "p" || e.key === "P") {
            dbgOn = !dbgOn;
            dbgEl.style.display = dbgOn ? "block" : "none";
          }
        });
        if (/[?&]fps=1\b/.test(location.search)) {
          dbgOn = true;
          dbgEl.style.display = "block";
        }
        addEventListener("keydown", (e) => {
          if (!dbgOn || !eng || e.key !== "[" && e.key !== "]") return;
          eng.setTier(eng.tier + (e.key === "[" ? 1 : -1));
          govOff = true;
        });
        cancelAnimationFrame(raf);
        frame();
      } catch (err) {
        try {
          console.warn("world: falling back to Canvas 2D:", err && err.message ? err.message.slice(0, 400) : err);
        } catch (e) {
        }
        if (eng && eng.canvas && eng.canvas.parentNode) eng.canvas.parentNode.removeChild(eng.canvas);
        host.querySelectorAll("canvas.world-gl").forEach((c) => c.remove());
        eng = null;
        stub = makeStub();
        stub.mount(h, opts);
      }
    },
    mood(name, o) {
      if (stub) return stub.mood(name, o);
      o = o || {};
      energy = ENERGY[name] ? name : "calm";
      enTo = ENERGY[energy];
      if (o.instant) Object.assign(en, enTo);
      if (o.section) {
        section = o.section;
        placePeople();
      }
      readTokens();
      updateToolPlate();
      const t = nowS(), want = sectionMood();
      if (eng && (want !== eng.moodName || o.instant)) {
        eng.mood(want, t, { instant: !!o.instant, dur: 2.8 });
        poleFrom = poleCur.slice();
        poleT0 = o.instant ? -1e9 : t;
      }
      rebuildParticles(t, !!o.instant);
    },
    form(name, params, o) {
      if (stub) return stub.form(name, params, o);
      o = o || {};
      const slot = o.slot || "main", t = nowS(), f = forms[slot];
      params = params || {};
      if (name === "crowd" && params.from && params.to && !params.rect) {
        const n0 = params.n || 31, rows = Math.ceil(n0 / 8);
        params = { n: n0, lit: n0, move: params.move || 0, rect: { x: params.from.x - 30, y: params.from.y - 30, w: 270, h: rows * 30 + 30 }, to: { x: params.to.x - 30, y: params.to.y - 30, w: 270, h: Math.ceil((params.move || 1) / 8) * 30 + 30 } };
      }
      if (name === "none" || !name) {
        if (f && f.name === "map" && !o.instant) nextFl = { stagger: 0.5, durMin: 1.3, durVar: 0.4, swirl: 0.12 };
        delete forms[slot];
      } else if (f && f.name === name) {
        f.params = params;
        f.next = null;
        f.pt = o.instant ? -1e9 : t;
        if (o.instant) f.t0 = -1e9;
        else if (o.restart) f.t0 = t;
        if (name === "effect" && !o.instant) nextFl = FL_SLIDE;
        if (name === "map" && !o.instant) nextFl = { stagger: 0.12, durMin: 1.2, durVar: 0.1, swirl: 0 };
      } else {
        const m = forms[slot] = { name, params, t0: o.instant ? -1e9 : t, pt: o.instant ? -1e9 : t, next: null, partT: null };
        if (!o.instant && name === "effect") {
          m.params = Object.assign({}, params, { pairs: (params.pairs || []).map((q) => Object.assign({}, q, { d: 0 })) });
          m.partT = t + 1e6;
          m.next = { at: t + 1.1, params, partT: true, fl: FL_SLIDE };
        } else if (!o.instant && name === "sides" && params.stream && (params.share || 0) > 0) {
          m.params = Object.assign({}, params, { share: 0 });
          m.next = { at: t + (params.delay || 0) / 1e3 + 1, params, fl: { stagger: 0.7, durMin: 1.1, durVar: 0.4, swirl: 0.1 } };
        } else if (!o.instant && name === "crowd" && params.sweep && params.n > 200) {
          m.params = Object.assign({}, params, { lit: 0 });
          m.next = { at: t + 1, params, fl: { stagger: 1.3, durMin: 0.35, durVar: 0.1, swirl: 0 } };
        } else if (!o.instant && name === "words" && params.mode === "release") {
          nextFl = { stagger: 0.35, durMin: 0.6, durVar: 0.3, swirl: 0.3 };
        } else if (!o.instant && name === "words" && params.mode === "transfer" && params.from) {
          m.params = Object.assign({}, params, { lines: params.from, mode: "hold" });
          nextFl = FL_FAST;
          m.next = { at: t + 0.4, params, fl: { stagger: 0.45, durMin: 0.7, durVar: 0.4, swirl: 0.12 } };
        } else if (!o.instant && name === "words" && params.mode === "pour" && params.from) {
          m.params = Object.assign({}, params, { mode: "pourSrc" });
          nextFl = { stagger: 0.15, durMin: 0.3, durVar: 0.1, swirl: 0.1 };
          m.next = { at: t + 0.55, params, fl: { stagger: 0.55, durMin: 0.5, durVar: 0.25, swirl: 0.06 } };
        }
      }
      if (slot !== "rail") rebuildParticles(t, !!o.instant);
      nextFl = null;
      if (name === "seats" || slot === "seats" || name === "nine") placePeople();
    },
    zones(rects) {
      if (stub) return stub.zones(rects);
      zones = (rects || []).slice();
      applyZones();
    },
    emph(items, o) {
      if (stub) return stub.emph(items, o);
      const t = nowS(), inst = o && o.instant, seen = /* @__PURE__ */ new Set();
      for (const it of items || []) {
        seen.add(it.id);
        const e = emph.get(it.id);
        if (e && !e.out && e.style === it.style) {
          e.rect = it.rect;
          e.cat = it.cat;
          if (inst) e.t0 = -1e9;
          continue;
        }
        emph.set(it.id, { rect: it.rect, style: it.style, cat: it.cat, delay: it.delay || 0, t0: inst ? -1e9 : t });
      }
      emph.forEach((e, id) => {
        if (!seen.has(id) && !e.out) {
          if (inst) emph.delete(id);
          else e.out = t;
        }
      });
    },
    link(items, o) {
      if (stub) return stub.link(items, o);
      const t = nowS(), inst = o && o.instant, seen = /* @__PURE__ */ new Set();
      for (const it of items || []) {
        seen.add(it.id);
        const l = links.get(it.id);
        if (l && !l.out) {
          l.from = it.from;
          l.to = it.to;
          if (inst) l.t0 = -1e9;
          continue;
        }
        links.set(it.id, { from: it.from, to: it.to, cat: it.cat, delay: it.delay || 0, t0: inst ? -1e9 : t });
        if (it.carry && !inst) {
          ptOf(it.from, PT0);
          ptOf(it.to, PT1);
          addComet(t + (it.delay || 0) / 1e3 + 0.25, PT0[0], PT0[1], PT1[0], PT1[1], 0.75, catCol(it.cat), true);
        }
      }
      links.forEach((l, id) => {
        if (!seen.has(id) && !l.out) {
          if (inst) links.delete(id);
          else l.out = t;
        }
      });
    },
    pulse(s, o) {
      if (stub) return stub.pulse(s);
      if (!eng || stillOn) return;
      s = s === void 0 ? 0.4 : clamp(s);
      if (o && o.at) {
        ptOf(o.at, PT0);
        addWave(nowS(), 0.25 + 0.5 * s, PT0, 600, PT0[2]);
        return;
      }
      addWave(nowS(), 0.3 + 0.7 * s, poleCur);
      eng.pulse([0, -640, 0], nowS(), 0.4 + 1.2 * s);
    },
    rhythm(st) {
      if (stub) return stub.rhythm(st);
      rhythmS = st;
      if (!st || stillOn) return;
      const key = st.cycle + ":" + st.beat;
      if (key !== lastBeatKey && st.phase < 0.5) {
        lastBeatKey = key;
        const t = nowS();
        const src = POLE_MODE[section] === "people" || st.source === "song" ? st.accent === "all" ? peopleSrc() : seatPos(st.beat).slice() : screenR ? [screenR.x + screenR.w / 2, screenR.y + screenR.h / 2] : poleCur;
        const vm = t - voiceT < 0.5 && section === "G" ? 0.4 + 1.2 * voiceS : 1;
        addWave(t, (st.accent === "all" ? 1.6 : st.accent ? 1 : 0.6) * vm * (section === "A" ? 0.6 : 1), src, st.source === "song" ? 520 : section === "A" ? 380 : 420, screenR && st.source !== "song" ? Math.min(screenR.w, screenR.h) * 0.5 : 0);
        if (st.accent === "all") {
          warmV = Math.max(warmV, 0.8 * (t - voiceT < 0.5 ? 0.5 + voiceS : 1));
          burstT = t;
        }
        if (eng && screenR && st.source !== "song") {
          const cx = screenR.x + screenR.w / 2 - 960, cy = 540 - (screenR.y + screenR.h / 2);
          eng.pulse([cx, cy, -200], t, st.accent ? 0.7 : 0.4);
        }
      }
    },
    level(v) {
      if (stub) return stub.level(v);
      levelV = clamp(v || 0);
    },
    lights(n, o) {
      if (stub) return stub.lights(n, o);
      o = o || {};
      const prev = lights.n;
      lights = { n, rects: o.rects || [], layout: o.layout || "bottom", words: o.words };
      if (!o.instant && n > prev && lights.rects[n - 1]) {
        const r = lights.rects[n - 1];
        addWave(nowS(), 1.1, [r.x + r.w / 2, r.y + r.h / 2], 600);
        lightT[n - 1] = nowS();
      } else if (o.instant) for (let i = 0; i < 8; i++) lightT[i] = -1e9;
      if (section === "I" && n >= 5 && !stillOn) api.still(true);
    },
    screen(rect, o) {
      if (stub) return stub.screen(rect, o);
      o = o || {};
      if (rect && !screenR && section === "I" && (o.kind || "media") === "tool" && !o.instant) iSwingT = nowS();
      screenR = rect || null;
      screenKind = o.kind || "media";
      if (o.instant) screenShown = rect ? 1 : 0;
      if (!rect) sparks.length = 0;
      readTokens();
      updateToolPlate();
      applyZones();
      rebuildParticles(nowS(), !!o.instant);
    },
    // World.people({joined, checkedIn, seats:9} | n, {instant}): the nine join the sky and stay; each arrival is one ring (a pluck)
    people(state, o) {
      if (stub) return stub.people ? stub.people(state, o) : void 0;
      const t = nowS();
      let inst = o && o.instant;
      let n = typeof state === "number" ? state : state ? state.checkedIn != null ? state.checkedIn : state.joined : 0;
      n = Math.max(0, Math.min(9, n | 0));
      if (n - peopleN > 3) inst = true;
      for (let i = peopleN; i < n; i++) {
        if (inst) {
          peopleT[i] = -1e9;
          continue;
        }
        const t0 = t + (i - peopleN) * 0.3, x1 = PEOPLE[i][0], y1 = PEOPLE[i][1];
        const ex = x1 > 960 ? x1 - 1150 + i % 3 * 90 : x1 + 1150 - i % 3 * 90, ey = y1 < 540 ? -40 : 1120;
        addComet(t0, ex, ey, x1, y1, 1.3, WARM, true);
        peopleT[i] = t0 + 1.3;
      }
      peopleN = n;
    },
    // World.wave({from, speed, strength}) → {x, y, speed}: one ring at a known speed (the runtime times reveals to it)
    wave(o) {
      o = o || {};
      const speed = o.speed || 600;
      if (stub || !eng) return { x: 960, y: 540, speed };
      const t = nowS(), f = o.from, st = (o.strength === void 0 ? 1 : o.strength) * 0.8;
      if (f === "people") {
        for (let i = 0; i < Math.min(9, peopleN); i++) addWave(t + i * 0.09, 0.35 * st, PEOPLE[i], speed);
        return { x: PC[0], y: PC[1] + (section === "G" ? 0 : 25), speed };
      }
      if (typeof f === "string" && f.indexOf("rail:") === 0) {
        const rp = forms.rail && forms.rail.params, i = +f.slice(5) || 0;
        const x = rp ? rp.x : 120, y = rp ? rp.y + i * rp.gap : 540;
        addWave(t, st, [x, y], speed);
        return { x, y, speed };
      }
      if (f === "screen") {
        if (screenR) {
          addWave(t, st, [screenR.x + screenR.w / 2, screenR.y + screenR.h / 2], speed, Math.min(screenR.w, screenR.h) * 0.5);
          return { x: screenR.x + screenR.w / 2, y: screenR.y + screenR.h / 2, speed };
        }
        return { x: 960, y: 540, speed };
      }
      ptOf(f, PT0);
      addWave(t, st, PT0, speed, PT0[2]);
      return { x: PT0[0], y: PT0[1], speed };
    },
    // World.carry({from, to, cat, delay}) → arrival in ms: a thread draws, a comet rides it and lands at delay + 1000 ms
    carry(o) {
      o = o || {};
      const delay = o.delay || 0;
      if (stub || !eng || o.instant) return delay + 1e3;
      const t = nowS() + delay / 1e3;
      ptOf(o.from, PT0);
      ptOf(o.to, PT1);
      let k = 0;
      for (let i = 0; i < CARRIES.length; i++) if (!CARRIES[i].on) {
        k = i;
        break;
      }
      const c = CARRIES[k];
      bowCtrl(PT0[0], PT0[1], PT1[0], PT1[1], ctl);
      Object.assign(c, { on: true, x0: PT0[0], y0: PT0[1], x1: PT1[0], y1: PT1[1], cx: ctl[0], cy: ctl[1], t0: t, c: catCol(o.cat) });
      addComet(t + 0.25, PT0[0], PT0[1], PT1[0], PT1[1], 0.75, catCol(o.cat), true);
      return delay + 1e3;
    },
    // World.comet({from, to, n, cat, delay}): small comets along a ring-family arc, 900 ms each, ending in a fine ring
    comet(o) {
      o = o || {};
      if (stub || !eng || o.instant) return;
      const t = nowS() + (o.delay || 0) / 1e3;
      ptOf(o.from, PT0);
      ptOf(o.to, PT1);
      for (let i = 0; i < Math.min(24, o.n || 1); i++) addComet(t + i * 0.09, PT0[0] + (i ? (hash(i, 31) - 0.5) * 30 : 0), PT0[1] + (i ? (hash(i, 32) - 0.5) * 30 : 0), PT1[0], PT1[1], 0.9, catCol(o.cat), true);
    },
    // World.accent('time', {dur}): the trails lengthen for a moment (H3.2)
    accent(name, o) {
      if (stub || !eng) return;
      if (name === "time") {
        timeAcc.t0 = nowS();
        timeAcc.dur = o && o.dur || 2.5;
      } else if (name === "people") api.wave({ from: "people" });
    },
    // World.voice(level 0..1): the room's loudness in section G, every frame while available
    voice(v) {
      if (stub) return stub.voice ? stub.voice(v) : void 0;
      voiceV = clamp(v || 0);
      voiceT = nowS();
    },
    still(on) {
      if (stub) return stub.still(on);
      if (!on && section === "I" && lights.n >= 5) on = true;
      const was = stillOn;
      stillOn = !!on;
      if (on) {
        levelV = 0;
        sparks.length = 0;
      }
      if (was !== stillOn && eng) eng.mood(sectionMood(), nowS(), { dur: 3.5 });
    },
    _debug: {
      freeze(on) {
        if (stub) return stub._debug.freeze(on);
        freeze = !!on;
      },
      state() {
        if (stub) return stub._debug.state();
        return { engine: eng ? "webgl" : "none", tier: eng ? TIERS[eng.tier].name : null, forms: Object.keys(forms).map((k) => k + ":" + forms[k].name), emph: [...emph.keys()], links: [...links.keys()], zones: zones.length, section, energy, still: stillOn, ms: ema, key: partKey.slice(0, 300) };
      },
      set(flag, v) {
        if (eng && flag in eng.flags) eng.flags[flag] = !!v;
      },
      // sky / veils (staves) / trails / threads
      tier(n) {
        if (eng) eng.setTier(n);
      },
      governor(on) {
        govOff = on === false;
      },
      render(on) {
        noRender = on === false;
      },
      // tests on a virtual clock: run the logic, draw only the frames that are kept
      show(on) {
        dbgOn = on !== false;
        if (dbgEl) dbgEl.style.display = dbgOn ? "block" : "none";
      }
    }
  };
  window.World = api;
})();
