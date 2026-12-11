// Three.js 3D Reactive Liquid-Glass Neural Orb for NearStock AI
// Dynamically loads Three.js ESM with automatic CSS fallback if offline or reduced-motion.

let threePromise = null;

function loadThree() {
  if (threePromise) return threePromise;
  const cdns = [
    'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js',
    'https://unpkg.com/three@0.170.0/build/three.module.js',
  ];
  threePromise = (async () => {
    for (const url of cdns) {
      try {
        return await import(url);
      } catch {}
    }
    threePromise = null;
    return null;
  })();
  return threePromise;
}

export function createAiOrb(container, { size = 44, detail = 4, particles = 64 } = {}) {
  let mode = 'idle'; // 'idle' | 'thinking' | 'listening' | 'speaking'
  let active = true;
  let disposed = false;
  let pointerX = 0;
  let pointerY = 0;
  let cleanupThree = null;

  container.classList.add('ai-orb-host');
  container.innerHTML = '<span class="ai-orb-fallback" aria-hidden="true"></span>';

  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  if (!reducedMotion) {
    loadThree().then(THREE => {
      if (!THREE || disposed || !container.isConnected) return;
      let renderer;
      try {
        renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
      } catch {
        return;
      }
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      renderer.setPixelRatio(dpr);
      renderer.setSize(size, size);
      renderer.setClearColor(0x000000, 0);
      renderer.domElement.className = 'ai-orb-canvas';
      renderer.domElement.setAttribute('aria-hidden', 'true');

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 20);
      camera.position.z = 3.45;

      // Ambient + emerald/mint directional rim lights
      scene.add(new THREE.AmbientLight(0xdff7e8, 0.9));
      const keyLight = new THREE.DirectionalLight(0x6ee7b7, 2.2);
      keyLight.position.set(2.5, 3, 4);
      scene.add(keyLight);

      const rimLight = new THREE.PointLight(0x34d399, 3.2, 10);
      rimLight.position.set(-2.5, -1.8, 2.5);
      scene.add(rimLight);

      const accentLight = new THREE.PointLight(0xd9f5a8, 2.2, 8);
      accentLight.position.set(2, -2, 2);
      scene.add(accentLight);

      const group = new THREE.Group();
      scene.add(group);

      // Organic liquid-glass icosahedron core
      const geo = new THREE.IcosahedronGeometry(0.92, detail);
      const basePos = new Float32Array(geo.attributes.position.array);
      const mat = new THREE.MeshPhysicalMaterial({
        color: 0x0f6b56,
        emissive: 0x0a3d31,
        emissiveIntensity: 0.55,
        roughness: 0.14,
        metalness: 0.18,
        clearcoat: 1.0,
        clearcoatRoughness: 0.08,
        iridescence: 0.85,
        iridescenceIOR: 1.35,
        transparent: true,
        opacity: 0.94,
      });
      const sphere = new THREE.Mesh(geo, mat);
      group.add(sphere);

      // Inner luminous wireframe lattice
      const wireGeo = new THREE.IcosahedronGeometry(0.99, 1);
      const wireMat = new THREE.MeshBasicMaterial({
        color: 0xa7f3d0,
        wireframe: true,
        transparent: true,
        opacity: 0.24,
      });
      const wire = new THREE.Mesh(wireGeo, wireMat);
      group.add(wire);

      // Orbiting luminous particle halo
      const pCount = particles;
      const pPos = new Float32Array(pCount * 3);
      for (let i = 0; i < pCount; i++) {
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        const r = 1.24 + Math.random() * 0.36;
        pPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
        pPos[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
        pPos[i * 3 + 2] = r * Math.cos(phi);
      }
      const pGeo = new THREE.BufferGeometry();
      pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
      const pMat = new THREE.PointsMaterial({
        color: 0xa7f3d0,
        size: size >= 64 ? 0.065 : 0.09,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const points = new THREE.Points(pGeo, pMat);
      group.add(points);

      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      let rafId = 0;
      const startTime = performance.now();
      const targetColor = new THREE.Color(0x0f6b56);
      const targetEmissive = new THREE.Color(0x0a3d31);

      function renderFrame(now) {
        if (disposed) return;
        rafId = requestAnimationFrame(renderFrame);
        if (!active || document.hidden) return;

        const t = (now - startTime) * 0.001;
        const speed = mode === 'thinking' ? 2.6 : mode === 'listening' ? 2.1 : mode === 'speaking' ? 1.5 : 0.72;
        const amp = mode === 'thinking' ? 0.13 : mode === 'listening' ? 0.15 : mode === 'speaking' ? 0.09 : 0.055;

        if (mode === 'listening') {
          targetColor.setHex(0x10b981);
          targetEmissive.setHex(0x059669);
          pMat.opacity = 0.95;
        } else if (mode === 'thinking') {
          targetColor.setHex(0x059669);
          targetEmissive.setHex(0x10b981);
          pMat.opacity = 0.92;
        } else if (mode === 'speaking') {
          targetColor.setHex(0x14b8a6);
          targetEmissive.setHex(0x0f6b56);
          pMat.opacity = 0.85;
        } else {
          targetColor.setHex(0x0f6b56);
          targetEmissive.setHex(0x0a3d31);
          pMat.opacity = 0.68;
        }
        mat.color.lerp(targetColor, 0.08);
        mat.emissive.lerp(targetEmissive, 0.08);

        // Smooth organic vertex morphing
        const pos = geo.attributes.position.array;
        const phase = t * speed;
        for (let i = 0; i < pos.length; i += 3) {
          const bx = basePos[i], by = basePos[i + 1], bz = basePos[i + 2];
          const wave = Math.sin(bx * 3.1 + phase) * Math.cos(by * 2.9 - phase * 0.85) * Math.sin(bz * 3.3 + phase * 0.6);
          const scale = 1 + wave * amp;
          pos[i] = bx * scale;
          pos[i + 1] = by * scale;
          pos[i + 2] = bz * scale;
        }
        geo.attributes.position.needsUpdate = true;
        geo.computeVertexNormals();

        const targetScale = mode === 'thinking' ? 1.07 : mode === 'listening' ? 1.09 : 1.0;
        sphere.scale.lerp(new THREE.Vector3(targetScale, targetScale, targetScale), 0.08);

        group.rotation.y += 0.008 * speed + pointerX * 0.015;
        group.rotation.x += (pointerY * 0.35 - group.rotation.x) * 0.05;
        wire.rotation.y -= 0.011 * speed;
        wire.rotation.z += 0.006 * speed;
        points.rotation.y += 0.012 * speed;
        points.rotation.x = Math.sin(t * 0.6) * 0.25;

        renderer.render(scene, camera);
      }

      rafId = requestAnimationFrame(renderFrame);

      cleanupThree = () => {
        cancelAnimationFrame(rafId);
        geo.dispose();
        mat.dispose();
        wireGeo.dispose();
        wireMat.dispose();
        pGeo.dispose();
        pMat.dispose();
        renderer.dispose();
      };
    });
  }

  return {
    setMode(next) {
      mode = next || 'idle';
      container.dataset.mode = mode;
    },
    setActive(isActive) {
      active = Boolean(isActive);
    },
    setPointer(nx, ny) {
      pointerX = Math.max(-1, Math.min(1, nx));
      pointerY = Math.max(-1, Math.min(1, ny));
    },
    dispose() {
      disposed = true;
      cleanupThree?.();
    },
  };
}
