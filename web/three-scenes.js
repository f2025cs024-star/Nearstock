// Unified Three.js 3D Visual Engine for NearStock
// 1) Global 3D Hyperlocal Spatial Graph backdrop (scroll + pointer + light/dark theme reactive)
// 2) Home Interactive 3D Lahore Network Radar & Arc Routes showcase
// 3) Seller Hub 3D Translucent Glass Prism accent
// Shares a single cached Three.js ESM import, pauses when offscreen/hidden, respects reduced-motion.

let threePromise = null;

export function loadThree() {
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

const prefersReducedMotion = () =>
  Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

const isDark = () => document.documentElement.dataset.theme === 'dark';

// ---------- 1. Global Ambient 3D Spatial Graph Backdrop ----------

export function initAmbient3D(host) {
  if (!host || prefersReducedMotion()) return { setTheme() {}, dispose() {} };

  let disposed = false;
  let cleanup = null;
  let applyTheme = () => {};

  loadThree().then(THREE => {
    if (!THREE || disposed || !host.isConnected) return;
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
    } catch {
      return;
    }

    const isMobile = window.innerWidth <= 860;
    const dpr = Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 1.75);
    renderer.setPixelRatio(dpr);
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.className = 'ambient-3d-canvas';
    renderer.domElement.setAttribute('aria-hidden', 'true');
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.1, 80);
    camera.position.set(0, 0, 14);

    const root = new THREE.Group();
    scene.add(root);

    // Sculpted 3D spatial nodes + connecting road-graph edges
    const nodeCount = isMobile ? 34 : 58;
    const spreadX = isMobile ? 14 : 24;
    const spreadY = isMobile ? 16 : 16;
    const spreadZ = 10;

    const nodes = [];
    const pointPositions = new Float32Array(nodeCount * 3);
    for (let i = 0; i < nodeCount; i++) {
      const x = (Math.random() - 0.5) * spreadX;
      const y = (Math.random() - 0.5) * spreadY;
      const z = (Math.random() - 0.5) * spreadZ;
      nodes.push({
        x, y, z,
        vx: (Math.random() - 0.5) * 0.0045,
        vy: (Math.random() - 0.5) * 0.0045,
        phase: Math.random() * Math.PI * 2,
      });
      pointPositions[i * 3] = x;
      pointPositions[i * 3 + 1] = y;
      pointPositions[i * 3 + 2] = z;
    }

    const pointGeo = new THREE.BufferGeometry();
    pointGeo.setAttribute('position', new THREE.BufferAttribute(pointPositions, 3));
    const pointMat = new THREE.PointsMaterial({
      color: 0x0f6b56,
      size: isMobile ? 0.14 : 0.16,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const pointsMesh = new THREE.Points(pointGeo, pointMat);
    root.add(pointsMesh);

    // Pre-allocated dynamic line segments for nearby spatial connections
    const maxSegments = nodeCount * 4;
    const linePositions = new Float32Array(maxSegments * 6);
    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute('position', new THREE.BufferAttribute(linePositions, 3));
    lineGeo.setDrawRange(0, 0);
    const lineMat = new THREE.LineBasicMaterial({
      color: 0x0f6b56,
      transparent: true,
      opacity: 0.13,
      depthWrite: false,
    });
    const linesMesh = new THREE.LineSegments(lineGeo, lineMat);
    root.add(linesMesh);

    // Subtle floating translucent glass icosahedrons in deep background
    const orbGeo = new THREE.IcosahedronGeometry(1.5, 2);
    const orbMat = new THREE.MeshBasicMaterial({
      color: 0x0f6b56,
      wireframe: true,
      transparent: true,
      opacity: 0.06,
    });
    const accents = [
      { pos: [-7.5, 3.6, -5.5], scale: 1.35, speed: 0.0022 },
      { pos: [8.2, -2.8, -6.2], scale: 1.75, speed: -0.0018 },
    ].map(cfg => {
      const m = new THREE.Mesh(orbGeo, orbMat);
      m.position.set(...cfg.pos);
      m.scale.setScalar(cfg.scale);
      m.userData.speed = cfg.speed;
      root.add(m);
      return m;
    });

    applyTheme = dark => {
      if (dark) {
        pointMat.color.setHex(0x34d399);
        pointMat.opacity = 0.52;
        lineMat.color.setHex(0x10b981);
        lineMat.opacity = 0.16;
        orbMat.color.setHex(0x34d399);
        orbMat.opacity = 0.085;
      } else {
        pointMat.color.setHex(0x0f6b56);
        pointMat.opacity = 0.34;
        lineMat.color.setHex(0x0f6b56);
        lineMat.opacity = 0.11;
        orbMat.color.setHex(0x0f6b56);
        orbMat.opacity = 0.055;
      }
    };
    applyTheme(isDark());

    let pointerX = 0, pointerY = 0;
    let targetScroll = 0, smoothScroll = 0;

    const onPointerMove = e => {
      pointerX = (e.clientX / window.innerWidth) * 2 - 1;
      pointerY = (e.clientY / window.innerHeight) * 2 - 1;
    };
    const onScroll = () => {
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      targetScroll = Math.min(1, window.scrollY / maxScroll);
    };
    const onResize = () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });

    let rafId = 0;
    const linkDistSq = isMobile ? 16 : 19;

    function animate(now) {
      if (disposed) return;
      rafId = requestAnimationFrame(animate);
      if (document.hidden || document.body.classList.contains('map-fullscreen-open')) return;

      const t = now * 0.001;
      smoothScroll += (targetScroll - smoothScroll) * 0.06;

      // Update drifting spatial nodes
      for (let i = 0; i < nodeCount; i++) {
        const n = nodes[i];
        n.x += n.vx;
        n.y += n.vy;
        if (Math.abs(n.x) > spreadX * 0.52) n.vx *= -1;
        if (Math.abs(n.y) > spreadY * 0.52) n.vy *= -1;
        pointPositions[i * 3] = n.x;
        pointPositions[i * 3 + 1] = n.y + Math.sin(t * 0.7 + n.phase) * 0.14;
        pointPositions[i * 3 + 2] = n.z;
      }
      pointGeo.attributes.position.needsUpdate = true;

      // Rebuild delicate spatial edges between nearby nodes
      let seg = 0;
      for (let i = 0; i < nodeCount && seg < maxSegments; i++) {
        const ax = pointPositions[i * 3], ay = pointPositions[i * 3 + 1], az = pointPositions[i * 3 + 2];
        for (let j = i + 1; j < nodeCount && seg < maxSegments; j++) {
          const bx = pointPositions[j * 3], by = pointPositions[j * 3 + 1], bz = pointPositions[j * 3 + 2];
          const dx = ax - bx, dy = ay - by, dz = az - bz;
          if (dx * dx + dy * dy + dz * dz < linkDistSq) {
            const o = seg * 6;
            linePositions[o] = ax; linePositions[o + 1] = ay; linePositions[o + 2] = az;
            linePositions[o + 3] = bx; linePositions[o + 4] = by; linePositions[o + 5] = bz;
            seg++;
          }
        }
      }
      lineGeo.setDrawRange(0, seg * 2);
      lineGeo.attributes.position.needsUpdate = true;

      for (const m of accents) {
        m.rotation.y += m.userData.speed;
        m.rotation.x += m.userData.speed * 0.6;
      }

      // Smooth scroll-linked camera glide + subtle pointer parallax
      camera.position.x += (pointerX * 0.85 - camera.position.x) * 0.04;
      camera.position.y += (-pointerY * 0.55 - smoothScroll * 2.2 - camera.position.y) * 0.04;
      camera.position.z += (14 - smoothScroll * 2.6 - camera.position.z) * 0.04;
      root.rotation.y = smoothScroll * 0.24;
      camera.lookAt(0, -smoothScroll * 1.4, 0);

      renderer.render(scene, camera);
    }
    rafId = requestAnimationFrame(animate);

    cleanup = () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
      pointGeo.dispose(); pointMat.dispose();
      lineGeo.dispose(); lineMat.dispose();
      orbGeo.dispose(); orbMat.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  });

  return {
    setTheme(dark) { applyTheme(Boolean(dark)); },
    dispose() { disposed = true; cleanup?.(); },
  };
}

