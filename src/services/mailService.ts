import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db } from '../firebase/config';
import { handleFirestoreError, OperationType } from '../firebase/errorHandler';
import {
  DEFAULT_RESERVED_MAIL_HANDLES,
  sanitizeSafeMediaUrl,
} from './platformConfigService';
import { SUPER_ADMIN_EMAIL, logAdminAction } from './adminService';
import type {
  AnomahMail,
  CustomMailTemplate,
  Friendship,
  MailCategory,
  MailHandleRecord,
  MailReply,
  PlatformFeatureConfig,
  UserMailAlias,
  UserProfile,
} from '../types/chat';

export const ANOMAH_MAIL_DOMAIN = 'anomah.me';

function safeTimeMs(iso?: string | null): number {
  if (!iso) return 0;
  const ms = new Date(iso).getTime();
  return Number.isFinite(ms) ? ms : 0;
}

export function formatMailAddress(handle: string): string {
  const clean = normalizeMailHandle(handle);
  return clean ? `${clean}@${ANOMAH_MAIL_DOMAIN}` : '';
}

export function normalizeMailHandle(raw?: string | null): string {
  if (!raw) return '';
  let s = raw.trim().toLowerCase();
  if (s.endsWith(`@${ANOMAH_MAIL_DOMAIN}`)) {
    s = s.slice(0, -(`@${ANOMAH_MAIL_DOMAIN}`).length);
  }
  s = s.replace(/^@+/, '').replace(/[^a-z0-9._-]/g, '');
  return s.slice(0, 32);
}

export function validateMailHandle(
  raw: string,
  reservedHandles: string[] = DEFAULT_RESERVED_MAIL_HANDLES,
  language: 'en' | 'bn' = 'en'
): { valid: boolean; handle: string; error?: string } {
  const handle = normalizeMailHandle(raw);
  if (handle.length < 3 || handle.length > 32) {
    return {
      valid: false,
      handle,
      error:
        language === 'bn'
          ? 'মেইল হ্যান্ডেল কমপক্ষে ৩ থেকে ৩২ অক্ষরের মধ্যে হতে হবে।'
          : 'Mail handle must be between 3 and 32 characters.',
    };
  }
  if (!/^[a-z0-9][a-z0-9._-]*[a-z0-9]$/.test(handle) || handle.includes('..')) {
    return {
      valid: false,
      handle,
      error:
        language === 'bn'
          ? 'শুধু ছোট হাতের ইংরেজি অক্ষর, সংখ্যা, ডট (.) বা আন্ডারস্কোর (_) ব্যবহার করুন।'
          : 'Use lowercase letters, numbers, single dots, hyphens, or underscores only.',
    };
  }
  const combinedReserved = new Set([
    ...DEFAULT_RESERVED_MAIL_HANDLES,
    ...reservedHandles.map((h) => h.trim().toLowerCase()),
  ]);
  if (combinedReserved.has(handle)) {
    return {
      valid: false,
      handle,
      error:
        language === 'bn'
          ? `"${handle}@${ANOMAH_MAIL_DOMAIN}" অফিশিয়াল ও সংরক্ষিত এড্রেস—এটি নেওয়া যাবে না।`
          : `"${handle}@${ANOMAH_MAIL_DOMAIN}" is reserved and cannot be claimed.`,
    };
  }
  return { valid: true, handle };
}

export function suggestMailHandleFromProfile(user: Pick<UserProfile, 'displayName' | 'userId'>): string {
  const base = (user.displayName || 'user')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/^\.+|\.+$/g, '')
    .slice(0, 18);
  const suffix = user.userId.slice(-4).toLowerCase().replace(/[^a-z0-9]/g, '7');
  const candidate = base.length >= 3 ? `${base}.${suffix}` : `user.${suffix}`;
  return normalizeMailHandle(candidate);
}

export async function checkMailHandleAvailable(
  rawHandle: string,
  reservedHandles: string[] = DEFAULT_RESERVED_MAIL_HANDLES
): Promise<{ available: boolean; handle: string; reason?: string }> {
  const check = validateMailHandle(rawHandle, reservedHandles);
  if (!check.valid) {
    return { available: false, handle: check.handle, reason: check.error };
  }
  try {
    const snap = await getDoc(doc(db, 'mail_handles', check.handle));
    if (snap.exists()) {
      return {
        available: false,
        handle: check.handle,
        reason: 'This @anomah.me address is already claimed.',
      };
    }
    return { available: true, handle: check.handle };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `mail_handles/${check.handle}`);
    return { available: false, handle: check.handle, reason: 'Could not verify availability.' };
  }
}

