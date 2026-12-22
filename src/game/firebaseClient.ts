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
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  serverTimestamp,
  setDoc,
  updateDoc,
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
  savedAt: string;
}

export interface CloudAccountSummary {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string | null;
}

const VALID_ZONES = new Set<SyncZoneId>(['cantina', 'spaceport', 'jundland', 'mos_espa', 'casino']);
const CALLSIGN_REGEX = /^[a-zA-Z0-9 _'-]+$/;

let appInstance: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;
let connectionTested = false;

function ensureFirebase(): { app: FirebaseApp; auth: Auth; db: Firestore } {
  if (!appInstance) {
    appInstance = initializeApp(firebaseConfig);
    dbInstance = getFirestore(appInstance, firebaseConfig.firestoreDatabaseId);
    authInstance = getAuth(appInstance);
  }
  return { app: appInstance, auth: authInstance!, db: dbInstance! };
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

export async function signInWithGoogleAccount(): Promise<User> {
  const { auth } = ensureFirebase();
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const cred = await signInWithPopup(auth, provider);
  return cred.user;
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
    clientSavedAt: String(raw.savedAt || new Date().toLocaleTimeString()).slice(0, 40),
  };
}

export async function syncPrivateAccountRecord(user: User): Promise<void> {
  const { db } = ensureFirebase();
  const path = `users/${user.uid}/private/account`;
  const ref = doc(db, 'users', user.uid, 'private', 'account');
  try {
    const snap = await getDoc(ref);
    const payload = {
      ownerId: user.uid,
      email: String(user.email || '').slice(0, 256),
      displayName: String(user.displayName || 'Spacer').slice(0, 80),
    };
    if (!snap.exists()) {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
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
  try {
    let exists = profileExists;
    if (exists === undefined) {
      const snap = await getDoc(ref);
      exists = snap.exists();
    }
    if (!exists) {
      await setDoc(ref, {
        ...sanitized,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return true;
    }
    const { ownerId: _ignoredOwner, ...updatable } = sanitized;
    await updateDoc(ref, {
      ...updatable,
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch (error) {
    handleFirestoreError(error, existsFallbackOp(profileExists), path);
  }
}

function existsFallbackOp(exists?: boolean): OperationType {
  return exists === false ? OperationType.CREATE : OperationType.UPDATE;
}
