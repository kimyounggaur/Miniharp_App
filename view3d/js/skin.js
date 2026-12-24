// 피부 재질과 스튜디오 조명 (three.js r170의 MeshPhysicalMaterial을 고쳐 쓴다). 공용 손 뷰어의 js/skin.js에서 가져왔고,
// 하프 재질도 같은 부드러운 그림자를 쓰도록 softShadow를 따로 뺐다. 두 손을 함께 그리도록 캡슐 자리를 손마다 나눴다
import * as THREE from "../vendor/three.module.min.js";

// 그늘(AO) 계산용 캡슐: [시작, 끝, 시작 반지름, 끝 반지름] (mm). "wrist@x,y,z"는 손목뼈에 붙은 점, "arm@x,y,z"는 팔뚝에 붙은 점(옆, 손끝, 손등 방향).
export const CAPSULES = [
  ["wrist@-13,14,-7", "index-finger-phalanx-proximal", 11, 10.5], ["wrist@-1,12,-6", "middle-finger-phalanx-proximal", 11.5, 10.5], ["wrist@9,12,-7", "ring-finger-phalanx-proximal", 11.5, 10], ["wrist@17,12,-9", "pinky-finger-phalanx-proximal", 11, 9.5],
  ["index-finger-phalanx-proximal", "index-finger-phalanx-intermediate", 9.8, 8.4], ["index-finger-phalanx-intermediate", "index-finger-phalanx-distal", 8.2, 7.2], ["index-finger-phalanx-distal", "index-finger-tip", 7.2, 5.8],
  ["middle-finger-phalanx-proximal", "middle-finger-phalanx-intermediate", 9.8, 8.4], ["middle-finger-phalanx-intermediate", "middle-finger-phalanx-distal", 8.2, 7.4], ["middle-finger-phalanx-distal", "middle-finger-tip", 7.4, 6],
  ["ring-finger-phalanx-proximal", "ring-finger-phalanx-intermediate", 9.4, 8], ["ring-finger-phalanx-intermediate", "ring-finger-phalanx-distal", 8, 7], ["ring-finger-phalanx-distal", "ring-finger-tip", 7, 5.8],
  ["pinky-finger-phalanx-proximal", "pinky-finger-phalanx-intermediate", 8.4, 7], ["pinky-finger-phalanx-intermediate", "pinky-finger-phalanx-distal", 7, 6.3], ["pinky-finger-phalanx-distal", "pinky-finger-tip", 6.3, 5.2],
  ["wrist@-9.6,8.4,-4.6", "thumb-metacarpal", 13, 14.5], ["thumb-metacarpal", "thumb-phalanx-proximal", 14.5, 10.5], ["thumb-phalanx-proximal", "thumb-phalanx-distal", 10.2, 9], ["thumb-phalanx-distal", "thumb-tip", 9, 7],
  ["arm@-1,-92,15", "arm@0,0,3", 26, 20], ["arm@-8,-255,25", "arm@-1,-92,15", 35, 26],
];
const N = CAPSULES.length;

// 두 손이 함께 쓰는 값. 캡슐 자리는 손마다 따로 둔다(capsules)
export const uniforms = {
  uWrap: { value: new THREE.Vector3(0.36, 0.17, 0.11) }, // 빛이 피부 속으로 번지는 정도 (빨강 > 초록 > 파랑)
  uOrt: { value: null }, // R 그늘, G 거칠기
  uMode: { value: 0 }, // 0 피부, 1 점토
  uTone: { value: new THREE.Vector2(0, 0) }, // 멜라닌, 혈색 (더하는 양)
  uFade: { value: new THREE.Vector2(0.185, 0.25) }, // 팔뚝이 흐려지는 구간 (손목에서 미터)
  uClay: { value: new THREE.Color(0.6, 0.555, 0.52) },
};

export const capsules = () => ({ uCapA: { value: Array.from({ length: N }, () => new THREE.Vector4()) }, uCapB: { value: Array.from({ length: N }, () => new THREE.Vector4()) } });

