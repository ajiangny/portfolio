// introSignal.ts — resolves as the loading cover starts to lift
//
// Until then nobody can see the page, so the background needn't be drawn.
let open = () => {}
export const introOpened = new Promise<void>((resolve) => { open = resolve })
export const openIntro = () => open()
