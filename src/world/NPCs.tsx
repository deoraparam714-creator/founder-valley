import { Html, Text } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { money, runwayLabel } from "../game/format";
import { useGame } from "../game/store";
import type { Stats } from "../game/types";
import { Kit } from "./env/kit";
import { KitMeshes } from "./env/KitMeshes";
import { MASK, setGroup } from "./city/collide";
import { FONTS } from "./fonts";
import { radialTexture } from "./textures";
import { player } from "./playerState";
import { FarCull } from "./city/FarCull";

interface NPCDef {
  name: string;
  role: string;
  x: number;
  z: number;
  face: number;
  shirt: string;
  pants: string;
  hair: string;
  skin: string;
  prop: "cup" | "laptop" | "phone";
  vest?: string;
  /** body build + hair, for a believable silhouette */
  build: "m" | "f";
  hairStyle: "short" | "bun" | "ponytail";
  beard?: boolean;
  /** long kurta over trousers */
  kurta?: boolean;
  shoes: string;
  lines: (s: Stats, month: number) => string[];
}

export const NPCS: NPCDef[] = [
  {
    name: "Kavya",
    role: "Angel investor",
    skin: "#a86c42",
    x: -12.2,
    z: -2.6,
    face: 0.4,
    shirt: "#e8e0d2",
    pants: "#34405e",
    hair: "#1a1311",
    prop: "cup",
    build: "f",
    hairStyle: "bun",
    kurta: true,
    shoes: "#6b4a32",
    lines: (s) => [
      s.mrr < 0.5
        ? "Revenue fixes almost everything. Even a little of it."
        : `${money(s.mrr)} a month? Okay. Now I'm listening.`,
      s.equity < 85
        ? `You've already sold ${Math.round(100 - s.equity)}%? Careful. You'll want that later.`
        : "Never take money from someone who wants a board seat on day one.",
    ],
  },
  {
    name: "Dev",
    role: "Two-time founder",
    skin: "#8a5634",
    x: 3.6,
    z: -1.6,
    face: -0.3,
    shirt: "#c99a3e",
    pants: "#3a4a66",
    hair: "#1e1612",
    prop: "laptop",
    build: "m",
    hairStyle: "short",
    beard: true,
    shoes: "#e6e2da",
    lines: (s) => [
      s.runway < 4 && Number.isFinite(s.runway)
        ? `${runwayLabel(s.runway)} months of runway? I've been there. Cut burn before you need to.`
        : "My first startup died with 40,000 free users and zero revenue. Don't be me.",
      s.morale < 50
        ? "Your team looks fried. Morale is a lagging indicator, friend."
        : "Talk to five customers this week. Not your batchmates. Customers.",
    ],
  },
  {
    name: "Ananya",
    role: "Associate, Kaveri Ridge",
    skin: "#b98258",
    x: 12.6,
    z: -2.2,
    face: 0.5,
    shirt: "#d6e4f2",
    pants: "#262c3f",
    hair: "#15100e",
    prop: "phone",
    vest: "#2c3a52",
    build: "f",
    hairStyle: "ponytail",
    shoes: "#1c1b1d",
    lines: (s, m) => [
      m <= 2
        ? "Vikram takes meetings on the ninth floor. He asks about burn. Every time."
        : `Month ${m}, na? Vikram will ask what changed since month one.`,
      s.mrr >= 3
        ? `People are talking about your ${money(s.mrr)} MRR. Go upstairs.`
        : "Bring real numbers. He can smell a hockey-stick slide from the lift.",
    ],
  },
];

// the people chatting on the pavement block walkers (vehicles never reach the pavement)
setGroup(
  "street:npcs",
  NPCS.map((n) => ({
    t: "circle" as const,
    x: n.x,
    z: n.z,
    r: 0.55,
    mask: MASK.walk,
  })),
);

/**
 * A believable low-poly person, merged into a few draw calls (skin, cloth, props).
 * Origin at the feet, facing +z, ~1.9 units tall (the founder is ~2.05).
 */
