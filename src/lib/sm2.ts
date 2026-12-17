export type RecallRating = 1 | 2 | 3 | 4;

export interface SM2State {
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
}

export interface SM2Result extends SM2State {
  nextReviewAt: Date;
  xpEarned: number;
}

export const XP_BY_RATING: Record<RecallRating, number> = {
  1: 15, // 💀 Cooked
  2: 25, // 😵‍💫 Needed a Hint
  3: 35, // 😤 Got It
  4: 50, // 🔥 Literally Cracked
};

export function calculateNextReview(
  rating: RecallRating,
  current: SM2State = { easeFactor: 2.5, intervalDays: 1, repetitions: 0 }
): SM2Result {
  let { easeFactor, intervalDays, repetitions } = current;

  if (rating === 1) {
    repetitions = 0;
    intervalDays = 1;
    easeFactor = Math.max(1.3, easeFactor - 0.2);
  } else if (rating === 2) {
    repetitions = Math.max(1, repetitions);
    intervalDays = 3;
    easeFactor = Math.max(1.3, easeFactor - 0.1);
  } else if (rating === 3) {
    if (repetitions === 0) {
      intervalDays = 7;
    } else if (repetitions === 1) {
      intervalDays = 14;
    } else {
      intervalDays = Math.round(intervalDays * easeFactor);
    }
    repetitions += 1;
  } else {
    if (repetitions === 0) {
      intervalDays = 21;
    } else {
      intervalDays = Math.round(intervalDays * (easeFactor + 0.15));
    }
    repetitions += 1;
    easeFactor = Math.min(3.0, easeFactor + 0.1);
  }

  const nextReviewAt = new Date();
  nextReviewAt.setDate(nextReviewAt.getDate() + intervalDays);

  return {
    easeFactor: Number(easeFactor.toFixed(2)),
    intervalDays,
    repetitions,
    nextReviewAt,
    xpEarned: XP_BY_RATING[rating],
  };
}

export function computePatternMastery(
  logs: Array<{ last_rating: number; difficulty: 'Easy' | 'Medium' | 'Hard' }>
): number {
  if (logs.length === 0) return 40;

  const difficultyWeight = { Easy: 0.9, Medium: 1.0, Hard: 1.15 };
  const weightedSum = logs.reduce((acc, log) => {
    const w = difficultyWeight[log.difficulty] ?? 1.0;
    return acc + log.last_rating * w;
  }, 0);

  const avgScore = weightedSum / logs.length;
  const volumeBonus = Math.min(8, logs.length * 2.5);
  return Math.min(98, Math.round(35 + (avgScore / 4) * 55 + volumeBonus));
}