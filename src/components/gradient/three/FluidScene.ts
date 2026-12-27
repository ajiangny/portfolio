// src/components/gradient/three/FluidScene.ts
// Owns the THREE.WebGLRenderer, the Simulation, and the composite pass that
// draws the final picture. `supported` is false when WebGL2 or float color
// buffers are unavailable — the caller then leaves the CSS cream fallback.
import { WebGLRenderer, WebGLRenderTarget, NearestFilter, LinearFilter, Vector2, Vector3, Vector4, CanvasTexture } from 'three'
import { Simulation, type PointerState } from './Simulation'
import { ShaderPass } from './ShaderPass'
import { VERT, CELLS, COMPOSITE } from './shaders'
import { SIM, GRADIENT } from '../gradientConfig'
import type { SelectedPalette } from '../paletteSelect'

export interface UpdateOptions {
  pointer?: PointerState | null
  ambient?: boolean
  time: number
  iters: number
  palette: SelectedPalette
}

export interface PrewarmOptions {
  steps: number
  iters: number
  palette: SelectedPalette
}

export class FluidScene {
  supported: boolean
  renderer: WebGLRenderer | null
  simRes: number
  // Assigned only when WebGL2 + float render targets are available; every
  // method that touches them is gated on `supported`.
  sim!: Simulation
  composite!: ShaderPass
  /** The ground, a px to a dither cell; `composite` scales it up. The two share their uniforms. */
  private cells!: ShaderPass
  private ground = new WebGLRenderTarget(1, 1, { minFilter: NearestFilter, magFilter: NearestFilter, depthBuffer: false })

  constructor(canvas: HTMLCanvasElement) {
    this.supported = false
    this.renderer = null
    this.simRes = SIM.RES

    let renderer: WebGLRenderer
    try {
      renderer = new WebGLRenderer({
        canvas, antialias: false, alpha: false, powerPreference: 'high-performance',
      })
    } catch (e) {
      console.error('[FluidScene]', e)
      return
    }
    if (!renderer.capabilities.isWebGL2) { renderer.dispose(); return }
    const floatRT = renderer.extensions.get('EXT_color_buffer_float')
      || renderer.extensions.get('EXT_color_buffer_half_float')
    if (!floatRT) { renderer.dispose(); return }

    this.renderer = renderer
    this.sim = new Simulation(renderer, LinearFilter) // half-float linear is core in WebGL2
    this.composite = new ShaderPass(renderer, {
      vertexShader: VERT, fragmentShader: COMPOSITE,
      uniforms: {
        uDye: { value: null }, uVelocity: { value: null },
        uBase0: { value: new Vector3() }, uBase1: { value: new Vector3() },
        uInk: { value: new Vector3() },
        uDyeIntensity: { value: SIM.DYE_INTENSITY },
        uDyeMax: { value: SIM.DYE_MAX },
        uRefraction: { value: SIM.REFRACTION },
        uTime: { value: 0 },
        uGrain: { value: GRADIENT.GRAIN },
        uRes: { value: new Vector2(1, 1) },
        uMouse: { value: new Vector2(-1, -1) },
        uAberration: { value: GRADIENT.ABERRATION },
        uAberrationHot: { value: GRADIENT.ABERRATION_HOT },
        uDitherPx: { value: 0 },
        uLevels: { value: GRADIENT.DITHER_LEVELS },
        uText: { value: null },
        uCells: { value: this.ground.texture },
        uCellRes: { value: new Vector2(1, 1) },
        uTypeBox: { value: new Vector4(1, 1, 0, 0) },
        uTypeRoom: { value: new Vector2() },
        uDrift: { value: 1 },
        uTextColor: { value: new Vector3(14 / 255, 14 / 255, 16 / 255) },
        uTextLight: { value: new Vector3(238 / 255, 236 / 255, 231 / 255) },
        uTextWarp: { value: GRADIENT.TEXT_WARP },
        uTextSplit: { value: GRADIENT.TEXT_SPLIT },
        uSimH: { value: SIM.RES },
        uArtA: { value: null },
        uArtB: { value: null },
        uArtForm: { value: new Vector2(0, 0) },
        uArtStrength: { value: new Vector2(0, 0) },
        uWordA: { value: null },
        uWordB: { value: null },
        uMorph: { value: new Vector3(1, 0, 0) },
        uWordShift: { value: new Vector2(0, 0) },
        uPulses: { value: [new Vector4(), new Vector4(), new Vector4()] },
        uPulseLook: { value: new Vector3(GRADIENT.PULSE_PUSH, GRADIENT.PULSE_SPLIT, GRADIENT.PULSE_INK) },
        uArtZoom: { value: new Vector2(GRADIENT.ART_ZOOM, GRADIENT.ART_ZOOM_S) },
        uArtFromA: { value: new Vector3(0, 0, 0) },
        uArtFromB: { value: new Vector3(0, 0, 0) },
        uFlood: { value: 0 },
        uWet: { value: 0 },
        uFloodOrigin: { value: new Vector2(0.3, 0.3) },
        uRise: { value: 0 },
        uRiseColor: { value: new Vector3() },
        uRiseMix: { value: 1 },
        uRiseInk: { value: 1 },
        uScreen: { value: new Vector2(1, 1) },
      },
    })
    this.cells = new ShaderPass(renderer, { vertexShader: VERT, fragmentShader: CELLS, uniforms: this.composite.uniforms })
    this.supported = true
  }