function buildPerson(def: NPCDef) {
  const k = new Kit();
  const f = def.build === "f";
  const sh = f ? 0.185 : 0.215; // half shoulder width
  const hip = f ? 0.165 : 0.15;
  const skin = def.skin;
  const top = def.shirt;
  const o = { uv: 0 as const };
  // shoes
  for (const s of [-1, 1]) {
    k.box("rubber", 0.12, 0.08, 0.27, s * 0.1, 0.04, 0.04, {
      ...o,
      color: def.shoes,
    });
    // calf + thigh (trousers)
    k.cyl("fabric", 0.062, 0.05, 0.46, 9, s * 0.1, 0.31, 0, {
      color: def.pants,
    });
    k.cyl("fabric", 0.095, 0.068, 0.46, 9, s * 0.1, 0.76, 0, {
      color: def.pants,
      rz: s * 0.03,
    });
  }
  k.sphere("fabric", 1, 0, 0.98, 0, {
    color: def.pants,
    sx: hip + 0.03,
    sy: 0.12,
    sz: 0.13,
    w: 12,
    h: 8,
  });
  // torso: waist → chest, flattened front-to-back
  k.cyl("fabric", sh - 0.01, hip, 0.5, 14, 0, 1.24, 0, {
    color: top,
    sz: 0.62,
  });
  k.sphere("fabric", 1, 0, 1.43, 0, {
    color: top,
    sx: sh,
    sy: 0.12,
    sz: 0.135,
    w: 14,
    h: 8,
  });
  if (def.kurta)
    k.cyl("fabric", hip + 0.02, hip + 0.08, 0.5, 14, 0, 0.83, 0, {
      color: top,
      sz: 0.75,
    });
  if (def.vest) {
    // open blazer over the shirt
    k.cyl("fabric", sh + 0.005, hip + 0.03, 0.56, 14, 0, 1.22, -0.004, {
      color: def.vest,
      sz: 0.66,
    });
    k.sphere("fabric", 1, 0, 1.43, -0.004, {
      color: def.vest,
      sx: sh + 0.012,
      sy: 0.125,
      sz: 0.14,
      w: 14,
      h: 8,
    });
    k.box("fabric", 0.1, 0.42, 0.02, 0, 1.25, 0.12, { ...o, color: top });
  } else {
    k.box("fabric", 0.16, 0.04, 0.06, 0, 1.53, 0.07, { ...o, color: top }); // collar
  }
  // neck + head
  k.cyl("skin", 0.05, 0.055, 0.14, 10, 0, 1.6, 0, { color: skin });
  k.sphere("skin", 1, 0, 1.75, 0.005, {
    color: skin,
    sx: 0.1,
    sy: 0.122,
    sz: 0.112,
    w: 16,
    h: 12,
  });
  k.sphere("skin", 1, 0, 1.68, 0.025, {
    color: skin,
    sx: 0.08,
    sy: 0.07,
    sz: 0.085,
    w: 12,
    h: 8,
  }); // jaw
  k.box("skin", 0.03, 0.05, 0.04, 0, 1.735, 0.115, {
    ...o,
    color: skin,
    rx: -0.3,
  }); // nose
  for (const s of [-1, 1]) {
    k.sphere("skin", 0.024, s * 0.098, 1.745, 0, {
      color: skin,
      sx: 0.6,
      w: 6,
      h: 5,
    }); // ears
    k.sphere("paint", 0.012, s * 0.038, 1.765, 0.1, {
      color: "#141110",
      w: 6,
      h: 4,
    }); // eyes
    k.box("fabric", 0.045, 0.01, 0.015, s * 0.04, 1.79, 0.105, {
      ...o,
      color: def.hair,
    }); // brows
  }
  if (def.beard)
    k.sphere("fabric", 1, 0, 1.675, 0.028, {
      color: def.hair,
      sx: 0.084,
      sy: 0.072,
      sz: 0.088,
      w: 12,
      h: 8,
    });
  // hair
  const cap = new THREE.SphereGeometry(
    1,
    16,
    10,
    0,
    Math.PI * 2,
    0,
    Math.PI * 0.55,
  );
  k.add("fabric", cap, 0, 1.765, -0.008, {
    color: def.hair,
    sx: 0.108,
    sy: 0.125,
    sz: 0.12,
    rx: -0.25,
  });
  if (def.hairStyle === "bun")
    k.sphere("fabric", 0.065, 0, 1.79, -0.12, { color: def.hair, w: 10, h: 8 });
  if (def.hairStyle === "ponytail") {
    k.sphere("fabric", 0.04, 0, 1.78, -0.115, { color: def.hair, w: 8, h: 6 });
    k.cyl("fabric", 0.04, 0.02, 0.3, 8, 0, 1.62, -0.13, {
      color: def.hair,
      rx: 0.15,
    });
  }
  // arms: one relaxed, one bent forward holding the prop
  for (const s of [-1, 1]) {
    const holding = s === 1;
    const sx = s * (sh + 0.035);
    k.sphere("fabric", 0.06, sx, 1.48, 0, {
      color: def.vest ?? top,
      w: 10,
      h: 8,
    });
    k.cyl("fabric", 0.052, 0.045, 0.3, 9, sx + s * 0.01, 1.32, 0, {
      color: def.vest ?? top,
      rz: s * 0.06,
    });
    if (holding) {
      k.cyl("skin", 0.042, 0.034, 0.27, 9, sx + s * 0.005, 1.15, 0.12, {
        color: skin,
        rx: 1.25,
      });
      k.sphere("skin", 1, sx, 1.19, 0.27, {
        color: skin,
        sx: 0.042,
        sy: 0.035,
        sz: 0.06,
        w: 8,
        h: 6,
      });
    } else {
      k.cyl("skin", 0.042, 0.034, 0.27, 9, sx + s * 0.02, 1.03, 0.01, {
        color: skin,
        rz: s * 0.04,
      });
      k.sphere("skin", 1, sx + s * 0.025, 0.86, 0.01, {
        color: skin,
        sx: 0.04,
        sy: 0.065,
        sz: 0.03,
        w: 8,
        h: 6,
      });
    }
  }
  const hx = sh + 0.035;
  if (def.prop === "cup") {
    k.cyl("steel", 0.04, 0.032, 0.1, 10, hx, 1.25, 0.29, { color: "#d8d4cc" }); // steel tumbler
  } else if (def.prop === "phone") {
    k.box("paint", 0.075, 0.15, 0.012, hx - 0.02, 1.27, 0.3, {
      ...o,
      color: "#151517",
      rx: -0.5,
    });
  } else {
    // laptop held open against the forearm
    k.box("steel", 0.42, 0.02, 0.29, 0.05, 1.2, 0.27, {
      ...o,
      color: "#a9adb3",
      rx: -0.1,
    });
    k.box("steel", 0.42, 0.28, 0.015, 0.05, 1.34, 0.12, {
      ...o,
      color: "#a9adb3",
      rx: -0.3,
    });
  }
  return k.build();
}

