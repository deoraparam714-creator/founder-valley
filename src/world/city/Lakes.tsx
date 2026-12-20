/** The water of Ulsoor Lake and the Lalbagh lake: flat ellipses with slow animated ripples. */
import { useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import * as THREE from 'three'
import { WATER } from './plan'

const uTime = { value: 0 }

function waterMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: '#3d6c74', roughness: 0.14, metalness: 0.25 })
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uTime
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.0)).xyz;')
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nvarying vec3 vWp;')
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        vec2 q = vWp.xz * 0.45;
        vec2 g = vec2(sin(q.x * 1.7 + uTime * 1.1) + sin(q.y * 2.3 - uTime * 0.8 + q.x * 0.6),
                      cos(q.y * 1.9 + uTime * 0.9) + cos(q.x * 2.9 - uTime * 1.3 + q.y * 0.4));
        g += 0.5 * vec2(sin(q.x * 5.1 - uTime * 2.1 + q.y * 3.0), cos(q.y * 4.7 + uTime * 1.7 - q.x * 2.0));
        normal = normalize((viewMatrix * vec4(normalize(vec3(g.x * 0.05, 1.0, g.y * 0.05)), 0.0)).xyz);`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        diffuseColor.rgb *= 0.85 + 0.15 * sin(vWp.x * 0.05 + vWp.z * 0.07);`,
      )
  }
  m.customProgramCacheKey = () => 'city-water'
  return m
}

export function Lakes() {
  const mat = useMemo(waterMaterial, [])
  const geo = useMemo(() => new THREE.CircleGeometry(1, 64).rotateX(-Math.PI / 2), [])
  useFrame((_, dt) => {
    uTime.value += dt
  })
  return (
    <group name="city-water">
      {WATER.map((w, i) => (
        <mesh key={i} geometry={geo} material={mat} position={[w.x, -0.35, w.z]} scale={[w.rx + 0.3, 1, w.rz + 0.3]} receiveShadow />
      ))}
    </group>
  )
}