  private draw() {
    this.cells.render(this.ground)
    this.composite.render(null)
  }

  setSimRes(res: number) { this.simRes = res }

  textTexture: CanvasTexture | null = null

  // Type drawn by the caller into `canvas` (alpha = coverage) is composited
  // inside the shader so the flow warps and splits it. Call markTextDirty()
  // after each redraw.
  setTextCanvas(canvas: HTMLCanvasElement | null) {
    if (!this.supported) return
    this.textTexture?.dispose()
    this.textTexture = null
    const u = this.composite.uniforms
    if (!canvas) { u.uText.value = null; this.setTypeBox(null); return }
    const tex = new CanvasTexture(canvas)
    tex.minFilter = LinearFilter
    tex.magFilter = LinearFilter
    tex.generateMipmaps = false
    this.textTexture = tex
    u.uText.value = tex
  }

  /** Where there is type, in uv, y up: left, bottom, right, top. Null: nowhere. */
  setTypeBox(box: readonly [number, number, number, number] | null) {
    if (!this.supported) return
    const u = this.composite.uniforms
    if (!box) { u.uTypeBox.value.set(9, 9, -9, -9); return }
    u.uTypeBox.value.set(...box)
    let amp = 0
    for (const p of u.uPulses.value as Vector4[]) amp += p.w
    const room = (GRADIENT.PULSE_PUSH + GRADIENT.PULSE_SPLIT * 1.7) * amp
    u.uTypeRoom.value.set(room, room)
  }

  // Scale how hard the flow bends and fringes the type (phones: their
  // coarser grid and constant ambient stir read much stronger).
  setTextFlow(k: number) {
    if (!this.supported) return
    this.composite.uniforms.uTextWarp.value = GRADIENT.TEXT_WARP * k
    this.composite.uniforms.uTextSplit.value = GRADIENT.TEXT_SPLIT * k
  }

  // Hero → About ink flood: 0 = none, 1 = the screen is ink. (x, y) is
  // where it starts, in uv (y up). `wet`: how far the liquid shows through it.
  setFlood(k: number, x: number, y: number, wet: number) {
    if (!this.supported) return
    const u = this.composite.uniforms
    u.uFlood.value = k
    u.uWet.value = wet
    u.uFloodOrigin.value.set(x, y)
  }

  // About → Projects: how far the light ground has come up over the dark one.
  setRise(k: number, color: readonly number[], w: number, h: number, much = 1, ink = 1) {
    if (!this.supported) return
    const u = this.composite.uniforms
    u.uRise.value = k
    u.uRiseMix.value = much
    u.uRiseInk.value = ink
    u.uRiseColor.value.set(color[0], color[1], color[2])
    u.uScreen.value.set(w, h)
  }

  private art: (CanvasTexture | null)[] = [null, null]

  // Artwork close-ups (artCloseup.ts). Two slots, so one can scatter while the
  // next one gathers.
  // `from` (uv, y up) makes the picture spread out from a point.
  setArt(slot: 0 | 1, canvas: HTMLCanvasElement, strength: number, from: { x: number; y: number } | null) {
    if (!this.supported) return
    this.art[slot]?.dispose()
    const tex = new CanvasTexture(canvas)
    tex.minFilter = LinearFilter
    tex.magFilter = LinearFilter
    tex.generateMipmaps = false
    this.art[slot] = tex
    const u = this.composite.uniforms
    u[slot === 0 ? 'uArtA' : 'uArtB'].value = tex
    u[slot === 0 ? 'uArtFromA' : 'uArtFromB'].value.set(from?.x ?? 0, from?.y ?? 0, from ? 1 : 0)
    u.uArtStrength.value.setComponent(slot, strength)
  }

  private words: (CanvasTexture | null)[] = [null, null]

