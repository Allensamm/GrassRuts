import * as THREE from 'three'
import { gsap } from 'gsap'
import {
  insideNigeria,
  LABELLED_CITIES,
  NIGERIA_OUTLINE,
  STATE_CAPITALS,
  type MapPin,
} from '@/lib/nigeria-geo'

/**
 * A tilted dot-matrix map of Nigeria with one pin per public report.
 * Pin height shows support toward the threshold; colour shows status.
 * Framework-free: the React wrapper owns the DOM nodes and calls dispose().
 */

const CENTER: [number, number] = [8.667, 9.08]
const STATUS_COLOR: Record<string, string> = {
  // Darker than the legend grey so new reports stand out against the dots.
  pending: '#3c4550',
  high_priority: '#d4361f',
  in_review: '#2f63d6',
  resolved: '#d38a00',
  verified: '#138a51',
}
const STATUS_LABEL: Record<string, string> = {
  pending: 'Reported',
  high_priority: 'High priority',
  in_review: 'Under review',
  resolved: 'Awaiting verification',
  verified: 'Community verified',
}

const toVec = ([lng, lat]: [number, number], y = 0) =>
  new THREE.Vector3(lng - CENTER[0], y, -(lat - CENTER[1]))

export interface SceneOptions {
  canvas: HTMLCanvasElement
  container: HTMLElement
  tooltip: HTMLElement
  labels: HTMLElement
  pins: MapPin[]
  reducedMotion: boolean
  onSelect: (id: string) => void
  onReady: () => void
}

