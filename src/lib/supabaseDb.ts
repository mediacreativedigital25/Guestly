import { supabase } from './supabase';
import { EventRecord, Guest, User } from '../types';
import {
  encodeCheckInStaff,
  decodeCheckInStaff,
  encodeSouvenirMeta,
  decodeSouvenirMeta,
  encodeGuestAddressAndAudit,
  decodeGuestAddressAndAudit,
} from './checkInUtils';

const activeBroadcastChannels = new Map<string, ReturnType<typeof supabase.channel>>();
const subscribedChannels = new Set<string>();

export function isTransientNetworkError(err: any): boolean {
  if (!err) return false;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  const msg = String(err?.message || err?.details || err || '').toLowerCase();
  const name = String(err?.name || '').toLowerCase();
  return (
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('network request failed') ||
    msg.includes('load failed') ||
    msg.includes('fetch') && name === 'typeerror' ||
    msg.includes('err_internet_disconnected') ||
    msg.includes('err_network_changed') ||
    msg.includes('err_connection') ||
    msg.includes('aborted') ||
    name === 'aborterror'
  );
}

async function runWithNetworkRetry<T>(
  operation: () => PromiseLike<{ data: T; error: any }>,
  maxRetries = 2
): Promise<{ data: T; error: any }> {
  let lastResult = await operation();
  let attempt = 0;
  while (lastResult.error && isTransientNetworkError(lastResult.error) && attempt < maxRetries) {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      break;
    }
    attempt++;
    await new Promise((resolve) => setTimeout(resolve, attempt * 350));
    lastResult = await operation();
  }
  return lastResult;
}

function safeToIsoString(val: any): string | null {
  if (!val) return null;
  try {
    if (typeof val === 'string') {
      const ms = Date.parse(val);
      return isNaN(ms) ? null : new Date(ms).toISOString();
    }
    if (typeof val === 'number') {
      return isNaN(val) ? null : new Date(val).toISOString();
    }
    if (val instanceof Date) {
      return isNaN(val.getTime()) ? null : val.toISOString();
    }
    if (typeof val.toDate === 'function') {
      const d = val.toDate();
      return d && !isNaN(d.getTime()) ? d.toISOString() : null;
    }
    if (typeof val.toISOString === 'function') {
      return val.toISOString();
    }
    if (typeof val.seconds === 'number') {
      return new Date(val.seconds * 1000).toISOString();
    }
    const d = new Date(val);
    return isNaN(d.getTime()) ? null : d.toISOString();
  } catch {
    return null;
  }
}

