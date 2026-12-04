import { useEffect, useRef } from "react";
import * as THREE from "three";

/** Converts a CSS color token (oklch etc.) to a THREE.Color via a 1px canvas. */
function tokenColor(name: string, fallback: string) {
  const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
  const c = document.createElement("canvas");
  c.width = c.height = 1;
  const ctx = c.getContext("2d");
  if (!ctx) return new THREE.Color(fallback);
  ctx.fillStyle = raw;
  ctx.fillRect(0, 0, 1, 1);
  const d = ctx.getImageData(0, 0, 1, 1).data;
  return new THREE.Color((d[0] ?? 0) / 255, (d[1] ?? 0) / 255, (d[2] ?? 0) / 255);
}

export default function ZyronGlobe({ className }: { className?: string }) {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const electric = tokenColor("--electric", "#3b8cff");
    const cyan = tokenColor("--cyan", "#3fd8ee");
    const violet = tokenColor("--violet", "#9a6bff");

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    host.appendChild(renderer.domElement);
    renderer.domElement.style.display = "block";

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
    camera.position.set(0, 0, 12.5);

    const world = new THREE.Group();
    world.rotation.z = 0.32;
    scene.add(world);

    // Core sphere: dark with fresnel rim
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(2, 64, 64),
      new THREE.ShaderMaterial({
        uniforms: { cA: { value: electric }, cB: { value: violet } },
        vertexShader: `varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix*vec4(position,1.); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
        fragmentShader: `uniform vec3 cA; uniform vec3 cB; varying vec3 vN; varying vec3 vV; void main(){ float f = pow(1.-max(dot(vN,vV),0.),2.5); vec3 base = mix(cA,cB,vN.y*.5+.5)*0.06; gl_FragColor = vec4(base + mix(cA,cB,.35)*f*1.1, 1.); }`,
      }),
    );
    world.add(core);

    // Atmosphere halo
    const halo = new THREE.Mesh(
      new THREE.SphereGeometry(2.35, 48, 48),
      new THREE.ShaderMaterial({
        uniforms: { c: { value: cyan } },
        vertexShader: `varying vec3 vN; void main(){ vN = normalize(normalMatrix*normal); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
        fragmentShader: `uniform vec3 c; varying vec3 vN; void main(){ float i = pow(0.62 - dot(vN, vec3(0.,0.,1.)), 3.); gl_FragColor = vec4(c, clamp(i,0.,1.)*0.6); }`,
        side: THREE.BackSide,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
      }),
    );
    scene.add(halo);

    // Surface dots (fibonacci sphere), brighter on pseudo-continents
    const N = 4200;
    const pos = new Float32Array(N * 3);
    const col = new Float32Array(N * 3);
    const tmp = new THREE.Color();
    for (let i = 0; i < N; i++) {
      const y = 1 - (i / (N - 1)) * 2;
      const r = Math.sqrt(1 - y * y);
      const th = i * Math.PI * (3 - Math.sqrt(5));
      const x = Math.cos(th) * r, z = Math.sin(th) * r;
      const land = Math.sin(x * 4.1 + 1.3) * Math.cos(y * 3.3) + Math.sin(z * 5.2 - y * 2.1) * 0.7;
      const s = 2.02;
      pos.set([x * s, y * s, z * s], i * 3);
      tmp.copy(land > 0.35 ? cyan : electric).multiplyScalar(land > 0.35 ? 1 : 0.35);
      col.set([tmp.r, tmp.g, tmp.b], i * 3);
    }
    const dotsGeo = new THREE.BufferGeometry();
    dotsGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    dotsGeo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    const dots = new THREE.Points(dotsGeo, new THREE.PointsMaterial({ size: 0.028, vertexColors: true, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }));
    world.add(dots);

    // Data rings with orbiting packets
    const ringDefs = [
      { radius: 2.75, color: electric, tilt: [1.2, 0, 0.2], speed: 0.35 },
      { radius: 3.15, color: cyan, tilt: [1.75, 0.5, -0.4], speed: -0.25 },
      { radius: 3.6, color: violet, tilt: [1.05, -0.6, 0.7], speed: 0.18 },
    ] as const;
    const rings = ringDefs.map((d) => {
      const g = new THREE.Group();
      g.rotation.set(d.tilt[0], d.tilt[1], d.tilt[2]);
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(d.radius, 0.006, 8, 220),
        new THREE.MeshBasicMaterial({ color: d.color, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending }),
      );
      g.add(ring);
      const M = 90;
      const pp = new Float32Array(M * 3);
      for (let i = 0; i < M; i++) {
        const a = (i / M) * Math.PI * 2;
        pp.set([Math.cos(a) * d.radius, Math.sin(a) * d.radius, 0], i * 3);
      }
      const pg = new THREE.BufferGeometry();
      pg.setAttribute("position", new THREE.BufferAttribute(pp, 3));
      const packets = new THREE.Points(pg, new THREE.PointsMaterial({ color: d.color, size: 0.05, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
      g.add(packets);
      // bright comet head
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 12), new THREE.MeshBasicMaterial({ color: d.color }));
      head.position.set(d.radius, 0, 0);
      const spinner = new THREE.Group();
      spinner.add(head);
      g.add(spinner);
      scene.add(g);
      return { g, packets, spinner, speed: d.speed };
    });

    // Starfield
    const S = 600;
    const sp = new Float32Array(S * 3);
    for (let i = 0; i < S; i++) sp.set([(Math.random() - 0.5) * 40, (Math.random() - 0.5) * 30, -10 - Math.random() * 15], i * 3);
    const sg = new THREE.BufferGeometry();
    sg.setAttribute("position", new THREE.BufferAttribute(sp, 3));
    scene.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: cyan, size: 0.04, transparent: true, opacity: 0.5 })));

    const resize = () => {
      const w = host.clientWidth || 1, h = host.clientHeight || 1;
      renderer.setSize(w, h, false);
      renderer.domElement.style.width = "100%";
      renderer.domElement.style.height = "100%";
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(host);

    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    const onMove = (e: PointerEvent) => {
      pointer.tx = (e.clientX / window.innerWidth - 0.5) * 2;
      pointer.ty = (e.clientY / window.innerHeight - 0.5) * 2;
    };
    window.addEventListener("pointermove", onMove);

    let visible = true;
    const io = new IntersectionObserver(([en]) => { visible = !!en?.isIntersecting; });
    io.observe(host);

    let last = performance.now();
    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const now = performance.now(); const dt = Math.min((now - last) / 1000, 0.05); last = now;
      if (!visible) return;
      const k = 1 - Math.exp(-3 * dt);
      pointer.x += (pointer.tx - pointer.x) * k;
      pointer.y += (pointer.ty - pointer.y) * k;
      const m = reduced ? 0 : 1;
      world.rotation.y += dt * 0.12 * m;
      scene.rotation.y = pointer.x * 0.25;
      scene.rotation.x = pointer.y * 0.15;
      for (const r of rings) {
        r.packets.rotation.z += dt * r.speed * m;
        r.spinner.rotation.z += dt * r.speed * 2.2 * m;
      }
      renderer.render(scene, camera);
    };
    tick();
    host.dataset["sceneReady"] = "true";

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener("pointermove", onMove);
      scene.traverse((o) => {
        const mesh = o as THREE.Mesh;
        mesh.geometry?.dispose();
        const mat = mesh.material as THREE.Material | undefined;
        mat?.dispose();
      });
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  return <div ref={hostRef} className={className} aria-hidden="true" />;
}
