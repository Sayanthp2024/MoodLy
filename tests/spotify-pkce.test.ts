import { describe, expect, it } from 'vitest'
import {
  SPOTIFY_AUTHORIZE_ENDPOINT,
  buildSpotifyAuthorizeUrl,
  buildSpotifyRedirectUri,
  computeCodeChallenge,
  generateCodeVerifier,
  generateStateToken,
  isAllowedSpotifyArtworkUrl,
  parseSpotifyCurrentlyPlaying,
  verifyOAuthState
} from '../src/main/spotify/pkce'

describe('Spotify OAuth PKCE helpers', () => {
  it('generates RFC 7636 PKCE verifier, S256 challenge, and constant-time state verification', () => {
    const verifier = generateCodeVerifier()
    expect(verifier.length).toBeGreaterThanOrEqual(43)
    expect(verifier.length).toBeLessThanOrEqual(128)
    expect(verifier).toMatch(/^[A-Za-z0-9_-]+$/)

    const challenge = computeCodeChallenge(verifier)
    expect(challenge).toMatch(/^[A-Za-z0-9_-]+$/)
    expect(challenge).not.toBe(verifier)
    expect(computeCodeChallenge('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk')).toBe(
      'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM'
    )

    const state = generateStateToken()
    expect(verifyOAuthState(state, state)).toBe(true)
    expect(verifyOAuthState(state, state + 'x')).toBe(false)
    expect(verifyOAuthState(state, null)).toBe(false)
  })

  it('builds explicit IPv4 loopback redirect URI (no localhost) and PKCE authorize URL', () => {
    const redirectUri = buildSpotifyRedirectUri(43817)
    expect(redirectUri).toBe('http://127.0.0.1:43817/callback')
    expect(redirectUri).not.toContain('localhost')

    const url = new URL(
      buildSpotifyAuthorizeUrl({
        clientId: '0123456789abcdef0123456789abcdef',
        redirectUri,
        codeChallenge: 'test-challenge',
        state: 'test-state'
      })
    )
    expect(`${url.origin}${url.pathname}`).toBe(SPOTIFY_AUTHORIZE_ENDPOINT)
    expect(url.searchParams.get('response_type')).toBe('code')
    expect(url.searchParams.get('code_challenge_method')).toBe('S256')
    expect(url.searchParams.get('code_challenge')).toBe('test-challenge')
    expect(url.searchParams.get('state')).toBe('test-state')
    expect(url.searchParams.get('client_secret')).toBeNull()
  })

  it('restricts Spotify album artwork URLs strictly to HTTPS Spotify CDNs', () => {
    expect(isAllowedSpotifyArtworkUrl('https://i.scdn.co/image/ab67616d0000b2731234')).toBe(true)
    expect(isAllowedSpotifyArtworkUrl('https://mosaic.scdn.co/640/abcd')).toBe(true)
    expect(isAllowedSpotifyArtworkUrl('https://image-cdn-ak.spotifycdn.com/image/abc')).toBe(true)
    expect(isAllowedSpotifyArtworkUrl('http://i.scdn.co/image/insecure')).toBe(false)
    expect(isAllowedSpotifyArtworkUrl('https://evil.example/fake.jpg')).toBe(false)
    expect(isAllowedSpotifyArtworkUrl('not-a-url')).toBe(false)
  })

  it('parses Spotify playback payloads safely and rejects non-track items', () => {
    const parsed = parseSpotifyCurrentlyPlaying({
      is_playing: true,
      progress_ms: 42300,
      device: { name: 'Desk Speaker', volume_percent: 72 },
      item: {
        type: 'track',
        id: '4uLU6hMCjMI75M1A2tKUQC',
        name: 'Midnight Signal',
        duration_ms: 210000,
        uri: 'spotify:track:4uLU6hMCjMI75M1A2tKUQC',
        artists: [{ name: 'Artist One' }, { name: 'Artist Two' }],
        album: {
          name: 'Nocturne EP',
          images: [
            { url: 'https://evil.example/ignore.png' },
            { url: 'https://i.scdn.co/image/valid123' }
          ]
        }
      }
    })

    expect(parsed).not.toBeNull()
    expect(parsed?.track.id).toBe('spotify:4uLU6hMCjMI75M1A2tKUQC')
    expect(parsed?.track.title).toBe('Midnight Signal')
    expect(parsed?.track.artists).toEqual(['Artist One', 'Artist Two'])
    expect(parsed?.track.album).toBe('Nocturne EP')
    expect(parsed?.artworkSourceUrl).toBe('https://i.scdn.co/image/valid123')
    expect(parsed?.status).toBe('playing')
    expect(parsed?.positionMs).toBe(42300)
    expect(parsed?.volume).toBeCloseTo(0.72, 2)
    expect(parsed?.deviceName).toBe('Desk Speaker')

    // Non-track item (e.g. podcast episode / ad) returns null cleanly
    expect(parseSpotifyCurrentlyPlaying({ item: { type: 'episode', id: 'ep1', name: 'Show' } })).toBeNull()
    expect(parseSpotifyCurrentlyPlaying(null)).toBeNull()
  })
})
