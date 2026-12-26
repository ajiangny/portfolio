// screen.ts — how high the screen is, on phones too
//
// `100vh` is the screen without the browser's bars, and the sections are built on it.
// `window.innerHeight` changes as the bars come and go, so a distance down the page is
// never worked out from that.
let probe: HTMLElement | null = null

/** px in 100vh. */
export function screenHeight() {
  if (!probe) {
    probe = document.createElement('div')
    probe.style.cssText = 'position:fixed;top:0;height:100vh;width:0;visibility:hidden;pointer-events:none'
    document.body.append(probe)
  }
  return probe.offsetHeight || window.innerHeight
}