const AO = /* glsl */ `
  attribute float aOwn; uniform vec4 uCapA[${N}]; uniform vec4 uCapB[${N}];
  // 다른 손가락과 손바닥이 가리는 만큼 어두워진다. 자기 자신을 감싼 캡슐(aOwn 비트)은 뺀다.
  float capsuleAO(vec3 p, vec3 n) {
    float a = 1.0; uint own = uint(aOwn + 0.5);
    for (int i = 0; i < ${N}; i++) {
      if (((own >> uint(i)) & 1u) == 1u) continue;
      vec3 A = uCapA[i].xyz, B = uCapB[i].xyz - A; float t = clamp(dot(p - A, B) / dot(B, B), 0.0, 1.0);
      vec3 L = A + B * t - p; float r = mix(uCapA[i].w, uCapB[i].w, t), d = max(length(L), 1e-4), h = max(d / r, 0.75), nl = dot(n, L / d);
      float o = max(nl, 0.0) / (h * h), k = 1.0 - h * h * nl * nl;
      if (k > 0.0) o = max(o, pow(clamp(0.5 * (nl * h + 1.0) / (h * h), 0.0, 1.0), 1.5));
      a *= 1.0 - 0.86 * clamp(o, 0.0, 1.0);
    }
    return a;
  }`;

// 원반 모양으로 16번 찍는 부드러운 그림자. 픽셀마다 돌려서 줄무늬를 없앤다. (BasicShadowMap과 함께 쓴다)
const softShadow = THREE.ShaderChunk.shadowmap_pars_fragment.replace(/shadow = texture2DCompare\( shadowMap, shadowCoord\.xy, shadowCoord\.z \);/g, `{
    float turn = 6.2832 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), sum = 0.0;
    for (int i = 0; i < 16; i++) { float r = sqrt((float(i) + 0.5) / 16.0), t = float(i) * 2.399963 + turn; sum += texture2DCompare(shadowMap, shadowCoord.xy + shadowRadius * r * vec2(cos(t), sin(t)), shadowCoord.z); }
    shadow = sum / 16.0; }`);
export function softShadows(m) { // 하프의 나무, 줄, 쇠붙이
  m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace("#include <shadowmap_pars_fragment>", softShadow); };
  m.customProgramCacheKey = () => "soft-shadow";
  return m;
}

// 피부 산란을 흉내 내는 조명: 색마다 다르게 감기는 확산광, 붉게 번지는 그림자 경계
function skinLight(sh) {
  const chunk = THREE.ShaderChunk;
  const direct = chunk.lights_physical_pars_fragment.replace(/reflectedLight\.directDiffuse \+= irradiance \* BRDF_Lambert\( material\.diffuseColor \);\s*\}/, `
    float nA = dot(geometryNormal, directLight.direction), nB = dot(gSoftN, directLight.direction);
    vec3 nl = vec3(mix(nA, nB, 0.92), mix(nA, nB, 0.55), mix(nA, nB, 0.12)), dw = clamp((nl + uWrap) / (1.0 + uWrap), 0.0, 1.0);
    reflectedLight.directDiffuse += dw * dw * (vec3(1.0) + 0.35 * uWrap) * directLight.color * BRDF_Lambert( material.diffuseColor );
  }`);
  sh.fragmentShader = sh.fragmentShader
    .replace("#include <lights_physical_pars_fragment>", direct)
    .replace("#include <shadowmap_pars_fragment>", softShadow)
    .replace("#include <lights_fragment_begin>", chunk.lights_fragment_begin.replace(/directLight\.color \*= \( directLight\.visible && receiveShadow \) \? (getShadow\([^;]*\)) : 1\.0;/, "directLight.color *= ( directLight.visible && receiveShadow ) ? pow( vec3( $1 ), vec3( 0.55, 0.95, 1.15 ) ) : vec3( 1.0 );"))
    .replace("#include <lights_fragment_maps>", chunk.lights_fragment_maps.replace("iblIrradiance += getIBLIrradiance( geometryNormal );", "vec3 iA = getIBLIrradiance( geometryNormal ), iB = getIBLIrradiance( gSoftN ); iblIrradiance += vec3( iB.r, mix( iA.g, iB.g, 0.5 ), iA.b );"))
    .replace("#include <aomap_fragment>", `#include <aomap_fragment>
      vec3 shade = pow(vec3(clamp(vAo, 0.0, 1.0)), vec3(0.72, 1.0, 1.16)); float gloss = clamp(vAo * vAo * 1.1, 0.0, 1.0);
      reflectedLight.indirectDiffuse *= shade; reflectedLight.directDiffuse *= mix(vec3(1.0), shade, 0.35);
      reflectedLight.indirectSpecular *= gloss; reflectedLight.directSpecular *= mix(1.0, gloss, 0.5);
      clearcoatSpecularIndirect *= gloss; clearcoatSpecularDirect *= mix(1.0, gloss, 0.5);`);
}

