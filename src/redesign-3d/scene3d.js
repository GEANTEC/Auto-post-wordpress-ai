import * as THREE from 'three';

const PARTICLE_COUNT = 18000;

/**
 * Builds a sculpted 3D letter "S" shape (Sirus Company)
 */
function createSShape() {
  const shape = new THREE.Shape();
  // Top-right serif tip -> top arc -> center spine -> bottom arc -> bottom-left tip
  shape.moveTo(1.25, 1.32);
  shape.bezierCurveTo(1.1, 1.85, 0.35, 2.02, -0.25, 1.98);
  shape.bezierCurveTo(-1.12, 1.92, -1.55, 1.38, -1.52, 0.82);
  shape.bezierCurveTo(-1.48, 0.22, -0.92, -0.02, -0.05, -0.22);
  shape.bezierCurveTo(0.62, -0.38, 0.85, -0.52, 0.84, -0.82);
  shape.bezierCurveTo(0.82, -1.16, 0.42, -1.32, -0.1, -1.32);
  shape.bezierCurveTo(-0.62, -1.32, -0.92, -1.08, -1.05, -0.78);
  shape.lineTo(-1.62, -1.05);
  shape.bezierCurveTo(-1.42, -1.68, -0.75, -2.02, -0.05, -2.0);
  shape.bezierCurveTo(0.95, -1.98, 1.58, -1.48, 1.56, -0.78);
  shape.bezierCurveTo(1.54, -0.12, 0.92, 0.16, 0.08, 0.36);
  shape.bezierCurveTo(-0.56, 0.52, -0.82, 0.65, -0.8, 0.92);
  shape.bezierCurveTo(-0.78, 1.22, -0.45, 1.36, 0.02, 1.36);
  shape.bezierCurveTo(0.45, 1.36, 0.72, 1.18, 0.82, 0.95);
  shape.closePath();
  return shape;
}

/**
 * Builds an extruded mesh and samples uniform surface points + normals
 */
function sampleSurfacePoints(geometry, count) {
  const nonIndexed = geometry.index ? geometry.toNonIndexed() : geometry;
  const posAttr = nonIndexed.getAttribute('position');
  const normAttr = nonIndexed.getAttribute('normal');
  const triCount = posAttr.count / 3;

  // Compute cumulative triangle areas for uniform sampling
  const areas = new Float32Array(triCount);
  let totalArea = 0;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();

  for (let i = 0; i < triCount; i++) {
    a.fromBufferAttribute(posAttr, i * 3);
    b.fromBufferAttribute(posAttr, i * 3 + 1);
    c.fromBufferAttribute(posAttr, i * 3 + 2);
    ab.subVectors(b, a);
    ac.subVectors(c, a);
    totalArea += ab.cross(ac).length() * 0.5;
    areas[i] = totalArea;
  }

  const positions = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  const nA = new THREE.Vector3();
  const nB = new THREE.Vector3();
  const nC = new THREE.Vector3();
  const pOut = new THREE.Vector3();
  const nOut = new THREE.Vector3();

  for (let i = 0; i < count; i++) {
    const r = Math.random() * totalArea;
    let lo = 0;
    let hi = triCount - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (areas[mid] < r) lo = mid + 1;
      else hi = mid;
    }

    const triIdx = lo * 3;
    a.fromBufferAttribute(posAttr, triIdx);
    b.fromBufferAttribute(posAttr, triIdx + 1);
    c.fromBufferAttribute(posAttr, triIdx + 2);

    nA.fromBufferAttribute(normAttr, triIdx);
    nB.fromBufferAttribute(normAttr, triIdx + 1);
    nC.fromBufferAttribute(normAttr, triIdx + 2);

    let r1 = Math.random();
    let r2 = Math.random();
    if (r1 + r2 > 1) {
      r1 = 1 - r1;
      r2 = 1 - r2;
    }
    const r0 = 1 - r1 - r2;

    pOut.set(0, 0, 0)
      .addScaledVector(a, r0)
      .addScaledVector(b, r1)
      .addScaledVector(c, r2);

    nOut.set(0, 0, 0)
      .addScaledVector(nA, r0)
      .addScaledVector(nB, r1)
      .addScaledVector(nC, r2)
      .normalize();

    // Add slight organic coral/fur micro-displacement along normal
    const furOffset = (Math.random() - 0.35) * 0.085;
    pOut.addScaledVector(nOut, furOffset);

    positions[i * 3] = pOut.x;
    positions[i * 3 + 1] = pOut.y;
    positions[i * 3 + 2] = pOut.z;

    normals[i * 3] = nOut.x;
    normals[i * 3 + 1] = nOut.y;
    normals[i * 3 + 2] = nOut.z;
  }

  return { positions, normals };
}