export const supabaseDb = {
  // ================= EVENTS =================
  async getEvents(): Promise<EventRecord[]> {
    const { data, error } = await runWithNetworkRetry(() =>
      supabase
        .from('events')
        .select('*')
        .order('created_at', { ascending: false })
    );

    if (error) {
      if (isTransientNetworkError(error)) {
        console.warn('Transient network error fetching events from Supabase:', error?.message || error);
      } else {
        console.error('Error fetching events from Supabase:', error);
      }
      throw error;
    }
    return (data || []).map(rowToEvent);
  },

  async getEvent(id: string): Promise<EventRecord | null> {
    const { data, error } = await runWithNetworkRetry(() =>
      supabase
        .from('events')
        .select('*')
        .eq('id', id)
        .maybeSingle()
    );

    if (error) {
      if (isTransientNetworkError(error)) {
        console.warn(`Transient network error fetching event ${id}:`, error?.message || error);
      } else {
        console.error(`Error fetching event ${id} from Supabase:`, error);
      }
      throw error;
    }
    return data ? rowToEvent(data) : null;
  },

  async upsertEvent(event: Partial<EventRecord> & { id?: string }): Promise<EventRecord> {
    const id = event.id || Math.random().toString(36).substring(2, 14);
    const row = eventToRow({ ...event, id });
    const { data, error } = await runWithNetworkRetry(() =>
      supabase
        .from('events')
        .upsert(row)
        .select()
        .single()
    );

    if (error) {
      if (isTransientNetworkError(error)) {
        console.warn('Transient network error saving event to Supabase:', error?.message || error);
      } else {
        console.error('Error saving event to Supabase:', error);
      }
      throw error;
    }
    return rowToEvent(data);
  },

  async deleteEvent(id: string): Promise<void> {
    const { error } = await runWithNetworkRetry(() =>
      supabase
        .from('events')
        .delete()
        .eq('id', id)
    );

    if (error) {
      if (isTransientNetworkError(error)) {
        console.warn(`Transient network error deleting event ${id}:`, error?.message || error);
      } else {
        console.error(`Error deleting event ${id} from Supabase:`, error);
      }
      throw error;
    }
  },

  // ================= GUESTS =================
  async getGuests(eventId: string): Promise<Guest[]> {
    const PAGE_SIZE = 1000;
    let allRows: any[] = [];
    let from = 0;
    while (true) {
      const { data, error } = await runWithNetworkRetry(() =>
        supabase
          .from('guests')
          .select('*')
          .eq('event_id', eventId)
          .order('created_at', { ascending: false })
          .range(from, from + PAGE_SIZE - 1)
      );

      if (error) {
        if (isTransientNetworkError(error)) {
          console.warn(`Transient network error fetching guests for event ${eventId}:`, error?.message || error);
        } else {
          console.error(`Error fetching guests for event ${eventId}:`, error);
        }
        throw error;
      }
      if (!data || data.length === 0) break;
      allRows = allRows.concat(data);
      if (data.length < PAGE_SIZE) break;
      from += PAGE_SIZE;
    }
    return allRows.map(rowToGuest);
  },

  async getGuestByTicket(eventId: string, ticketCode: string): Promise<Guest | null> {
    const cleanCode = String(ticketCode || '').trim().split('?')[0].split('#')[0];
    if (!cleanCode || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
      return null;
    }
    const { data, error } = await runWithNetworkRetry(() =>
      supabase
        .from('guests')
        .select('*')
        .eq('event_id', eventId)
        .ilike('ticket_code', cleanCode)
        .limit(1)
        .maybeSingle()
    );

    if (error) {
      if (isTransientNetworkError(error)) {
        console.warn(`Transient network error fetching guest by ticket ${ticketCode}:`, error?.message || error);
        return null;
      }
      console.error(`Error fetching guest by ticket ${ticketCode}:`, error);
      throw error;
    }
    return data ? rowToGuest(data) : null;
  },

  async getGuestById(guestId: string, eventId?: string): Promise<Guest | null> {
    if (!guestId || (typeof navigator !== 'undefined' && navigator.onLine === false)) return null;
    const { data, error } = await runWithNetworkRetry(() => {
      let q = supabase
        .from('guests')
        .select('*')
        .eq('id', guestId);
      if (eventId) {
        q = q.eq('event_id', eventId);
      }
      return q.limit(1).maybeSingle();
    });

    if (error) {
      console.warn(`Error fetching guest by id ${guestId}:`, error);
      return null;
    }
    return data ? rowToGuest(data) : null;
  },

  async getEventWishes(eventId: string, maxCount = 50): Promise<Guest[]> {
    const { data, error } = await runWithNetworkRetry(() =>
      supabase
        .from('guests')
        .select('*')
        .eq('event_id', eventId)
        .not('wishes', 'is', null)
        .neq('wishes', '')
        .order('updated_at', { ascending: false })
        .limit(maxCount)
    );

    if (error) {
      console.warn(`Error fetching wishes for event ${eventId}:`, error);
      return [];
    }
    return (data || [])
      .map(rowToGuest)
      .filter((g) => g.wishes && g.wishes.trim().length > 0);
  },

  async getGuestsUpdatedSince(eventId: string, sinceIso: string): Promise<Guest[]> {
    const { data, error } = await runWithNetworkRetry(() =>
      supabase
        .from('guests')
        .select('*')
        .eq('event_id', eventId)
        .gte('updated_at', sinceIso)
        .order('updated_at', { ascending: false })
        .limit(250)
    );

    if (error) {
      console.warn(`Error fetching delta guests for event ${eventId}:`, error);
      return [];
    }
    return (data || []).map(rowToGuest);
  },

  async getGuestsSummaryForEvents(
    eventIds: string[]
  ): Promise<Array<{ eventId: string; pax: number; rsvpStatus: string; attended: boolean }>> {
    if (!eventIds || eventIds.length === 0) return [];
    const PAGE_SIZE = 1000;
    let allRows: any[] = [];
    let from = 0;

    while (true) {
      const { data, error } = await runWithNetworkRetry(() =>
        supabase
          .from('guests')
          .select('event_id, pax, rsvp_status, attended')
          .in('event_id', eventIds)
          .range(from, from + PAGE_SIZE - 1)
      );

      if (error) {
        console.warn('Error fetching guests summary for dashboard:', error);
        throw error;
      }
      if (!data || data.length === 0) break;
      allRows = allRows.concat(data);
      if (data.length < PAGE_SIZE) break;
      from += PAGE_SIZE;
    }

    return allRows.map((row) => ({
      eventId: row.event_id,
      pax: row.pax ?? 1,
      rsvpStatus: row.rsvp_status || 'pending',
      attended: Boolean(row.attended),
    }));
  },

  async upsertGuest(guest: Partial<Guest> & { eventId: string; name: string }): Promise<Guest> {
    const id = guest.id || Math.random().toString(36).substring(2, 14);
    const row = guestToRow({ ...guest, id });
    const { data, error } = await runWithNetworkRetry(() =>
      supabase
        .from('guests')
        .upsert(row)
        .select()
        .single()
    );

    if (error) {
      if (isTransientNetworkError(error)) {
        console.warn('Transient network error saving guest to Supabase:', error?.message || error);
      } else {
        console.error('Error saving guest to Supabase:', error);
      }
      throw error;
    }
    return rowToGuest(data);
  },

  async updateGuest(guestId: string, updates: Partial<Guest>): Promise<Guest> {
    const rowUpdates = buildGuestRowUpdates(updates);

    // Preserve existing guest address inside `notes` if caller only updates pax/audit fields
    if (rowUpdates.notes !== undefined && updates.address === undefined && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
      try {
        const { data: existing } = await runWithNetworkRetry(
          () =>
            supabase
              .from('guests')
              .select('notes')
              .eq('id', guestId)
              .maybeSingle(),
          1
        );
        if (existing?.notes) {
          const { address: existingAddress } = decodeGuestAddressAndAudit(existing.notes);
          if (existingAddress) {
            rowUpdates.notes = encodeGuestAddressAndAudit(existingAddress, {
              initialPax: updates.initialPax,
              actualPax: updates.actualPax,
              paxDelta: updates.paxDelta,
              actualSouvenirCount: updates.actualSouvenirCount,
              checkInNotes: updates.checkInNotes,
              paxAuditLogs: updates.paxAuditLogs,
            });
          }
        }
      } catch {
        // Non-blocking fallback if offline
      }
    }

    const { data, error } = await runWithNetworkRetry(() =>
      supabase
        .from('guests')
        .update(rowUpdates)
        .eq('id', guestId)
        .select()
        .single()
    );

    if (error) {
      if (isTransientNetworkError(error)) {
        console.warn(`Transient network error updating guest ${guestId}:`, error?.message || error);
      } else {
        console.error(`Error updating guest ${guestId}:`, error);
      }
      throw error;
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('supabase-compat-change', { detail: { collectionName: 'guests', docId: guestId } })
      );
    }
    return rowToGuest(data);
  },

  /**
   * Atomic conditional update for QR / manual check-in and souvenir claims.
   * Returns `{ claimed: true, guest }` if this device won the DB guard,
   * or `{ claimed: false, guest: null }` if another device already claimed it concurrently.
   */
  async claimGuestScan(
    guestId: string,
    eventId: string,
    updates: Partial<Guest>,
    guard: { requireNotAttended?: boolean; requireNotSouvenirTaken?: boolean }
  ): Promise<{ claimed: boolean; guest: Guest | null }> {
    const rowUpdates = buildGuestRowUpdates(updates);

    // Preserve existing guest address inside `notes` if caller only updates pax/audit fields
    if (rowUpdates.notes !== undefined && updates.address === undefined && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
      try {
        const { data: existing } = await runWithNetworkRetry(
          () =>
            supabase
              .from('guests')
              .select('notes')
              .eq('id', guestId)
              .eq('event_id', eventId)
              .maybeSingle(),
          1
        );
        if (existing?.notes) {
          const { address: existingAddress } = decodeGuestAddressAndAudit(existing.notes);
          if (existingAddress) {
            rowUpdates.notes = encodeGuestAddressAndAudit(existingAddress, {
              initialPax: updates.initialPax,
              actualPax: updates.actualPax,
              paxDelta: updates.paxDelta,
              actualSouvenirCount: updates.actualSouvenirCount,
              checkInNotes: updates.checkInNotes,
              paxAuditLogs: updates.paxAuditLogs,
            });
          }
        }
      } catch {
        // Non-blocking fallback
      }
    }

    const { data, error } = await runWithNetworkRetry(() => {
      let q = supabase
        .from('guests')
        .update(rowUpdates)
        .eq('id', guestId)
        .eq('event_id', eventId);

      if (guard.requireNotAttended) {
        q = q.or('attended.is.null,attended.eq.false');
      } else if (guard.requireNotSouvenirTaken) {
        q = q.or('souvenir_taken.is.null,souvenir_taken.eq.false');
      }

      return q.select().maybeSingle();
    });

    if (error) {
      if (isTransientNetworkError(error)) {
        console.warn(`Transient network error claiming guest scan ${guestId}:`, error?.message || error);
      } else {
        console.error(`Error claiming guest scan ${guestId}:`, error);
      }
      throw error;
    }

    if (!data) {
      return { claimed: false, guest: null };
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('supabase-compat-change', { detail: { collectionName: 'guests', docId: guestId } })
      );
    }
    return { claimed: true, guest: rowToGuest(data) };
  },

  async deleteGuest(guestId: string): Promise<void> {
    const { error } = await runWithNetworkRetry(() =>
      supabase
        .from('guests')
        .delete()
        .eq('id', guestId)
    );

    if (error) {
      if (isTransientNetworkError(error)) {
        console.warn(`Transient network error deleting guest ${guestId}:`, error?.message || error);
      } else {
        console.error(`Error deleting guest ${guestId}:`, error);
      }
      throw error;
    }
  },

  // Realtime subscription for Scanner & Greeting Screen (Exclusive High-Priority Lane)
  subscribeToGuests(eventId: string, callback: (guest: any) => void) {
    const channelName = `guests-realtime-${eventId}-${Math.random().toString(36).slice(2, 7)}`;
    const channel = supabase
      .channel(channelName)
      .on(
        'broadcast',
        { event: 'guest_checked_in' },
        (payload) => {
          callback({ new: payload.payload, eventType: 'BROADCAST' });
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'guests', filter: `event_id=eq.${eventId}` },
        (payload) => {
          callback(payload);
        }
      )
      .subscribe();

    const sharedChannelName = `guests-realtime-${eventId}`;
    const broadcastChannel = supabase
      .channel(sharedChannelName, {
        config: { broadcast: { self: false } },
      })
      .on(
        'broadcast',
        { event: 'guest_checked_in' },
        (payload) => {
          callback({ new: payload.payload, eventType: 'BROADCAST' });
        }
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          activeBroadcastChannels.set(eventId, broadcastChannel);
          subscribedChannels.add(eventId);
        }
      });

    activeBroadcastChannels.set(eventId, broadcastChannel);

    return () => {
      subscribedChannels.delete(eventId);
      activeBroadcastChannels.delete(eventId);
      supabase.removeChannel(channel);
      supabase.removeChannel(broadcastChannel);
    };
  },

  async broadcastGuestArrival(eventId: string, guest: any) {
    try {
      const existing = activeBroadcastChannels.get(eventId);
      if (existing && subscribedChannels.has(eventId)) {
        await existing.send({
          type: 'broadcast',
          event: 'guest_checked_in',
          payload: guest,
        });
        return;
      }

      const channel = existing || supabase.channel(`guests-realtime-${eventId}`);
      activeBroadcastChannels.set(eventId, channel);
      channel.subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          subscribedChannels.add(eventId);
          channel.send({
            type: 'broadcast',
            event: 'guest_checked_in',
            payload: guest,
          });
        }
      });
    } catch (e) {
      console.warn('Failed to broadcast guest arrival:', e);
    }
  },

  mapRealtimeGuest(raw: any): Guest | null {
    if (!raw || typeof raw !== 'object') return null;
    const hasCamelFields =
      raw.ticketCode !== undefined ||
      raw.checkInStaff !== undefined ||
      raw.souvenirTaken !== undefined ||
      raw.souvenirName !== undefined ||
      raw.actualPax !== undefined;
    if (!hasCamelFields && (raw.created_at !== undefined || raw.updated_at !== undefined || raw.event_id !== undefined)) {
      return rowToGuest(raw);
    }
    const decodedStaff = decodeCheckInStaff(raw.check_in_staff);
    const decodedSouv = decodeSouvenirMeta(raw.souvenir_type);
    const result: any = {
      id: raw.id || raw.guestDocId || raw.guestId,
      eventId: raw.eventId || raw.event_id || '',
      ticketCode: raw.ticketCode || raw.ticket_code || '',
      name: raw.name || raw.guestName || 'Tamu Undangan',
      category: raw.category || 'Reguler',
      tableNumber: raw.tableNumber || raw.seat || '',
      pax: raw.actualPax ?? raw.pax ?? 1,
      session: raw.session || '',
      rsvpStatus: raw.rsvpStatus || raw.rsvp_status || 'attending',
      attended: Boolean(raw.attended),
      attendedAt: raw.attendedAt || raw.check_in_time,
      checkInTime: raw.checkInTime || raw.attendedAt || raw.check_in_time,
      checkInStaff: raw.checkInStaff || decodedStaff.staff || undefined,
      checkInMethod: raw.checkInMethod || decodedStaff.method || (raw.attended ? 'scan' : undefined),
      souvenirTaken: Boolean(raw.souvenirTaken ?? raw.souvenir_taken),
      souvenirName: raw.souvenirName || decodedSouv.souvenirName,
      souvenirTakenAt: raw.souvenirTakenAt || raw.souvenir_time,
      souvenirTakenBy: raw.souvenirTakenBy || decodedSouv.souvenirTakenBy,
      updatedAt: raw.updatedAt || raw.updated_at || new Date().toISOString(),
    };
    if (raw.actualPax !== undefined) result.actualPax = raw.actualPax;
    if (raw.initialPax !== undefined) result.initialPax = raw.initialPax;
    if (raw.paxDelta !== undefined) result.paxDelta = raw.paxDelta;
    if (raw.actualSouvenirCount !== undefined) result.actualSouvenirCount = raw.actualSouvenirCount;
    if (raw.wishes !== undefined) result.wishes = raw.wishes;
    if (raw.stickerUrl !== undefined || raw.sticker_url !== undefined) {
      result.stickerUrl = raw.stickerUrl || raw.sticker_url;
    }
    if (raw.createdAt !== undefined || raw.created_at !== undefined) {
      result.createdAt = raw.createdAt || raw.created_at;
    }
    return result as Guest;
  },

  // ================= USERS =================
  async getUser(id: string): Promise<User | null> {
    const { data, error } = await runWithNetworkRetry(() =>
      supabase
        .from('users')
        .select('*')
        .eq('id', id)
        .maybeSingle()
    );

    if (error) {
      console.warn(`Error fetching user ${id}:`, error);
      return null;
    }
    return data ? rowToUser(data) : null;
  },

  async getUserByEmail(email: string): Promise<User | null> {
    const { data, error } = await runWithNetworkRetry(() =>
      supabase
        .from('users')
        .select('*')
        .eq('email', email)
        .maybeSingle()
    );

    if (error) {
      console.warn(`Error fetching user by email ${email}:`, error);
      return null;
    }
    return data ? rowToUser(data) : null;
  },

  async upsertUser(user: Partial<User> & { id: string; email: string }): Promise<User> {
    const row = userToRow(user);
    const { data, error } = await runWithNetworkRetry(() =>
      supabase
        .from('users')
        .upsert(row)
        .select()
        .single()
    );

    if (error) {
      if (isTransientNetworkError(error)) {
        console.warn('Transient network error saving user to Supabase:', error?.message || error);
      } else {
        console.error('Error saving user to Supabase:', error);
      }
      throw error;
    }
    return rowToUser(data);
  }
};

