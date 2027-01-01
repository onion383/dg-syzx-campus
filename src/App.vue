<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { gateApproach } from './data/campus'
import Minimap from './components/Minimap.vue'
import TouchPad from './components/TouchPad.vue'
import { CampusExperience, type LoadingStage, type PlayerMapPose } from './three/experience'
import './styles/app.css'

type Status = 'loading' | 'ready' | 'error'

const container = ref<HTMLDivElement | null>(null)
const status = ref<Status>('loading')
const locked = ref(false)
const started = ref(false)
const isTouchScreen =
  typeof window !== 'undefined' &&
  (window.matchMedia?.('(pointer: coarse)').matches || navigator.maxTouchPoints > 0)
const padMode = ref(isTouchScreen)
const location = ref('东南门')
const errorMessage = ref('')
const progressLoaded = ref(0)
const progressTotal = ref(0)
const loadingStage = ref<LoadingStage>('download')
const pose = ref<PlayerMapPose | null>(null)
const destination = ref('')
const waitingForPlace = ref(false)
const preparingEntry = ref(false)
const anniversary = ref(false)
const viewpoints = [
  { name: '东南门 · 门卫室', x: 519, y: gateApproach.end + 31, yaw: -.69, pitch: .085 },
  { name: '体育馆正面', x: 532.5, y: 590, yaw: 0, pitch: .29 },
  { name: '体育馆 · 球场侧高窗', x: 283, y: 347, yaw: -Math.PI/2, pitch: .145 },
  { name: '体育馆 · 宿舍侧竖窗', x: 632, y: 452, yaw: 1.02, pitch: .46 },
  { name: '图书馆 · 东门大台阶', x: 381, y: 597.5, yaw: Math.PI/2, pitch: .39 },
  { name: '行政楼 · 主干道正面', x: 519, y: 595, yaw: Math.PI/2, pitch: .28 },
  { name: '行政楼 · 图书馆侧外廊', x: 356, y: 605, yaw: -1.22, pitch: .38 },
  { name: '体育馆 · 车坡与双侧台阶', x: 447, y: 523, yaw: Math.PI/2, pitch: .17 },
  { name: '4 号宿舍 · 篮球场正面', x: 290, y: 333, yaw: 0, pitch: .16 },
  { name: '高平台 · 运动器材', x: 250, y: 470, yaw: -.52, pitch: .06 },
  { name: '中心广场', x: 518, y: 1090, yaw: 0, pitch: 0.11 },
  { name: '医务室旁 · 高三入口', x: 456, y: 1036, yaw: Math.PI/2, pitch: .21 },
  { name: '高三 · 前庭护栏', x: 374, y: 1054, yaw: -2.06, pitch: -.28 },
  { name: '高三 · 亭前休息平台', x: 395, y: 1036, yaw: Math.PI, pitch: .04 },
  { name: '高三 · 低平台小阶梯', x: 451, y: 1086.5, yaw: Math.PI/2, pitch: .09 },
  { name: '高三 · 大平台与角亭', x: 402, y: 1106, yaw: -.52, pitch: .035 },
  { name: '二期 · 教学3号楼', x: 282, y: 979, yaw: Math.PI, pitch: .27 },
  { name: '三期 · 中庭平台', x: 204, y: 1024, yaw: 2.26, pitch: .37 },
  { name: '三期 · 架空连廊', x: 302, y: 1022, yaw: Math.PI/2, pitch: .28 },
  { name: '教学实验楼大台阶', x: 516, y: 820, yaw: Math.PI/2, pitch: 0.29 },
  { name: '一期 · 教学1号楼中庭', x: 250, y: 769, yaw: Math.PI, pitch: 0.62 },
  { name: '小舞台 · 一期连廊', x: 286, y: 978, yaw: -1.31, pitch: .2 },
  { name: '高三 · 风雨走廊', x: 341, y: 1064, yaw: 0, pitch: .05 },
  { name: '新旧教学楼 · 廊下转角', x: 384, y: 955, yaw: -.19, pitch: .02 },
  { name: '西北门 · 门外入口', x: 122, y: 86, yaw: Math.PI, pitch: -.055 },
  { name: '西北门 · 人行闸机', x: 113, y: 99, yaw: Math.PI, pitch: -.04 },
  { name: '四号宿舍 · 西北门钢梯', x: 167.75, y: 139.75, yaw: 0, pitch: -.5 },
  { name: '篮球场 · 西北门下坡', x: 128, y: 492, yaw: 0, pitch: -.12 },
  { name: '坡顶 · 斜围网', x: 134, y: 487, yaw: -.68, pitch: -.05 },
  { name: '图书馆 · 西侧全场', x: 135, y: 521, yaw: Math.PI, pitch: -.08 },
  { name: '蓄水池 · 草坪与水塔', x: 159, y: 733, yaw: .55, pitch: -.12 },
  { name: '办公楼 · 羽毛球场', x: 171, y: 774, yaw: Math.PI/2, pitch: -.14 },
  { name: '图书馆 · 沿路上坡', x: 171, y: 611, yaw: Math.PI, pitch: .11 },
  { name: '图书馆 · 西侧坡道', x: 171, y: 737, yaw: 0, pitch: -.09 },
  { name: '双天井 · 架空连廊', x: 250, y: 852, yaw: 0, pitch: .28 },
  { name: '科学楼 · 穿堂', x: 269, y: 824, yaw: -Math.PI/2, pitch: .03 },
  { name: '一期 · 穿楼口', x: 171, y: 767.5, yaw: -Math.PI/2, pitch: .085 },
  { name: '一期 · 西侧弧窗', x: 152, y: 775, yaw: -2.78, pitch: 0.44 },
  { name: '高三教学楼窗前', x: 245, y: 1052, yaw: Math.PI, pitch: 0.17 },
  { name: '1 号宿舍楼下', x: 608, y: 646, yaw: -Math.PI/2, pitch: .37 },
  { name: '老宿舍 · 楼梯间', x: 705.5, y: 659.25, yaw: 0, pitch: .18 },
  { name: '1 号饭堂前', x: 560, y: 820, yaw: -Math.PI/2, pitch: .28 },
  { name: '1 号饭堂 · 侧门', x: 678, y: 916, yaw: 0, pitch: .23 },
  { name: '2 号饭堂前', x: 539, y: 222, yaw: 0, pitch: 0.56 },
  { name: '田径场 · 入口1', x: 883, y: 959, yaw: -Math.PI / 2, pitch: -.16 },
  { name: '田径场 · 入口2', x: 883, y: 714, yaw: -Math.PI / 2, pitch: -.16 },
  { name: '田径场 · 南弯道', x: 1058, y: 985, yaw: Math.PI, pitch: -.1 },
  { name: '田径场 · 主席台', x: 1014, y: 863, yaw: Math.PI / 2, pitch: 0.12 },
]

