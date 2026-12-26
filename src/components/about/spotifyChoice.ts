// The visitor's answer to SpotifyPrompt, or to the loading screen's EntryPrompt, remembered so it's asked once.
// 'embed': logged in on spotify.com, which only Spotify's own embed can use.
const KEY = 'spotify-choice'

export function hasSpotifyChoice() {
  try { return localStorage.getItem(KEY) !== null } catch { return true }
}

export function usesEmbed() {
  try { return localStorage.getItem(KEY) === 'embed' } catch { return false }
}

export function rememberSpotifyChoice(choice: 'login' | 'skip' | 'embed') {
  try { localStorage.setItem(KEY, choice) } catch { /* ignore */ }
}