// ---------- 2. Home Interactive 3D Lahore Network Radar & Route Arcs ----------

export function mountNetworkRadar3D(container) {
  if (!container || prefersReducedMotion()) return { dispose() {} };

  let disposed = false;
  let cleanup = null;

  loadThree().then(THREE => {
    if (!THREE || disposed || !container.isConnected) return;
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
    } catch {
      return;
    }

    const rect = container.getBoundingClientRect();
    const width = Math.max(240, rect.width || 520);
    const height = Math.max(180, rect.height || 230);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.className = 'scene-3d-canvas';
    renderer.domElement.setAttribute('aria-hidden', 'true');
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 60);
    camera.position.set(0, 4.4, 8.2);
    camera.lookAt(0, 0.1, 0);

    scene.add(new THREE.AmbientLight(0xdff7e8, 1.0));
    const dirLight = new THREE.DirectionalLight(0x34d399, 2.2);
    dirLight.position.set(4, 8, 5);
    scene.add(dirLight);

    const stage = new THREE.Group();
    scene.add(stage);

    // 3D City topographic street grid plane
    const grid = new THREE.GridHelper(11, 18, 0x0f6b56, 0x10b981);
    grid.material.opacity = isDark() ? 0.24 : 0.16;
    grid.material.transparent = true;
    stage.add(grid);

    // Concentric 500m reach radar rings
    const rings = [];
    for (let i = 0; i < 3; i++) {
      const rGeo = new THREE.RingGeometry(1.15 + i * 1.15, 1.2 + i * 1.15, 64);
      const rMat = new THREE.MeshBasicMaterial({
        color: 0x10b981,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.32 - i * 0.08,
      });
      const ring = new THREE.Mesh(rGeo, rMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.02;
      stage.add(ring);
      rings.push(ring);
    }

    // Expanding sonar pulse ring
    const pulseGeo = new THREE.RingGeometry(0.95, 1.05, 64);
    const pulseMat = new THREE.MeshBasicMaterial({
      color: 0x34d399,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.65,
    });
    const pulseRing = new THREE.Mesh(pulseGeo, pulseMat);
    pulseRing.rotation.x = -Math.PI / 2;
    pulseRing.position.y = 0.03;
    stage.add(pulseRing);

    // Center Blue GPS Origin Pin
    const originGeo = new THREE.OctahedronGeometry(0.28, 1);
    const originMat = new THREE.MeshStandardMaterial({
      color: 0x2563eb,
      emissive: 0x1d4ed8,
      emissiveIntensity: 0.55,
      roughness: 0.2,
      metalness: 0.25,
    });
    const originPin = new THREE.Mesh(originGeo, originMat);
    originPin.position.set(0, 0.55, 0);
    stage.add(originPin);

    // 7 Nearby Lahore Shop Pins + Glowing 3D Parabolic Route Arcs
    const shopCoords = [
      [-2.1, 1.2], [2.4, 0.9], [-1.5, -2.0], [1.9, -1.7],
      [3.3, -0.4], [-3.1, -0.5], [0.4, 2.5],
    ];
    const pinGeo = new THREE.SphereGeometry(0.16, 16, 16);
    const pinMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x0f6b56,
      emissiveIntensity: 0.6,
      roughness: 0.2,
    });
    const stemGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.36, 8);
    const stemMat = new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.6 });

    const travellers = [];
    const arcGeos = [];
    const arcMats = [];
    const dotGeo = new THREE.SphereGeometry(0.075, 10, 10);
    const dotMat = new THREE.MeshBasicMaterial({ color: 0xd9f5a8 });

    shopCoords.forEach(([sx, sz], idx) => {
      const pin = new THREE.Mesh(pinGeo, pinMat);
      pin.position.set(sx, 0.38, sz);
      stage.add(pin);
      const stem = new THREE.Mesh(stemGeo, stemMat);
      stem.position.set(sx, 0.19, sz);
      stage.add(stem);

      // Parabolic route arc from GPS origin to shop pin
      const curve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(0, 0.45, 0),
        new THREE.Vector3(sx * 0.5, 1.15 + (idx % 3) * 0.28, sz * 0.5),
        new THREE.Vector3(sx, 0.38, sz),
      );
      const pts = curve.getPoints(32);
      const aGeo = new THREE.BufferGeometry().setFromPoints(pts);
      const aMat = new THREE.LineBasicMaterial({
        color: idx < 3 ? 0x34d399 : 0x0f6b56,
        transparent: true,
        opacity: idx < 3 ? 0.72 : 0.35,
      });
      stage.add(new THREE.Line(aGeo, aMat));
      arcGeos.push(aGeo);
      arcMats.push(aMat);

      if (idx < 4) {
        const dot = new THREE.Mesh(dotGeo, dotMat);
        stage.add(dot);
        travellers.push({ dot, curve, offset: idx * 0.25, speed: 0.28 + idx * 0.04 });
      }
    });

    // Interactive pointer tilt inside showcase card
    let tiltX = 0, tiltY = 0;
    const onPointer = e => {
      const r = container.getBoundingClientRect();
      tiltX = ((e.clientX - r.left) / r.width - 0.5) * 0.65;
      tiltY = ((e.clientY - r.top) / r.height - 0.5) * 0.32;
    };
    const onLeave = () => { tiltX = 0; tiltY = 0; };
    container.addEventListener('pointermove', onPointer, { passive: true });
    container.addEventListener('pointerleave', onLeave, { passive: true });

    let inView = true;
    const io = new IntersectionObserver(entries => {
      inView = Boolean(entries[0]?.isIntersecting);
    }, { threshold: 0.05 });
    io.observe(container);

    const ro = new ResizeObserver(() => {
      if (!container.isConnected) return;
      const r = container.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        camera.aspect = r.width / r.height;
        camera.updateProjectionMatrix();
        renderer.setSize(r.width, r.height);
      }
    });
    ro.observe(container);

    let rafId = 0;
    function animate(now) {
      if (disposed) return;
      rafId = requestAnimationFrame(animate);
      if (!inView || document.hidden) return;

      const t = now * 0.001;
      stage.rotation.y += 0.0038;
      stage.rotation.x += (tiltY - stage.rotation.x) * 0.06;
      camera.position.x += (tiltX * 2.4 - camera.position.x) * 0.05;
      camera.lookAt(0, 0.15, 0);

      originPin.position.y = 0.55 + Math.sin(t * 2.4) * 0.08;
      originPin.rotation.y = t * 1.1;

      const p = (t * 0.55) % 1;
      const s = 0.35 + p * 3.4;
      pulseRing.scale.setScalar(s);
      pulseMat.opacity = (1 - p) * 0.55;

      for (const tr of travellers) {
        const u = (t * tr.speed + tr.offset) % 1;
        tr.dot.position.copy(tr.curve.getPoint(u));
      }

      renderer.render(scene, camera);
    }
    rafId = requestAnimationFrame(animate);

    cleanup = () => {
      cancelAnimationFrame(rafId);
      io.disconnect();
      ro.disconnect();
      container.removeEventListener('pointermove', onPointer);
      container.removeEventListener('pointerleave', onLeave);
      originGeo.dispose(); originMat.dispose();
      pinGeo.dispose(); pinMat.dispose();
      stemGeo.dispose(); stemMat.dispose();
      pulseGeo.dispose(); pulseMat.dispose();
      dotGeo.dispose(); dotMat.dispose();
      rings.forEach(r => { r.geometry.dispose(); r.material.dispose(); });
      arcGeos.forEach(g => g.dispose());
      arcMats.forEach(m => m.dispose());
      renderer.dispose();
    };
  });

  return {
    dispose() { disposed = true; cleanup?.(); },
  };
}

