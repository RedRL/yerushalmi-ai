/** How far ahead of already-watched media counts as a seek, not as watching. */
const SEEK_SLOP_SECONDS = 1.25;

export const PLAYBACK_MILESTONES = [25, 50, 75] as const;
export type PlaybackMilestone = (typeof PLAYBACK_MILESTONES)[number];
export type PlaybackSignal = 'start' | 'complete' | PlaybackMilestone;

export interface PlaybackState {
  started: boolean;
  completed: boolean;
  watchedSeconds: number;
  milestones: PlaybackMilestone[];
}

export interface PlaybackSample {
  currentTime: number;
  duration: number;
  playing: boolean;
  ended: boolean;
}

export function initialPlaybackState(): PlaybackState {
  return { started: false, completed: false, watchedSeconds: 0, milestones: [] };
}

/**
 * Advance watched time only when playback moves forward from the previous
 * high-water mark. Seeking ahead does not count as watched content.
 * A replay after completion, from the start, begins a new pass.
 */
export function notePlayback(state: PlaybackState, sample: PlaybackSample): {
  state: PlaybackState;
  signals: PlaybackSignal[];
} {
  let current = state;
  if (current.completed && sample.playing && sample.currentTime < 1) {
    current = initialPlaybackState();
  }

  const signals: PlaybackSignal[] = [];
  const duration = Number.isFinite(sample.duration) ? sample.duration : 0;
  const time = Number.isFinite(sample.currentTime) ? Math.max(0, sample.currentTime) : 0;

  let watched = current.watchedSeconds;
  if (sample.playing || sample.ended) {
    if (time <= watched + SEEK_SLOP_SECONDS) {
      watched = Math.max(watched, time);
    }
  }

  let started = current.started;
  if (!started && sample.playing) {
    started = true;
    signals.push('start');
  }

  const milestones = [...current.milestones];
  if (started && duration > 0) {
    const ratio = watched / duration;
    for (const milestone of PLAYBACK_MILESTONES) {
      if (milestones.includes(milestone)) continue;
      if (ratio + 1e-9 >= milestone / 100) {
        milestones.push(milestone);
        signals.push(milestone);
      }
    }
  }

  let completed = current.completed;
  const watchedEnough = duration > 0 && watched >= duration * 0.9;
  if (started && !completed && (watchedEnough || (sample.ended && watched >= duration * 0.75))) {
    completed = true;
    signals.push('complete');
  }

  return {
    state: { started, completed, watchedSeconds: watched, milestones },
    signals,
  };
}
