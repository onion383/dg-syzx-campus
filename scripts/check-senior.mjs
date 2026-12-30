// Run with node scripts/check-senior.mjs. Uses Vite's TS loader and no browser.
import assert from 'node:assert/strict'
import { createServer } from 'vite'
const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
try {
  const {
    SENIOR_RAMP: r,
    SENIOR_Y: height,
    SENIOR_STAIRS: s,
    groundHeightAtMap: sample,
    groundHeightAtWorld: world,
  } = await vite.ssrLoadModule('/src/data/terrain.ts')
  const { mapToWorld } = await vite.ssrLoadModule('/src/data/campus.ts')
  const { buildSeniorApproach } = await vite.ssrLoadModule('/src/three/seniorApproach.ts')
  const THREE = await import('three')
  const group = new THREE.Group()
  const obstacles = []
  const flat = new THREE.MeshStandardMaterial()
  const materials = new Proxy({}, { get: () => flat })
  buildSeniorApproach(group, obstacles, materials)
  group.updateMatrixWorld(true)
  const ramp = group.getObjectByName('clinic-to-teach3')
  assert.ok(ramp)
  const ray = new THREE.Raycaster()
  const mid = r.y + r.h / 2
  for (const lane of [mid - 4, mid, mid + 4]) {
    let prev = 0
    for (let x = r.x + r.w; x >= r.x; x -= 0.25) {
      const p = mapToWorld(x, lane)
      const h = world(p.x, p.z)
      assert.ok(h >= prev - 1e-6 && h - prev <= height * .25 / r.w + 1e-6)
      prev = h
      if (x === r.x + r.w || x === r.x) continue
      ray.set(new THREE.Vector3(p.x, height + 1, p.z), new THREE.Vector3(0, -1, 0))
      const hit = ray.intersectObject(ramp)[0]
      assert.ok(hit && Math.abs(hit.point.y - h) < 0.015, 'ramp surface and player height must agree')
      const player = new THREE.Box3().setFromCenterAndSize(
        new THREE.Vector3(p.x, h + 0.9, p.z),
        new THREE.Vector3(0.72, 1.44, 0.72),
      )
      assert.ok(!obstacles.some((b) => b.intersectsBox(player)))
    }
    assert.equal(sample(r.x, lane), height)
  }
  assert.equal(sample(518, mid), 0)
  assert.equal(sample(245, 1052), height)
  assert.ok(Math.abs(sample(s.x + s.w / 2, s.y) - height) < 1e-8)
  assert.equal(sample(s.x + s.w / 2, s.y + s.h), 0)
  console.log('Senior approach verified: three lanes, landings, mesh height and clearance.')
} finally {
  await vite.close()
}
