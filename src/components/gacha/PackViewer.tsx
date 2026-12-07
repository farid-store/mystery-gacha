"use client";

import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RARITY_COLOR, RARITY_LABEL, type Rarity } from "@/lib/gacha-constants";

export type ViewerReward = { title: string; rarity: Rarity } | null;

type Props = {
  armed: boolean; // hasil server sudah ada: ketuk paket atau geser segel untuk membuka
  reward: ViewerReward;
  foil: string; // warna foil paket
  autoTearKey: number; // naikkan nilainya untuk merobek otomatis (Enter/Spasi)
  reducedMotion: boolean;
  onTorn: () => void;
  onRevealed: () => void;
};

const SPARKS: Record<Rarity, number> = { common: 40, rare: 90, epic: 150, legendary: 260 };

/* ---------- tekstur prosedural ---------- */

function makeLabelTexture(foil: string) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 768;
  const g = c.getContext("2d")!;
  const grad = g.createLinearGradient(0, 0, 512, 768);
  grad.addColorStop(0, "#1a1a1e");
  grad.addColorStop(0.5, "#16161a");
  grad.addColorStop(1, "#0d0d0f");
  g.fillStyle = grad;
  g.fillRect(0, 0, 512, 768);

  // tint warna foil
  g.globalAlpha = 0.3;
  g.fillStyle = foil;
  g.fillRect(0, 0, 512, 768);

  g.globalAlpha = 0.07;
  g.fillStyle = "#ffffff";
  for (let i = -2; i < 10; i++) {
    g.save();
    g.translate(i * 90, 0);
    g.rotate(0.35);
    g.fillRect(0, -100, 22, 1100);
    g.restore();
  }
  g.globalAlpha = 1;

  g.fillStyle = "rgba(255,255,255,0.12)";
  g.textAlign = "center";
  g.font = "bold 190px system-ui, sans-serif";
  g.fillText("?", 256, 250);

  g.fillStyle = foil;
  g.fillRect(0, 300, 512, 130);
  g.fillStyle = "#ffffff";
  g.font = "bold 58px system-ui, sans-serif";
  g.fillText("MYSTERY", 256, 358);
  g.fillText("GACHA", 256, 414);

  g.fillStyle = "rgba(255,255,255,0.45)";
  g.font = "bold 26px system-ui, sans-serif";
  g.fillText("MYSTERY PACK", 256, 700);

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function makeCrimpBump() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 8;
  const g = c.getContext("2d")!;
  for (let x = 0; x < 256; x += 4) {
    g.fillStyle = (x / 4) % 2 === 0 ? "#ffffff" : "#000000";
    g.fillRect(x, 0, 4, 8);
  }
  return new THREE.CanvasTexture(c);
}

function drawStar(g: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? r : r * 0.45;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const x = cx + Math.cos(a) * rad;
    const y = cy + Math.sin(a) * rad;
    if (i === 0) g.moveTo(x, y);
    else g.lineTo(x, y);
  }
  g.closePath();
  g.fill();
}

function makeCardTexture(title: string, rarity: Rarity) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 768;
  const g = c.getContext("2d")!;
  const color = RARITY_COLOR[rarity];

  const bg = g.createLinearGradient(0, 0, 0, 768);
  bg.addColorStop(0, "#1b1b20");
  bg.addColorStop(1, "#0b0b0d");
  g.fillStyle = bg;
  g.fillRect(0, 0, 512, 768);

  g.strokeStyle = color;
  g.lineWidth = 14;
  g.strokeRect(14, 14, 484, 740);

  g.fillStyle = color;
  g.globalAlpha = 0.18;
  g.beginPath();
  g.arc(256, 300, 170, 0, Math.PI * 2);
  g.fill();
  g.globalAlpha = 1;

  g.textAlign = "center";
  g.font = "bold 40px system-ui, sans-serif";
  g.fillText(RARITY_LABEL[rarity].toUpperCase(), 256, 92);
  drawStar(g, 256, 300, 120);

  g.fillStyle = "#ffffff";
  g.font = "bold 46px system-ui, sans-serif";
  const words = title.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const t = line ? line + " " + w : w;
    if (g.measureText(t).width > 410 && line) {
      lines.push(line);
      line = w;
    } else {
      line = t;
    }
  }
  if (line) lines.push(line);
  lines.slice(0, 3).forEach((l, i) => g.fillText(l, 256, 540 + i * 58));

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/* ---------- geometri kantong foil (bantal) ---------- */

