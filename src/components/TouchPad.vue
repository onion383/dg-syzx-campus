<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'

const emit = defineEmits<{
  move: [forward: number, strafe: number]
  sprint: [active: boolean]
  look: [dx: number, dy: number]
  reset: []
  pause: []
}>()

const STICK_RADIUS = 46
const stick = ref<HTMLDivElement | null>(null)
const knobX = ref(0)
const knobY = ref(0)
const stickPointer = ref<number | null>(null)
const lookPointer = ref<number | null>(null)
const lookLast = { x: 0, y: 0 }
const sprinting = ref(false)

function updateStick(clientX: number, clientY: number): void {
  const el = stick.value
  if (!el) return
  const rect = el.getBoundingClientRect()
  const cx = rect.left + rect.width / 2
  const cy = rect.top + rect.height / 2
  let dx = clientX - cx
  let dy = clientY - cy
  const dist = Math.hypot(dx, dy)
  if (dist > STICK_RADIUS) {
    dx = (dx / dist) * STICK_RADIUS
    dy = (dy / dist) * STICK_RADIUS
  }
  knobX.value = dx
  knobY.value = dy
  emit('move', -dy / STICK_RADIUS, dx / STICK_RADIUS)
}

function onStickDown(event: PointerEvent): void {
  if (stickPointer.value !== null) return
  stickPointer.value = event.pointerId
  ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
  updateStick(event.clientX, event.clientY)
}

function onStickMove(event: PointerEvent): void {
  if (stickPointer.value !== event.pointerId) return
  updateStick(event.clientX, event.clientY)
}

function onStickUp(event: PointerEvent): void {
  if (stickPointer.value !== event.pointerId) return
  stickPointer.value = null
  knobX.value = 0
  knobY.value = 0
  emit('move', 0, 0)
}

function onLookDown(event: PointerEvent): void {
  if (lookPointer.value !== null) return
  lookPointer.value = event.pointerId
  lookLast.x = event.clientX
  lookLast.y = event.clientY
  ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
}

function onLookMove(event: PointerEvent): void {
  if (lookPointer.value !== event.pointerId) return
  const dx = event.clientX - lookLast.x
  const dy = event.clientY - lookLast.y
  lookLast.x = event.clientX
  lookLast.y = event.clientY
  emit('look', dx, dy)
}

function onLookUp(event: PointerEvent): void {
  if (lookPointer.value !== event.pointerId) return
  lookPointer.value = null
}

function setSprint(active: boolean): void {
  sprinting.value = active
  emit('sprint', active)
}

onBeforeUnmount(() => {
  emit('move', 0, 0)
  emit('sprint', false)
})
</script>

<template>
  <div class="touch-layer">
    <div
      class="touch-look"
      @pointerdown="onLookDown"
      @pointermove="onLookMove"
      @pointerup="onLookUp"
      @pointercancel="onLookUp"
    />

    <div
      ref="stick"
      class="touch-stick"
      @pointerdown="onStickDown"
      @pointermove="onStickMove"
      @pointerup="onStickUp"
      @pointercancel="onStickUp"
    >
      <div class="stick-ring" />
      <div class="stick-knob" :style="{ transform: `translate(${knobX}px, ${knobY}px)` }" />
      <span class="stick-label">移动</span>
    </div>

    <div class="touch-actions">
      <button
        type="button"
        class="touch-btn touch-sprint"
        :class="{ active: sprinting }"
        @pointerdown.prevent="setSprint(true)"
        @pointerup.prevent="setSprint(false)"
        @pointercancel.prevent="setSprint(false)"
        @pointerleave.prevent="setSprint(false)"
      >奔跑</button>
      <button type="button" class="touch-btn" @click="emit('reset')">回校门</button>
      <button type="button" class="touch-btn" @click="emit('pause')">退出</button>
    </div>
  </div>
</template>
