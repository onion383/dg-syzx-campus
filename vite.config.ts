import { defineConfig, type Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'
// @ts-expect-error 项目未安装 @types/node，仅在构建配置中使用这两个 Node API
import { rmSync } from 'node:fs'
// @ts-expect-error 项目未安装 @types/node，仅在构建配置中使用这两个 Node API
import { resolve } from 'node:path'

// 仅在构建产物中排除的历史遗留模型与未引用贴图（public/ 源文件保持不动）。
const PRUNE_PUBLIC = [
  'models/admin.glb',
  'models/canteen1.glb',
  'models/dorm1.glb',
  'models/dorm2.glb',
  'models/dorm3.glb',
  'models/dorm4.glb',
  'models/library.glb',
  'models/teach2.glb',
  'models/teach3.glb',
  'textures/brick',
  'textures/woodfloor',
]

// DRACOLoader 源码里的 new URL(...) 会让 Vite 额外产出一套解码器，但运行时用的是 public/draco。
const DROP_BUNDLE_ASSET = /^assets\/draco_(?:decoder|wasm_wrapper)-.*\.(?:js|wasm)$/

function pruneBuildOutput(): Plugin {
  let outDir = ''
  return {
    name: 'prune-build-output',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir)
    },
    generateBundle(_options, bundle) {
      for (const fileName of Object.keys(bundle)) {
        if (DROP_BUNDLE_ASSET.test(fileName)) delete bundle[fileName]
      }
    },
    closeBundle() {
      for (const rel of PRUNE_PUBLIC) rmSync(resolve(outDir, rel), { recursive: true, force: true })
    },
  }
}

export default defineConfig({
  base: './',
  plugins: [vue(), pruneBuildOutput()],
  optimizeDeps: { entries: ['index.html'] },
  server: {
    watch: { ignored: ['**/.tools/**', '**/blender/**', '**/photos/**', '**/research/**'] },
    host: '127.0.0.1',
    port: 5173,
  },
})
