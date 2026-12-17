'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { calculateNextReview, RecallRating } from '@/lib/sm2';

async function recordGamificationProgress(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  rating: RecallRating,
  xpEarned: number
) {
  const today = new Date().toISOString().split('T')[0];

  const { data: profile } = await supabase
    .from('profiles')
    .select('xp, streak_count, last_active_date')
    .eq('id', userId)
    .single();

  if (profile) {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayStr = yesterday.toISOString().split('T')[0];

    let nextStreak = profile.streak_count || 0;
    if (profile.last_active_date === today) {
      nextStreak = Math.max(1, nextStreak);
    } else if (profile.last_active_date === yesterdayStr) {
      nextStreak += 1;
    } else {
      nextStreak = 1;
    }

    await supabase
      .from('profiles')
      .update({
        xp: (profile.xp || 0) + xpEarned,
        streak_count: nextStreak,
        last_active_date: today,
        updated_at: new Date().toISOString(),
      })
      .eq('id', userId);
  }

  const { data: existingDay } = await supabase
    .from('daily_reviews')
    .select('id, best_rating, solved_count, xp_earned')
    .eq('user_id', userId)
    .eq('review_date', today)
    .maybeSingle();

  if (existingDay) {
    await supabase
      .from('daily_reviews')
      .update({
        best_rating: Math.max(existingDay.best_rating, rating),
        solved_count: existingDay.solved_count + 1,
        xp_earned: existingDay.xp_earned + xpEarned,
      })
      .eq('id', existingDay.id);
  } else {
    await supabase.from('daily_reviews').insert({
      user_id: userId,
      review_date: today,
      best_rating: rating,
      solved_count: 1,
      xp_earned: xpEarned,
    });
  }
}

export async function logProblemAction(input: {
  leetcodeId: number;
  title: string;
  slug: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  pattern: string;
  rating: RecallRating;
  notesMarkdown: string;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: 'Not signed in' };
  }

  const sm2 = calculateNextReview(input.rating);

  const { error } = await supabase.from('problem_logs').upsert(
    {
      user_id: user.id,
      leetcode_id: input.leetcodeId,
      title: input.title,
      slug: input.slug,
      difficulty: input.difficulty,
      pattern: input.pattern,
      last_rating: input.rating,
      notes_markdown: input.notesMarkdown,
      ease_factor: sm2.easeFactor,
      interval_days: sm2.intervalDays,
      repetitions: sm2.repetitions,
      next_review_at: sm2.nextReviewAt.toISOString(),
      last_reviewed_at: new Date().toISOString(),
    },
    { onConflict: 'user_id,leetcode_id' }
  );

  if (error) {
    return { error: error.message };
  }

  await recordGamificationProgress(supabase, user.id, input.rating, sm2.xpEarned);
  revalidatePath('/');
  return { success: true, xpEarned: sm2.xpEarned };
}

export async function submitReviewAction(problemId: string, rating: RecallRating) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: 'Not signed in' };
  }

  const { data: current, error: fetchError } = await supabase
    .from('problem_logs')
    .select('ease_factor, interval_days, repetitions')
    .eq('id', problemId)
    .eq('user_id', user.id)
    .single();

  if (fetchError || !current) {
    return { error: 'Problem log not found' };
  }

  const sm2 = calculateNextReview(rating, {
    easeFactor: Number(current.ease_factor),
    intervalDays: current.interval_days,
    repetitions: current.repetitions,
  });

  const { error } = await supabase
    .from('problem_logs')
    .update({
      last_rating: rating,
      ease_factor: sm2.easeFactor,
      interval_days: sm2.intervalDays,
      repetitions: sm2.repetitions,
      next_review_at: sm2.nextReviewAt.toISOString(),
      last_reviewed_at: new Date().toISOString(),
    })
    .eq('id', problemId)
    .eq('user_id', user.id);

  if (error) {
    return { error: error.message };
  }

  await recordGamificationProgress(supabase, user.id, rating, sm2.xpEarned);
  revalidatePath('/');
  return { success: true, xpEarned: sm2.xpEarned, intervalDays: sm2.intervalDays };
}

export async function updateMentalTriggerAction(problemId: string, notesMarkdown: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: 'Not signed in' };
  }

  const { error } = await supabase
    .from('problem_logs')
    .update({ notes_markdown: notesMarkdown })
    .eq('id', problemId)
    .eq('user_id', user.id);

  if (error) {
    return { error: error.message };
  }

  revalidatePath('/');
  return { success: true };
}

export async function updateProfileAction(input: {
  displayName: string;
  handle: string;
  targetRole: string;
  daysLeft: number;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: 'Not signed in' };
  }

  const targetDate = new Date();
  targetDate.setDate(targetDate.getDate() + Math.max(1, input.daysLeft));

  const { error } = await supabase
    .from('profiles')
    .update({
      display_name: input.displayName,
      handle: input.handle,
      target_role: input.targetRole,
      target_interview_date: targetDate.toISOString().split('T')[0],
      updated_at: new Date().toISOString(),
    })
    .eq('id', user.id);

  if (error) {
    return { error: error.message };
  }

  revalidatePath('/');
  return { success: true };
}