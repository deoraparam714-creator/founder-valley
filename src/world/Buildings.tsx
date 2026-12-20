import { Text } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { hashStr, mulberry32 } from "../game/rng";
import { Kit } from "./env/kit";
import { KitMeshes } from "./env/KitMeshes";
import { FONTS } from "./fonts";
import { BUILDINGS, DOORS, FRONT_Z } from "./layout";
import { player } from "./playerState";
import { Foliage, type Leaf } from "./Street";
import { awningTexture } from "./textures";
import { FarCull } from "./city/FarCull";

const F = FRONT_Z; // front face z

/** GTA-style mission marker floating in front of each door. */
function DoorMarker({
  x,
  color,
  label,
}: {
  x: number;
  color: string;
  label: string;
}) {
  const gem = useRef<THREE.Mesh>(null!);
  const ring = useRef<THREE.Mesh>(null!);
  const ringMat = useRef<THREE.MeshBasicMaterial>(null!);
  const labelRef = useRef<THREE.Group>(null!);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    gem.current.rotation.y = t * 1.4;
    gem.current.position.y = 2.95 + Math.sin(t * 2) * 0.1;
    const p = (t * 0.8) % 1;
    ring.current.scale.setScalar(0.6 + p * 1.1);
    ringMat.current.opacity = 0.55 * (1 - p);
    const near = Math.hypot(player.pos.x - x, player.pos.z - (F + 0.75)) < 5;
    const target = near ? 1 : 0;
    labelRef.current.scale.setScalar(
      THREE.MathUtils.lerp(labelRef.current.scale.x, target, 0.15),
    );
  });
  return (
    <group position={[x, 0, F + 0.8]}>
      <mesh ref={gem}>
        <octahedronGeometry args={[0.32, 0]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={2.2}
          toneMapped={false}
        />
      </mesh>
      <mesh ref={ring} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]}>
        <ringGeometry args={[0.7, 0.85, 40]} />
        <meshBasicMaterial
          ref={ringMat}
          color={color}
          transparent
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.035, 0]}>
        <circleGeometry args={[0.7, 32]} />
        <meshBasicMaterial
          color={color}
          transparent
          opacity={0.18}
          depthWrite={false}
        />
      </mesh>
      <group ref={labelRef} position={[0, 3.5, 0.3]} scale={0}>
        <Text
          font={FONTS.sans}
          fontSize={0.26}
          color="#fff4e6"
          outlineWidth={0.018}
          outlineColor="#1b1530"
          anchorX="center"
          letterSpacing={0.12}
        >
          {label}
        </Text>
      </group>
    </group>
  );
}

/** Seated / standing silhouettes seen through a lit shopfront. */
function addFigure(
  k: Kit,
  x: number,
  y: number,
  z: number,
  seated: boolean,
  color = "#3c3029",
) {
  const by = seated ? y + 0.75 : y + 1.05;
  k.box("paint", 0.42, seated ? 0.55 : 0.75, 0.22, x, by, z, { color, uv: 0 });
  k.sphere("paint", 0.14, x, by + (seated ? 0.43 : 0.53), z, {
    color,
    w: 8,
    h: 6,
  });
}

/** Gable roof of Mangalore tiles over a w × d box (ridge along x). */
function addGableRoof(
  k: Kit,
  cx: number,
  h: number,
  cz: number,
  w: number,
  d: number,
  rise: number,
  wallColor: string,
) {
  const run = d / 2 + 0.55;
  const ang = Math.atan2(rise, d / 2);
  const slope = run / Math.cos(ang);
  for (const s of [1, -1]) {
    const yc = h + rise - (run / 2) * (rise / (d / 2)) + 0.06;
    k.box("roofTile", w + 0.9, 0.12, slope, cx, yc, cz + (s * run) / 2, {
      rx: s * ang,
      uv: 2,
    });
  }
  k.box("wood", w + 0.9, 0.18, 0.12, cx, h - 0.15, cz + run - 0.02, {
    color: "#6b4a30",
    uv: 1,
  }); // fascia
  // gable ends
  const tri = new THREE.Shape();
  tri.moveTo(-d / 2, 0);
  tri.lineTo(d / 2, 0);
  tri.lineTo(0, rise);
  tri.closePath();
  for (const sx of [-1, 1]) {
    const g = new THREE.ExtrudeGeometry(tri, {
      depth: 0.2,
      bevelEnabled: false,
    });
    g.translate(0, 0, -0.1);
    k.add("plaster", g, cx + sx * (w / 2 - 0.1), h, cz, {
      ry: Math.PI / 2,
      color: wallColor,
    });
  }
}

