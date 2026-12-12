/** B5 call sessions and authenticated WebRTC signaling (migration 0017). */
import { getSupabase } from '@/lib/supabase';

function db() {
  const s = getSupabase();
  if (!s) throw new Error('Calls need an internet connection.');
  return s;
}

export type CallMode = 'voice' | 'video';
export type CallStatus = 'ringing' | 'accepted' | 'declined' | 'missed' | 'ended' | 'failed';
export type SignalKind = 'offer' | 'answer' | 'ice';

export interface CallSession {
  id: string;
  conversation_id: string;
  caller_id: string;
  callee_id: string;
  mode: CallMode;
  status: CallStatus;
  created_at: string;
  accepted_at: string | null;
  ended_at: string | null;
}

export interface CallHistoryItem extends CallSession {
  other_id: string;
  direction: 'incoming' | 'outgoing';
}

export interface CallSignal {
  id: number;
  call_id: string;
  sender_id: string;
  recipient_id: string;
  kind: SignalKind;
  payload: Record<string, unknown>;
  created_at: string;
}

export async function startCall(conversationId: string, calleeId: string, mode: CallMode): Promise<CallSession> {
  const { data, error } = await db().rpc('start_call', {
    p_conversation_id: conversationId,
    p_callee_id: calleeId,
    p_mode: mode,
  });
  if (error) throw new Error(error.message);
  return data as CallSession;
}

export async function getCall(callId: string): Promise<CallSession> {
  const { data, error } = await db().from('call_sessions').select('*').eq('id', callId).single();
  if (error) throw new Error(error.message);
  return data as CallSession;
}

export async function respondToCall(callId: string, action: 'accept' | 'decline' | 'missed'): Promise<CallSession> {
  const { data, error } = await db().rpc('respond_to_call', { p_call_id: callId, p_action: action });
  if (error) throw new Error(error.message);
  return data as CallSession;
}

export async function expireCall(callId: string): Promise<CallSession> {
  const { data, error } = await db().rpc('expire_call', { p_call_id: callId });
  if (error) throw new Error(error.message);
  return data as CallSession;
}

export async function finishCall(callId: string, failed = false): Promise<CallSession> {
  const { data, error } = await db().rpc('finish_call', { p_call_id: callId, p_failed: failed });
  if (error) throw new Error(error.message);
  return data as CallSession;
}

export async function sendCallSignal(callId: string, recipientId: string, kind: SignalKind, payload: Record<string, unknown>): Promise<void> {
  const { error } = await db().rpc('send_call_signal', {
    p_call_id: callId,
    p_recipient_id: recipientId,
    p_kind: kind,
    p_payload: payload,
  });
  if (error) throw new Error(error.message);
}

export async function getCallSignals(callId: string, afterId: number): Promise<CallSignal[]> {
  const { data, error } = await db().rpc('get_call_signals', { p_call_id: callId, p_after_id: afterId });
  if (error) throw new Error(error.message);
  return (data ?? []) as CallSignal[];
}

export function subscribeCall(callId: string, onSession: (call: CallSession) => void, onSignal: (signal: CallSignal) => void) {
  const channel = db()
    .channel(`call:${callId}:${Math.random().toString(36).slice(2)}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'call_sessions', filter: `id=eq.${callId}` }, (payload) => {
      if (payload.new && 'id' in payload.new) onSession(payload.new as CallSession);
    })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'call_signals', filter: `call_id=eq.${callId}` }, (payload) => {
      if (payload.new && 'id' in payload.new) onSignal(payload.new as CallSignal);
    });
  channel.subscribe();
  return () => { void db().removeChannel(channel); };
}

export function subscribeIncomingCalls(userId: string, onCall: (call: CallSession) => void) {
  const channel = db()
    .channel(`incoming-calls:${userId}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'call_sessions', filter: `callee_id=eq.${userId}` }, (payload) => {
      if (payload.new && 'id' in payload.new) onCall(payload.new as CallSession);
    })
    .subscribe();
  return () => { void db().removeChannel(channel); };
}

export async function listRingingCallsForMe(): Promise<CallSession[]> {
  const { data: { user } } = await db().auth.getUser();
  if (!user) return [];
  const { data, error } = await db().from('call_sessions').select('*').eq('callee_id', user.id).eq('status', 'ringing').order('created_at', { ascending: false }).limit(5);
  if (error) throw new Error(error.message);
  return (data ?? []) as CallSession[];
}

export async function listCallHistory(limit = 50): Promise<CallHistoryItem[]> {
  const { data: { user } } = await db().auth.getUser();
  if (!user) return [];
  const { data, error } = await db().from('call_sessions').select('*')
    .or(`caller_id.eq.${user.id},callee_id.eq.${user.id}`)
    .order('created_at', { ascending: false }).limit(limit);
  if (error) throw new Error(error.message);
  return ((data ?? []) as CallSession[]).map((call) => ({
    ...call,
    other_id: call.caller_id === user.id ? call.callee_id : call.caller_id,
    direction: call.caller_id === user.id ? 'outgoing' : 'incoming',
  }));
}