// ---------- 4. Shared Three.js GLSL Liquid-Depth & Holographic Sheen for All 14 Department Cards ----------
// Uses ONE single WebGLRenderer with scissor-rect rendering per visible card (zero WebGL context limit risk on mobile!).

export function mountDepartmentShaders3D(gridContainer) {
  if (!gridContainer || prefersReducedMotion()) return { refresh() {}, dispose() {} };

  let disposed = false;
  let cleanup = null;
  let refreshCards = () => {};

  loadThree().then(THREE => {
    if (!THREE || disposed || !gridContainer.isConnected) return;
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
    } catch {
      return;
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    renderer.setPixelRatio(dpr);
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setClearColor(0x000000, 0);
    renderer.setScissorTest(true);

    const canvas = renderer.domElement;
    canvas.className = 'dept-3d-overlay';
    canvas.setAttribute('aria-hidden', 'true');
    document.body.appendChild(canvas);

    const loader = new THREE.TextureLoader();
    const textureCache = new Map();
    const sharedGeo = new THREE.PlaneGeometry(1, 1, 24, 16);
    const CAM_FOV = 30;
    const CAM_Z = 3.5;
    const VIS_H = 2 * CAM_Z * Math.tan(THREE.MathUtils.degToRad(CAM_FOV * 0.5));

    const vertexShader = `
      uniform float uTime;
      uniform float uHover;
      uniform float uPhase;
      uniform vec2 uMouse;
      varying vec2 vUv;
      varying float vWave;
      void main() {
        vUv = uv;
        vec3 pos = position;
        float dist = distance(uv, uMouse);
        // Smooth tactile liquid depth ripple under cursor
        float ripple = sin(dist * 11.5 - uTime * 3.6) * exp(-dist * 3.6) * uHover;
        // Calm organic floating depth breath
        float breath = sin(uv.x * 2.6 + uTime * 0.75 + uPhase) * cos(uv.y * 2.2 - uTime * 0.55) * 0.012;
        pos.z += ripple * 0.09 + breath;
        // Refined 3D magnetic tilt toward cursor
        float tx = (uMouse.x - 0.5) * uHover * 0.14;
        float ty = (uMouse.y - 0.5) * uHover * 0.11;
        pos.z += (uv.x - 0.5) * tx + (uv.y - 0.5) * ty;
        vWave = ripple;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `;

    const fragmentShader = `
      uniform sampler2D uTex;
      uniform float uTime;
      uniform float uHover;
      uniform float uDark;
      uniform float uPhase;
      uniform float uRadius;
      uniform vec2 uMouse;
      uniform vec2 uTexAspect;
      uniform vec2 uBoxSize;
      varying vec2 vUv;
      varying float vWave;

      void main() {
        // Exact top rounded-corner clip matching card border-radius
        vec2 px = vUv * uBoxSize;
        float r = min(uRadius, min(uBoxSize.x, uBoxSize.y) * 0.45);
        float alpha = 1.0;
        if (px.y > uBoxSize.y - r) {
          if (px.x < r) {
            float d = length(px - vec2(r, uBoxSize.y - r));
            alpha = 1.0 - smoothstep(r - 1.2, r + 0.4, d);
          } else if (px.x > uBoxSize.x - r) {
            float d = length(px - vec2(uBoxSize.x - r, uBoxSize.y - r));
            alpha = 1.0 - smoothstep(r - 1.2, r + 0.4, d);
          }
        }
        if (alpha < 0.01) discard;

        // Exact CSS object-fit: cover UV mapping
        vec2 uv = vUv;
        float texA = uTexAspect.x;
        float boxA = uTexAspect.y;
        vec2 coverRatio = vec2(
          min(boxA / texA, 1.0),
          min(texA / boxA, 1.0)
        );
        uv = (uv - 0.5) * coverRatio + 0.5;

        // Subtle ambient Ken-Burns breath + smooth hover zoom + cursor parallax shift
        float breathZoom = 1.0 - 0.012 * (0.5 + 0.5 * sin(uTime * 0.65 + uPhase));
        float hoverZoom = 1.0 - uHover * 0.055;
        vec2 parallax = (uMouse - 0.5) * uHover * 0.022;
        uv = (uv - 0.5) * (breathZoom * hoverZoom) + 0.5 - parallax;

        // Micro refraction + subtle RGB lens polish on hover
        vec2 refr = vec2(vWave * 0.012, vWave * 0.010);
        float rr = texture2D(uTex, clamp(uv + refr * 1.15, 0.002, 0.998)).r;
        float gg = texture2D(uTex, clamp(uv + refr, 0.002, 0.998)).g;
        float bb = texture2D(uTex, clamp(uv + refr * 0.85, 0.002, 0.998)).b;
        vec3 col = vec3(rr, gg, bb);

        // Dark-mode gentle toning
        col *= mix(1.0, 0.90, uDark);

        // Slow, refined diagonal glass light sweep (asynchronous per card)
        float sweepCycle = fract(uTime * 0.13 + uPhase * 0.19);
        float sweepPos = sweepCycle * 2.6 - 0.8;
        float diag = vUv.x * 0.78 + vUv.y * 0.45;
        float sweep = exp(-pow((diag - sweepPos) * 7.5, 2.0)) * 0.12;
        col += vec3(0.82, 0.98, 0.90) * sweep;

        // Soft emerald-pearl specular highlight tracking cursor on hover
        float spot = exp(-distance(vUv, uMouse) * 3.0) * uHover;
        col += vec3(0.32, 0.90, 0.68) * spot * 0.18;
        col += vec3(0.92, 0.99, 0.86) * max(0.0, vWave) * 0.18;

        // Gentle bottom gradient for crisp badge legibility
        float vig = smoothstep(0.52, 0.0, vUv.y);
        col = mix(col, vec3(0.03, 0.12, 0.09), vig * mix(0.24, 0.48, uDark));

        gl_FragColor = vec4(col, alpha);
      }
    `;

    const items = [];

    function clearItems() {
      for (const it of items) {
        it.unbind();
        it.mat.dispose();
      }
      items.length = 0;
    }

    function getTexture(src, onReady) {
      if (textureCache.has(src)) {
        const entry = textureCache.get(src);
        if (entry.ready) onReady(entry);
        else entry.waiters.push(onReady);
        return;
      }
      const entry = { tex: null, aspect: 16 / 9, ready: false, waiters: [onReady] };
      textureCache.set(src, entry);
      loader.load(src, tex => {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.minFilter = THREE.LinearFilter;
        tex.magFilter = THREE.LinearFilter;
        entry.tex = tex;
        entry.aspect = (tex.image?.width || 640) / (tex.image?.height || 360);
        entry.ready = true;
        for (const fn of entry.waiters) fn(entry);
        entry.waiters.length = 0;
      });
    }

    refreshCards = () => {
      clearItems();
      if (!gridContainer.isConnected) return;
      const boxes = gridContainer.querySelectorAll('.cat-media, .area-media');
      boxes.forEach((box, idx) => {
        const img = box.querySelector('img');
        if (!img) return;
        const src = img.getAttribute('src');
        if (!src) return;

        const cardScene = new THREE.Scene();
        const cardCam = new THREE.PerspectiveCamera(CAM_FOV, 16 / 9, 0.1, 20);
        cardCam.position.z = CAM_Z;
        const cornerRadius = box.classList.contains('area-media') ? 15 : 17;

        const mat = new THREE.ShaderMaterial({
          vertexShader,
          fragmentShader,
          transparent: true,
          uniforms: {
            uTex: { value: null },
            uTime: { value: 0 },
            uHover: { value: 0 },
            uDark: { value: isDark() ? 1 : 0 },
            uPhase: { value: idx * 1.17 },
            uRadius: { value: cornerRadius },
            uMouse: { value: new THREE.Vector2(0.5, 0.5) },
            uTexAspect: { value: new THREE.Vector2(16 / 9, 16 / 9) },
            uBoxSize: { value: new THREE.Vector2(320, 142) },
          },
        });
        const mesh = new THREE.Mesh(sharedGeo, mat);
        cardScene.add(mesh);

        const state = {
          el: box,
          img,
          scene: cardScene,
          cam: cardCam,
          mesh,
          mat,
          ready: false,
          hoverTarget: 0,
          hover: 0,
          mx: 0.5,
          my: 0.5,
          tx: 0.5,
          ty: 0.5,
          texAspect: 16 / 9,
          unbind() {},
        };

        const cardRoot = box.closest('.category-card, .area-card') || box;
        const onMove = e => {
          const r = box.getBoundingClientRect();
          if (!r.width || !r.height) return;
          state.tx = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
          state.ty = Math.max(0, Math.min(1, 1 - (e.clientY - r.top) / r.height));
          state.hoverTarget = 1;
        };
        const onLeave = () => {
          state.hoverTarget = 0;
          state.tx = 0.5;
          state.ty = 0.5;
        };
        cardRoot.addEventListener('pointermove', onMove, { passive: true });
        cardRoot.addEventListener('pointerenter', onMove, { passive: true });
        cardRoot.addEventListener('pointerleave', onLeave, { passive: true });
        state.unbind = () => {
          cardRoot.removeEventListener('pointermove', onMove);
          cardRoot.removeEventListener('pointerenter', onMove);
          cardRoot.removeEventListener('pointerleave', onLeave);
        };

        getTexture(src, entry => {
          if (disposed) return;
          state.mat.uniforms.uTex.value = entry.tex;
          state.texAspect = entry.aspect;
          state.ready = true;
          box.classList.add('has-3d-shader');
        });

        items.push(state);
      });
    };

    refreshCards();

    const onResize = () => {
      renderer.setSize(window.innerWidth, window.innerHeight);
    };
    window.addEventListener('resize', onResize, { passive: true });

    let rafId = 0;
    function animate(now) {
      if (disposed) return;
      rafId = requestAnimationFrame(animate);
      if (document.hidden || document.body.classList.contains('map-fullscreen-open')
          || document.querySelector('#dialog')?.open
          || document.querySelector('#role-gate')) {
        canvas.style.visibility = 'hidden';
        return;
      }

      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const t = now * 0.001;
      const darkVal = isDark() ? 1 : 0;

      renderer.setScissorTest(false);
      renderer.clear();
      renderer.setScissorTest(true);

      let drewAny = false;
      for (const it of items) {
        if (!it.ready || !it.el.isConnected) continue;
        const r = it.el.getBoundingClientRect();
        if (r.width < 10 || r.height < 10 || r.bottom <= 0 || r.top >= vh || r.right <= 0 || r.left >= vw) {
          continue;
        }
        drewAny = true;

        it.hover += (it.hoverTarget - it.hover) * 0.1;
        it.mx += (it.tx - it.mx) * 0.14;
        it.my += (it.ty - it.my) * 0.14;

        const left = Math.round(r.left);
        const topClamped = Math.max(r.top, window.innerWidth <= 640 ? 58 : 70);
        const visibleH = Math.round(r.bottom - topClamped);
        if (visibleH < 8) continue;
        const bottom = Math.round(vh - r.bottom);
        const width = Math.round(r.width);
        const height = Math.round(r.height);
        const boxAspect = width / Math.max(1, height);

        // Scale unit plane to 100% full edge-to-edge frustum size (+3.5% tilt bleed)
        it.cam.aspect = boxAspect;
        it.cam.updateProjectionMatrix();
        it.mesh.scale.set(VIS_H * boxAspect * 1.035, VIS_H * 1.035, 1);

        it.mat.uniforms.uTime.value = t;
        it.mat.uniforms.uHover.value = it.hover;
        it.mat.uniforms.uDark.value = darkVal;
        it.mat.uniforms.uMouse.value.set(it.mx, it.my);
        it.mat.uniforms.uTexAspect.value.set(it.texAspect, boxAspect);
        it.mat.uniforms.uBoxSize.value.set(width, height);

        renderer.setViewport(left, bottom, width, height);
        renderer.setScissor(left, bottom, width, visibleH);
        renderer.render(it.scene, it.cam);
      }
      canvas.style.visibility = drewAny ? 'visible' : 'hidden';
    }
    rafId = requestAnimationFrame(animate);

    cleanup = () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      clearItems();
      sharedGeo.dispose();
      for (const entry of textureCache.values()) entry.tex?.dispose();
      textureCache.clear();
      renderer.dispose();
      canvas.remove();
    };
  });

  return {
    refresh() { refreshCards(); },
    dispose() { disposed = true; cleanup?.(); },
  };
}

