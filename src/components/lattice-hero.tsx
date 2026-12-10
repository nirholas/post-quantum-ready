"use client";

import { useEffect, useRef } from "react";

// A slowly turning, slightly perturbed 3D lattice: the "learning with errors" picture behind
// ML-KEM. Points sit near a regular grid with small noise; a few are lit in the brand green and
// pulse as if being sampled. Pure decoration: pointer-events off, paused when hidden or offscreen,
// a single still frame under prefers-reduced-motion, and three.js is loaded only on the client.
export function LatticeHero() {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let disposed = false;
    let cleanup = () => {};

    import("three").then((THREE) => {
      if (disposed) return;
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      let renderer: InstanceType<typeof THREE.WebGLRenderer>;
      try {
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
      } catch {
        return;
      }
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.setClearColor(0x000000, 0);
      host.appendChild(renderer.domElement);
      renderer.domElement.style.width = "100%";
      renderer.domElement.style.height = "100%";

      const scene = new THREE.Scene();
      scene.fog = new THREE.Fog(0xffffff, 9, 22);
      const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
      camera.position.set(0, 0, 14);

      const group = new THREE.Group();
      scene.add(group);

      const N = 7;
      const step = 1.6;
      const half = ((N - 1) * step) / 2;
      const positions: number[] = [];
      const colors: number[] = [];
      const grey = new THREE.Color(0x9a9a9a);
      const green = new THREE.Color(0x0a7f53);
      const rand = mulberry32(203);
      const lit: number[] = [];
      for (let x = 0; x < N; x++)
        for (let y = 0; y < N; y++)
          for (let z = 0; z < N; z++) {
            const noise = () => (rand() - 0.5) * 0.35;
            positions.push(x * step - half + noise(), y * step - half + noise(), z * step - half + noise());
            const isLit = rand() < 0.07;
            if (isLit) lit.push(positions.length / 3 - 1);
            const c = isLit ? green : grey;
            colors.push(c.r, c.g, c.b);
          }

      const pointsGeo = new THREE.BufferGeometry();
      pointsGeo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
      pointsGeo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
      const dot = document.createElement("canvas");
      dot.width = dot.height = 64;
      const ctx = dot.getContext("2d");
      if (ctx) {
        const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
        g.addColorStop(0, "rgba(255,255,255,1)");
        g.addColorStop(0.55, "rgba(255,255,255,1)");
        g.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 64, 64);
      }
      const dotTex = new THREE.CanvasTexture(dot);
      const pointsMat = new THREE.PointsMaterial({
        map: dotTex,
        alphaTest: 0.05,
        size: 0.11,
        vertexColors: true,
        transparent: true,
        opacity: 0.9,
        sizeAttenuation: true,
      });
      group.add(new THREE.Points(pointsGeo, pointsMat));

      const linePos: number[] = [];
      const idx = (x: number, y: number, z: number) => (x * N + y) * N + z;
      const push = (a: number, b: number) => {
        linePos.push(positions[a * 3], positions[a * 3 + 1], positions[a * 3 + 2]);
        linePos.push(positions[b * 3], positions[b * 3 + 1], positions[b * 3 + 2]);
      };
      for (let x = 0; x < N; x++)
        for (let y = 0; y < N; y++)
          for (let z = 0; z < N; z++) {
            if (x + 1 < N) push(idx(x, y, z), idx(x + 1, y, z));
            if (y + 1 < N) push(idx(x, y, z), idx(x, y + 1, z));
            if (z + 1 < N) push(idx(x, y, z), idx(x, y, z + 1));
          }
      const linesGeo = new THREE.BufferGeometry();
      linesGeo.setAttribute("position", new THREE.Float32BufferAttribute(linePos, 3));
      const linesMat = new THREE.LineBasicMaterial({ color: 0xbdbdbd, transparent: true, opacity: 0.22 });
      group.add(new THREE.LineSegments(linesGeo, linesMat));

      const haloGeo = new THREE.BufferGeometry();
      const haloPos = new Float32Array(lit.length * 3);
      lit.forEach((p, i) => haloPos.set(positions.slice(p * 3, p * 3 + 3), i * 3));
      haloGeo.setAttribute("position", new THREE.BufferAttribute(haloPos, 3));
      const haloMat = new THREE.PointsMaterial({ map: dotTex, color: 0x10b981, size: 0.42, transparent: true, opacity: 0.18, depthWrite: false });
      group.add(new THREE.Points(haloGeo, haloMat));

      group.rotation.set(0.5, 0.6, 0);

      const pointer = { x: 0, y: 0 };
      const onPointer = (e: PointerEvent) => {
        pointer.x = e.clientX / window.innerWidth - 0.5;
        pointer.y = e.clientY / window.innerHeight - 0.5;
      };
      window.addEventListener("pointermove", onPointer, { passive: true });

      const resize = () => {
        const w = host.clientWidth;
        const h = host.clientHeight;
        if (!w || !h) return;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.position.z = w < 640 ? 18 : 14;
        camera.updateProjectionMatrix();
      };
      const ro = new ResizeObserver(resize);
      ro.observe(host);
      resize();

      let visible = true;
      const io = new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        if (visible && !reduced) loop();
      });
      io.observe(host);

      let raf = 0;
      const start = performance.now();
      const frame = () => {
        const t = (performance.now() - start) / 1000;
        group.rotation.y += 0.0016;
        group.rotation.x += (0.5 + pointer.y * 0.25 - group.rotation.x) * 0.03;
        group.position.x += (pointer.x * 0.8 - group.position.x) * 0.03;
        haloMat.opacity = 0.14 + Math.sin(t * 1.6) * 0.08;
        renderer.render(scene, camera);
      };
      const loop = () => {
        cancelAnimationFrame(raf);
        if (disposed || !visible || document.hidden) return;
        frame();
        raf = requestAnimationFrame(loop);
      };
      const onVisibility = () => {
        if (!document.hidden && !reduced) loop();
      };
      document.addEventListener("visibilitychange", onVisibility);

      if (reduced) frame();
      else loop();
      host.dataset.ready = "true";

      cleanup = () => {
        cancelAnimationFrame(raf);
        ro.disconnect();
        io.disconnect();
        window.removeEventListener("pointermove", onPointer);
        document.removeEventListener("visibilitychange", onVisibility);
        pointsGeo.dispose();
        linesGeo.dispose();
        haloGeo.dispose();
        pointsMat.dispose();
        linesMat.dispose();
        haloMat.dispose();
        dotTex.dispose();
        renderer.dispose();
        renderer.domElement.remove();
      };
    });

    return () => {
      disposed = true;
      cleanup();
    };
  }, []);

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      className="lattice-hero pointer-events-none absolute inset-x-0 top-0 -z-10 h-[min(100svh,860px)] opacity-0 transition-opacity duration-1000 data-[ready=true]:opacity-100"
    />
  );
}

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
