// Premium Three.js 3D Liquid-Glass Neural Orb with Dual Orbital Ribbons & Iridescent Halo
// Shares the cached Three.js ESM loader from three-scenes.js with automatic CSS fallback.
import { loadThree } from './three-scenes.js';

export function createAiOrb(container, { size = 44, detail = 5, particles = 72 } = {}) {
  let mode = 'idle'; // 'idle' | 'thinking' | 'listening' | 'speaking'
  let active = true;
  let disposed = false;
  let pointerX = 0;
  let pointerY = 0;
  let burstEnergy = 0;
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
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.25;
      renderer.domElement.className = 'ai-orb-canvas';
      renderer.domElement.setAttribute('aria-hidden', 'true');

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 20);
      camera.position.z = 3.7;

      // Multi-point studio lighting for genuine liquid-glass specular highlights
      scene.add(new THREE.AmbientLight(0xe6fff3, 0.85));
      const keyLight = new THREE.DirectionalLight(0xa7f3d0, 2.6);
      keyLight.position.set(2.8, 3.4, 4.2);
      scene.add(keyLight);

      const tealRim = new THREE.PointLight(0x10b981, 4.2, 12);
      tealRim.position.set(-2.6, -1.6, 2.4);
      scene.add(tealRim);

      const warmRim = new THREE.PointLight(0xd9f5a8, 2.8, 10);
      warmRim.position.set(2.4, -2.2, 2.2);
      scene.add(warmRim);

      const topGlow = new THREE.PointLight(0x5eead4, 2.5, 9);
      topGlow.position.set(0, 3.1, 1.8);
      scene.add(topGlow);

      const group = new THREE.Group();
      scene.add(group);

      // Sculpted liquid-glass core
      const geo = new THREE.IcosahedronGeometry(0.84, detail);
      const basePos = new Float32Array(geo.attributes.position.array);
      const mat = new THREE.MeshPhysicalMaterial({
        color: 0x0f6b56,
        emissive: 0x083b2f,
        emissiveIntensity: 0.65,
        roughness: 0.09,
        metalness: 0.22,
        clearcoat: 1.0,
        clearcoatRoughness: 0.05,
        iridescence: 1.0,
        iridescenceIOR: 1.42,
        sheen: 0.8,
        sheenColor: new THREE.Color(0xd9f5a8),
        transparent: true,
        opacity: 0.96,
      });
      const sphere = new THREE.Mesh(geo, mat);
      group.add(sphere);

      // Dual sleek orbital silk rings (like VisionOS / Apple Intelligence halo)
      const ring1Geo = new THREE.TorusGeometry(1.14, 0.022, 12, 72);
      const ring1Mat = new THREE.MeshBasicMaterial({
        color: 0x6ee7b7,
        transparent: true,
        opacity: 0.58,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const ring1 = new THREE.Mesh(ring1Geo, ring1Mat);
      ring1.rotation.x = Math.PI * 0.36;
      group.add(ring1);

      const ring2Geo = new THREE.TorusGeometry(1.24, 0.015, 12, 72);
      const ring2Mat = new THREE.MeshBasicMaterial({
        color: 0xd9f5a8,
        transparent: true,
        opacity: 0.38,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const ring2 = new THREE.Mesh(ring2Geo, ring2Mat);
      ring2.rotation.x = -Math.PI * 0.32;
      ring2.rotation.y = Math.PI * 0.25;
      group.add(ring2);

      // Fine luminous stardust halo
      const pCount = particles;
      const pPos = new Float32Array(pCount * 3);
      for (let i = 0; i < pCount; i++) {
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        const r = 1.28 + Math.random() * 0.34;
        pPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
        pPos[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
        pPos[i * 3 + 2] = r * Math.cos(phi);
      }
      const pGeo = new THREE.BufferGeometry();
      pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
      const pMat = new THREE.PointsMaterial({
        color: 0xa7f3d0,
        size: size >= 56 ? 0.055 : 0.08,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const points = new THREE.Points(pGeo, pMat);
      group.add(points);

      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      let rafId = 0;
      let smoothSpeed = 0.85;
      let smoothAmp = 0.055;
      let phase = 0;
      let lastNow = performance.now();
      const targetColor = new THREE.Color(0x0f6b56);
      const targetEmissive = new THREE.Color(0x083b2f);

      function renderFrame(now) {
        if (disposed) return;
        rafId = requestAnimationFrame(renderFrame);
        if (!active || document.hidden) { lastNow = now; return; }

        const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) * 0.001));
        lastNow = now;
        burstEnergy = Math.max(0, burstEnergy - dt * 1.4);

        const goalSpeed = mode === 'thinking' ? 3.2 : mode === 'listening' ? 2.5 : mode === 'speaking' ? 1.75 : 0.85;
        const goalAmp = (mode === 'thinking' ? 0.14 : mode === 'listening' ? 0.16 : mode === 'speaking' ? 0.10 : 0.055) + burstEnergy * 0.08;
        smoothSpeed += (goalSpeed - smoothSpeed) * 0.07;
        smoothAmp += (goalAmp - smoothAmp) * 0.08;
        phase += dt * smoothSpeed;

        if (mode === 'listening') {
          targetColor.setHex(0x10b981);
          targetEmissive.setHex(0x047857);
          ring1Mat.opacity = 0.88;
          ring2Mat.opacity = 0.65;
        } else if (mode === 'thinking') {
          targetColor.setHex(0x059669);
          targetEmissive.setHex(0x10b981);
          ring1Mat.opacity = 0.92;
          ring2Mat.opacity = 0.72;
        } else if (mode === 'speaking') {
          targetColor.setHex(0x14b8a6);
          targetEmissive.setHex(0x0f6b56);
          ring1Mat.opacity = 0.76;
          ring2Mat.opacity = 0.55;
        } else {
          targetColor.setHex(0x0f6b56);
          targetEmissive.setHex(0x083b2f);
          ring1Mat.opacity = 0.48;
          ring2Mat.opacity = 0.30;
        }
        mat.color.lerp(targetColor, 0.07);
        mat.emissive.lerp(targetEmissive, 0.07);

        // Multi-harmonic fluid liquid distortion
        const pos = geo.attributes.position.array;
        for (let i = 0; i < pos.length; i += 3) {
          const bx = basePos[i], by = basePos[i + 1], bz = basePos[i + 2];
          const w1 = Math.sin(bx * 2.8 + phase) * Math.cos(by * 2.6 - phase * 0.8);
          const w2 = Math.sin((bz * 3.4 - bx * 1.9) + phase * 1.15) * 0.5;
          const s = 1 + (w1 + w2) * smoothAmp;
          pos[i] = bx * s;
          pos[i + 1] = by * s;
          pos[i + 2] = bz * s;
        }
        geo.attributes.position.needsUpdate = true;
        geo.computeVertexNormals();

        const breathe = 1 + Math.sin(phase * 1.1) * 0.03 + burstEnergy * 0.09;
        sphere.scale.setScalar(breathe);

        ring1.rotation.z += dt * smoothSpeed * 0.9;
        ring1.rotation.y += dt * smoothSpeed * 0.35;
        ring2.rotation.z -= dt * smoothSpeed * 0.72;
        ring2.rotation.x += dt * smoothSpeed * 0.25;
        const ringScale = 1 + (mode === 'thinking' || mode === 'listening' ? 0.09 : 0) + burstEnergy * 0.14;
        ring1.scale.lerp(new THREE.Vector3(ringScale, ringScale, ringScale), 0.08);
        ring2.scale.lerp(new THREE.Vector3(ringScale * 1.03, ringScale * 1.03, ringScale * 1.03), 0.08);

        group.rotation.y += dt * 0.32 * smoothSpeed + pointerX * 0.025;
        group.rotation.x += (pointerY * 0.38 - group.rotation.x) * 0.06;
        points.rotation.y += dt * 0.4 * smoothSpeed;
        points.rotation.x = Math.sin(phase * 0.45) * 0.28;

        renderer.render(scene, camera);
      }

      rafId = requestAnimationFrame(renderFrame);

      cleanupThree = () => {
        cancelAnimationFrame(rafId);
        geo.dispose(); mat.dispose();
        ring1Geo.dispose(); ring1Mat.dispose();
        ring2Geo.dispose(); ring2Mat.dispose();
        pGeo.dispose(); pMat.dispose();
        renderer.dispose();
      };
    });
  }

  return {
    setMode(next) {
      if (next !== mode) burstEnergy = 1;
      mode = next || 'idle';
      container.dataset.mode = mode;
    },
    pulse() { burstEnergy = 1; },
    setActive(isActive) { active = Boolean(isActive); },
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
