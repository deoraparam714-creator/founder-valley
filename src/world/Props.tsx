import { Text } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { Kit } from "./env/kit";
import { KitMeshes } from "./env/KitMeshes";
import { FONTS } from "./fonts";
import { MASK, setGroup } from "./city/collide";
import { OBSTACLES, PROPS } from "./layout";
import { awningTexture, radialTexture } from "./textures";
import { FarCull } from "./city/FarCull";

// The original street's lamps, trees, stalls, parked autos and bus shelter are solid for walkers and drivers.
setGroup(
  "street:obstacles",
  OBSTACLES.map((o) => ({
    t: "circle" as const,
    x: o.x,
    z: o.z,
    r: o.r,
    mask: MASK.both,
  })),
);

const o0 = { uv: 0 as const };

/** A parked Bengaluru auto-rickshaw: green body, yellow cowl, black canvas hood. Built facing +x at the origin. */
function buildAuto(k: Kit) {
  const green = "#2d7444";
  const yellow = "#e2b21c";
  const rb = (w: number, h: number, d: number, r: number) =>
    new RoundedBoxGeometry(w, h, d, 3, r);
  // floor pan + rear passenger tub
  k.add("gloss", rb(2.5, 0.5, 1.32, 0.1), -0.1, 0.66, 0, { color: green });
  k.add("gloss", rb(1.1, 0.72, 1.36, 0.12), -0.75, 1.08, 0, { color: green });
  k.box("paint", 2.4, 0.06, 1.34, -0.1, 0.9, 0, { ...o0, color: "#e8e4da" }); // white pinstripe
  // front cowl + nose
  k.add("gloss", rb(0.6, 1.05, 0.95, 0.16), 1.05, 1.0, 0, { color: yellow });
  k.box("paint", 0.06, 0.5, 0.82, 1.36, 0.75, 0, { ...o0, color: "#1c1c1c" }); // front mudguard shadow line
  k.sphere("bulb", 0.085, 1.37, 1.12, 0, { w: 10, h: 8 });
  k.cyl("steel", 0.1, 0.1, 0.05, 12, 1.36, 1.12, 0, {
    rz: Math.PI / 2,
    color: "#c9ccd0",
  });
  for (const s of [-1, 1])
    k.box("paint", 0.05, 0.08, 0.12, -1.36, 0.8, s * 0.5, {
      ...o0,
      color: "#b3241e",
    }); // tail lights
  // seats
  k.box("fabric", 0.55, 0.12, 1.18, -0.75, 1.5, 0, { ...o0, color: "#2b2422" });
  k.box("fabric", 0.12, 0.5, 1.18, -1.05, 1.75, 0, { ...o0, color: "#2b2422" });
  k.box("fabric", 0.3, 0.1, 0.35, 0.55, 1.4, 0, { ...o0, color: "#2b2422" }); // driver seat
  // handlebar
  k.cyl("steel", 0.02, 0.02, 0.8, 6, 0.85, 1.6, 0, {
    rx: Math.PI / 2,
    color: "#222",
  });
  // windshield frame + pillars
  k.box("glassClear", 0.03, 0.7, 0.98, 0.92, 1.88, 0, { ...o0, rz: -0.12 });
  for (const [px, pz] of [
    [0.84, 0.6],
    [0.84, -0.6],
    [-1.25, 0.64],
    [-1.25, -0.64],
  ])
    k.cyl("steel", 0.03, 0.03, 1.12, 6, px, 1.66, pz, { color: "#1b1b1b" });
  // black canvas hood with a yellow trim stripe
  k.add("fabric", rb(2.35, 0.2, 1.48, 0.09), -0.2, 2.22, 0, {
    color: "#1d1d1f",
  });
  k.box("paint", 2.36, 0.05, 1.49, -0.2, 2.15, 0, { ...o0, color: yellow });
  k.box("fabric", 0.06, 0.92, 1.38, -1.3, 1.72, 0, { ...o0, color: "#1d1d1f" });
  // wheels
  for (const [wx, wz] of [
    [1.08, 0],
    [-0.8, 0.7],
    [-0.8, -0.7],
  ]) {
    k.cyl("rubber", 0.3, 0.3, 0.18, 16, wx, 0.3, wz, {
      rx: Math.PI / 2,
      color: "#161616",
    });
    k.cyl("steel", 0.15, 0.15, 0.19, 12, wx, 0.3, wz, {
      rx: Math.PI / 2,
      color: "#9da1a5",
    });
  }
}

function AutoRickshaw({
  x,
  z,
  rot = 0,
  parts,
}: {
  x: number;
  z: number;
  rot?: number;
  parts: ReturnType<Kit["build"]>;
}) {
  return (
    <group position={[x, 0, z]} rotation={[0, rot, 0]}>
      <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[3.6, 2.0]} />
        <meshBasicMaterial
          color="#000"
          alphaMap={radialTexture()}
          transparent
          opacity={0.5}
          depthWrite={false}
        />
      </mesh>
      <KitMeshes parts={parts} receive={false} />
    </group>
  );
}