// ---------- 3. Seller Hub 3D Translucent Glass Prism Accent ----------

export function mountSellerPrism3D(container) {
  if (!container || prefersReducedMotion()) return { dispose() {} };

  let disposed = false;
  let cleanup = null;

  loadThree().then(THREE => {
    if (!THREE || disposed || !container.isConnected) return;
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
    } catch {
      return;
    }

    const rect = container.getBoundingClientRect();
    const size = Math.max(88, Math.round(rect.width || 150));
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(size, size);
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.className = 'scene-3d-canvas';
    renderer.domElement.setAttribute('aria-hidden', 'true');
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 20);
    camera.position.z = 4.2;

    scene.add(new THREE.AmbientLight(0xdff7e8, 0.9));
    const l1 = new THREE.DirectionalLight(0x34d399, 2.4);
    l1.position.set(3, 4, 4);
    scene.add(l1);
    const l2 = new THREE.PointLight(0xd9f5a8, 2.2, 10);
    l2.position.set(-3, -2, 3);
    scene.add(l2);

    const group = new THREE.Group();
    scene.add(group);

    // Outer glass wireframe cube (representing shelf/inventory blocks)
    const boxGeo = new THREE.BoxGeometry(1.45, 1.45, 1.45);
    const edgesGeo = new THREE.EdgesGeometry(boxGeo);
    const edgesMat = new THREE.LineBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.62 });
    group.add(new THREE.LineSegments(edgesGeo, edgesMat));

    // Inner iridescent emerald octahedron core
    const coreGeo = new THREE.OctahedronGeometry(0.76, 0);
    const coreMat = new THREE.MeshPhysicalMaterial({
      color: 0x0f6b56,
      emissive: 0x0a3d31,
      emissiveIntensity: 0.5,
      roughness: 0.15,
      metalness: 0.2,
      clearcoat: 1,
      iridescence: 0.85,
      transparent: true,
      opacity: 0.9,
    });
    const core = new THREE.Mesh(coreGeo, coreMat);
    group.add(core);

    let inView = true;
    const io = new IntersectionObserver(entries => {
      inView = Boolean(entries[0]?.isIntersecting);
    }, { threshold: 0.05 });
    io.observe(container);

    let rafId = 0;
    function animate(now) {
      if (disposed) return;
      rafId = requestAnimationFrame(animate);
      if (!inView || document.hidden) return;
      const t = now * 0.001;
      group.rotation.y = t * 0.45;
      group.rotation.x = Math.sin(t * 0.5) * 0.25 + 0.35;
      core.rotation.y = -t * 0.8;
      core.position.y = Math.sin(t * 1.8) * 0.08;
      renderer.render(scene, camera);
    }
    rafId = requestAnimationFrame(animate);

    cleanup = () => {
      cancelAnimationFrame(rafId);
      io.disconnect();
      boxGeo.dispose(); edgesGeo.dispose(); edgesMat.dispose();
      coreGeo.dispose(); coreMat.dispose();
      renderer.dispose();
    };
  });

  return {
    dispose() { disposed = true; cleanup?.(); },
  };
}