function pillow(w: number, h: number, depth: number, back: boolean) {
  const geo = new THREE.PlaneGeometry(w, h, 24, 36);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i) / (w / 2);
    const v = pos.getY(i) / (h / 2);
    const bulge =
      depth * Math.pow(Math.max(1 - u * u, 0), 0.5) * Math.pow(Math.max(1 - v * v, 0), 0.3);
    pos.setZ(i, back ? -bulge : bulge);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

function Env() {
  const { gl, scene } = useThree();
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env;
    return () => {
      scene.environment = null;
      env.dispose();
      pmrem.dispose();
    };
  }, [gl, scene]);
  return null;
}

// Debu halus yang melayang di latar belakang
function Dust() {
  const ref = useRef<THREE.Points>(null);
  const pos = useMemo(() => {
    const a = new Float32Array(60 * 3);
    for (let i = 0; i < 60; i++) {
      a[i * 3] = (Math.random() - 0.5) * 7;
      a[i * 3 + 1] = (Math.random() - 0.5) * 5;
      a[i * 3 + 2] = -1 - Math.random() * 2;
    }
    return a;
  }, []);
  useFrame((_, delta) => {
    const d = Math.min(delta, 0.05);
    for (let i = 0; i < 60; i++) {
      pos[i * 3 + 1] += d * 0.15;
      if (pos[i * 3 + 1] > 2.6) pos[i * 3 + 1] = -2.6;
    }
    if (ref.current) ref.current.geometry.attributes.position.needsUpdate = true;
  });
  return (
    <points ref={ref} frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[pos, 3]} />
      </bufferGeometry>
      <pointsMaterial color="#ff6b76" size={0.035} transparent opacity={0.5} depthWrite={false} />
    </points>
  );
}

const easeOutCubic = (x: number) => 1 - Math.pow(1 - x, 3);

/* ---------- scene utama ---------- */

