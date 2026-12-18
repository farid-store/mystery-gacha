"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { Vector3 } from "three";
import type { Group, Mesh } from "three";

type AgentId = "market" | "research" | "strategy" | "risk" | "education" | "lounge";

const zoneTargets: Record<AgentId, [number, number, number]> = {
  market: [-5.8, 1.1, -4.1], research: [5.8, 1.1, -4.1],
  strategy: [-5.8, 1.1, 3.6], risk: [5.8, 1.1, 3.6],
  education: [-2.7, 1.1, 6.2], lounge: [2.7, 1.1, 6.2],
};

function NavigationControls({ focusAgent }: { focusAgent: AgentId | null }) {
  const { camera, gl } = useThree();
  const controls = useRef<OrbitControls | null>(null);
  const desiredTarget = useRef(new Vector3(0, 1.05, 0));
  const cameraOffset = useRef(new Vector3(10, 6.15, 12));
  const desiredCamera = useRef(new Vector3(10, 7.2, 12));
  useEffect(() => {
    const instance = new OrbitControls(camera, gl.domElement);
    instance.target.set(0, 1.05, 0);
    instance.enableDamping = true;
    instance.dampingFactor = 0.06;
    instance.minDistance = 6;
    instance.maxDistance = 17;
    instance.maxPolarAngle = Math.PI * 0.48;
    controls.current = instance;
    cameraOffset.current.copy(camera.position).sub(instance.target);
    return () => { instance.dispose(); controls.current = null; };
  }, [camera, gl]);
  useEffect(() => {
    if (controls.current) cameraOffset.current.copy(camera.position).sub(controls.current.target);
    const next = focusAgent ? zoneTargets[focusAgent] : [0, 1.05, 0];
    desiredTarget.current.set(next[0], next[1], next[2]);
  }, [camera, focusAgent]);
  useFrame(() => {
    const instance = controls.current;
    if (!instance) return;
    instance.target.lerp(desiredTarget.current, 0.045);
    desiredCamera.current.copy(desiredTarget.current).add(cameraOffset.current);
    camera.position.lerp(desiredCamera.current, 0.045);
    instance.update();
  });
  return null;
}

function ZoneBackdrop({ agentId }: { agentId: AgentId }) {
  const palette: Record<AgentId, { accent: string; panel: string; bars: number[] }> = {
    market: { accent: "#6e9bb9", panel: "#172b3d", bars: [0.42, 0.78, 0.58, 1.02, 0.7] },
    research: { accent: "#8c9eb2", panel: "#202c3a", bars: [0.34, 0.48, 0.88, 0.62, 0.96] },
    strategy: { accent: "#b99a68", panel: "#292a2b", bars: [0.7, 0.7, 0.7, 0.7, 0.7] },
    risk: { accent: "#c49a64", panel: "#30271f", bars: [0.9, 0.62, 0.44, 0.3, 0.22] },
    education: { accent: "#9ba9b7", panel: "#202d38", bars: [0.28, 0.48, 0.68, 0.88, 1.08] },
    lounge: { accent: "#a9a08e", panel: "#252b31", bars: [0.48, 0.82, 0.48, 0.82, 0.48] },
  };
  const style = palette[agentId];
  return (
    <group position={[0, 0, -1.02]}>
      <mesh position={[0, 1.55, 0]}><boxGeometry args={[2.48, 2.55, 0.12]} /><meshStandardMaterial color={style.panel} metalness={0.58} roughness={0.38} /></mesh>
      <mesh position={[0, 2.82, 0.07]}><boxGeometry args={[2.48, 0.045, 0.035]} /><meshBasicMaterial color={style.accent} /></mesh>
      <mesh position={[-1.12, 1.55, 0.075]}><boxGeometry args={[0.025, 2.25, 0.025]} /><meshBasicMaterial color={style.accent} transparent opacity={0.72} /></mesh>
      <mesh position={[0, 2.42, 0.085]}><boxGeometry args={[1.72, 0.035, 0.025]} /><meshBasicMaterial color={style.accent} transparent opacity={0.7} /></mesh>
      {style.bars.map((height, index) => (
        <mesh key={index} position={[-0.72 + index * 0.36, 1.02 + height / 2, 0.09]}>
          <boxGeometry args={[0.13, height, 0.035]} />
          <meshStandardMaterial color={style.accent} emissive={style.accent} emissiveIntensity={0.12} metalness={0.35} roughness={0.45} />
        </mesh>
      ))}
      <mesh position={[0.72, 1.02, 0.09]}><torusGeometry args={[0.25, 0.035, 7, 32]} /><meshBasicMaterial color={style.accent} /></mesh>
      <mesh position={[0.72, 1.02, 0.105]}><circleGeometry args={[0.12, 24]} /><meshBasicMaterial color={style.panel} /></mesh>
      <mesh position={[0, 0.35, 0.09]}><boxGeometry args={[1.7, 0.035, 0.025]} /><meshBasicMaterial color={style.accent} transparent opacity={0.5} /></mesh>
      <mesh position={[0, 0.22, 0.09]}><boxGeometry args={[1.1, 0.025, 0.025]} /><meshBasicMaterial color="#8291a0" transparent opacity={0.5} /></mesh>
    </group>
  );
}