// ---------- 5. Flagship Welcome Entry 3D Isometric Illuminated Lahore City & Live Stock Routes ----------
// Architectural 3D neighborhood city blocks, glowing shop towers, live street route pulses,
// central GPS beacon, Buyer/Seller hover reactivity, and smooth fly-in warp on enter.

export function mountWelcomeShowcase3D(container) {
  if (!container || prefersReducedMotion()) {
    return { setMood() {}, warpOut() {}, dispose() {} };
  }

  let disposed = false;
  let cleanup = null;
  let mood = 'idle'; // 'idle' | 'buyer' | 'seller'
  let warping = false;

  loadThree().then(THREE => {
    if (!THREE || disposed || !container.isConnected) return;
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' });
    } catch {
      return;
    }

    const isMobile = window.innerWidth <= 760;
    const dpr = Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.domElement.className = 'welcome-3d-canvas';
    renderer.domElement.setAttribute('aria-hidden', 'true');
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x061410, 0.042);

    const camera = new THREE.PerspectiveCamera(38, window.innerWidth / window.innerHeight, 0.1, 100);
    const baseCamY = isMobile ? 7.6 : 6.4;
    const baseCamZ = isMobile ? 12.8 : 10.6;
    camera.position.set(0, baseCamY, baseCamZ);

    // Cinematic architectural lighting
    scene.add(new THREE.AmbientLight(0xd1fae5, 0.65));
    const keyLight = new THREE.DirectionalLight(0x34d399, 2.6);
    keyLight.position.set(8, 14, 9);
    scene.add(keyLight);

    const fillLight = new THREE.PointLight(0x2dd4bf, 3.0, 28);
    fillLight.position.set(-7, 5, 6);
    scene.add(fillLight);

    const accentLight = new THREE.PointLight(0xfbbf24, 2.2, 26);
    accentLight.position.set(7, 4, -5);
    scene.add(accentLight);

    const city = new THREE.Group();
    city.position.y = isMobile ? -0.4 : -0.7;
    city.rotation.y = Math.PI * 0.22;
    scene.add(city);

    // 1) Illuminated Architectural Street Grid Base
    const groundGeo = new THREE.PlaneGeometry(24, 24);
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x061c16,
      roughness: 0.85,
      metalness: 0.15,
      transparent: true,
      opacity: 0.88,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.02;
    city.add(ground);

    const gridHelper = new THREE.GridHelper(22, 22, 0x10b981, 0x0b3b2e);
    gridHelper.material.transparent = true;
    gridHelper.material.opacity = 0.45;
    city.add(gridHelper);

    // 2) Architectural 3D Neighborhood Buildings & Highlighted Stocked Shops
    const disposables = [groundGeo, groundMat];
    const baseBldgGeo = new THREE.BoxGeometry(1, 1, 1);
    const edgeBoxGeo = new THREE.EdgesGeometry(baseBldgGeo);
    disposables.push(baseBldgGeo, edgeBoxGeo);

    const regularMat = new THREE.MeshPhysicalMaterial({
      color: 0x0b2a22,
      emissive: 0x041712,
      emissiveIntensity: 0.6,
      roughness: 0.35,
      metalness: 0.25,
      clearcoat: 0.6,
      transparent: true,
      opacity: 0.9,
    });
    const shopMat = new THREE.MeshPhysicalMaterial({
      color: 0x0f6b56,
      emissive: 0x10b981,
      emissiveIntensity: 0.65,
      roughness: 0.18,
      metalness: 0.3,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.94,
    });
    const regularEdgeMat = new THREE.LineBasicMaterial({ color: 0x134e3e, transparent: true, opacity: 0.42 });
    const shopEdgeMat = new THREE.LineBasicMaterial({ color: 0x6ee7b7, transparent: true, opacity: 0.82 });
    disposables.push(regularMat, shopMat, regularEdgeMat, shopEdgeMat);

    const beaconGeo = new THREE.OctahedronGeometry(0.16, 0);
    const beaconMat = new THREE.MeshBasicMaterial({ color: 0x6ee7b7 });
    disposables.push(beaconGeo, beaconMat);

    // Deterministic curated neighborhood skyline around central plaza (0,0)
    const shopTowers = [];
    const shopCoords = [
      [-2.5, -2.5, 1.85], [2.5, -1.5, 2.25], [-3.5, 1.5, 1.65],
      [3.5, 2.5, 2.05], [-1.5, 3.5, 1.55], [1.5, -3.5, 1.95],
      [-4.5, -0.5, 1.45], [4.5, -2.5, 1.75],
    ];
    const shopKeySet = new Set(shopCoords.map(([x, z]) => `${x},${z}`));

    // Surrounding subtle city blocks
    const blockCoords = [
      [-5.5, -4.5, 0.9], [-3.5, -4.5, 1.2], [-1.5, -5.5, 0.8], [0.5, -5.5, 1.1],
      [3.5, -4.5, 1.3], [5.5, -4.5, 0.85], [-5.5, -2.5, 1.1], [-1.5, -2.5, 0.7],
      [0.5, -2.5, 0.95], [5.5, -0.5, 1.2], [-5.5, 1.5, 0.95], [-1.5, 1.5, 0.75],
      [1.5, 1.5, 0.85], [5.5, 1.5, 1.05], [-4.5, 3.5, 1.15], [-2.5, 4.5, 0.8],
      [0.5, 4.5, 1.1], [2.5, 4.5, 0.9], [4.5, 4.5, 1.25], [-3.5, -1.5, 0.65],
      [2.5, 0.5, 0.75], [-0.5, 2.5, 0.7],
    ];

    for (const [bx, bz, bh] of blockCoords) {
      if (shopKeySet.has(`${bx},${bz}`)) continue;
      const w = 0.78 + ((Math.abs(bx * 7 + bz * 3) % 3) * 0.08);
      const d = 0.78 + ((Math.abs(bx * 3 + bz * 5) % 3) * 0.08);
      const m = new THREE.Mesh(baseBldgGeo, regularMat);
      m.scale.set(w, bh, d);
      m.position.set(bx, bh * 0.5, bz);
      city.add(m);

      const e = new THREE.LineSegments(edgeBoxGeo, regularEdgeMat);
      e.scale.set(w, bh, d);
      e.position.copy(m.position);
      city.add(e);
    }

    // Highlighted NearStock Partner Shop Towers + Floating Stock Beacons
    shopCoords.forEach(([sx, sz, sh], idx) => {
      const group = new THREE.Group();
      group.position.set(sx, 0, sz);

      const w = 0.86, d = 0.86;
      const mesh = new THREE.Mesh(baseBldgGeo, shopMat);
      mesh.scale.set(w, sh, d);
      mesh.position.y = sh * 0.5;
      group.add(mesh);

      const edges = new THREE.LineSegments(edgeBoxGeo, shopEdgeMat);
      edges.scale.set(w, sh, d);
      edges.position.y = sh * 0.5;
      group.add(edges);

      const beacon = new THREE.Mesh(beaconGeo, beaconMat);
      beacon.position.y = sh + 0.42;
      group.add(beacon);

      city.add(group);
      shopTowers.push({ group, mesh, edges, beacon, baseH: sh, phase: idx * 0.85 });
    });

    // 3) Central Buyer GPS Location Crystal + Expanding 500m Ground Pulse
    const pinGeo = new THREE.OctahedronGeometry(0.32, 0);
    const pinMat = new THREE.MeshPhysicalMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.9,
      roughness: 0.12,
      metalness: 0.2,
      clearcoat: 1,
    });
    const centerPin = new THREE.Mesh(pinGeo, pinMat);
    centerPin.position.set(0, 0.75, 0);
    city.add(centerPin);
    disposables.push(pinGeo, pinMat);

    const pulseRingGeo = new THREE.RingGeometry(0.45, 0.54, 64);
    const pulseRingMat = new THREE.MeshBasicMaterial({
      color: 0x34d399,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.75,
    });
    const pulseRing = new THREE.Mesh(pulseRingGeo, pulseRingMat);
    pulseRing.rotation.x = -Math.PI / 2;
    pulseRing.position.y = 0.04;
    city.add(pulseRing);
    disposables.push(pulseRingGeo, pulseRingMat);

    // 4) Luminous Street-Grid Route Paths + Real-Time Light Packets
    const routes = [];
    const packetGeo = new THREE.SphereGeometry(0.085, 10, 10);
    const packetMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    const routeLineMat = new THREE.LineBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.68,
    });
    disposables.push(packetGeo, packetMat, routeLineMat);

    shopCoords.forEach(([sx, sz], idx) => {
      // Manhattan-style street path (L-shaped along real city grid roads)
      const turnFirstX = idx % 2 === 0;
      const p0 = new THREE.Vector3(0, 0.06, 0);
      const p1 = turnFirstX ? new THREE.Vector3(sx, 0.06, 0) : new THREE.Vector3(0, 0.06, sz);
      const p2 = new THREE.Vector3(sx, 0.06, sz);
      const path = new THREE.CurvePath();
      path.add(new THREE.LineCurve3(p0, p1));
      path.add(new THREE.LineCurve3(p1, p2));

      const pts = [p0, p1, p2];
      const lGeo = new THREE.BufferGeometry().setFromPoints(pts);
      disposables.push(lGeo);
      city.add(new THREE.Line(lGeo, routeLineMat));

      const packet = new THREE.Mesh(packetGeo, packetMat);
      city.add(packet);
      routes.push({
        packet,
        path,
        offset: idx / shopCoords.length,
        speed: 0.24 + (idx % 3) * 0.05,
      });
    });

    // Pointer parallax
    let px = 0, py = 0;
    const onMove = e => {
      px = (e.clientX / window.innerWidth) * 2 - 1;
      py = (e.clientY / window.innerHeight) * 2 - 1;
    };
    const onResize = () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });

    const moodCfg = {
      idle:   { shopEmissive: new THREE.Color(0x10b981), edge: new THREE.Color(0x6ee7b7), route: new THREE.Color(0x34d399), towerBoost: 1.0, camY: baseCamY, camZ: baseCamZ },
      buyer:  { shopEmissive: new THREE.Color(0x14b8a6), edge: new THREE.Color(0x5eead4), route: new THREE.Color(0x38bdf8), towerBoost: 1.04, camY: baseCamY - 0.55, camZ: baseCamZ - 0.85 },
      seller: { shopEmissive: new THREE.Color(0xd97706), edge: new THREE.Color(0xfcd34d), route: new THREE.Color(0xfbbf24), towerBoost: 1.24, camY: baseCamY - 0.35, camZ: baseCamZ - 0.65 },
    };

    let rafId = 0;
    let entryProg = 0;
    let warpProg = 0;
    let smoothBoost = 1.0;

    function animate(now) {
      if (disposed) return;
      rafId = requestAnimationFrame(animate);
      if (document.hidden) return;

      const t = now * 0.001;
      entryProg = Math.min(1, entryProg + 0.032);
      const easeOut = 1 - Math.pow(1 - entryProg, 3);

      const target = moodCfg[mood] || moodCfg.idle;
      shopMat.emissive.lerp(target.shopEmissive, 0.07);
      shopEdgeMat.color.lerp(target.edge, 0.07);
      beaconMat.color.lerp(target.edge, 0.07);
      routeLineMat.color.lerp(target.route, 0.07);
      smoothBoost += (target.towerBoost - smoothBoost) * 0.08;

      if (warping) {
        warpProg = Math.min(1, warpProg + 0.08);
      }

      const targetCamZ = warping ? target.camZ - warpProg * 6.5 : target.camZ + (1 - easeOut) * 2.8;
      const targetCamY = warping ? target.camY - warpProg * 3.2 : target.camY + (1 - easeOut) * 1.4;
      camera.position.z += (targetCamZ - camera.position.z) * (warping ? 0.16 : 0.07);
      camera.position.y += (targetCamY - py * 0.65 - camera.position.y) * 0.06;
      camera.position.x += (px * 1.35 - camera.position.x) * 0.05;
      camera.lookAt(0, 0.35, 0);

      // Slow dignified architectural turntable
      city.rotation.y += warping ? 0.018 : 0.0022;

      // Central GPS beacon bob + expanding 500m street pulse
      centerPin.position.y = 0.78 + Math.sin(t * 2.4) * 0.1;
      centerPin.rotation.y = t * 1.2;

      const p = (t * 0.45) % 1;
      pulseRing.scale.setScalar(0.5 + p * 8.2);
      pulseRingMat.opacity = (1 - p) * 0.55;

      // Animate shop towers & floating beacons
      for (const st of shopTowers) {
        const h = st.baseH * smoothBoost;
        st.mesh.scale.y = h;
        st.mesh.position.y = h * 0.5;
        st.edges.scale.y = h;
        st.edges.position.y = h * 0.5;
        st.beacon.position.y = h + 0.38 + Math.sin(t * 2.2 + st.phase) * 0.09;
        st.beacon.rotation.y = t * 1.4 + st.phase;
      }

      // Stream glowing delivery/route light packets along city streets
      for (const r of routes) {
        const u = (t * r.speed + r.offset) % 1;
        r.packet.position.copy(r.path.getPointAt(u));
      }

      renderer.render(scene, camera);
    }
    rafId = requestAnimationFrame(animate);

    cleanup = () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('resize', onResize);
      for (const d of disposables) d.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  });

  return {
    setMood(next) { mood = next || 'idle'; },
    warpOut() { warping = true; },
    dispose() { disposed = true; cleanup?.(); },
  };
}