// ------------------------------------------------------------------ Kaapi Katte (coffee)

function buildCoffee(k: Kit, rand: () => number) {
  const b = BUILDINGS.coffee;
  const cx = b.x;
  const cz = F - b.d / 2;
  const doorX = DOORS[0].x;
  const wall = "#ece2cc";
  k.box("plaster", b.w, b.h, b.d, cx, b.h / 2, cz, { color: wall, uOff: 0.3 });
  // exposed-brick upper band and a dark plinth
  k.box("brick", b.w - 0.02, 2.9, 0.06, cx, 4.95, F + 0.02, { uv: 1.2 });
  k.box("concrete", b.w + 0.04, 0.4, 0.1, cx, 0.2, F + 0.03, {
    color: "#6c655c",
  });
  k.box("plaster", b.w + 0.1, 0.22, 0.26, cx, 3.45, F + 0.1, {
    color: "#d9cdb2",
  });
  addGableRoof(k, cx, b.h, cz, b.w, b.d, 1.9, wall);
  // chimney
  k.box("brick", 0.6, 1.6, 0.6, cx + 3.2, b.h + 1.3, cz + 1.2, { uv: 1.2 });
  // storefront: lit interior behind clear glass, timber frame and mullions
  const wx = cx - 2.2;
  k.box("shopGlow", 4.5, 2.1, 0.04, wx, 1.55, F + 0.01);
  addFigure(k, wx - 1.2, 0, F + 0.05, true, "#4b3a30");
  addFigure(k, wx + 0.9, 0, F + 0.05, true, "#35302c");
  k.box("wood", 4.4, 0.06, 0.3, wx, 1.05, F + 0.12, {
    color: "#7a5434",
    uv: 1,
  }); // counter ledge
  k.box("glassClear", 4.5, 2.1, 0.02, wx, 1.55, F + 0.1, { uv: 0 });
  for (const [w, h, x, y] of [
    [4.7, 0.12, wx, 2.66],
    [4.7, 0.12, wx, 0.44],
    [0.12, 2.3, wx - 2.3, 1.55],
    [0.12, 2.3, wx + 2.3, 1.55],
    [0.08, 2.1, wx - 0.75, 1.55],
    [0.08, 2.1, wx + 0.75, 1.55],
  ] as [number, number, number, number][])
    k.box("wood", w, h, 0.1, x, y, F + 0.1, { color: "#5c3d24", uv: 1 });
  // door: timber frame, glazed leaf
  k.box("wood", 1.5, 2.6, 0.1, doorX, 1.3, F + 0.05, {
    color: "#5c3d24",
    uv: 1,
  });
  k.box("shopGlow", 1.1, 1.9, 0.04, doorX, 1.38, F + 0.11);
  k.box("glassClear", 1.1, 1.9, 0.02, doorX, 1.38, F + 0.14, { uv: 0 });
  k.box("steel", 0.04, 0.4, 0.06, doorX + 0.42, 1.2, F + 0.17, {
    color: "#b8a070",
    uv: 0,
  });
  // menu board by the door
  k.box("wood", 0.75, 1.0, 0.05, doorX + 1.35, 1.5, F + 0.05, {
    color: "#5c3d24",
    uv: 1,
  });
  k.box("paint", 0.65, 0.88, 0.02, doorX + 1.35, 1.5, F + 0.09, {
    color: "#22282a",
    uv: 0,
  });
  // wall lamps flanking the sign
  for (const dx of [-4.2, 4.2]) {
    k.box("steel", 0.06, 0.06, 0.35, cx + dx, 5.25, F + 0.18, {
      color: "#2f2a26",
      uv: 0,
    });
    k.sphere("bulb", 0.1, cx + dx, 5.18, F + 0.36, { w: 8, h: 6 });
  }
  // signboard (lightbox in a timber frame)
  k.box("wood", 7.4, 1.45, 0.16, cx, 4.6, F + 0.1, { color: "#4a2e1c", uv: 1 });
  k.box("sign", 7.1, 1.2, 0.1, cx, 4.6, F + 0.17, { color: "#3a2216" });
  // café tables + plastic chairs on the footpath (obstacles at x -19.6 / -17.2, z -2.8)
  for (const tx of [cx - 3.6, cx - 1.2]) {
    const tz = F + 2.2;
    k.cyl("steel", 0.45, 0.45, 0.05, 18, tx, 0.75, tz, { color: "#c8c8c4" });
    k.cyl("steel", 0.04, 0.04, 0.72, 6, tx, 0.38, tz, { color: "#555" });
    k.cyl("steel", 0.22, 0.25, 0.03, 10, tx, 0.02, tz, { color: "#555" });
    for (const s of [-1, 1]) {
      const chair = rand() < 0.5 ? "#b8312f" : "#e9e6dc";
      const chx = tx + s * 0.62;
      k.box("paint", 0.42, 0.05, 0.42, chx, 0.45, tz, { color: chair, uv: 0 });
      k.box("paint", 0.05, 0.42, 0.42, chx + s * 0.2, 0.68, tz, {
        color: chair,
        uv: 0,
        rz: s * 0.12,
      });
      for (const [lx, lz] of [
        [-0.17, -0.17],
        [0.17, -0.17],
        [-0.17, 0.17],
        [0.17, 0.17],
      ])
        k.box("paint", 0.04, 0.45, 0.04, chx + lx, 0.22, tz + lz, {
          color: chair,
          uv: 0,
        });
    }
    k.cyl("paint", 0.04, 0.035, 0.08, 8, tx + 0.15, 0.82, tz + 0.1, {
      color: "#e9dfc9",
    }); // tumbler
  }
}

