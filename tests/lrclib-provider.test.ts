import { describe, expect, it } from 'vitest'
import {
  cleanTrackTitleForSearch,
  selectBestLrcLibMatch
} from '../src/main/lyrics/lrclib-provider'

describe('LRCLIB provider matching helpers', () => {
  it('cleans edition/version suffixes without mangling core titles', () => {
    expect(cleanTrackTitleForSearch('Kaathalae Kaathalae - Version 1')).toBe('Kaathalae Kaathalae')
    expect(cleanTrackTitleForSearch('Midnight Song (Remastered 2020)')).toBe('Midnight Song')
    expect(cleanTrackTitleForSearch('Dreamer (feat. Guest Artist)')).toBe('Dreamer')
    expect(cleanTrackTitleForSearch('Raavana Mavandaa')).toBe('Raavana Mavandaa')
  })

  it('prefers synced lyrics and matches artist aliases when duration matches strictly', () => {
    const match = selectBestLrcLibMatch(
      [
        {
          trackName: 'Jingunamani',
          artistName: 'K.G. Ranjith',
          duration: 258,
          plainLyrics: 'Plain only'
        },
        {
          trackName: 'Jingunamani',
          artistName: 'K.G. Ranjith',
          duration: 258,
          syncedLyrics: '[00:05.00]Synced line'
        },
        {
          trackName: 'Jingunamani',
          artistName: 'Unrelated Cover',
          duration: 180,
          syncedLyrics: '[00:01.00]Wrong duration'
        }
      ],
      {
        title: 'Jingunamani',
        artist: 'Ranjith Govind',
        durationSec: 258,
        requireStrictDurationOnWeakArtist: true
      }
    )

    expect(match?.syncedLyrics).toBe('[00:05.00]Synced line')
    expect(match?.duration).toBe(258)
  })

  it('rejects unrelated weak-artist matches when duration is far off', () => {
    const match = selectBestLrcLibMatch(
      [
        {
          trackName: 'Hello',
          artistName: 'Different Artist',
          duration: 300,
          syncedLyrics: '[00:01.00]Wrong song'
        }
      ],
      {
        title: 'Hello',
        artist: 'Original Artist',
        durationSec: 180,
        requireStrictDurationOnWeakArtist: true
      }
    )

    expect(match).toBeNull()
  })
})
