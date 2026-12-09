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
const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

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
