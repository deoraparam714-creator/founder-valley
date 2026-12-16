import { Text } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import * as THREE from 'three'
import { FONTS } from './fonts'
import { BUILDINGS, DOORS, FRONT_Z } from './layout'
import { player } from './playerState'

const F = FRONT_Z // front face z

/** GTA-style mission marker floating in front of each door. */
function DoorMarker({ x, color, label }: { x: number; color: string; label: string }) {
  const gem = useRef<THREE.Mesh>(null!)
  const ring = useRef<THREE.Mesh>(null!)
  const ringMat = useRef<THREE.MeshBasicMaterial>(null!)
  const labelRef = useRef<THREE.Group>(null!)
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    gem.current.rotation.y = t * 1.4
    gem.current.position.y = 2.95 + Math.sin(t * 2) * 0.1
    const p = (t * 0.8) % 1
    ring.current.scale.setScalar(0.6 + p * 1.1)
    ringMat.current.opacity = 0.55 * (1 - p)
    const near = Math.hypot(player.pos.x - x, player.pos.z - (F + 0.75)) < 5
    const target = near ? 1 : 0
    labelRef.current.scale.setScalar(THREE.MathUtils.lerp(labelRef.current.scale.x, target, 0.15))
  })
  return (
    <group position={[x, 0, F + 0.8]}>
      <mesh ref={gem} castShadow>
        <octahedronGeometry args={[0.32, 0]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={2.2} toneMapped={false} />
      </mesh>
      <mesh ref={ring} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]}>
        <ringGeometry args={[0.7, 0.85, 40]} />
        <meshBasicMaterial ref={ringMat} color={color} transparent depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.035, 0]}>
        <circleGeometry args={[0.7, 32]} />
        <meshBasicMaterial color={color} transparent opacity={0.18} depthWrite={false} />
      </mesh>
      <group ref={labelRef} position={[0, 3.5, 0.3]} scale={0}>
        <Text font={FONTS.sans} fontSize={0.26} color="#fff4e6" outlineWidth={0.018} outlineColor="#1b1530" anchorX="center" letterSpacing={0.12}>
          {label}
        </Text>
      </group>
      <pointLight color={color} intensity={8} distance={7} decay={2} position={[0, 2.2, 0.6]} />
    </group>
  )
}

