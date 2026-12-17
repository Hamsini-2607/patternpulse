'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Flame,
  Zap,
  BookOpen,
  Plus,
  Search,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  Edit3,
  Check,
  X,
  ExternalLink,
  Layers,
  Sparkles,
  Sun,
  Moon,
  RotateCcw,
  ChevronDown,
  ChevronUp,
  User,
  LogOut,
  Database,
} from 'lucide-react';

// ============================================================================
// 1. SELF-CONTAINED SUPABASE REST + AUTH CLIENT (PKCE & IMPLICIT SUPPORT)
// ============================================================================
const SUPABASE_URL =
  typeof process !== 'undefined' ? process.env.NEXT_PUBLIC_SUPABASE_URL || '' : '';
const SUPABASE_ANON_KEY =
  typeof process !== 'undefined' ? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '' : '';

const HAS_SUPABASE_ENV = Boolean(
  SUPABASE_URL &&
    SUPABASE_ANON_KEY &&
    !SUPABASE_URL.includes('your-project-id') &&
    !SUPABASE_ANON_KEY.includes('your-anon-public-key')
);

interface SupabaseSession {
  access_token: string;
  refresh_token?: string;
  user: {
    id: string;
    email?: string;
    user_metadata?: Record<string, any>;
  };
}

const SESSION_STORAGE_KEY = 'patternpulse_sb_session_v1';

function parseJwtUser(accessToken: string) {
  try {
    const base64 = accessToken.split('.')[1]?.replace(/-/g, '+').replace(/_/g, '/') || '{}';
    const payload = JSON.parse(atob(base64));
    return {
      id: payload.sub || '',
      email: payload.email || '',
      user_metadata: payload.user_metadata || {},
    };
  } catch {
    return { id: '', email: '', user_metadata: {} };
  }
}

function getStoredSession(): SupabaseSession | null {
  if (typeof window === 'undefined') return null;
  try {
    // 1. Check OAuth implicit hash (#access_token=...&refresh_token=...)
    if (window.location.hash && window.location.hash.includes('access_token=')) {
      const hashParams = new URLSearchParams(window.location.hash.slice(1));
      const accessToken = hashParams.get('access_token');
      const refreshToken = hashParams.get('refresh_token') || undefined;
      if (accessToken) {
        const sess: SupabaseSession = {
          access_token: accessToken,
          refresh_token: refreshToken,
          user: parseJwtUser(accessToken),
        };
        localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(sess));
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
        return sess;
      }
    }

    // 2. Check Supabase SSR auth cookie set by /auth/callback
    const cookies = document.cookie.split(';').map((c) => c.trim());
    for (const c of cookies) {
      if (c.startsWith('sb-') && c.includes('-auth-token=')) {
        const rawVal = decodeURIComponent(c.split('=').slice(1).join('='));
        const cleaned = rawVal.startsWith('base64-') ? atob(rawVal.slice(7)) : rawVal;
        const parsed = JSON.parse(cleaned);
        const token = Array.isArray(parsed) ? parsed[0] : parsed?.access_token;
        if (token) {
          const sess: SupabaseSession = {
            access_token: token,
            refresh_token: parsed?.refresh_token,
            user: parsed?.user || parseJwtUser(token),
          };
          localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(sess));
          return sess;
        }
      }
    }

    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as SupabaseSession) : null;
  } catch {
    return null;
  }
}