function Scene({ armed, reward, foil, autoTearKey, reducedMotion, onTorn, onRevealed }: Props) {
  const root = useRef<THREE.Group>(null);
  const sealGroup = useRef<THREE.Group>(null);
  const sealMat = useRef<THREE.MeshStandardMaterial>(null);
  const gap = useRef<THREE.Mesh>(null);
  const glow = useRef<THREE.PointLight>(null);
  const cardGroup = useRef<THREE.Group>(null);
  const sparks = useRef<THREE.Points>(null);

  const onTornRef = useRef(onTorn);
  const onRevealedRef = useRef(onRevealed);
  const armedRef = useRef(armed);
  onTornRef.current = onTorn;
  onRevealedRef.current = onRevealed;
  armedRef.current = armed;

  const st = useRef({
    p: 0,
    auto: false,
    phase: "closed" as "closed" | "reveal",
    t: 0,
    rx: 0.12,
    ry: -0.35,
    drag: null as null | { mode: "rotate" | "tear"; x: number; y: number; moved: number },
    done: false,
    sparksInit: false,
  });

  const rarity: Rarity = reward?.rarity ?? "common";
  const color = RARITY_COLOR[rarity];

  const label = useMemo(() => makeLabelTexture(foil), [foil]);
  const bump = useMemo(() => makeCrimpBump(), []);
  const frontGeo = useMemo(() => pillow(1.5, 2.1, 0.2, false), []);
  const backGeo = useMemo(() => pillow(1.5, 2.1, 0.2, true), []);
  const cardTex = useMemo(
    () => makeCardTexture(reward?.title ?? "?", reward?.rarity ?? "common"),
    [reward?.title, reward?.rarity]
  );
  const sparkData = useMemo(() => {
    const count = SPARKS[rarity];
    return { count, pos: new Float32Array(count * 3), vel: new Float32Array(count * 3) };
  }, [rarity]);

  useEffect(() => {
    return () => label.dispose();
  }, [label]);

  useEffect(() => {
    return () => bump.dispose();
  }, [bump]);

  useEffect(() => {
    return () => cardTex.dispose();
  }, [cardTex]);

  // Enter / Spasi
  useEffect(() => {
    if (autoTearKey > 0 && armed) st.current.auto = true;
  }, [autoTearKey, armed]);

  useEffect(() => {
    const move = (ev: PointerEvent) => {
      const s = st.current;
      const d = s.drag;
      if (!d) return;
      const dx = ev.clientX - d.x;
      const dy = ev.clientY - d.y;
      d.x = ev.clientX;
      d.y = ev.clientY;
      d.moved += Math.abs(dx) + Math.abs(dy);
      if (d.mode === "rotate") {
        s.ry += dx * 0.01;
        s.rx = THREE.MathUtils.clamp(s.rx + dy * 0.01, -0.7, 0.7);
      } else {
        s.p = THREE.MathUtils.clamp(s.p + dx / 200, 0, 1);
      }
    };
    const up = () => {
      const s = st.current;
      const d = s.drag;
      if (!d) return;
      const tap = d.moved < 8;
      if (s.phase === "closed" && armedRef.current && (tap || (d.mode === "tear" && s.p > 0.75))) {
        s.auto = true; // ketuk paket = robek
      }
      s.drag = null;
    };
    const down = () => {
      // ketuk saat animasi reveal = lewati ke hasil
      if (st.current.phase === "reveal") st.current.t = Math.max(st.current.t, 1.5);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    window.addEventListener("pointerdown", down);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      window.removeEventListener("pointerdown", down);
    };
  }, []);

  const startRotate = (e: ThreeEvent<PointerEvent>) => {
    if (st.current.phase !== "closed") return;
    e.stopPropagation();
    st.current.drag = { mode: "rotate", x: e.nativeEvent.clientX, y: e.nativeEvent.clientY, moved: 0 };
  };

  const startSeal = (e: ThreeEvent<PointerEvent>) => {
    if (st.current.phase !== "closed") return;
    e.stopPropagation();
    st.current.drag = {
      mode: armedRef.current ? "tear" : "rotate",
      x: e.nativeEvent.clientX,
      y: e.nativeEvent.clientY,
      moved: 0,
    };
  };

  useFrame((state, delta) => {
    const s = st.current;
    const d = Math.min(delta, 0.05);
    const g = root.current;
    if (!g) return;
    const time = state.clock.elapsedTime;

    if (s.phase === "closed") {
      if (!s.drag && s.p < 0.02 && !armedRef.current) s.ry += d * 0.25;

      if (s.auto) {
        s.p = Math.min(1, s.p + d * (reducedMotion ? 10 : 1.3));
      } else if (!s.drag && s.p > 0) {
        s.p = Math.max(0, s.p - d * 1.5);
      }

      if (s.p >= 1) {
        s.phase = "reveal";
        s.t = 0;
        onTornRef.current();
      }
    }

    if (sealMat.current) {
      sealMat.current.emissiveIntensity =
        armedRef.current && s.phase === "closed" ? 0.35 + 0.35 * Math.sin(time * 4) : 0;
    }

    const p = s.p;
    if (sealGroup.current) {
      sealGroup.current.rotation.z = p * 1.3;
      sealGroup.current.rotation.y = p * 0.6;
      sealGroup.current.position.y = 1.13 + p * 0.15;
    }
    if (gap.current) {
      gap.current.visible = p > 0.02;
      gap.current.scale.x = Math.max(p, 0.001);
    }

    let wiggle = 0;
    if (s.phase === "closed" && armedRef.current && !s.drag && p < 0.05 && !reducedMotion) {
      wiggle = Math.sin(time * 22) * 0.04 * Math.pow(Math.max(0, Math.sin(time * 2.4)), 3);
      s.ry += (0 - s.ry) * Math.min(1, d * 3);
      s.rx += (0.05 - s.rx) * Math.min(1, d * 3);
    }

    if (s.phase === "reveal") {
      const target = Math.round(s.ry / (Math.PI * 2)) * Math.PI * 2;
      s.ry += (target - s.ry) * Math.min(1, d * 6);
      s.rx += (0 - s.rx) * Math.min(1, d * 6);

      s.t += d * (reducedMotion ? 20 : 1);
      const t = s.t;
      const e = easeOutCubic(Math.min(t / 1.2, 1));

      const card = cardGroup.current;
      if (card) {
        card.visible = true;
        card.position.set(0, 0.6 - 0.5 * e, -0.1 + 1.5 * e);
        card.scale.setScalar(0.6 + 0.9 * e);
        card.rotation.y = (1 - e) * Math.PI * 2;
      }

      const td = Math.max(0, t - 0.4);
      g.position.y = -(td * td) * 6;

      if (glow.current) glow.current.intensity = 0.8 + 4 * Math.max(0, 1 - t / 1.5);

      const sp = sparks.current;
      if (sp && !reducedMotion) {
        const { count, pos, vel } = sparkData;
        if (!s.sparksInit) {
          s.sparksInit = true;
          for (let i = 0; i < count; i++) {
            const a = Math.random() * Math.PI * 2;
            const b = Math.acos(2 * Math.random() - 1);
            const speed = 1 + Math.random() * 2.5;
            pos[i * 3] = 0;
            pos[i * 3 + 1] = 0.8;
            pos[i * 3 + 2] = 0.4;
            vel[i * 3] = Math.sin(b) * Math.cos(a) * speed;
            vel[i * 3 + 1] = Math.cos(b) * speed;
            vel[i * 3 + 2] = Math.sin(b) * Math.sin(a) * speed;
          }
        }
        sp.visible = true;
        for (let i = 0; i < count; i++) {
          vel[i * 3 + 1] -= 1.0 * d;
          pos[i * 3] += vel[i * 3] * d;
          pos[i * 3 + 1] += vel[i * 3 + 1] * d;
          pos[i * 3 + 2] += vel[i * 3 + 2] * d;
        }
        sp.geometry.attributes.position.needsUpdate = true;
        (sp.material as THREE.PointsMaterial).opacity = Math.max(0, 1 - t / 2.4);
      }

      if (t >= 1.8 && !s.done) {
        s.done = true;
        onRevealedRef.current();
      }
    } else if (glow.current) {
      glow.current.intensity = reward ? p * 3 : 0;
    }

    g.rotation.set(s.rx, s.ry, wiggle);
  });

  return (
    <>
      <group ref={root}>
        <mesh geometry={frontGeo} onPointerDown={startRotate}>
          <meshStandardMaterial map={label} metalness={0.85} roughness={0.3} side={THREE.DoubleSide} />
        </mesh>
        <mesh geometry={backGeo} onPointerDown={startRotate}>
          <meshStandardMaterial map={label} metalness={0.85} roughness={0.3} side={THREE.DoubleSide} />
        </mesh>

        <mesh position={[0, -1.13, 0]} onPointerDown={startRotate}>
          <boxGeometry args={[1.56, 0.16, 0.07]} />
          <meshStandardMaterial color="#c9c9d0" metalness={1} roughness={0.35} bumpMap={bump} bumpScale={2} />
        </mesh>

        <mesh ref={gap} position={[0, 1.07, 0.02]}>
          <boxGeometry args={[1.44, 0.05, 0.16]} />
          <meshBasicMaterial color="#050506" />
        </mesh>

        <group ref={sealGroup} position={[-0.78, 1.13, 0]}>
          <mesh position={[0.78, 0, 0]}>
            <boxGeometry args={[1.56, 0.16, 0.07]} />
            <meshStandardMaterial
              ref={sealMat}
              color="#c9c9d0"
              metalness={1}
              roughness={0.35}
              bumpMap={bump}
              bumpScale={2}
              emissive={foil}
              emissiveIntensity={0}
            />
          </mesh>
          <mesh position={[0.78, 0, 0]} onPointerDown={startSeal}>
            <boxGeometry args={[1.7, 0.45, 0.3]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
        </group>

        <pointLight ref={glow} position={[0, 1.1, 0.4]} intensity={0} color={color} distance={6} />
      </group>

      <group ref={cardGroup} visible={false}>
        <mesh>
          <planeGeometry args={[1, 1.5]} />
          <meshStandardMaterial map={cardTex} emissive={color} emissiveIntensity={0.1} side={THREE.DoubleSide} />
        </mesh>
      </group>

      <points ref={sparks} visible={false} frustumCulled={false}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[sparkData.pos, 3]} />
        </bufferGeometry>
        <pointsMaterial
          color={color}
          size={0.07}
          transparent
          opacity={1}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </points>

      <Dust />
    </>
  );
}

export default function PackViewer(props: Props) {
  return (
    <div style={{ width: "100%", height: "100%", touchAction: "none", cursor: "grab" }}>
      <Canvas camera={{ position: [0, 0, 5.2], fov: 40 }} dpr={[1, 2]} gl={{ antialias: true, alpha: true }}>
        <Env />
        <ambientLight intensity={0.35} />
        <directionalLight position={[3, 4, 5]} intensity={1.4} />
        <Scene {...props} />
      </Canvas>
    </div>
  );
}