function ActivityBeacon() {
  const beacon = useRef<Mesh>(null);
  useFrame((state) => {
    if (!beacon.current) return;
    const pulse = 1 + Math.sin(state.clock.elapsedTime * 2.1) * 0.13;
    beacon.current.scale.setScalar(pulse);
  });
  return (
    <mesh ref={beacon} position={[0, 2.05, 0.1]}>
      <sphereGeometry args={[0.065, 12, 10]} />
      <meshBasicMaterial color="#b99a68" />
    </mesh>
  );
}

function Workstation({ position, rotation = 0, agentId, onSelect }: {
  position: [number, number, number]; rotation?: number; agentId: AgentId; onSelect: (id: AgentId) => void;
}) {
  return (
    <group position={position} rotation={[0, rotation, 0]} onClick={(event) => { event.stopPropagation(); onSelect(agentId); }}>
      <ZoneBackdrop agentId={agentId} />
      <ActivityBeacon />
      <mesh position={[0, 0.08, 0]} receiveShadow>
        <boxGeometry args={[2.55, 0.12, 1.65]} />
        <meshStandardMaterial color={agentId === "market" || agentId === "research" ? "#1d3448" : agentId === "risk" ? "#3b3027" : "#26313d"} metalness={0.58} roughness={0.42} />
      </mesh>
      <mesh position={[0, 0.15, 0.77]}>
        <boxGeometry args={[1.9, 0.025, 0.035]} />
        <meshBasicMaterial color={agentId === "market" || agentId === "research" ? "#6e9bb9" : agentId === "risk" ? "#c49a64" : "#8d9aab"} />
      </mesh>
      <mesh position={[0, 0.78, 0]} castShadow>
        <boxGeometry args={[2.1, 0.12, 0.92]} />
        <meshStandardMaterial color="#253547" metalness={0.68} roughness={0.34} />
      </mesh>
      {[-0.88, 0.88].map((x) => <mesh key={x} position={[x, 0.37, 0]}><boxGeometry args={[0.09, 0.72, 0.78]} /><meshStandardMaterial color="#697687" metalness={0.72} roughness={0.3} /></mesh>)}
      <mesh position={[0, 1.35, -0.22]} rotation={[-0.12, 0, 0]}><boxGeometry args={[1.12, 0.66, 0.08]} /><meshStandardMaterial color="#101c2a" metalness={0.45} roughness={0.22} emissive="#142a3b" emissiveIntensity={0.55} /></mesh>
      <mesh position={[0, 1.35, -0.17]}><boxGeometry args={[0.94, 0.48, 0.012]} /><meshBasicMaterial color="#426078" /></mesh>
      <mesh position={[0, 0.88, 0.18]}><boxGeometry args={[0.58, 0.025, 0.28]} /><meshStandardMaterial color="#b99a68" metalness={0.8} roughness={0.25} /></mesh>
      <group position={[0, 0.02, 0.72]}>
        <mesh position={[0, 0.42, 0]}><capsuleGeometry args={[0.19, 0.48, 4, 8]} /><meshStandardMaterial color="#52677c" metalness={0.42} roughness={0.48} /></mesh>
        <mesh position={[0, 0.86, 0]}><sphereGeometry args={[0.17, 16, 12]} /><meshStandardMaterial color="#b6a58d" roughness={0.7} /></mesh>
        <mesh position={[0, 0.08, 0]}><torusGeometry args={[0.31, 0.018, 6, 28]} /><meshBasicMaterial color="#b99a68" /></mesh>
      </group>
      <mesh position={[0, 1.95, 0.1]}><sphereGeometry args={[0.07, 12, 8]} /><meshBasicMaterial color="#c6a875" /></mesh>
    </group>
  );
}

