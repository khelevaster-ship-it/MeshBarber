// How the page draws hair: soft light over the whole mass, and two bands of shine that run across the strands (hair shines
// along its length, not in one round spot), with clean cut-out edges. three.js material; the exported file keeps plain
// standard materials, so any engine reads it.
(function hairShade(root) {
  "use strict";
  function material(T, o) {
    const m = new T.MeshStandardMaterial({ color: o.color, map: o.map || null, vertexColors: true, side: T.DoubleSide, metalness: 0, roughness: 0.95 });
    m.alphaToCoverage = !!o.map; m.extensions = { derivatives: true };
    m.onBeforeCompile = sh => {
      sh.vertexShader = "attribute vec3 hairT;\nvarying vec3 vHairT;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvHairT = normalize((modelViewMatrix * vec4(hairT, 0.0)).xyz);");
      sh.fragmentShader = "varying vec3 vHairT;\n" + sh.fragmentShader
        .replace("#include <alphatest_fragment>", "{ float a = diffuseColor.a; a = clamp((a - 0.45) / max(fwidth(a), 0.02) + 0.5, 0.0, 1.0); if (a < 0.02) discard; diffuseColor.a = a; }")
        // the normals are the hair mass's own: never turned round for a card seen from behind
        .replace("#include <normal_fragment_begin>", "vec3 normal = normalize(vNormal); vec3 geometryNormal = normal;")
        .replace("#include <lights_fragment_end>", `#include <lights_fragment_end>
          #if NUM_DIR_LIGHTS > 0
          { vec3 V0 = normalize(vViewPosition), T0 = normalize(vHairT); float grain = diffuseColor.r / max(diffuse.r * vColor.r, 0.0001) - 0.6;
            for (int i = 0; i < NUM_DIR_LIGHTS; i++) { vec3 L0 = directionalLights[i].direction, H0 = normalize(L0 + V0); float wrap = clamp(dot(normal, L0) * 0.7 + 0.3, 0.0, 1.0);
              vec3 T1 = normalize(T0 + normal * (0.06 + 0.22 * grain)), T2 = normalize(T0 + normal * (-0.18 + 0.3 * grain)); float a1 = dot(T1, H0), a2 = dot(T2, H0);
              float s1 = pow(max(1.0 - a1 * a1, 0.0), 70.0), s2 = pow(max(1.0 - a2 * a2, 0.0), 18.0);
              reflectedLight.directSpecular += directionalLights[i].color * wrap * vColor.r * (s1 * vec3(0.045) + s2 * (diffuse * 0.55 + 0.006)); } }
          #endif`);
    };
    m.customProgramCacheKey = () => "meshbarber-hair"; return m;
  }
  const api = { material };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.MeshBarberShade = api;
})(typeof window !== "undefined" ? window : null);
