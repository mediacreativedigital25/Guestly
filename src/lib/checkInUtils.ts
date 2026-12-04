/**
 * Helper to encode and decode checkInMethod ('scan' | 'manual')
 * alongside checkInStaff in the Supabase 'check_in_staff' column
 * without needing DDL schema alterations.
 *
 * Format: "[SCAN] Operator Name" or "[MANUAL] Operator Name"
 */

export function encodeCheckInStaff(
  staff?: string | null,
  method?: 'scan' | 'manual'
): string | null {
  if (staff === undefined && method === undefined) return null;
  
  let cleanStaff = typeof staff === 'string' ? staff.trim() : '';
  
  // Extract existing method prefix if present in staff string
  const existingPrefixMatch = cleanStaff.match(/^\[(SCAN|MANUAL)\]\s*(.*)$/i);
  if (existingPrefixMatch) {
    if (!method) {
      method = existingPrefixMatch[1].toUpperCase() === 'MANUAL' ? 'manual' : 'scan';
    }
    cleanStaff = existingPrefixMatch[2].trim();
  }

  // Also extract legacy method:prefix| format
  const legacyMatch = cleanStaff.match(/^method:(scan|manual)\|(.*)$/i);
  if (legacyMatch) {
    if (!method) {
      method = legacyMatch[1].toLowerCase() as 'scan' | 'manual';
    }
    cleanStaff = legacyMatch[2].trim();
  }

  if (!method) {
    return cleanStaff || null;
  }

  const prefix = method === 'manual' ? '[MANUAL]' : '[SCAN]';
  return cleanStaff ? `${prefix} ${cleanStaff}` : prefix;
}

export function decodeCheckInStaff(
  raw?: string | null
): { staff?: string; method?: 'scan' | 'manual' } {
  if (!raw) return {};
  const str = String(raw).trim();
  if (!str) return {};

  const match = str.match(/^\[(SCAN|MANUAL)\]\s*(.*)$/i);
  if (match) {
    const method = match[1].toUpperCase() === 'MANUAL' ? 'manual' : 'scan';
    const staff = match[2].trim() || undefined;
    return { staff, method };
  }

  const legacyMatch = str.match(/^method:(scan|manual)\|(.*)$/i);
  if (legacyMatch) {
    const method = legacyMatch[1].toLowerCase() as 'scan' | 'manual';
    const staff = legacyMatch[2].trim() || undefined;
    return { staff, method };
  }

  const suffixMatch = str.match(/^(.*?)\s*\[(SCAN|MANUAL)\]$/i);
  if (suffixMatch) {
    const method = suffixMatch[2].toUpperCase() === 'MANUAL' ? 'manual' : 'scan';
    const staff = suffixMatch[1].trim() || undefined;
    return { staff, method };
  }

  return { staff: str };
}

/**
 * Helper to encode and decode souvenirTakenBy alongside souvenirName
 * in the Supabase 'souvenir_type' column without needing DDL schema alterations.
 *
 * Format: "Souvenir Name ||by:Operator Name"
 * Fully backward-compatible with legacy plain souvenir_type strings.
 */
const SOUVENIR_BY_SEP = ' ||by:';

export function encodeSouvenirMeta(
  souvenirName?: string | null,
  takenBy?: string | null
): string | null {
  const cleanName = typeof souvenirName === 'string'
    ? souvenirName.split(SOUVENIR_BY_SEP)[0].trim()
    : '';
  const cleanBy = typeof takenBy === 'string' ? takenBy.trim() : '';

  if (!cleanName && !cleanBy) return null;
  if (cleanName && cleanBy) return `${cleanName}${SOUVENIR_BY_SEP}${cleanBy}`;
  if (cleanName) return cleanName;
  return `${SOUVENIR_BY_SEP}${cleanBy}`;
}

export function decodeSouvenirMeta(
  raw?: string | null
): { souvenirName?: string; souvenirTakenBy?: string } {
  if (!raw) return {};
  const str = String(raw).trim();
  if (!str) return {};

  const sepIdx = str.indexOf(SOUVENIR_BY_SEP);
  if (sepIdx !== -1) {
    const souvenirName = str.slice(0, sepIdx).trim() || undefined;
    const souvenirTakenBy = str.slice(sepIdx + SOUVENIR_BY_SEP.length).trim() || undefined;
    return { souvenirName, souvenirTakenBy };
  }

  return { souvenirName: str };
}