// ================= HELPERS (ROW <-> MODEL) =================
function buildGuestRowUpdates(updates: Partial<Guest>): any {
  const rowUpdates: any = { updated_at: new Date().toISOString() };
  if (updates.name !== undefined) rowUpdates.name = updates.name;
  if (updates.phone !== undefined) rowUpdates.phone = updates.phone;
  if (updates.email !== undefined) rowUpdates.email = updates.email;
  if (updates.category !== undefined) rowUpdates.category = updates.category;
  if (updates.invitationType !== undefined) rowUpdates.qr_code = updates.invitationType || null;
  if (updates.tableNumber !== undefined) rowUpdates.seat = updates.tableNumber;
  if (updates.actualPax !== undefined) {
    rowUpdates.pax = Number(updates.actualPax);
  } else if (updates.pax !== undefined) {
    rowUpdates.pax = Number(updates.pax);
  }
  if (updates.session !== undefined) rowUpdates.session = updates.session;
  if (updates.rsvpStatus !== undefined) rowUpdates.rsvp_status = updates.rsvpStatus;
  if (updates.attended !== undefined) rowUpdates.attended = updates.attended;
  if (updates.checkInTime !== undefined) rowUpdates.check_in_time = safeToIsoString(updates.checkInTime);
  if (updates.attendedAt !== undefined) rowUpdates.check_in_time = safeToIsoString(updates.attendedAt);
  if (updates.checkInStaff !== undefined || updates.checkInMethod !== undefined) {
    rowUpdates.check_in_staff = encodeCheckInStaff(updates.checkInStaff, updates.checkInMethod);
  }
  if (updates.souvenirTaken !== undefined) rowUpdates.souvenir_taken = updates.souvenirTaken;
  if (updates.souvenirName !== undefined || updates.souvenirTakenBy !== undefined) {
    rowUpdates.souvenir_type = encodeSouvenirMeta(updates.souvenirName, updates.souvenirTakenBy);
  }
  if (updates.souvenirTakenAt !== undefined) rowUpdates.souvenir_time = safeToIsoString(updates.souvenirTakenAt);
  if (updates.wishes !== undefined) rowUpdates.wishes = updates.wishes;
  if (updates.stickerUrl !== undefined) rowUpdates.sticker_url = updates.stickerUrl;

  if (
    updates.address !== undefined ||
    updates.actualPax !== undefined ||
    updates.initialPax !== undefined ||
    updates.paxDelta !== undefined ||
    updates.actualSouvenirCount !== undefined ||
    updates.checkInNotes !== undefined ||
    updates.paxAuditLogs !== undefined
  ) {
    const rawAddress = updates.address;
    const auditMeta = {
      initialPax: updates.initialPax,
      actualPax: updates.actualPax,
      paxDelta: updates.paxDelta,
      actualSouvenirCount: updates.actualSouvenirCount,
      checkInNotes: updates.checkInNotes,
      paxAuditLogs: updates.paxAuditLogs,
    };
    rowUpdates.notes = encodeGuestAddressAndAudit(rawAddress, auditMeta);
  }
  return rowUpdates;
}

