/**
 * Where the city is detailed and lit: normally the player; in development a free test camera can take over
 * (window.__cityCam = { pos: [x, y, z], look: [x, y, z] }) so every district can be inspected and measured.
 */
export const cityFocus = { x: 0, z: 0, free: false }