function CoffeeShop() {
  const b = BUILDINGS.coffee
  const doorX = DOORS[0].x - b.x
  const steam = useRef<THREE.Group>(null!)
  useFrame(({ clock }) => {
    steam.current.children.forEach((c, i) => {
      const t = (clock.elapsedTime * 0.5 + i / 3) % 1
      c.position.y = 1.4 + t * 1.6
      c.scale.setScalar(0.3 + t * 0.5)
      ;((c as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.55 * (1 - t)
    })
  })
  return (
    <group position={[b.x, 0, F - b.d / 2]}>
      <mesh position={[0, b.h / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[b.w, b.h, b.d]} />
        <meshStandardMaterial color="#c8644a" roughness={0.9} />
      </mesh>
      {/* brick courses */}
      {Array.from({ length: 9 }).map((_, i) => (
        <mesh key={i} position={[0, 3.6 + i * 0.32, b.d / 2 + 0.01]}>
          <boxGeometry args={[b.w, 0.03, 0.02]} />
          <meshBasicMaterial color="#a94f3b" />
        </mesh>
      ))}
      <mesh position={[0, b.h + 0.2, 0]}>
        <boxGeometry args={[b.w + 0.4, 0.4, b.d + 0.4]} />
        <meshStandardMaterial color="#7a3340" />
      </mesh>
      {/* storefront window */}
      <mesh position={[-2.2, 1.55, b.d / 2 + 0.03]}>
        <boxGeometry args={[4.6, 2.2, 0.06]} />
        <meshStandardMaterial color="#ffd7a1" emissive="#ffb066" emissiveIntensity={1.4} />
      </mesh>
      <mesh position={[-2.2, 1.55, b.d / 2 + 0.07]}>
        <boxGeometry args={[0.08, 2.2, 0.04]} />
        <meshStandardMaterial color="#3a2232" />
      </mesh>
      {/* silhouettes of customers inside */}
      {[-3.4, -1.3].map((x, i) => (
        <mesh key={i} position={[x, 1.2, b.d / 2 + 0.065]}>
          <capsuleGeometry args={[0.22, 0.5, 4, 8]} />
          <meshBasicMaterial color="#7a3a3a" transparent opacity={0.55} />
        </mesh>
      ))}
      {/* door */}
      <mesh position={[doorX, 1.25, b.d / 2 + 0.03]}>
        <boxGeometry args={[1.5, 2.5, 0.08]} />
        <meshStandardMaterial color="#3a2232" />
      </mesh>
      <mesh position={[doorX, 1.4, b.d / 2 + 0.08]}>
        <boxGeometry args={[1.1, 1.8, 0.03]} />
        <meshStandardMaterial color="#ffe2b8" emissive="#ffb066" emissiveIntensity={1.2} />
      </mesh>
      {/* striped awning */}
      {Array.from({ length: 10 }).map((_, i) => (
        <mesh key={i} position={[-b.w / 2 + 0.5 + i, 3.1, b.d / 2 + 0.75]} rotation={[0.45, 0, 0]} castShadow>
          <boxGeometry args={[1, 0.06, 1.6]} />
          <meshStandardMaterial color={i % 2 ? '#fff1de' : '#ff7a59'} />
        </mesh>
      ))}
      {/* sign */}
      <mesh position={[0, 4.6, b.d / 2 + 0.12]}>
        <boxGeometry args={[7.2, 1.3, 0.2]} />
        <meshStandardMaterial color="#2a1830" />
      </mesh>
      <Text font={FONTS.display} position={[0, 4.72, b.d / 2 + 0.24]} fontSize={0.62} color="#ffe1b0" anchorX="center" anchorY="middle">
        Runway Roasters
      </Text>
      <Text font={FONTS.sans} position={[0, 4.18, b.d / 2 + 0.24]} fontSize={0.17} color="#ff9a6b" anchorX="center" anchorY="middle" letterSpacing={0.35}>
        COFFEE · ANGELS · WIFI
      </Text>
      {/* giant rooftop cup */}
      <group position={[3.2, b.h + 0.4, 1]}>
        <mesh position={[0, 0.7, 0]} castShadow>
          <cylinderGeometry args={[0.9, 0.65, 1.4, 16]} />
          <meshStandardMaterial color="#fff1de" />
        </mesh>
        <mesh position={[0, 0.85, 0]}>
          <cylinderGeometry args={[0.93, 0.93, 0.35, 16]} />
          <meshStandardMaterial color="#ff7a59" />
        </mesh>
        <mesh position={[0.95, 0.75, 0]} rotation={[0, 0, Math.PI / 2]}>
          <torusGeometry args={[0.32, 0.09, 8, 16]} />
          <meshStandardMaterial color="#fff1de" />
        </mesh>
        <group ref={steam}>
          {[0, 1, 2].map((i) => (
            <mesh key={i} position={[(i - 1) * 0.25, 1.4, 0]}>
              <sphereGeometry args={[0.35, 8, 8]} />
              <meshBasicMaterial color="#fff" transparent opacity={0.4} depthWrite={false} />
            </mesh>
          ))}
        </group>
      </group>
      {/* sidewalk café tables */}
      {[-3.6, -1.2].map((x) => (
        <group key={x} position={[x, 0, b.d / 2 + 2.2]}>
          <mesh position={[0, 0.75, 0]} castShadow>
            <cylinderGeometry args={[0.45, 0.45, 0.06, 16]} />
            <meshStandardMaterial color="#fff1de" />
          </mesh>
          <mesh position={[0, 0.38, 0]}>
            <cylinderGeometry args={[0.04, 0.04, 0.75, 6]} />
            <meshStandardMaterial color="#2c2140" />
          </mesh>
        </group>
      ))}
    </group>
  )
}

function Garage() {
  const b = BUILDINGS.cowork
  return (
    <group position={[b.x, 0, F - b.d / 2]}>
      <mesh position={[0, b.h / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[b.w, b.h, b.d]} />
        <meshStandardMaterial color="#4c6b78" roughness={0.75} metalness={0.15} />
      </mesh>
      {/* corrugated ribs */}
      {Array.from({ length: 26 }).map((_, i) => (
        <mesh key={i} position={[-b.w / 2 + 0.25 + i * 0.5, b.h / 2 + 1.6, b.d / 2 + 0.02]}>
          <boxGeometry args={[0.08, b.h - 3.2, 0.06]} />
          <meshStandardMaterial color="#3e5a66" />
        </mesh>
      ))}
      {/* sawtooth roof */}
      {[-4, 0, 4].map((x) => (
        <mesh key={x} position={[x, b.h + 0.8, 0]} rotation={[0, 0, Math.PI / 4]} castShadow>
          <boxGeometry args={[2.3, 2.3, b.d - 0.4]} />
          <meshStandardMaterial color="#3a5561" />
        </mesh>
      ))}
      {/* upper windows */}
      {[-4.2, -1.4, 1.4, 4.2].map((x, i) => (
        <mesh key={x} position={[x, 6.4, b.d / 2 + 0.05]}>
          <boxGeometry args={[2.2, 1.6, 0.06]} />
          <meshStandardMaterial color="#cdfaf3" emissive={i === 2 ? '#2b4a52' : '#8ff0e2'} emissiveIntensity={1.1} />
        </mesh>
      ))}
      {/* roll-up garage door, half open, warm light spilling out */}
      <mesh position={[0, 1.9, b.d / 2 + 0.02]}>
        <boxGeometry args={[4.6, 3.8, 0.06]} />
        <meshStandardMaterial color="#1b2a30" />
      </mesh>
      <mesh position={[0, 0.75, b.d / 2 + 0.05]}>
        <boxGeometry args={[4.2, 1.5, 0.03]} />
        <meshStandardMaterial color="#ffe3b3" emissive="#ffbf73" emissiveIntensity={1.8} />
      </mesh>
      {Array.from({ length: 6 }).map((_, i) => (
        <mesh key={i} position={[0, 1.75 + i * 0.34, b.d / 2 + 0.06]}>
          <boxGeometry args={[4.2, 0.28, 0.05]} />
          <meshStandardMaterial color={i % 2 ? '#d8e4e6' : '#c3d2d6'} />
        </mesh>
      ))}
      {/* neon sign */}
      <mesh position={[0, 4.75, b.d / 2 + 0.1]}>
        <boxGeometry args={[6.6, 1.25, 0.14]} />
        <meshStandardMaterial color="#152227" />
      </mesh>
      <Text font={FONTS.sans} position={[0, 4.85, b.d / 2 + 0.2]} fontSize={0.72} color="#7ff5e6" anchorX="center" anchorY="middle" letterSpacing={0.14} outlineWidth={0.02} outlineColor="#2ee6d0" outlineOpacity={0.5}>
        THE GARAGE
      </Text>
      <Text font={FONTS.mono} position={[0, 4.32, b.d / 2 + 0.2]} fontSize={0.16} color="#ffd166" anchorX="center" anchorY="middle" letterSpacing={0.3}>
        CO-WORKING · DAY PASSES · BUILD STUFF
      </Text>
      {/* bike rack */}
      {[4.2, 4.9, 5.6].map((x) => (
        <mesh key={x} position={[x, 0.45, b.d / 2 + 1.4]}>
          <torusGeometry args={[0.35, 0.04, 6, 16, Math.PI]} />
          <meshStandardMaterial color="#ffd166" />
        </mesh>
      ))}
    </group>
  )
}

function VCTower() {
  const b = BUILDINGS.vc
  const beacon = useRef<THREE.MeshBasicMaterial>(null!)
  useFrame(({ clock }) => {
    beacon.current.color.setScalar(0).setRGB(1, 0.2 + 0.1 * Math.sin(clock.elapsedTime * 3), 0.3)
    beacon.current.opacity = 0.5 + 0.5 * Math.max(0, Math.sin(clock.elapsedTime * 2.5))
  })
  const floors = Math.floor((b.h - 4) / 1.6)
  return (
    <group position={[b.x, 0, F - b.d / 2]}>
      <mesh position={[0, b.h / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[b.w, b.h, b.d]} />
        <meshStandardMaterial color="#232b4a" roughness={0.25} metalness={0.6} />
      </mesh>
      {/* glass floors */}
      {Array.from({ length: floors }).map((_, i) => (
        <mesh key={i} position={[0, 4.6 + i * 1.6, b.d / 2 + 0.03]}>
          <boxGeometry args={[b.w - 0.8, 0.9, 0.05]} />
          <meshStandardMaterial
            color="#33406b"
            emissive={(i * 7) % 5 === 0 ? '#22284a' : i % 3 === 0 ? '#9fd4ff' : '#ffd38a'}
            emissiveIntensity={0.75}
            metalness={0.5}
            roughness={0.2}
          />
        </mesh>
      ))}
      {/* mullions */}
      {Array.from({ length: 7 }).map((_, i) => (
        <mesh key={i} position={[-b.w / 2 + 0.4 + i * ((b.w - 0.8) / 6), b.h / 2 + 2, b.d / 2 + 0.07]}>
          <boxGeometry args={[0.12, b.h - 4, 0.06]} />
          <meshStandardMaterial color="#c9a95c" metalness={0.8} roughness={0.3} />
        </mesh>
      ))}
      {/* stone base + canopy */}
      <mesh position={[0, 1.7, b.d / 2 + 0.04]}>
        <boxGeometry args={[b.w, 3.4, 0.1]} />
        <meshStandardMaterial color="#e9dccb" roughness={0.6} />
      </mesh>
      <mesh position={[0, 3.55, b.d / 2 + 1]} castShadow>
        <boxGeometry args={[6.4, 0.2, 2]} />
        <meshStandardMaterial color="#1a1f36" metalness={0.5} roughness={0.3} />
      </mesh>
      <Text font={FONTS.display} position={[0, 3.56, b.d / 2 + 2.02]} fontSize={0.3} color="#ffd166" anchorX="center" anchorY="middle" letterSpacing={0.12}>
        SANDHILL &amp; PARTNERS
      </Text>
      {/* gold doors */}
      <mesh position={[0, 1.4, b.d / 2 + 0.1]}>
        <boxGeometry args={[2.6, 2.8, 0.08]} />
        <meshStandardMaterial color="#c9a95c" metalness={0.9} roughness={0.25} />
      </mesh>
      {[-0.62, 0.62].map((x) => (
        <mesh key={x} position={[x, 1.35, b.d / 2 + 0.15]}>
          <boxGeometry args={[1.05, 2.45, 0.03]} />
          <meshStandardMaterial color="#fff4d6" emissive="#ffcf7a" emissiveIntensity={1.1} />
        </mesh>
      ))}
      {/* columns */}
      {[-3.1, 3.1].map((x) => (
        <mesh key={x} position={[x, 1.75, b.d / 2 + 1.8]} castShadow>
          <cylinderGeometry args={[0.18, 0.18, 3.5, 12]} />
          <meshStandardMaterial color="#e9dccb" />
        </mesh>
      ))}
      {/* big rooftop logo */}
      <Text font={FONTS.display} position={[0, b.h - 1.6, b.d / 2 + 0.1]} fontSize={1.05} color="#ffd166" anchorX="center" anchorY="middle">
        S&amp;P
      </Text>
      {/* antenna */}
      <mesh position={[2.5, b.h + 2, -1]}>
        <cylinderGeometry args={[0.06, 0.1, 4, 6]} />
        <meshStandardMaterial color="#1a1f36" />
      </mesh>
      <mesh position={[2.5, b.h + 4.1, -1]}>
        <sphereGeometry args={[0.22, 10, 10]} />
        <meshBasicMaterial ref={beacon} color="#ff3355" transparent toneMapped={false} />
      </mesh>
      {/* planters */}
      {[-4.4, 4.4].map((x) => (
        <group key={x} position={[x, 0, b.d / 2 + 1.6]}>
          <mesh position={[0, 0.4, 0]}>
            <boxGeometry args={[1, 0.8, 1]} />
            <meshStandardMaterial color="#e9dccb" />
          </mesh>
          <mesh position={[0, 1.4, 0]}>
            <coneGeometry args={[0.45, 1.6, 6]} />
            <meshStandardMaterial color="#2f6f5a" flatShading />
          </mesh>
        </group>
      ))}
    </group>
  )
}

export function Buildings() {
  return (
    <group>
      <CoffeeShop />
      <Garage />
      <VCTower />
      <DoorMarker x={DOORS[0].x} color="#ff8a5b" label="WALK IN" />
      <DoorMarker x={DOORS[1].x} color="#4fd1c5" label="WALK IN" />
      <DoorMarker x={DOORS[2].x} color="#ffd166" label="PITCH MEETING" />
    </group>
  )
}