function rowToEvent(row: any): EventRecord {
  const extra = row.settings && typeof row.settings === 'object' ? row.settings : {};
  return {
    ...extra,
    id: row.id,
    title: row.title || extra.title,
    coupleName: row.couple_name || extra.coupleName,
    slug: row.slug || extra.slug,
    partnerId: row.partner_id || extra.partnerId || '',
    clientId: row.client_id || extra.clientId || '',
    date: row.date || extra.date || '',
    time: row.time || extra.time,
    location: row.location || extra.location,
    rsvpTheme: row.rsvp_theme || row.theme || extra.rsvpTheme || 'default',
    thumbnailUrl:
      row.thumbnail_url ||
      extra.thumbnailUrl ||
      row.cover_image ||
      extra.coverImage ||
      extra.eInvitePhotoUrl ||
      '',
    frameOverlayUrl: row.frame_overlay_url || extra.frameOverlayUrl || '',
    digitalInviteLink: row.digital_invite_link || extra.digitalInviteLink || '',
    invitationUrl: row.invitation_url || extra.invitationUrl || '',
    status: row.status || extra.status || 'published',
    sessions: row.sessions || extra.sessions || [],
    guestCategories: row.guest_categories || extra.guestCategories || ['VIP', 'Keluarga', 'Reguler'],
    invitationTypes: row.invitation_types || extra.invitationTypes || ['Undangan Fisik', 'Undangan Cetak', 'Undangan Digital'],
    souvenirTypes: row.souvenir_types || extra.souvenirTypes || [],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function eventToRow(event: any): any {
  return {
    id: event.id,
    title: event.title,
    couple_name: event.coupleName || null,
    slug: event.slug || null,
    partner_id: event.partnerId || null,
    client_id: event.clientId || null,
    date: event.date || null,
    time: event.time || null,
    location: event.location || null,
    theme: event.rsvpTheme || 'default',
    rsvp_theme: event.rsvpTheme || 'default',
    cover_image: event.thumbnailUrl || event.coverImage || null,
    thumbnail_url: event.thumbnailUrl || null,
    frame_overlay_url: event.frameOverlayUrl || null,
    digital_invite_link: event.digitalInviteLink || null,
    invitation_url: event.invitationUrl || null,
    status: event.status || 'published',
    sessions: event.sessions || [],
    guest_categories: event.guestCategories || ['VIP', 'Keluarga', 'Reguler'],
    souvenir_types: event.souvenirTypes || [],
    updated_at: new Date().toISOString()
  };
}

function rowToGuest(row: any): Guest {
  const rawEmail = (row.email || '').trim();
  let title = '';
  let email = rawEmail;
  if (rawEmail.startsWith('rank:')) {
    const rest = rawEmail.slice(5);
    const sepIdx = rest.indexOf('|');
    if (sepIdx !== -1) {
      title = rest.slice(0, sepIdx).trim();
      email = rest.slice(sepIdx + 1).trim();
    } else {
      title = rest.trim();
      email = '';
    }
  }
  const { address, audit } = decodeGuestAddressAndAudit(row.notes);
  const initialPax = audit?.initialPax ?? (row.pax ? Number(row.pax) : 1);
  const actualPax = audit?.actualPax ?? (row.attended ? Number(row.pax || 1) : undefined);
  const paxDelta = audit?.paxDelta ?? (actualPax !== undefined && initialPax !== undefined ? actualPax - initialPax : undefined);
  const actualSouvenirCount = row.souvenir_taken ? (audit?.actualSouvenirCount ?? 1) : 0;

  return {
    id: row.id,
    eventId: row.event_id,
    ticketCode: row.ticket_code || '',
    title,
    name: row.name,
    phone: row.phone,
    email,
    category: row.category,
    invitationType: row.invitation_type || row.qr_code || '',
    tableNumber: row.seat,
    pax: row.pax ?? 1,
    initialPax,
    actualPax,
    paxDelta,
    actualSouvenirCount,
    paxAuditLogs: audit?.paxAuditLogs || [],
    checkInNotes: audit?.checkInNotes || '',
    session: row.session,
    rsvpStatus: row.rsvp_status || 'pending',
    attended: Boolean(row.attended),
    attendedAt: row.check_in_time,
    checkInTime: row.check_in_time,
    checkInStaff: decodeCheckInStaff(row.check_in_staff).staff || undefined,
    checkInMethod: decodeCheckInStaff(row.check_in_staff).method || (row.attended ? 'scan' : undefined),
    souvenirTaken: Boolean(row.souvenir_taken),
    souvenirName: decodeSouvenirMeta(row.souvenir_type).souvenirName,
    souvenirTakenAt: row.souvenir_time,
    souvenirTakenBy: decodeSouvenirMeta(row.souvenir_type).souvenirTakenBy,
    wishes: row.wishes,
    stickerUrl: row.sticker_url,
    address,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function guestToRow(guest: any): any {
  const cleanTitle = (guest.title || '').trim();
  const cleanEmail = (guest.email || '').trim().replace(/^rank:[^|]*\|?/, '');
  const encodedEmail =
    cleanTitle && cleanEmail
      ? `rank:${cleanTitle}|${cleanEmail}`
      : cleanTitle
      ? `rank:${cleanTitle}`
      : cleanEmail || null;
  return {
    id: guest.id,
    event_id: guest.eventId,
    ticket_code: guest.ticketCode || null,
    name: guest.name,
    phone: guest.phone || null,
    email: encodedEmail,
    category: guest.category || 'Reguler',
    qr_code: guest.invitationType || null,
    seat: guest.tableNumber || null,
    pax: guest.pax !== undefined ? Number(guest.pax) : 1,
    session: guest.session || null,
    status: guest.rsvpStatus || 'pending',
    rsvp_status: guest.rsvpStatus || 'pending',
    attended: Boolean(guest.attended),
    check_in_time: safeToIsoString(guest.checkInTime || guest.attendedAt),
    check_in_staff: encodeCheckInStaff(guest.checkInStaff, guest.checkInMethod),
    souvenir_taken: Boolean(guest.souvenirTaken),
    souvenir_type: encodeSouvenirMeta(guest.souvenirName, guest.souvenirTakenBy),
    souvenir_time: safeToIsoString(guest.souvenirTakenAt),
    wishes: guest.wishes || null,
    sticker_url: guest.stickerUrl || null,
    notes: encodeGuestAddressAndAudit(guest.address || guest.notes, {
      initialPax: guest.initialPax,
      actualPax: guest.actualPax,
      paxDelta: guest.paxDelta,
      actualSouvenirCount: guest.actualSouvenirCount,
      checkInNotes: guest.checkInNotes,
      paxAuditLogs: guest.paxAuditLogs,
    }),
    updated_at: new Date().toISOString()
  };
}

function rowToUser(row: any): User {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    partnerId: row.partner_id,
    clientId: row.client_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function userToRow(user: any): any {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    partner_id: user.partnerId || null,
    client_id: user.clientId || null,
    updated_at: new Date().toISOString()
  };
}