/**
 * Helper to encode and decode guest actual pax, delta, and audit logs
 * alongside address in the Supabase 'notes' column without needing DDL schema alterations.
 *
 * Format: "Guest Address ||audit:JSON"
 * Fully backward-compatible with legacy plain notes / address strings.
 */
import { PaxAuditLog } from '../types';

export interface GuestAuditMeta {
  initialPax?: number;
  actualPax?: number;
  paxDelta?: number;
  actualSouvenirCount?: number;
  checkInNotes?: string;
  paxAuditLogs?: PaxAuditLog[];
}

const AUDIT_SEP = ' ||audit:';

export function encodeGuestAddressAndAudit(
  address?: string | null,
  audit?: GuestAuditMeta | null
): string | null {
  const cleanAddress = typeof address === 'string'
    ? address.split(AUDIT_SEP)[0].trim()
    : '';

  if (!audit) {
    return cleanAddress || null;
  }

  const hasAudit =
    audit.initialPax !== undefined ||
    audit.actualPax !== undefined ||
    audit.paxDelta !== undefined ||
    audit.actualSouvenirCount !== undefined ||
    (audit.checkInNotes && audit.checkInNotes.trim()) ||
    (audit.paxAuditLogs && audit.paxAuditLogs.length > 0);

  if (!hasAudit) {
    return cleanAddress || null;
  }

  try {
    const jsonStr = JSON.stringify({
      iPax: audit.initialPax,
      aPax: audit.actualPax,
      d: audit.paxDelta,
      sCount: audit.actualSouvenirCount,
      notes: audit.checkInNotes,
      logs: audit.paxAuditLogs,
    });
    return cleanAddress ? `${cleanAddress}${AUDIT_SEP}${jsonStr}` : `${AUDIT_SEP}${jsonStr}`;
  } catch {
    return cleanAddress || null;
  }
}

export function decodeGuestAddressAndAudit(
  raw?: string | null
): { address: string; audit?: GuestAuditMeta } {
  if (!raw) return { address: '' };
  const str = String(raw).trim();
  if (!str) return { address: '' };

  const sepIdx = str.indexOf(AUDIT_SEP);
  if (sepIdx === -1) {
    const altSepIdx = str.indexOf('||audit:');
    if (altSepIdx !== -1) {
      const address = str.slice(0, altSepIdx).trim();
      const rawJson = str.slice(altSepIdx + '||audit:'.length).trim();
      try {
        const parsed = JSON.parse(rawJson);
        const audit: GuestAuditMeta = {
          initialPax: typeof parsed.iPax === 'number' ? parsed.iPax : undefined,
          actualPax: typeof parsed.aPax === 'number' ? parsed.aPax : undefined,
          paxDelta: typeof parsed.d === 'number' ? parsed.d : undefined,
          actualSouvenirCount: typeof parsed.sCount === 'number' ? parsed.sCount : undefined,
          checkInNotes: typeof parsed.notes === 'string' ? parsed.notes : undefined,
          paxAuditLogs: Array.isArray(parsed.logs) ? parsed.logs : undefined,
        };
        return { address, audit };
      } catch {
        return { address };
      }
    }
    return { address: str };
  }

  const address = str.slice(0, sepIdx).trim();
  const rawJson = str.slice(sepIdx + AUDIT_SEP.length).trim();
  if (!rawJson) return { address };

  try {
    const parsed = JSON.parse(rawJson);
    const audit: GuestAuditMeta = {
      initialPax: typeof parsed.iPax === 'number' ? parsed.iPax : undefined,
      actualPax: typeof parsed.aPax === 'number' ? parsed.aPax : undefined,
      paxDelta: typeof parsed.d === 'number' ? parsed.d : undefined,
      actualSouvenirCount: typeof parsed.sCount === 'number' ? parsed.sCount : undefined,
      checkInNotes: typeof parsed.notes === 'string' ? parsed.notes : undefined,
      paxAuditLogs: Array.isArray(parsed.logs) ? parsed.logs : undefined,
    };
    return { address, audit };
  } catch {
    return { address };
  }
}