// ------------------------------------------------------------------ Jugaad Labs (cowork in an old shed)

function buildCowork(k: Kit) {
  const b = BUILDINGS.cowork;
  const cx = b.x;
  const cz = F - b.d / 2;
  const clad = "#7f8f86";
  k.box("metalV", b.w, b.h, b.d, cx, b.h / 2, cz, { color: clad, uv: 2.4 });
  // brick ground-floor front
  k.box("brick", b.w - 0.02, 3.4, 0.08, cx, 1.7, F + 0.03, { uv: 1.2 });
  k.box("concrete", b.w + 0.1, 0.25, 0.3, cx, 3.45, F + 0.12, {
    color: "#8a877f",
  });
  // sawtooth north-light roof
  for (const x of [-4.3, 0, 4.3]) {
    const run = 4.3;
    k.box(
      "metalV",
      run / Math.cos(0.42) + 0.1,
      0.08,
      b.d - 0.2,
      cx + x - 0.05,
      b.h + 0.95,
      cz,
      { rz: 0.42, color: "#6d7b74", uv: 2.4 },
    );
    k.box(
      "glass",
      0.08,
      1.75,
      b.d - 0.4,
      cx + x + run / 2 - 0.1,
      b.h + 0.9,
      cz,
      { uv: 0 },
    );
    k.box(
      "steel",
      0.12,
      1.9,
      0.12,
      cx + x + run / 2 - 0.1,
      b.h + 0.95,
      F - 0.2,
      { color: "#3d4448", uv: 0 },
    );
  }
  // upper floor: big steel-framed industrial windows
  for (const [i, x] of [-4.4, -1.47, 1.47, 4.4].entries()) {
    const lit = i !== 2;
    k.box("paint", 2.5, 1.9, 0.1, cx + x, 6.4, F + 0.04, {
      color: "#2e3437",
      uv: 0,
    });
    k.box(lit ? "glassLit" : "glass", 2.3, 1.7, 0.06, cx + x, 6.4, F + 0.08, {
      color: lit ? "#d9f1ff" : "#ffffff",
      uv: 0,
    });
    for (const dx of [-0.58, 0, 0.58])
      k.box("steel", 0.04, 1.7, 0.04, cx + x + dx, 6.4, F + 0.12, {
        color: "#2a2f32",
        uv: 0,
      });
    k.box("steel", 2.3, 0.04, 0.04, cx + x, 6.6, F + 0.12, {
      color: "#2a2f32",
      uv: 0,
    });
    k.box("concrete", 2.6, 0.08, 0.3, cx + x, 5.38, F + 0.12, {
      color: "#8a877f",
      uv: 2,
    });
  }
  // roll-up door, half open, warm interior
  k.box("steel", 4.9, 0.3, 0.3, cx, 3.95, F + 0.12, {
    color: "#4b5357",
    uv: 0,
  });
  for (const s of [-1, 1])
    k.box("steel", 0.14, 3.8, 0.14, cx + s * 2.37, 1.9, F + 0.08, {
      color: "#4b5357",
      uv: 0,
    });
  k.box("shopGlow", 4.6, 1.6, 0.04, cx, 0.8, F + 0.02);
  addFigure(k, cx - 1.3, 0, F + 0.06, true, "#2f3336");
  addFigure(k, cx + 0.6, 0, F + 0.06, false, "#383028");
  k.box("wood", 2.2, 0.06, 0.5, cx - 0.9, 0.78, F + 0.1, {
    color: "#8a6a48",
    uv: 1,
  }); // desk edge
  k.box("metalH", 4.6, 2.2, 0.08, cx, 2.7, F + 0.07, {
    color: "#c9d0cf",
    uv: 1.2,
  });
  // lightbox sign
  k.box("steel", 6.8, 1.4, 0.16, cx, 4.75, F + 0.1, {
    color: "#2b3336",
    uv: 0,
  });
  k.box("sign", 6.6, 1.22, 0.1, cx, 4.75, F + 0.16, { color: "#163533" });
  // downpipes and an AC outdoor unit
  for (const s of [-1, 1])
    k.cyl(
      "paint",
      0.06,
      0.06,
      b.h,
      8,
      cx + s * (b.w / 2 - 0.25),
      b.h / 2,
      F + 0.12,
      { color: "#5b6266" },
    );
  k.box("paint", 0.85, 0.6, 0.32, cx + 5.4, 5.2, F + 0.18, {
    color: "#d9d8d2",
    uv: 0,
  });
  // bike rack (obstacle at x 4.9, z -3.6)
  for (const x of [4.2, 4.9, 5.6]) {
    k.add(
      "steel",
      new THREE.TorusGeometry(0.35, 0.03, 6, 16, Math.PI),
      cx + x,
      0.02,
      F + 1.4,
      { color: "#9aa0a4" },
    );
  }
}