export function createNigeriaScene(opts: SceneOptions): (() => void) | null {
  const { canvas, container, tooltip, labels, pins, reducedMotion } = opts

  let renderer: THREE.WebGLRenderer
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'low-power',
    })
  } catch {
    return null
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  renderer.setClearColor(0x000000, 0)

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100)
  const lookAt = new THREE.Vector3(-0.3, 0, 0.25)
  const cameraHome = new THREE.Vector3(-0.3, 15, 12.1)
  const cameraStart = new THREE.Vector3(-0.3, 19, 17.5)
  /** Camera position before the narrow-screen distance correction. */
  const rig = new THREE.Vector3()
  let distanceScale = 1
  const world = new THREE.Group()
  scene.add(world)

  // ── Landmass slab ──────────────────────────────────────────────────────
  const shape = new THREE.Shape(
    NIGERIA_OUTLINE.map(
      ([lng, lat]) => new THREE.Vector2(lng - CENTER[0], lat - CENTER[1]),
    ),
  )
  const SLAB = 0.16
  const slabGeometry = new THREE.ExtrudeGeometry(shape, {
    depth: SLAB,
    bevelEnabled: false,
  })
  slabGeometry.rotateX(-Math.PI / 2)
  slabGeometry.translate(0, -SLAB - 0.02, 0)
  const slabTop = new THREE.MeshBasicMaterial({
    color: '#eef0f3',
    transparent: true,
    opacity: 0,
  })
  const slabSide = new THREE.MeshBasicMaterial({
    color: '#d5dae0',
    transparent: true,
    opacity: 0,
  })
  const slab = new THREE.Mesh(slabGeometry, [slabTop, slabSide])
  world.add(slab)

  const outlineGeometry = new THREE.BufferGeometry().setFromPoints(
    NIGERIA_OUTLINE.map((p) => toVec(p, -0.015)),
  )
  const outlineMaterial = new THREE.LineBasicMaterial({
    color: '#8a929c',
    transparent: true,
    opacity: 0,
  })
  world.add(new THREE.LineLoop(outlineGeometry, outlineMaterial))

  // ── Dot matrix with report density ─────────────────────────────────────
  const SPACING = 0.17
  const positions: number[] = []
  const delays: number[] = []
  const heat: number[] = []
  const maxDistance = 7
  let row = 0
  for (let lat = 4.2; lat <= 14; lat += SPACING * 0.866, row++) {
    for (let lng = 2.6; lng <= 14.8; lng += SPACING) {
      const x = lng + (row % 2 ? SPACING / 2 : 0)
      if (!insideNigeria([x, lat])) continue
      const v = toVec([x, lat])
      positions.push(v.x, 0, v.z)
      delays.push(
        Math.min(1, Math.hypot(v.x, v.z) / maxDistance) * 0.7 +
          Math.random() * 0.15,
      )
      let h = 0
      for (const pin of pins) {
        const d2 = (pin.at[0] - x) ** 2 + (pin.at[1] - lat) ** 2
        h += 0.7 * Math.exp(-d2 / (2 * 0.32 ** 2))
      }
      heat.push(Math.min(1, h))
    }
  }
  const dotGeometry = new THREE.BufferGeometry()
  dotGeometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(positions, 3),
  )
  dotGeometry.setAttribute('aDelay', new THREE.Float32BufferAttribute(delays, 1))
  dotGeometry.setAttribute('aHeat', new THREE.Float32BufferAttribute(heat, 1))
  const dotUniforms = {
    uProgress: { value: 0 },
    uTime: { value: 0 },
    uWave: { value: reducedMotion ? 0 : 1 },
    uSize: { value: 4.4 },
    uPixelRatio: { value: renderer.getPixelRatio() },
    uBase: { value: new THREE.Color('#b9bfc7') },
    uHot: { value: new THREE.Color('#3c4550') },
  }
  const dotMaterial = new THREE.ShaderMaterial({
    uniforms: dotUniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      uniform float uProgress;
      uniform float uTime;
      uniform float uWave;
      uniform float uSize;
      uniform float uPixelRatio;
      attribute float aDelay;
      attribute float aHeat;
      varying float vHeat;
      varying float vAlpha;
      void main() {
        float t = clamp((uProgress - aDelay) / 0.35, 0.0, 1.0);
        float e = 1.0 - pow(1.0 - t, 3.0);
        vec3 p = position;
        p.y += (e - 1.0) * 0.8;
        p.y += uWave * sin(uTime * 0.7 + position.x * 0.55 + position.z * 0.35) * 0.03;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = uSize * uPixelRatio * (1.0 + aHeat * 0.35) * (12.0 / -mv.z);
        vHeat = aHeat;
        vAlpha = e;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uBase;
      uniform vec3 uHot;
      varying float vHeat;
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        if (d > 0.5) discard;
        float edge = smoothstep(0.5, 0.36, d);
        vec3 color = mix(uBase, uHot, smoothstep(0.04, 0.95, vHeat));
        gl_FragColor = vec4(color, edge * vAlpha);
      }
    `,
  })
  world.add(new THREE.Points(dotGeometry, dotMaterial))

  // ── State capitals ─────────────────────────────────────────────────────
  const capitals = Object.values(STATE_CAPITALS)
  const capitalMaterial = new THREE.MeshBasicMaterial({
    color: '#3c4550',
    transparent: true,
    opacity: 0,
  })
  const capitalGeometry = new THREE.CircleGeometry(0.045, 16)
  capitalGeometry.rotateX(-Math.PI / 2)
  const capitalMesh = new THREE.InstancedMesh(
    capitalGeometry,
    capitalMaterial,
    capitals.length,
  )
  const m = new THREE.Matrix4()
  capitals.forEach((c, i) => {
    const v = toVec(c.at, 0.012)
    m.makeTranslation(v.x, v.y, v.z)
    capitalMesh.setMatrixAt(i, m)
  })
  world.add(capitalMesh)

  const labelNodes = LABELLED_CITIES.map((state) => {
    const capital = STATE_CAPITALS[state]
    const node = document.createElement('span')
    node.textContent = capital.city
    node.className =
      'mono absolute -translate-x-1/2 translate-y-2 whitespace-nowrap text-[10.5px] uppercase tracking-[0.08em] text-ink-2 opacity-0 [text-shadow:0_0_3px_#fff,0_0_3px_#fff,0_0_6px_#fff]'
    labels.appendChild(node)
    return { node, at: toVec(capital.at, 0) }
  })

  // ── Pins ───────────────────────────────────────────────────────────────
  const count = Math.max(pins.length, 1)
  const stemGeometry = new THREE.CylinderGeometry(0.024, 0.024, 1, 8)
  stemGeometry.translate(0, 0.5, 0)
  const stems = new THREE.InstancedMesh(
    stemGeometry,
    new THREE.MeshBasicMaterial(),
    count,
  )
  const heads = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.125, 20, 14),
    new THREE.MeshBasicMaterial(),
    count,
  )
  const baseGeometry = new THREE.CircleGeometry(0.17, 28)
  baseGeometry.rotateX(-Math.PI / 2)
  const bases = new THREE.InstancedMesh(
    baseGeometry,
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.22, depthWrite: false }),
    count,
  )
  const hits = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.26, 8, 6),
    new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }),
    count,
  )
  stems.count = heads.count = bases.count = hits.count = pins.length
  const grow = pins.map(() => ({ value: reducedMotion ? 1 : 0 }))
  const heights = pins.map((p) => 0.55 + 1.6 * Math.min(1, p.support))
  const anchors = pins.map((p) => toVec(p.at))
  const color = new THREE.Color()
  pins.forEach((pin, i) => {
    color.set(STATUS_COLOR[pin.status] ?? STATUS_COLOR.pending)
    stems.setColorAt(i, color)
    heads.setColorAt(i, color)
    bases.setColorAt(i, color)
  })
  world.add(bases, stems, heads, hits)

  const pulses = pins
    .map((pin, i) => ({ pin, i }))
    .filter(({ pin }) => pin.status === 'high_priority')
    .slice(0, 40)
    .map(({ i }) => {
      const geometry = new THREE.RingGeometry(0.1, 0.13, 40)
      geometry.rotateX(-Math.PI / 2)
      const material = new THREE.MeshBasicMaterial({
        color: STATUS_COLOR.high_priority,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      })
      const mesh = new THREE.Mesh(geometry, material)
      mesh.position.copy(anchors[i]).setY(0.01)
      world.add(mesh)
      return { mesh, material, offset: Math.random(), index: i }
    })

  let hovered = -1
  const s = new THREE.Vector3()
  const q = new THREE.Quaternion()
  const p = new THREE.Vector3()
  function updatePins() {
    pins.forEach((_, i) => {
      const g = grow[i].value
      const a = anchors[i]
      const h = heights[i] * g
      const lift = i === hovered ? 1.45 : 1
      stems.setMatrixAt(i, m.compose(p.set(a.x, 0, a.z), q, s.set(1, Math.max(h, 0.0001), 1)))
      heads.setMatrixAt(i, m.compose(p.set(a.x, h, a.z), q, s.setScalar(Math.max(g, 0.0001) * lift)))
      bases.setMatrixAt(i, m.compose(p.set(a.x, 0.008, a.z), q, s.setScalar(Math.max(g, 0.0001))))
    })
    for (const mesh of [stems, heads, bases]) mesh.instanceMatrix.needsUpdate = true
  }
  updatePins()
  // Hover targets sit at each pin's full height, whatever the intro is doing.
  pins.forEach((_, i) => {
    const a = anchors[i]
    hits.setMatrixAt(i, m.compose(p.set(a.x, heights[i], a.z), q, s.setScalar(1)))
  })
  hits.instanceMatrix.needsUpdate = true
  hits.computeBoundingSphere()

  // ── Sizing ─────────────────────────────────────────────────────────────
  function resize() {
    const width = container.clientWidth
    const height = container.clientHeight
    if (!width || !height) return
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    // Keep all of Nigeria in frame on narrow containers.
    distanceScale = Math.max(1, 1.32 / camera.aspect)
    camera.updateProjectionMatrix()
    needsRender = true
  }
  const resizeObserver = new ResizeObserver(resize)
  resizeObserver.observe(container)

  // ── Interaction ────────────────────────────────────────────────────────
  const pointer = new THREE.Vector2(2, 2)
  const target = { x: 0, y: 0 }
  const raycaster = new THREE.Raycaster()
  let needsRender = true

  function onMove(event: PointerEvent) {
    const rect = container.getBoundingClientRect()
    const nx = (event.clientX - rect.left) / rect.width
    const ny = (event.clientY - rect.top) / rect.height
    pointer.set(nx * 2 - 1, -(ny * 2 - 1))
    if (!reducedMotion) {
      target.y = (nx - 0.5) * 0.22
      target.x = (ny - 0.5) * 0.06
    }
    needsRender = true
  }
  function onLeave() {
    pointer.set(2, 2)
    target.x = target.y = 0
    needsRender = true
  }
  function onClick() {
    if (hovered >= 0) opts.onSelect(pins[hovered].id)
  }
  container.addEventListener('pointermove', onMove)
  container.addEventListener('pointerleave', onLeave)
  container.addEventListener('click', onClick)

  function showTooltip(index: number) {
    if (index < 0) {
      tooltip.hidden = true
      container.style.cursor = ''
      return
    }
    const pin = pins[index]
    tooltip.replaceChildren()
    const meta = document.createElement('span')
    meta.className = 'mono block text-[11px] text-ink-3'
    meta.textContent = `${pin.ref} · ${STATUS_LABEL[pin.status] ?? pin.status}`
    const title = document.createElement('span')
    title.className = 'mt-0.5 block font-semibold leading-snug text-ink'
    title.textContent = pin.title
    tooltip.append(meta, title)
    if (pin.approximate) {
      const note = document.createElement('span')
      note.className = 'mt-1 block text-[11.5px] text-ink-3'
      note.textContent = 'Shown near the state capital'
      tooltip.append(note)
    }
    tooltip.hidden = false
    container.style.cursor = 'pointer'
  }

  const projected = new THREE.Vector3()
  function place(node: HTMLElement, at: THREE.Vector3) {
    projected.copy(at).applyMatrix4(world.matrixWorld).project(camera)
    node.style.left = `${((projected.x + 1) / 2) * 100}%`
    node.style.top = `${((1 - projected.y) / 2) * 100}%`
  }

  // ── Intro ──────────────────────────────────────────────────────────────
  rig.copy(reducedMotion ? cameraHome : cameraStart)
  const intro = gsap.timeline({ paused: true, onUpdate: () => void (needsRender = true) })
  if (reducedMotion) {
    dotUniforms.uProgress.value = 2
    slabTop.opacity = 1
    slabSide.opacity = 1
    outlineMaterial.opacity = 0.9
    capitalMaterial.opacity = 0.55
    labelNodes.forEach(({ node }) => (node.style.opacity = '1'))
  } else {
    intro
      .to(rig, { x: cameraHome.x, y: cameraHome.y, z: cameraHome.z, duration: 2.4, ease: 'power3.out' }, 0)
      .to(dotUniforms.uProgress, { value: 1.4, duration: 1.9, ease: 'none' }, 0)
      .to([slabTop, slabSide], { opacity: 1, duration: 1.2, ease: 'power1.out' }, 0.2)
      .to(outlineMaterial, { opacity: 0.9, duration: 1, ease: 'power1.out' }, 0.6)
      .to(capitalMaterial, { opacity: 0.55, duration: 0.8 }, 1.1)
      .to(grow, { value: 1, duration: 0.8, ease: 'back.out(1.7)', stagger: { each: 0.05, from: 'random' } }, 1.0)
      .to(labelNodes.map((l) => l.node), { opacity: 1, duration: 0.6, stagger: 0.08 }, 1.5)
  }

  // ── Loop ───────────────────────────────────────────────────────────────
  let visible = false
  let started = false
  let elapsed = 0
  const visibility = new IntersectionObserver(
    ([entry]) => {
      visible = entry.isIntersecting
      if (visible && !started) {
        started = true
        intro.play()
      }
      needsRender = true
    },
    { threshold: 0.15 },
  )
  visibility.observe(container)

  let readySent = false
  function tick(_time: number, deltaMs: number) {
    if (!visible || document.hidden) return
    const dt = Math.min(deltaMs, 50) / 1000
    elapsed += dt
    const animating = !reducedMotion
    if (animating) {
      dotUniforms.uTime.value = elapsed
      world.rotation.y += (target.y + Math.sin(elapsed * 0.18) * 0.05 - world.rotation.y) * 0.05
      world.rotation.x += (target.x - world.rotation.x) * 0.05
      for (const pulse of pulses) {
        const t = (elapsed * 0.55 + pulse.offset) % 1
        pulse.mesh.scale.setScalar(1 + t * 3.2)
        pulse.material.opacity = (1 - t) * 0.55 * grow[pulse.index].value
      }
    }
    if (!animating && !needsRender) return

    camera.position.copy(rig).sub(lookAt).multiplyScalar(distanceScale).add(lookAt)
    camera.lookAt(lookAt)
    world.updateMatrixWorld()

    raycaster.setFromCamera(pointer, camera)
    const hit = pointer.x > 1 ? [] : raycaster.intersectObject(hits)
    const next = hit.length && hit[0].instanceId != null ? hit[0].instanceId : -1
    if (next !== hovered) {
      hovered = next
      showTooltip(hovered)
    }
    updatePins()
    if (hovered >= 0) {
      const a = anchors[hovered]
      place(tooltip, new THREE.Vector3(a.x, heights[hovered] * grow[hovered].value + 0.25, a.z))
    }
    for (const label of labelNodes) place(label.node, label.at)

    renderer.render(scene, camera)
    needsRender = false
    if (!readySent) {
      readySent = true
      opts.onReady()
    }
  }
  gsap.ticker.add(tick)
  resize()

  return () => {
    gsap.ticker.remove(tick)
    intro.kill()
    gsap.killTweensOf(grow)
    resizeObserver.disconnect()
    visibility.disconnect()
    container.removeEventListener('pointermove', onMove)
    container.removeEventListener('pointerleave', onLeave)
    container.removeEventListener('click', onClick)
    container.style.cursor = ''
    labelNodes.forEach(({ node }) => node.remove())
    scene.traverse((object) => {
      const mesh = object as THREE.Mesh
      mesh.geometry?.dispose()
      const material = mesh.material as THREE.Material | THREE.Material[] | undefined
      if (Array.isArray(material)) material.forEach((mat) => mat.dispose())
      else material?.dispose()
    })
    renderer.dispose()
  }
}
