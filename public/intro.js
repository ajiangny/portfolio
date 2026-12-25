// intro.js — the loading screen's logo, gathering out of dither grains
//
// A small file of its own, ahead of the site's script, so it is up at once. The
// same file is also the worker that draws: on its own thread, nothing the site
// does while it starts can hold the logo up. LoadingScreen.tsx asks it to
// finish, then fades the cover. Markup and styles are in index.html.
(() => {
  const SIZE = 132          // px, the logo
  const CELL = 2            // px, the background's dither (GRADIENT.DITHER_CSS_PX)
  const SCATTER = [0.5, 1.9] // how far out grains start, in logo sizes
  const TRAVEL = 0.5        // share of the whole a single grain spends moving
  const GATHER_S = 1        // for the logo to gather, if nothing holds it up
  const WAIT_AT = 0.72      // how formed it gets before the site is ready
  const HOLD_MS = 150       // the finished logo, before it is said to be done
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]

  /** Runs in the worker, or on the page where there are no off-screen canvases. */
  function gather(canvas, cells, say) {
    const ctx = canvas.getContext('2d')
    const next = self.requestAnimationFrame ? (f) => self.requestAnimationFrame(f) : (f) => setTimeout(() => f(performance.now()), 16)
    const n = SIZE / CELL
    const grains = cells.map((i) => {
      const x = i % n
      const y = Math.floor(i / n)
      return {
        x: x - n / 2, y: y - n / 2,
        angle: Math.random() * Math.PI * 2,
        far: n * (SCATTER[0] + Math.random() * (SCATTER[1] - SCATTER[0])),
        turn: (BAYER[(y % 4) * 4 + (x % 4)] / 16) * 0.6 + Math.random() * 0.4,
      }
    })
    let ready = false
    let form = 0
    let last = performance.now()
    let settling = false
    const frame = (now) => {
      const dt = Math.max(0, Math.min(now - last, 34)) / 1000
      last = now
      // Until the site is ready, slow down towards WAIT_AT and never quite stop.
      form = Math.min(1, form + (dt / GATHER_S) * (ready ? 1 : Math.max(0, 1 - form / WAIT_AT)))
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      ctx.fillStyle = '#0e0e10'
      for (const g of grains) {
        const k = (form - g.turn * (1 - TRAVEL)) / TRAVEL
        if (k <= 0) continue
        const away = k >= 1 ? 0 : (1 - k) ** 2.4
        const a = g.angle + away * 1.8
        ctx.fillRect(Math.round(canvas.width / 2 + g.x + Math.cos(a) * g.far * away), Math.round(canvas.height / 2 + g.y + Math.sin(a) * g.far * away), 1, 1)
      }
      if (form > 0.94 && !settling) { settling = true; say('settle') }
      if (form < 1) next(frame)
      else setTimeout(() => say('done'), HOLD_MS)
    }
    next(frame)
    return {
      ready() { ready = true },
      size(w, h) { canvas.width = w; canvas.height = h },
    }
  }

  if (typeof document === 'undefined') {
    let run
    self.onmessage = ({ data }) => {
      if (data.canvas) run = gather(data.canvas, data.cells, (m) => self.postMessage(m))
      else if (data.size) run?.size(...data.size)
      else run?.ready()
    }
    return
  }

  const cover = document.getElementById('intro')
  const canvas = cover.querySelector('canvas')
  const logo = cover.querySelector('img')
  let tell = () => {}
  let asked = false
  let isDone
  const done = new Promise((r) => { isDone = r })
  window.__intro = {
    cover,
    /** The site is ready: complete the logo. Resolves once it has stood a moment. */
    finish() { asked = true; tell(); return done },
  }
  const plain = () => {
    logo.style.opacity = '1'
    setTimeout(isDone, 500)
  }
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { plain(); return }

  const start = () => {
    const n = SIZE / CELL
    const probe = document.createElement('canvas')
    probe.width = probe.height = n
    const p = probe.getContext('2d')
    p.drawImage(logo, 0, 0, n, n)
    const { data } = p.getImageData(0, 0, n, n)
    const cells = []
    for (let i = 0; i < n * n; i++) if (data[i * 4 + 3] >= 110) cells.push(i)

    // One canvas pixel per cell, over the whole screen, scaled up unsmoothed.
    const size = () => {
      const wh = [Math.ceil(innerWidth / CELL), Math.ceil(innerHeight / CELL)]
      canvas.style.width = `${wh[0] * CELL}px`
      canvas.style.height = `${wh[1] * CELL}px`
      return wh
    }
    const hear = (m) => {
      if (m === 'settle') logo.style.opacity = '1' // the clean outline, over the grains
      else isDone()
    }
    const wh = size()
    canvas.width = wh[0]
    canvas.height = wh[1]
    if (canvas.transferControlToOffscreen && window.Worker) {
      const worker = new Worker('/intro.js')
      worker.onmessage = (e) => hear(e.data)
      worker.onerror = plain
      const off = canvas.transferControlToOffscreen()
      worker.postMessage({ canvas: off, cells }, [off])
      addEventListener('resize', () => worker.postMessage({ size: size() }))
      tell = () => worker.postMessage({})
      void done.then(() => setTimeout(() => worker.terminate(), 2000))
    } else {
      const run = gather(canvas, cells, hear)
      addEventListener('resize', () => run.size(...size()))
      tell = () => run.ready()
    }
    if (asked) tell()
  }
  logo.decode().then(start).catch(plain)
})()