// ------------------------------------------------------------------ Kaveri Ridge Capital (glass tower)

function buildVC(k: Kit, leaves: Leaf[], rand: () => number) {
  const b = BUILDINGS.vc;
  const cx = b.x;
  const cz = F - b.d / 2;
  const baseH = 3.4;
  // curtain wall above a granite podium; one texture tile = 4 panels (10.2 units) × 8 floors (12.8 units)
  k.box("curtain", b.w, b.h - baseH, b.d, cx, baseH + (b.h - baseH) / 2, cz, {
    uv: [10.2, 12.8],
    uOff: 0.04,
  });
  k.box("granite", b.w + 0.2, baseH, b.d + 0.2, cx, baseH / 2, cz, {
    color: "#5e5954",
    uv: 2.5,
  });
  k.box("granite", b.w + 0.3, 0.3, b.d + 0.3, cx, baseH + 0.15, cz, {
    color: "#3d3a37",
    uv: 2.5,
  });
  // aluminium fins
  for (let i = 0; i <= 4; i++) {
    const x = cx - b.w / 2 + (i * b.w) / 4;
    k.box(
      "steel",
      0.1,
      b.h - baseH - 0.3,
      0.35,
      x,
      baseH + (b.h - baseH) / 2,
      F + 0.17,
      { color: "#b5b9bc", uv: 0 },
    );
  }
  // crown + roof plant
  k.box("steel", b.w + 0.2, 0.9, b.d + 0.2, cx, b.h + 0.45, cz, {
    color: "#9da2a6",
    uv: 0,
  });
  k.box("concrete", 4, 1.6, 3.5, cx - 2, b.h + 1.6, cz - 1, {
    color: "#8c8a86",
  });
  // lobby: glass doors in a bronze frame, lit
  k.box("shopGlow", 5.2, 2.9, 0.04, cx, 1.5, F + 0.11);
  addFigure(k, cx + 1.6, 0, F + 0.15, false, "#2c2b2e");
  k.box("glassClear", 5.2, 2.9, 0.02, cx, 1.5, F + 0.2, { uv: 0 });
  for (const x of [-2.6, -1.3, 0, 1.3, 2.6])
    k.box("steel", 0.08, 2.95, 0.08, cx + x, 1.5, F + 0.22, {
      color: "#8a6a3a",
      uv: 0,
    });
  k.box("steel", 5.3, 0.1, 0.1, cx, 2.98, F + 0.22, {
    color: "#8a6a3a",
    uv: 0,
  });
  // canopy + columns (obstacles at ±3.1, z -3.2)
  k.box("steel", 6.4, 0.42, 2.1, cx, 3.55, F + 1.0, {
    color: "#2a2c30",
    uv: 0,
  });
  k.box("bulb", 5.8, 0.02, 1.6, cx, 3.33, F + 1.0, { uv: 0 });
  for (const x of [-3.1, 3.1])
    k.cyl("granite", 0.18, 0.18, 3.5, 14, cx + x, 1.75, F + 1.8, {
      color: "#d9d2c6",
      uv: 2,
    });
  // planters with clipped shrubs (obstacles at ±4.4, z -3.4)
  for (const x of [-4.4, 4.4]) {
    k.box("granite", 1.0, 0.8, 1.0, cx + x, 0.4, F + 1.6, {
      color: "#cfc7ba",
      uv: 2,
    });
    k.box("concrete", 0.9, 0.04, 0.9, cx + x, 0.81, F + 1.6, {
      color: "#4a3a2c",
      uv: 2,
    });
    for (let i = 0; i < 4; i++)
      leaves.push({
        x: cx + x + (rand() - 0.5) * 0.4,
        y: 1.1 + i * 0.28,
        z: F + 1.6 + (rand() - 0.5) * 0.4,
        s: 0.48 - i * 0.07,
        c: new THREE.Color().setHSL(0.3, 0.42, 0.22 + rand() * 0.05),
      });
  }
  // antenna mast
  k.cyl("steel", 0.06, 0.1, 4, 6, cx + 2.5, b.h + 2, cz + 4, {
    color: "#7d8287",
  });
}