  // Section names the wordmark morphs into. Two slots, so one can dissolve
  // while the next gathers. Call again after redrawing the canvas.
  setWord(slot: 0 | 1, canvas: HTMLCanvasElement) {
    if (!this.supported) return
    this.words[slot]?.dispose()
    const tex = new CanvasTexture(canvas)
    tex.minFilter = LinearFilter
    tex.magFilter = LinearFilter
    tex.generateMipmaps = false
    this.words[slot] = tex
    this.composite.uniforms[slot === 0 ? 'uWordA' : 'uWordB'].value = tex
  }

  /** How far the wordmark and each word have formed (0..1), and how far each
   *  word has scrolled since it was drawn (uv, y up). `drift`: how far the grains stray, 1 = the name's. */
  setMorph(name: number, a: number, b: number, shiftA: number, shiftB: number, drift = 1) {
    if (!this.supported) return
    this.composite.uniforms.uDrift.value = drift
    this.composite.uniforms.uMorph.value.set(name, a, b)
    this.composite.uniforms.uWordShift.value.set(shiftA, shiftB)
  }

  /** Ripple `i`: where it started (uv, y up), how far along (0..1), how strong. */
  setPulse(i: number, x: number, y: number, progress: number, amp: number) {
    if (this.supported) this.composite.uniforms.uPulses.value[i].set(x, y, progress, amp)
  }

  /** How far each slot has formed, 0..1. */
  setArtForm(a: number, b: number) {
    if (this.supported) this.composite.uniforms.uArtForm.value.set(a, b)
  }

  markTextDirty() { if (this.textTexture) this.textTexture.needsUpdate = true }

  // Phones run a coarser grid whose ambient dye piles up faster; scale the
  // ink down there so the wordmark keeps a clean ground.
  private dyeScale = 1
  setDyeScale(k: number) {
    if (!this.supported) return
    this.dyeScale = k
    this.composite.uniforms.uDyeMax.value = Math.min(SIM.DYE_MAX, 0.55 + 0.45 * k)
  }

  resize(w: number, h: number, dpr: number) {
    if (!this.supported || !this.renderer) return
    this.renderer.setPixelRatio(dpr)
    this.renderer.setSize(w, h, false)
    const u = this.composite.uniforms
    u.uRes.value.set(Math.round(w * dpr), Math.round(h * dpr))
    // Dither cell: DITHER_CSS_PX css pixels, never below one framebuffer pixel.
    u.uDitherPx.value = GRADIENT.DITHER_CSS_PX > 0 ? Math.max(1, Math.round(GRADIENT.DITHER_CSS_PX * dpr)) : 1
    const cell = u.uDitherPx.value
    u.uCellRes.value.set(Math.ceil(u.uRes.value.x / cell), Math.ceil(u.uRes.value.y / cell))
    this.ground.setSize(u.uCellRes.value.x, u.uCellRes.value.y)
    const aspect = w / h
    const sh = this.simRes
    const sw = Math.max(2, Math.round(this.simRes * aspect))
    this.sim.resize(sw, sh)
    u.uSimH.value = sh
  }

  _applyPalette(palette: SelectedPalette) {
    const u = this.composite.uniforms
    u.uDye.value = this.sim.dye.read.texture
    u.uVelocity.value = this.sim.velocity.read.texture
    u.uBase0.value.set(palette.base0[0], palette.base0[1], palette.base0[2])
    u.uBase1.value.set(palette.base1[0], palette.base1[1], palette.base1[2])
    u.uInk.value.set(palette.ink[0], palette.ink[1], palette.ink[2])
    u.uDyeIntensity.value = SIM.DYE_INTENSITY * this.dyeScale * palette.dye
  }

  update({ pointer, ambient, time, iters, palette }: UpdateOptions) {
    if (!this.supported) return
    this.sim.step({ pointer, ambient, time, iters, energy: palette.energy ?? 1 })
    this._applyPalette(palette)
    // The aberration follows the pointer while it is moving, then eases back
    // to the centre-out resting split.
    const m = this.composite.uniforms.uMouse.value
    if (pointer && pointer.down && pointer.x >= 0) m.set(pointer.x, pointer.y)
    else m.set(-1, -1)
    this.composite.uniforms.uTime.value = time // re-seeds the grain each frame
    this.draw()
  }

