// All positions are in screen heights above sea level. The only texture
// contains random scalars. Clouds, terrain, sea and stars share this space.
export const horizon = `#version 300 es
precision highp float;
uniform sampler2D grain, vapor;
uniform vec2 resolution;
uniform float clock;
uniform int octaves;
uniform float dusk;
uniform vec2 solar;
uniform float storm;
uniform float flash;
uniform vec2 strike;
uniform vec3 sun;
uniform vec3 ripple;
out vec4 frag;
const float line = .146;
const mat2 rot = mat2(.8,-.6,.6,.8);
float sat(float x) { return clamp(x,0.,1.); }
float sq(float x) { return x*x; }
float bell(float x) { return exp(-x*x); }
float band(float x,float a,float b) {return smoothstep(a,b,x);}
float n(vec2 p) {
  vec2 f=fract(p);
  f=f*f*(3.-2.*f);
  return textureLod(grain,(floor(p)+f+.5)/256.,0.).r;
}
float mist(vec2 p) {
  return textureLod(vapor,p/16.,0.).r;
}

float hills(float x) {
  float group = .035*bell((x-.37)/.103)+.052*bell((x-.74)/.114)
    +.028*bell((x-.94)/.26)+.014*bell((x-.58)/.062)-.002;
  float rock = .021*bell((x+.63)/.012)+.013*bell((x+.649)/.012)+.006*bell((x+.663)/.016)-.0015;
  float crags = mist(vec2(x*29.,4.58))-.51;
  float shore = max(group + crags*.019*band(x,.138,.24),rock+crags*.014*bell((x+.64)/.045));
  return shore+.0021*(n(vec2(x*356.,3.))-.5);
}
vec3 terrain(vec2 p,float h) {
  float ridge = n(vec2(p.x*44.,p.y*73.));
  float aerial = .25+.6*bell((p.x+.7)/.5) + .5*bell((p.x-.26)/.17);
  vec3 rock = vec3(.065,.06,.109)+vec3(.112,.046,.03)*aerial+ridge*.021;
  rock += vec3(.027,.102,.151)*solar.x*(.51+aerial);
  rock = mix(rock,vec3(.015,.027,.074),dusk);
  return mix(rock,vec3(.013,.046,.072)*(.65+.45*ridge),storm);
}

float stars(vec2 p,float density,float chance) {
  vec2 q = p*density;
  vec4 v = textureLod(grain,(floor(q)+.5)/256.,0.);
  float dist = length(fract(q)-.72*v.xy-.14);
  float brightness = band(v.z,1.-chance,1.);
  float k = density/resolution.y;
  float spread = max(k*.83,.026+.031*v.w);
  return brightness*(bell(dist/spread)*min(1.,.084/spread)+.085*bell(dist/(3.*spread)));
}
vec3 midnight(vec2 p) {
  vec3 c = vec3(.005,.01,.033)+vec3(.005,.059,.165)*exp(-4.6*p.y)
     +vec3(.01,.168,.48)*bell((p.y-.067)/.108)+vec3(.107,.123,.13)*exp(-p.y*52.);
  vec2 space = rot*(p+vec2(clock*.00096,0.));
  float gas = mist(space*8.5);
  float cloud = mist(space*28.+gas*.72);
  float arm = bell((space.x-.113+(gas-.5)*.17)/.144);
  float dust = stars(space,54.,.12)+stars(space*1.31,26.,.062)*1.3+stars(space+5.,137.,.127)*.75;
  float galaxy = arm*(.33+1.05*cloud)*band(gas,.23,.83)*band(p.y,.075,.39);
  c+= vec3(.084,.28,.53)*galaxy*(cloud*1.25+.4);
  c+=vec3(.8,.89,1.)*dust*band(p.y,.09,.55)*(.67+galaxy*1.84);
  float veil = n(vec2(11.*p.x-clock*.05,p.y*63.))*.65+n(p*vec2(30.,130.))*.35;
  return c+vec3(.038,.069,.105)*band(veil,.46,.84)*bell((p.y-.075)/.062);
}

// Warm air close to the water scatters the last direct light. High cirrus
// and much lower sea haze travel at different wind speeds.
vec3 sunset(vec2 p) {
  float h=p.y;
  float dist=length((p-sun.xy)*vec2(.79,1.35));
  float glow=exp(-dist*2.2);
  vec3 low = mix(vec3(.59,.267,.302),vec3(1.,.393,.102),exp(-abs(p.x-sun.x)*2.7));
  vec3 c=mix(low,vec3(1.,.51,.254),band(h,-.016,.119));
  c=mix(c,vec3(1.,.655,.544),band(h,.057,.326));
  c=mix(c,vec3(.762,.613,.716),band(h,.2,.57));
  c=mix(c,vec3(.343,.407,.619),band(h,.44,.945));
  c+=vec3(.062,.064,.031)*glow;
  c-=vec3(.135,.076,.038)*(1.-exp(-p.x*p.x*.85));
  vec2 wind=vec2(-clock*.007,clock*.0009);
  float haze=mist(p*vec2(2.8,4.2)+wind);
  c+=(haze-.48)*vec3(.09,.063,.096);
  vec2 u=vec2(p.x*3.,h*37.+p.x*p.x*1.9)+wind*3.;
  float f=mist(u+vec2(0.,haze*2.2));
  float ice=band(f,.53,.8)*(.95*band(h,.5,.84)+.8*bell((h-.18)/.078));
  c+=vec3(.18,.05,.062)*ice;
  c+=vec3(.085,.056,-.081)*exp(-dist*8.);
  c-=vec3(.0,.105,.059)*bell(h/.142);
  c-=vec3(.013,.007,.024)*bell((h-.35)/.24);
  // Pearl and rose before sunrise. Later, high light picks out the
  // sunward edges of the low islands of cloud.
  vec3 morning = mix(vec3(1.,.73,.48),vec3(.96,.64,.68),band(h,.01,.34));
  morning = mix(morning,vec3(.27,.42,.68),band(h,.28,.92));
  morning += vec3(.19,.16,.09)*glow + (haze-.46)*.095 + vec3(.25,.16,.1)*ice;
  c=mix(c,morning,solar.y);
  if(solar.x>0.) {
    vec3 noon=mix(vec3(.90,.773,.675),vec3(.52,.78,.927),band(h,-.029,.39));
    noon=mix(noon,vec3(.193,.516,.772),band(h,.32,1.));
    noon+=vec3(.115,.09,.073)*glow;
    vec2 v=p*vec2(4.,9.)+wind*3.;
    float bank=mist(v);
    float fold=mist(v*2.67+bank*1.62);
    float billow=mist(v*6.7+1.18*fold);
    float layer=bell((h-.136-.025*sin(p.x*9.))/.07);
    float under=band(bank+.27*(fold-.5)+.127*(billow-.5),.5,.64)*layer;
    noon=mix(noon,mix(vec3(.68,.71,.78),vec3(1.,.964,.902),band(bank+.65*fold,.72,.996)),.79*under);
    noon+=ice*vec3(.21,.19,.15)+vec3(.118,.082,.073)*(haze-.43);
    c=mix(c,noon,solar.x);
  }
  return c;
}

vec3 tempest(vec2 p) {
  float tm=clock*.038;
  float v=p.y;
  vec3 c=vec3(.048,.098,.166)+vec3(.079,.124,.139)*exp(-v*4.);
  vec2 air=p*vec2(3.,1.85)+vec2(-tm,0.);
  float bank=mist(air);
  float rays=mist(vec2((p.x-.24*v)*21.-tm*1.7,v*1.96)+bank*1.3);
  float glow=bell((v-.029)/.119);
  vec3 rayLight=mix(vec3(.18,.55,.61),vec3(.96,.325,.15),band(-p.x,.43,.92));
  c+=rayLight*glow*(.16+.42*band(rays,.23,.82)+.52*band(bank,.23,.73));
  c+=vec3(.16,.21,.21)*bell(v/.022);
  // Layered billows, warped by the wind shear and lit along the exposed rim.
  float deck = v-.537+.087*sin(3.2*p.x+.44)+.28*(bank-.5);
  vec2 q = vec2(p.x*.89+v*.43-tm*.21,deck*1.82) * 4.1;
  float folds = mist(q + bank*3.8);
  float fine = mist(q*2.78-vec2(folds*2.1+tm*.22,folds*2.5));
  float detail = mist(q*7.5 + vec2(1.7,4.2)*fine);
  float height = deck+.25*(folds-.45)+.115*(fine-.5)+.048*(detail-.5);
  float wall = band(height,-.085,.073);
  float rim = bell((height-.114)/.066)*band(fine,.36,.72);
  vec3 clouds = vec3(.023,.054,.094)+vec3(.063,.185,.278)*(.26+1.35*band(folds*.55+fine*.45,.23,.78))
    +vec3(.29,.51,.65)*rim*(.26+1.5*detail);
  clouds+=.126*(detail-.51)*vec3(.51,.85,1.);
  c=mix(c+vec3(.05,.068,.083)*(bank-.38),clouds*mix(.29,1.,band(height,-.031,.21)),wall);
  float lit=exp(-length((p-strike)*vec2(2.8,1.9))*2.);
  c+=vec3(.48,.6,.93)*lit*flash*(.15+1.2*folds);
  c*=1.-.24*bell((v-.455)/.11);
  return c;
}

vec3 air(vec2 p) {
  vec3 c=vec3(0.);
  if(storm<.999) {
    if(dusk<.999) c=sunset(p);
    if(dusk>.001) c=mix(c,midnight(p),dusk);
    float r=length(p-sun.xy);
    vec3 ray=mix(vec3(1.,.69,.14),vec3(.73,.87,1.),dusk);
    // Lifting the sun high enough aligns a second disc. Bending light
    // around its rim exposes the corona, including fine radial streamers.
    float cover=band(sun.y,.375,.635)*(1.-dusk);
    float radius=.0108+.0018*dusk+.049*cover;
    float disk=1.-band(r,radius-.86/resolution.y,radius+.86/resolution.y);
    c+=ray*(.49*exp(-r*59.)+.11*exp(-r*13.))*sun.z;
    c-=solar.x*(1.-dusk)*vec3(.017,.12,.13)*exp(-r*16.);
    float maria=mist(410.*(p-sun.xy));
    c=mix(c,mix(vec3(1.,.997,.91),vec3(.79,.84,.93)*(.80+.55*maria),dusk),disk*sun.z);
    c-=vec3(.12,.08,.01)*sin(dusk*3.14159);
    if(cover>.001) {
      vec2 axis=(p-sun.xy)/max(.0001,r);
      float streamer=mist(axis*6.8+vec2(clock*.027,r*1.4));
      float fiber=mist(axis*52.+r*5.);
      vec3 shadow=mix(vec3(.045,.036,.092),vec3(.29,.122,.173),exp(-2.9*p.y));
      shadow+=vec3(.8,.23,.034)*exp(-p.y*14.)*(.38+.62*bell(p.x-sun.x));
      shadow+=vec3(.19,.135,.18)*(mist(3.*p+clock*.003)-.35);
      shadow+=vec3(.81,.33,.098)*(1.13*streamer+.53*fiber)*exp(-abs(r-radius)*18.);
      shadow+=vec3(.95,.72,.41)*exp(-abs(r-radius)*158.)*(.52+streamer);
      shadow+=vec3(.9,.74,.66)*disk;
      shadow+=vec3(.93,.81,.6)*exp(-length(p-sun.xy-vec2(.045,-.039))*64.);
      c=mix(c,shadow,cover);
      float moon=length(p-sun.xy-vec2((1.-cover)*radius*2.28,.0016));
      c=mix(c,vec3(.021,.015,.05),band(cover,.36,.92)*(1.-band(moon,radius-.002,radius)));
    }
  }
  if(storm>.001) c=mix(c,tempest(p),storm);
  float h=hills(p.x*clamp(1.45*resolution.y/resolution.x,1.,1.92));
  float land=band(h,p.y-.82/resolution.y,p.y+.82/resolution.y);
  return mix(c,terrain(p,h),land*band(h,-.0008,.002));
}

// A ray meets the sea plane at distance 1 / depression. Combine unrelated
// swell directions with shorter wind waves. The highest bands fade at the
// horizon before one screen pixel can cover multiple wave crests.
vec3 water(vec2 p) {
  float d=-p.y;
  float z=1./(d+.007);
  vec2 plane=vec2(p.x*z,z);
  float t=clock*(.42+.39*storm);
  float slope=0., crosswave=0., foam=0.;
  vec2 q=plane*vec2(1.36,1.47);
  q.y+=.57*sin(plane.x*.53+z*1.15+t)+.22*sin(plane.x*2.18-1.48*t+z*2.33);
  q.y+=.78*storm*sin(plane.x*.57+t*2.1);
  for(int i=0;i<octaves;i++){
    float f=exp2(float(i));
    float amp=pow(.79,float(i))*(.16+.84*band(d,.003,.005+f*1.35/resolution.y));
    vec2 s=q*f+vec2(t*.54,t*2.1)*sqrt(f);
    vec2 a=textureLod(grain,(s+.5)/256.,0.).rg-.5;
    slope+=amp*a.x;
    crosswave+=amp*a.y;
    foam+=amp*abs(a.x);
    q=mat2(.992,.126,-.126,.992)*q;
  }
  float ring=length((p-ripple.xy)*vec2(1.,3.5));
  float wake=sin(167.*ring-14.*ripple.z)*bell((ring-.24*ripple.z)/.08)*exp(-1.65*ripple.z);
  slope+=wake*.76;
  float depth=band(d,.0,.145);
  float normal=slope+.25*crosswave;
  vec3 sea=mix(vec3(.146,.146,.223),vec3(.033,.062,.113),depth);
  vec3 surf=vec3(.56,.39,.37);
  sea+=solar.x*mix(vec3(.09,.267,.327),vec3(.001,.057,.076),depth);
  surf=mix(surf, vec3(.52,.693,.82), solar.x);
  sea=mix(sea,vec3(.015,.032,.083)+vec3(.036,.058,.13)*(1.-depth),dusk);
  surf=mix(surf,vec3(.26,.35,.6),dusk);
  sea=mix(sea,vec3(.012,.08,.125)+vec3(.018,.049,.073)*(1.-depth),storm);
  surf=mix(surf,vec3(.43,.76,.82),storm);
  float surface=band(normal,.03,.77);
  float reflection=band(normal,.25,.89);
  sea*=.71+.48*band(normal,-.52,.27);
  sea+=surf*(surface*.34+.47*reflection*reflection)*(.83+.17*crosswave);
  sea+=storm*vec3(.61,.8,.86)*band(foam,.85,1.28)*surface*depth;
  float width=.014+d*.53;
  float dx=(p.x-sun.x)+crosswave*width*1.5;
  float track=bell(dx/width);
  float shine=track*(.09+band(slope,.025,.48)*1.18);
  vec3 sunColor=mix(vec3(1.15,.311,.026),vec3(.57,.68,.9),dusk);
  sunColor=mix(sunColor,vec3(1.,.88,.64),solar.x*(1.-dusk));
  sea+=sunColor*sun.z*(1.-storm)*(shine*(1.-.46*depth)+.17*exp(-abs(dx)*4.5-z*.00045)*(1.-depth));
  sea*=1.-vec3(.37,.61,.48)*band(sun.y,.375,.635)*(1.-dusk)*(1.-storm);
  sea+=storm*flash*vec3(.4,.66,1.)*bell((p.x-strike.x+crosswave*.14)/.106)*(.21+1.45*surface);
  return sea;
}
void main() {
  vec2 p=(gl_FragCoord.xy-vec2(.5,line)*resolution)/resolution.y;
  vec3 color=p.y>=0.?air(p):water(p);
  float noise=texelFetch(grain,ivec2(gl_FragCoord.xy)&255,0).a-.5;
  frag=vec4(color+noise*vec3(.019,.016,.024),1.);
}`