export async function claimPrimaryMailHandle(
  user: UserProfile,
  rawHandle: string,
  features: PlatformFeatureConfig,
  language: 'en' | 'bn' = 'en'
): Promise<string> {
  if (!auth.currentUser || auth.currentUser.uid !== user.userId) {
    throw new Error('Authentication required.');
  }
  if (user.primaryMailHandle && !features.allowPrimaryMailChange) {
    throw new Error(
      language === 'bn'
        ? 'অ্যাডমিন নীতি অনুযায়ী প্রাইমারি @anomah.me এড্রেস পরিবর্তন বন্ধ রয়েছে।'
        : 'Changing your primary @anomah.me address is currently disabled by administrator policy.'
    );
  }

  const check = validateMailHandle(rawHandle, features.reservedMailHandles, language);
  if (!check.valid) throw new Error(check.error);

  const newHandle = check.handle;
  const oldHandle = user.primaryMailHandle ? normalizeMailHandle(user.primaryMailHandle) : '';
  if (oldHandle === newHandle) return newHandle;

  const nowIso = new Date().toISOString();
  const handleRecord: MailHandleRecord = {
    handle: newHandle,
    address: formatMailAddress(newHandle),
    ownerUid: user.userId,
    ownerName: (user.displayName || 'User').slice(0, 100),
    ownerPhoto: (user.photoURL || '').slice(0, 25000),
    isPrimary: true,
    active: true,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  try {
    await runTransaction(db, async (tx) => {
      const targetRef = doc(db, 'mail_handles', newHandle);
      const targetSnap = await tx.get(targetRef);
      if (targetSnap.exists()) {
        const existing = targetSnap.data() as MailHandleRecord;
        if (existing.ownerUid !== user.userId) {
          throw new Error(
            language === 'bn'
              ? 'এই @anomah.me এড্রেসটি ইতিমধ্যেই অন্য কেউ নিয়ে নিয়েছে।'
              : 'This @anomah.me address is already claimed.'
          );
        }
      }
      if (oldHandle && oldHandle !== newHandle) {
        tx.delete(doc(db, 'mail_handles', oldHandle));
      }
      tx.set(targetRef, handleRecord);
      tx.update(doc(db, 'users', user.userId), {
        primaryMailHandle: newHandle,
      });
    });
    return newHandle;
  } catch (err) {
    if (err instanceof Error && !err.message.includes('Firebase')) throw err;
    handleFirestoreError(err, OperationType.WRITE, `mail_handles/${newHandle}`);
    throw err;
  }
}

export async function addMailAlias(
  user: UserProfile,
  rawHandle: string,
  features: PlatformFeatureConfig,
  language: 'en' | 'bn' = 'en'
): Promise<UserMailAlias[]> {
  if (!auth.currentUser || auth.currentUser.uid !== user.userId) {
    throw new Error('Authentication required.');
  }
  if (!features.allowMailAliases || features.maxMailAliasesPerUser <= 0) {
    throw new Error(
      language === 'bn'
        ? 'অ্যাডমিন প্যানেল থেকে অ্যালিয়াস এড্রেস তৈরি করা বন্ধ রয়েছে।'
        : 'Creating mail alias addresses is currently disabled.'
    );
  }
  if (!user.primaryMailHandle) {
    throw new Error(
      language === 'bn'
        ? 'প্রথমে আপনার প্রাইমারি @anomah.me এড্রেস সেট করুন।'
        : 'Please claim your primary @anomah.me address first.'
    );
  }
  const currentAliases = Array.isArray(user.mailAliases) ? user.mailAliases : [];
  if (currentAliases.length >= features.maxMailAliasesPerUser) {
    throw new Error(
      language === 'bn'
        ? `সর্বোচ্চ ${features.maxMailAliasesPerUser}টি অ্যালিয়াস এড্রেস তৈরি করা যাবে।`
        : `You have reached the maximum of ${features.maxMailAliasesPerUser} mail alias(es).`
    );
  }

  const check = validateMailHandle(rawHandle, features.reservedMailHandles, language);
  if (!check.valid) throw new Error(check.error);
  const aliasHandle = check.handle;

  if (
    aliasHandle === user.primaryMailHandle ||
    currentAliases.some((a) => a.handle === aliasHandle)
  ) {
    throw new Error(
      language === 'bn' ? 'এই এড্রেসটি ইতিমধ্যেই আপনার আছে।' : 'You already own this address.'
    );
  }

  const nowIso = new Date().toISOString();
  const nextAlias: UserMailAlias = { handle: aliasHandle, active: true, createdAt: nowIso };
  const nextAliases = [...currentAliases, nextAlias];

  const handleRecord: MailHandleRecord = {
    handle: aliasHandle,
    address: formatMailAddress(aliasHandle),
    ownerUid: user.userId,
    ownerName: (user.displayName || 'User').slice(0, 100),
    ownerPhoto: (user.photoURL || '').slice(0, 25000),
    isPrimary: false,
    active: true,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  try {
    await runTransaction(db, async (tx) => {
      const ref = doc(db, 'mail_handles', aliasHandle);
      const snap = await tx.get(ref);
      if (snap.exists()) {
        throw new Error(
          language === 'bn'
            ? 'এই @anomah.me অ্যালিয়াসটি ইতিমধ্যেই অন্য কেউ ব্যবহার করছে।'
            : 'This @anomah.me alias is already taken.'
        );
      }
      tx.set(ref, handleRecord);
      tx.update(doc(db, 'users', user.userId), {
        mailAliases: nextAliases,
      });
    });
    return nextAliases;
  } catch (err) {
    if (err instanceof Error && !err.message.includes('Firebase')) throw err;
    handleFirestoreError(err, OperationType.WRITE, `mail_handles/${aliasHandle}`);
    throw err;
  }
}

export async function toggleMailAliasActive(
  user: UserProfile,
  aliasHandle: string,
  active: boolean
): Promise<UserMailAlias[]> {
  if (!auth.currentUser || auth.currentUser.uid !== user.userId) {
    throw new Error('Authentication required.');
  }
  const clean = normalizeMailHandle(aliasHandle);
  const nextAliases = (user.mailAliases || []).map((a) =>
    a.handle === clean ? { ...a, active } : a
  );
  const nowIso = new Date().toISOString();
  try {
    await updateDoc(doc(db, 'mail_handles', clean), { active, updatedAt: nowIso });
    await updateDoc(doc(db, 'users', user.userId), { mailAliases: nextAliases });
    return nextAliases;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `mail_handles/${clean}`);
    throw err;
  }
}

export async function deleteMailAlias(
  user: UserProfile,
  aliasHandle: string
): Promise<UserMailAlias[]> {
  if (!auth.currentUser || auth.currentUser.uid !== user.userId) {
    throw new Error('Authentication required.');
  }
  const clean = normalizeMailHandle(aliasHandle);
  const nextAliases = (user.mailAliases || []).filter((a) => a.handle !== clean);
  try {
    await deleteDoc(doc(db, 'mail_handles', clean));
    await updateDoc(doc(db, 'users', user.userId), { mailAliases: nextAliases });
    return nextAliases;
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `mail_handles/${clean}`);
    throw err;
  }
}

