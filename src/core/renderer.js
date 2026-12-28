// Rendu HDR : scene -> lueur (bloom) -> rayons de soleil, etalonnage, lunette, thermique.
import * as THREE from 'three';
const VS = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
const mat = (fs, u) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false });
export const QUALITY = {
  low: { ao: 0, px: 1, samples: 0, shadow: 1024, lambert: true, oct: 3, density: .5 },
  medium: { ao: 8, px: 1.4, samples: 2, shadow: 2048, lambert: false, oct: 4, density: .8 },
  high: { ao: 14, px: 2, samples: 4, shadow: 4096, lambert: false, oct: 5, density: 1 }
};
export class Renderer {
  constructor(canvas) {
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.NoToneMapping; r.outputColorSpace = THREE.LinearSRGBColorSpace;
    r.shadowMap.autoUpdate = false; r.info.autoReset = false;
    this.hdr = r.extensions.has('EXT_color_buffer_float') || r.extensions.has('EXT_color_buffer_half_float');
    this.scale = 1; this.q = QUALITY.medium; this.frame = 0;
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.fsq = new THREE.Scene(); this.fsq.add(this.quad);
    this.down = mat(`varying vec2 vUv; uniform sampler2D t; uniform vec2 px; uniform float th; 
      void main(){ vec3 c=texture2D(t,vUv+px*vec2(-1,-1)).rgb+texture2D(t,vUv+px*vec2(1,-1)).rgb+texture2D(t,vUv+px*vec2(-1,1)).rgb+texture2D(t,vUv+px*vec2(1,1)).rgb; c=min(c*.25,vec3(24.));
      if(th>0.){ float l=max(c.r,max(c.g,c.b)); c*=smoothstep(th,th*2.2,l); } gl_FragColor=vec4(c,1.); }`, { t: { value: null }, px: { value: new THREE.Vector2() }, th: { value: 0 } });
    this.up = mat(`varying vec2 vUv; uniform sampler2D t; uniform vec2 px; uniform float k;
      void main(){ vec3 c=texture2D(t,vUv).rgb*4.; c+=(texture2D(t,vUv+px*vec2(-1,0)).rgb+texture2D(t,vUv+px*vec2(1,0)).rgb+texture2D(t,vUv+px*vec2(0,-1)).rgb+texture2D(t,vUv+px*vec2(0,1)).rgb)*2.;
      c+=texture2D(t,vUv+px*vec2(-1,-1)).rgb+texture2D(t,vUv+px*vec2(1,-1)).rgb+texture2D(t,vUv+px*vec2(-1,1)).rgb+texture2D(t,vUv+px*vec2(1,1)).rgb; gl_FragColor=vec4(c/16.*k,1.); }`, { t: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 1 } });
    this.up.blending = THREE.CustomBlending; this.up.blendSrc = THREE.OneFactor; this.up.blendDst = THREE.OneFactor; this.up.transparent = true;
    this.comp = mat(`varying vec2 vUv; uniform sampler2D t,b; uniform float time,exposure,sat,contrast,vig,grain,bloom,aspect,scope,thermal,hurt,rays,fade,flash,focus; uniform vec3 tint,lift; uniform vec2 sun; uniform vec3 rayc;
      vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
      float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
      vec3 heat(float l){ return mix(mix(vec3(.02,.03,.09),vec3(.12,.2,.38),smoothstep(0.,.35,l)),mix(vec3(1.,.45,.1),vec3(1.,.97,.85),smoothstep(.8,1.6,l)),smoothstep(.45,.85,l)); }
      void main(){
        vec2 uv=vUv, p=(vUv-.5)*vec2(aspect,1.); float d=length(p); float mask=1.;
        if(scope>.5){ float r=d/.47; mask=1.-smoothstep(.985,1.,r); uv=.5+(uv-.5)*(1.-.035*pow(min(r,1.),5.)); }
        vec3 c; 
        if(scope>.5){ float ca=.0009*smoothstep(.25,.47,d); vec2 o=normalize(p+1e-5)*ca; c=vec3(texture2D(t,uv+o).r,texture2D(t,uv).g,texture2D(t,uv-o).b); } else c=texture2D(t,uv).rgb;
        vec3 bl=texture2D(b,uv).rgb;
        if(focus>0.){ c=mix(c,bl*1.6,0.); }
        c+=bl*bloom;
        if(rays>0.){ vec2 q=uv,s=(sun-uv)/14.; vec3 a=vec3(0.); float w=1.; for(int i=0;i<14;i++){ q+=s; a+=texture2D(b,clamp(q,0.,1.)).rgb*w; w*=.9; } c+=a*rays*rayc*.035; }
        if(thermal>.5){ float l=dot(c,vec3(.3,.5,.2)); l=l>4.?1.2+(l-4.)*.06:(1.-exp(-l*exposure*4.5))*.5; c=heat(l)+ (h(floor(vUv*vec2(aspect,1.)*420.)+time)-.5)*.05; }
        else { c*=exposure*tint; c=aces(c); c=pow(c,vec3(1./2.2)); c=c+lift*(1.-c); float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,sat); c=mix(c,c*c*(3.-2.*c),contrast); }
        c*=1.-vig*smoothstep(.35,1.05,scope>.5?d*1.75:d);
        c=mix(c,vec3(.45,.02,.0),hurt*smoothstep(.2,.95,d));
        c+=(h(vUv*913.+fract(time)*7.)-.5)*grain;
        if(scope>.5){ float r=d/.47; float ring=smoothstep(1.,1.008,r)*(1.-smoothstep(1.03,1.05,r)); vec3 tube=vec3(.012)+ring*.09*(.5+.5*sin(atan(p.y,p.x)-1.)); c=mix(tube,c*(1.-.6*smoothstep(.84,1.,r)),mask); }
        c=mix(c,vec3(1.),flash); gl_FragColor=vec4(c*fade,1.); }`, {
      t: { value: null }, b: { value: null }, time: { value: 0 }, exposure: { value: 1 }, sat: { value: 1.08 }, contrast: { value: .25 }, vig: { value: .24 }, grain: { value: .014 }, bloom: { value: .5 }, aspect: { value: 1 }, scope: { value: 0 }, thermal: { value: 0 }, hurt: { value: 0 }, rays: { value: 0 }, fade: { value: 1 }, flash: { value: 0 }, focus: { value: 0 },
      tint: { value: new THREE.Vector3(1, 1, 1) }, lift: { value: new THREE.Vector3(0, 0, 0) }, sun: { value: new THREE.Vector2() }, rayc: { value: new THREE.Vector3(1, .8, .5) }
    });
    // occlusion ambiante : ombres de contact, calculees a mi-definition depuis la profondeur
    this.ao = {}; const ao = n => this.ao[n] ||= mat(`varying vec2 vUv; uniform highp sampler2D t; uniform mat4 P,I; uniform vec2 px; uniform float R;
      vec3 vp(vec2 u){ vec4 q=I*vec4(vec3(u,texture2D(t,u).r)*2.-1.,1.); return q.xyz/q.w; }
      void main(){ float d=texture2D(t,vUv).r; if(d>.99999){ gl_FragColor=vec4(1.); return; } vec3 p=vp(vUv); vec3 a=vp(vUv+vec2(px.x,0.))-p,b=p-vp(vUv-vec2(px.x,0.)),c=vp(vUv+vec2(0.,px.y))-p,e=p-vp(vUv-vec2(0.,px.y));
        vec3 n=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(e.z)?c:e)); float dist=-p.z, rw=R*clamp(dist/60.,1.,3.); float rs=clamp(rw*P[1][1]*.5/dist,.004,.09); float f=52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))); float ang=fract(f)*6.283, o=0.;
        for(int i=0;i<${n};i++){ float k=(float(i)+.5)/${n}.; ang+=2.4; vec2 u=vUv+vec2(cos(ang)*P[0][0]/P[1][1],sin(ang))*rs*sqrt(k); vec3 v=vp(u)-p; float l=dot(v,v); o+=max(0.,dot(v,n)/sqrt(l+1e-6)-.12)*smoothstep(rw*rw*2.2,0.,l); }
        float s=1.-clamp(o/${n}.*2.3,0.,.82); gl_FragColor=vec4(vec3(mix(s,1.,smoothstep(350.,900.,dist))),1.); }`, { t: { value: null }, P: { value: new THREE.Matrix4() }, I: { value: new THREE.Matrix4() }, px: { value: new THREE.Vector2() }, R: { value: .9 } }); this.aoMat = ao;
    this.aoMul = mat(`varying vec2 vUv; uniform sampler2D t; uniform vec2 px; void main(){ float a=texture2D(t,vUv).r*.2; a+=(texture2D(t,vUv+px*vec2(1.2,.4)).r+texture2D(t,vUv+px*vec2(-1.2,-.4)).r+texture2D(t,vUv+px*vec2(-.4,1.2)).r+texture2D(t,vUv+px*vec2(.4,-1.2)).r)*.2; gl_FragColor=vec4(vec3(a),1.); }`, { t: { value: null }, px: { value: new THREE.Vector2() } });
    this.aoMul.transparent = true; this.aoMul.blending = THREE.CustomBlending; this.aoMul.blendSrc = THREE.ZeroFactor; this.aoMul.blendDst = THREE.SrcColorFactor;
    this.u = this.comp.uniforms; this.mips = []; this.shadowEvery = 2;
  }
  setQuality(name) { this.q = QUALITY[name] || QUALITY.medium; this.scale = 1; this.resize(); }
  resize() {
    const w = innerWidth, h = innerHeight; if (!w || !h) return; this.w = w; this.h = h;
    // plafonne la definition interne : les ecrans QHD n'apportent rien de visible ici
    const pr = Math.min(devicePixelRatio || 1, this.q.px, 1440 / Math.min(w, h)); this.pr = pr; this.r.setPixelRatio(pr); this.r.setSize(w, h, false);
    const W = Math.max(2, Math.round(w * pr * this.scale)), H = Math.max(2, Math.round(h * pr * this.scale)); this.W = W; this.H = H;
    this.rt?.dispose(); this.mips.forEach(m => m.dispose());
    const type = this.hdr ? THREE.HalfFloatType : THREE.UnsignedByteType;
    this.rt = new THREE.WebGLRenderTarget(W, H, { type, samples: this.q.samples }); this.aoRT?.dispose(); this.aoRT = null; if (this.q.ao) { this.rt.depthTexture = new THREE.DepthTexture(W, H, THREE.UnsignedIntType); this.aoRT = new THREE.WebGLRenderTarget(W >> 1, H >> 1, { depthBuffer: false }); }
    this.mips = []; let a = W >> 1, b = H >> 1; for (let i = 0; i < 5 && b > 8; i++) { this.mips.push(new THREE.WebGLRenderTarget(a, b, { type, depthBuffer: false })); a >>= 1; b >>= 1; }
    this.u.aspect.value = w / h;
  }
  pass(m, target, clear = true) { this.quad.material = m; this.r.setRenderTarget(target); const ac = this.r.autoClear; this.r.autoClear = clear; this.r.render(this.fsq, this.cam); this.r.autoClear = ac; }
  render(scene, camera, overlay) {
    const r = this.r; r.info.reset(); this.frame++;
    if (this.frame % this.shadowEvery === 0 || this.forceShadow) { r.shadowMap.needsUpdate = true; this.forceShadow = false; }
    const rt = this.rt, sc = this.u.scope.value > .5; rt.scissorTest = sc;
    if (sc) { const s = Math.min(rt.width, Math.ceil(rt.height * .98)); rt.scissor.set((rt.width - s) >> 1, 0, s, rt.height); }
    r.setRenderTarget(rt); r.autoClear = true; r.render(scene, camera);
    if (this.aoRT && this.u.thermal.value < .5) { const m = this.aoMat(this.q.ao), u = m.uniforms; u.t.value = rt.depthTexture; u.P.value.copy(camera.projectionMatrix); u.I.value.copy(camera.projectionMatrixInverse); u.px.value.set(1 / rt.width, 1 / rt.height); this.pass(m, this.aoRT); this.aoMul.uniforms.t.value = this.aoRT.texture; this.aoMul.uniforms.px.value.set(1 / this.aoRT.width, 1 / this.aoRT.height); this.pass(this.aoMul, rt, false); }
    if (overlay) { r.autoClear = false; r.clearDepth(); r.render(overlay.scene, overlay.camera); r.autoClear = true; }
    let src = rt; this.mips.forEach((m, i) => { this.down.uniforms.t.value = src.texture; this.down.uniforms.px.value.set(.5 / src.width * 1.5, .5 / src.height * 1.5); this.down.uniforms.th.value = i ? 0 : (this.hdr ? 1.05 : .8); this.pass(this.down, m); src = m; });
    for (let i = this.mips.length - 1; i > 0; i--) { this.up.uniforms.t.value = this.mips[i].texture; this.up.uniforms.px.value.set(1 / this.mips[i].width, 1 / this.mips[i].height); this.up.uniforms.k.value = .85; this.pass(this.up, this.mips[i - 1], false); }
    this.u.t.value = rt.texture; this.u.b.value = this.mips[0].texture; this.pass(this.comp, null);
  }
  // Resolution dynamique : vise ~50 i/s et plus sur l'appareil
  adapt(ms) {
    this.acc = (this.acc || 0) + ms; this.cnt = (this.cnt || 0) + 1; if (this.cnt < 70) return; const avg = this.acc / this.cnt; this.acc = this.cnt = 0;
    let s = this.scale; if (avg > 23) s -= .12; else if (avg < 17.6 && s < 1) s += .06; s = Math.max(.5, Math.min(1, s));
    if (Math.abs(s - this.scale) > .01) { if (s > this.scale && this.lastDrop && performance.now() - this.lastDrop < 20000) return; if (s < this.scale) this.lastDrop = performance.now(); this.scale = s; this.resize(); }
  }
}
