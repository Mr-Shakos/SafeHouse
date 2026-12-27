// The showroom renders the packaged GLB. The comparison below it uses untouched in-game frames.
export const vertex = `#version 300 es
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec2 uv;
uniform mat4 model, camera;
out vec3 vPos, vNormal;
out vec2 vUV;
void main(){
  vec4 p=model*vec4(position,1.);
  gl_Position=camera*p;
  vPos=p.xyz;
  vNormal=mat3(model)*normal;
  vUV=uv;
}`;

export const paint = `#version 300 es
precision highp float;
uniform vec3 eye;
uniform vec2 finish;
uniform sampler2D atlas;
uniform float lamps;
uniform bool optics;
in vec3 vPos,vNormal;
in vec2 vUV;
out vec4 frag;
float panel(vec3 r, vec3 axis, float width, float focus){
  float glitter=max(0.,dot(r,normalize(axis)));
  return pow(glitter,focus)*(1.-smoothstep(width*.2,width,abs(r.y-axis.y/length(axis))));
}
vec3 environment(vec3 r, float rough) {
  vec3 c=mix(vec3(.08,.095,.13),vec3(.39,.54,.75),smoothstep(-.18,.92,r.y));
  c+=mix(vec3(.06,.08,.105),vec3(.58,.68,.82),smoothstep(-.5,-.05,r.y))*(1.-smoothstep(-.04,.16,r.y));
  c+=vec3(.68,.84,1.)*panel(r,vec3(-.72,.38,.45),.12+rough*.25,6.)*3.8;
  c+=vec3(1.,.80,.55)*panel(r,vec3(.44,.55,-.56),.05+rough*.25,4.)*2.7;
  c+=vec3(1.)*panel(r,vec3(.12,.95,.07),.13+rough*.18,7.)*1.7;
  c+=vec3(.25,.58,1.)*panel(r,vec3(-.8,.18,-.67),.038+rough*.28,12.)*3.;
  return c;
}
void main() {
  vec3 V=normalize(eye-vPos),N=normalize(vNormal);
  if(dot(N,V)<0.) N=-N;
  vec3 R=reflect(-V,N);
  vec3 base=pow(texture(atlas,vUV).rgb,vec3(2.2));
  float metal=finish.x,rough=finish.y;
  vec3 L=normalize(vec3(-.48,.9,.57));
  float fres=pow(1.-clamp(dot(N,V),0.,1.),4.);
  vec3 spec=mix(mix(vec3(.042),base,metal),vec3(.9),fres*(1.-.84*rough));
  float sun=max(0.,dot(N,L));
  float fill=max(0.,dot(N,normalize(vec3(.77,.68,-.58))));
  vec3 diffuse=base*(.53+.32*N.y+sun*.86+fill*.45);
  float occlusion=.55+.45*smoothstep(-.04,.68,vPos.y);
  vec3 color=occlusion*(diffuse*(1.-.4*metal)+environment(R,rough)*spec*(1.12-.85*rough));
  color+=pow(max(0.,dot(N,normalize(L+V))),mix(190.,20.,rough))*spec*1.9;
  if(optics) color+=base*(.28+lamps*(vPos.z>1.91 ? 2.4:.22));
  color=clamp(color*(1.+color*.20)/(1.+color*.85),0.,1.);
  frag=vec4(pow(color,vec3(1./2.2)),1.);
}`;

export const screen = `#version 300 es
out vec2 uv;
void main(){
  uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  gl_Position=vec4(uv*2.-1.,0.,1.);
}`;

export const floor = `#version 300 es
precision highp float;
uniform mat3 direction;
uniform vec3 eye;
uniform vec2 field;
uniform float lamps;
in vec2 uv;
out vec4 frag;
void main(){
  vec3 ray=normalize(direction*vec3((uv*2.-1.)*field,1.));
  vec3 horizon=vec3(.145,.215,.286);
  vec3 bg=mix(horizon,vec3(.02,.044,.097),smoothstep(-.04,.6,ray.y));
  if(ray.y<0. && eye.y>0.){
    vec2 p=eye.xz+ray.xz*(-eye.y/ray.y);
    float r=length(p);
    vec3 pavement=mix(vec3(.255,.335,.428),vec3(.083,.128,.192),smoothstep(1.,6.,r));
    float pool=exp(-dot(p-vec2(-2,2),p-vec2(-2,2))*.29);
    pavement+=vec3(.015,.07,.124)*pool;
    vec2 q=abs(p);
    float under=length(max(q-vec2(.65,1.52),0.));
    float wheel=length(max(vec2(abs(q.x-.91),abs(q.y-1.22))-vec2(.085,.14),0.));
    pavement*=1.-.49*exp(-under*under*1.2)-.29*exp(-under*under*12.);
    pavement*=1.-.7*exp(-wheel*wheel*72.);
    pavement+=vec3(.07,.105,.14)*(1.-smoothstep(.007,.019,abs(r-2.95)));
    if(p.y>2.) {
      float d=p.y-2.;
      float cone=(q.x-.63)/(.07+.28*d);
      pavement+=lamps*vec3(.17,.24,.31)*smoothstep(0.,2.2,d)*exp(-d*.31-cone*cone*1.3);
    }
    bg=mix(pavement,horizon,smoothstep(4.,15.,r));
  }
  frag=vec4(bg*(1.-.3*dot(uv-.5,uv-.5)),1.);
}`;

export const flareVS = `#version 300 es
precision highp float;
uniform vec3 lamp, eye;
uniform mat3 direction;
uniform mat4 camera;
uniform float gain;
out vec2 coord;
out float face;
void main(){
  int i=gl_VertexID;
  coord=vec2(i==1||i==3?1.:-1.,i>=2?1.:-1.);
  vec3 p=lamp+vec3(0,0,.014)+direction*vec3(.245*coord,0.);
  gl_Position=camera*vec4(p,1.);
  face=gain*smoothstep(.04,.77,normalize(eye-lamp).z);
}`;
export const flareFS = `#version 300 es
precision highp float;
in vec2 coord;
in float face;
out vec4 frag;
void main(){
  float d=length(coord);
  float line=exp(-abs(coord.y)*82.-abs(coord.x)*5.);
  float a=face*(.84*exp(-d*d*56.)+.28*exp(-d*4.8)+.22*line);
  frag=vec4(mix(vec3(1.),vec3(.26,.64,1.),smoothstep(0.,.43,d)),a);
}`;
