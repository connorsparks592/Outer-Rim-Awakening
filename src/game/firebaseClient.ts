import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  initializeFirestore,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { DEFAULT_CLASS_ID, isValidClassId, type ClassId } from './classes';
import { sanitizeCompanionDroid, type CompanionDroidConfig } from './droids';
import { sanitizeDisplayName, type SyncZoneId } from './multiplayerProtocol';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export interface CloudSavePayload {
  zone: SyncZoneId;
  playerPos: [number, number, number];
  playerYaw: number;
  classId: ClassId;
  playerName: string;
  hp: number;
  maxHp: number;
  energy: number;
  maxEnergy: number;
  energyRegenBonus: number;
  credits: number;
  questStage: number;
  droidQuestStage: number;
  companionDroid: CompanionDroidConfig | null;
  discoveredMosEspa: boolean;
  discoveredDistricts: string[];
  dayTime: number;
  inventory: { id: string; qty: number }[];
  defeatedEnemies: string[];
  lootedCrates: string[];
  factionStanding?: { guild: number; syndicate: number; spacers: number; contractsCompleted?: number };
  carkoonBountyStage?: number;
  savedAt: string;
}

export interface TimeTrialLeaderboardEntry {
  ownerId: string;
  callsign: string;
  vehicleKind: 'landspeeder' | 'swoop';
  timeMs: number;
  jawaTuned: boolean;
}

export interface CloudAccountSummary {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string | null;
}

const VALID_ZONES = new Set<SyncZoneId>(['cantina', 'spaceport', 'jundland', 'mos_espa', 'casino', 'jabbas_palace']);
const CALLSIGN_REGEX = /^[a-zA-Z0-9 _'-]+$/;

let appInstance: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;
let connectionTested = false;

function ensureFirebase(): { app: FirebaseApp; auth: Auth; db: Firestore } {
  if (!appInstance) {
    appInstance = initializeApp(firebaseConfig);
    dbInstance = initializeFirestore(
      appInstance,
      { experimentalAutoDetectLongPolling: true },
      firebaseConfig.firestoreDatabaseId
    );
    authInstance = getAuth(appInstance);
  }
  return { app: appInstance, auth: authInstance!, db: dbInstance! };
}

export function isCapacitorNativeApp(): boolean {
  if (typeof window === 'undefined') return false;
  const win = window as unknown as {
    Capacitor?: { isNativePlatform?: () => boolean; getPlatform?: () => string };
  };
  if (typeof win.Capacitor?.isNativePlatform === 'function' && win.Capacitor.isNativePlatform()) {
    return true;
  }
  const proto = window.location.protocol;
  if (proto === 'capacitor:' || proto === 'file:') {
    return true;
  }
  return false;
}

export function isEmbeddedWebView(): boolean {
  if (typeof navigator === 'undefined') return false;
  if (isCapacitorNativeApp()) return true;
  const ua = navigator.userAgent || '';
  return /; wv\)/i.test(ua);
}

export function formatFirebaseAuthError(error: unknown): string {
  const errObj = error as { code?: unknown; message?: unknown } | null;
  const code = typeof errObj?.code === 'string' ? errObj.code : '';
  const rawMessage =
    error instanceof Error
      ? error.message
      : typeof errObj?.message === 'string'
      ? errObj.message
      : String(error || 'Sign-in failed.');
  const host = typeof window !== 'undefined' ? window.location.hostname || window.location.origin : '';

  if (code === 'auth/unauthorized-domain') {
    return `Domain "${host}" is not authorized for Google Sign-In. Add it in Firebase Console → Authentication → Settings → Authorized domains.`;
  }
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Google sign-in was cancelled.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Sign-in popup was blocked by the browser. Allow popups or try again.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Network error contacting Google Sign-In. Check your connection and try again.';
  }
  if (
    code === 'auth/operation-not-supported-in-this-environment' ||
    code === 'auth/web-storage-unsupported' ||
    rawMessage.toLowerCase().includes('disallowed_useragent')
  ) {
    return 'Google blocks web sign-in inside embedded Android WebViews. Open the web version in Chrome/Safari to sign in.';
  }
  if (rawMessage.includes('Google blocks web sign-in')) {
    return rawMessage;
  }
  return code ? `${rawMessage} (${code})` : rawMessage;
}

export function getFirebaseAuth(): Auth {
  return ensureFirebase().auth;
}

