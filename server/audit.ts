import crypto from 'node:crypto';
import { getDb } from '../database/db.js';
import type { UserAccount } from '../shared/types.js';

export function newId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
}

export function recordAudit(params: {
  patientId?: string | null;
  actor: UserAccount;
  action: string;
  entityType: string;
  entityId: string;
  details?: string;
}): void {
  const db = getDb();
  db.prepare(`
    INSERT INTO audit_logs (id, patient_id, actor_id, actor_name, actor_role, action, entity_type, entity_id, details, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    newId('aud'),
    params.patientId ?? null,
    params.actor.id,
    params.actor.name,
    params.actor.role,
    params.action,
    params.entityType,
    params.entityId,
    params.details ?? null,
    new Date().toISOString()
  );
}

export function createNotification(params: {
  patientId: string;
  targetRole: string;
  targetUserId?: string | null;
  eventType: string;
  severity: 'info' | 'warning' | 'urgent';
  title: string;
  message: string;
  relatedRecordId?: string | null;
}): string {
  const db = getDb();
  const id = newId('not');
  db.prepare(`
    INSERT INTO notifications (id, patient_id, target_role, target_user_id, event_type, severity, title, message, related_record_id, is_read, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
  `).run(
    id,
    params.patientId,
    params.targetRole,
    params.targetUserId ?? null,
    params.eventType,
    params.severity,
    params.title,
    params.message,
    params.relatedRecordId ?? null,
    new Date().toISOString()
  );
  return id;
}