function saveStoredSession(session: SupabaseSession | null) {
  if (typeof window === 'undefined') return;
  try {
    if (session) {
      localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    } else {
      localStorage.removeItem(SESSION_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota issues
  }
}

async function sbAuthRequest(path: string, body: Record<string, any>) {
  const res = await fetch(`${SUPABASE_URL}/auth/v1/${path}`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_ANON_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.msg || data?.error_description || data?.message || 'Auth failed');
  }
  return data;
}

async function sbRest<T = any>(
  tableAndQuery: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
    token?: string;
    body?: any;
    prefer?: string;
  } = {}
): Promise<T> {
  const headers: Record<string, string> = {
    apikey: SUPABASE_ANON_KEY,
    Authorization: `Bearer ${options.token || SUPABASE_ANON_KEY}`,
    'Content-Type': 'application/json',
  };
  if (options.prefer) {
    headers['Prefer'] = options.prefer;
  }
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${tableAndQuery}`, {
    method: options.method || 'GET',
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(errText || `Supabase REST error (${res.status})`);
  }
  if (res.status === 204) return null as T;
  const text = await res.text();
  return text ? (JSON.parse(text) as T) : (null as T);
}

// ============================================================================
// 2. DOMAIN TYPES, SM-2 ENGINE & CONSTANTS
// ============================================================================
const RADAR_PATTERNS = [
  'Two Pointers',
  'Sliding Window',
  'Hash Map + DLL',
  'Monotonic Stack',
  'Trees & DFS',
  'Graphs & BFS',
  'Heaps / PQ',
  '1D / 2D DP',
];

export type RecallRating = 1 | 2 | 3 | 4;

export interface LeetCodeCatalogItem {
  id: number;
  title: string;
  slug: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  pattern: string;
}

export interface ProblemItem {
  id: string;
  leetcodeId: number;
  title: string;
  slug: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  pattern: string;
  rating: RecallRating;
  intervalDays: number;
  easeFactor?: number;
  repetitions?: number;
  dueToday: boolean;
  notesMarkdown: string;
}

export interface HeatmapCell {
  id: string;
  dateLabel: string;
  monthShort: string;
  outcome: number;
  volume: number;
  xpEarned: number;
  isFuture: boolean;
  isToday: boolean;
}

export interface UserProfile {
  id?: string;
  email?: string;
  name: string;
  handle: string;
  targetRole: string;
  daysLeft: number;
  isSupabase?: boolean;
}

const XP_BY_RATING: Record<RecallRating, number> = {
  1: 15,
  2: 25,
  3: 35,
  4: 50,
};

function calculateSM2(
  rating: RecallRating,
  current = { easeFactor: 2.5, intervalDays: 1, repetitions: 0 }
) {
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
    if (repetitions === 0) intervalDays = 7;
    else if (repetitions === 1) intervalDays = 14;
    else intervalDays = Math.round(intervalDays * easeFactor);
    repetitions += 1;
  } else {
    if (repetitions === 0) intervalDays = 21;
    else intervalDays = Math.round(intervalDays * (easeFactor + 0.15));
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

const LEETCODE_BANK: LeetCodeCatalogItem[] = [
  { id: 1, title: 'Two Sum', slug: 'two-sum', difficulty: 'Easy', pattern: 'Hash Map + DLL' },
  { id: 2, title: 'Add Two Numbers', slug: 'add-two-numbers', difficulty: 'Medium', pattern: 'Hash Map + DLL' },
  { id: 3, title: 'Longest Substring Without Repeating Characters', slug: 'longest-substring-without-repeating-characters', difficulty: 'Medium', pattern: 'Sliding Window' },
  { id: 4, title: 'Median of Two Sorted Arrays', slug: 'median-of-two-sorted-arrays', difficulty: 'Hard', pattern: 'Two Pointers' },
  { id: 5, title: 'Longest Palindromic Substring', slug: 'longest-palindromic-substring', difficulty: 'Medium', pattern: 'Two Pointers' },
  { id: 11, title: 'Container With Most Water', slug: 'container-with-most-water', difficulty: 'Medium', pattern: 'Two Pointers' },
  { id: 15, title: '3Sum', slug: '3sum', difficulty: 'Medium', pattern: 'Two Pointers' },
  { id: 19, title: 'Remove Nth Node From End of List', slug: 'remove-nth-node-from-end-of-list', difficulty: 'Medium', pattern: 'Two Pointers' },
  { id: 20, title: 'Valid Parentheses', slug: 'valid-parentheses', difficulty: 'Easy', pattern: 'Monotonic Stack' },
  { id: 21, title: 'Merge Two Sorted Lists', slug: 'merge-two-sorted-lists', difficulty: 'Easy', pattern: 'Two Pointers' },
  { id: 22, title: 'Generate Parentheses', slug: 'generate-parentheses', difficulty: 'Medium', pattern: 'Trees & DFS' },
  { id: 23, title: 'Merge k Sorted Lists', slug: 'merge-k-sorted-lists', difficulty: 'Hard', pattern: 'Heaps / PQ' },
  { id: 33, title: 'Search in Rotated Sorted Array', slug: 'search-in-rotated-sorted-array', difficulty: 'Medium', pattern: 'Two Pointers' },
  { id: 39, title: 'Combination Sum', slug: 'combination-sum', difficulty: 'Medium', pattern: 'Trees & DFS' },
  { id: 42, title: 'Trapping Rain Water', slug: 'trapping-rain-water', difficulty: 'Hard', pattern: 'Two Pointers' },
  { id: 46, title: 'Permutations', slug: 'permutations', difficulty: 'Medium', pattern: 'Trees & DFS' },
  { id: 49, title: 'Group Anagrams', slug: 'group-anagrams', difficulty: 'Medium', pattern: 'Hash Map + DLL' },
  { id: 53, title: 'Maximum Subarray', slug: 'maximum-subarray', difficulty: 'Medium', pattern: '1D / 2D DP' },
  { id: 56, title: 'Merge Intervals', slug: 'merge-intervals', difficulty: 'Medium', pattern: 'Two Pointers' },
  { id: 70, title: 'Climbing Stairs', slug: 'climbing-stairs', difficulty: 'Easy', pattern: '1D / 2D DP' },
  { id: 72, title: 'Edit Distance', slug: 'edit-distance', difficulty: 'Medium', pattern: '1D / 2D DP' },
  { id: 76, title: 'Minimum Window Substring', slug: 'minimum-window-substring', difficulty: 'Hard', pattern: 'Sliding Window' },
  { id: 78, title: 'Subsets', slug: 'subsets', difficulty: 'Medium', pattern: 'Trees & DFS' },
  { id: 79, title: 'Word Search', slug: 'word-search', difficulty: 'Medium', pattern: 'Trees & DFS' },
  { id: 84, title: 'Largest Rectangle in Histogram', slug: 'largest-rectangle-in-histogram', difficulty: 'Hard', pattern: 'Monotonic Stack' },
  { id: 98, title: 'Validate Binary Search Tree', slug: 'validate-binary-search-tree', difficulty: 'Medium', pattern: 'Trees & DFS' },
  { id: 102, title: 'Binary Tree Level Order Traversal', slug: 'binary-tree-level-order-traversal', difficulty: 'Medium', pattern: 'Graphs & BFS' },
  { id: 121, title: 'Best Time to Buy and Sell Stock', slug: 'best-time-to-buy-and-sell-stock', difficulty: 'Easy', pattern: 'Sliding Window' },
  { id: 124, title: 'Binary Tree Maximum Path Sum', slug: 'binary-tree-maximum-path-sum', difficulty: 'Hard', pattern: 'Trees & DFS' },
  { id: 127, title: 'Word Ladder', slug: 'word-ladder', difficulty: 'Hard', pattern: 'Graphs & BFS' },
  { id: 128, title: 'Longest Consecutive Sequence', slug: 'longest-consecutive-sequence', difficulty: 'Medium', pattern: 'Hash Map + DLL' },
  { id: 133, title: 'Clone Graph', slug: 'clone-graph', difficulty: 'Medium', pattern: 'Graphs & BFS' },
  { id: 139, title: 'Word Break', slug: 'word-break', difficulty: 'Medium', pattern: '1D / 2D DP' },
  { id: 146, title: 'LRU Cache', slug: 'lru-cache', difficulty: 'Medium', pattern: 'Hash Map + DLL' },
  { id: 152, title: 'Maximum Product Subarray', slug: 'maximum-product-subarray', difficulty: 'Medium', pattern: '1D / 2D DP' },
  { id: 155, title: 'Min Stack', slug: 'min-stack', difficulty: 'Medium', pattern: 'Monotonic Stack' },
  { id: 198, title: 'House Robber', slug: 'house-robber', difficulty: 'Medium', pattern: '1D / 2D DP' },
  { id: 200, title: 'Number of Islands', slug: 'number-of-islands', difficulty: 'Medium', pattern: 'Graphs & BFS' },
  { id: 207, title: 'Course Schedule', slug: 'course-schedule', difficulty: 'Medium', pattern: 'Graphs & BFS' },
  { id: 208, title: 'Implement Trie (Prefix Tree)', slug: 'implement-trie-prefix-tree', difficulty: 'Medium', pattern: 'Trees & DFS' },
  { id: 210, title: 'Course Schedule II', slug: 'course-schedule-ii', difficulty: 'Medium', pattern: 'Graphs & BFS' },
  { id: 215, title: 'Kth Largest Element in an Array', slug: 'kth-largest-element-in-an-array', difficulty: 'Medium', pattern: 'Heaps / PQ' },
  { id: 226, title: 'Invert Binary Tree', slug: 'invert-binary-tree', difficulty: 'Easy', pattern: 'Trees & DFS' },
  { id: 230, title: 'Kth Smallest Element in a BST', slug: 'kth-smallest-element-in-a-bst', difficulty: 'Medium', pattern: 'Trees & DFS' },
  { id: 236, title: 'Lowest Common Ancestor of a Binary Tree', slug: 'lowest-common-ancestor-of-a-binary-tree', difficulty: 'Medium', pattern: 'Trees & DFS' },
  { id: 238, title: 'Product of Array Except Self', slug: 'product-of-array-except-self', difficulty: 'Medium', pattern: 'Two Pointers' },
  { id: 239, title: 'Sliding Window Maximum', slug: 'sliding-window-maximum', difficulty: 'Hard', pattern: 'Sliding Window' },
  { id: 295, title: 'Find Median from Data Stream', slug: 'find-median-from-data-stream', difficulty: 'Hard', pattern: 'Heaps / PQ' },
  { id: 297, title: 'Serialize and Deserialize Binary Tree', slug: 'serialize-and-deserialize-binary-tree', difficulty: 'Hard', pattern: 'Trees & DFS' },
  { id: 300, title: 'Longest Increasing Subsequence', slug: 'longest-increasing-subsequence', difficulty: 'Medium', pattern: '1D / 2D DP' },
  { id: 322, title: 'Coin Change', slug: 'coin-change', difficulty: 'Medium', pattern: '1D / 2D DP' },
  { id: 347, title: 'Top K Frequent Elements', slug: 'top-k-frequent-elements', difficulty: 'Medium', pattern: 'Heaps / PQ' },
  { id: 416, title: 'Partition Equal Subset Sum', slug: 'partition-equal-subset-sum', difficulty: 'Medium', pattern: '1D / 2D DP' },
  { id: 424, title: 'Longest Repeating Character Replacement', slug: 'longest-repeating-character-replacement', difficulty: 'Medium', pattern: 'Sliding Window' },
  { id: 435, title: 'Non-overlapping Intervals', slug: 'non-overlapping-intervals', difficulty: 'Medium', pattern: 'Two Pointers' },
  { id: 494, title: 'Target Sum', slug: 'target-sum', difficulty: 'Medium', pattern: '1D / 2D DP' },
  { id: 543, title: 'Diameter of Binary Tree', slug: 'diameter-of-binary-tree', difficulty: 'Easy', pattern: 'Trees & DFS' },
  { id: 560, title: 'Subarray Sum Equals K', slug: 'subarray-sum-equals-k', difficulty: 'Medium', pattern: 'Hash Map + DLL' },
  { id: 567, title: 'Permutation in String', slug: 'permutation-in-string', difficulty: 'Medium', pattern: 'Sliding Window' },
  { id: 621, title: 'Task Scheduler', slug: 'task-scheduler', difficulty: 'Medium', pattern: 'Heaps / PQ' },
  { id: 647, title: 'Palindromic Substrings', slug: 'palindromic-substrings', difficulty: 'Medium', pattern: 'Two Pointers' },
  { id: 704, title: 'Binary Search', slug: 'binary-search', difficulty: 'Easy', pattern: 'Two Pointers' },
  { id: 739, title: 'Daily Temperatures', slug: 'daily-temperatures', difficulty: 'Medium', pattern: 'Monotonic Stack' },
  { id: 743, title: 'Network Delay Time', slug: 'network-delay-time', difficulty: 'Medium', pattern: 'Graphs & BFS' },
  { id: 787, title: 'Cheapest Flights Within K Stops', slug: 'cheapest-flights-within-k-stops', difficulty: 'Medium', pattern: 'Graphs & BFS' },
  { id: 875, title: 'Koko Eating Bananas', slug: 'koko-eating-bananas', difficulty: 'Medium', pattern: 'Two Pointers' },
  { id: 973, title: 'K Closest Points to Origin', slug: 'k-closest-points-to-origin', difficulty: 'Medium', pattern: 'Heaps / PQ' },
  { id: 981, title: 'Time Based Key-Value Store', slug: 'time-based-key-value-store', difficulty: 'Medium', pattern: 'Hash Map + DLL' },
  { id: 994, title: 'Rotting Oranges', slug: 'rotting-oranges', difficulty: 'Medium', pattern: 'Graphs & BFS' },
  { id: 1143, title: 'Longest Common Subsequence', slug: 'longest-common-subsequence', difficulty: 'Medium', pattern: '1D / 2D DP' },
];

function inferPatternFromTitle(title: string): string {
  const t = title.toLowerCase();
  if (t.includes('window') || t.includes('substring')) return 'Sliding Window';
  if (t.includes('tree') || t.includes('bst') || t.includes('ancestor') || t.includes('subset') || t.includes('permutation')) return 'Trees & DFS';
  if (t.includes('island') || t.includes('graph') || t.includes('course') || t.includes('shortest path') || t.includes('word ladder') || t.includes('oranges')) return 'Graphs & BFS';
  if (t.includes('heap') || t.includes('median') || t.includes('kth') || t.includes('top k') || t.includes('merge k') || t.includes('closest')) return 'Heaps / PQ';
  if (t.includes('stack') || t.includes('temperature') || t.includes('histogram') || t.includes('parentheses')) return 'Monotonic Stack';
  if (t.includes('lru') || t.includes('lfu') || t.includes('linked list') || t.includes('two sum') || t.includes('anagram')) return 'Hash Map + DLL';
  if (t.includes('palindrome') || t.includes('3sum') || t.includes('container') || t.includes('trapping rain') || t.includes('binary search')) return 'Two Pointers';
  return '1D / 2D DP';
}

function slugifyTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-');
}

const VIBE_TIERS: Array<{
  score: RecallRating;
  emoji: string;
  label: string;
  shortBadge: string;
  intervalLabel: string;
  intervalDays: number;
  xp: number;
  subtext: string;
  btnClass: string;
  badgeClass: string;
}> = [
  {
    score: 1,
    emoji: '💀',
    label: 'Cooked',
    shortBadge: '💀 COOKED',
    intervalLabel: '1d',
    intervalDays: 1,
    xp: 15,
    subtext: 'Needed the editorial',
    btnClass: 'bg-[#FF4D6D] text-white hover:bg-[#f43f5e]',
    badgeClass: 'bg-[#FF4D6D] text-white',
  },
  {
    score: 2,
    emoji: '😵‍💫',
    label: 'Needed a Hint',
    shortBadge: '😵‍💫 HINT',
    intervalLabel: '3d',
    intervalDays: 3,
    xp: 25,
    subtext: 'Missed an edge case',
    btnClass: 'bg-[#FFD60A] text-[#111113] hover:bg-[#facc15]',
    badgeClass: 'bg-[#FFD60A] text-[#111113]',
  },
  {
    score: 3,
    emoji: '😤',
    label: 'Got It',
    shortBadge: '😤 GOT IT',
    intervalLabel: '7d',
    intervalDays: 7,
    xp: 35,
    subtext: 'Solved with slight friction',
    btnClass: 'bg-[#7C3AED] text-white hover:bg-[#6d28d9]',
    badgeClass: 'bg-[#7C3AED] text-white',
  },
  {
    score: 4,
    emoji: '🔥',
    label: 'Literally Cracked',
    shortBadge: '🔥 CRACKED',
    intervalLabel: '21d',
    intervalDays: 21,
    xp: 50,
    subtext: 'Instant pattern recognition',
    btnClass: 'bg-[#00F5A0] text-[#111113] hover:bg-[#00d98e]',
    badgeClass: 'bg-[#00F5A0] text-[#111113]',
  },
];

const GENZ_QUOTES = [
  {
    tag: 'MAIN CHARACTER ENERGY',
    text: '“Bro really thought a Hard DP problem could stop you?? Lock in, recognize the subproblem, collect your offer.”',
  },
  {
    tag: 'NO MEMORIZATION',
    text: '“Grinding 500 random problems is NPC behavior. Master 8 patterns and watch every FAANG interview turn into déjà vu.”',
  },
  {
    tag: 'TRUST THE REPS',
    text: '“Getting cooked today just means your brain is indexing the edge case so you’re literally cracked on onsite day.”',
  },
  {
    tag: 'OFFER INCOMING',
    text: '“Two pointers, sliding window, monotonic stack—you’re not guessing anymore, you’re speedrunning L4.”',
  },
  {
    tag: 'LOCKED IN',
    text: '“Your future self signing that 6-figure offer letter is begging you to finish these due reviews right now.”',
  },
  {
    tag: 'PATTERN VISION',
    text: '“When the interviewer drops a graph problem and you instantly spot Kahn’s topological sort—aura +10,000.”',
  },
];

const INITIAL_PROBLEMS: ProblemItem[] = [
  {
    id: 'p-15',
    leetcodeId: 15,
    title: '3Sum',
    slug: '3sum',
    difficulty: 'Medium',
    pattern: 'Two Pointers',
    rating: 2,
    intervalDays: 3,
    dueToday: true,
    notesMarkdown:
      '- **Sort first** (`O(n log n)`), then fix `i` and run `left` / `right` inward pointers.\n- Skip duplicates on `nums[i]` AND when a triplet sums to `0` (`while (l < r && nums[l] === nums[l+1]) l++`).',
  },
  {
    id: 'p-146',
    leetcodeId: 146,
    title: 'LRU Cache',
    slug: 'lru-cache',
    difficulty: 'Medium',
    pattern: 'Hash Map + DLL',
    rating: 1,
    intervalDays: 1,
    dueToday: true,
    notesMarkdown:
      '- Pair a `Map<key, Node>` with a **Doubly Linked List** using dummy `head` and `tail` sentinels.\n- On `get(k)` or `put(k, v)`, detach node and move right after `head` for `O(1)` recency.',
  },
  {
    id: 'p-239',
    leetcodeId: 239,
    title: 'Sliding Window Maximum',
    slug: 'sliding-window-maximum',
    difficulty: 'Hard',
    pattern: 'Sliding Window',
    rating: 2,
    intervalDays: 3,
    dueToday: true,
    notesMarkdown:
      '- Maintain a **monotonic decreasing deque** storing **indices** (not values).\n- Pop from back while `nums[dq.at(-1)] <= nums[i]`, pop front if `dq[0] <= i - k`.',
  },
  {
    id: 'p-3',
    leetcodeId: 3,
    title: 'Longest Substring Without Repeating Characters',
    slug: 'longest-substring-without-repeating-characters',
    difficulty: 'Medium',
    pattern: 'Sliding Window',
    rating: 4,
    intervalDays: 21,
    dueToday: false,
    notesMarkdown:
      '- Store `lastSeenIndex` in a `Map`. Jump `left = Math.max(left, lastSeen.get(ch) + 1)` so `left` never moves backward.',
  },
  {
    id: 'p-200',
    leetcodeId: 200,
    title: 'Number of Islands',
    slug: 'number-of-islands',
    difficulty: 'Medium',
    pattern: 'Graphs & BFS',
    rating: 4,
    intervalDays: 21,
    dueToday: false,
    notesMarkdown:
      '- Sink visited land (`grid[r][c] = "0"`) **immediately when pushing to queue** so the same cell is never enqueued twice.',
  },
];

function generateCrackedCookedHeatmap(): HeatmapCell[] {
  const totalDays = 182;
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const dayOfWeek = today.getDay();
  const daysUntilSaturday = 6 - dayOfWeek;
  const gridEnd = new Date(today);
  gridEnd.setDate(today.getDate() + daysUntilSaturday);

  const gridStart = new Date(gridEnd);
  gridStart.setDate(gridEnd.getDate() - (totalDays - 1));

  const todayIndex = Math.round(
    (today.getTime() - gridStart.getTime()) / (1000 * 60 * 60 * 24)
  );

  const cells: HeatmapCell[] = [];

  for (let i = 0; i < totalDays; i++) {
    const d = new Date(gridStart);
    d.setDate(gridStart.getDate() + i);
    const isFuture = i > todayIndex;
    const isToday = i === todayIndex;

    const monthShort = d.toLocaleDateString('en-US', { month: 'short' });
    const dateLabel = d.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    });

    if (isFuture) {
      cells.push({
        id: `day-${i}`,
        dateLabel,
        monthShort,
        outcome: 0,
        volume: 0,
        xpEarned: 0,
        isFuture: true,
        isToday: false,
      });
    } else {
      const seed = (i * 37 + 13) % 19;
      const inStreak = i >= todayIndex - 13;
      let outcome = 0;

      if (inStreak) {
        outcome = seed % 5 === 0 ? 2 : seed % 3 === 0 ? 3 : 4;
      } else if (seed < 5) {
        outcome = 0;
      } else if (seed < 8) {
        outcome = 1;
      } else if (seed < 11) {
        outcome = 2;
      } else if (seed < 15) {
        outcome = 3;
      } else {
        outcome = 4;
      }

      const volume = outcome === 0 ? 0 : (seed % 3) + 1;
      const xpMap: Record<number, number> = { 0: 0, 1: 15, 2: 25, 3: 35, 4: 50 };

      cells.push({
        id: `day-${i}`,
        dateLabel,
        monthShort,
        outcome,
        volume,
        xpEarned: volume * xpMap[outcome],
        isFuture: false,
        isToday,
      });
    }
  }

  return cells;
}

function MarkdownTriggerRenderer({
  markdown,
  isDark,
}: {
  markdown: string;
  isDark: boolean;
}) {
  if (!markdown || !markdown.trim()) {
    return (
      <p className="text-xs font-mono opacity-60">
        No mental trigger saved yet — click EDIT to add one.
      </p>
    );
  }

  const fence = String.fromCharCode(96).repeat(3);

  const renderInline = (text: string) => {
    const tokens = text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
    return tokens.map((tok, idx) => {
      if (tok.startsWith('`') && tok.endsWith('`') && tok.length > 2) {
        return (
          <code
            key={idx}
            className={`px-1.5 py-0.5 text-xs font-mono font-bold border rounded-none ${
              isDark
                ? 'bg-[#0C0C0E] border-[#3F3F46] text-[#00F5A0]'
                : 'bg-[#F7F7F5] border-[#111113] text-[#7C3AED]'
            }`}
          >
            {tok.slice(1, -1)}
          </code>
        );
      }
      if (tok.startsWith('**') && tok.endsWith('**') && tok.length > 4) {
        return (
          <strong
            key={idx}
            className={`font-black ${isDark ? 'text-[#FFD60A]' : 'text-[#111113]'}`}
          >
            {tok.slice(2, -2)}
          </strong>
        );
      }
      return <React.Fragment key={idx}>{tok}</React.Fragment>;
    });
  };

  const fenceRegex = new RegExp(`(${fence}[\\s\\S]*?${fence})`, 'g');
  const segments = markdown.split(fenceRegex);

  return (
    <div className="space-y-2 text-sm leading-relaxed">
      {segments.flatMap((seg, segIdx) => {
        if (seg.startsWith(fence) && seg.endsWith(fence) && seg.length > 6) {
          const inner = seg.slice(3, -3).replace(/^[a-zA-Z]+\n/, '').trim();
          return [
            <pre
              key={`code-${segIdx}`}
              className={`p-2.5 text-xs font-mono overflow-x-auto border-2 rounded-none ${
                isDark
                  ? 'bg-[#0C0C0E] border-[#3F3F46] text-[#00F5A0]'
                  : 'bg-[#111113] border-[#111113] text-[#00F5A0]'
              }`}
            >
              <code>{inner}</code>
            </pre>,
          ];
        }

        const lines = seg.split('\n').filter((l) => l.trim().length > 0);
        return lines.map((line, lineIdx) => {
          const trimmed = line.trim();
          if (trimmed.startsWith('- ')) {
            return (
              <div key={`${segIdx}-${lineIdx}`} className="flex items-start gap-2.5">
                <span
                  className={`mt-2 w-2 h-2 shrink-0 rounded-none ${
                    isDark ? 'bg-[#00F5A0]' : 'bg-[#FF4D6D]'
                  }`}
                />
                <div className="flex-1">{renderInline(trimmed.slice(2))}</div>
              </div>
            );
          }
          return (
            <p key={`${segIdx}-${lineIdx}`} className="font-medium">
              {renderInline(trimmed)}
            </p>
          );
        });
      })}
    </div>
  );
}

function PatternMasteryRadar({
  stats,
  showTarget,
  onToggleTarget,
  selectedPattern,
  onSelectPattern,
  isDark,
}: {
  stats: Array<{ pattern: string; mastery: number; target: number; solved: number }>;
  showTarget: boolean;
  onToggleTarget: () => void;
  selectedPattern: string;
  onSelectPattern: (pattern: string) => void;
  isDark: boolean;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const size = 280;
  const cx = size / 2;
  const cy = size / 2;
  const maxRadius = 86;
  const levels = [25, 50, 75, 100];
  const count = stats.length;

  const getPoint = (index: number, pct: number) => {
    const angle = (Math.PI * 2 * index) / count - Math.PI / 2;
    const r = (pct / 100) * maxRadius;
    return {
      x: cx + r * Math.cos(angle),
      y: cy + r * Math.sin(angle),
    };
  };

  const getLabelPoint = (index: number) => {
    const angle = (Math.PI * 2 * index) / count - Math.PI / 2;
    const r = maxRadius + 28;
    return {
      x: cx + r * Math.cos(angle),
      y: cy + r * Math.sin(angle),
    };
  };

  const userPolygon = stats
    .map((s, idx) => {
      const pt = getPoint(idx, s.mastery);
      return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
    })
    .join(' ');

  const targetPolygon = stats
    .map((s, idx) => {
      const pt = getPoint(idx, s.target);
      return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
    })
    .join(' ');

  const hoveredStat = hoveredIdx !== null ? stats[hoveredIdx] : null;

  return (
    <div
      className={`border-2 rounded-none p-4 ${
        isDark
          ? 'bg-[#16161A] border-[#3F3F46] shadow-[4px_4px_0px_#000000]'
          : 'bg-[#FFFFFF] border-[#111113] shadow-[4px_4px_0px_#111113]'
      }`}
    >
      <div className="flex items-center justify-between gap-2 mb-2.5">
        <div>
          <span
            className={`inline-block text-[10px] font-mono font-black uppercase tracking-widest px-1.5 py-0.5 rounded-none ${
              isDark ? 'bg-[#00F5A0] text-[#111113]' : 'bg-[#111113] text-[#F7F7F5]'
            }`}
          >
            8-PATTERN RADAR
          </span>
          <h3 className="text-base font-black tracking-tight mt-1">
            Pattern Mastery
          </h3>
        </div>

        <button
          type="button"
          onClick={onToggleTarget}
          className={`px-2.5 py-1 text-xs font-mono font-black uppercase border-2 rounded-none transition-colors ${
            showTarget
              ? 'bg-[#FF4D6D] text-white border-[#111113]'
              : isDark
              ? 'bg-[#0C0C0E] text-zinc-300 border-[#3F3F46] hover:border-[#FF4D6D]'
              : 'bg-[#F7F7F5] text-[#111113] border-[#111113]'
          }`}
        >
          L4 TARGET: {showTarget ? 'ON' : 'OFF'}
        </button>
      </div>

      <div
        className={`h-8 px-2.5 mb-1 flex items-center justify-between text-xs font-mono border rounded-none ${
          isDark
            ? 'bg-[#0C0C0E] border-[#3F3F46] text-zinc-200'
            : 'bg-[#F7F7F5] border-[#111113] text-[#111113]'
        }`}
      >
        {hoveredStat ? (
          <>
            <span className="font-black truncate">{hoveredStat.pattern}</span>
            <span className="tabular-nums font-bold shrink-0">
              {hoveredStat.mastery}% (L4: {hoveredStat.target}%) · {hoveredStat.solved} solved
            </span>
          </>
        ) : (
          <span className="text-[11px] opacity-75">
            Hover any vertex for mastery % · Click pill to filter
          </span>
        )}
      </div>

      <div className="flex justify-center">
        <svg
          viewBox={`0 0 ${size} ${size}`}
          className="w-full max-w-[290px] h-auto overflow-visible select-none"
        >
          {levels.map((lvl) => {
            const ringPts = stats
              .map((_, idx) => {
                const pt = getPoint(idx, lvl);
                return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
              })
              .join(' ');
            return (
              <polygon
                key={lvl}
                points={ringPts}
                fill="none"
                stroke={isDark ? '#3F3F46' : '#D4D0C8'}
                strokeWidth="1.25"
              />
            );
          })}

          {stats.map((_, idx) => {
            const outer = getPoint(idx, 100);
            return (
              <line
                key={idx}
                x1={cx}
                y1={cy}
                x2={outer.x}
                y2={outer.y}
                stroke={isDark ? '#3F3F46' : '#D4D0C8'}
                strokeWidth="1.25"
              />
            );
          })}

          {showTarget && (
            <polygon
              points={targetPolygon}
              fill="rgba(255, 77, 109, 0.16)"
              stroke="#FF4D6D"
              strokeWidth="2"
              strokeDasharray="4 3"
            />
          )}

          <polygon
            points={userPolygon}
            fill="rgba(0, 245, 160, 0.30)"
            stroke={isDark ? '#00F5A0' : '#111113'}
            strokeWidth="2.5"
          />

          {stats.map((s, idx) => {
            const pt = getPoint(idx, s.mastery);
            const isHovered = hoveredIdx === idx;
            const isSelected = selectedPattern === s.pattern;
            return (
              <g
                key={s.pattern}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                onClick={() => onSelectPattern(s.pattern)}
                className="cursor-pointer"
              >
                <rect
                  x={pt.x - (isHovered || isSelected ? 6 : 4.5)}
                  y={pt.y - (isHovered || isSelected ? 6 : 4.5)}
                  width={isHovered || isSelected ? 12 : 9}
                  height={isHovered || isSelected ? 12 : 9}
                  fill={isSelected ? '#7C3AED' : isHovered ? '#FF4D6D' : '#00F5A0'}
                  stroke="#111113"
                  strokeWidth="2"
                />
              </g>
            );
          })}

          {stats.map((s, idx) => {
            const lp = getLabelPoint(idx);
            const isSelected = selectedPattern === s.pattern;
            return (
              <text
                key={`lbl-${s.pattern}`}
                x={lp.x}
                y={lp.y}
                textAnchor="middle"
                dominantBaseline="middle"
                onClick={() => onSelectPattern(s.pattern)}
                fill={
                  isSelected
                    ? '#7C3AED'
                    : isDark
                    ? '#E4E4E7'
                    : '#111113'
                }
                className="text-[10px] font-mono font-black cursor-pointer select-none"
              >
                {s.pattern}
              </text>
            );
          })}
        </svg>
      </div>

      <div className="flex flex-wrap gap-1.5 pt-2">
        {stats.map((s) => {
          const active = selectedPattern === s.pattern;
          return (
            <button
              key={s.pattern}
              type="button"
              onClick={() => onSelectPattern(s.pattern)}
              className={`px-2 py-1 text-[10px] font-mono font-black border-2 rounded-none transition-colors ${
                active
                  ? 'bg-[#7C3AED] text-white border-[#111113]'
                  : isDark
                  ? 'bg-[#0C0C0E] text-zinc-300 border-[#3F3F46] hover:border-[#00F5A0]'
                  : 'bg-[#F7F7F5] text-[#111113] border-[#111113] hover:bg-[#FFD60A]'
              }`}
            >
              {s.pattern} · {s.mastery}%
            </button>
          );
        })}
      </div>
    </div>
  );
}

function CrackedCookedHeatmap({
  cells,
  isDark,
}: {
  cells: HeatmapCell[];
  isDark: boolean;
}) {
  const [filterMode, setFilterMode] = useState<'ALL' | 'CRACKED' | 'COOKED'>('ALL');
  const [hoveredCell, setHoveredCell] = useState<HeatmapCell | null>(null);

  const { weeks, monthLabels } = useMemo(() => {
    const cols: HeatmapCell[][] = [];
    for (let w = 0; w < cells.length; w += 7) {
      cols.push(cells.slice(w, w + 7));
    }

    const labels: Array<{ colIdx: number; label: string }> = [];
    let lastMonth = '';
    cols.forEach((week, colIdx) => {
      const firstDay = week[0];
      if (!firstDay) return;
      const m = firstDay.monthShort;
      if (m !== lastMonth) {
        if (colIdx === 0 && cols[1] && cols[1][0]?.monthShort !== m) {
          lastMonth = m;
          return;
        }
        labels.push({ colIdx, label: m });
        lastMonth = m;
      }
    });

    return { weeks: cols, monthLabels: labels };
  }, [cells]);

  const breakdown = useMemo(() => {
    const active = cells.filter((c) => c.outcome > 0);
    const total = active.length || 1;
    const crackedCount = active.filter((c) => c.outcome >= 3).length;
    const midCount = active.filter((c) => c.outcome === 2).length;
    const cookedCount = active.filter((c) => c.outcome === 1).length;

    const crackedPct = Math.round((crackedCount / total) * 100);
    const midPct = Math.round((midCount / total) * 100);
    const cookedPct = Math.max(0, 100 - crackedPct - midPct);

    return { crackedPct, midPct, cookedPct };
  }, [cells]);

  const getOutcomeBadgeText = (cell: HeatmapCell) => {
    if (cell.isFuture) return 'UPCOMING';
    if (cell.outcome === 4) return '🔥 CRACKED';
    if (cell.outcome === 3) return '😤 GOT IT';
    if (cell.outcome === 2) return '😵‍💫 HINT NEEDED';
    if (cell.outcome === 1) return '💀 COOKED';
    return 'REST DAY';
  };

  return (
    <div
      className={`border-2 rounded-none p-4 space-y-3 ${
        isDark
          ? 'bg-[#16161A] border-[#3F3F46] shadow-[4px_4px_0px_#000000]'
          : 'bg-[#FFFFFF] border-[#111113] shadow-[4px_4px_0px_#111113]'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="text-[10px] font-mono font-black uppercase tracking-widest opacity-75">
            26-WEEK RECALL MATRIX
          </span>
          <h3 className="text-base font-black tracking-tight">
            Cracked vs. Cooked
          </h3>
        </div>

        <div className="flex flex-wrap border-2 border-[#111113] rounded-none">
          {(
            [
              { id: 'ALL', label: 'ALL' },
              { id: 'CRACKED', label: '🔥 CRACKED' },
              { id: 'COOKED', label: '💀 COOKED' },
            ] as const
          ).map((tab, idx) => {
            const active = filterMode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterMode(tab.id)}
                className={`px-2.5 py-1 text-[10px] font-mono font-black rounded-none transition-colors ${
                  idx > 0 ? 'border-l-2 border-[#111113]' : ''
                } ${
                  active
                    ? tab.id === 'COOKED'
                      ? 'bg-[#FF4D6D] text-white'
                      : 'bg-[#00F5A0] text-[#111113]'
                    : isDark
                    ? 'bg-[#0C0C0E] text-zinc-300 hover:bg-zinc-900'
                    : 'bg-[#F7F7F5] text-[#111113] hover:bg-[#FFD60A]/40'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      <div
        className={`h-8 px-2.5 flex items-center justify-between text-xs font-mono border rounded-none ${
          isDark
            ? 'bg-[#0C0C0E] border-[#3F3F46] text-zinc-200'
            : 'bg-[#F7F7F5] border-[#111113] text-[#111113]'
        }`}
      >
        {hoveredCell ? (
          <>
            <span className="font-black">
              {hoveredCell.dateLabel} · {getOutcomeBadgeText(hoveredCell)}
            </span>
            <span className="font-bold tabular-nums">
              {hoveredCell.volume} solved · +{hoveredCell.xpEarned} XP
            </span>
          </>
        ) : (
          <span className="text-[11px] opacity-75">
            Hover any square for Cracked/Cooked recall &amp; XP
          </span>
        )}
      </div>

      <div className="w-full select-none">
        <div className="relative h-4 ml-[18px] mb-1">
          {monthLabels.map((m) => (
            <span
              key={`${m.label}-${m.colIdx}`}
              style={{ left: `${(m.colIdx / weeks.length) * 100}%` }}
              className="absolute top-0 text-[10px] font-mono font-bold opacity-75 leading-none"
            >
              {m.label}
            </span>
          ))}
        </div>

        <div className="flex items-stretch gap-[4px] w-full">
          <div className="grid grid-rows-7 gap-[2px] w-[14px] shrink-0 text-[9px] font-mono font-bold opacity-70 items-center">
            <span />
            <span className="leading-none">M</span>
            <span />
            <span className="leading-none">W</span>
            <span />
            <span className="leading-none">F</span>
            <span />
          </div>

          <div
            className="grid gap-[2px] flex-1 min-w-0"
            style={{ gridTemplateColumns: `repeat(${weeks.length}, minmax(0, 1fr))` }}
          >
            {weeks.map((week, wIdx) => (
              <div key={`week-${wIdx}`} className="grid grid-rows-7 gap-[2px]">
                {week.map((cell) => {
                  let fillClass = isDark
                    ? 'bg-[#27272A] border-[#3F3F46]'
                    : 'bg-[#E7E5E4] border-[#111113]/20';

                  if (cell.isFuture) {
                    fillClass = isDark
                      ? 'bg-transparent border-[#27272A] border-dashed'
                      : 'bg-transparent border-[#111113]/15 border-dashed';
                  } else if (cell.outcome > 0) {
                    if (cell.outcome === 4) {
                      fillClass = 'bg-[#00F5A0] border-[#111113]';
                    } else if (cell.outcome === 3) {
                      fillClass = 'bg-[#7C3AED] border-[#111113]';
                    } else if (cell.outcome === 2) {
                      fillClass = 'bg-[#FFD60A] border-[#111113]';
                    } else {
                      fillClass = 'bg-[#FF4D6D] border-[#111113]';
                    }
                  }

                  let opacityClass = 'opacity-100';
                  if (!cell.isFuture) {
                    if (filterMode === 'CRACKED' && cell.outcome < 3) {
                      opacityClass = 'opacity-20';
                    } else if (filterMode === 'COOKED' && cell.outcome !== 1) {
                      opacityClass = 'opacity-20';
                    }
                  }

                  return (
                    <div
                      key={cell.id}
                      onMouseEnter={() => setHoveredCell(cell)}
                      onMouseLeave={() => setHoveredCell(null)}
                      title={`${cell.dateLabel}: ${getOutcomeBadgeText(cell)} (${cell.volume} solved, +${cell.xpEarned} XP)`}
                      className={`w-full aspect-square border rounded-none cursor-crosshair transition-opacity ${fillClass} ${opacityClass} ${
                        cell.isToday ? 'outline outline-1 outline-[#7C3AED]' : ''
                      }`}
                    />
                  );
                })}
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 mt-2 text-[9px] font-mono font-bold opacity-85">
          <span className="inline-flex items-center gap-1">
            <span className="w-[10px] h-[10px] inline-block bg-[#FF4D6D] border border-[#111113] rounded-none" />
            Cooked
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-[10px] h-[10px] inline-block bg-[#FFD60A] border border-[#111113] rounded-none" />
            Hint
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-[10px] h-[10px] inline-block bg-[#7C3AED] border border-[#111113] rounded-none" />
            Got It
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-[10px] h-[10px] inline-block bg-[#00F5A0] border border-[#111113] rounded-none" />
            Cracked
          </span>
        </div>
      </div>

      <div className="space-y-1.5 pt-1">
        <div className="w-full h-3.5 flex border-2 border-[#111113] rounded-none overflow-hidden">
          <div
            className="h-full bg-[#00F5A0]"
            style={{ width: `${breakdown.crackedPct}%` }}
          />
          <div
            className="h-full bg-[#FFD60A] border-l border-[#111113]"
            style={{ width: `${breakdown.midPct}%` }}
          />
          <div
            className="h-full bg-[#FF4D6D] border-l border-[#111113]"
            style={{ width: `${breakdown.cookedPct}%` }}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] font-mono font-black">
          <span className="text-[#059669] dark:text-[#00F5A0]">
            {breakdown.crackedPct}% CRACKED
          </span>
          <span className="opacity-80">{breakdown.midPct}% MID</span>
          <span className="text-[#FF4D6D]">{breakdown.cookedPct}% COOKED</span>
        </div>
      </div>
    </div>
  );
}

// Global Cmd+K Quick Problem Logger Modal
function CommandLogModal({
  isOpen,
  onClose,
  onAddProblem,
  isDark,
}: {
  isOpen: boolean;
  onClose: () => void;
  onAddProblem: (item: ProblemItem) => void;
  isDark: boolean;
}) {
  const [catalog, setCatalog] = useState<LeetCodeCatalogItem[]>(LEETCODE_BANK);
  const [catalogStatus, setCatalogStatus] = useState<'loading' | 'live' | 'fallback'>('loading');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProblem, setSelectedProblem] = useState<LeetCodeCatalogItem>(LEETCODE_BANK[14]);
  const [selectedDifficulty, setSelectedDifficulty] = useState<'Easy' | 'Medium' | 'Hard'>(
    LEETCODE_BANK[14].difficulty
  );
  const [selectedPattern, setSelectedPattern] = useState<string>(LEETCODE_BANK[14].pattern);
  const [selectedScore, setSelectedScore] = useState<RecallRating>(2);
  const [triggerNote, setTriggerNote] = useState(
    '- Track `leftMax` and `rightMax` inward; always advance the smaller wall.'
  );
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadFullLeetCodeCatalog() {
      try {
        const cached = localStorage.getItem('patternpulse_lc_catalog_v2');
        if (cached) {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed) && parsed.length > 500) {
            if (!cancelled) {
              setCatalog(parsed);
              setCatalogStatus('live');
            }
            return;
          }
        }
      } catch {
        // Ignore storage errors
      }

      const endpoints = [
        'https://raw.githubusercontent.com/noworneverev/leetcode-api/main/data/leetcode_questions.json',
        'https://raw.githubusercontent.com/fishercoder1534/Leetcode/master/resources/questions.json',
        'https://leetcode-api-pied.vercel.app/problems',
        'https://alfa-leetcode-api.onrender.com/problems?limit=4000',
      ];

      const diffMap: Record<number, 'Easy' | 'Medium' | 'Hard'> = {
        1: 'Easy',
        2: 'Medium',
        3: 'Hard',
      };
      const normalizeDifficulty = (val: unknown): 'Easy' | 'Medium' | 'Hard' => {
        if (typeof val === 'number') return diffMap[val] || 'Medium';
        const s = String(val || '').toLowerCase();
        if (s === 'easy' || s === '1') return 'Easy';
        if (s === 'hard' || s === '3') return 'Hard';
        return 'Medium';
      };

      for (const url of endpoints) {
        try {
          const res = await fetch(url);
          if (!res.ok) continue;
          const data = await res.json();

          let normalized: LeetCodeCatalogItem[] = [];

          if (Array.isArray(data?.stat_status_pairs)) {
            normalized = data.stat_status_pairs
              .map((item: any) => {
                const id = Number(item?.stat?.frontend_question_id);
                const title = String(item?.stat?.question__title || '').trim();
                const slug = String(item?.stat?.question__title_slug || slugifyTitle(title));
                const difficulty = normalizeDifficulty(item?.difficulty?.level);
                if (!id || !title) return null;
                return { id, title, slug, difficulty, pattern: inferPatternFromTitle(title) };
              })
              .filter(Boolean) as LeetCodeCatalogItem[];
          } else {
            const list = Array.isArray(data)
              ? data
              : Array.isArray(data?.problemsetQuestionList)
              ? data.problemsetQuestionList
              : Array.isArray(data?.questions)
              ? data.questions
              : [];

            normalized = list
              .map((q: any) => {
                const id = Number(
                  q?.frontendQuestionId ??
                    q?.frontend_question_id ??
                    q?.questionFrontendId ??
                    q?.id ??
                    q?.stat?.frontend_question_id
                );
                const title = String(
                  q?.title ?? q?.question__title ?? q?.stat?.question__title ?? ''
                ).trim();
                const slug = String(
                  q?.titleSlug ??
                    q?.question__title_slug ??
                    q?.stat?.question__title_slug ??
                    slugifyTitle(title)
                );
                const difficulty = normalizeDifficulty(
                  typeof q?.difficulty === 'object' ? q?.difficulty?.level : q?.difficulty
                );
                if (!id || !title) return null;
                return { id, title, slug, difficulty, pattern: inferPatternFromTitle(title) };
              })
              .filter(Boolean) as LeetCodeCatalogItem[];
          }

          if (normalized.length > 500) {
            const deduped = Array.from(new Map(normalized.map((p) => [p.id, p])).values()).sort(
              (a, b) => a.id - b.id
            );
            if (!cancelled) {
              setCatalog(deduped);
              setCatalogStatus('live');
            }
            try {
              localStorage.setItem('patternpulse_lc_catalog_v2', JSON.stringify(deduped));
            } catch {
              // Ignore quota limits
            }
            return;
          }
        } catch {
          // Try next endpoint
        }
      }

      if (!cancelled) {
        setCatalogStatus('fallback');
      }
    }

    loadFullLeetCodeCatalog();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => {
        if (inputRef.current) inputRef.current.focus();
      }, 20);
    }
  }, [isOpen]);

  const { matches, totalMatchCount } = useMemo(() => {
    const q = searchQuery.trim().toLowerCase().replace(/^#/, '');
    if (!q) {
      return {
        matches: catalog.slice(0, 60),
        totalMatchCount: catalog.length,
      };
    }

    const exactIdMatches: LeetCodeCatalogItem[] = [];
    const prefixMatches: LeetCodeCatalogItem[] = [];
    const substringMatches: LeetCodeCatalogItem[] = [];

    for (let i = 0; i < catalog.length; i++) {
      const p = catalog[i];
      const idStr = String(p.id);
      const titleLower = p.title.toLowerCase();

      if (idStr === q) {
        exactIdMatches.push(p);
      } else if (idStr.startsWith(q) || titleLower.startsWith(q)) {
        prefixMatches.push(p);
      } else if (
        titleLower.includes(q) ||
        p.slug.includes(q) ||
        p.pattern.toLowerCase().includes(q)
      ) {
        substringMatches.push(p);
      }
    }

    const allMatches = [...exactIdMatches, ...prefixMatches, ...substringMatches];
    return {
      matches: allMatches.slice(0, 60),
      totalMatchCount: allMatches.length,
    };
  }, [searchQuery, catalog]);

  const customParsedProblem = useMemo<LeetCodeCatalogItem | null>(() => {
    const raw = searchQuery.trim();
    if (!raw) return null;
    const match = raw.match(/^#?(\d+)\s*[-:.]?\s*(.+)$/);
    if (match) {
      const id = Number(match[1]);
      const title = match[2].trim();
      if (id > 0 && title.length > 1) {
        return {
          id,
          title,
          slug: slugifyTitle(title),
          difficulty: 'Medium',
          pattern: inferPatternFromTitle(title),
        };
      }
    }
    return null;
  }, [searchQuery]);

  const handlePickProblem = (item: LeetCodeCatalogItem) => {
    setSelectedProblem(item);
    setSelectedDifficulty(item.difficulty);
    setSelectedPattern(item.pattern);
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const tier = VIBE_TIERS.find((t) => t.score === selectedScore) || VIBE_TIERS[1];
    onAddProblem({
      id: `p-${selectedProblem.id}-${Date.now()}`,
      leetcodeId: selectedProblem.id,
      title: selectedProblem.title,
      slug: selectedProblem.slug,
      difficulty: selectedDifficulty,
      pattern: selectedPattern,
      rating: selectedScore,
      intervalDays: tier.intervalDays,
      dueToday: selectedScore <= 2,
      notesMarkdown: triggerNote,
    });
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-10 px-4 bg-black/70"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-2xl border-2 rounded-none ${
          isDark
            ? 'bg-[#16161A] border-[#00F5A0] text-zinc-100 shadow-[6px_6px_0px_#000000]'
            : 'bg-[#FFFFFF] border-[#111113] text-[#111113] shadow-[6px_6px_0px_#111113]'
        }`}
      >
        <div
          className={`flex items-center justify-between gap-3 px-4 py-3 border-b-2 ${
            isDark ? 'border-[#3F3F46] bg-[#0C0C0E]' : 'border-[#111113] bg-[#F7F7F5]'
          }`}
        >
          <div className="flex items-center gap-2.5 flex-1 min-w-0">
            <Search className="w-4 h-4 shrink-0" />
            <input
              ref={inputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Search all ${catalog.length.toLocaleString()} LeetCode problems by # or title...`}
              className="w-full bg-transparent text-sm font-mono font-bold focus:outline-none"
            />
          </div>
          <span
            className={`px-2 py-0.5 text-[10px] font-mono font-black border rounded-none shrink-0 ${
              catalogStatus === 'live'
                ? 'bg-[#00F5A0] text-[#111113] border-[#111113]'
                : 'bg-[#FFD60A] text-[#111113] border-[#111113]'
            }`}
          >
            {catalogStatus === 'live'
              ? `${catalog.length.toLocaleString()} LIVE`
              : catalogStatus === 'loading'
              ? 'SYNCING...'
              : `${catalog.length} BANK + CUSTOM`}
          </span>
          <button
            type="button"
            onClick={onClose}
            className={`px-2 py-0.5 text-xs font-mono font-black border-2 rounded-none ${
              isDark ? 'border-[#3F3F46] text-zinc-300' : 'border-[#111113] text-[#111113]'
            }`}
          >
            ESC
          </button>
        </div>

        <div
          className={`px-4 py-1.5 text-[10px] font-mono font-bold border-b flex items-center justify-between ${
            isDark
              ? 'bg-[#0C0C0E] border-[#3F3F46] text-zinc-400'
              : 'bg-[#F7F7F5] border-[#111113]/20 text-[#111113]/75'
          }`}
        >
          <span>
            Showing {matches.length} of {totalMatchCount.toLocaleString()} problems (scroll list or type # / name)
          </span>
          <span>Click any row to auto-fill</span>
        </div>

        <div
          className={`border-b-2 divide-y max-h-48 overflow-y-auto ${
            isDark ? 'border-[#3F3F46] divide-[#3F3F46]' : 'border-[#111113] divide-[#111113]/20'
          }`}
        >
          {matches.map((item) => {
            const active = selectedProblem.id === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handlePickProblem(item)}
                className={`w-full px-4 py-2 flex items-center justify-between gap-3 text-left text-xs font-mono transition-colors ${
                  active
                    ? 'bg-[#00F5A0] text-[#111113] font-black'
                    : isDark
                    ? 'hover:bg-zinc-900'
                    : 'hover:bg-[#F7F7F5]'
                }`}
              >
                <span className="truncate">
                  #{item.id} · {item.title}
                </span>
                <span className="shrink-0 opacity-85">
                  {item.pattern} · {item.difficulty}
                </span>
              </button>
            );
          })}

          {customParsedProblem &&
            !matches.some((m) => m.id === customParsedProblem.id) && (
              <button
                type="button"
                onClick={() => handlePickProblem(customParsedProblem)}
                className={`w-full px-4 py-2 flex items-center justify-between gap-3 text-left text-xs font-mono font-black ${
                  selectedProblem.id === customParsedProblem.id
                    ? 'bg-[#00F5A0] text-[#111113]'
                    : 'bg-[#7C3AED] text-white'
                }`}
              >
                <span className="truncate">
                  + USE CUSTOM: #{customParsedProblem.id} · {customParsedProblem.title}
                </span>
                <span className="shrink-0 text-[10px]">CLICK TO SELECT</span>
              </button>
            )}

          {matches.length === 0 && !customParsedProblem && (
            <div className="px-4 py-3 text-xs font-mono opacity-80">
              No exact match found. Type <span className="font-black">#1234 Problem Title</span> (e.g.{' '}
              <span className="font-black">#994 Rotting Oranges</span>) to log any problem directly.
            </div>
          )}
        </div>

        <form onSubmit={handleCreate} className="p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
            <span className="font-black">
              Auto-filled: #{selectedProblem.id} {selectedProblem.title}
            </span>
            <div className="flex items-center gap-2">
              <select
                value={selectedPattern}
                onChange={(e) => setSelectedPattern(e.target.value)}
                className={`px-2 py-0.5 text-[11px] font-mono font-black border-2 border-[#111113] rounded-none ${
                  isDark ? 'bg-[#0C0C0E] text-zinc-100 border-[#3F3F46]' : 'bg-[#F7F7F5] text-[#111113]'
                }`}
              >
                {RADAR_PATTERNS.map((pat) => (
                  <option key={pat} value={pat}>
                    {pat}
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-1">
                {(['Easy', 'Medium', 'Hard'] as const).map((diff) => {
                  const active = selectedDifficulty === diff;
                  return (
                    <button
                      key={diff}
                      type="button"
                      onClick={() => setSelectedDifficulty(diff)}
                      className={`px-2 py-0.5 text-[11px] font-black border-2 border-[#111113] rounded-none ${
                        active
                          ? diff === 'Hard'
                            ? 'bg-[#FF4D6D] text-white'
                            : diff === 'Medium'
                            ? 'bg-[#FFD60A] text-[#111113]'
                            : 'bg-[#00F5A0] text-[#111113]'
                          : isDark
                          ? 'bg-[#0C0C0E] text-zinc-400 border-[#3F3F46]'
                          : 'bg-[#F7F7F5] text-[#111113]/60'
                      }`}
                    >
                      {diff}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-mono font-black uppercase mb-1.5 opacity-80">
              2. How stuck did you get?
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {VIBE_TIERS.map((tier) => {
                const active = selectedScore === tier.score;
                return (
                  <button
                    key={tier.score}
                    type="button"
                    onClick={() => setSelectedScore(tier.score)}
                    className={`p-2 text-left text-xs font-mono font-bold border-2 rounded-none transition-transform ${
                      active
                        ? `${tier.badgeClass} border-[#111113] shadow-[2px_2px_0px_#111113]`
                        : isDark
                        ? 'bg-[#0C0C0E] text-zinc-300 border-[#3F3F46]'
                        : 'bg-[#F7F7F5] text-[#111113] border-[#111113]'
                    }`}
                  >
                    <div>
                      {tier.emoji} {tier.label}
                    </div>
                    <div className="text-[10px] opacity-85 mt-0.5">
                      {tier.intervalLabel} · +{tier.xp} XP
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs font-mono font-black uppercase mb-1.5 opacity-80">
              3. Mental Trigger (Markdown)
            </label>
            <textarea
              rows={3}
              value={triggerNote}
              onChange={(e) => setTriggerNote(e.target.value)}
              className={`w-full p-2.5 text-xs font-mono border-2 rounded-none focus:outline-none ${
                isDark
                  ? 'bg-[#0C0C0E] border-[#3F3F46] text-zinc-100 focus:border-[#00F5A0]'
                  : 'bg-[#F7F7F5] border-[#111113] text-[#111113] focus:border-[#7C3AED]'
              }`}
            />
          </div>

          <div className="flex items-center justify-between pt-1">
            <span className="text-[11px] font-mono opacity-75">
              Cooked / Hint auto-queues in DUE QUEUE
            </span>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-mono font-black uppercase bg-[#00F5A0] text-[#111113] border-2 border-[#111113] rounded-none shadow-[3px_3px_0px_#111113] hover:translate-x-[1px] hover:translate-y-[1px]"
            >
              LOG PROBLEM (⌘↵)
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// Account & Interview Target Modal
function AuthModal({
  isOpen,
  onClose,
  user,
  session,
  onSaveUser,
  onSignOut,
  onAuthSession,
  isDark,
}: {
  isOpen: boolean;
  onClose: () => void;
  user: UserProfile | null;
  session: SupabaseSession | null;
  onSaveUser: (profile: UserProfile) => void;
  onSignOut: () => void;
  onAuthSession: (sess: SupabaseSession) => Promise<void>;
  isDark: boolean;
}) {
  const [authTab, setAuthTab] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState(user?.name || '');
  const [handle, setHandle] = useState(user?.handle || '');
  const [targetRole, setTargetRole] = useState(user?.targetRole || 'L4 SWE @ Google');
  const [daysLeft, setDaysLeft] = useState<number>(user?.daysLeft || 24);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authInfo, setAuthInfo] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setAuthError(null);
      setAuthInfo(null);
    }
    if (isOpen && user) {
      setName(user.name || '');
      setHandle(user.handle || '');
      setTargetRole(user.targetRole || 'L4 SWE @ Google');
      setDaysLeft(user.daysLeft || 24);
    }
  }, [isOpen, user]);

  if (!isOpen) return null;

  const handleOAuthLogin = (provider: 'github' | 'google') => {
    if (!HAS_SUPABASE_ENV) {
      const preset: UserProfile =
        provider === 'github'
          ? { name: 'Aarav Sharma', handle: 'aaravcodes', targetRole: 'SDE-2 @ Meta', daysLeft: 18, isSupabase: false }
          : { name: 'Diya Nair', handle: 'diya_dp', targetRole: 'L4 SWE @ Google', daysLeft: 24, isSupabase: false };
      onSaveUser(preset);
      onClose();
      return;
    }

    // Use /auth/callback so Supabase PKCE ?code= exchanges cleanly for a session cookie
    const redirectTo = encodeURIComponent(`${window.location.origin}/auth/callback`);
    window.location.href = `${SUPABASE_URL}/auth/v1/authorize?provider=${provider}&redirect_to=${redirectTo}`;
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthLoading(true);
    setAuthError(null);
    setAuthInfo(null);

    const cleanName = name.trim() || email.split('@')[0] || 'Coder';

    if (!HAS_SUPABASE_ENV) {
      onSaveUser({
        name: cleanName,
        handle: cleanName.toLowerCase().replace(/[^a-z0-9]/g, ''),
        targetRole: 'L4 SWE @ Google',
        daysLeft: 24,
        isSupabase: false,
      });
      setAuthLoading(false);
      onClose();
      return;
    }

    try {
      if (authTab === 'signup') {
        const data = await sbAuthRequest('signup', {
          email: email.trim(),
          password,
          data: { full_name: cleanName },
        });
        if (data?.access_token && data?.user) {
          const sess: SupabaseSession = {
            access_token: data.access_token,
            refresh_token: data.refresh_token,
            user: data.user,
          };
          saveStoredSession(sess);
          await onAuthSession(sess);
          onClose();
        } else {
          setAuthInfo('Account created! Check your inbox to confirm email, then sign in.');
        }
      } else {
        const data = await sbAuthRequest('token?grant_type=password', {
          email: email.trim(),
          password,
        });
        if (data?.access_token && data?.user) {
          const sess: SupabaseSession = {
            access_token: data.access_token,
            refresh_token: data.refresh_token,
            user: data.user,
          };
          saveStoredSession(sess);
          await onAuthSession(sess);
          onClose();
        }
      }
    } catch (err: any) {
      setAuthError(err?.message || 'Authentication failed');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const cleanName = name.trim() || user.name;
    const cleanHandle = (handle.trim() || user.handle).replace(/^@/, '');
    const cleanRole = targetRole.trim() || 'L4 ONSITE';
    const cleanDays = Math.max(1, Number(daysLeft) || 24);

    if (user.isSupabase && session && HAS_SUPABASE_ENV) {
      const targetDate = new Date();
      targetDate.setDate(targetDate.getDate() + cleanDays);
      try {
        await sbRest(`profiles?id=eq.${session.user.id}`, {
          method: 'PATCH',
          token: session.access_token,
          body: {
            display_name: cleanName,
            handle: cleanHandle,
            target_role: cleanRole,
            target_interview_date: targetDate.toISOString().split('T')[0],
            updated_at: new Date().toISOString(),
          },
        });
      } catch (err: any) {
        setAuthError(err?.message || 'Failed to update Supabase profile');
        return;
      }
    }

    onSaveUser({
      ...user,
      name: cleanName,
      handle: cleanHandle,
      targetRole: cleanRole,
      daysLeft: cleanDays,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-12 px-4 bg-black/70"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-md border-2 rounded-none ${
          isDark
            ? 'bg-[#16161A] border-[#00F5A0] text-zinc-100 shadow-[6px_6px_0px_#000000]'
            : 'bg-[#FFFFFF] border-[#111113] text-[#111113] shadow-[6px_6px_0px_#111113]'
        }`}
      >
        <div
          className={`flex items-center justify-between px-4 py-3 border-b-2 ${
            isDark ? 'border-[#3F3F46] bg-[#0C0C0E]' : 'border-[#111113] bg-[#F7F7F5]'
          }`}
        >
          <span className="text-xs font-mono font-black uppercase tracking-wider">
            {user ? 'PROFILE & INTERVIEW TARGET' : 'SIGN IN TO PATTERNPULSE'}
          </span>
          <button
            type="button"
            onClick={onClose}
            className={`px-2 py-0.5 text-xs font-mono font-black border-2 rounded-none ${
              isDark ? 'border-[#3F3F46] text-zinc-300' : 'border-[#111113] text-[#111113]'
            }`}
          >
            ESC
          </button>
        </div>

        <div className="p-4 space-y-4">
          {!HAS_SUPABASE_ENV && (
            <div className="p-2 text-[11px] font-mono font-bold bg-[#FFD60A] text-[#111113] border-2 border-[#111113] rounded-none">
              Running in Local Preview Mode (add NEXT_PUBLIC_SUPABASE_URL &amp; ANON_KEY in .env.local for cloud Postgres sync).
            </div>
          )}

          {authError && (
            <div className="p-2.5 text-xs font-mono font-bold bg-[#FF4D6D] text-white border-2 border-[#111113] rounded-none">
              {authError}
            </div>
          )}
          {authInfo && (
            <div className="p-2.5 text-xs font-mono font-bold bg-[#00F5A0] text-[#111113] border-2 border-[#111113] rounded-none">
              {authInfo}
            </div>
          )}

          {!user ? (
            <>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={authLoading}
                  onClick={() => handleOAuthLogin('github')}
                  className="inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-mono font-black uppercase bg-[#111113] text-white border-2 border-[#111113] rounded-none shadow-[3px_3px_0px_#00F5A0] hover:translate-x-[1px] hover:translate-y-[1px] disabled:opacity-50"
                >
                  GITHUB
                </button>
                <button
                  type="button"
                  disabled={authLoading}
                  onClick={() => handleOAuthLogin('google')}
                  className="inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-mono font-black uppercase bg-[#7C3AED] text-white border-2 border-[#111113] rounded-none shadow-[3px_3px_0px_#FFD60A] hover:translate-x-[1px] hover:translate-y-[1px] disabled:opacity-50"
                >
                  <Sparkles className="w-4 h-4" />
                  GOOGLE
                </button>
              </div>

              <div className="flex border-2 border-[#111113] rounded-none">
                <button
                  type="button"
                  onClick={() => setAuthTab('signin')}
                  className={`flex-1 py-1.5 text-xs font-mono font-black uppercase ${
                    authTab === 'signin'
                      ? 'bg-[#00F5A0] text-[#111113]'
                      : isDark
                      ? 'bg-[#0C0C0E] text-zinc-400'
                      : 'bg-[#F7F7F5] text-[#111113]'
                  }`}
                >
                  EMAIL SIGN IN
                </button>
                <button
                  type="button"
                  onClick={() => setAuthTab('signup')}
                  className={`flex-1 py-1.5 text-xs font-mono font-black uppercase border-l-2 border-[#111113] ${
                    authTab === 'signup'
                      ? 'bg-[#00F5A0] text-[#111113]'
                      : isDark
                      ? 'bg-[#0C0C0E] text-zinc-400'
                      : 'bg-[#F7F7F5] text-[#111113]'
                  }`}
                >
                  CREATE ACCOUNT
                </button>
              </div>

              <form onSubmit={handleEmailAuth} className="space-y-3">
                {authTab === 'signup' && (
                  <div>
                    <label className="block text-[11px] font-mono font-black uppercase mb-1">
                      Display Name
                    </label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Hamsini"
                      className={`w-full px-3 py-2 text-xs font-mono font-bold border-2 rounded-none focus:outline-none ${
                        isDark
                          ? 'bg-[#0C0C0E] border-[#3F3F46] text-zinc-100 focus:border-[#00F5A0]'
                          : 'bg-[#F7F7F5] border-[#111113] text-[#111113] focus:border-[#7C3AED]'
                      }`}
                    />
                  </div>
                )}

                <div>
                  <label className="block text-[11px] font-mono font-black uppercase mb-1">
                    Email Address
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className={`w-full px-3 py-2 text-xs font-mono font-bold border-2 rounded-none focus:outline-none ${
                      isDark
                        ? 'bg-[#0C0C0E] border-[#3F3F46] text-zinc-100 focus:border-[#00F5A0]'
                        : 'bg-[#F7F7F5] border-[#111113] text-[#111113] focus:border-[#7C3AED]'
                    }`}
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-mono font-black uppercase mb-1">
                    Password
                  </label>
                  <input
                    type="password"
                    required
                    minLength={4}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className={`w-full px-3 py-2 text-xs font-mono font-bold border-2 rounded-none focus:outline-none ${
                      isDark
                        ? 'bg-[#0C0C0E] border-[#3F3F46] text-zinc-100 focus:border-[#00F5A0]'
                        : 'bg-[#F7F7F5] border-[#111113] text-[#111113] focus:border-[#7C3AED]'
                    }`}
                  />
                </div>

                <button
                  type="submit"
                  disabled={authLoading}
                  className="w-full py-2 text-xs font-mono font-black uppercase bg-[#00F5A0] text-[#111113] border-2 border-[#111113] rounded-none shadow-[3px_3px_0px_#111113] disabled:opacity-50"
                >
                  {authLoading
                    ? 'CONNECTING...'
                    : authTab === 'signup'
                    ? 'CREATE ACCOUNT'
                    : 'LOCK IN & SIGN IN'}
                </button>
              </form>
            </>
          ) : (
            <form onSubmit={handleSaveProfile} className="space-y-3">
              <div>
                <label className="block text-[11px] font-mono font-black uppercase mb-1">
                  Display Name
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className={`w-full px-3 py-2 text-xs font-mono font-bold border-2 rounded-none focus:outline-none ${
                    isDark
                      ? 'bg-[#0C0C0E] border-[#3F3F46] text-zinc-100 focus:border-[#00F5A0]'
                      : 'bg-[#F7F7F5] border-[#111113] text-[#111113] focus:border-[#7C3AED]'
                  }`}
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-mono font-black uppercase mb-1">
                    Handle (@username)
                  </label>
                  <input
                    type="text"
                    value={handle}
                    onChange={(e) => setHandle(e.target.value)}
                    className={`w-full px-3 py-2 text-xs font-mono font-bold border-2 rounded-none focus:outline-none ${
                      isDark
                        ? 'bg-[#0C0C0E] border-[#3F3F46] text-zinc-100 focus:border-[#00F5A0]'
                        : 'bg-[#F7F7F5] border-[#111113] text-[#111113] focus:border-[#7C3AED]'
                    }`}
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-mono font-black uppercase mb-1">
                    Days Until Onsite
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={365}
                    value={daysLeft}
                    onChange={(e) => setDaysLeft(Number(e.target.value))}
                    className={`w-full px-3 py-2 text-xs font-mono font-bold border-2 rounded-none focus:outline-none ${
                      isDark
                        ? 'bg-[#0C0C0E] border-[#3F3F46] text-zinc-100 focus:border-[#00F5A0]'
                        : 'bg-[#F7F7F5] border-[#111113] text-[#111113] focus:border-[#7C3AED]'
                    }`}
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-mono font-black uppercase mb-1">
                  Target Role / Company
                </label>
                <input
                  type="text"
                  value={targetRole}
                  onChange={(e) => setTargetRole(e.target.value)}
                  className={`w-full px-3 py-2 text-xs font-mono font-bold border-2 rounded-none focus:outline-none ${
                    isDark
                      ? 'bg-[#0C0C0E] border-[#3F3F46] text-zinc-100 focus:border-[#00F5A0]'
                      : 'bg-[#F7F7F5] border-[#111113] text-[#111113] focus:border-[#7C3AED]'
                  }`}
                />
              </div>

              <div className="flex items-center justify-between gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    onSignOut();
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-mono font-black uppercase bg-[#FF4D6D] text-white border-2 border-[#111113] rounded-none"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  SIGN OUT
                </button>

                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-mono font-black uppercase bg-[#00F5A0] text-[#111113] border-2 border-[#111113] rounded-none shadow-[3px_3px_0px_#111113] ml-auto"
                >
                  SAVE PROFILE
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 3. MAIN PAGE COMPONENT
// ============================================================================
export default function Page() {
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const isDark = theme === 'dark';

  const [session, setSession] = useState<SupabaseSession | null>(null);
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [isAuthOpen, setIsAuthOpen] = useState(false);

  const [problems, setProblems] = useState<ProblemItem[]>(INITIAL_PROBLEMS);
  const [heatmapCells, setHeatmapCells] = useState<HeatmapCell[]>([]);
  const [xp, setXp] = useState<number>(1540);
  const [streakCount, setStreakCount] = useState<number>(14);
  const [dailySolved, setDailySolved] = useState<number>(3);
  const dailyTarget = 5;
  const [xpPop, setXpPop] = useState<{ id: number; amount: number } | null>(null);
  const [quoteIdx, setQuoteIdx] = useState<number>(0);

  const [activeTab, setActiveTab] = useState<'queue' | 'logs'>('queue');
  const [selectedPatternFilter, setSelectedPatternFilter] = useState<string>('ALL');
  const [logSearch, setLogSearch] = useState<string>('');
  const [showL4Target, setShowL4Target] = useState<boolean>(true);

  const [revealedPatterns, setRevealedPatterns] = useState<Record<string, boolean>>({});
  const [revealedTriggers, setRevealedTriggers] = useState<Record<string, boolean>>({});
  const [expandedLogs, setExpandedLogs] = useState<Record<string, boolean>>({});
  const [editingCardId, setEditingCardId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<string>('');

  const [isCmdOpen, setIsCmdOpen] = useState<boolean>(false);
  const [toast, setToast] = useState<{ text: string; onUndo: (() => void) | null } | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToastMessage = (text: string, onUndo: (() => void) | null = null) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ text, onUndo });
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
    }, 5000);
  };

  // Sync user profile & problem_logs from Supabase REST API
  const syncFromSupabase = async (activeSess: SupabaseSession) => {
    if (!HAS_SUPABASE_ENV || !activeSess?.access_token) return;
    setSession(activeSess);

    // Immediately set signed-in user badge from JWT metadata so UI updates right away
    const fallbackName =
      activeSess.user.user_metadata?.full_name ||
      activeSess.user.user_metadata?.name ||
      activeSess.user.email?.split('@')[0] ||
      'Coder';

    setCurrentUser((prev) => ({
      id: activeSess.user.id,
      email: activeSess.user.email,
      name: prev?.name || fallbackName,
      handle: prev?.handle || fallbackName.toLowerCase().replace(/[^a-z0-9]/g, ''),
      targetRole: prev?.targetRole || 'L4 SWE @ Google',
      daysLeft: prev?.daysLeft || 24,
      isSupabase: true,
    }));

    try {
      const profiles = await sbRest<any[]>(
        `profiles?id=eq.${activeSess.user.id}&select=*`,
        { token: activeSess.access_token }
      );
      const profile = profiles?.[0];

      if (profile) {
        const targetDate = profile.target_interview_date
          ? new Date(profile.target_interview_date)
          : new Date(Date.now() + 24 * 86400000);
        const diffDays = Math.max(
          1,
          Math.ceil((targetDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24))
        );

        setCurrentUser({
          id: activeSess.user.id,
          email: activeSess.user.email,
          name: profile.display_name || fallbackName,
          handle: profile.handle || 'coder',
          targetRole: profile.target_role || 'L4 SWE @ Google',
          daysLeft: diffDays,
          isSupabase: true,
        });
        setXp(profile.xp ?? 0);
        setStreakCount(profile.streak_count ?? 1);
      }

      const logs = await sbRest<any[]>(
        `problem_logs?user_id=eq.${activeSess.user.id}&select=*&order=last_reviewed_at.desc`,
        { token: activeSess.access_token }
      );

      if (Array.isArray(logs)) {
        const now = Date.now();
        setProblems(
          logs.map((row) => ({
            id: row.id,
            leetcodeId: row.leetcode_id,
            title: row.title,
            slug: row.slug,
            difficulty: row.difficulty,
            pattern: row.pattern,
            rating: row.last_rating as RecallRating,
            intervalDays: row.interval_days,
            easeFactor: Number(row.ease_factor || 2.5),
            repetitions: row.repetitions || 0,
            dueToday: new Date(row.next_review_at).getTime() <= now,
            notesMarkdown: row.notes_markdown || '',
          }))
        );
      }

      const todayStr = new Date().toISOString().split('T')[0];
      const reviews = await sbRest<any[]>(
        `daily_reviews?user_id=eq.${activeSess.user.id}&review_date=eq.${todayStr}&select=solved_count`,
        { token: activeSess.access_token }
      );
      setDailySolved(reviews?.[0]?.solved_count ?? 0);
    } catch (err: any) {
      // Keep user signed in if tables aren't created yet; notify them to run schema.sql
      if (String(err?.message || '').includes('JWT')) {
        saveStoredSession(null);
        setSession(null);
        setCurrentUser(null);
      } else {
        showToastMessage('Signed in! Run supabase/schema.sql in SQL Editor to sync tables.');
      }
    }
  };

  useEffect(() => {
    setHeatmapCells(generateCrackedCookedHeatmap());
    const existing = getStoredSession();
    if (existing && HAS_SUPABASE_ENV) {
      syncFromSupabase(existing);
    }
  }, []);

  const dueQueue = useMemo(() => {
    return problems.filter((p) => {
      if (!p.dueToday) return false;
      if (selectedPatternFilter !== 'ALL' && p.pattern !== selectedPatternFilter) return false;
      return true;
    });
  }, [problems, selectedPatternFilter]);

  const filteredLogs = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    return problems.filter((p) => {
      if (selectedPatternFilter !== 'ALL' && p.pattern !== selectedPatternFilter) return false;
      if (!q) return true;
      return (
        String(p.leetcodeId).includes(q) ||
        p.title.toLowerCase().includes(q) ||
        p.pattern.toLowerCase().includes(q) ||
        p.notesMarkdown.toLowerCase().includes(q)
      );
    });
  }, [problems, selectedPatternFilter, logSearch]);

  const radarStats = useMemo(() => {
    const targets: Record<string, number> = {
      'Two Pointers': 88,
      'Sliding Window': 85,
      'Hash Map + DLL': 80,
      'Monotonic Stack': 82,
      'Trees & DFS': 88,
      'Graphs & BFS': 85,
      'Heaps / PQ': 78,
      '1D / 2D DP': 80,
    };

    return RADAR_PATTERNS.map((pattern) => {
      const matching = problems.filter((p) => p.pattern === pattern);
      const solved = matching.length;
      if (solved === 0) {
        return { pattern, mastery: 40, target: targets[pattern] || 80, solved: 0 };
      }
      const avgRating = matching.reduce((acc, item) => acc + item.rating, 0) / solved;
      const mastery = Math.min(98, Math.round(35 + (avgRating / 4) * 55 + Math.min(8, solved * 3)));
      return {
        pattern,
        mastery,
        target: targets[pattern] || 82,
        solved,
      };
    });
  }, [problems]);

  const bumpTodayHeatmap = (score: RecallRating, gainedXp: number) => {
    setHeatmapCells((prev) =>
      prev.map((c) =>
        c.isToday
          ? {
              ...c,
              outcome: score,
              volume: c.volume + 1,
              xpEarned: c.xpEarned + gainedXp,
            }
          : c
      )
    );
  };

  const recordCloudProgress = async (
    activeSess: SupabaseSession,
    rating: RecallRating,
    gainedXp: number
  ) => {
    const todayStr = new Date().toISOString().split('T')[0];
    await sbRest(`profiles?id=eq.${activeSess.user.id}`, {
      method: 'PATCH',
      token: activeSess.access_token,
      body: {
        xp: xp + gainedXp,
        streak_count: Math.max(1, streakCount),
        last_active_date: todayStr,
        updated_at: new Date().toISOString(),
      },
    });

    await sbRest(`daily_reviews?on_conflict=user_id,review_date`, {
      method: 'POST',
      token: activeSess.access_token,
      prefer: 'resolution=merge-duplicates',
      body: {
        user_id: activeSess.user.id,
        review_date: todayStr,
        best_rating: rating,
        solved_count: dailySolved + 1,
        xp_earned: gainedXp,
      },
    });
  };

  const handleRateProblem = async (problem: ProblemItem, score: RecallRating) => {
    const sm2 = calculateSM2(score, {
      easeFactor: problem.easeFactor ?? 2.5,
      intervalDays: problem.intervalDays ?? 1,
      repetitions: problem.repetitions ?? 0,
    });
    const tier = VIBE_TIERS.find((t) => t.score === score) || VIBE_TIERS[2];
    const snapshotProblems = problems;
    const snapshotXp = xp;
    const snapshotDaily = dailySolved;

    setProblems((prev) =>
      prev.map((p) =>
        p.id === problem.id
          ? {
              ...p,
              rating: score,
              intervalDays: sm2.intervalDays,
              easeFactor: sm2.easeFactor,
              repetitions: sm2.repetitions,
              dueToday: false,
            }
          : p
      )
    );
    setXp((prev) => prev + sm2.xpEarned);
    setDailySolved((prev) => prev + 1);
    bumpTodayHeatmap(score, sm2.xpEarned);
    setXpPop({ id: Date.now(), amount: sm2.xpEarned });

    if (currentUser?.isSupabase && session && HAS_SUPABASE_ENV && !problem.id.startsWith('p-')) {
      try {
        await sbRest(`problem_logs?id=eq.${problem.id}&user_id=eq.${session.user.id}`, {
          method: 'PATCH',
          token: session.access_token,
          body: {
            last_rating: score,
            ease_factor: sm2.easeFactor,
            interval_days: sm2.intervalDays,
            repetitions: sm2.repetitions,
            next_review_at: sm2.nextReviewAt.toISOString(),
            last_reviewed_at: new Date().toISOString(),
          },
        });
        await recordCloudProgress(session, score, sm2.xpEarned);
        await syncFromSupabase(session);
      } catch (err: any) {
        showToastMessage(`Sync warning: ${err?.message || 'Cloud error'}`);
        return;
      }
    }

    showToastMessage(
      `${tier.emoji} Rated #${problem.leetcodeId} ${problem.title} (${sm2.intervalDays}d) · +${sm2.xpEarned} XP`,
      currentUser?.isSupabase
        ? null
        : () => {
            setProblems(snapshotProblems);
            setXp(snapshotXp);
            setDailySolved(snapshotDaily);
            setToast(null);
          }
    );
  };

  const handleAddLoggedProblem = async (newProblem: ProblemItem) => {
    const sm2 = calculateSM2(newProblem.rating);
    setProblems((prev) => [
      newProblem,
      ...prev.filter((p) => p.leetcodeId !== newProblem.leetcodeId),
    ]);
    setXp((prev) => prev + sm2.xpEarned);
    setDailySolved((prev) => prev + 1);
    bumpTodayHeatmap(newProblem.rating, sm2.xpEarned);
    setXpPop({ id: Date.now(), amount: sm2.xpEarned });

    if (newProblem.dueToday) {
      setActiveTab('queue');
    }

    if (currentUser?.isSupabase && session && HAS_SUPABASE_ENV) {
      try {
        await sbRest(`problem_logs?on_conflict=user_id,leetcode_id`, {
          method: 'POST',
          token: session.access_token,
          prefer: 'resolution=merge-duplicates',
          body: {
            user_id: session.user.id,
            leetcode_id: newProblem.leetcodeId,
            title: newProblem.title,
            slug: newProblem.slug,
            difficulty: newProblem.difficulty,
            pattern: newProblem.pattern,
            last_rating: newProblem.rating,
            notes_markdown: newProblem.notesMarkdown,
            ease_factor: sm2.easeFactor,
            interval_days: sm2.intervalDays,
            repetitions: sm2.repetitions,
            next_review_at: sm2.nextReviewAt.toISOString(),
            last_reviewed_at: new Date().toISOString(),
          },
        });
        await recordCloudProgress(session, newProblem.rating, sm2.xpEarned);
        await syncFromSupabase(session);
        showToastMessage(`Saved #${newProblem.leetcodeId} to Postgres · +${sm2.xpEarned} XP`);
        return;
      } catch (err: any) {
        showToastMessage(`DB error: ${err?.message || 'Could not save'}`);
        return;
      }
    }

    showToastMessage(
      `Logged #${newProblem.leetcodeId} ${newProblem.title} · +${sm2.xpEarned} XP`
    );
  };

  const handleSaveInlineNote = async (problemId: string) => {
    setProblems((prev) =>
      prev.map((p) => (p.id === problemId ? { ...p, notesMarkdown: editDraft } : p))
    );
    setEditingCardId(null);

    if (currentUser?.isSupabase && session && HAS_SUPABASE_ENV && !problemId.startsWith('p-')) {
      try {
        await sbRest(`problem_logs?id=eq.${problemId}&user_id=eq.${session.user.id}`, {
          method: 'PATCH',
          token: session.access_token,
          body: { notes_markdown: editDraft },
        });
      } catch (err: any) {
        showToastMessage(`Failed to save trigger: ${err?.message || 'Error'}`);
        return;
      }
    }

    showToastMessage('Saved updated Markdown mental trigger.');
  };

  const handleTogglePatternFilter = (pattern: string) => {
    setSelectedPatternFilter((prev) => (prev === pattern ? 'ALL' : pattern));
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsCmdOpen((prev) => !prev);
        return;
      }

      if (e.key === 'Escape') {
        if (isCmdOpen) setIsCmdOpen(false);
        if (isAuthOpen) setIsAuthOpen(false);
        if (editingCardId) setEditingCardId(null);
        return;
      }

      const tag = document.activeElement?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || isCmdOpen || isAuthOpen || editingCardId) {
        return;
      }

      if (activeTab === 'queue' && dueQueue.length > 0) {
        const topCard = dueQueue[0];
        const key = e.key.toLowerCase();

        if (key === 'p') {
          e.preventDefault();
          setRevealedPatterns((prev) => ({ ...prev, [topCard.id]: !prev[topCard.id] }));
        } else if (key === 't') {
          e.preventDefault();
          setRevealedTriggers((prev) => {
            const nextVal = !prev[topCard.id];
            if (nextVal) {
              setRevealedPatterns((p) => ({ ...p, [topCard.id]: true }));
            }
            return { ...prev, [topCard.id]: nextVal };
          });
        } else if (['1', '2', '3', '4'].includes(key)) {
          e.preventDefault();
          handleRateProblem(topCard, Number(key) as RecallRating);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const level = Math.floor(xp / 400) + 1;
  const levelProgressPct = Math.round(((xp % 400) / 400) * 100);

  const canvasClass = isDark
    ? 'bg-[#0C0C0E] text-[#F4F4F5]'
    : 'bg-[#F7F7F5] text-[#111113]';
  const cardClass = isDark
    ? 'bg-[#16161A] border-2 border-[#3F3F46] rounded-none shadow-[4px_4px_0px_#000000]'
    : 'bg-[#FFFFFF] border-2 border-[#111113] rounded-none shadow-[4px_4px_0px_#111113]';
  const currentQuote = GENZ_QUOTES[quoteIdx % GENZ_QUOTES.length];

  return (
    <div className={`min-h-screen flex flex-col transition-colors duration-150 ${canvasClass}`}>
      <header
        className={`border-b-2 sticky top-0 z-30 ${
          isDark
            ? 'bg-[#0C0C0E] border-[#3F3F46]'
            : 'bg-[#F7F7F5] border-[#111113]'
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-lg sm:text-xl font-black tracking-tight uppercase">
              PATTERNPULSE
            </span>
            <span className="px-2.5 py-0.5 text-[11px] font-mono font-black uppercase bg-[#FFD60A] text-[#111113] border-2 border-[#111113] rounded-none">
              {currentUser
                ? `${currentUser.targetRole} · ${currentUser.daysLeft}D`
                : 'L4 ONSITE · 24D'}
            </span>
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-mono font-black uppercase border-2 border-[#111113] rounded-none ${
                currentUser?.isSupabase
                  ? 'bg-[#00F5A0] text-[#111113]'
                  : isDark
                  ? 'bg-[#16161A] text-zinc-300 border-[#3F3F46]'
                  : 'bg-[#FFFFFF] text-[#111113]/80'
              }`}
            >
              <Database className="w-3 h-3" />
              {currentUser?.isSupabase ? 'POSTGRES LIVE' : 'GUEST DEMO'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {currentUser ? (
              <button
                type="button"
                onClick={() => setIsAuthOpen(true)}
                title="Edit profile or sign out"
                className={`inline-flex items-center gap-2 px-2.5 py-1 text-xs font-mono font-black border-2 rounded-none transition-colors ${
                  isDark
                    ? 'bg-[#16161A] text-zinc-100 border-[#7C3AED] hover:bg-[#7C3AED] hover:text-white'
                    : 'bg-[#FFFFFF] text-[#111113] border-[#111113] hover:bg-[#FFD60A]'
                }`}
              >
                <span className="px-1.5 py-0.5 text-[10px] font-black bg-[#7C3AED] text-white border border-[#111113] rounded-none uppercase">
                  {currentUser.name
                    .split(' ')
                    .map((n) => n[0])
                    .join('')
                    .slice(0, 2)}
                </span>
                <span className="max-w-[130px] truncate">{currentUser.name}</span>
                <span className="hidden sm:inline text-[10px] opacity-70">
                  @{currentUser.handle}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setIsAuthOpen(true)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono font-black uppercase border-2 rounded-none transition-colors ${
                  isDark
                    ? 'bg-[#16161A] text-[#00F5A0] border-[#00F5A0] hover:bg-[#00F5A0] hover:text-[#111113]'
                    : 'bg-[#FFFFFF] text-[#111113] border-[#111113] hover:bg-[#7C3AED] hover:text-white'
                }`}
              >
                <User className="w-3.5 h-3.5" />
                SIGN IN
              </button>
            )}

            <button
              type="button"
              onClick={() => setTheme(isDark ? 'light' : 'dark')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono font-black uppercase border-2 rounded-none transition-colors ${
                isDark
                  ? 'bg-[#16161A] text-zinc-100 border-[#3F3F46] hover:border-[#00F5A0]'
                  : 'bg-[#FFFFFF] text-[#111113] border-[#111113] hover:bg-[#FFD60A]'
              }`}
            >
              {isDark ? <Sun className="w-3.5 h-3.5 text-[#FFD60A]" /> : <Moon className="w-3.5 h-3.5" />}
              {isDark ? 'LIGHT' : 'DARK'}
            </button>

            <button
              type="button"
              onClick={() => setIsCmdOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-mono font-black uppercase bg-[#00F5A0] text-[#111113] border-2 border-[#111113] rounded-none shadow-[3px_3px_0px_#111113] hover:translate-x-[1px] hover:translate-y-[1px]"
            >
              <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
              LOG PROBLEM (⌘K)
            </button>
          </div>
        </div>
      </header>

      <section className="max-w-7xl w-full mx-auto px-4 sm:px-6 pt-4">
        <div
          className={`px-4 py-2.5 border-2 rounded-none flex flex-wrap items-center justify-between gap-3 ${
            isDark
              ? 'bg-[#16161A] border-[#7C3AED] text-zinc-100 shadow-[4px_4px_0px_#7C3AED]'
              : 'bg-[#7C3AED] border-[#111113] text-white shadow-[4px_4px_0px_#111113]'
          }`}
        >
          <div className="flex flex-wrap items-center gap-2.5 min-w-0 flex-1">
            <span className="px-2 py-0.5 text-[10px] font-mono font-black uppercase bg-[#FFD60A] text-[#111113] border border-[#111113] rounded-none shrink-0">
              {currentUser
                ? `YO ${currentUser.name.split(' ')[0].toUpperCase()} · ${currentQuote.tag}`
                : currentQuote.tag}
            </span>
            <p className="text-xs sm:text-sm font-mono font-bold leading-snug">
              {currentQuote.text}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setQuoteIdx((prev) => (prev + 1) % GENZ_QUOTES.length)}
            className="px-2.5 py-1 text-[10px] font-mono font-black uppercase bg-[#00F5A0] text-[#111113] border-2 border-[#111113] rounded-none shrink-0 hover:translate-x-[1px] hover:translate-y-[1px]"
          >
            NEW VIBE ↻
          </button>
        </div>
      </section>

      <section className="max-w-7xl w-full mx-auto px-4 sm:px-6 pt-4 relative">
        {xpPop && (
          <div
            key={xpPop.id}
            className="fixed top-16 right-6 z-50 px-3 py-1.5 text-sm font-mono font-black bg-[#00F5A0] text-[#111113] border-2 border-[#111113] rounded-none shadow-[4px_4px_0px_#111113] animate-bounce"
          >
            +{xpPop.amount} XP!
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className={`${cardClass} p-3.5 flex items-center justify-between`}>
            <div>
              <div className="text-[10px] font-mono font-black uppercase opacity-75">
                CONSISTENCY
              </div>
              <div className="text-lg font-mono font-black mt-0.5">
                {streakCount} DAY STREAK
              </div>
            </div>
            <div className="p-2 bg-[#FF4D6D] text-white border-2 border-[#111113] rounded-none">
              <Flame className="w-5 h-5" />
            </div>
          </div>

          <div className={`${cardClass} p-3.5 space-y-2`}>
            <div className="flex items-center justify-between gap-1">
              <span className="text-xs font-mono font-black uppercase">
                LVL {level} · PATTERN WIZARD
              </span>
              <span className="text-[11px] font-mono font-bold tabular-nums">
                {xp} XP
              </span>
            </div>
            <div
              className={`w-full h-3 border-2 rounded-none ${
                isDark
                  ? 'bg-[#0C0C0E] border-[#3F3F46]'
                  : 'bg-[#F7F7F5] border-[#111113]'
              }`}
            >
              <div
                className="h-full bg-[#00F5A0] transition-all duration-300 rounded-none"
                style={{ width: `${levelProgressPct}%` }}
              />
            </div>
          </div>

          <div className={`${cardClass} p-3.5 space-y-2`}>
            <div className="flex items-center justify-between gap-1">
              <span className="text-xs font-mono font-black uppercase">
                {dailySolved}/{dailyTarget} LOCKED IN
              </span>
              <span className="text-[11px] font-mono font-bold">
                DAILY GOAL
              </span>
            </div>
            <div
              className={`w-full h-3 border-2 rounded-none ${
                isDark
                  ? 'bg-[#0C0C0E] border-[#3F3F46]'
                  : 'bg-[#F7F7F5] border-[#111113]'
              }`}
            >
              <div
                className="h-full bg-[#7C3AED] transition-all duration-300 rounded-none"
                style={{
                  width: `${Math.min(100, Math.round((dailySolved / dailyTarget) * 100))}%`,
                }}
              />
            </div>
          </div>

          <div className={`${cardClass} p-3.5 flex items-center justify-between`}>
            <div>
              <div className="text-[10px] font-mono font-black uppercase opacity-75">
                REVIEW QUEUE
              </div>
              <div className="text-lg font-mono font-black mt-0.5">
                {dueQueue.length} DUE TODAY
              </div>
            </div>
            <div className="p-2 bg-[#FFD60A] text-[#111113] border-2 border-[#111113] rounded-none">
              <Zap className="w-5 h-5" />
            </div>
          </div>
        </div>
      </section>

      <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-5 flex-1 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveTab('queue')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-mono font-black uppercase border-2 rounded-none transition-colors ${
                  activeTab === 'queue'
                    ? 'bg-[#111113] text-[#F7F7F5] border-[#111113] shadow-[3px_3px_0px_#00F5A0]'
                    : isDark
                    ? 'bg-[#16161A] text-zinc-300 border-[#3F3F46]'
                    : 'bg-[#FFFFFF] text-[#111113] border-[#111113]'
                }`}
              >
                <Zap className="w-3.5 h-3.5 text-[#00F5A0]" />
                DUE QUEUE ({dueQueue.length})
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('logs')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-mono font-black uppercase border-2 rounded-none transition-colors ${
                  activeTab === 'logs'
                    ? 'bg-[#111113] text-[#F7F7F5] border-[#111113] shadow-[3px_3px_0px_#7C3AED]'
                    : isDark
                    ? 'bg-[#16161A] text-zinc-300 border-[#3F3F46]'
                    : 'bg-[#FFFFFF] text-[#111113] border-[#111113]'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                ALL LOGS ({problems.length})
              </button>
            </div>

            {selectedPatternFilter !== 'ALL' && (
              <button
                type="button"
                onClick={() => setSelectedPatternFilter('ALL')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-mono font-black uppercase bg-[#FF4D6D] text-white border-2 border-[#111113] rounded-none"
              >
                FILTER: {selectedPatternFilter}
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {activeTab === 'queue' && (
            <div className="space-y-4">
              {dueQueue.length === 0 ? (
                <div className={`${cardClass} p-8 text-center space-y-3`}>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-mono font-black uppercase bg-[#00F5A0] text-[#111113] border-2 border-[#111113] rounded-none">
                    <Sparkles className="w-3.5 h-3.5" />
                    QUEUE CLEARED · ALL LOCKED IN
                  </span>
                  <h2 className="text-2xl font-black tracking-tight">
                    Zero due problems left!
                  </h2>
                  <p className="text-sm font-mono opacity-80 max-w-md mx-auto">
                    Your spaced-repetition queue is clear. Press ⌘K to log another LeetCode solve.
                  </p>
                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => setIsCmdOpen(true)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-mono font-black uppercase bg-[#7C3AED] text-white border-2 border-[#111113] rounded-none shadow-[3px_3px_0px_#111113]"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      LOG PROBLEM (⌘K)
                    </button>
                  </div>
                </div>
              ) : (
                dueQueue.map((item, idx) => {
                  const isPatternOpen = !!revealedPatterns[item.id];
                  const isTriggerOpen = !!revealedTriggers[item.id];
                  const isEditing = editingCardId === item.id;
                  const lastTier = VIBE_TIERS.find((t) => t.score === item.rating);

                  return (
                    <article key={item.id} className={`${cardClass} p-5 space-y-4`}>
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono font-black">
                            {idx === 0 && (
                              <span className="px-2 py-0.5 bg-[#FF4D6D] text-white border border-[#111113] rounded-none uppercase">
                                UP NEXT · KEYS 1–4
                              </span>
                            )}
                            <span
                              className={`px-2 py-0.5 border border-[#111113] rounded-none ${
                                item.difficulty === 'Hard'
                                  ? 'bg-[#FF4D6D] text-white'
                                  : item.difficulty === 'Medium'
                                  ? 'bg-[#FFD60A] text-[#111113]'
                                  : 'bg-[#00F5A0] text-[#111113]'
                              }`}
                            >
                              {item.difficulty}
                            </span>
                            {lastTier && (
                              <span className="opacity-75">
                                Last: {lastTier.emoji} {lastTier.label}
                              </span>
                            )}
                          </div>

                          <h2 className="text-xl sm:text-2xl font-black tracking-tight">
                            #{item.leetcodeId} {item.title}
                          </h2>
                        </div>

                        <a
                          href={`https://leetcode.com/problems/${item.slug}/`}
                          target="_blank"
                          rel="noreferrer"
                          className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-mono font-bold border-2 rounded-none transition-colors ${
                            isDark
                              ? 'bg-[#0C0C0E] text-[#00F5A0] border-[#3F3F46] hover:border-[#00F5A0]'
                              : 'bg-[#F7F7F5] text-[#7C3AED] border-[#111113] hover:bg-[#7C3AED] hover:text-white'
                          }`}
                        >
                          LC
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {isPatternOpen ? (
                          <button
                            type="button"
                            onClick={() =>
                              setRevealedPatterns((prev) => ({ ...prev, [item.id]: false }))
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono font-black bg-[#7C3AED] text-white border-2 border-[#111113] rounded-none"
                          >
                            <Layers className="w-3.5 h-3.5" />
                            {item.pattern}
                            <EyeOff className="w-3 h-3 ml-1 opacity-80" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              setRevealedPatterns((prev) => ({ ...prev, [item.id]: true }))
                            }
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono font-black uppercase border-2 rounded-none transition-colors ${
                              isDark
                                ? 'bg-[#0C0C0E] text-[#FFD60A] border-[#FFD60A] hover:bg-[#FFD60A] hover:text-[#111113]'
                                : 'bg-[#F7F7F5] text-[#111113] border-[#111113] hover:bg-[#FFD60A]'
                            }`}
                          >
                            <Eye className="w-3.5 h-3.5" />
                            1. PEEK PATTERN [P]
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            const nextOpen = !isTriggerOpen;
                            setRevealedTriggers((prev) => ({ ...prev, [item.id]: nextOpen }));
                            if (nextOpen) {
                              setRevealedPatterns((prev) => ({ ...prev, [item.id]: true }));
                            }
                          }}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono font-black uppercase border-2 rounded-none transition-colors ${
                            isTriggerOpen
                              ? 'bg-[#00F5A0] text-[#111113] border-[#111113]'
                              : isDark
                              ? 'bg-[#0C0C0E] text-zinc-200 border-[#3F3F46] hover:border-[#00F5A0]'
                              : 'bg-[#F7F7F5] text-[#111113] border-[#111113] hover:bg-[#00F5A0]'
                          }`}
                        >
                          {isTriggerOpen ? (
                            <>
                              <Unlock className="w-3.5 h-3.5" />
                              HIDE TRIGGER [T]
                            </>
                          ) : (
                            <>
                              <Lock className="w-3.5 h-3.5" />
                              2. REVEAL MENTAL TRIGGER [T]
                            </>
                          )}
                        </button>

                        {(isTriggerOpen || isEditing) && (
                          <button
                            type="button"
                            onClick={() => {
                              if (isEditing) {
                                setEditingCardId(null);
                              } else {
                                setEditDraft(item.notesMarkdown);
                                setEditingCardId(item.id);
                              }
                            }}
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-mono font-black uppercase border-2 rounded-none ml-auto ${
                              isDark
                                ? 'bg-[#0C0C0E] text-zinc-200 border-[#3F3F46] hover:border-zinc-400'
                                : 'bg-[#FFFFFF] text-[#111113] border-[#111113] hover:bg-[#F7F7F5]'
                            }`}
                          >
                            <Edit3 className="w-3 h-3" />
                            {isEditing ? 'CANCEL' : 'EDIT'}
                          </button>
                        )}
                      </div>

                      {!isTriggerOpen && !isEditing ? (
                        <div
                          onClick={() => {
                            setRevealedTriggers((prev) => ({ ...prev, [item.id]: true }));
                            setRevealedPatterns((prev) => ({ ...prev, [item.id]: true }));
                          }}
                          className={`p-3.5 border-2 border-dashed rounded-none cursor-pointer flex items-center justify-between gap-3 ${
                            isDark
                              ? 'bg-[#0C0C0E] border-[#3F3F46] text-zinc-400 hover:border-[#00F5A0]'
                              : 'bg-[#F7F7F5] border-[#111113] text-[#111113]/75 hover:bg-[#FFD60A]/25'
                          }`}
                        >
                          <span className="inline-flex items-center gap-2 text-xs font-mono font-bold">
                            <Lock className="w-3.5 h-3.5" />
                            Mental trigger locked — recall the approach before peeking
                          </span>
                          <span className="text-xs font-mono font-black underline shrink-0">
                            UNLOCK
                          </span>
                        </div>
                      ) : isEditing ? (
                        <div className="space-y-2.5">
                          <textarea
                            rows={4}
                            value={editDraft}
                            onChange={(e) => setEditDraft(e.target.value)}
                            className={`w-full p-3 text-xs font-mono border-2 rounded-none focus:outline-none ${
                              isDark
                                ? 'bg-[#0C0C0E] border-[#00F5A0] text-zinc-100'
                                : 'bg-[#F7F7F5] border-[#111113] text-[#111113]'
                            }`}
                          />
                          <div className="flex justify-end">
                            <button
                              type="button"
                              onClick={() => handleSaveInlineNote(item.id)}
                              className="inline-flex items-center gap-1 px-3.5 py-1.5 text-xs font-mono font-black uppercase bg-[#00F5A0] text-[#111113] border-2 border-[#111113] rounded-none"
                            >
                              <Check className="w-3.5 h-3.5" />
                              SAVE TRIGGER
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div
                          className={`p-4 border-2 rounded-none ${
                            isDark
                              ? 'bg-[#0C0C0E] border-[#3F3F46]'
                              : 'bg-[#F7F7F5] border-[#111113]'
                          }`}
                        >
                          <MarkdownTriggerRenderer
                            markdown={item.notesMarkdown}
                            isDark={isDark}
                          />
                        </div>
                      )}

                      <div className="pt-1">
                        <div className="text-[11px] font-mono font-black uppercase opacity-75 mb-2">
                          RATE RECALL TO SCHEDULE NEXT REVIEW:
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {VIBE_TIERS.map((tier) => (
                            <button
                              key={tier.score}
                              type="button"
                              onClick={() => handleRateProblem(item, tier.score)}
                              className={`px-3 py-2.5 text-left font-mono border-2 border-[#111113] rounded-none shadow-[2px_2px_0px_#111113] transition-transform active:translate-x-[1px] active:translate-y-[1px] ${tier.btnClass}`}
                            >
                              <div className="flex items-center justify-between text-xs font-black">
                                <span>
                                  {tier.emoji} {tier.label} · {tier.intervalLabel}
                                </span>
                                <span className="text-[10px] opacity-90">+{tier.xp} XP</span>
                              </div>
                              <div className="text-[11px] font-semibold opacity-85 mt-0.5">
                                {tier.subtext}
                              </div>
                            </button>
                          ))}
                        </div>
                      </div>
                    </article>
                  );
                })
              )}
            </div>
          )}

          {activeTab === 'logs' && (
            <div className="space-y-4">
              <div className={`${cardClass} p-4`}>
                <input
                  type="text"
                  value={logSearch}
                  onChange={(e) => setLogSearch(e.target.value)}
                  placeholder="Search all logs by #, title, pattern, or trigger notes..."
                  className={`w-full px-3 py-2 text-xs font-mono font-bold border-2 rounded-none focus:outline-none ${
                    isDark
                      ? 'bg-[#0C0C0E] border-[#3F3F46] text-zinc-100 focus:border-[#00F5A0]'
                      : 'bg-[#F7F7F5] border-[#111113] text-[#111113] focus:border-[#7C3AED]'
                  }`}
                />
              </div>

              <div className="space-y-3">
                {filteredLogs.length === 0 ? (
                  <div className={`${cardClass} p-6 text-xs font-mono font-bold`}>
                    No problems match your current search or pattern filter.
                  </div>
                ) : (
                  filteredLogs.map((item) => {
                    const tier = VIBE_TIERS.find((t) => t.score === item.rating) || VIBE_TIERS[2];
                    const isExpanded = expandedLogs[item.id] ?? true;
                    const isEditing = editingCardId === item.id;

                    return (
                      <div key={item.id} className={`${cardClass} p-4 space-y-3`}>
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono font-black mb-1.5">
                              <span
                                className={`px-2 py-0.5 border border-[#111113] rounded-none ${
                                  item.difficulty === 'Hard'
                                    ? 'bg-[#FF4D6D] text-white'
                                    : item.difficulty === 'Medium'
                                    ? 'bg-[#FFD60A] text-[#111113]'
                                    : 'bg-[#00F5A0] text-[#111113]'
                                }`}
                              >
                                {item.difficulty}
                              </span>
                              <span className="px-2 py-0.5 bg-[#7C3AED] text-white border border-[#111113] rounded-none">
                                {item.pattern}
                              </span>
                              <span
                                className={`px-2 py-0.5 border border-[#111113] rounded-none ${tier.badgeClass}`}
                              >
                                {tier.shortBadge}
                              </span>
                              <span
                                className={`px-2 py-0.5 border rounded-none ${
                                  isDark
                                    ? 'bg-[#0C0C0E] border-[#3F3F46] text-zinc-300'
                                    : 'bg-[#F7F7F5] border-[#111113] text-[#111113]'
                                }`}
                              >
                                NEXT: {item.dueToday ? 'TODAY' : `${item.intervalDays}D`}
                              </span>
                            </div>
                            <h3 className="text-lg font-black">
                              #{item.leetcodeId} {item.title}
                            </h3>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                if (isEditing) {
                                  setEditingCardId(null);
                                } else {
                                  setExpandedLogs((prev) => ({ ...prev, [item.id]: true }));
                                  setEditDraft(item.notesMarkdown);
                                  setEditingCardId(item.id);
                                }
                              }}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-mono font-black uppercase border-2 rounded-none ${
                                isDark
                                  ? 'bg-[#0C0C0E] text-zinc-200 border-[#3F3F46]'
                                  : 'bg-[#F7F7F5] text-[#111113] border-[#111113]'
                              }`}
                            >
                              <Edit3 className="w-3 h-3" />
                              {isEditing ? 'CANCEL' : 'EDIT'}
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                setExpandedLogs((prev) => ({
                                  ...prev,
                                  [item.id]: !isExpanded,
                                }))
                              }
                              className={`p-1.5 border-2 rounded-none ${
                                isDark
                                  ? 'bg-[#0C0C0E] text-zinc-200 border-[#3F3F46]'
                                  : 'bg-[#F7F7F5] text-[#111113] border-[#111113]'
                              }`}
                            >
                              {isExpanded ? (
                                <ChevronUp className="w-3.5 h-3.5" />
                              ) : (
                                <ChevronDown className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </div>

                        {isExpanded && (
                          <>
                            {isEditing ? (
                              <div className="space-y-2">
                                <textarea
                                  rows={3}
                                  value={editDraft}
                                  onChange={(e) => setEditDraft(e.target.value)}
                                  className={`w-full p-2.5 text-xs font-mono border-2 rounded-none focus:outline-none ${
                                    isDark
                                      ? 'bg-[#0C0C0E] border-[#00F5A0] text-zinc-100'
                                      : 'bg-[#F7F7F5] border-[#111113] text-[#111113]'
                                  }`}
                                />
                                <button
                                  type="button"
                                  onClick={() => handleSaveInlineNote(item.id)}
                                  className="px-3 py-1 text-xs font-mono font-black uppercase bg-[#00F5A0] text-[#111113] border-2 border-[#111113] rounded-none"
                                >
                                  SAVE TRIGGER
                                </button>
                              </div>
                            ) : (
                              <div
                                className={`p-3 border-2 rounded-none ${
                                  isDark
                                    ? 'bg-[#0C0C0E] border-[#3F3F46]'
                                    : 'bg-[#F7F7F5] border-[#111113]'
                                }`}
                              >
                                <MarkdownTriggerRenderer
                                  markdown={item.notesMarkdown}
                                  isDark={isDark}
                                />
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>

        <aside className="lg:col-span-5 space-y-5">
          <PatternMasteryRadar
            stats={radarStats}
            showTarget={showL4Target}
            onToggleTarget={() => setShowL4Target((prev) => !prev)}
            selectedPattern={selectedPatternFilter}
            onSelectPattern={handleTogglePatternFilter}
            isDark={isDark}
          />

          <CrackedCookedHeatmap cells={heatmapCells} isDark={isDark} />
        </aside>
      </main>

      <CommandLogModal
        isOpen={isCmdOpen}
        onClose={() => setIsCmdOpen(false)}
        onAddProblem={handleAddLoggedProblem}
        isDark={isDark}
      />

      <AuthModal
        isOpen={isAuthOpen}
        onClose={() => setIsAuthOpen(false)}
        user={currentUser}
        session={session}
        onAuthSession={syncFromSupabase}
        onSaveUser={(profile) => {
          setCurrentUser(profile);
          showToastMessage(`Locked in as ${profile.name} (@${profile.handle})!`);
        }}
        onSignOut={() => {
          saveStoredSession(null);
          setSession(null);
          setCurrentUser(null);
          setProblems(INITIAL_PROBLEMS);
          setXp(1540);
          setDailySolved(3);
          showToastMessage('Signed out — switched to Guest session.');
        }}
        isDark={isDark}
      />

      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-40 max-w-md px-4 py-3 border-2 rounded-none flex items-center justify-between gap-4 text-xs font-mono font-black ${
            isDark
              ? 'bg-[#16161A] text-[#00F5A0] border-[#00F5A0] shadow-[4px_4px_0px_#000000]'
              : 'bg-[#111113] text-[#F7F7F5] border-[#111113] shadow-[4px_4px_0px_#00F5A0]'
          }`}
        >
          <span>{toast.text}</span>
          {toast.onUndo && (
            <button
              type="button"
              onClick={toast.onUndo}
              className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#FF4D6D] text-white border border-[#111113] rounded-none shrink-0 uppercase"
            >
              <RotateCcw className="w-3 h-3" />
              UNDO
            </button>
          )}
        </div>
      )}
    </div>
  );
}