/**
 * Generates alternative 3D target positions for mode morphing (0: D, 1: TorusKnot Coral, 2: Neural Sphere)
 */
function generateMorphTargets(count) {
  const knotGeo = new THREE.TorusKnotGeometry(1.15, 0.36, 180, 28, 2, 3);
  const knotData = sampleSurfacePoints(knotGeo, count);
  knotGeo.dispose();

  const spherePositions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const phi = Math.acos(1 - 2 * (i + 0.5) / count);
    const theta = Math.PI * (1 + Math.sqrt(5)) * i;
    const radius = 1.65 + Math.sin(phi * 6.0) * 0.18 + Math.cos(theta * 5.0) * 0.14;
    spherePositions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
    spherePositions[i * 3 + 1] = radius * Math.cos(phi);
    spherePositions[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);
  }

  return {
    knot: knotData.positions,
    sphere: spherePositions
  };
}

export function initScene3D(canvas) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance'
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x090616, 0.065);

  const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 100);
  camera.position.set(0, 0.35, 7.6);

  // Sculpted 3D "S" core geometry (subtle dark plum core inside the particle cloud)
  const sShape = createSShape();
  const sGeo = new THREE.ExtrudeGeometry(sShape, {
    depth: 0.72,
    bevelEnabled: true,
    bevelThickness: 0.18,
    bevelSize: 0.14,
    bevelSegments: 8,
    curveSegments: 42
  });
  sGeo.center();

  const dCoreMat = new THREE.MeshStandardMaterial({
    color: 0x261C46,
    roughness: 0.45,
    metalness: 0.35,
    emissive: 0x160B30,
    emissiveIntensity: 0.6
  });
  const dCoreMesh = new THREE.Mesh(sGeo, dCoreMat);

  // Sample 18k micro-particles on the 3D "S"
  const dSampled = sampleSurfacePoints(sGeo, PARTICLE_COUNT);
  const morphs = generateMorphTargets(PARTICLE_COUNT);

  const particleGeo = new THREE.BufferGeometry();
  particleGeo.setAttribute('position', new THREE.BufferAttribute(dSampled.positions, 3));
  particleGeo.setAttribute('aNormal', new THREE.BufferAttribute(dSampled.normals, 3));
  particleGeo.setAttribute('aTarget1', new THREE.BufferAttribute(morphs.knot, 3));
  particleGeo.setAttribute('aTarget2', new THREE.BufferAttribute(morphs.sphere, 3));

  const randomSeeds = new Float32Array(PARTICLE_COUNT);
  for (let i = 0; i < PARTICLE_COUNT; i++) randomSeeds[i] = Math.random();
  particleGeo.setAttribute('aSeed', new THREE.BufferAttribute(randomSeeds, 1));

  const uniforms = {
    uTime: { value: 0 },
    uMouse: { value: new THREE.Vector3(99, 99, 0) },
    uShockwave: { value: 0 },
    uMorph: { value: 0 },
    uScroll: { value: 0 },
    uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) }
  };

  const particleMat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec3 aNormal;
      attribute vec3 aTarget1;
      attribute vec3 aTarget2;
      attribute float aSeed;

      uniform float uTime;
      uniform vec3 uMouse;
      uniform float uShockwave;
      uniform float uMorph;
      uniform float uPixelRatio;

      varying float vMix;
      varying float vAlpha;

      void main() {
        // Smoothly morph between Mode 0 (D), Mode 1 (TorusKnot), Mode 2 (Neural Sphere)
        vec3 pos = position;
        if (uMorph <= 1.0) {
          pos = mix(position, aTarget1, uMorph);
        } else {
          pos = mix(aTarget1, aTarget2, uMorph - 1.0);
        }

        // Organic dual-state cyan / violet boundary wave
        float wave = sin(pos.x * 1.45 + pos.y * 1.1 - uTime * 1.15) * 0.5 + 0.5;
        vMix = smoothstep(0.32, 0.72, wave);

        // Micro-particle peel / coral breathing
        float peel = sin(uTime * 1.8 + aSeed * 12.0 + pos.y * 2.5) * 0.045;
        pos += aNormal * peel;

        // Cursor repulsion / swirl force-field
        vec4 worldPos = modelMatrix * vec4(pos, 1.0);
        float distToMouse = distance(worldPos.xy, uMouse.xy);
        float force = smoothstep(1.65, 0.0, distToMouse);
        vec2 dir = normalize(worldPos.xy - uMouse.xy + vec2(0.0001));
        pos.xy += dir * force * (0.72 + aSeed * 0.55);
        pos.z += force * (0.65 * sin(aSeed * 6.28 + uTime * 4.0));

        // Click shockwave burst
        pos += normalize(pos + vec3(0.001)) * uShockwave * (0.4 + aSeed * 0.9);

        vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
        gl_Position = projectionMatrix * mvPosition;

        float baseSize = mix(10.0, 22.0, aSeed);
        gl_PointSize = (baseSize * uPixelRatio) * (1.0 / -mvPosition.z) * (1.0 + force * 0.9);
        vAlpha = 0.55 + 0.45 * vMix;
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vMix;
      varying float vAlpha;

      void main() {
        float d = length(gl_PointCoord - vec2(0.5));
        if (d > 0.5) discard;
        float glow = pow(1.0 - d * 2.0, 1.65);

        vec3 plumViolet = vec3(0.467, 0.192, 0.914); // #7731E9
        vec3 electricCyan = vec3(0.306, 0.941, 0.882); // #4EF0E1
        vec3 col = mix(plumViolet, electricCyan, vMix);

        gl_FragColor = vec4(col, glow * vAlpha * 0.85);
      }
    `
  });

  const particleCloud = new THREE.Points(particleGeo, particleMat);

  // Group for the centerpiece 3D sculpture
  const sculptureGroup = new THREE.Group();
  sculptureGroup.add(dCoreMesh);
  sculptureGroup.add(particleCloud);
  sculptureGroup.position.set(1.55, 0.1, 0);
  scene.add(sculptureGroup);

  // Procedural Dark Volcanic / Faceted Terrain below the 3D D
  const terrainGeo = new THREE.PlaneGeometry(24, 14, 56, 36);
  terrainGeo.rotateX(-Math.PI / 2);
  const tPos = terrainGeo.attributes.position;
  for (let i = 0; i < tPos.count; i++) {
    const x = tPos.getX(i);
    const z = tPos.getZ(i);
    const ridge = Math.sin(x * 0.65) * Math.cos(z * 0.7) * 0.55
      + Math.sin(x * 1.9 + z * 1.4) * 0.22
      + (Math.random() - 0.5) * 0.14;
    tPos.setY(i, ridge - 2.35);
  }
  terrainGeo.computeVertexNormals();

  const terrainMat = new THREE.MeshStandardMaterial({
    color: 0x0C0918,
    roughness: 0.82,
    metalness: 0.25,
    flatShading: true
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  scene.add(terrainMesh);

  // Subtle cyan wireframe accent over terrain
  const terrainWire = new THREE.Mesh(
    terrainGeo,
    new THREE.MeshBasicMaterial({
      color: 0x4EF0E1,
      wireframe: true,
      transparent: true,
      opacity: 0.055
    })
  );
  terrainWire.position.y = 0.01;
  scene.add(terrainWire);

  // Ambient starry / orbital dust field
  const starCount = 2200;
  const starGeo = new THREE.BufferGeometry();
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    starPos[i * 3] = (Math.random() - 0.5) * 26;
    starPos[i * 3 + 1] = (Math.random() - 0.3) * 16;
    starPos[i * 3 + 2] = (Math.random() - 0.5) * 18 - 3;
  }
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const starMat = new THREE.PointsMaterial({
    color: 0xA594F9,
    size: 0.035,
    transparent: true,
    opacity: 0.55
  });
  const stars = new THREE.Points(starGeo, starMat);
  scene.add(stars);

  // Lighting (Magenta-Plum + Electric Cyan Rim)
  const ambientLight = new THREE.AmbientLight(0x261C46, 1.4);
  scene.add(ambientLight);

  const cyanLight = new THREE.PointLight(0x4EF0E1, 18, 18);
  cyanLight.position.set(4.5, 2.8, 3.5);
  scene.add(cyanLight);

  const violetLight = new THREE.PointLight(0x7731E9, 22, 18);
  violetLight.position.set(-3.8, -1.2, 2.8);
  scene.add(violetLight);

  // State for interaction & morphing
  let targetMouseX = 99;
  let targetMouseY = 99;
  let currentMode = 0;
  let targetMorph = 0;
  let scrollProgress = 0;

  window.addEventListener('pointermove', (e) => {
    const ndcX = (e.clientX / window.innerWidth) * 2 - 1;
    const ndcY = -(e.clientY / window.innerHeight) * 2 + 1;
    // Project approximate world coordinates at z=0
    targetMouseX = ndcX * 5.2;
    targetMouseY = ndcY * 3.1;
  });

  window.addEventListener('pointerdown', () => {
    uniforms.uShockwave.value = 1.0;
  });

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    uniforms.uPixelRatio.value = Math.min(window.devicePixelRatio, 2);
  });

  const clock = new THREE.Clock();

  function animate() {
    requestAnimationFrame(animate);
    const t = clock.getElapsedTime();
    uniforms.uTime.value = t;

    // Smoothly interpolate mouse & shockwave
    uniforms.uMouse.value.x += (targetMouseX - uniforms.uMouse.value.x) * 0.12;
    uniforms.uMouse.value.y += (targetMouseY - uniforms.uMouse.value.y) * 0.12;
    uniforms.uShockwave.value *= 0.91;

    // Smooth morph transition
    uniforms.uMorph.value += (targetMorph - uniforms.uMorph.value) * 0.06;

    // Hide solid core mesh when morphed away from the D
    const coreOpacity = Math.max(0, 1 - uniforms.uMorph.value * 1.4);
    dCoreMesh.visible = coreOpacity > 0.05;

    // Responsive X offset + scroll-driven choreography
    const isDesktop = window.innerWidth > 960;
    const baseX = isDesktop ? 1.55 : 0.0;
    const targetX = THREE.MathUtils.lerp(baseX, -0.4, Math.min(1, scrollProgress * 1.4));
    sculptureGroup.position.x += (targetX - sculptureGroup.position.x) * 0.06;
    sculptureGroup.position.y = Math.sin(t * 0.9) * 0.14 + scrollProgress * 0.45;

    sculptureGroup.rotation.y = Math.sin(t * 0.45) * 0.35 + scrollProgress * Math.PI * 0.85;
    sculptureGroup.rotation.x = Math.cos(t * 0.35) * 0.12;

    // Subtle camera parallax
    const camTargetX = (targetMouseX < 20 ? targetMouseX * 0.06 : 0);
    const camTargetY = 0.35 + (targetMouseY < 20 ? targetMouseY * 0.05 : 0);
    camera.position.x += (camTargetX - camera.position.x) * 0.04;
    camera.position.y += (camTargetY - camera.position.y) * 0.04;
    camera.position.z = 7.6 - Math.sin(scrollProgress * Math.PI) * 1.1;
    camera.lookAt(0.4, 0, 0);

    stars.rotation.y = t * 0.015;

    renderer.render(scene, camera);
  }

  animate();

  return {
    cycleMode() {
      currentMode = (currentMode + 1) % 3;
      targetMorph = currentMode;
      uniforms.uShockwave.value = 0.65;
      return currentMode;
    },
    setScrollProgress(p) {
      scrollProgress = Math.max(0, Math.min(1, p));
    },
    triggerPulse() {
      uniforms.uShockwave.value = 0.9;
    }
  };
}
