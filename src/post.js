import * as T from 'three';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js';

// Final film look, applied after tone mapping: lens aberration at the edges,
// warm highlights / teal shadows, gentle contrast, vignette and fine grain.
const GradeShader = {
 uniforms: {
  tDiffuse: {value: null},
  time: {value: 0},
  vignette: {value: .38},
  grain: {value: .028},
  aberration: {value: .0035},
  saturation: {value: 1.12},
  contrast: {value: 1.06},
  shadowTint: {value: new T.Color(.93, .99, 1.03)},
  highlightTint: {value: new T.Color(1.05, 1.0, .92)},
  flash: {value: 0},
  flashColor: {value: new T.Color('#fff6d8')}
 },
 vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
 fragmentShader: `uniform sampler2D tDiffuse;uniform float time,vignette,grain,aberration,saturation,contrast,flash;
  uniform vec3 shadowTint,highlightTint,flashColor;varying vec2 vUv;
  void main(){
   vec2 c=vUv-.5;float r=dot(c,c);
   vec2 off=c*aberration*(.4+r*4.);
   vec3 col=vec3(texture2D(tDiffuse,vUv+off).r,texture2D(tDiffuse,vUv).g,texture2D(tDiffuse,vUv-off).b);
   float l=dot(col,vec3(.2126,.7152,.0722));
   col=mix(vec3(l),col,saturation);
   col=clamp((col-.5)*contrast+.5,0.,1.);
   col*=mix(shadowTint,highlightTint,smoothstep(.15,.85,l));
   col*=1.-vignette*smoothstep(.12,.62,r*1.7);
   float n=fract(sin(dot(floor(gl_FragCoord.xy)+fract(time*7.31)*91.,vec2(12.9898,78.233)))*43758.5453);
   col+=(n-.5)*grain;
   col=mix(col,flashColor,flash);
   gl_FragColor=vec4(clamp(col,0.,1.),1.);
  }`
};

// Guards the HDR buffer: a single NaN/Inf pixel (tiny normals, stacked
// additive sprites) would otherwise be smeared over the whole frame by bloom.
const SanitizeShader = {
 uniforms: {tDiffuse: {value: null}},
 vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
 fragmentShader: `uniform sampler2D tDiffuse;varying vec2 vUv;
  void main(){vec4 c=texture2D(tDiffuse,vUv);
   if(!(c.r==c.r)||!(c.g==c.g)||!(c.b==c.b))c.rgb=vec3(0.);
   gl_FragColor=vec4(clamp(c.rgb,0.,48.),1.);}`
};

export function makePost(renderer, scene, camera) {
 const size = renderer.getDrawingBufferSize(new T.Vector2());
 const target = new T.WebGLRenderTarget(size.x, size.y, {type: T.HalfFloatType, samples: 4});
 const composer = new EffectComposer(renderer, target);
 const bloom = new UnrealBloomPass(new T.Vector2(size.x / 2, size.y / 2), .42, .62, .86);
 const grade = new ShaderPass(GradeShader);
 composer.addPass(new RenderPass(scene, camera));
 composer.addPass(new ShaderPass(SanitizeShader));
 composer.addPass(bloom);
 composer.addPass(new OutputPass());
 composer.addPass(grade);
 let enabled = true;
 return {
  bloom,
  grade: grade.uniforms,
  setQuality(quality) {
   enabled = quality !== 'fast';
   bloom.enabled = true;
   bloom.strength = quality === 'high' ? .5 : .42;
   grade.uniforms.aberration.value = quality === 'high' ? .0035 : .0022;
  },
  setSize(width, height, pixelRatio) {
   composer.setPixelRatio(pixelRatio);
   composer.setSize(width, height);
  },
  render(dt) {
   if (!enabled) { renderer.render(scene, camera); return; }
   grade.uniforms.time.value += dt;
   grade.uniforms.flash.value = Math.max(0, grade.uniforms.flash.value - dt * 3.5);
   composer.render(dt);
  }
 };
}
