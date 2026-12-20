import { Text } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { TIERS } from "../game/life";
import { useGame } from "../game/store";
import { FONTS } from "./fonts";
import { HOME_DOOR } from "./layout";
import { player } from "./playerState";
import {
  buildApartment,
  buildCrane,
  buildFlat,
  buildMixer,
  buildPG,
  buildVilla,
  villaStage,
} from "./vehicles/homes";
import { KitMeshes, useKitEnv, useParts } from "./vehicles/KitMeshes";
import { FarCull } from "./city/FarCull";

/**
 * The founder's home on the plot at the west end of the street (x -39..-23, z -22..-5).
 * Plot-local coordinates come from vehicles/homes.ts: local (0, 0, 0) = world (-31, 0, -5).
 */
export const HOME_PLOT = { minX: -39, maxX: -23, frontZ: -5, backZ: -22 };
export { HOME_DOOR };
const ORIGIN = { x: -31, z: -5 };
/** Where the owned vehicle stands (on the right-hand driveway every variant keeps clear). */
export const HOME_PARK = { x: ORIGIN.x + 5.5, z: ORIGIN.z - 4.6, rot: 0 };
/** The plot sits behind the building line, out of the player's walkable area: nothing extra to collide with. */
export const HOME_OBSTACLES: { x: number; z: number; r: number }[] = [];

const SIGN_INK = "#1d1a16";

function PG() {
  const parts = useParts(buildPG, []);
  return (
    <>
      <KitMeshes parts={parts} />
      <Text
        font={FONTS.display}
        fontSize={0.62}
        color="#a8261d"
        anchorX="center"
        anchorY="middle"
        position={[-2.1, 10.02, -1.62]}
        maxWidth={7.6}
      >
        SRI LAKSHMI PG FOR GENTS
      </Text>
      <Text
        font={FONTS.sans}
        fontSize={0.3}
        color={SIGN_INK}
        anchorX="center"
        anchorY="middle"
        position={[-2.1, 9.4, -1.62]}
        letterSpacing={0.1}
      >
        FOOD AVAILABLE · WIFI · RS 7,500 PER BED
      </Text>
    </>
  );
}

function Flat() {
  const parts = useParts(buildFlat, []);
  return (
    <>
      <KitMeshes parts={parts} />
      <Text
        font={FONTS.displayBold}
        fontSize={0.3}
        color="#e9c97a"
        anchorX="center"
        anchorY="middle"
        position={[-3.8, 1.08, 0.0]}
        letterSpacing={0.06}
      >
        GREEN NEST RESIDENCY
      </Text>
    </>
  );
}

function Apartment() {
  const parts = useParts(buildApartment, []);
  return (
    <>
      <KitMeshes parts={parts} />
      <Text
        font={FONTS.displayBold}
        fontSize={0.42}
        color="#f6e3b6"
        anchorX="center"
        anchorY="middle"
        position={[2.75, 4.75, 0.27]}
        letterSpacing={0.18}
      >
        SKYVIEW HEIGHTS
      </Text>
    </>
  );
}

/** Tower crane with a slowly slewing jib and a mixer with a turning drum. */
function SiteMachines({ crane, mixer }: { crane: boolean; mixer: boolean }) {
  const c = useMemo(buildCrane, []);
  const m = useMemo(buildMixer, []);
  const jib = useRef<THREE.Group>(null!);
  const drum = useRef<THREE.Group>(null!);
  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime;
    if (jib.current) jib.current.rotation.y = 0.9 + Math.sin(t * 0.07) * 0.85;
    if (drum.current) drum.current.rotation.y += dt * 1.6;
  });
  return (
    <>
      {crane && (
        <group position={[-6.4, 0, -14.6]}>
          <KitMeshes parts={c.mast} />
          <group ref={jib} position={[0, 17, 0]}>
            <KitMeshes parts={c.jib} />
            <group position={[0, 0, 8.5]}>
              <KitMeshes parts={c.hook} shadows={false} />
            </group>
          </group>
        </group>
      )}
      {mixer && (
        <group position={[-6.0, 0, -3.2]} rotation={[0, Math.PI / 2, 0]}>
          <KitMeshes parts={m.body} />
          <group position={[0, 1.05, 0.15]} rotation={[0.55, 0, 0]}>
            <group ref={drum}>
              <KitMeshes parts={m.drum} />
            </group>
          </group>
        </group>
      )}
    </>
  );
}