export async function searchActiveMailHandles(
  queryStr: string,
  currentUid: string,
  allowedFriendUids?: Set<string> | null
): Promise<MailHandleRecord[]> {
  const cleanNeedle = normalizeMailHandle(queryStr);
  const rawLower = queryStr.trim().toLowerCase();

  try {
    const results: MailHandleRecord[] = [];
    const seen = new Set<string>();

    if (cleanNeedle.length >= 3) {
      const exactSnap = await getDoc(doc(db, 'mail_handles', cleanNeedle));
      if (exactSnap.exists()) {
        const rec = exactSnap.data() as MailHandleRecord;
        if (rec.active && rec.ownerUid !== currentUid) {
          if (!allowedFriendUids || allowedFriendUids.has(rec.ownerUid)) {
            results.push(rec);
            seen.add(rec.handle);
          }
        }
      }
    }

    const listSnap = await getDocs(
      query(collection(db, 'mail_handles'), where('active', '==', true), limit(80))
    );
    for (const d of listSnap.docs) {
      const rec = d.data() as MailHandleRecord;
      if (seen.has(rec.handle) || rec.ownerUid === currentUid) continue;
      if (allowedFriendUids && !allowedFriendUids.has(rec.ownerUid)) continue;
      if (
        !rawLower ||
        rec.handle.includes(cleanNeedle || rawLower) ||
        rec.address.includes(rawLower) ||
        rec.ownerName.toLowerCase().includes(rawLower)
      ) {
        results.push(rec);
        seen.add(rec.handle);
      }
    }

    return results.slice(0, 20);
  } catch (err) {
    console.warn('Mail handle search error:', err);
    return [];
  }
}

