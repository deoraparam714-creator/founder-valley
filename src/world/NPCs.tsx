import { Html, RoundedBox, Text } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useRef, useState } from 'react'
import * as THREE from 'three'
import { money, runwayLabel } from '../game/format'
import { useGame } from '../game/store'
import type { Stats } from '../game/types'
import { FONTS } from './fonts'
import { player } from './playerState'

interface NPCDef {
  name: string
  role: string
  x: number
  z: number
  face: number
  shirt: string
  pants: string
  hair: string
  skin: string
  prop: 'cup' | 'laptop' | 'phone'
  vest?: string
  lines: (s: Stats, month: number) => string[]
}

export const NPCS: NPCDef[] = [
  {
    name: 'Kavya',
    role: 'Angel investor',
    skin: '#b07447',
    x: -12.2,
    z: -2.6,
    face: 0.4,
    shirt: '#f2efe9',
    pants: '#4a3b6b',
    hair: '#2a1a24',
    prop: 'cup',
    lines: (s) => [
      s.mrr < 0.5
        ? 'Revenue fixes almost everything. Even a little of it.'
        : `${money(s.mrr)} a month? Okay. Now I'm listening.`,
      s.equity < 85 ? `You've already sold ${Math.round(100 - s.equity)}%? Careful. You'll want that later.` : 'Never take money from someone who wants a board seat on day one.',
    ],
  },
  {
    name: 'Dev',
    role: 'Two-time founder',
    skin: '#8f5a34',
    x: 3.6,
    z: -1.6,
    face: -0.3,
    shirt: '#ffd166',
    pants: '#2e2950',
    hair: '#4a2c1d',
    prop: 'laptop',
    lines: (s) => [
      s.runway < 4 && Number.isFinite(s.runway)
        ? `${runwayLabel(s.runway)} months of runway? I've been there. Cut burn before you need to.`
        : 'My first startup died with 40,000 free users and zero revenue. Don\'t be me.',
      s.morale < 50 ? 'Your team looks fried. Morale is a lagging indicator, friend.' : 'Talk to five customers this week. Not your batchmates. Customers.',
    ],
  },
  {
    name: 'Ananya',
    role: 'Associate, Kaveri Ridge',
    skin: '#c08a5c',
    x: 12.6,
    z: -2.2,
    face: 0.5,
    shirt: '#cfe3ff',
    pants: '#232b4a',
    hair: '#1d1620',
    prop: 'phone',
    vest: '#2f4058',
    lines: (s, m) => [
      m <= 2 ? 'Vikram takes meetings on the ninth floor. He asks about burn. Every time.' : `Month ${m}, na? Vikram will ask what changed since month one.`,
      s.mrr >= 3 ? `People are talking about your ${money(s.mrr)} MRR. Go upstairs.` : 'Bring real numbers. He can smell a hockey-stick slide from the lift.',
    ],
  },
]

