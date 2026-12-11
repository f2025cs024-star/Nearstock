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