let experience: CampusExperience | null = null
let errorTimer: number | undefined

// 下载占 0–78%，编译着色器 88%，首帧绘制 96%；进度条与阶段文案同步。
const progressPercent = computed(() => {
  if (status.value === 'ready') return 100
  if (loadingStage.value === 'first-frame') return 96
  if (loadingStage.value === 'compile') return 88
  if (progressTotal.value <= 0) return 0
  return Math.min(78, Math.round((progressLoaded.value / progressTotal.value) * 78))
})

const loadingText = computed(() => {
  if (loadingStage.value === 'compile') return '素材已就绪，正在编译场景着色器…'
  if (loadingStage.value === 'first-frame') return '正在生成首帧画面…'
  return '正在布置校园、加载贴图和天空…'
})

onMounted(() => {
  // 先让加载界面完成首帧绘制，再开始同步构建 3D 场景，避免白屏等待。
  requestAnimationFrame(() => setTimeout(initExperience, 0))
})

function initExperience(): void {
  if (!container.value) return
  try {
    experience = new CampusExperience(container.value, {
      onZoneLoaded: () => {
        if (anniversary.value) experience?.setGymAnniversary(true)
        updateDestination()
      },
      onReady: () => {
        status.value = 'ready'
      },
      onProgress: (loaded, total) => {
        progressLoaded.value = loaded
        progressTotal.value = total
      },
      onStage: (stage) => {
        loadingStage.value = stage
      },
      onLockChange: (value) => {
        locked.value = value
        if (value) started.value = true
      },
      onLocationChange: (label) => {
        location.value = label
      },
      onPlayerUpdate: (nextPose) => {
        pose.value = nextPose
      },
      onError: (message) => showError(message),
    })
    experience.setVirtualMode(padMode.value)
    if (import.meta.env.DEV) {
      ;(window as unknown as { __campusExperience?: CampusExperience }).__campusExperience =
        experience
    }
  } catch (error) {
    console.error(error)
    status.value = 'error'
    errorMessage.value =
      '无法初始化 WebGL 渲染器。请使用支持 WebGL 2 的桌面浏览器（建议 Chrome / Edge），并确认已启用硬件加速。'
  }
}

