import { Text } from '@react-three/drei'
import { FONTS } from './fonts'
import { FRONT_Z, LAMP_XS, PALETTE, TREE_XS } from './layout'

function Lamp({ x }: { x: number }) {
  return (
    <group position={[x, 0, 0.9]}>
      <mesh position={[0, 0.15, 0]} castShadow>
        <cylinderGeometry args={[0.22, 0.28, 0.3, 8]} />
        <meshStandardMaterial color="#2c2140" roughness={0.6} />
      </mesh>
      <mesh position={[0, 2.2, 0]} castShadow>
        <cylinderGeometry args={[0.07, 0.09, 4.2, 8]} />
        <meshStandardMaterial color="#2c2140" roughness={0.5} metalness={0.3} />
      </mesh>
      <mesh position={[0, 4.25, 0.35]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.05, 0.05, 0.8, 6]} />
        <meshStandardMaterial color="#2c2140" />
      </mesh>
      <mesh position={[0, 4.12, 0.72]}>
        <sphereGeometry args={[0.2, 12, 10]} />
        <meshStandardMaterial color="#fff0c8" emissive="#ffc46b" emissiveIntensity={3} toneMapped={false} />
      </mesh>
      {/* soft light pool on the sidewalk */}
      <mesh position={[0, 0.03, 0.6]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[2.1, 24]} />
        <meshBasicMaterial color="#ffcf8a" transparent opacity={0.13} depthWrite={false} />
      </mesh>
    </group>
  )
}

function Tree({ x }: { x: number }) {
  const s = 0.9 + ((x * 13) % 5) * 0.06
  return (
    <group position={[x, 0, 0.9]} scale={s}>
      <mesh position={[0, 0.25, 0]} receiveShadow castShadow>
        <boxGeometry args={[1.5, 0.5, 1.5]} />
        <meshStandardMaterial color="#b7826f" roughness={0.9} />
      </mesh>
      <mesh position={[0, 1.2, 0]} castShadow>
        <cylinderGeometry args={[0.1, 0.14, 1.6, 6]} />
        <meshStandardMaterial color="#5a3b3f" />
      </mesh>
      <mesh position={[0, 2.5, 0]} castShadow>
        <icosahedronGeometry args={[1.1, 0]} />
        <meshStandardMaterial color="#3f8c72" flatShading roughness={0.8} />
      </mesh>
      <mesh position={[0.35, 3.2, 0.1]} castShadow>
        <icosahedronGeometry args={[0.7, 0]} />
        <meshStandardMaterial color="#56a785" flatShading roughness={0.8} />
      </mesh>
    </group>
  )
}

function Bench({ x }: { x: number }) {
  return (
    <group position={[x, 0, 0.6]}>
      <mesh position={[0, 0.45, 0]} castShadow>
        <boxGeometry args={[1.8, 0.08, 0.5]} />
        <meshStandardMaterial color="#d98b5f" />
      </mesh>
      <mesh position={[0, 0.75, -0.22]} castShadow>
        <boxGeometry args={[1.8, 0.5, 0.06]} />
        <meshStandardMaterial color="#d98b5f" />
      </mesh>
      {[-0.75, 0.75].map((dx) => (
        <mesh key={dx} position={[dx, 0.22, 0]}>
          <boxGeometry args={[0.08, 0.44, 0.45]} />
          <meshStandardMaterial color="#2c2140" />
        </mesh>
      ))}
    </group>
  )
}

/** Simple filler building with a lit window grid. */
function Filler({ x, w, h, color, trim }: { x: number; w: number; h: number; color: string; trim: string }) {
  const d = 8
  const rows = Math.floor((h - 1.8) / 2.1)
  const cols = Math.max(1, Math.floor((w - 0.8) / 1.5))
  const span = (cols - 1) * 1.5
  return (
    <group position={[x, 0, FRONT_Z - d / 2]}>
      <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[w, h, d]} />
        <meshStandardMaterial color={color} roughness={0.85} />
      </mesh>
      <mesh position={[0, h + 0.15, 0]}>
        <boxGeometry args={[w + 0.3, 0.3, d + 0.3]} />
        <meshStandardMaterial color={trim} />
      </mesh>
      {/* ground-floor shopfront */}
      <mesh position={[0, 1.1, d / 2 + 0.02]}>
        <boxGeometry args={[w - 1, 1.8, 0.05]} />
        <meshStandardMaterial color="#3a2a48" emissive="#ff9e6b" emissiveIntensity={0.35} />
      </mesh>
      {Array.from({ length: rows }).map((_, r) =>
        Array.from({ length: cols }).map((_, c) => {
          const lit = (((r * 7 + c * 3 + Math.round(x * 5)) % 5) + 5) % 5 > 1
          return (
            <mesh key={`${r}-${c}`} position={[-span / 2 + c * 1.5, 3.1 + r * 2.1, d / 2 + 0.02]}>
              <boxGeometry args={[0.9, 1.1, 0.05]} />
              <meshStandardMaterial color={lit ? '#ffe2b0' : '#3a2a48'} emissive={lit ? '#ffb46b' : '#000000'} emissiveIntensity={lit ? 1.1 : 0} />
            </mesh>
          )
        }),
      )}
    </group>
  )
}

