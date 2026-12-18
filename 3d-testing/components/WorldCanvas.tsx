"use client";

import { Canvas, useFrame } from "@react-three/fiber";
import { useRef } from "react";
import type { Group } from "three";

function FloatingStructure() {
  const group = useRef<Group>(null);

  useFrame((state, delta) => {
    if (!group.current) return;
    group.current.rotation.y += delta * 0.075;
    group.current.position.y = Math.sin(state.clock.elapsedTime * 0.55) * 0.08;
  });

  return (
    <group ref={group}>
      <mesh position={[0, -0.9, 0]} receiveShadow>
        <cylinderGeometry args={[2.45, 2.7, 0.16, 8]} />
        <meshStandardMaterial color="#172536" metalness={0.72} roughness={0.36} />
      </mesh>
      <mesh position={[0, -0.77, 0]}>
        <cylinderGeometry args={[1.9, 2.1, 0.08, 8]} />
        <meshStandardMaterial color="#b28b4e" metalness={0.8} roughness={0.28} />
      </mesh>
      <mesh position={[0, 0.02, 0]} castShadow>
        <boxGeometry args={[1.15, 1.55, 1.15]} />
        <meshStandardMaterial color="#26394b" metalness={0.68} roughness={0.24} />
      </mesh>
      <mesh position={[0, 0.86, 0]} castShadow>
        <boxGeometry args={[0.84, 0.12, 0.84]} />
        <meshStandardMaterial color="#c5a16a" metalness={0.85} roughness={0.2} />
      </mesh>
      {Array.from({ length: 4 }).map((_, index) => {
        const angle = (index / 4) * Math.PI * 2;
        return (
          <group key={index} position={[Math.cos(angle) * 2.05, -0.05, Math.sin(angle) * 2.05]}>
            <mesh castShadow>
              <boxGeometry args={[0.48, 0.9, 0.48]} />
              <meshStandardMaterial color="#30465b" metalness={0.55} roughness={0.32} />
            </mesh>
            <mesh position={[0, 0.48, 0]}>
              <boxGeometry args={[0.34, 0.035, 0.34]} />
              <meshStandardMaterial color="#bd985c" emissive="#5b4525" emissiveIntensity={0.4} />
            </mesh>
          </group>
        );
      })}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.02, 0]}>
        <ringGeometry args={[2.9, 3.02, 64]} />
        <meshBasicMaterial color="#8c7047" transparent opacity={0.7} />
      </mesh>
    </group>
  );
}

function StarField() {
  const points = useRef<Group>(null);
  useFrame((_, delta) => {
    if (points.current) points.current.rotation.y += delta * 0.008;
  });

  return (
    <group ref={points}>
      {Array.from({ length: 70 }).map((_, index) => {
        const x = ((index * 37) % 100) / 18 - 2.75;
        const y = ((index * 19) % 70) / 18 - 1.8;
        const z = -1.8 - ((index * 13) % 35) / 10;
        return (
          <mesh key={index} position={[x, y, z]}>
            <sphereGeometry args={[0.012 + (index % 3) * 0.004, 6, 6]} />
            <meshBasicMaterial color={index % 7 === 0 ? "#c5a16a" : "#8091a5"} />
          </mesh>
        );
      })}
    </group>
  );
}

export default function WorldCanvas() {
  return (
    <Canvas
      dpr={[1, 1.5]}
      camera={{ position: [5.2, 3.2, 7.5], fov: 38 }}
      gl={{ antialias: true, alpha: false }}
      onCreated={({ gl }) => {
        gl.setClearColor("#080e18", 1);
      }}
    >
      <ambientLight intensity={0.8} />
      <directionalLight position={[4, 7, 5]} intensity={2.1} color="#e6d5b7" />
      <pointLight position={[-4, 2, -3]} intensity={15} color="#476b91" distance={12} />
      <FloatingStructure />
      <StarField />
    </Canvas>
  );
}