export function getFirebaseDb(): Firestore {
  return ensureFirebase().db;
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const currentAuth = authInstance;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: currentAuth?.currentUser?.uid,
      email: currentAuth?.currentUser?.email,
      emailVerified: currentAuth?.currentUser?.emailVerified,
      isAnonymous: currentAuth?.currentUser?.isAnonymous,
      tenantId: currentAuth?.currentUser?.tenantId,
      providerInfo:
        currentAuth?.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testFirestoreConnection(): Promise<void> {
  if (connectionTested) return;
  connectionTested = true;
  const { db } = ensureFirebase();
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

export function subscribeAuthState(
  onChange: (user: User | null) => void
): () => void {
  const { auth } = ensureFirebase();
  void testFirestoreConnection();
  return onAuthStateChanged(auth, onChange);
}

export async function consumeRedirectAuthResult(): Promise<{
  user: User | null;
  error: string | null;
}> {
  return { user: null, error: null };
}

export async function signInWithGoogleAccount(): Promise<User | null> {
  if (isEmbeddedWebView()) {
    throw new Error(
      'Google blocks web sign-in inside the Android APK WebView (403 disallowed_useragent). Open the web build in Chrome to sign in, or configure native Google Sign-In for Android.'
    );
  }
  const { auth } = ensureFirebase();
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    const cred = await signInWithPopup(auth, provider);
    return cred.user;
  } catch (error) {
    throw new Error(formatFirebaseAuthError(error));
  }
}

export async function signOutCloudAccount(): Promise<void> {
  const { auth } = ensureFirebase();
  await signOut(auth);
}

function sanitizeCallsignForRules(raw: unknown): string {
  const base = sanitizeDisplayName(raw);
  const filtered = base.replace(/[^a-zA-Z0-9 _'-]/g, '').trim().slice(0, 16);
  if (filtered.length >= 1 && CALLSIGN_REGEX.test(filtered)) {
    return filtered;
  }
  return 'Spacer';
}

function clampNum(val: unknown, fallback: number, min: number, max: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, val));
}

function sanitizeSaveForCloud(raw: CloudSavePayload, uid: string) {
  const safeZone: SyncZoneId = VALID_ZONES.has(raw.zone) ? raw.zone : 'cantina';
  const safeClass: ClassId = isValidClassId(raw.classId) ? raw.classId : DEFAULT_CLASS_ID;
  const posX = clampNum(raw.playerPos?.[0], 0, -2500, 2500);
  const posY = clampNum(raw.playerPos?.[1], 0, -200, 500);
  const posZ = clampNum(raw.playerPos?.[2], 0, -2500, 2500);
  const yaw = clampNum(raw.playerYaw, 0, -100, 100);
  const maxHp = Math.round(clampNum(raw.maxHp, 100, 50, 500));
  const hp = Math.round(clampNum(raw.hp, maxHp, 0, maxHp));
  const maxEnergy = Math.round(clampNum(raw.maxEnergy, 100, 50, 500));
  const energy = Math.round(clampNum(raw.energy, maxEnergy, 0, maxEnergy));
  const energyRegenBonus = clampNum(raw.energyRegenBonus, 0, 0, 50);
  const credits = Math.round(clampNum(raw.credits, 80, 0, 100000000));
  const questStage = Math.round(clampNum(raw.questStage, 0, 0, 10));
  const droidQuestStage = Math.round(clampNum(raw.droidQuestStage, 0, 0, 10));
  const dayTime = clampNum(raw.dayTime, 0.35, 0, 1);

  const safeDistricts = Array.isArray(raw.discoveredDistricts)
    ? raw.discoveredDistricts
        .filter((d): d is string => typeof d === 'string' && d.length > 0 && d.length <= 48)
        .slice(0, 24)
    : ['cantina_courtyard'];

  const safeInventory = Array.isArray(raw.inventory)
    ? raw.inventory
        .filter((item) => item && typeof item.id === 'string' && item.id.length > 0)
        .slice(0, 64)
        .map((item) => ({
          id: String(item.id).slice(0, 48),
          qty: Math.max(1, Math.min(999, Math.round(Number(item.qty) || 1))),
        }))
    : [];

  const safeEnemies = Array.isArray(raw.defeatedEnemies)
    ? raw.defeatedEnemies
        .filter((id): id is string => typeof id === 'string' && id.length > 0 && id.length <= 48)
        .slice(0, 64)
    : [];

  const safeCrates = Array.isArray(raw.lootedCrates)
    ? raw.lootedCrates
        .filter((id): id is string => typeof id === 'string' && id.length > 0 && id.length <= 48)
        .slice(0, 64)
    : [];

  const factionStanding = {
    guild: Math.round(clampNum(raw.factionStanding?.guild, 0, -10000, 100000)),
    syndicate: Math.round(clampNum(raw.factionStanding?.syndicate, 0, -10000, 100000)),
    spacers: Math.round(clampNum(raw.factionStanding?.spacers, 0, -10000, 100000)),
    contractsCompleted: Math.round(clampNum(raw.factionStanding?.contractsCompleted, 0, 0, 100000)),
  };

  return {
    ownerId: uid,
    callsign: sanitizeCallsignForRules(raw.playerName),
    classId: safeClass,
    zone: safeZone,
    playerPos: [posX, posY, posZ] as [number, number, number],
    playerYaw: yaw,
    hp,
    maxHp,
    energy,
    maxEnergy,
    energyRegenBonus,
    credits,
    questStage,
    droidQuestStage,
    companionDroid: sanitizeCompanionDroid(raw.companionDroid) ?? null,
    discoveredMosEspa: Boolean(raw.discoveredMosEspa),
    discoveredDistricts: safeDistricts,
    dayTime,
    inventory: safeInventory,
    defeatedEnemies: safeEnemies,
    lootedCrates: safeCrates,
    factionStanding,
    carkoonBountyStage: Math.round(clampNum(raw.carkoonBountyStage, 0, 0, 5)),
    clientSavedAt: String(raw.savedAt || new Date().toLocaleTimeString()).slice(0, 40),
  };
}

export async function syncPrivateAccountRecord(user: User): Promise<void> {
  const { db } = ensureFirebase();
  const path = `users/${user.uid}/private/account`;
  const ref = doc(db, 'users', user.uid, 'private', 'account');
  const payload = {
    ownerId: user.uid,
    email: String(user.email || '').slice(0, 256),
    displayName: String(user.displayName || 'Spacer').slice(0, 80),
  };
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      try {
        await setDoc(ref, {
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (createErr) {
        const code = (createErr as { code?: unknown } | null)?.code;
        if (code === 'permission-denied' || code === 'already-exists') {
          await updateDoc(ref, {
            email: payload.email,
            displayName: payload.displayName,
            updatedAt: serverTimestamp(),
          });
        } else {
          throw createErr;
        }
      }
    } else {
      await updateDoc(ref, {
        email: payload.email,
        displayName: payload.displayName,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadCloudCharacterProfile(
  uid: string
): Promise<CloudSavePayload | null> {
  const { db } = ensureFirebase();
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      zone: VALID_ZONES.has(d.zone) ? d.zone : 'cantina',
      playerPos:
        Array.isArray(d.playerPos) && d.playerPos.length === 3
          ? [Number(d.playerPos[0]) || 0, Number(d.playerPos[1]) || 0, Number(d.playerPos[2]) || 0]
          : [0, 0, 5.5],
      playerYaw: Number(d.playerYaw) || 0,
      classId: isValidClassId(d.classId) ? d.classId : DEFAULT_CLASS_ID,
      playerName: sanitizeDisplayName(d.callsign),
      hp: Number(d.hp) || 100,
      maxHp: Number(d.maxHp) || 100,
      energy: Number(d.energy) || 100,
      maxEnergy: Number(d.maxEnergy) || 100,
      energyRegenBonus: Number(d.energyRegenBonus) || 0,
      credits: Number(d.credits) ?? 80,
      questStage: Number(d.questStage) || 0,
      droidQuestStage: Number(d.droidQuestStage) || 0,
      companionDroid: sanitizeCompanionDroid(d.companionDroid) ?? null,
      discoveredMosEspa: Boolean(d.discoveredMosEspa),
      discoveredDistricts: Array.isArray(d.discoveredDistricts)
        ? d.discoveredDistricts.map(String)
        : ['cantina_courtyard'],
      dayTime: typeof d.dayTime === 'number' ? d.dayTime : 0.35,
      inventory: Array.isArray(d.inventory)
        ? d.inventory.map((i: { id?: unknown; qty?: unknown }) => ({
            id: String(i.id || ''),
            qty: Number(i.qty) || 1,
          }))
        : [],
      defeatedEnemies: Array.isArray(d.defeatedEnemies) ? d.defeatedEnemies.map(String) : [],
      lootedCrates: Array.isArray(d.lootedCrates) ? d.lootedCrates.map(String) : [],
      factionStanding:
        d.factionStanding && typeof d.factionStanding === 'object'
          ? {
              guild: Number(d.factionStanding.guild) || 0,
              syndicate: Number(d.factionStanding.syndicate) || 0,
              spacers: Number(d.factionStanding.spacers) || 0,
              contractsCompleted: Number(d.factionStanding.contractsCompleted) || 0,
            }
          : { guild: 0, syndicate: 0, spacers: 0, contractsCompleted: 0 },
      carkoonBountyStage: typeof d.carkoonBountyStage === 'number' ? d.carkoonBountyStage : 0,
      savedAt: typeof d.clientSavedAt === 'string' ? d.clientSavedAt : 'Cloud Save',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveCloudCharacterProfile(
  uid: string,
  save: CloudSavePayload,
  profileExists?: boolean
): Promise<boolean> {
  const { db } = ensureFirebase();
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  const sanitized = sanitizeSaveForCloud(save, uid);
  const { ownerId: _ignoredOwner, ...updatable } = sanitized;
  let resolvedOp: OperationType = existsFallbackOp(profileExists);
  try {
    // Only trust profileExists === true directly; verify false/undefined against server/cache
    let exists = profileExists === true;
    if (!exists) {
      const snap = await getDoc(ref);
      exists = snap.exists();
    }
    if (!exists) {
      resolvedOp = OperationType.CREATE;
      try {
        await setDoc(ref, {
          ...sanitized,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return true;
      } catch (createErr) {
        // If doc already existed on server (stale offline cache), update without touching immutable createdAt/ownerId
        const code = (createErr as { code?: unknown } | null)?.code;
        if (code === 'permission-denied' || code === 'already-exists') {
          resolvedOp = OperationType.UPDATE;
          await updateDoc(ref, {
            ...updatable,
            updatedAt: serverTimestamp(),
          });
          return true;
        }
        throw createErr;
      }
    }
    resolvedOp = OperationType.UPDATE;
    try {
      await updateDoc(ref, {
        ...updatable,
        updatedAt: serverTimestamp(),
      });
      return true;
    } catch (updErr) {
      const code = (updErr as { code?: unknown } | null)?.code;
      if (code === 'not-found') {
        resolvedOp = OperationType.CREATE;
        await setDoc(ref, {
          ...sanitized,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return true;
      }
      throw updErr;
    }
  } catch (error) {
    handleFirestoreError(error, resolvedOp, path);
  }
}

function existsFallbackOp(exists?: boolean): OperationType {
  return exists === false ? OperationType.CREATE : OperationType.UPDATE;
}

function getTimeTrialCollection(kind: 'landspeeder' | 'swoop'): 'timeTrialLandspeeder' | 'timeTrialSwoop' {
  return kind === 'swoop' ? 'timeTrialSwoop' : 'timeTrialLandspeeder';
}

export async function fetchTimeTrialLeaderboard(
  vehicleKind: 'landspeeder' | 'swoop',
  maxEntries = 15
): Promise<TimeTrialLeaderboardEntry[]> {
  const { db } = ensureFirebase();
  const colName = getTimeTrialCollection(vehicleKind);
  const capped = Math.max(1, Math.min(25, Math.round(maxEntries)));
  try {
    const q = query(
      collection(db, colName),
      where('timeMs', '>=', 15000),
      where('timeMs', '<=', 600000),
      orderBy('timeMs', 'asc'),
      limit(capped)
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        ownerId: String(d.ownerId || docSnap.id),
        callsign: sanitizeCallsignForRules(d.callsign),
        vehicleKind: d.vehicleKind === 'swoop' ? 'swoop' : 'landspeeder',
        timeMs: Math.round(clampNum(d.timeMs, 600000, 15000, 600000)),
        jawaTuned: Boolean(d.jawaTuned),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colName);
  }
}

export async function submitTimeTrialRun(params: {
  uid: string;
  callsign: string;
  vehicleKind: 'landspeeder' | 'swoop';
  timeMs: number;
  jawaTuned: boolean;
}): Promise<{ saved: boolean; isNewBest: boolean; previousBestMs: number | null }> {
  const { auth, db } = ensureFirebase();
  const user = auth.currentUser;
  if (!user || user.uid !== params.uid || !user.emailVerified) {
    return { saved: false, isNewBest: false, previousBestMs: null };
  }
  const safeMs = Math.round(clampNum(params.timeMs, 600000, 15000, 600000));
  const colName = getTimeTrialCollection(params.vehicleKind);
  const path = `${colName}/${params.uid}`;
  const ref = doc(db, colName, params.uid);
  const safeCallsign = sanitizeCallsignForRules(params.callsign);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: params.uid,
        callsign: safeCallsign,
        vehicleKind: params.vehicleKind,
        timeMs: safeMs,
        jawaTuned: Boolean(params.jawaTuned),
        isPublic: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return { saved: true, isNewBest: true, previousBestMs: null };
    }
    const existingMs = Number(snap.data()?.timeMs);
    const prevBest = Number.isFinite(existingMs) ? existingMs : null;
    if (prevBest !== null && safeMs >= prevBest) {
      return { saved: false, isNewBest: false, previousBestMs: prevBest };
    }
    await updateDoc(ref, {
      callsign: safeCallsign,
      timeMs: safeMs,
      jawaTuned: Boolean(params.jawaTuned),
      updatedAt: serverTimestamp(),
    });
    return { saved: true, isNewBest: true, previousBestMs: prevBest };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