export function Street() {
  return (
    <group>
      {/* ground */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, -20]} receiveShadow>
        <planeGeometry args={[400, 220]} />
        <meshStandardMaterial color={PALETTE.ground} roughness={1} />
      </mesh>
      {/* sidewalk */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, -2]} receiveShadow>
        <planeGeometry args={[120, 6.4]} />
        <meshStandardMaterial color={PALETTE.sidewalk} roughness={0.95} />
      </mesh>
      {/* paving lines */}
      {Array.from({ length: 40 }).map((_, i) => (
        <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[-60 + i * 3, 0.015, -2]}>
          <planeGeometry args={[0.05, 6.4]} />
          <meshBasicMaterial color="#d6b29c" />
        </mesh>
      ))}
      {/* curb */}
      <mesh position={[0, 0.08, 1.3]} receiveShadow>
        <boxGeometry args={[120, 0.16, 0.4]} />
        <meshStandardMaterial color={PALETTE.curb} />
      </mesh>
      {/* road */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.0, 6]} receiveShadow>
        <planeGeometry args={[120, 9]} />
        <meshStandardMaterial color={PALETTE.asphalt} roughness={0.95} />
      </mesh>
      {Array.from({ length: 30 }).map((_, i) => (
        <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[-58 + i * 4, 0.012, 6]}>
          <planeGeometry args={[2, 0.16]} />
          <meshBasicMaterial color={PALETTE.lane} />
        </mesh>
      ))}
      {/* crosswalk */}
      {Array.from({ length: 7 }).map((_, i) => (
        <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[8, 0.014, 2.2 + i * 1.12]}>
          <planeGeometry args={[3.2, 0.55]} />
          <meshBasicMaterial color="#f6e2cf" />
        </mesh>
      ))}
      {/* far curb + hedge to close the street */}
      <mesh position={[0, 0.3, 10.8]}>
        <boxGeometry args={[120, 0.6, 1.2]} />
        <meshStandardMaterial color="#4c7e6a" flatShading />
      </mesh>

      {LAMP_XS.map((x) => (
        <Lamp key={x} x={x} />
      ))}
      {TREE_XS.map((x) => (
        <Tree key={x} x={x} />
      ))}
      <Bench x={-11} />
      <Bench x={23} />

      {/* filler buildings */}
      <Filler x={-34} w={11} h={8} color="#a35d6a" trim="#7a3f52" />
      <Filler x={-25.5} w={5.5} h={11} color="#d0866a" trim="#9c5a4b" />
      <Filler x={-8.6} w={4.6} h={7} color="#8c6aa8" trim="#5d4580" />
      <Filler x={9.1} w={4.6} h={13} color="#6f7fb5" trim="#4b5a8f" />
      <Filler x={28.5} w={10} h={9} color="#b8707a" trim="#87505d" />
      <Filler x={38} w={8} h={14} color="#7d5c9a" trim="#584075" />

      {/* Welcome arch at the start of the block */}
      <group position={[-38.5, 0, 2.6]}>
        {[-3.2, 3.2].map((dz) => (
          <mesh key={dz} position={[0, 2.6, dz]} castShadow>
            <boxGeometry args={[0.5, 5.2, 0.5]} />
            <meshStandardMaterial color="#2c2140" />
          </mesh>
        ))}
        <mesh position={[0, 5.4, 0]}>
          <boxGeometry args={[0.5, 1.1, 7]} />
          <meshStandardMaterial color="#2c2140" />
        </mesh>
        <Text font={FONTS.display} position={[0.3, 5.42, 0]} rotation={[0, Math.PI / 2, 0]} fontSize={0.62} color="#ffd166" anchorX="center" anchorY="middle" outlineWidth={0} letterSpacing={0.02}>
          80 FEET ROAD
        </Text>
      </group>

      {/* Painted street name on the road */}
      <Text font={FONTS.sans} position={[-24, 0.02, 7.4]} rotation={[-Math.PI / 2, 0, 0]} fontSize={0.9} color="#ffd9a8" fillOpacity={0.6} letterSpacing={0.4} anchorX="center">
        SLOW · FOUNDERS CROSSING · KORAMANGALA
      </Text>

    </group>
  )
}