// ------------------------------------------------------------------ assembly

function CoffeeSteam() {
  const b = BUILDINGS.coffee;
  const steam = useRef<THREE.Group>(null!);
  useFrame(({ clock }) => {
    steam.current.children.forEach((c, i) => {
      const t = (clock.elapsedTime * 0.4 + i / 3) % 1;
      c.position.y = t * 1.8;
      c.position.x = Math.sin(t * 3 + i) * 0.15;
      c.scale.setScalar(0.25 + t * 0.55);
      ((c as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity =
        0.32 * (1 - t);
    });
  });
  return (
    <group ref={steam} position={[b.x + 3.2, b.h + 2.2, F - b.d / 2 + 1.2]}>
      {[0, 1, 2].map((i) => (
        <mesh key={i}>
          <sphereGeometry args={[0.35, 8, 8]} />
          <meshBasicMaterial
            color="#e9e6e0"
            transparent
            opacity={0.3}
            depthWrite={false}
          />
        </mesh>
      ))}
    </group>
  );
}

function Beacon() {
  const b = BUILDINGS.vc;
  const mat = useRef<THREE.MeshBasicMaterial>(null!);
  useFrame(({ clock }) => {
    mat.current.opacity =
      0.25 + 0.75 * Math.max(0, Math.sin(clock.elapsedTime * 2.5));
  });
  return (
    <mesh position={[b.x + 2.5, b.h + 4.1, F - b.d / 2 + 4]}>
      <sphereGeometry args={[0.16, 10, 10]} />
      <meshBasicMaterial
        ref={mat}
        color="#ff2a2a"
        transparent
        toneMapped={false}
      />
    </mesh>
  );
}

function Awning() {
  const b = BUILDINGS.coffee;
  const tex = useMemo(() => {
    const t = awningTexture("#2f6b4f", "#efe6d2").clone();
    t.repeat.set(3, 1);
    t.needsUpdate = true;
    return t;
  }, []);
  return (
    <group position={[b.x - 2.2, 3.05, F + 0.75]} rotation={[0.42, 0, 0]}>
      <mesh castShadow receiveShadow>
        <boxGeometry args={[4.9, 0.04, 1.55]} />
        <meshStandardMaterial map={tex} roughness={0.95} />
      </mesh>
    </group>
  );
}

export function Buildings() {
  const { parts, leaves } = useMemo(() => {
    const rand = mulberry32(hashStr("venues-v2"));
    const k = new Kit();
    const leaves: Leaf[] = [];
    buildCoffee(k, rand);
    buildCowork(k);
    buildVC(k, leaves, rand);
    return { parts: k.build(), leaves };
  }, []);
  const vc = BUILDINGS.vc;
  const cw = BUILDINGS.cowork;
  const cf = BUILDINGS.coffee;
  return (
    <FarCull>
      <group>
        <KitMeshes parts={parts} />
        <Foliage leaves={leaves} />
        <Awning />
        <CoffeeSteam />
        <Beacon />
        {/* signs (wording unchanged) */}
        <Text
          font={FONTS.display}
          position={[cf.x, 4.72, F + 0.24]}
          fontSize={0.62}
          color="#ffe6bf"
          anchorX="center"
          anchorY="middle"
        >
          Kaapi Katte
        </Text>
        <Text
          font={FONTS.sans}
          position={[cf.x, 4.18, F + 0.24]}
          fontSize={0.17}
          color="#f0b070"
          anchorX="center"
          anchorY="middle"
          letterSpacing={0.35}
        >
          FILTER KAAPI · IDLI VADA · WIFI
        </Text>
        <Text
          font={FONTS.sans}
          position={[cw.x, 4.85, F + 0.23]}
          fontSize={0.72}
          color="#c9fff4"
          anchorX="center"
          anchorY="middle"
          letterSpacing={0.14}
        >
          JUGAAD LABS
        </Text>
        <Text
          font={FONTS.mono}
          position={[cw.x, 4.32, F + 0.23]}
          fontSize={0.16}
          color="#ffd98a"
          anchorX="center"
          anchorY="middle"
          letterSpacing={0.3}
        >
          CO-WORKING · DAY PASSES · SHIP IT
        </Text>
        <Text
          font={FONTS.display}
          position={[vc.x, 3.56, F + 2.07]}
          fontSize={0.3}
          color="#e8d3a0"
          anchorX="center"
          anchorY="middle"
          letterSpacing={0.12}
        >
          KAVERI RIDGE CAPITAL
        </Text>
        <Text
          font={FONTS.display}
          position={[vc.x, vc.h - 1.6, F + 0.38]}
          fontSize={1.05}
          color="#f2e2b8"
          anchorX="center"
          anchorY="middle"
        >
          KRC
        </Text>
        <DoorMarker x={DOORS[0].x} color="#ff8a5b" label="WALK IN" />
        <DoorMarker x={DOORS[1].x} color="#4fd1c5" label="WALK IN" />
        <DoorMarker x={DOORS[2].x} color="#ffd166" label="PITCH MEETING" />
      </group>
    </FarCull>
  );
}