export async function sendAnomahMail(params: {
  sender: UserProfile;
  fromHandle: string;
  toHandleOrAddress: string;
  subject: string;
  body: string;
  category: MailCategory;
  template?: CustomMailTemplate | null;
  attachmentUrl?: string;
  attachmentName?: string;
  features: PlatformFeatureConfig;
  friendships?: Friendship[];
  language?: 'en' | 'bn';
}): Promise<string> {
  const {
    sender,
    fromHandle,
    toHandleOrAddress,
    subject,
    body,
    category,
    template,
    attachmentUrl,
    attachmentName,
    features,
    friendships = [],
    language = 'en',
  } = params;

  if (!auth.currentUser || auth.currentUser.uid !== sender.userId) {
    throw new Error('Authentication required.');
  }
  if (!features.enableMailSystem || !features.allowUserToUserMail) {
    throw new Error(
      language === 'bn'
        ? 'Anomah Mail সার্ভিসটি বর্তমানে অ্যাডমিন কর্তৃক বন্ধ রয়েছে।'
        : 'Anomah Mail is currently disabled by the administrator.'
    );
  }

  const cleanFrom = normalizeMailHandle(fromHandle);
  const ownsFrom =
    sender.primaryMailHandle === cleanFrom ||
    (sender.mailAliases || []).some((a) => a.handle === cleanFrom && a.active);
  if (!cleanFrom || !ownsFrom) {
    throw new Error(
      language === 'bn'
        ? 'আপনার একটি সক্রিয় @anomah.me প্রেরক এড্রেস নির্বাচন করুন।'
        : 'Please select one of your active @anomah.me addresses.'
    );
  }

  const cleanTo = normalizeMailHandle(toHandleOrAddress);
  if (cleanTo.length < 3) {
    throw new Error(
      language === 'bn'
        ? 'সঠিক প্রাপক @anomah.me এড্রেস লিখুন।'
        : 'Please enter a valid recipient @anomah.me address.'
    );
  }

  const cleanSubject = subject.trim().slice(0, 180);
  const cleanBody = body.trim().slice(0, features.maxMailBodyLength);
  if (cleanSubject.length < 1) {
    throw new Error(language === 'bn' ? 'মেইলের সাবজেক্ট লিখুন।' : 'Please write a mail subject.');
  }
  if (cleanBody.length < 1) {
    throw new Error(language === 'bn' ? 'মেইলের বার্তা লিখুন।' : 'Please write your mail message.');
  }

  const targetSnap = await getDoc(doc(db, 'mail_handles', cleanTo));
  if (!targetSnap.exists()) {
    throw new Error(
      language === 'bn'
        ? `"${formatMailAddress(cleanTo)}" এড্রেসটি পাওয়া যায়নি।`
        : `Address "${formatMailAddress(cleanTo)}" was not found.`
    );
  }
  const targetHandle = targetSnap.data() as MailHandleRecord;
  if (!targetHandle.active) {
    throw new Error(
      language === 'bn'
        ? 'প্রাপকের এই মেইল এড্রেসটি বর্তমানে নিষ্ক্রিয় (Paused) রয়েছে।'
        : 'This recipient address is currently paused or inactive.'
    );
  }
  if (targetHandle.ownerUid === sender.userId) {
    throw new Error(
      language === 'bn'
        ? 'নিজের এড্রেসে নিজে মেইল পাঠানো যাবে না।'
        : 'You cannot send mail to your own account.'
    );
  }

  if (!features.allowMailFromNonFriends) {
    const isAcceptedFriend = friendships.some(
      (f) => f.status === 'accepted' && f.userIds.includes(targetHandle.ownerUid)
    );
    if (!isAcceptedFriend) {
      throw new Error(
        language === 'bn'
          ? 'বর্তমান নীতি অনুযায়ী শুধুমাত্র গ্রহণকৃত ফ্রেন্ডদের কাছেই মেইল পাঠানো যাবে।'
          : 'Current policy allows sending mail only to accepted friends.'
      );
    }
  }

  if (features.dailyMailSendLimit > 0) {
    const sentSnap = await getDocs(
      query(collection(db, 'mails'), where('senderUid', '==', sender.userId), limit(200))
    );
    const dayAgo = Date.now() - 24 * 60 * 60 * 1000;
    const todaySent = sentSnap.docs.filter(
      (d) => safeTimeMs((d.data() as AnomahMail).createdAt) >= dayAgo
    ).length;
    if (todaySent >= features.dailyMailSendLimit) {
      throw new Error(
        language === 'bn'
          ? `দৈনিক সর্বোচ্চ ${features.dailyMailSendLimit}টি মেইল পাঠানোর সীমা পূর্ণ হয়েছে।`
          : `Daily mail limit (${features.dailyMailSendLimit}) reached.`
      );
    }
  }

  const safeAttachment =
    features.allowMailAttachments && attachmentUrl ? sanitizeSafeMediaUrl(attachmentUrl) : '';

  const nowIso = new Date().toISOString();
  const mailId = `mail_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  const mailDoc: AnomahMail = {
    id: mailId,
    senderUid: sender.userId,
    senderName: (sender.displayName || 'User').slice(0, 100),
    senderPhoto: (sender.photoURL || '').slice(0, 25000),
    senderHandle: cleanFrom,
    senderAddress: formatMailAddress(cleanFrom),
    recipientUid: targetHandle.ownerUid,
    recipientName: (targetHandle.ownerName || 'Recipient').slice(0, 100),
    recipientPhoto: (targetHandle.ownerPhoto || '').slice(0, 25000),
    recipientHandle: targetHandle.handle,
    recipientAddress: targetHandle.address,
    participantIds: [sender.userId, targetHandle.ownerUid],
    subject: cleanSubject,
    body: cleanBody,
    category,
    ...(template
      ? {
          templateId: template.id,
          templateSnapshot: {
            name: template.name.slice(0, 60),
            headerBg: template.headerBg,
            headerTextColor: template.headerTextColor,
            cardBg: template.cardBg,
            accentColor: template.accentColor,
            ...(template.badgeText ? { badgeText: template.badgeText.slice(0, 40) } : {}),
            ...(template.headerTitle ? { headerTitle: template.headerTitle.slice(0, 100) } : {}),
            ...(template.footerNote ? { footerNote: template.footerNote.slice(0, 220) } : {}),
          },
        }
      : {}),
    ...(safeAttachment ? { attachmentUrl: safeAttachment } : {}),
    ...(safeAttachment && attachmentName ? { attachmentName: attachmentName.slice(0, 120) } : {}),
    readByRecipient: false,
    starredBy: [],
    trashedBy: [],
    deletedBy: [],
    replyCount: 0,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  try {
    await setDoc(doc(db, 'mails', mailId), mailDoc);
    return mailId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `mails/${mailId}`);
    throw err;
  }
}

export function subscribeToUserMails(
  uid: string,
  trashPurgeDays: number,
  callback: (mails: AnomahMail[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'mails'),
    where('participantIds', 'array-contains', uid),
    limit(250)
  );
  return onSnapshot(
    q,
    (snap) => {
      const purgeMs = Math.max(1, trashPurgeDays) * 24 * 60 * 60 * 1000;
      const nowMs = Date.now();
      const items = snap.docs
        .map((d) => d.data() as AnomahMail)
        .filter((m) => {
          if ((m.deletedBy || []).includes(uid)) return false;
          if ((m.trashedBy || []).includes(uid)) {
            const age = nowMs - safeTimeMs(m.updatedAt || m.createdAt);
            if (age > purgeMs) return false;
          }
          return true;
        });
      items.sort(
        (a, b) =>
          safeTimeMs(b.lastReplyAt || b.createdAt) - safeTimeMs(a.lastReplyAt || a.createdAt)
      );
      callback(items);
    },
    (err) => {
      console.warn('User mail subscription notice:', err);
      callback([]);
    }
  );
}

export function subscribeToMailReplies(
  mailId: string,
  callback: (replies: MailReply[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'mails', mailId, 'replies'),
    orderBy('createdAt', 'asc'),
    limit(150)
  );
  return onSnapshot(
    q,
    (snap) => {
      callback(snap.docs.map((d) => d.data() as MailReply));
    },
    (err) => {
      console.warn('Mail replies subscription notice:', err);
      callback([]);
    }
  );
}

export async function sendMailReply(params: {
  mail: AnomahMail;
  sender: UserProfile;
  fromHandle?: string;
  body: string;
  attachmentUrl?: string;
  attachmentName?: string;
  features: PlatformFeatureConfig;
}): Promise<void> {
  const { mail, sender, fromHandle, body, attachmentUrl, attachmentName, features } = params;
  if (!auth.currentUser || auth.currentUser.uid !== sender.userId) {
    throw new Error('Authentication required.');
  }
  const cleanBody = body.trim().slice(0, features.maxMailBodyLength);
  if (!cleanBody) throw new Error('Reply message cannot be empty.');

  const resolvedHandle =
    normalizeMailHandle(fromHandle) ||
    sender.primaryMailHandle ||
    (sender.userId === mail.senderUid ? mail.senderHandle : mail.recipientHandle);
  const safeAttachment =
    features.allowMailAttachments && attachmentUrl ? sanitizeSafeMediaUrl(attachmentUrl) : '';

  const nowIso = new Date().toISOString();
  const replyId = `rep_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const replyDoc: MailReply = {
    id: replyId,
    mailId: mail.id,
    senderUid: sender.userId,
    senderName: (sender.displayName || 'User').slice(0, 100),
    senderPhoto: (sender.photoURL || '').slice(0, 25000),
    senderAddress: formatMailAddress(resolvedHandle),
    body: cleanBody,
    ...(safeAttachment ? { attachmentUrl: safeAttachment } : {}),
    ...(safeAttachment && attachmentName ? { attachmentName: attachmentName.slice(0, 120) } : {}),
    createdAt: nowIso,
  };

  try {
    await setDoc(doc(db, 'mails', mail.id, 'replies', replyId), replyDoc);
    await updateDoc(doc(db, 'mails', mail.id), {
      replyCount: (mail.replyCount || 0) + 1,
      lastReplyAt: nowIso,
      updatedAt: nowIso,
      ...(sender.userId === mail.senderUid ? { readByRecipient: false } : {}),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `mails/${mail.id}/replies/${replyId}`);
    throw err;
  }
}

export async function markMailRead(mailId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'mails', mailId), {
      readByRecipient: true,
      readAt: new Date().toISOString(),
    });
  } catch (err) {
    console.warn('Mark mail read warning:', err);
  }
}