function CentralCore() {
  const core = useRef<Group>(null);
  useFrame((state, delta) => {
    if (!core.current) return;
    core.current.rotation.y += delta * 0.12;
    core.current.position.y = 1.2 + Math.sin(state.clock.elapsedTime * 0.7) * 0.06;
  });
  return (
    <group ref={core} position={[0, 1.2, 0]}>
      <mesh><cylinderGeometry args={[0.72, 0.9, 1.8, 8]} /><meshStandardMaterial color="#20364a" metalness={0.82} roughness={0.22} /></mesh>
      <mesh position={[0, 0.95, 0]}><cylinderGeometry args={[0.54, 0.54, 0.08, 8]} /><meshStandardMaterial color="#c3a16e" metalness={0.86} roughness={0.2} emissive="#6a4c24" emissiveIntensity={0.28} /></mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[1.18, 0.018, 8, 64]} /><meshBasicMaterial color="#b99a68" transparent opacity={0.8} /></mesh>
      <mesh rotation={[0.4, 0.2, 0.7]}><torusGeometry args={[1.38, 0.012, 8, 64]} /><meshBasicMaterial color="#7190aa" transparent opacity={0.55} /></mesh>
    </group>
  );
}

function Room({ onSelect }: { onSelect: (id: AgentId) => void }) {
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.08, 0]} receiveShadow><planeGeometry args={[22, 18]} /><meshStandardMaterial color="#111d2b" metalness={0.42} roughness={0.62} /></mesh>
      <gridHelper args={[22, 22, "#35485b", "#1c2b3b"]} position={[0, -0.055, 0]} />
      <mesh position={[0, 3.5, -8.7]}><boxGeometry args={[22, 7, 0.22]} /><meshStandardMaterial color="#101a27" metalness={0.48} roughness={0.42} /></mesh>
      <mesh position={[-10.8, 3.5, 0]}><boxGeometry args={[0.22, 7, 17.5]} /><meshStandardMaterial color="#101a27" metalness={0.48} roughness={0.42} /></mesh>
      <mesh position={[10.8, 3.5, 0]}><boxGeometry args={[0.22, 7, 17.5]} /><meshStandardMaterial color="#101a27" metalness={0.48} roughness={0.42} /></mesh>
      <mesh position={[0, 6.9, -1]}><boxGeometry args={[21.5, 0.12, 15.5]} /><meshStandardMaterial color="#26394b" metalness={0.65} roughness={0.32} /></mesh>
      {[-8.5, 8.5].map((x) => <group key={x} position={[x, 2.9, -6.5]}><mesh><boxGeometry args={[0.22, 5.8, 0.22]} /><meshStandardMaterial color="#b99a68" metalness={0.82} roughness={0.25} /></mesh><mesh position={[0, 2.95, 0]}><boxGeometry args={[0.5, 0.08, 0.5]} /><meshStandardMaterial color="#b99a68" metalness={0.82} roughness={0.25} /></mesh></group>)}
      <mesh position={[0, 2.8, -8.55]}><boxGeometry args={[5.8, 2.1, 0.06]} /><meshStandardMaterial color="#1a2a3b" metalness={0.58} roughness={0.28} emissive="#152c40" emissiveIntensity={0.4} /></mesh>
      <mesh position={[0, 2.8, -8.49]}><boxGeometry args={[5.2, 1.55, 0.02]} /><meshBasicMaterial color="#29445c" /></mesh>
      <Workstation position={[-5.8, 0, -4.1]} rotation={0.35} agentId="market" onSelect={onSelect} />
      <Workstation position={[5.8, 0, -4.1]} rotation={-0.35} agentId="research" onSelect={onSelect} />
      <Workstation position={[-5.8, 0, 3.6]} rotation={-0.35} agentId="strategy" onSelect={onSelect} />
      <Workstation position={[5.8, 0, 3.6]} rotation={0.35} agentId="risk" onSelect={onSelect} />
      <Workstation position={[-2.7, 0, 6.2]} rotation={0} agentId="education" onSelect={onSelect} />
      <Workstation position={[2.7, 0, 6.2]} rotation={0} agentId="lounge" onSelect={onSelect} />
      <CentralCore />
    </group>
  );
}

export default function WorldCanvas({ onSelect, focusAgent }: { onSelect: (id: AgentId) => void; focusAgent: AgentId | null }) {
  return (
    <Canvas dpr={[1, 1.35]} camera={{ position: [10, 7.2, 12], fov: 39 }} gl={{ antialias: true, alpha: false }} fallback={<div className="scene-fallback">3D VIEW IS NOT AVAILABLE ON THIS DEVICE</div>} onCreated={({ gl }) => gl.setClearColor("#080e18", 1)}>
      <ambientLight intensity={0.72} />
      <hemisphereLight args={["#9fb5c9", "#111925", 0.8]} />
      <directionalLight position={[4, 9, 5]} intensity={2.2} color="#e6d5b7" />
      <pointLight position={[-5, 3, -4]} intensity={18} color="#426b91" distance={18} />
      <pointLight position={[5, 3, 4]} intensity={12} color="#a17c49" distance={14} />
      <Room onSelect={onSelect} />
      <NavigationControls focusAgent={focusAgent} />
    </Canvas>
  );
}