function NPC({ def }: { def: NPCDef }) {
  const root = useRef<THREE.Group>(null!)
  const body = useRef<THREE.Group>(null!)
  const [near, setNear] = useState(false)
  const [lineIdx, setLineIdx] = useState(0)
  const stats = useGame((s) => s.stats)
  const month = useGame((s) => s.month)
  const phase = useGame((s) => s.phase)
  const nearRef = useRef(false)

  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime + def.x
    const dist = Math.hypot(player.pos.x - def.x, player.pos.z - def.z)
    const isNear = dist < 3.6 && phase === 'street'
    if (isNear !== nearRef.current) {
      nearRef.current = isNear
      setNear(isNear)
      if (isNear) setLineIdx((i) => i + 1)
    }
    const targetYaw = isNear ? Math.atan2(player.pos.x - def.x, player.pos.z - def.z) : def.face
    let d = targetYaw - root.current.rotation.y
    while (d > Math.PI) d -= Math.PI * 2
    while (d < -Math.PI) d += Math.PI * 2
    root.current.rotation.y += d * (1 - Math.exp(-5 * dt))
    body.current.position.y = Math.sin(t * 1.6) * 0.02
    body.current.rotation.z = Math.sin(t * 0.8) * 0.025
  })

  const lines = def.lines(stats, month)
  const line = lines[lineIdx % lines.length]

  return (
    <group position={[def.x, 0, def.z]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
        <circleGeometry args={[0.45, 20]} />
        <meshBasicMaterial color="#1b1530" transparent opacity={0.3} depthWrite={false} />
      </mesh>
      <group ref={root} rotation={[0, def.face, 0]}>
        <group ref={body}>
          {[-0.15, 0.15].map((x) => (
            <mesh key={x} position={[x, 0.4, 0]} castShadow>
              <capsuleGeometry args={[0.11, 0.5, 4, 8]} />
              <meshStandardMaterial color={def.pants} />
            </mesh>
          ))}
          <mesh position={[0, 1.1, 0]} castShadow>
            <capsuleGeometry args={[0.33, 0.45, 6, 12]} />
            <meshStandardMaterial color={def.shirt} />
          </mesh>
          {def.vest && (
            <mesh position={[0, 1.12, 0]}>
              <capsuleGeometry args={[0.35, 0.34, 6, 12]} />
              <meshStandardMaterial color={def.vest} roughness={0.9} />
            </mesh>
          )}
          {[-0.42, 0.42].map((x, i) => (
            <mesh key={x} position={[x, 1.08, i ? 0.15 : 0]} rotation={[i ? -0.9 : 0, 0, 0]} castShadow>
              <capsuleGeometry args={[0.09, 0.4, 4, 8]} />
              <meshStandardMaterial color={def.vest ? def.shirt : def.shirt} />
            </mesh>
          ))}
          <RoundedBox args={[0.5, 0.52, 0.48]} radius={0.18} smoothness={4} position={[0, 1.78, 0]} castShadow>
            <meshStandardMaterial color={def.skin} />
          </RoundedBox>
          <RoundedBox args={[0.54, 0.2, 0.52]} radius={0.08} position={[0, 2.02, -0.03]}>
            <meshStandardMaterial color={def.hair} />
          </RoundedBox>
          {[-0.1, 0.1].map((x) => (
            <mesh key={x} position={[x, 1.8, 0.245]}>
              <boxGeometry args={[0.05, 0.07, 0.01]} />
              <meshBasicMaterial color="#1b1530" />
            </mesh>
          ))}
          {def.prop === 'cup' && (
            <mesh position={[0.42, 1.12, 0.42]}>
              <cylinderGeometry args={[0.08, 0.06, 0.2, 10]} />
              <meshStandardMaterial color="#fff1de" />
            </mesh>
          )}
          {def.prop === 'laptop' && (
            <group position={[0, 1.0, 0.45]} rotation={[-0.2, 0, 0]}>
              <mesh>
                <boxGeometry args={[0.6, 0.03, 0.4]} />
                <meshStandardMaterial color="#b9c0cc" metalness={0.6} roughness={0.3} />
              </mesh>
              <mesh position={[0, 0.18, -0.2]} rotation={[-1.2, 0, 0]}>
                <boxGeometry args={[0.6, 0.4, 0.02]} />
                <meshStandardMaterial color="#b9c0cc" emissive="#9ad8ff" emissiveIntensity={0.3} />
              </mesh>
            </group>
          )}
          {def.prop === 'phone' && (
            <mesh position={[0.4, 1.25, 0.45]} rotation={[-0.6, 0, 0]}>
              <boxGeometry args={[0.12, 0.22, 0.02]} />
              <meshStandardMaterial color="#111" emissive="#9ad8ff" emissiveIntensity={0.6} />
            </mesh>
          )}
        </group>
      </group>
      <Text font={FONTS.sans} position={[0, 2.62, 0]} fontSize={0.2} color="#fff4e6" outlineWidth={0.015} outlineColor="#1b1530" anchorX="center">
        {def.name}
      </Text>
      <Text font={FONTS.sans} position={[0, 2.42, 0]} fontSize={0.12} color="#ffd166" outlineWidth={0.01} outlineColor="#1b1530" anchorX="center" letterSpacing={0.08}>
        {def.role.toUpperCase()}
      </Text>
      {near && (
        <Html position={[0, 3.05, 0]} center distanceFactor={9} zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
          <div className="speech-bubble">{line}</div>
        </Html>
      )}
    </group>
  )
}

export function NPCs() {
  return (
    <>
      {NPCS.map((n) => (
        <NPC key={n.name} def={n} />
      ))}
    </>
  )
}