onBeforeUnmount(() => {
  if (errorTimer !== undefined) window.clearTimeout(errorTimer)
  experience?.dispose()
  experience = null
  if (import.meta.env.DEV) {
    delete (window as unknown as { __campusExperience?: CampusExperience }).__campusExperience
  }
})

function showError(message: string): void {
  errorMessage.value = message
  if (errorTimer !== undefined) window.clearTimeout(errorTimer)
  errorTimer = window.setTimeout(() => {
    if (errorMessage.value === message) errorMessage.value = ''
  }, 5000)
}

function updateDestination() {
  const place = viewpoints.find(p => p.name === destination.value)
  waitingForPlace.value = !!place && !experience?.canVisit(place.x, place.y)
}

watch(destination, () => {
  const place = viewpoints.find(p => p.name === destination.value)
  if (place) experience?.prepareDestination(place.x, place.y)
  updateDestination()
})

async function enter(): Promise<void> {
  if (preparingEntry.value || !experience) return
  const place = viewpoints.find(p => p.name === destination.value)
  if (place) experience.teleportToMap(place.x, place.y, place.yaw, place.pitch)
  else if(destination.value==='gate') experience.resetPlayer()
  destination.value=''
  // 场景资源（分区模型、shader、纹理上传、阴影）还没准备完时先等一会儿再进入，
  // 避免进入后走到接缝处才开始编译/上传导致掉帧。
  if (!experience.preparedForEntry) {
    preparingEntry.value = true
    try {
      await experience.waitForEntry()
    } finally {
      preparingEntry.value = false
    }
    if (!experience) return
  }
  experience.enter()
}

function togglePad(): void {
  padMode.value = !padMode.value
  experience?.setVirtualMode(padMode.value)
}

function exitTour(): void {
  if (padMode.value) experience?.exitVirtual()
  else if (document.pointerLockElement) document.exitPointerLock()
}
</script>