// 색과 결 그림은 바꿔 끼울 수 있다. 결 그림의 부호는 GLTFLoader와 같다(접선이 없는 메시는 y를 뒤집는다)
export function skinMaterial(map, normalMap, own) {
  const m = new THREE.MeshPhysicalMaterial({ map, normalMap, normalScale: new THREE.Vector2(1, -1), roughness: 1, metalness: 0, clearcoat: 0.14, clearcoatRoughness: 0.36, transparent: true });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms, own);
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", `#include <common>\n attribute float aAlong; varying float vAo, vAlong; ${AO}`)
      .replace("#include <skinning_vertex>", "#include <skinning_vertex>\n vAo = capsuleAO(transformed, normalize(objectNormal)); vAlong = aAlong;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\n uniform vec3 uWrap, uClay; uniform sampler2D uOrt; uniform float uMode; uniform vec2 uTone, uFade; varying float vAo, vAlong; vec3 gSoftN; vec3 gOrt;")
      .replace("#include <map_fragment>", `gOrt = texture2D(uOrt, vMapUv).rgb;
        diffuseColor.rgb = texture2D(map, vMapUv).rgb * exp(-uTone.x * vec3(0.60, 1.30, 2.00) - uTone.y * vec3(0.35, 1.5, 1.7));
        if (uMode > 0.5) diffuseColor.rgb = uClay;
        diffuseColor.a = 1.0 - smoothstep(uFade.x, uFade.y, vAlong);`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = uMode > 0.5 ? 0.62 : clamp(gOrt.g, 0.2, 1.0);")
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        // 비스듬히 보이는 가장자리에서는 결을 줄인다(흰 점이 튀는 것을 막는다). 눈 반대쪽을 향한 결은 끊김 없이 되돌린다
        vec3 eye = normalize(vViewPosition); normal = normalize(mix(normal, nonPerturbedNormal, 0.75 * (1.0 - smoothstep(0.1, 0.5, dot(nonPerturbedNormal, eye))))); normal = normalize(normal + eye * max(0.0, 0.1 - dot(normal, eye)));
        gSoftN = normalize(mix(nonPerturbedNormal, normal, 0.28));`)
      .replace("#include <clearcoat_normal_fragment_maps>", "clearcoatNormal = normalize(mix(nonPerturbedNormal, normal, 0.6));");
    skinLight(sh);
    sh.fragmentShader = sh.fragmentShader.replace("vec3 shade = pow(vec3(clamp(vAo, 0.0, 1.0))", "float occ = vAo * mix(1.0, gOrt.r, uMode > 0.5 ? 0.0 : 0.8); vec3 shade = pow(vec3(clamp(occ, 0.0, 1.0))");
  };
  m.customProgramCacheKey = () => "shared-skin";
  return m;
}

export function studio(renderer) {
  const s = new THREE.Scene(), pm = new THREE.PMREMGenerator(renderer);
  const panel = (w, h, color, power, at) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide })); m.position.set(...at); m.lookAt(0, 0, 0); s.add(m); };
  s.add(new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xdfe6ec).multiplyScalar(0.36), side: THREE.BackSide })));
  panel(7, 7, 0xfffaf5, 5.4, [-6, 5, 6]); panel(3, 8, 0xe6efff, 2.4, [8, 2, 1]); panel(8, 3, 0xffffff, 1.6, [0, 9, -2]); panel(16, 16, 0x8d8a88, 0.5, [0, -9, 0]);
  const t = pm.fromScene(s, 0.02).texture;
  pm.dispose();
  return t;
}
