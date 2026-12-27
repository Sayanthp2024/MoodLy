import { MOOD_PROFILES, type MoodId, type MoodMotionProfile } from '@shared/index'

/**
 * Animation Engine module boundary.
 *
 * Stage 1 exposes canonical motion personality presets driving CSS transitions across moods.
 * Stage 5 mounts GSAP timeline choreography consuming these same per-mood parameters.
 */
export function getMoodMotionProfile(moodId: MoodId): MoodMotionProfile {
  return MOOD_PROFILES[moodId].motion
}