/** Push-cart tea stall: timber cart, steel top, kettle on a stove, gas cylinder underneath, striped canopy. */
function buildChai(k: Kit) {
  k.box("wood", 1.7, 0.55, 0.95, 0, 0.95, 0, { color: "#9a6a44", uv: 1 });
  k.box("steel", 1.78, 0.04, 1.02, 0, 1.245, 0, { ...o0, color: "#c2c4c6" });
  for (const px of [-0.6, 0.6]) {
    k.add("rubber", new THREE.TorusGeometry(0.34, 0.04, 6, 18), px, 0.4, 0.5, {
      color: "#222",
    });
    for (let s = 0; s < 4; s++)
      k.cyl("steel", 0.012, 0.012, 0.66, 4, px, 0.4, 0.5, {
        rz: (s * Math.PI) / 4,
        color: "#555",
      });
  }
  k.cyl("steel", 0.02, 0.02, 1.2, 6, 0, 0.4, 0.5, {
    rz: Math.PI / 2,
    color: "#555",
  });
  for (const [px, pz] of [
    [-0.8, -0.42],
    [0.8, -0.42],
    [-0.8, 0.42],
    [0.8, 0.42],
  ])
    k.cyl("steel", 0.025, 0.025, 1.0, 6, px, 1.75, pz, { color: "#3a3a3a" });
  // stove, kettle, glasses
  k.cyl("paint", 0.2, 0.22, 0.12, 14, -0.4, 1.33, 0, { color: "#2e2e33" });
  k.cyl("steel", 0.15, 0.19, 0.26, 14, -0.4, 1.52, 0, { color: "#c9cbce" });
  k.cyl("steel", 0.03, 0.03, 0.18, 6, -0.25, 1.58, 0, {
    rz: -0.9,
    color: "#c9cbce",
  });
  for (const px of [0.15, 0.3, 0.45, 0.6])
    k.cyl("glassClear", 0.045, 0.036, 0.12, 8, px, 1.33, 0.18);
  for (const px of [0.15, 0.3])
    k.cyl("paint", 0.04, 0.034, 0.07, 8, px, 1.31, 0.18, { color: "#b5773d" });
  // gas cylinder under the cart
  k.cyl("gloss", 0.16, 0.16, 0.5, 14, -0.45, 0.42, -0.1, { color: "#b2231e" });
  k.cyl("steel", 0.05, 0.05, 0.08, 8, -0.45, 0.71, -0.1, { color: "#9a9a9a" });
  // board
  k.box("paint", 1.3, 0.36, 0.04, 0, 1.95, 0.5, { ...o0, color: "#f1e6d0" });
  // two plastic stools
  for (const [sx, sz] of [
    [0.9, 0.9],
    [-0.2, 1.05],
  ]) {
    k.cyl("paint", 0.17, 0.2, 0.06, 12, sx, 0.42, sz, { color: "#2f63a8" });
    k.cyl("paint", 0.15, 0.2, 0.4, 12, sx, 0.2, sz, { color: "#2f63a8" });
  }
}

function ChaiCart({ x, z }: { x: number; z: number }) {
  const steam = useRef<THREE.Group>(null!);
  const parts = useMemo(() => {
    const k = new Kit();
    buildChai(k);
    return k.build();
  }, []);
  const canopy = useMemo(() => {
    const t = awningTexture("#b8322f", "#efe6d2").clone();
    t.repeat.set(1, 1);
    t.needsUpdate = true;
    return t;
  }, []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    steam.current.children.forEach((c, i) => {
      const k = (t * 0.45 + i / 3) % 1;
      c.position.y = 1.62 + k * 0.9;
      c.scale.setScalar(0.08 + k * 0.16);
      ((c as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity =
        0.35 * (1 - k);
    });
  });
  return (
    <group position={[x, 0, z]} rotation={[0, 0.25, 0]}>
      <mesh position={[0, 0.02, 0.2]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[2.8, 2.2]} />
        <meshBasicMaterial
          color="#000"
          alphaMap={radialTexture()}
          transparent
          opacity={0.45}
          depthWrite={false}
        />
      </mesh>
      <KitMeshes parts={parts} receive={false} />
      <mesh position={[0, 2.28, 0]} castShadow>
        <boxGeometry args={[2.0, 0.05, 1.2]} />
        <meshStandardMaterial map={canopy} roughness={0.95} />
      </mesh>
      <group ref={steam}>
        {[0, 1, 2].map((i) => (
          <mesh key={i} position={[-0.4, 1.62, 0]}>
            <sphereGeometry args={[1, 8, 6]} />
            <meshBasicMaterial
              color="#f2eee8"
              transparent
              opacity={0.3}
              depthWrite={false}
            />
          </mesh>
        ))}
      </group>
      {/* board (ASCII only: 3D text font is Latin) */}
      <Text
        font={FONTS.display}
        position={[0, 1.95, 0.53]}
        fontSize={0.2}
        color="#8c2f2a"
        anchorX="center"
        anchorY="middle"
      >
        CHAI · RS 15
      </Text>
    </group>
  );
}

export function Props() {
  const autoParts = useMemo(() => {
    const k = new Kit();
    buildAuto(k);
    return k.build();
  }, []);
  return (
    <FarCull>
      {PROPS.autos.map((a, i) => (
        <AutoRickshaw key={i} {...a} parts={autoParts} />
      ))}
      <ChaiCart {...PROPS.chai} />
    </FarCull>
  );
}
