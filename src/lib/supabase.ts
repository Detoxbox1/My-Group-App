import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';
import 'react-native-url-polyfill/auto';

/**
 * Supabase client (PLAN.md §18). Uses EXPO_PUBLIC_ vars from `.env`.
 * Only the ANON key belongs here — service_role never.
 *
 * The client is created LAZILY on first use, in the app runtime only.
 * Reason: `expo start --web` server-renders pages on Node.js, and Node < 22
 * has no native WebSocket — realtime-js throws at createClient time on the
 * server. Without keys the app runs in demo mode with mock data.
 */
const url =
  process.env.EXPO_PUBLIC_SUPABASE_URL ?? 'https://djrcqumgfogfklauqrgl.supabase.co';
// Publishable anon key: only grants what RLS already allows — safe to embed in
// the client and to let source builds (F-Droid) work without a .env file.
const anonKey =
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ??
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRqcmNxdW1nZm9nZmtsYXVxcmdsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY3OTgwMzAsImV4cCI6MjExMjM3NDAzMH0.M7MRrH47NhORvcJpQfXFB4_jlej88KWNQBbgTPcy6hI';

export const isSupabaseConfigured = Boolean(url && anonKey);
export const demoMode = !isSupabaseConfigured;

let client: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient | null {
  if (!isSupabaseConfigured) return null;
  if (!client && typeof window !== 'undefined') {
    client = createClient(url as string, anonKey as string, {
      auth: {
        storage: Platform.OS === 'web' ? undefined : AsyncStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: Platform.OS === 'web',
      },
    });
  }
  return client;
}