function NPC({ def }: { def: NPCDef }) {
  const root = useRef<THREE.Group>(null!);
  const body = useRef<THREE.Group>(null!);
  const [near, setNear] = useState(false);
  const [lineIdx, setLineIdx] = useState(0);
  const stats = useGame((s) => s.stats);
  const month = useGame((s) => s.month);
  const phase = useGame((s) => s.phase);
  const nearRef = useRef(false);
  const parts = useMemo(() => buildPerson(def), [def]);

  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime + def.x;
    const dist = Math.hypot(player.pos.x - def.x, player.pos.z - def.z);
    const isNear = dist < 3.6 && phase === "street";
    if (isNear !== nearRef.current) {
      nearRef.current = isNear;
      setNear(isNear);
      if (isNear) setLineIdx((i) => i + 1);
    }
    const targetYaw = isNear
      ? Math.atan2(player.pos.x - def.x, player.pos.z - def.z)
      : def.face;
    let d = targetYaw - root.current.rotation.y;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    root.current.rotation.y += d * (1 - Math.exp(-5 * dt));
    body.current.position.y = Math.sin(t * 1.6) * 0.008;
    body.current.rotation.z = Math.sin(t * 0.8) * 0.012;
  });

  const lines = def.lines(stats, month);
  const line = lines[lineIdx % lines.length];

  return (
    <group position={[def.x, 0, def.z]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
        <planeGeometry args={[1.1, 1.1]} />
        <meshBasicMaterial
          color="#000000"
          alphaMap={radialTexture()}
          transparent
          opacity={0.45}
          depthWrite={false}
        />
      </mesh>
      <group ref={root} rotation={[0, def.face, 0]}>
        <group ref={body}>
          <KitMeshes parts={parts} receive={false} />
        </group>
      </group>
      <Text
        font={FONTS.sans}
        position={[0, 2.4, 0]}
        fontSize={0.2}
        color="#fff4e6"
        outlineWidth={0.015}
        outlineColor="#1b1530"
        anchorX="center"
      >
        {def.name}
      </Text>
      <Text
        font={FONTS.sans}
        position={[0, 2.21, 0]}
        fontSize={0.12}
        color="#ffd166"
        outlineWidth={0.01}
        outlineColor="#1b1530"
        anchorX="center"
        letterSpacing={0.08}
      >
        {def.role.toUpperCase()}
      </Text>
      {near && (
        <Html
          position={[0, 2.85, 0]}
          center
          distanceFactor={9}
          zIndexRange={[20, 0]}
          style={{ pointerEvents: "none" }}
        >
          <div className="speech-bubble">{line}</div>
        </Html>
      )}
    </group>
  );
}

export function NPCs() {
  return (
    <FarCull>
      {NPCS.map((n) => (
        <NPC key={n.name} def={n} />
      ))}
    </FarCull>
  );
}
