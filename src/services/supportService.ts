import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db } from '../firebase/config';
import { handleFirestoreError, OperationType } from '../firebase/errorHandler';
import { SUPER_ADMIN_EMAIL, SUPPORT_DESK_ADDRESS, logAdminAction } from './adminService';
import type {
  SupportTicket,
  SupportTicketCategory,
  SupportTicketStatus,
  UserProfile,
} from '../types/chat';

function safeTimeMs(iso?: string | null): number {
  if (!iso) return 0;
  const ms = new Date(iso).getTime();
  return Number.isFinite(ms) ? ms : 0;
}

export async function submitSupportTicket(
  user: UserProfile,
  data: {
    category: SupportTicketCategory;
    subject: string;
    body: string;
  },
  dailyLimit = 10
): Promise<string> {
  if (!auth.currentUser || auth.currentUser.uid !== user.userId) {
    throw new Error('Authentication required to send support mail.');
  }
  const cleanSubject = data.subject.trim().slice(0, 150);
  const cleanBody = data.body.trim().slice(0, 3000);
  if (cleanSubject.length < 3) {
    throw new Error('Please write a clear subject (at least 3 characters).');
  }
  if (cleanBody.length < 8) {
    throw new Error('Please describe your issue or message (at least 8 characters).');
  }

  // Soft daily rate check
  if (dailyLimit > 0) {
    try {
      const mySnap = await getDocs(
        query(collection(db, 'support_tickets'), where('senderUid', '==', user.userId), limit(50))
      );
      const dayAgo = Date.now() - 24 * 60 * 60 * 1000;
      const recentCount = mySnap.docs.filter(
        (d) => safeTimeMs((d.data() as SupportTicket).createdAt) >= dayAgo
      ).length;
      if (recentCount >= dailyLimit) {
        throw new Error(`Daily support ticket limit (${dailyLimit}) reached. Please try again tomorrow.`);
      }
    } catch (err) {
      if (err instanceof Error && err.message.includes('limit')) throw err;
    }
  }

  const nowIso = new Date().toISOString();
  const id = `sup_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const docData: SupportTicket = {
    id,
    senderUid: user.userId,
    senderName: (user.displayName || 'User').slice(0, 100),
    senderEmail: (user.email || '').slice(0, 150),
    ...(user.primaryMailHandle ? { senderMailHandle: user.primaryMailHandle.slice(0, 50) } : {}),
    ...(user.username ? { senderUsername: user.username.slice(0, 50) } : {}),
    recipientAddress: SUPPORT_DESK_ADDRESS,
    category: data.category,
    subject: cleanSubject,
    body: cleanBody,
    status: 'pending',
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  try {
    await setDoc(doc(db, 'support_tickets', id), docData);
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `support_tickets/${id}`);
    throw err;
  }
}

export function subscribeToMySupportTickets(
  uid: string,
  callback: (tickets: SupportTicket[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'support_tickets'),
    where('senderUid', '==', uid),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => d.data() as SupportTicket);
      items.sort((a, b) => safeTimeMs(b.createdAt) - safeTimeMs(a.createdAt));
      callback(items);
    },
    (err) => {
      console.warn('My support tickets notice:', err);
      callback([]);
    }
  );
}

export function subscribeToAllSupportTickets(
  callback: (tickets: SupportTicket[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'support_tickets'),
    orderBy('createdAt', 'desc'),
    limit(300)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => d.data() as SupportTicket);
      items.sort((a, b) => safeTimeMs(b.createdAt) - safeTimeMs(a.createdAt));
      callback(items);
    },
    (err) => {
      console.warn('Admin support tickets notice:', err);
      const msg = err.message.toLowerCase();
      if (!msg.includes('offline') && !msg.includes('unavailable')) {
        handleFirestoreError(err, OperationType.GET, 'support_tickets');
      }
    }
  );
}

export async function updateSupportTicketByAdmin(
  ticketId: string,
  updates: {
    status: SupportTicketStatus;
    adminReply?: string;
  },
  adminEmail: string
): Promise<void> {
  const cur = auth.currentUser;
  if (!cur || !cur.emailVerified || cur.email?.trim().toLowerCase() !== SUPER_ADMIN_EMAIL) {
    throw new Error('Verified Super Admin authentication required.');
  }
  const nowIso = new Date().toISOString();
  const payload: Record<string, unknown> = {
    status: updates.status,
    updatedAt: nowIso,
    repliedBy: (adminEmail || SUPER_ADMIN_EMAIL).trim().slice(0, 150),
  };
  if (typeof updates.adminReply === 'string' && updates.adminReply.trim()) {
    payload.adminReply = updates.adminReply.trim().slice(0, 3000);
    payload.repliedAt = nowIso;
  }

  try {
    await updateDoc(doc(db, 'support_tickets', ticketId), payload);
    await logAdminAction(
      'resolve_support_ticket',
      `Updated support ticket ${ticketId} -> status=${updates.status}`,
      adminEmail,
      ticketId,
      'Support Ticket'
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `support_tickets/${ticketId}`);
    throw err;
  }
}

export async function deleteSupportTicketByAdmin(
  ticketId: string,
  adminEmail: string
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'support_tickets', ticketId));
    await logAdminAction(
      'resolve_support_ticket',
      `Deleted support ticket ${ticketId}`,
      adminEmail,
      ticketId,
      'Support Ticket'
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `support_tickets/${ticketId}`);
    throw err;
  }
}