export async function markMailUnread(mailId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'mails', mailId), {
      readByRecipient: false,
      readAt: null,
    });
  } catch (err) {
    console.warn('Mark mail unread warning:', err);
  }
}

export async function toggleMailStar(mailId: string, uid: string, starred: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'mails', mailId), {
      starredBy: starred ? arrayUnion(uid) : arrayRemove(uid),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `mails/${mailId}`);
    throw err;
  }
}

export async function moveMailToTrash(mailId: string, uid: string, inTrash: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'mails', mailId), {
      trashedBy: inTrash ? arrayUnion(uid) : arrayRemove(uid),
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `mails/${mailId}`);
    throw err;
  }
}

export async function deleteMailForeverForUser(mailId: string, uid: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'mails', mailId), {
      deletedBy: arrayUnion(uid),
      trashedBy: arrayRemove(uid),
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `mails/${mailId}`);
    throw err;
  }
}

export async function revokeMailHandleByAdmin(
  targetUser: UserProfile,
  handleToRevoke: string,
  adminEmail: string
): Promise<void> {
  const cur = auth.currentUser;
  if (!cur || !cur.emailVerified || cur.email?.trim().toLowerCase() !== SUPER_ADMIN_EMAIL) {
    throw new Error('Verified Super Admin authentication required.');
  }
  const clean = normalizeMailHandle(handleToRevoke);
  const isPrimary = targetUser.primaryMailHandle === clean;
  const nextAliases = (targetUser.mailAliases || []).filter((a) => a.handle !== clean);
  try {
    await deleteDoc(doc(db, 'mail_handles', clean));
    await updateDoc(doc(db, 'users', targetUser.userId), {
      ...(isPrimary ? { primaryMailHandle: '' } : {}),
      mailAliases: nextAliases,
    });
    await logAdminAction(
      'revoke_mail_handle',
      `Revoked @anomah.me handle "${clean}@${ANOMAH_MAIL_DOMAIN}" from ${targetUser.displayName}`,
      adminEmail,
      targetUser.userId,
      targetUser.displayName
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `mail_handles/${clean}`);
    throw err;
  }
}
