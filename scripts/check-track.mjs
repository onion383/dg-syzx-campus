// Run with node scripts/check-track.mjs. Verifies terrain heights without a browser.
import assert from 'node:assert/strict'
import { createServer } from 'vite'

const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
try {
  const {
    fieldBounds,
    TRACK_DEPTH,
    TRACK_CHUTE_WIDTH,
    TRACK_APRON_WIDTH,
    TRACK_STAND_HALF_LENGTH,
    TRACK_ENTRIES,
    TRACK_ENTRY_DIMENSIONS: dim,
    TRACK_ENTRY_LANDING,
    groundHeightAtWorld,
  } = await vite.ssrLoadModule('/src/data/terrain.ts')
  const { track } = await vite.ssrLoadModule('/src/data/campus.ts')
  assert.equal(groundHeightAtWorld(track.center.x, track.center.z), -TRACK_DEPTH)
  assert.equal(groundHeightAtWorld(track.center.x, track.center.z + 30), -TRACK_DEPTH)
  assert.equal(groundHeightAtWorld(track.center.x - track.outerHalfWidth + 0.1, track.center.z), -TRACK_DEPTH)

  for (const entry of TRACK_ENTRIES) {
    const z = entry.centerZ
    assert.ok(entry.id === 'entry1' ? z > track.center.z : z < track.center.z)
    assert.equal(groundHeightAtWorld(dim.topX + 0.4, z), 0, `${entry.label} top landing should be level with campus`)
    assert.equal(groundHeightAtWorld(dim.topX - 1, z), 0, `${entry.label} approach should stay at 0m`)
    assert.equal(groundHeightAtWorld(dim.rampStartX - 0.05, z), 0, `${entry.label} top landing edge`)
    const midpoint = dim.rampStartX + (dim.rampEndX - dim.rampStartX) / 2
    assert.ok(
      Math.abs(groundHeightAtWorld(midpoint, z) + TRACK_DEPTH / 2) < 1e-8,
      `${entry.label} ramp midpoint should be half depth`,
    )
    assert.equal(groundHeightAtWorld(dim.rampEndX - 0.05, z) > -TRACK_DEPTH, true)
    assert.equal(groundHeightAtWorld(dim.rampEndX + 0.2, z), -TRACK_DEPTH)
    assert.equal(groundHeightAtWorld(dim.bottomX + 2, z), -TRACK_DEPTH)
    assert.ok(Math.abs(dim.rampStartX - dim.topX - TRACK_ENTRY_LANDING) < 1e-8)

    // 沿坡道中线走一遍：连续下降、无台阶突变，且坡度不会超过玩家的高差限制。
    let previous = groundHeightAtWorld(dim.topX - 0.6, z)
    let maxStep = 0
    for (let x = dim.topX - 0.6; x <= dim.bottomX + 8; x += 0.05) {
      const next = groundHeightAtWorld(x, z)
      assert.ok(previous - next >= -1e-9, 'entry path must never rise')
      maxStep = Math.max(maxStep, previous - next)
      assert.ok(previous - next <= 0.45, 'entry descent per step must stay walkable')
      previous = next
    }
    assert.ok(maxStep < 0.05, 'ramp should be continuous, not stepped')
  }
  assert.ok(Math.abs(dim.bottomX - dim.rampEndX - TRACK_APRON_WIDTH) < 1e-6)
  for (let dz=-78;dz<=78;dz+=.25) {
    assert.equal(groundHeightAtWorld(dim.rampEndX + TRACK_APRON_WIDTH/2, track.center.z+dz), -TRACK_DEPTH)
  }
  for (const dir of [-1,1]) {
    const z = track.center.z + dir * (TRACK_STAND_HALF_LENGTH - 1)
    assert.equal(groundHeightAtWorld(dim.bottomX + TRACK_CHUTE_WIDTH - .1,z), -TRACK_DEPTH)
    assert.equal(groundHeightAtWorld(dim.bottomX + TRACK_CHUTE_WIDTH + 1,z), -TRACK_DEPTH)
  }
  const {west,east,north,south} = fieldBounds
  for (const z of [north+1,south-1]) {
    for (const x of [west+1,track.center.x,east-1]) assert.equal(groundHeightAtWorld(x,z), -TRACK_DEPTH)
  }
  assert.equal(groundHeightAtWorld(east-1,track.center.z), -TRACK_DEPTH)
  // 看台背后的校园标高保持不变。
  assert.equal(groundHeightAtWorld(dim.topX - 1, track.center.z), 0)
  console.log('Track terrain verified: sunken field and two continuous, walkable ramps.')
} finally {
  await vite.close()
}
