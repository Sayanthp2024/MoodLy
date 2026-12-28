import { MOOD_PROFILES, type MoodId, type MoodMotionProfile } from '@shared/index'

export { animateLyricEntrance } from './gsap-choreography'
export type { ChoreographyParams } from './gsap-choreography'

export function getMoodMotionProfile(moodId: MoodId): MoodMotionProfile {
  return MOOD_PROFILES[moodId].motion
}