  // Run the sim forward (no compositing) so the first painted frame is already
  // a developed liquid — without this the field starts empty and the first few
  // seconds look like isolated blobs while the dye builds + folds. One composite
  // at the end paints the warmed-up state.
  //
  // Batched async: runs BATCH steps per animation frame so the main thread
  // can paint the loading screen's logo animation between batches. Uses fewer
  // Jacobi iterations than runtime — behind the veil the quality difference
  // is invisible, but the GPU headroom lets the CSS/JS animations stay smooth.
  prewarm({ steps, iters, palette }: PrewarmOptions): Promise<void> {
    if (!this.supported) return Promise.resolve()
    // Steps a frame: few enough to leave the GPU room for the loading screen,
    // fewer still while frames come late. Out of time, it is developed enough.
    let batch = 4
    const LIMIT_MS = 1600
    const began = performance.now()
    let last = began
    const warmIters = Math.max(4, Math.ceil(iters / 2))  // half the runtime Jacobi
    const pointer: PointerState = { x: -1, y: -1, dx: 0, dy: 0, down: false }
    let done = 0

    return new Promise((resolve) => {
      const tick = () => {
        // The next scene has this canvas by now: a frame of this one's would leave its own going nowhere.
        if (this.disposed) { resolve(); return }
        const now = performance.now()
        if (done) batch = now - last > 22 ? Math.max(1, batch - 1) : Math.min(5, batch + 1)
        last = now
        const end = Math.min(done + batch, steps)
        for (let i = done; i < end; i++) {
          this.sim.step({ pointer, ambient: true, time: i / 30, iters: warmIters, energy: palette.energy ?? 1 })
        }
        done = end
        if (done < steps && now - began < LIMIT_MS) {
          requestAnimationFrame(tick)
        } else {
          // Final composite with full-quality Jacobi on the last step so the
          // revealed frame looks identical to a runtime frame.
          this._applyPalette(palette)
          this.draw()
          resolve()
        }
      }
      // Start immediately — the first batch is light enough not to block.
      tick()
    })
  }

  // Asked for in one frame and read in a later one, once the graphics card has it ready:
  // waiting for it on the spot holds up the page.
  private tones: { buffer: WebGLBuffer; ready: WebGLSync; n: number; size: number } | null = null

  /** Asks for the average brightness of a 24 × 12 CSS px patch round each screen point (readTones()).
   *  Only valid in the same task as a draw to the canvas. False while the last are on their way. */
  askTones(points: { x: number; y: number }[]): boolean {
    if (!this.renderer || this.tones || !points.length) return false
    const gl = this.renderer.getContext() as WebGL2RenderingContext
    const k = this.renderer.getPixelRatio()
    const pw = Math.max(1, Math.round(24 * k))
    const ph = Math.max(1, Math.round(12 * k))
    const size = pw * ph * 4
    const buffer = gl.createBuffer()
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer)
    gl.bufferData(gl.PIXEL_PACK_BUFFER, size * points.length, gl.STREAM_READ)
    points.forEach(({ x, y }, i) => gl.readPixels(Math.round(x * k - pw / 2), Math.round(gl.drawingBufferHeight - y * k - ph / 2), pw, ph, gl.RGBA, gl.UNSIGNED_BYTE, i * size))
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null)
    const ready = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
    if (!ready) { gl.deleteBuffer(buffer); return false }
    this.tones = { buffer, ready, n: points.length, size }
    return true
  }

  /** What askTones() asked for, 0..1, in its order, once; null until it is there. */
  readTones(): number[] | null {
    if (!this.renderer || !this.tones) return null
    const gl = this.renderer.getContext() as WebGL2RenderingContext
    const { buffer, ready, n, size } = this.tones
    if (gl.getSyncParameter(ready, gl.SYNC_STATUS) !== gl.SIGNALED) return null
    const px = new Uint8Array(size * n)
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer)
    gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, px)
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null)
    gl.deleteBuffer(buffer)
    gl.deleteSync(ready)
    this.tones = null
    return Array.from({ length: n }, (_, p) => {
      let sum = 0
      for (let i = p * size; i < (p + 1) * size; i += 4) sum += 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]
      return sum / ((size / 4) * 255)
    })
  }

  // Reduced-motion: one static frame, no sim step (dye is empty → base only).
  // uTime stays 0 → a single, non-shimmering grain pattern.
  renderStatic(palette: SelectedPalette) {
    if (!this.supported) return
    this._applyPalette(palette)
    this.draw()
  }

  private disposed = false
  dispose() {
    this.disposed = true
    if (!this.renderer) return
    this.sim.dispose()
    this.textTexture?.dispose()
    for (const t of [...this.art, ...this.words]) t?.dispose()
    this.composite.dispose()
    this.cells.dispose()
    this.ground.dispose()
    this.renderer.dispose()
    this.renderer = null
    this.supported = false
  }
}