<template>
  <div class="app">
    <div ref="container" class="viewport"></div>
    <div class="vignette" aria-hidden="true"></div>

    <Transition name="fade">
      <div v-if="locked" class="hud">
        <header class="hud-top">
          <div class="brand glass">
            <span class="brand-mark" aria-hidden="true"></span>
            <div>
              <strong>东莞实验中学</strong>
              <small>3D 校园漫游 · 外景 v0</small>
            </div>
          </div>
          <div class="location glass">
            <span class="pin" aria-hidden="true"></span>
            <div>
              <small>当前位置</small>
              <strong>{{ location }}</strong>
            </div>
          </div>
        </header>

        <div class="minimap-position">
          <Minimap :pose="pose" />
        </div>

        <div class="crosshair" aria-hidden="true"></div>

        <button
          type="button"
          class="mode-toggle glass"
          @click="togglePad"
        >{{ padMode ? '切到键鼠' : '切到手柄' }}</button>

        <footer v-if="!padMode" class="controls-hint glass">
          <span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> 移动</span>
          <i></i>
          <span><kbd>鼠标</kbd> 环视</span>
          <i></i>
          <span><kbd>Shift</kbd> 奔跑</span>
          <i></i>
          <span><kbd>R</kbd> 回到东南门</span>
          <i></i>
          <span><kbd>Esc</kbd> 暂停</span>
        </footer>
        <footer v-else class="controls-hint glass touch-hint">
          左下摇杆移动 · 滑动屏幕环视 · 右侧按钮奔跑/退出
        </footer>
      </div>
    </Transition>

    <TouchPad
      v-if="locked && padMode && status !== 'error'"
      @move="(f, s) => experience?.setVirtualMove(f, s)"
      @sprint="(a) => experience?.setVirtualSprint(a)"
      @look="(dx, dy) => experience?.addLookDelta(dx, dy)"
      @reset="experience?.resetPlayer()"
      @pause="exitTour"
    />

    <section v-if="!locked && status !== 'error'" class="gate">
      <div class="panel glass-panel">
        <p class="eyebrow">DONGGUAN EXPERIMENTAL MIDDLE SCHOOL</p>
        <h1>东莞实验中学</h1>
        <p class="subtitle">3D 校园漫游 · 外景 v0</p>

        <p v-if="status === 'ready'" class="lead">
          沿主干道走过中心雕塑，或直接到教学楼中庭看看。按 Esc 可以切换地点。当前开放校园外景。
        </p>
        <p v-else class="lead">
          {{ loadingText }} <span class="progress-number">{{ progressPercent }}%</span>
        </p>

        <div v-if="status === 'loading'" class="progress" aria-hidden="true">
          <div class="progress-bar" :style="{ width: `${Math.max(progressPercent, 6)}%` }"></div>
        </div>

        <label v-if="status === 'ready'" class="destination">
          控制方式
          <span class="mode-switch">
            <button type="button" :class="{ on: padMode }" @click="padMode = true; experience?.setVirtualMode(true)">手柄</button>
            <button type="button" :class="{ on: !padMode }" @click="padMode = false; experience?.setVirtualMode(false)">键鼠</button>
          </span>
        </label>

        <ul v-if="status === 'ready' && !padMode" class="controls-grid">
          <li><kbd>W A S D</kbd><span>行走（方向键也可以）</span></li>
          <li><kbd>鼠标</kbd><span>环视四周</span></li>
          <li><kbd>Shift</kbd><span>加速奔跑</span></li>
          <li><kbd>R</kbd><span>回到东南门</span></li>
          <li><kbd>Esc</kbd><span>释放鼠标、暂停漫游</span></li>
        </ul>
        <ul v-else-if="status === 'ready'" class="controls-grid">
          <li><kbd>左下摇杆</kbd><span>前后左右行走</span></li>
          <li><kbd>滑动屏幕</kbd><span>环视四周</span></li>
          <li><kbd>奔跑</kbd><span>按住加速</span></li>
          <li><kbd>回校门 / 退出</kbd><span>重置或暂停漫游</span></li>
        </ul>

        <label class="destination">
          出发地点
          <select v-model="destination">
            <option value="">{{ started ? '当前位置' : '东南门' }}</option>
            <option v-if="started" value="gate">东南门</option>
            <option v-for="p in viewpoints" :value="p.name" :key="p.name">{{p.name}}</option>
          </select>
        </label>
          <label v-if="status==='ready'" class="destination">
            体育馆 · 三十周年校庆布置
            <input v-model="anniversary" type="checkbox" @change="experience?.setGymAnniversary(anniversary)" />
          </label>
          <button class="enter-button" :disabled="status !== 'ready' || waitingForPlace || preparingEntry" type="button" @click="enter">
          <span>{{ preparingEntry ? '正在准备场景资源…' : waitingForPlace ? '正在加载所选地点…' : destination ? '前往所选地点' : started ? '继续漫游' : '进入校园' }}</span>
          <span class="arrow" aria-hidden="true">→</span>
        </button>

        <p v-if="status === 'ready'" class="hint">
          {{
            padMode
              ? '移动端将启用虚拟手柄：左下摇杆行走、滑动屏幕环视；也可切换到键鼠模式。'
              : '点击后浏览器会锁定鼠标指针，按 Esc 可随时退出。建议使用桌面版 Chrome / Edge 和独立显卡。'
          }}
        </p>
        <p v-else class="hint">首次进入需要加载建筑、玻璃反射和天空，耗时取决于设备与网速。</p>

        <p class="legal-note">
          非官方校友个人作品，仅作校园可视化练习。布局参考用户提供的 2023 年校园示意图与公开卫星图；
          建筑高度、室内和细节多为估算，不代表学校官方信息。
        </p>
      </div>

      <aside v-if="status === 'ready'" class="gate-side">
        <Minimap :pose="pose" />
        <p class="side-note">小地图会显示你的位置和朝向</p>
      </aside>
    </section>

    <Transition name="toast">
      <div v-if="errorMessage && status !== 'error'" class="toast" role="alert">
        {{ errorMessage }}
      </div>
    </Transition>

    <div v-if="status === 'error'" class="webgl-error">
      <div class="glass-panel error-card">
        <h2>无法启动 3D 场景</h2>
        <p>{{ errorMessage }}</p>
      </div>
    </div>
  </div>
</template>