function Villa({ build, name }: { build: number; name: string }) {
  const stage = villaStage(build);
  const parts = useParts(() => buildVilla(stage), [stage]);
  return (
    <>
      <KitMeshes parts={parts} />
      <SiteMachines crane={stage === 1 || stage === 2} mixer={stage <= 1} />
      {stage < 3 ? (
        <group position={[-4.8, 0, -0.52]}>
          <Text
            font={FONTS.sans}
            fontSize={0.2}
            color="#f4f1ea"
            anchorX="center"
            anchorY="middle"
            position={[0, 4.42, 0.03]}
            letterSpacing={0.3}
          >
            COMING SOON
          </Text>
          <Text
            font={FONTS.display}
            fontSize={0.62}
            color="#1f4d37"
            anchorX="left"
            anchorY="middle"
            position={[-2.4, 3.55, 0.03]}
          >
            YOUR HOME
          </Text>
          <Text
            font={FONTS.sans}
            fontSize={0.17}
            color={SIGN_INK}
            anchorX="left"
            anchorY="middle"
            position={[-2.4, 2.95, 0.03]}
            maxWidth={2.6}
            lineHeight={1.3}
          >
            {`A ${Math.round(build * 100)}% BUILT VILLA\nOFF SARJAPUR ROAD`}
          </Text>
        </group>
      ) : (
        <Text
          font={FONTS.sans}
          fontSize={0.075}
          color="#2a1f12"
          anchorX="center"
          anchorY="middle"
          position={[-0.8, 1.2, 0.075]}
          maxWidth={0.38}
        >
          {name}
        </Text>
      )}
    </>
  );
}

/** Pulsing "HOME" marker in front of the gate, lit up in the evening when it's time to go home. */
function HomeMarker() {
  const gem = useRef<THREE.Mesh>(null!);
  const ring = useRef<THREE.Mesh>(null!);
  const ringMat = useRef<THREE.MeshBasicMaterial>(null!);
  const label = useRef<THREE.Group>(null!);
  const root = useRef<THREE.Group>(null!);
  const color = "#9ae6b4";
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const evening = useGame.getState().life.time === "evening";
    root.current.visible =
      evening ||
      Math.hypot(player.pos.x - HOME_DOOR.x, player.pos.z - HOME_DOOR.z) < 6;
    gem.current.rotation.y = t * 1.4;
    gem.current.position.y = 2.95 + Math.sin(t * 2) * 0.1;
    const p = (t * 0.8) % 1;
    ring.current.scale.setScalar(0.6 + p * 1.1);
    ringMat.current.opacity = 0.55 * (1 - p);
    const near =
      Math.hypot(player.pos.x - HOME_DOOR.x, player.pos.z - HOME_DOOR.z) < 6 ||
      evening;
    label.current.scale.setScalar(
      THREE.MathUtils.lerp(label.current.scale.x, near ? 1 : 0, 0.15),
    );
  });
  return (
    <group
      ref={root}
      position={[HOME_DOOR.x - ORIGIN.x, 0, HOME_DOOR.z - ORIGIN.z + 0.05]}
    >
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
      <group ref={label} position={[0, 3.5, 0.3]} scale={0}>
        <Text
          font={FONTS.sans}
          fontSize={0.26}
          color="#fff4e6"
          outlineWidth={0.018}
          outlineColor="#1b1530"
          anchorX="center"
          letterSpacing={0.12}
        >
          HOME
        </Text>
      </group>
    </group>
  );
}

export function HomePlot() {
  useKitEnv();
  const tier = useGame((s) => s.life.tier);
  const build = useGame((s) => s.life.homeBuild);
  const name = useGame(
    (s) => s.founder?.name.split(" ").slice(-1)[0]?.toUpperCase() ?? "",
  );
  const home = TIERS[tier].home;
  return (
    <FarCull>
      <group position={[ORIGIN.x, 0, ORIGIN.z]}>
        {home === "pg" && <PG />}
        {home === "flat" && <Flat />}
        {home === "apartment" && <Apartment />}
        {home === "villa" && <Villa build={build} name={name} />}
        <HomeMarker />
      </group>
    </FarCull>
  );
}
