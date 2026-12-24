// The picture on HIGH graphics: the 3D scene goes into an HDR target with its depth, and everything that makes it look
// lit is worked out from those two in one half-size pass: contact shadows in corners and under pieces, the polished floor's
// reflections, and the moon's shafts, marched through the moon's own shadow map (so guardians and bars cut into them).
// Then bloom, then one last full-size pass for tone mapping and the grade. Nothing here draws the scene a second time.
import * as THREE from 'three';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }';
const COMMON = `
  uniform sampler2D tDepth; uniform vec2 tanH; uniform float near, far; varying vec2 vUv;
  float dist(vec2 uv){ return near * far / (far - texture2D(tDepth, uv).x * (far - near)); } // metres in front of the eye
`;

export function createPost(renderer, scene, camera, samples = 4) {
  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples });
  target.depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
  const half = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const lit = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
  const shared = { tDepth: { value: target.depthTexture }, tanH: { value: new THREE.Vector2() }, near: { value: 0.05 }, far: { value: 1500 } };
  const quadMat = (uniforms, fragmentShader, defines = {}) => new THREE.ShaderMaterial({ uniforms: { ...uniforms, ...shared }, vertexShader: VS, fragmentShader, defines, depthTest: false, depthWrite: false, toneMapped: false });

  const HALF = `
    #include <packing>
    ${COMMON}
    uniform sampler2D tColor, tMoon; uniform mat4 toWorld, toView, proj, moonMat;
    uniform vec3 moonCol, moonDir; uniform vec2 px; uniform float moonOn, time, polish;
    // always from the middle of a depth pixel: read between two, a flat wall comes out faintly ribbed
    vec3 at(vec2 uv){ uv = (floor(uv / px) + 0.5) * px; float d = dist(uv); return vec3((uv * 2.0 - 1.0) * tanH * d, -d); }
    // Each half-size pixel looks in a slightly different place, and joining averages every 4 x 4 of them. This pattern holds each
    // of 16 values exactly once in ANY 4 x 4, so it averages away completely. (Free noise leaves dots that stay put on the
    // screen while the room moves behind them: turning your head, the floor and the moonlight looked smeared.)
    float order(vec2 p){ p = mod(floor(p), 4.0); vec2 a = mod(p, 2.0), b = floor(p / 2.0); return 4.0 * mod(2.0 * a.x + 3.0 * a.y, 4.0) + mod(2.0 * b.x + 3.0 * b.y, 4.0); }
    float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    void main(){
      float raw = texture2D(tDepth, vUv).x, ord = order(gl_FragCoord.xy), n = (ord + 0.5) / 16.0;
      vec2 uv0 = (floor(vUv / px + 0.001) + 0.5) * px; vec3 P = at(uv0); float D = -P.z;
      vec3 eye = toWorld[3].xyz, W = (toWorld * vec4(P, 1.0)).xyz;
      vec3 add = vec3(0.0); float ao = 1.0;

      // contact shadows: how much nearby surface rises above this one
      if (raw < 1.0 && D < 40.0) {
        vec3 r = at(uv0 + vec2(px.x, 0.0)) - P, l = P - at(uv0 - vec2(px.x, 0.0)), u = at(uv0 + vec2(0.0, px.y)) - P, b = P - at(uv0 - vec2(0.0, px.y));
        vec3 N = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(b.z) ? u : b));
        float R = 0.7, sr = min(0.5 * R / (tanH.y * D), 0.16), sum = 0.0;
        for (int i = 0; i < AO_N; i++) {
          float k = (float(i) + n) / float(AO_N), a = (float(i) * 2.39996) + n * 6.2832;
          vec2 s = uv0 + vec2(cos(a) * tanH.y / tanH.x, sin(a)) * sr * (0.06 + k * 0.94) ;
          vec3 v = at(s) - P; float vv = dot(v, v);
          sum += max(0.0, 1.0 - vv / (R * R)) * max(0.0, dot(v, N) / sqrt(vv + 1e-5) - 0.12);
        }
        ao = 1.0 - min(0.85, sum / float(AO_N) * 2.1) * smoothstep(40.0, 24.0, D);
      }

      #if SSR_N > 0
      // the polished floor: follow the mirrored line of sight through the depth picture until it meets something
      if (raw < 1.0 && abs(W.y) < 0.02 && D < 30.0) {
        vec3 V = normalize(W - eye); vec2 tile = floor(W.xz / 0.6);
        float sm = (mod(ord * 7.0 + 3.0, 16.0) + 0.5) / 16.0 - 0.5; // stone isn't glass: what it mirrors is drawn out toward you
        vec3 dir = normalize(vec3(V.x, -V.y * (1.0 + sm * 0.07), V.z) + vec3(h2(tile) - 0.5 + sm * 0.4, 0.0, h2(tile + 7.0) - 0.5 + sm * 0.4) * 0.012);
        float F = 0.05 + 0.95 * pow(1.0 - max(0.0, -V.y), 5.0), t = 0.0, stepL = 0.07 + D * 0.008, pt = 0.0; bool hit = false; vec2 huv = vUv;
        t = stepL * n;
        for (int i = 0; i < SSR_N; i++) {
          pt = t; t += stepL; stepL *= 1.12;
          vec4 q = toView * vec4(W + dir * t, 1.0); if (q.z > -near) break;
          vec2 uv = q.xy / (-q.z * tanH) * 0.5 + 0.5; if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) break;
          float gap = -q.z - dist(uv);
          if (gap > 0.0 && gap < 0.35 + stepL * 1.6) { hit = true; break; }
        }
        if (hit) {
          for (int i = 0; i < 5; i++) {
            float m = (pt + t) * 0.5; vec4 q = toView * vec4(W + dir * m, 1.0);
            huv = q.xy / (-q.z * tanH) * 0.5 + 0.5;
            if (-q.z - dist(huv) > 0.0) t = m; else pt = m;
          }
          vec2 e = smoothstep(vec2(0.0), vec2(0.12), huv) * smoothstep(vec2(0.0), vec2(0.12, 0.3), 1.0 - huv); // what leaves the picture fades out of the floor gently
          vec2 soft = vec2(0.0, min(0.02, 0.0045 * t / max(1.0, -(toView * vec4(W + dir * t, 1.0)).z) / tanH.y + px.y)); // the gaps between those 16 looks, filled in
          vec3 c = (min(texture2D(tColor, huv).rgb, vec3(4.0)) * 2.0 + min(texture2D(tColor, huv + soft * 0.5).rgb, vec3(4.0)) + min(texture2D(tColor, huv - soft * 0.5).rgb, vec3(4.0))) * 0.25;
          add += c * F * e.x * e.y * polish / (1.0 + t * 0.2) * smoothstep(30.0, 18.0, D);
        }
      }
      #endif

      // the moon's shafts: walk the line of sight, adding a little light wherever the moon reaches the air
      if (moonOn > 0.0) {
        vec3 ray = W - eye; float L = length(ray), end = min(L, 34.0), st = end / float(MOON_N), s = 0.0; ray /= L;
        // Lit if any of three places a hand's width around is lit: that leaves out the skylights' thin bars. Seen edge on, their
        // shadows hung in the air as brown streaks that slid across walls and floor when you turned.
        vec2 w = 0.24 * vec2(length(vec3(moonMat[0].x, moonMat[1].x, moonMat[2].x)), length(vec3(moonMat[0].y, moonMat[1].y, moonMat[2].y)));
        for (int i = 0; i < MOON_N; i++) {
          vec3 p = eye + ray * (float(i) + n) * st;
          if (p.y > (dot(p.xz, p.xz) < 104.0 ? 13.0 : 5.5)) break;
          vec3 c = (moonMat * vec4(p, 1.0)).xyz;
          if (c.x < 0.0 || c.x > 1.0 || c.y < 0.0 || c.y > 1.0) continue;
          float top = max(max(unpackRGBAToDepth(texture2D(tMoon, c.xy - vec2(0.0, w.y))), unpackRGBAToDepth(texture2D(tMoon, c.xy + vec2(w.x, w.y * 0.5)))), unpackRGBAToDepth(texture2D(tMoon, c.xy + vec2(-w.x, w.y * 0.5))));
          float open = step(c.z - 0.0012, top);
          float dust = 0.75 + 0.25 * sin(p.x * 2.1 + time * 0.21 + sin(p.y * 1.7 - time * 0.13) * 1.6) * sin(p.z * 1.9 - time * 0.17 + p.y);
          s += open * dust;
        }
        float g = 0.55 + 0.9 * pow(max(0.0, dot(ray, moonDir)), 4.0); // brighter looking up toward the moon
        add += moonCol * (1.0 - exp(-s * st * 0.05)) * g;
      }
      gl_FragColor = vec4(add, ao);
    }`;
  const halfU = { tColor: { value: target.texture }, tMoon: { value: null }, toWorld: { value: camera.matrixWorld }, toView: { value: camera.matrixWorldInverse }, proj: { value: camera.projectionMatrix }, moonMat: { value: new THREE.Matrix4() },
    moonCol: { value: new THREE.Color('#7f9be0') }, moonDir: { value: new THREE.Vector3(0, 1, 0) }, px: { value: new THREE.Vector2() }, moonOn: { value: 0 }, time: { value: 0 }, polish: { value: 0.85 } };
  const LEVELS = { 1: { AO_N: 7, SSR_N: 0, MOON_N: 10 }, 2: { AO_N: 12, SSR_N: 30, MOON_N: 22 } };
  const halfMats = { 1: quadMat(halfU, HALF, LEVELS[1]), 2: quadMat(halfU, HALF, LEVELS[2]) };

  // back to full size: average the half-size answers of the same surface only, so nothing bleeds over an edge
  const joinMat = quadMat({ tColor: { value: target.texture }, tHalf: { value: half.texture }, hpx: { value: new THREE.Vector2() } }, `
    ${COMMON}
    uniform sampler2D tColor, tHalf; uniform vec2 hpx;
    void main(){
      vec3 c = texture2D(tColor, vUv).rgb; float d = dist(vUv), w = 1e-4; vec4 s = vec4(0.0, 0.0, 0.0, 1.0) * w;
      for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) {
        vec2 uv = vUv + (vec2(float(x), float(y)) - 1.5) * hpx;
        float k = exp(-abs(dist(uv) - d) / (0.03 + d * 0.012)) + 1e-4;
        s += texture2D(tHalf, uv) * k; w += k;
      }
      s /= w;
      float glow = smoothstep(0.5, 1.6, max(c.r, max(c.g, c.b))); // light sources don't darken in corners
      gl_FragColor = vec4(c * mix(s.a, 1.0, glow) + s.rgb, 1.0);
    }`);

  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.5, 0.55, 0.9);
  // tone mapping and the grade in one go: crushed teal shadows, warm firelight, a dark vignette, film grain,
  // and when you're hurt the colour drains out and the edges close in (the CoD "red screen" without the red paint)
  const grade = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: { tDiffuse: { value: null }, time: { value: 0 }, hurt: { value: 0 } }, vertexShader: VS,
    fragmentShader: `
    uniform sampler2D tDiffuse; uniform float time, hurt; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)) + time * 37.0) * 43758.5453); }
    void main(){
      vec2 d = vUv - 0.5;
      float ca = 0.0015 * dot(d, d) * 3.0 + hurt * 0.004; // only toward the edges: the middle stays sharp
      vec3 c = vec3(texture2D(tDiffuse, vUv + d * ca).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - d * ca).b);
      #ifdef TONE_MAPPING
        c = toneMapping(c);
      #endif
      c = linearToOutputTexel(vec4(c, 1.0)).rgb;
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      c = mix(c, c * vec3(0.86, 0.98, 1.08), (1.0 - smoothstep(0.0, 0.35, l)) * 0.7); // cool shadows
      c = mix(c, c * vec3(1.08, 1.0, 0.88), smoothstep(0.45, 1.0, l) * 0.6);        // warm lights
      c = (c - 0.5) * 1.05 + 0.505;                                                  // a touch of contrast
      c = mix(c, vec3(l) * vec3(1.05, 0.95, 0.9), hurt * 0.65);                     // hurt: the colour drains
      float v = smoothstep(0.85 - hurt * 0.25, 0.25 - hurt * 0.1, length(d * vec2(1.15, 1.0)));
      c *= mix(0.62, 1.0, v);
      c += (h(vUv * 913.0) - 0.5) * 0.022;                                          // grain (and no banding in the dark)
      gl_FragColor = vec4(max(c, 0.0), 1.0);
    }`,
  });
  const quad = new FullScreenQuad();
  const pass = (mat, to) => { quad.material = mat; renderer.setRenderTarget(to); quad.render(renderer); };
  const moonPos = new THREE.Vector3(), moonAt = new THREE.Vector3();

  let primed = false;
  const post = {
    target, bloom, grade, level: 2, moon: null, halfU,
    setSize(w, h) {
      w = Math.max(2, Math.floor(w)); h = Math.max(2, Math.floor(h));
      if (target.width === w && target.height === h) return;
      const hw = Math.ceil(w / 2), hh = Math.ceil(h / 2);
      target.setSize(w, h); lit.setSize(w, h); half.setSize(hw, hh); bloom.setSize(w, h);
      halfU.px.value.set(1 / w, 1 / h); joinMat.uniforms.hpx.value.set(1 / hw, 1 / hh);
    },
    render() {
      renderer.setRenderTarget(target); renderer.clear(); renderer.render(scene, camera);
      let out = target;
      if (post.level > 0) {
        const e = camera.projectionMatrix.elements;
        shared.tanH.value.set(1 / e[0], 1 / e[5]); shared.near.value = camera.near; shared.far.value = camera.far;
        const m = post.moon, map = m?.castShadow && m.shadow.map?.texture;
        halfU.moonOn.value = map ? 1 : 0;
        if (map) { halfU.tMoon.value = map; halfU.moonMat.value.copy(m.shadow.matrix); halfU.moonDir.value.copy(moonPos.setFromMatrixPosition(m.matrixWorld)).sub(moonAt.setFromMatrixPosition(m.target.matrixWorld)).normalize(); }
        halfU.time.value = grade.uniforms.time.value % 1000;
        if (!primed) { primed = true; for (const m of Object.values(halfMats)) pass(m, half); } // every level drawn once at the start, so stepping down on a slow computer costs nothing
        pass(halfMats[post.level], half); pass(joinMat, lit); out = lit;
      }
      bloom.render(renderer, null, out, 0, false);
      grade.uniforms.tDiffuse.value = out.texture;
      pass(grade, null);
    },
  };
  return post;
}

// What shiny things mirror when nothing nearer is worked out for them: a dim gallery, warm lamp panels in the ceiling and
// a strip of cold sky. It gives the glass, brass, obsidian and glazed clay something to shine with.
export function museumEnv(renderer) {
  const s = new THREE.Scene(), box = (w, h, d, x, y, z, c, k = 1) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); s.add(m); };
  box(16, 6, 16, 0, 1.5, 0, '#1a1c24', 0.55); box(15.9, 0.1, 15.9, 0, -1.4, 0, '#14100c', 0.5);
  for (const [x, z] of [[-4, -3], [4, -4], [-3, 5], [5, 3], [0, -6]]) box(0.9, 0.1, 0.9, x, 4.3, z, '#ffd9a4', 14);
  box(8, 0.1, 1.6, 0, 4.35, 0.5, '#7f9be0', 3);
  for (const [x, z, w, d] of [[-7.9, 0, 0.1, 5], [7.9, -2, 0.1, 4], [1, 7.9, 5, 0.1]]) box(w, 1.3, d, x, 1.4, z, '#ffe2b4', 1.6); // lit cases along the walls
  const g = new THREE.PMREMGenerator(renderer), t = g.fromScene(s, 0.02).texture; g.dispose();
  s.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  return t;
}
