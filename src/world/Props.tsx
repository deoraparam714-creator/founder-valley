import { RoundedBox, Text } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import * as THREE from 'three'
import { FONTS } from './fonts'
import { PROPS } from './layout'

/** A parked Bengaluru auto-rickshaw: green body, yellow hood. Faces +x. */
function AutoRickshaw({ x, z, rot = 0 }: { x: number; z: number; rot?: number }) {
  const wheel = (px: number, pz: number) => (
    <mesh position={[px, 0.32, pz]} rotation={[Math.PI / 2, 0, 0]} castShadow>
      <cylinderGeometry args={[0.32, 0.32, 0.2, 16]} />
      <meshStandardMaterial color="#1b1820" roughness={0.9} />
    </mesh>
  )
  return (
    <group position={[x, 0, z]} rotation={[0, rot, 0]}>
      <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[3.1, 1.7]} />
        <meshBasicMaterial color="#1b1530" transparent opacity={0.25} depthWrite={false} />
      </mesh>
      {/* chassis + rear passenger tub */}
      <RoundedBox args={[2.5, 0.55, 1.32]} radius={0.12} position={[-0.1, 0.68, 0]} castShadow>
        <meshStandardMaterial color="#2f8f4e" roughness={0.6} />
      </RoundedBox>
      <RoundedBox args={[1.1, 0.75, 1.36]} radius={0.12} position={[-0.75, 1.1, 0]} castShadow>
        <meshStandardMaterial color="#287a43" roughness={0.6} />
      </RoundedBox>
      {/* seat */}
      <mesh position={[-0.75, 1.5, 0]}>
        <boxGeometry args={[0.55, 0.12, 1.15]} />
        <meshStandardMaterial color="#3a2b2b" />
      </mesh>
      {/* front cowl + nose */}
      <RoundedBox args={[0.6, 1.05, 0.95]} radius={0.16} position={[1.05, 1.0, 0]} castShadow>
        <meshStandardMaterial color="#f5c518" roughness={0.5} />
      </RoundedBox>
      <mesh position={[1.38, 1.05, 0]}>
        <sphereGeometry args={[0.09, 10, 10]} />
        <meshStandardMaterial color="#fff4d6" emissive="#ffe6a0" emissiveIntensity={1.4} />
      </mesh>
      {/* windshield */}
      <mesh position={[0.92, 1.85, 0]} rotation={[0, 0, -0.12]}>
        <boxGeometry args={[0.04, 0.72, 1.0]} />
        <meshStandardMaterial color="#bfe6ef" transparent opacity={0.45} roughness={0.1} />
      </mesh>
      {/* pillars */}
      {[
        [0.82, 0.6],
        [0.82, -0.6],
        [-1.25, 0.62],
        [-1.25, -0.62],
      ].map(([px, pz]) => (
        <mesh key={`${px}${pz}`} position={[px, 1.62, pz]}>
          <cylinderGeometry args={[0.035, 0.035, 1.1, 6]} />
          <meshStandardMaterial color="#1b1820" />
        </mesh>
      ))}
      {/* yellow canopy + black rear canvas */}
      <RoundedBox args={[2.3, 0.2, 1.46]} radius={0.09} position={[-0.2, 2.2, 0]} castShadow>
        <meshStandardMaterial color="#f5c518" roughness={0.55} />
      </RoundedBox>
      <mesh position={[-1.3, 1.7, 0]}>
        <boxGeometry args={[0.06, 0.95, 1.36]} />
        <meshStandardMaterial color="#1b1820" roughness={0.9} />
      </mesh>
      {wheel(1.08, 0)}
      {wheel(-0.8, 0.7)}
      {wheel(-0.8, -0.7)}
    </group>
  )
}

/** Tea stall on wheels, with a steaming kettle. */
function ChaiCart({ x, z }: { x: number; z: number }) {
  const steam = useRef<THREE.Group>(null!)
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    steam.current.children.forEach((c, i) => {
      const k = (t * 0.45 + i / 3) % 1
      c.position.y = 1.55 + k * 0.9
      c.scale.setScalar(0.08 + k * 0.16)
      ;((c as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.5 * (1 - k)
    })
  })
  return (
    <group position={[x, 0, z]} rotation={[0, 0.25, 0]}>
      {/* cart */}
      <mesh position={[0, 0.95, 0]} castShadow>
        <boxGeometry args={[1.7, 0.55, 0.95]} />
        <meshStandardMaterial color="#8a5532" roughness={0.85} />
      </mesh>
      <mesh position={[0, 1.24, 0]}>
        <boxGeometry args={[1.78, 0.05, 1.02]} />
        <meshStandardMaterial color="#d9c3a0" />
      </mesh>
      {[-0.6, 0.6].map((px) => (
        <mesh key={px} position={[px, 0.4, 0.5]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.34, 0.04, 6, 18]} />
          <meshStandardMaterial color="#2a2230" />
        </mesh>
      ))}
      {/* canopy */}
      {[
        [-0.8, -0.42],
        [0.8, -0.42],
        [-0.8, 0.42],
        [0.8, 0.42],
      ].map(([px, pz]) => (
        <mesh key={`${px}${pz}`} position={[px, 1.75, pz]}>
          <cylinderGeometry args={[0.03, 0.03, 1.0, 6]} />
          <meshStandardMaterial color="#3a2b2b" />
        </mesh>
      ))}
      {[0, 1, 2, 3].map((i) => (
        <mesh key={i} position={[-0.75 + i * 0.5, 2.28, 0]}>
          <boxGeometry args={[0.5, 0.08, 1.15]} />
          <meshStandardMaterial color={i % 2 ? '#fff1de' : '#d6344f'} />
        </mesh>
      ))}
      {/* stove, kettle, glasses */}
      <mesh position={[-0.4, 1.33, 0]}>
        <cylinderGeometry args={[0.2, 0.22, 0.14, 14]} />
        <meshStandardMaterial color="#3d3d46" />
      </mesh>
      <mesh position={[-0.4, 1.5, 0]}>
        <cylinderGeometry args={[0.15, 0.19, 0.24, 14]} />
        <meshStandardMaterial color="#b9b9c4" metalness={0.7} roughness={0.3} />
      </mesh>
      {[0.2, 0.36, 0.52].map((px) => (
        <mesh key={px} position={[px, 1.33, 0.15]}>
          <cylinderGeometry args={[0.05, 0.04, 0.13, 8]} />
          <meshStandardMaterial color="#c98a4f" transparent opacity={0.85} />
        </mesh>
      ))}
      <group ref={steam}>
        {[0, 1, 2].map((i) => (
          <mesh key={i} position={[-0.4, 1.6, 0]}>
            <sphereGeometry args={[1, 8, 6]} />
            <meshBasicMaterial color="#fff4e6" transparent opacity={0.4} depthWrite={false} />
          </mesh>
        ))}
      </group>
      {/* board (ASCII only: 3D text font is Latin) */}
      <mesh position={[0, 1.95, 0.5]}>
        <boxGeometry args={[1.3, 0.34, 0.04]} />
        <meshStandardMaterial color="#fff1de" />
      </mesh>
      <Text font={FONTS.display} position={[0, 1.95, 0.53]} fontSize={0.2} color="#8c2f4a" anchorX="center" anchorY="middle">
        CHAI · RS 15
      </Text>
    </group>
  )
}

export function Props() {
  return (
    <>
      {PROPS.autos.map((a, i) => (
        <AutoRickshaw key={i} {...a} />
      ))}
      <ChaiCart {...PROPS.chai} />
    </>
  )
}
