// Capa de datos. Dos implementaciones con la misma interfaz:
//  - FirebaseStore: Firestore con listeners en tiempo real (onSnapshot)
//  - LocalStore: localStorage ("modo demo"), sincroniza entre pestañas
//
// Modelo de datos (pensado para que un importador automático escriba después):
//  matches/{matchId}
//    date: "YYYY-MM-DD"        (fecha local Buenos Aires)
//    time: "HH:MM"             (hora local Buenos Aires, 24 h)
//    startsAt: number          (epoch ms, calculado con offset -03:00)
//    note: string
//    court: string opcional, hasta 20 (N° de cancha). Vacío = sin número.
//    price: int opcional. Precio por jugador de este partido. Si falta, el pago usa Ajustes.
//    capacity: 14
//    source: "manual" | "texto" | "whatsapp"
//    sourceRef: string|null    (id del mensaje de origen, para deduplicar)
//    sourceText: string|null   (texto original del que se importó)
//    createdBy, updatedBy: "Gustavo" | "Martín" | "bot"
//    createdAt, updatedAt: number (epoch ms)
//  players/{playerId}
//    matchId, matchDate ("YYYY-MM-DD", copia para consultar por fecha)
//    name
//    phoneKey (SHA-256 del teléfono canónico; no es el número)
//    hasPhone, phoneOwnerUid, phoneShared
//    El número está en playerContacts/{playerId}, no acá.
//    addedBy: "Gustavo" | "Martín"
//    signedUpWith, signedUpWithName: organizador con quien se anotó (uid + nombre)
//    acceptedBy: string                 (v235: organizador que aceptó la anotación del Autoservicio)
//    goals: int opcional 0..99. Goles de ese jugador en el partido. No cambia matches.score.
//    inGoal: bool opcional. Marcó que fue al arco. No cambia el marcador.
//    inGoalAt: number opcional. Cuándo lo marcó. Ordena a los que ya fueron: el primero arriba.
//    createdAt, updatedAt
//    paid: bool                         (opcional)
//    amount: number|null                (pesos; solo si paid)
//    method: "efectivo"|"transferencia"|null
//    receivedBy: string|null           (quién cobró; null o ausente = "Sin especificar")
//    paidUpdatedBy, paidUpdatedAt
//    waiting: bool                      (true = lista de espera)
//    invitedBy: id del jugador principal que lo trajo. Un invitado no puede ser anfitrión. invitedByName: nombre de ese momento.
//    waitOrder: number|null             (menor = más prioridad; null si es titular)
//    rosterAt: number|null              (cuándo entró a la lista principal)
//    confirmToken: string               (link largo de confirmar.html; se crea al anotar)
//    shortCode: string                  (v235: ya no se crea; los viejos quedan y /c/?k= los sigue abriendo)
//  links/{code}
//    m: matchId, p: playerId, t: confirmToken
//    shortUrl, shortProvider ('spoo'|'dagd'), shortAt   (datos viejos del acortador, retirado en v235; no se escriben más)
//    El código es el id. Se lee sin cuenta, igual que confirmations. No se lista.
//    confirmed: "si"|"no"               (respuesta del jugador)
//    confirmedAt, reminderSentAt: number
//    tentative: bool|null               (lugar reservado, a confirmar; ocupa cupo)
//    tentativeAt: number|null
//  matches.teams (opcional)
//    { bib: [playerId], plain: [playerId] }
//    bib = con pechera, plain = sin pechera. Solo titulares.
//    Se guarda en el mismo partido: quien puede anotar lo edita y el resto lo ve.
//  matches.score (opcional) { bib, plain } enteros 0..999. Marcador del partido,
//    independiente de los goles de cada jugador.
//  matches.cancelled (opcional, bool), cancelledAt, cancelledBy
//  matches.notes (texto libre, hasta 2000). Distinto de note (la nota corta de la tarjeta).
//  matches.playerCount (int). Lo actualiza el cliente solo al anotar o quitar
//    ESE partido. No se reescribe al abrir: ese barrido gastaba las escrituras.
//    La regla de borrado lo exige en 0. Si falta, se toma 0.
//  playerContacts/{playerId}
//    phone, ownerUid, visibleToAll (default false), phoneKey, viewers
//    Lo lee el dueño, o cualquiera que pueda ver el partido si visibleToAll.
//    El admin no es excepción.
//  rosterContacts/{rosterId}
//    phone, ownerUid, visibleToAll (default false), phoneKey
//  roster/{rosterId}
//    name (el teléfono está en rosterContacts)
//    shortName: apodo opcional, hasta 40. En el partido y en Equipos reemplaza al nombre.
//    names: { [uid]: { name, shortName } } (v249) nombre y apodo propios de cada organizador.
//      Sin entrada, valen name/shortName. Ver rosterSeenBy/rosterNamePlan en roster.js.
//    createdBy, createdAt, updatedAt
//    level: número de 1 a 10, con un decimal (6.8). En pantalla va con coma.
//    positions: ["Arquero"|"Defensa"|"Mediocampo"|"Ataque"]
//    notes: [{ id, matchId, matchDate, matchTime, text, createdAt, updatedAt }]
//    Misma persona = mismo phone. La colección es nueva: las reglas publicadas
//    la niegan hasta que se republican.
//  organizers/{slug}
//    name, createdAt
//    Id determinístico (gustavo, martin, lucia). Si la colección está vacía se
//    siembran los de config.js. Las reglas publicadas la niegan hasta republicar;
//    mientras tanto el selector sigue mostrando Gustavo y Martín.
//  expenses/{expenseId} (v268)
//    date YYYY-MM-DD, amount (>0), description (1..200), uid del organizador,
//    createdAt, updatedAt. Cada organizador lee y escribe solo los suyos.
//
//  El pago y la espera viven en el mismo documento del jugador. Las reglas
//  publicadas (validPlayer) permiten campos extra, así que receivedBy se puede
//  escribir sin republicar. La colección organizers sí hay que republicarla.
//
// matchId determinístico: "YYYY-MM-DD_HHMM" (si ya existe se agrega un sufijo),
// así un importador puede hacer upsert sin duplicar.
import { ORGANIZERS, firebaseConfig } from '../config.js';
import { blocksProductionFirebase, isTrialPage } from './trial.js';
import { toEpoch, todayISO, addDays, clockTime } from './dates.js';
import { COMP_LISTEN, CONFIRM_LISTEN, PLAYER_LISTEN, USAGE_FLUSH_MS, meterFirestore, quotaDay, recentCutoff, usageFlushDecision, UsageMeter } from './usage.js';
import { chunkList, rosterDatesOf } from './roster-load.js';
import { ROSTER_CACHE_SAVE_DEBOUNCE_MS, applyRosterDelta, clearRosterCache, isIndexedDbAvailable, isRosterCacheFresh, loadRosterCache, rosterDeltaSince, saveRosterCache } from './roster-cache.js';

// v303: ids por consulta de playerContacts (Firestore acepta hasta 30 en un «in»).
const PLAYER_CONTACT_CHUNK = 30;
import { cleanPlayerNote, guestListenPlan, HISTORY_PAGE, playerLinkKey, shareTokenStamps, historyBounds, historyCaption, historyPageMerge, historyWindow, matchAlreadyPlayed, matchQueryPlan, splitNear, playerVisibleBackfill, rosterDeleteReasons, storedLevel } from './profile.js';
import { paymentRecord, receivePendingTransfer, roundARS } from './payments.js';
import { CREDIT_HISTORY_PAGE, creditDocId, creditHistoryEntry, nextCredit, paidAmountToCredit } from './credit.js';
import { MAX_PRICE } from './prices.js';
import { PRICES_DENIED_READ, priceRecord } from './prices.js';
import { nextWaitOrder } from './waiting.js';
import { normalizeFriendLists, friendsOf, addFriends as addFriendsMap, removeFriend as removeFriendMap, removeRosterFromFriends, mergeFriendLists, buildPublishedFriends } from './friends.js';
import { effectiveGuestLimit, freeGuestSlots, guestGroupId, guestLimitFrom, guestPlacement, guestsOfHost, mergeBookNames, GUEST_BRAKE_TEXT, GUEST_LIMIT_TEXT, freeSpotsForGroup, matchCapacityOf, rejectGroupCredits, staleGuestIds, organizerGuestNames, addBookNames, bookId, guestOrganizerOf, foldGuestName, dropNoticeFor, guestSources, guestNickFor, organizerBook, playerBookMeta, playerBookNames, guestBookView, GUEST_BOOK_MAX } from './self-guests.js';
import { spotPatch, countRepairPatch, realWaitCount, waitTailOf, hasWaiting, nextSelfWaitOrder, isWaitingRow } from './self-signup.js';
import { canMarkHold, canSelfCancel, isHoldPending, playerCountRepairTarget, isPendingHold, isSelfPending, occupiesSpot, SELF_MATCH_FULL_TEXT, selfDropEntry, selfDropPenalty, selfJoinDenial, SHARE_TOKEN_LOAD_ERROR, SHARE_TOKEN_LOOKUP_MS, SHARE_TOKEN_WAIT_MS, fetchFirestoreRestDocument, fetchFirestoreRestQuery, fetchShareTokenRest, resolveShareTokenAfterWait, shareTokenFromServerSnap, shareTokenSnapshotState, signupLimitFrom, signupLimitRecord, signupRateDecision, withLookupTimeout } from './self-signup.js';
import { tokenDocId } from './push.js';
import { newShareToken } from './share.js';
import { canResetLink, isLinkKey, linkKeyTargets, newLinkKey, rosterMirror, sameMirror } from './link-reset.js';
import { matchCapacity } from './venues.js';
import { bumpGoals, bumpScore, dropPlayer, nextInGoalAt, scoreRecord, teamsRecord } from './teams.js';
import { confirmationIdentity, confirmationRecord, newConfirmToken, overlayConfirmations, upcomingConfirmSlots } from './reminders.js';
import { isShortCode } from './short.js';
import { ALREADY_IN_MATCH, ALREADY_SIGNED_UP, alreadyInMatch, duplicateText, guestMatchConflict, phoneTakenText, selfAlreadyInMatch, selfSignupPlayerId, inviteBlock, isAutoGuestName, sameDayPromoGuestEditPatches, sameDayPromoGuestNickPatches } from './guests.js';
import { GUARD_COLLECTION, guardKeyFor, guardMoves, newPlayerDocId, permissionDenied, phoneGuardDoc, phoneGuardId } from './phone-guard.js';
import { EVERYONE, accessChangeBlock, accessPatch, canAdd, canView, playerAccess } from './access.js';
import { overlapConflict, overlapError } from './overlap.js';
import { autoDropMatchLabel, freedSpotsAfterAutoDrop, planAutoDropPayment, resolveAutoDropTargets } from './auto-drop.js';
import { duePatches, selfPayShowFrom, selfPayShowRecord } from './self-pay.js';
import { playerTokenRecord } from './player-notify.js';
import { fichaPhonePatch, ownRosterEntry, personKeys, sharePersonKey, rosterBase, rosterLevelPlan, rosterLinkEntry, rosterNameFor, rosterNamePlan, rosterSeenBy } from './roster.js';
import { mergeRosterPlan, overlapMatches } from './merge-roster.js';
import { ROSTER_DENIED_READ, SUSPENDED_TEXT, blockingSuspensions, capitalizeWords, cleanShortName, cleanSuspensionHistory, cleanSuspensionNote, isRosterDenied, legacyNoteOwnerUid, liftedSuspensionEvent, personKey, phoneIdentity, rosterHeldBy, rosterHolderIds, rosterIdForSuspension, rosterNoteDocId, rosterPhoneAction, suspensionDocId, withHolder } from './roster.js';
import { PRIVATE_WA_TEXT, attachPhone, canonicalWa, contactForRoster, phoneKey } from './privacy.js';
import {
  ORGANIZERS_DENIED_READ, ORGANIZERS_DENIED_WRITE, cleanOrganizerName, isOrganizerDenied, organizerSlug, sameOrganizer,
} from './organizers.js';
import { canEditPlayer, canEditRoster, canEditRosterNick, canWritePlayer, editLockedError, playerPatchEditsIdentity } from './edit-lock.js';
import {
  DEFAULT_VENUE_ID, DEFAULT_VENUE_NAME, VENUES_DENIED_READ, cleanCourt, cleanVenueName, isVenueDenied, matchSize, sameVenueName, venueSlug,
} from './venues.js';
import { BACKUP_COLLECTIONS, BACKUP_WRITE_BATCH, COLLECTION_LABELS, RESET_STALLED, TRIAL_WRITE_PARALLEL, backupReadError, backupWriteError, buildBackup, firestoreRestFields, hostsBeforeGuests, parseBackup, plainValue, remapTrialBackup, requireAdmin, reviveValue, trialLinkStages, trialMockToken, trialOpKey, trialPlayerPlan, trialShouldReplace, withDeadline } from './backup.js';
import { canSeeLog, inLogRange, matchEditDetail, moveLogEntries, pagoEntry, partidoEntry, paymentLines, playerLogFields, selfMoveEntry, selfGuestLogEntry, setDefaultLogStaff, LOG_LIMIT, LOG_DAYS, LOG_PAGE, weekRange, rangeMillis } from './log.js';
import { behaviorDeleteLog, behaviorLog, cleanBehaviorEntry } from './behavior.js';
import { statsFetchRange } from './stats-range.js';
import { expenseRecord } from './expenses.js';
import { activeSuspenderUids, matchOrganizerUids, suspendFlagId } from './guest-block.js';
import { saveStep } from './save-step.js';

// v312: Jugadores (roster) arranca después del primer dibujo de Próximos, para no competir con la
// IndexedDB de Firestore en el arranque. En Próximos: ~120 ms después de matchesReady, o a los 1200 ms
// como máximo. Las pantallas que usan Jugadores lo piden al toque con ensureData('roster').
export const ROSTER_START_AFTER_MATCHES_MS = 120;
export const ROSTER_START_FALLBACK_MS = 1200;
// v312: mantenimiento de fichas (notas, reacomodo tras unir, copias de links) fuera del arranque.
export const ROSTER_MAINTENANCE_DELAY_MS = 1500;

function reportBackupProgress(onProgress, done, total) {
  if (typeof onProgress !== 'function') return;
  try { onProgress({ done, total }); } catch { /* la pantalla no frena la carga */ }
}

function backupDocCount(backup) {
  let total = 0;
  const collections = backup?.collections || {};
  for (const name of BACKUP_COLLECTIONS) {
    const docs = collections[name];
    if (docs && typeof docs === 'object') total += Object.keys(docs).length;
  }
  const subs = backup?.subcollections;
  if (subs && typeof subs === 'object') total += Object.keys(subs).length;
  return total;
}

export const DEMO_STORAGE_KEY = 'f7c-demo-db';

const FB_VERSION = '13.0.0';
const FB = `https://www.gstatic.com/firebasejs/${FB_VERSION}`;

let firebaseBundle = null;

function pagePath() {
  try { return typeof location !== 'undefined' ? location.pathname : ''; } catch { return ''; }
}

/** Una sola app de Firebase. La sesión y el store la comparten. */
const BACKFILL_KEY = 'f7c-backfill-ids';

function loadBackfillIds() {
  try {
    if (typeof sessionStorage === 'undefined') return new Set();
    const raw = JSON.parse(sessionStorage.getItem(BACKFILL_KEY) || '[]');
    return new Set(Array.isArray(raw) ? raw.map((id) => String(id || '')).filter(Boolean) : []);
  } catch {
    return new Set();
  }
}

function saveBackfillIds(ids) {
  try {
    if (typeof sessionStorage === 'undefined') return;
    sessionStorage.setItem(BACKFILL_KEY, JSON.stringify([...ids].slice(-200)));
  } catch { /* modo privado */ }
}

/** Caché persistente + long polling si el WebChannel/Listen no pasa. */
export function firestoreInitSettings(fs) {
  return {
    localCache: fs.persistentLocalCache({ tabManager: fs.persistentMultipleTabManager() }),
    experimentalAutoDetectLongPolling: true,
  };
}

export async function initFirebase() {
  if (blocksProductionFirebase(pagePath(), firebaseConfig.projectId)) {
    throw new Error('La versión de prueba no puede usar el Firebase de producción');
  }
  // Las pruebas (unit, e2e, reglas) no leen mis-partidos-prueba ni producción.
  // Solo el emulador. El navegador de /prueba/ no entra por acá.
  const project = String(firebaseConfig.projectId || '');
  const realProject = project === 'mis-partidos-prueba' || project === 'futbol-partidos';
  const testRun = (typeof process !== 'undefined' && process.env && process.env.NODE_TEST_CONTEXT)
    || (typeof globalThis !== 'undefined' && globalThis.__F7C_TEST);
  const emulatorHost = (typeof globalThis !== 'undefined' && globalThis.__F7C_EMULATOR_HOST)
    || (typeof process !== 'undefined' && process.env && process.env.FIRESTORE_EMULATOR_HOST)
    || '';
  if (testRun && realProject && !emulatorHost) {
    throw new Error('Las pruebas no leen Firebase real. Usá el emulador.');
  }
  if (firebaseBundle) return firebaseBundle;
  const [{ initializeApp, getApps, getApp }, fs] = await Promise.all([
    import(`${FB}/firebase-app.js`),
    import(`${FB}/firebase-firestore.js`),
  ]);
  const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
  let db;
  try {
    db = fs.initializeFirestore(app, firestoreInitSettings(fs));
  } catch {
    try {
      // Si AutoDetect no entra, se mantiene la caché persistente.
      db = fs.initializeFirestore(app, { localCache: fs.persistentLocalCache({ tabManager: fs.persistentMultipleTabManager() }) });
    } catch {
      db = fs.getFirestore(app);
    }
  }
  if (testRun && emulatorHost && typeof fs.connectFirestoreEmulator === 'function') {
    const [host, portRaw] = String(emulatorHost).split(':');
    fs.connectFirestoreEmulator(db, host || '127.0.0.1', Number(portRaw || 8181));
  }
  firebaseBundle = { app, db, fs };
  return firebaseBundle;
}

export function isFirebaseConfigured(cfg = firebaseConfig) {
  if (!cfg || !cfg.apiKey || !cfg.projectId || !cfg.appId) return false;
  if (blocksProductionFirebase(pagePath(), cfg.projectId)) return false;
  return !Object.values(cfg).some((v) => typeof v === 'string' && /^TU_|TU_PROYECTO|^$/.test(v));
}

/**
 * Una consulta vieja (toda la colección, sin el filtro de viewers) falla con
 * permission-denied cuando las reglas ya piden ese filtro. Eso se atiende en
 * su propio manejador y no reinicia el resto. Si no hay manejador, se reintenta
 * una sola vez: el token a veces no estaba listo. Un snapshot que sí llega no
 * vuelve el contador a cero, porque si no el reintento no termina nunca.
 */
export function listenDeniedPlan({ code, hasHandler, retrying, deniedRetries }) {
  if (code !== 'permission-denied' && code !== 'permission_denied') return 'fail';
  if (hasHandler) return 'handler';
  if (!retrying && (deniedRetries || 0) < 1) return 'retry';
  return 'fail';
}

export function matchIdFor(date, time, existingIds = new Set()) {
  const base = `${date}_${(time || '0000').replace(':', '')}`;
  if (!existingIds.has(base)) return base;
  for (let i = 2; ; i++) if (!existingIds.has(`${base}-${i}`)) return `${base}-${i}`;
}

/**
 * v307 (Punto 1): busca el primer id libre para fecha+hora verificando contra el servidor.
 * probe(id) devuelve true si el documento existe o tira permission-denied (partido oculto de otro organizador).
 */
export async function resolveFreeMatchId(date, time, existingIds = new Set(), probe = null) {
  const tried = new Set(existingIds || []);
  for (let step = 0; step < 100; step++) {
    const candidate = matchIdFor(date, time, tried);
    tried.add(candidate);
    if (typeof probe !== 'function') return candidate;
    const taken = await probe(candidate);
    if (!taken) return candidate;
  }
  return matchIdFor(date, time, tried);
}

const rid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

function refuseSuspended(suspensions, roster, match, data) {
  const rosterId = rosterIdForSuspension(roster, data);
  if (blockingSuspensions(suspensions, match, rosterId).length) {
    throw Object.assign(new Error(SUSPENDED_TEXT), { code: 'suspended' });
  }
}
/** v296 (CDA-43): ids de los partidos que avisan «Nuevo partido» (visibles, no cancelados, desde hoy). */
export function newMatchPingIds(rows, today) {
  return (rows || [])
    .filter((row) => row?.id && row.playerVisible !== false && row.cancelled !== true && String(row.date || '') >= String(today || ''))
    .map((row) => String(row.id))
    .slice(0, 20);
}
/** v296: titular en otro partido que se pisa en el horario (cualquier organizador). La espera no bloquea. */
function refuseOverlap({ person, match, players, matches, roster, ignorePlayerIds = [] }, self) {
  if (overlapConflict({ person, match, players, matches, roster, ignorePlayerIds })) throw overlapError(self);
}
function refuseSelfDuplicate(mates, person) {
  if (selfAlreadyInMatch(mates, person)) throw Object.assign(new Error(ALREADY_SIGNED_UP), { code: 'already-in-match' });
}
function refuseDuplicate(mates, data, exceptId = '') {
  const name = String(data?.name || '').trim();
  const invitedBy = String(data?.invitedBy || '').trim();
  const candidate = {
    name,
    phone: data?.phone || '',
    phoneKey: data?.phoneKey || '',
    rosterId: data?.rosterId || '',
    hasPhone: data?.hasPhone === true,
    invitedBy,
    guestAuto: data?.guestAuto === true,
  };
  // v266: un invitado contra el partido solo choca por ficha o WhatsApp.
  const hit = invitedBy
    ? guestMatchConflict(mates, candidate, { exceptId })
    : alreadyInMatch(mates, candidate, { roster: false, exceptId });
  if (hit) {
    throw Object.assign(new Error(duplicateText(hit, candidate) || ALREADY_IN_MATCH), { code: 'already-in-match' });
  }
}

/** Nombre y teléfono que quedarían después del cambio, sin contar al mismo jugador. */
function identityAfterEdit(player, data) {
  const phoneIn = data && 'phone' in data;
  return {
    name: data && 'name' in data ? data.name : player?.name,
    phone: phoneIn ? (data.phone || '') : (player?.phone || ''),
    phoneKey: phoneIn ? '' : (player?.phoneKey || ''),
    hasPhone: phoneIn ? !!canonicalWa(data.phone || '') : player?.hasPhone === true,
    rosterId: data && 'rosterId' in data ? data.rosterId : (player?.rosterId || ''),
    invitedBy: data && 'invitedBy' in data ? data.invitedBy : (player?.invitedBy || ''),
    guestAuto: data && 'guestAuto' in data ? data.guestAuto === true : storedGuestAuto(player),
  };
}

function storedGuestAuto(player) {
  if (player?.guestAuto === true) return true;
  if (player?.guestAuto === false) return false;
  return !!player?.invitedBy && isAutoGuestName(player?.name);
}

function refuseGuestHost(mates, data, current) {
  if (!data || !('invitedBy' in data)) return;
  const next = String(data.invitedBy || '').trim();
  const prev = String(current?.invitedBy || '').trim();
  if (!next || next === prev) return;
  const message = inviteBlock(mates, next);
  if (message) throw Object.assign(new Error(message), { code: 'guest-cannot-invite' });
}

function guestFields(data) {
  const invitedBy = String(data?.invitedBy || '').trim();
  if (!invitedBy) return {};
  const invitedByName = String(data?.invitedByName || '').trim().replace(/\s+/g, ' ').slice(0, 60);
  const base = invitedByName ? { invitedBy, invitedByName } : { invitedBy };
  if (data?.guestAuto === true) base.guestAuto = true;
  else if (data?.guestAuto === false) base.guestAuto = false;
  return base;
}

/** Con quién se anotó. Si el alta no lo manda, queda el organizador logueado. */
function linkStamp(organizer, person) {
  const uid = String(organizer?.uid || '').trim();
  const name = String(organizer?.name || '').trim().replace(/\s+/g, ' ').slice(0, 40);
  if (!uid || !name) return null;
  return { uid, name, token: String(organizer.token || '') };
}

function signupWith(data, actor) {
  const has = !!data && ('signedUpWith' in data || 'signedUpWithName' in data);
  const uid = String((has ? data.signedUpWith : actor?.uid) || '').trim().slice(0, 128);
  const name = String((has ? data.signedUpWithName : actor?.name) || '').trim().replace(/\s+/g, ' ').slice(0, 40);
  if (!uid || !name) return {};
  return { signedUpWith: uid, signedUpWithName: name };
}

function applySignupPatch(rest) {
  if (!rest || (!('signedUpWith' in rest) && !('signedUpWithName' in rest))) return;
  const next = signupWith(rest, null);
  delete rest.signedUpWith;
  delete rest.signedUpWithName;
  Object.assign(rest, next);
}

function cleanPersonName(value) {
  return capitalizeWords(String(value || '').trim().replace(/\s+/g, ' '));
}

/**
 * v306: al unir una ficha con otra que ya tiene ese WhatsApp, un nombre automático de invitado
 * («Invitado 1 (…)») no pisa el nombre ni el apodo reales de la ficha que queda.
 * Devuelve los datos a usar para la ficha que queda y el nombre para los anotados que se mudan.
 */
function keptMergeData(dup, data, actor) {
  const typed = cleanPersonName(data?.name ?? '');
  if (!dup || !typed || !isAutoGuestName(typed)) return { data, name: typed, kept: false };
  const seen = rosterSeenBy(dup, actor) || dup;
  const name = cleanPersonName(seen.name || dup.name || '');
  if (!name || isAutoGuestName(name)) return { data, name: typed, kept: false };
  const next = { ...(data || {}), name };
  if ('shortName' in next) next.shortName = cleanShortName(seen.shortName || '');
  return { data: next, name, kept: true };
}

/** v306: el anotado que pasa del nombre automático de invitado al nombre agendado deja de ser invitado automático. */
function guestAutoOffPatch(player, name) {
  if (!name || isAutoGuestName(name)) return {};
  if (player?.invitedBy || player?.guestAuto === true || isAutoGuestName(player?.name)) return { guestAuto: false };
  return {};
}

function rosterPlayers(db) {
  const contacts = db.contacts?.players || {};
  return Object.entries(db.players || {}).map(([id, row]) => ({
    id,
    ...row,
    phone: row.phone || contacts[id]?.phone || '',
  }));
}

function dbPlayers(db) {
  return Object.entries(db.players || {}).map(([id, row]) => ({ id, ...row }));
}

function dbMatches(db) {
  return Object.entries(db.matches || {}).map(([id, row]) => ({ id, ...row }));
}

/** Chequea el renombre del invitado en los otros partidos antes de escribir. */
function assertPromoGuestEdits(players, sync, actor) {
  for (const item of sync) {
    const other = players.find((row) => row.id === item.id);
    if (!other) continue;
    if (playerPatchEditsIdentity(item.patch, other) && !canEditPlayer(other, actor)) throw editLockedError();
    if (!playerPatchEditsIdentity(item.patch, other)) continue;
    const mates = players.filter((row) => row.matchId === other.matchId);
    refuseDuplicate(mates, identityAfterEdit(other, item.patch), other.id);
  }
}

/**
 * Al cambiar el nombre en Jugadores, los jugadores del partido con ese
 * rosterId pasan a llamarse igual. Un solo lote, después de chequear
 * duplicados. Si quien está logueado no creó a ese jugador, no lo toca.
 */
function rosterNamePatches(players, rosterId, newName, actor) {
  const id = String(rosterId || '').trim();
  const name = cleanPersonName(newName);
  if (!id || !name) return [];
  const rows = (players || []).filter((row) => row?.id);
  const byId = new Map(rows.map((row) => [row.id, row]));
  const patches = [];
  for (const player of rows) {
    if (String(player.rosterId || '') !== id) continue;
    if (cleanPersonName(player.name) === name) continue;
    if (!canEditPlayer(player, actor)) continue;
    const invitedBy = String(player.invitedBy || '').trim();
    const host = invitedBy ? byId.get(invitedBy) : null;
    const hostName = cleanPersonName(host?.name || player.invitedByName || '');
    const patch = { name };
    if (invitedBy || player.guestAuto === true || isAutoGuestName(player.name)) patch.guestAuto = false;
    if (invitedBy) {
      patch.invitedBy = invitedBy;
      if (hostName) patch.invitedByName = hostName;
    }
    const mates = rows.filter((row) => row.matchId === player.matchId);
    refuseDuplicate(mates, identityAfterEdit(player, patch), player.id);
    patches.push({ id: player.id, patch });
  }
  return patches;
}

function applyRosterNamePatches(db, patches, now) {
  for (const item of patches) {
    const player = db.players[item.id];
    if (!player) continue;
    Object.assign(player, item.patch, { updatedAt: now });
  }
}

function mergePlayerPatches(...groups) {
  const byId = new Map();
  for (const item of groups.flat()) {
    const prev = byId.get(item.id);
    byId.set(item.id, { id: item.id, patch: { ...(prev?.patch || {}), ...item.patch } });
  }
  return [...byId.values()];
}

/** Copia el apodo a los jugadores con ese rosterId en los que este organizador puede escribir (anotar o admin). */
function rosterShortPatches(players, rosterId, shortName, actor) {
  const id = String(rosterId || '').trim();
  if (!id) return [];
  const short = cleanShortName(shortName);
  const patches = [];
  for (const player of players || []) {
    if (!player?.id || String(player.rosterId || '') !== id) continue;
    if (!canWritePlayer(player, actor)) continue;
    if (cleanShortName(player.shortName) === short) continue;
    patches.push({ id: player.id, patch: { shortName: short } });
  }
  return patches;
}

/** v249: con nombre propio (ficha compartida), el apodo solo va a los partidos que anotó él. */
function planShortPatches(players, rosterId, shortName, actor, plan) {
  const rows = rosterShortPatches(players, rosterId, shortName, actor);
  if (plan?.mode !== 'own') return rows;
  const byId = new Map((players || []).map((row) => [row.id, row]));
  return rows.filter((row) => canEditPlayer(byId.get(row.id), actor));
}

/** v298: el nivel propio pedido: null (borrar) o un nivel válido; si no sirve, error como el del nivel de la ficha. */
function rosterLevelValue(value) {
  if (value == null || value === '') return null;
  const level = storedLevel(value);
  if (level == null) throw Object.assign(new Error('El nivel va de 1 a 10, con un solo decimal.'), { code: 'invalid-level' });
  return level;
}

/** v298: names.{uid} tal como se guarda: { name, shortName } y/o { level } (nivel propio). */
function namesEntryRecord(entry) {
  const out = {};
  if (entry?.name) { out.name = entry.name; out.shortName = entry.shortName || ''; }
  if (entry?.level != null) out.level = entry.level;
  return out;
}

/** v249: el nombre/apodo editado, en campos de Firestore (names.{uid} o los de siempre). */
function firestoreNameFields(plan, next, deleteField, touchShort) {
  if (plan.mode === 'own') {
    if (plan.dropOwn) next[`names.${plan.uid}`] = deleteField();
    else next[`names.${plan.uid}`] = namesEntryRecord(plan.entry);
    return next;
  }
  if (plan.name) next.name = plan.name;
  if (touchShort || plan.dropOwn) next.shortName = plan.shortName || deleteField();
  if (plan.dropOwn && plan.uid) next[`names.${plan.uid}`] = deleteField();
  return next;
}

/** v249: lo mismo sobre el documento del modo demo. */
function applyNamePlan(target, plan, touchShort) {
  if (plan.mode === 'own') {
    const names = { ...(target.names && typeof target.names === 'object' ? target.names : {}) };
    if (plan.dropOwn) delete names[plan.uid];
    else names[plan.uid] = namesEntryRecord(plan.entry);
    if (Object.keys(names).length) target.names = names;
    else delete target.names;
    return;
  }
  if (plan.name) target.name = plan.name;
  if (touchShort || plan.dropOwn) applyShortName(target, plan.shortName, true);
  if (plan.dropOwn && target.names) {
    const names = { ...target.names };
    delete names[plan.uid];
    if (Object.keys(names).length) target.names = names;
    else delete target.names;
  }
}

function applyShortName(target, value, present) {
  if (!present) return;
  const short = cleanShortName(value);
  if (short) target.shortName = short;
  else delete target.shortName;
}

function matchDoc(data, who) {
  const now = Date.now();
  const access = data?.access ? accessPatch(data.access) : null;
  const size = matchSize(data);
  return {
    date: data.date,
    time: data.time,
    startsAt: toEpoch(data.date, data.time),
    note: (data.note || '').trim(),
    venueId: String(data.venueId || DEFAULT_VENUE_ID),
    venueName: String(data.venueName || DEFAULT_VENUE_NAME).trim() || DEFAULT_VENUE_NAME,
    capacity: size.capacity,
    ...(size.perTeam ? { perTeam: size.perTeam } : {}),
    ...(cleanCourt(data.court) ? { court: cleanCourt(data.court) } : {}),
    ...(storedMatchPrice(data) != null ? { price: storedMatchPrice(data) } : {}),
    splitMode: data.splitMode === 'signed' ? 'signed' : 'equal',
    ...(data.playerVisible === false ? { playerVisible: false } : (data.playerVisible === true ? { playerVisible: true } : {})),
    ...(data.toConfirm === true ? { toConfirm: true } : {}),
    source: data.source || 'manual',
    sourceRef: data.sourceRef || null,
    sourceText: data.sourceText || null,
    createdBy: who, updatedBy: who,
    createdAt: now, updatedAt: now,
    playerCount: 0,
    ...(access || {}),
  };
}

/**
 * v293b: el creador no puede sacarle el permiso de anotar a un organizador que ya
 * tiene jugadores en el partido (destildarlo, sacar el *, o «Solo yo»).
 * Las reglas no pueden contar jugadores: lo frena la app antes de escribir.
 */
export function refuseAccessLock(match, data, players) {
  if (!data?.access || !match?.id) return;
  const block = accessChangeBlock({ match, access: data.access, players });
  if (!block) return;
  const error = new Error(block.text);
  error.code = 'access-locked';
  throw error;
}

function refusePlayedCancel(match, data) {
  if (data?.cancelled !== true || match?.cancelled === true) return;
  const date = data.date || match?.date;
  if (matchAlreadyPlayed({ date })) {
    throw Object.assign(new Error('Este partido ya se jugó. No se puede cancelar.'), { code: 'already-played' });
  }
}

/**
 * v235: quién aceptó una anotación del Autoservicio. Solo cuando el organizador
 * toca Confirmar (no cuando la reserva se libera sola por un «Sí, juego»).
 */
export function acceptedByPatch(player, actor, opts = {}) {
  if (opts?.accepted !== true || !isSelfPending(player)) return {};
  const name = String(actor?.name || '').trim().replace(/\s+/g, ' ').slice(0, 40);
  return name ? { acceptedBy: name } : {};
}

/**
 * v259: quién lo pasó de la lista de espera al partido. El organizador que lo
 * pasó a mano, o el que hizo lo que lo subió solo (bajar a otro, «no jugó pero
 * pagó»). En el Autoservicio sale «Confirmado (por …)» con ese nombre.
 */
export function promotedByPatch(player, actor) {
  if (player?.waiting !== true) return {};
  const name = String(actor?.name || '').trim().replace(/\s+/g, ' ').slice(0, 40);
  return name ? { acceptedBy: name } : {};
}

function selfSignupDetail(player, waiting) {
  if (player?.selfSignup === true && player?.tentative === true) return 'Pendiente de confirmación';
  if (waiting && player?.selfSignup === true) return 'Se anotó solo en la lista de espera';
  if (waiting) return 'En la lista de espera';
  return '';
}

function storedMatchPrice(data) {
  if (!data || !('price' in data) || data.price == null || data.price === '') return null;
  const n = Number(data.price);
  if (Number.isInteger(n) && n >= 0 && n <= MAX_PRICE) return n;
  return null;
}

function cleanMatchPatch(data) {
  const access = data?.access ? accessPatch(data.access) : null;
  const { access: _access, playerCount: _count, waitCount: _waits, waitTail: _tail, ...rest } = data || {};
  if ('notes' in rest) rest.notes = String(rest.notes ?? '').slice(0, 2000);
  if ('court' in rest) rest.court = cleanCourt(rest.court);
  if ('price' in rest) {
    const price = storedMatchPrice(rest);
    if (price == null) delete rest.price;
    else rest.price = price;
  }
  if ('cancelled' in rest) rest.cancelled = rest.cancelled === true;
  if ('splitMode' in rest) rest.splitMode = rest.splitMode === 'signed' ? 'signed' : 'equal';
  if ('playerVisible' in rest) rest.playerVisible = rest.playerVisible !== false;
  if ('toConfirm' in rest) rest.toConfirm = rest.toConfirm === true;
  if (rest.cancelled === false) {
    rest.cancelledAt = null;
    rest.cancelledBy = null;
  }
  return { rest, access };
}

function ensureContacts(db) {
  db.contacts ||= { players: {}, roster: {} };
  db.contacts.players ||= {};
  db.contacts.roster ||= {};
  return db.contacts;
}

function phoneDup(db, kind, id, phone) {
  const key = phoneKey(canonicalWa(phone));
  if (!key) return null;
  const contacts = ensureContacts(db)[kind];
  for (const [oid, row] of Object.entries(db[kind] || {})) {
    if (oid === id) continue;
    const raw = row.phone || contacts[oid]?.phone || '';
    const rowKey = row.phoneKey || contacts[oid]?.phoneKey || phoneKey(canonicalWa(raw));
    if (rowKey && rowKey === key) return { id: oid, ...row };
  }
  return null;
}

function cleanRosterNotes(notes, uid) {
  return (Array.isArray(notes) ? notes : []).slice(0, 20).map((note) => ({
    id: String(note?.id || ''),
    matchId: String(note?.matchId || ''),
    matchDate: String(note?.matchDate || '').slice(0, 10),
    matchTime: String(note?.matchTime || '').slice(0, 5),
    text: String(note?.text || '').slice(0, 400),
    createdAt: Number(note?.createdAt) || Date.now(),
    updatedAt: Number(note?.updatedAt) || Date.now(),
    authorUid: String(uid || note?.authorUid || ''),
  })).filter((note) => note.id && note.text && note.matchId);
}

function keptPlayerNote(keep, drop) {
  return cleanPlayerNote(keep) || cleanPlayerNote(drop);
}

function rosterNoteDoc(uid, rosterId, notes, playerNote) {
  const body = { ownerUid: uid, rosterId, notes: cleanRosterNotes(notes, uid) };
  const text = cleanPlayerNote(playerNote);
  if (text) body.playerNote = text;
  return body;
}

/** Saca las notas del documento compartido y las deja solo para quien creó la ficha. */
function migrateRosterNotes(db) {
  db.rosterNotes ||= {};
  for (const [id, person] of Object.entries(db.roster || {})) {
    if (!Array.isArray(person?.notes) || !person.notes.length) {
      if (person && 'notes' in person) delete person.notes;
      continue;
    }
    const owner = legacyNoteOwnerUid(person);
    if (!owner) continue;
    const key = rosterNoteDocId(id, owner);
    const prevRow = db.rosterNotes[key] || {};
    const prev = prevRow.notes || [];
    const seen = new Set(prev.map((note) => note.id));
    const notes = [...prev];
    for (const note of cleanRosterNotes(person.notes, owner)) {
      if (seen.has(note.id)) continue;
      notes.push(note);
      seen.add(note.id);
    }
    db.rosterNotes[key] = rosterNoteDoc(owner, id, notes, prevRow.playerNote);
    delete person.notes;
  }
}

function duplicatePhoneError(existing) {
  return Object.assign(new Error(`${existing?.name || 'Alguien'} ya tiene ese WhatsApp`), {
    code: 'roster-duplicate',
    rosterId: existing?.id || '',
  });
}

function writeContact(db, kind, id, phone, entity, ownerUid, visibleToAll) {
  const contacts = ensureContacts(db);
  const canon = canonicalWa(phone);
  if (!canon) {
    delete contacts[kind][id];
    entity.hasPhone = false;
    entity.phoneKey = '';
    entity.phoneShared = false;
    entity.phoneOwnerUid = '';
    delete entity.phone;
    return;
  }
  const key = phoneKey(canon);
  const prev = contacts[kind][id];
  const owner = prev?.ownerUid || entity.phoneOwnerUid || ownerUid || '';
  const visible = typeof visibleToAll === 'boolean' ? visibleToAll : (prev ? prev.visibleToAll === true : false);
  const contact = { phone: canon, ownerUid: owner, visibleToAll: visible, phoneKey: key };
  if (kind === 'players') contact.viewers = Array.isArray(entity.viewers) && entity.viewers.length ? [...entity.viewers] : ['*'];
  if (kind === 'roster') {
    const readers = new Set([...(prev?.readers || []), owner].filter(Boolean));
    contact.readers = [...readers];
  }
  contacts[kind][id] = contact;
  entity.phoneKey = key;
  entity.hasPhone = true;
  entity.phoneOwnerUid = owner;
  entity.phoneShared = visible;
  delete entity.phone;
}

function migratePhones(db) {
  const contacts = ensureContacts(db);
  let changed = false;
  for (const [id, player] of Object.entries(db.players || {})) {
    const raw = String(player?.phone || '').trim();
    if (!raw) {
      if (player && 'phone' in player) { delete player.phone; changed = true; }
      continue;
    }
    writeContact(db, 'players', id, raw, player, player.addedByUid || player.phoneOwnerUid || '');
    changed = true;
  }
  for (const [id, person] of Object.entries(db.roster || {})) {
    const raw = String(person?.phone || '').trim();
    if (!raw) {
      if (person && 'phone' in person) { delete person.phone; changed = true; }
      continue;
    }
    writeContact(db, 'roster', id, raw, person, person.createdByUid || person.phoneOwnerUid || '');
    changed = true;
  }
  return changed;
}

function presentRows(rows, contacts, uid, redirects) {
  return rows.map(([id, entity]) => attachPhone({ id, ...entity }, contactForRoster(id, contacts, redirects, uid), uid));
}

/**
 * Contador que se escribe en el partido. Nunca usa increment:
 * si el servidor tiene 0 y el teléfono manda increment(-1), las reglas
 * ven -1 y rechazan el lote entero, también el borrado del jugador.
 * El valor guardado puede estar viejo. Se toma la cantidad cargada y se
 * deja en 0 como mínimo. Solo se escribe en el partido que se toca.
 */
/**
 * v257: las filas de la misma persona cuya tarjeta de confirmación se reescribe:
 * la propia siempre; las demás, solo si su partido está cargado.
 */
export function confirmSyncRows(related, matches, focusId = '') {
  const loaded = new Set((matches || []).map((match) => match?.id).filter(Boolean));
  return (related || []).filter((row) => row && (row.id === focusId || loaded.has(row.matchId)));
}

export function nextPlayerCount(delta, localCount) {
  const next = (Number(localCount) || 0) + (Number(delta) || 0);
  if (!Number.isFinite(next)) return 0;
  return Math.max(0, Math.trunc(next));
}

function countPatch(fs, _match, delta, localCount) {
  // v310: en altas (+1) usa increment(1) atómico en el servidor; las bajas (-1) usan runTransaction
  // (_adjustMatchCount) para leer el valor del servidor y no bajar nunca de 0.
  if (Number(delta) > 0 && typeof fs?.increment === 'function') {
    return { playerCount: fs.increment(Math.trunc(Number(delta))) };
  }
  return { playerCount: nextPlayerCount(delta, localCount) };
}

/**
 * v314: agrupa los movimientos de saldo de un mismo Guardar por documento de crédito
 * (uid__personKey). Devuelve [{ id, personKey, organizerUid, organizerName, name, delta, moves }].
 */
export function groupCreditMoves(moves, who = '') {
  const out = new Map();
  for (const move of moves || []) {
    if (!move) continue;
    const id = creditDocId(move.personKey, move.organizerUid);
    if (!id) throw Object.assign(new Error('Falta el jugador o el organizador.'), { code: 'invalid-credit' });
    const cur = out.get(id) || {
      id,
      personKey: String(move.personKey).trim(),
      organizerUid: String(move.organizerUid).trim(),
      organizerName: String(move.organizerName || who || '').trim().replace(/\s+/g, ' ').slice(0, 40),
      name: String(move.name || '').trim().slice(0, 60),
      delta: 0,
      moves: [],
    };
    cur.delta = Math.round((cur.delta + (Number(move.delta) || 0)) * 100) / 100;
    if (move.name) cur.name = String(move.name).trim().slice(0, 60);
    cur.moves.push(move);
    out.set(id, cur);
  }
  return [...out.values()];
}

function behaviorFlightKey(rosterId, input) {
  return [rosterId, input?.type || 'manual', input?.points, String(input?.reason || '').trim(), input?.matchId || ''].join('\u0001');
}

function withBehaviorFlight(store, key, job) {
  store._behaviorFlight ||= new Map();
  const current = store._behaviorFlight.get(key);
  if (current) return current;
  const run = Promise.resolve().then(job).finally(() => {
    if (store._behaviorFlight.get(key) === run) store._behaviorFlight.delete(key);
  });
  store._behaviorFlight.set(key, run);
  return run;
}

function actorRecord(user) {
  const role = user?.role === 'admin' ? 'admin' : (user?.role === 'organizer' ? 'organizer' : '');
  return { uid: user?.uid || '', name: user?.name || '', role };
}

/** v303: copias de link ya escritas desde este teléfono (por organizador). */
function mirrorStore(uid) {
  const key = 'f7c-link-mirrors:' + String(uid || '');
  let map = {};
  try { map = JSON.parse(globalThis.localStorage?.getItem(key) || '{}') || {}; } catch { map = {}; }
  if (!map || typeof map !== 'object' || Array.isArray(map)) map = {};
  return {
    map,
    save() {
      try { globalThis.localStorage?.setItem(key, JSON.stringify(map)); } catch { /* sin guardar: la próxima vez se reescriben */ }
    },
  };
}

/** v303: desde cuándo puede haber un Guardar con este jugador: su alta, menos un día de margen. */
export function payBatchFloor(player) {
  const stamps = [player?.createdAt, player?.rosterAt].map(Number).filter((n) => Number.isFinite(n) && n > 0);
  if (!stamps.length) return 0;
  return Math.max(0, Math.min(...stamps) - 864e5);
}

function presentPayBatch(id, row) {
  let body = {};
  try { body = JSON.parse(row?.payload || '{}'); }
  catch { body = {}; }
  return {
    id,
    ownerUid: String(row?.ownerUid || ''),
    at: Number(row?.at) || 0,
    payments: Array.isArray(body.payments) ? body.payments : [],
    credits: Array.isArray(body.credits) ? body.credits : [],
  };
}

function localCollections(db) {
  return {
    matches: db.matches || {},
    players: db.players || {},
    roster: db.roster || {},
    venues: db.venues || {},
    organizers: db.organizers || {},
    settings: db.settings || {},
    confirmations: db.confirmations || {},
    playerContacts: db.contacts?.players || {},
    rosterContacts: db.contacts?.roster || {},
    links: db.links || {},
    users: {},
    credits: db.credits || {},
    expenses: db.expenses || {},
    log: db.log || {},
    compensations: db.compensations || {},
    rosterNotes: db.rosterNotes || {},
    rosterClaims: db.rosterClaims || {},
    rosterRedirects: db.rosterRedirects || {},
    rosterSuspensions: db.rosterSuspensions || {},
    suspensionHistory: db.suspensionHistory || {},
    payBatches: db.payBatches || {},
    behavior: db.behavior || {},
  };
}

/* ───────────── Modo demo (localStorage) ───────────── */
/** v318: fecha (Buenos Aires) de un momento del registro. */
function logDayOf(ms) {
  return todayISO(new Date(Number(ms) || 0));
}

/**
 * v318: Registro carga más días hacia atrás al llegar al final.
 * Devuelve el nuevo «Desde»: 20 días antes o, si el registro anterior de esa
 * sección está más lejos, el día de ese registro (así no hay tandas vacías).
 * Devuelve null si no hay registros anteriores.
 */
/** v319: orden del Registro: más nuevo primero; a igual momento, por id. */
function logOrder(a, b) {
  return (b.at || 0) - (a.at || 0) || String(b.id).localeCompare(String(a.id));
}

/** v319: junta la tanda inicial con las páginas anteriores ya cargadas, sin repetir. */
function mergeOlderLog(base, older) {
  if (!older || !older.length) return base;
  const seen = new Set(base.map((row) => row.id));
  return [...base, ...older.filter((row) => !seen.has(row.id))].sort(logOrder);
}

function olderLogFrom(range, olderAt) {
  if (olderAt == null) return null;
  const stepped = addDays(range.from, -LOG_DAYS);
  const day = logDayOf(olderAt);
  const from = day < stepped ? day : stepped;
  return from < range.from ? from : null;
}

export class LocalStore {
  constructor() { this.key = DEMO_STORAGE_KEY; this.mode = 'demo'; this.listeners = new Set(); this.actor = null; this._historyFilter = null; this._queryDay = todayISO(); this._logRange = { from: '', to: '' }; }

  setLogStaff(users) {
    const list = Array.isArray(users)
      ? users
      : Object.entries(users || {}).map(([uid, row]) => ({ uid: row?.uid || uid, ...row }));
    this._logStaff = list;
    setDefaultLogStaff(list);
  }
  setActor(user) {
    const next = actorRecord(user);
    if (this.actor?.uid === next.uid && this.actor?.name === next.name && this.actor?.role === next.role) return;
    this.actor = next;
    if (this.listeners.size) this._emit();
  }
  setHistoryFilter(filter) {
    this._historyFilter = filter && (filter.day || filter.from || filter.to) ? filter : null;
    this._historyPages = 1;
    this._emit();
  }
  loadMoreHistory() {
    if (this._historyFilter) return;
    this._historyPages = (this._historyPages || 1) + 1;
    this._emit();
  }
  setLogRange(range) {
    const next = { from: String(range?.from || '').trim(), to: String(range?.to || '').trim() };
    if (this._logRange && this._logRange.from === next.from && this._logRange.to === next.to) return;
    this._logRange = next;
    this._logOlder = [];
    this._logOlderDone = false;
    if (this.listeners.size) this._emit();
  }
  /**
   * v319: al llegar al final, suma los siguientes LOG_PAGE registros anteriores al último
   * cargado (cursor), sin volver a leer los que ya estaban. Devuelve { added, done }.
   */
  async loadOlderLog(range) {
    const db = this._load();
    const uid = this.actor?.uid || '';
    const matches = Object.entries(db.matches || {}).map(([id, m]) => ({ id, ...m }));
    const activeRange = range && (range.from || range.to) ? range : (this._logRange || { from: '', to: '' });
    const { end } = rangeMillis(activeRange);
    const all = Object.entries(db.log || {})
      .map(([id, row]) => ({ id, ...row }))
      .filter((row) => canSeeLog(row, uid, matches) && Number(row?.at || 0) <= end)
      .sort(logOrder);
    const loaded = mergeOlderLog(
      all.filter((row) => inLogRange(row, activeRange)).slice(0, this._logLimit || LOG_LIMIT),
      this._logOlder || [],
    );
    const last = loaded[loaded.length - 1] || null;
    const rest = last ? all.filter((row) => logOrder(last, row) < 0) : all;
    const page = rest.slice(0, LOG_PAGE);
    this._logOlder = [...(this._logOlder || []), ...page];
    const done = rest.length <= LOG_PAGE;
    this._logOlderDone = done;
    if (page.length && this.listeners.size) this._emit();
    return { added: page.length, done };
  }
  _actor() {
    return { uid: this.actor?.uid || '', name: this.actor?.name || '' };
  }
  _venuesOf(db) {
    return Object.entries(db?.venues || {}).map(([id, venue]) => ({ id, ...venue }));
  }
  /** v254: la agenda como la ve quien escribe, para que el Registro diga el nombre de la lista. */
  _logRoster(db) {
    return presentRows(Object.entries(db?.roster || {}), db?.contacts?.roster, this.actor?.uid || '', db?.rosterRedirects).map(({ notes: _notes, ...person }) => rosterSeenBy(person, this.actor));
  }
  _matesOf(db, matchId) {
    return Object.entries(db.players || {})
      .filter(([, row]) => row.matchId === matchId)
      .map(([id, row]) => ({ id, ...row }));
  }
  _pushLogs(db, entries) {
    if (!entries?.length) return;
    db.log ||= {};
    for (const entry of entries) {
      if (!entry?.type || (!entry.actorUid && !entry.actorName)) continue;
      db.log[rid()] = entry;
    }
  }
  _logPayment(db, before, after) {
    if (!before || !after) return;
    const lines = paymentLines(before, after);
    if (!lines.length) return;
    const match = db.matches[after.matchId] || null;
    const mates = this._matesOf(db, after.matchId);
    const venues = this._venuesOf(db);
    this._pushLogs(db, lines.map((line) => pagoEntry(this._actor(), match, venues, after, mates, line, undefined, this._logRoster(db))));
  }
  syncDay(now = Date.now()) {
    const today = todayISO(new Date(now));
    if (today === this._queryDay) return;
    this._queryDay = today;
    if (this.listeners.size) this._emit();
  }
  /** v315: corrige matches.playerCount si no coincide con los titulares reales (modo demo). */
  async repairPlayerCount(matchId) {
    const db = this._load();
    const m = db.matches[matchId];
    if (!m) return { repaired: false, count: null };
    const players = Object.entries(db.players).map(([id, p]) => ({ ...p, id }));
    const target = playerCountRepairTarget({ ...m, id: matchId }, players);
    if (target == null) return { repaired: false, count: Number.isInteger(m.playerCount) ? m.playerCount : null };
    m.playerCount = target;
    // Sin _save(): en demo _save recalcula playerCount con otro criterio (incluye la espera).
    localStorage.setItem(this.key, JSON.stringify(db));
    this._emit();
    return { repaired: true, count: target };
  }
  async ensureMatch() {}
  _load() {
    try {
      const db = JSON.parse(localStorage.getItem(this.key)) || { matches: {}, players: {}, roster: {}, organizers: {}, venues: {}, confirmations: {}, settings: {}, credits: {}, expenses: {}, contacts: { players: {}, roster: {} } };
      db.matches ||= {}; db.players ||= {}; db.roster ||= {}; db.organizers ||= {}; db.venues ||= {}; db.confirmations ||= {}; db.settings ||= {}; db.credits ||= {}; db.expenses ||= {}; db.compensations ||= {}; db.log ||= {}; db.rosterNotes ||= {}; db.behavior ||= {}; db.creditHistory ||= {};
      ensureContacts(db);
      migratePhones(db);
      migrateRosterNotes(db);
      return db;
    } catch { return { matches: {}, players: {}, roster: {}, organizers: {}, venues: {}, confirmations: {}, settings: {}, credits: {}, expenses: {}, contacts: { players: {}, roster: {} } }; }
  }
  _touchConfirmations(db) {
    db.confirmations ||= {};
    const players = Object.entries(db.players).map(([id, player]) => ({ id, ...player }));
    const matches = Object.entries(db.matches).map(([id, match]) => ({ id, ...match }));
    const roster = Object.entries(db.roster || {}).map(([id, person]) => ({ id, ...person }));
    const now = new Date();
    const live = new Set();
    for (const player of players) {
      if (!player.confirmToken) continue;
      live.add(player.confirmToken);
      const prev = db.confirmations[player.confirmToken] || {};
      const match = matches.find((item) => item.id === player.matchId) || null;
      const next = confirmationRecord({
        playerId: player.id,
        player: { ...player, confirmed: prev.confirmed != null ? prev.confirmed : player.confirmed, confirmedAt: prev.confirmedAt != null ? prev.confirmedAt : player.confirmedAt },
        match,
        roster,
        senderUid: prev.sentByUid || '',
      });
      const slots = upcomingConfirmSlots({ players, matches, player, roster, now });
      if (slots.length >= 2 && slots.some((slot) => slot.token === player.confirmToken)) next.also = slots;
      db.confirmations[player.confirmToken] = next;
    }
    for (const token of Object.keys(db.confirmations)) if (!live.has(token)) delete db.confirmations[token];
  }
  _seedOrganizers(db) {
    if (Object.keys(db.organizers).length) return false;
    const now = Date.now();
    for (const raw of ORGANIZERS) {
      const clean = cleanOrganizerName(raw);
      if (!clean.ok) continue;
      db.organizers[organizerSlug(clean.name)] = { name: clean.name, createdAt: now };
    }
    return Object.keys(db.organizers).length > 0;
  }
  _seedVenues(db) {
    db.venues ||= {};
    if (db.venues[DEFAULT_VENUE_ID]) return false;
    db.venues[DEFAULT_VENUE_ID] = { name: DEFAULT_VENUE_NAME, active: true, order: 0, createdAt: Date.now() };
    return true;
  }
  _syncPlayerCounts(db) {
    const counts = {};
    const waits = {};
    for (const player of Object.values(db.players)) {
      if (!player?.matchId || !db.matches[player.matchId]) continue;
      if (occupiesSpot(player)) counts[player.matchId] = (counts[player.matchId] || 0) + 1;
      if (isWaitingRow(player)) waits[player.matchId] = (waits[player.matchId] || 0) + 1;
    }
    for (const [id, match] of Object.entries(db.matches)) {
      match.playerCount = counts[id] || 0;
      if (waits[id] || match.waitCount) match.waitCount = waits[id] || 0;
    }
  }
  _save(db) {
    ensureContacts(db);
    migratePhones(db);
    this._syncPlayerCounts(db);
    this._touchConfirmations(db);
    localStorage.setItem(this.key, JSON.stringify(db));
    this._emit();
  }
  _visible(matches, players, cards) {
    const uid = this.actor?.uid;
    if (!uid) return { matches, players, cards };
    const visible = matches.filter((match) => canView(match, uid));
    const ids = new Set(visible.map((match) => match.id));
    return {
      matches: visible,
      players: players.filter((player) => ids.has(player.matchId)),
      cards: cards.filter((card) => ids.has(card.matchId)),
    };
  }
  _emit() {
    const db = this._load();
    const loadedMatches = Object.entries(db.matches).map(([id, m]) => ({ id, ...m }));
    const loadedCards = Object.entries(db.confirmations || {}).map(([id, card]) => ({ id, ...card }));
    const loadedPlayers = Object.entries(db.players).map(([id, p]) => ({ id, ...p }));
    const visible = this._visible(loadedMatches, loadedPlayers, loadedCards);
    const uid = this.actor?.uid || '';
    const matches = visible.matches;
    const cards = visible.cards;
    const players = overlayConfirmations(presentRows(visible.players.map((p) => [p.id, p]), db.contacts.players, uid).map(({ id, ...rest }) => ({ id, ...rest })), cards);
    const roster = presentRows(Object.entries(db.roster), db.contacts.roster, uid, db.rosterRedirects).map(({ notes: _notes, ...person }) => rosterSeenBy(person, this.actor));
    const rosterNotes = {};
    const rosterPlayerNotes = {};
    for (const row of Object.values(db.rosterNotes || {})) {
      if (row?.ownerUid !== uid || !row.rosterId) continue;
      rosterNotes[row.rosterId] = row.notes || [];
      const text = cleanPlayerNote(row.playerNote);
      if (text) rosterPlayerNotes[row.rosterId] = text;
    }
    const suspensions = Object.entries(db.rosterSuspensions || {}).map(([id, row]) => ({ id, ...row }));
    const suspensionHistory = Object.entries(db.suspensionHistory || {}).map(([id, row]) => ({ id, ...row }));
    const payBatches = Object.entries(db.payBatches || {}).map(([id, row]) => presentPayBatch(id, row));
    const behavior = Object.entries(db.behavior || {}).map(([id, row]) => ({ id, rosterId: row.rosterId, ...row }));
    // v317: avisos de sanción para este organizador (titular de la ficha).
    const sanctionPings = Object.entries(db.sanctionPings || {}).map(([id, row]) => ({ ...row, id })).filter((row) => !!uid && row.targetUid === uid);
    const dropNotices = Object.entries(db.dropNotices || {}).map(([id, row]) => ({ ...row, id })).filter((row) => !!uid && row.organizerUid === uid);
    const organizers = Object.entries(db.organizers).map(([id, o]) => ({ id, ...o }));
    const venues = Object.entries(db.venues || {}).map(([id, venue]) => ({ id, ...venue }));
    const prices = db.settings?.prices || null;
    const credits = Object.entries(db.credits || {}).map(([id, row]) => ({ id, ...row }));
    const expenses = Object.entries(db.expenses || {}).filter(([, row]) => !uid || row?.uid === uid).map(([id, row]) => ({ id, ...row }));
    const compensations = Object.entries(db.compensations || {}).map(([id, row]) => ({ id, ...row }));
    const log = Object.entries(db.log || {})
      .map(([id, row]) => ({ id, ...row }))
      .filter((row) => canSeeLog(row, uid, matches) && inLogRange(row, this._logRange))
      .sort(logOrder)
      .slice(0, this._logLimit || LOG_LIMIT);
    const logShown = mergeOlderLog(log, this._logOlder);
    const windowed = historyWindow(matches, this._historyFilter, Date.now(), this._historyPages || 1);
    const history = windowed.matches;
    const { matches: _rows, hasMore, ...historyMeta } = windowed;
    this.listeners.forEach((fn) => fn({
      matches, history, historyMeta, historyHasMore: hasMore === true, historyLoading: false, historyError: '',
      players, roster, rosterNotes, rosterPlayerNotes, rosterFriends: normalizeFriendLists(db.rosterFriends?.[uid]?.lists || {}), suspensions, suspensionHistory, payBatches, behavior, sanctionPings, dropNotices, rosterError: null, organizers, organizersError: null, venues, venuesError: null, prices, pricesError: null,
      credits, creditsError: null, creditsReady: true, playersReady: true, expenses, expensesError: null, compensations, log: logShown, logError: '',
      confirmSeen: Object.entries(db.confirmSeen || {}).filter(([, row]) => row?.seen === true).map(([id]) => id),
      rosterLocks: db.rosterLocks || {},
    }));
  }
  async init() {
    if (typeof window !== 'undefined') window.addEventListener('storage', (e) => { if (e.key === this.key) this._emit(); });
    const db = this._load();
    this._seedOrganizers(db);
    this._seedVenues(db);
    this._touchConfirmations(db);
    localStorage.setItem(this.key, JSON.stringify(db));
  }
  subscribe(fn) { this.listeners.add(fn); setTimeout(() => this._emit()); return () => this.listeners.delete(fn); }
  async addMatch(data, who) {
    const db = this._load();
    const id = matchIdFor(data.date, data.time, new Set(Object.keys(db.matches)));
    db.matches[id] = matchDoc(data, who);
    this._pushLogs(db, [partidoEntry(this._actor(), { id, ...db.matches[id] }, this._venuesOf(db), { type: 'nuevo partido' })]);
    this._save(db); return id;
  }
  async addMatches(list, who) {
    const db = this._load(); const ids = [];
    for (const data of list) {
      const id = matchIdFor(data.date, data.time, new Set(Object.keys(db.matches)));
      db.matches[id] = matchDoc(data, who); ids.push(id);
      this._pushLogs(db, [partidoEntry(this._actor(), { id, ...db.matches[id] }, this._venuesOf(db), { type: 'nuevo partido' })]);
    }
    this._save(db); return ids;
  }
  async updateMatch(id, data, who) {
    const db = this._load(); const m = db.matches[id]; if (!m) return;
    refusePlayedCancel(m, data);
    refuseAccessLock({ id, ...m }, data, Object.entries(db.players).map(([pid, p]) => ({ id: pid, ...p })));
    const before = { ...m };
    const { rest, access } = cleanMatchPatch(data);
    Object.assign(m, rest, access || {}, { startsAt: toEpoch(data.date ?? m.date, data.time ?? m.time), updatedBy: who, updatedAt: Date.now() });
    const venues = this._venuesOf(db);
    const logged = [];
    if (data.cancelled === true && before.cancelled !== true) logged.push(partidoEntry(this._actor(), { id, ...m }, venues, { type: 'partido cancelado' }));
    if (data.cancelled === false && before.cancelled === true) logged.push(partidoEntry(this._actor(), { id, ...m }, venues, { type: 'partido reflotado' }));
    const detail = matchEditDetail(before, m);
    if (detail) logged.push(partidoEntry(this._actor(), { id, ...m }, venues, { type: 'partido editado', detail }));
    this._pushLogs(db, logged);
    const copied = playerAccess(m);
    ensureContacts(db);
    for (const [pid, p] of Object.entries(db.players)) if (p.matchId === id) {
      if (data.date) p.matchDate = data.date;
      if (access) {
        Object.assign(p, copied);
        if (db.contacts.players[pid]) db.contacts.players[pid].viewers = copied.viewers;
      }
    }
    this._save(db);
  }
  async saveCompensation(date, body) {
    const db = this._load();
    db.compensations ||= {};
    db.compensations[date] = { ...body, date };
    this._save(db);
  }
  async logCompensation(match, line) {
    const db = this._load();
    const saved = match?.id && db.matches[match.id] ? { id: match.id, ...db.matches[match.id] } : (match || null);
    this._pushLogs(db, [pagoEntry(this._actor(), saved, this._venuesOf(db), { name: 'Compensación', matchId: match?.id || '' }, [], line, undefined, this._logRoster(db))]);
    this._save(db);
  }
  async deleteMatch(id) {
    const db = this._load();
    const n = Object.values(db.players).filter((p) => p.matchId === id).length;
    if (n > 0) throw Object.assign(new Error('Este partido tiene jugadores. Cancelalo en lugar de borrarlo.'), { code: 'has-players' });
    const match = db.matches[id];
    if (match) this._pushLogs(db, [partidoEntry(this._actor(), { id, ...match }, this._venuesOf(db), { type: 'partido borrado' })]);
    delete db.matches[id];
    this._save(db);
  }
  async addPlayer(match, data, who, opts = {}) {
    const db = this._load(); const id = rid(); const now = Date.now();
    const mates = Object.entries(db.players)
      .filter(([, row]) => row.matchId === match.id)
      .map(([pid, row]) => ({ id: pid, ...row }));
    refuseDuplicate(mates, data);
    refuseGuestHost(mates, data);
    // v245: «No jugó pero pagó» no ocupa lugar ni juega: un suspendido que paga igual se puede cargar.
    if (opts.noPlay !== true) refuseSuspended(
      Object.values(db.rosterSuspensions || {}),
      Object.entries(db.roster || {}).map(([rid, row]) => ({ id: rid, ...row })),
      { id: match.id, ...(db.matches[match.id] || {}), ...match },
      data,
    );
    const cap = match.capacity || 14;
    const mainCount = mates.filter((p) => occupiesSpot(p)).length;
    const selfHold = opts.selfPending === true;
    if (selfHold && mainCount >= cap) throw Object.assign(new Error('El partido se completó.'), { code: 'match-full' });
    const waiting = selfHold || opts.forceMain === true || opts.noPlay === true ? false : (opts.waiting === true || mainCount >= cap);
    if (!waiting && opts.noPlay !== true) {
      refuseOverlap({
        person: data,
        match: { id: match.id, ...(db.matches[match.id] || {}), ...match },
        players: Object.entries(db.players).map(([pid, row]) => ({ id: pid, ...row })),
        matches: Object.entries(db.matches || {}).map(([mid, row]) => ({ id: mid, ...row })),
        roster: Object.entries(db.roster || {}).map(([rid2, row]) => ({ id: rid2, ...row })),
      }, selfHold || opts.selfSignup === true);
    }
    const rosterId = String(data.rosterId || '').trim();
    const hold = (opts.tentative === true || selfHold) && !waiting && opts.noPlay !== true;
    const player = {
      matchId: match.id, matchDate: match.date, name: cleanPersonName(data.name),
      addedBy: opts.addedBy || who, addedByUid: opts.addedByUid !== undefined ? opts.addedByUid : (this.actor?.uid || ''), createdAt: now, updatedAt: now,
      waiting, waitOrder: waiting ? nextWaitOrder(mates.filter((p) => p.waiting === true)) : null,
      rosterAt: waiting ? null : now,
      confirmToken: newConfirmToken(),
      hasPhone: false, phoneKey: '', phoneOwnerUid: this.actor?.uid || '', phoneShared: false,
      ...playerAccess(match),
      ...(rosterId ? { rosterId } : {}),
      ...guestFields(data),
      ...(hold ? { tentative: true, tentativeAt: now } : {}),
      ...signupWith(data, this.actor),
      ...(cleanShortName(data.shortName) ? { shortName: cleanShortName(data.shortName) } : {}),
      ...(selfHold || opts.selfSignup === true ? { selfSignup: true } : {}),
      ...(opts.noPlay === true ? { noPlay: true } : {}),
      ...(rosterId && db.rosterLocks?.[rosterId]?.key ? { linkKey: db.rosterLocks[rosterId].key } : {}),
    };
    db.players[id] = player;
    const person = playerLogFields({ id, ...player }, [...mates, { id, ...player }], this._logRoster(db));
    const savedMatch = db.matches[match.id] || match;
    if (!(selfHold || opts.selfSignup === true)) this._pushLogs(db, [partidoEntry(this._actor(), { id: match.id, ...savedMatch }, this._venuesOf(db), {
      type: 'alta',
      ...person,
      detail: opts.noPlay === true ? 'No jugó pero pagó' : selfSignupDetail(player, waiting),
    })]);
    if (data.phone) writeContact(db, 'players', id, data.phone, player, this.actor?.uid || '', data.phoneShared === true);
    else if (data.hasPhone && /^[0-9a-f]{64}$/.test(String(data.phoneKey || ''))) {
      player.phoneKey = data.phoneKey;
      player.hasPhone = true;
      player.phoneOwnerUid = '';
      player.phoneShared = false;
    }
    this._save(db);
    if (!waiting && opts.noPlay !== true && !selfHold) await this.refreshDue(id);
    return id;
  }
  /** v296 (CDA-42): lo que debe guardado en la fila confirmada, y la promo del día en sus otras filas. */
  async refreshDue(id, fallback = null, excludeIds = []) {
    try {
      const db = this._load();
      const list = (name) => Object.entries(db[name] || {}).map(([key, row]) => ({ id: key, ...row }));
      const players = list('players');
      const player = players.find((row) => row.id === id) || fallback;
      if (!player) return;
      const patches = duePatches({ player, players, matches: list('matches'), roster: list('roster'), prices: db.settings?.prices, excludeIds });
      if (!patches.length) return;
      const now = Date.now();
      for (const { id: rowId, patch } of patches) {
        if (db.players[rowId]) Object.assign(db.players[rowId], patch, { updatedAt: now });
      }
      this._save(db);
    } catch { /* el monto es una ayuda para el Autoservicio: no frena el alta */ }
  }
  /** v296: al bajarse, se recalcula lo que debe en sus otros partidos del día (la promo). */
  async refreshDueAfterExit(player) {
    if (!player) return;
    const id = String(player.id || '');
    await this.refreshDue(id, player, id ? [id] : []);
  }
  _chargeSignupRate(db, rosterId, now = Date.now()) {
    const id = String(rosterId || '').trim();
    if (!id) throw Object.assign(new Error('No tiene ficha.'), { code: 'no-roster' });
    db.signupRates ||= {};
    const limit = signupLimitFrom(db.settings?.signup);
    const next = signupRateDecision(db.signupRates[id], now, limit.maxMoves, limit.windowMinutes * 60 * 1000);
    if (!next.ok) throw Object.assign(new Error(next.error), { code: 'rate-limit' });
    db.signupRates[id] = { windowStart: next.windowStart, count: next.count };
  }
  async loadSignupLimit() {
    const raw = this._load().settings?.signup;
    return { ...signupLimitFrom(raw), guestLimit: guestLimitFrom(raw) };
  }
  async loadOrgColors() {
    return this._load().settings?.colors || { byUid: {} };
  }
  /** v298: qué estados de pago ve el jugador en el Autoservicio (settings/selfpay). */
  async loadSelfPayShow() {
    return selfPayShowFrom(this._load().settings?.selfpay);
  }
  async setSelfPayShow(input) {
    const db = this._load();
    db.settings ||= {};
    db.settings.selfpay = selfPayShowRecord(input);
    this._save(db);
    return selfPayShowFrom(db.settings.selfpay);
  }
  async setOrgColors(record) {
    const db = this._load();
    db.settings ||= {};
    db.settings.colors = { byUid: { ...(record?.byUid || {}) } };
    this._save(db);
    return db.settings.colors;
  }
  async setSignupLimit(input) {
    const rec = signupLimitRecord(input);
    if (!rec.ok) throw Object.assign(new Error(rec.error), { code: 'invalid-signup-limit' });
    const db = this._load();
    db.settings ||= {};
    const keep = Number.isInteger(db.settings.signup?.guestLimit) ? { guestLimit: db.settings.signup.guestLimit } : {};
    db.settings.signup = { ...rec.patch, ...keep };
    this._save(db);
    return signupLimitFrom(db.settings.signup);
  }
  async selfJoin(match, person, { waiting = false, organizer = null } = {}) {
    const rosterId = String(person?.id || '').trim();
    const db = this._load();
    refuseSelfDuplicate(Object.entries(db.players || {}).filter(([, row]) => row.matchId === match.id).map(([pid, row]) => ({ id: pid, ...row })), { ...person, id: rosterId });
    const org = linkStamp(organizer, person);
    const denied = selfJoinDenial({ match, person, organizerUid: org?.uid });
    if (denied) throw denied;
    if (waiting !== true && Object.values(db.players || {}).some((row) => row?.matchId === match.id && isWaitingRow(row))) waiting = true;
    if (waiting !== true) {
      const liveMatch = { id: match.id, ...(db.matches[match.id] || {}), ...match };
      const cap = Number(liveMatch.capacity) > 0 ? Number(liveMatch.capacity) : 14;
      const listed = Object.values(db.players || {}).filter((row) => row?.matchId === match.id && occupiesSpot(row)).length;
      const storedCount = Number(db.matches[match.id]?.playerCount);
      const taken = Number.isFinite(storedCount) ? Math.max(listed, Math.trunc(storedCount)) : listed;
      if (taken >= cap) {
        throw Object.assign(new Error(SELF_MATCH_FULL_TEXT), { code: 'match-full' });
      }
      refuseOverlap({
        person: { ...person, rosterId, id: undefined },
        match: liveMatch,
        players: Object.entries(db.players || {}).map(([pid, row]) => ({ id: pid, ...row })),
        matches: Object.entries(db.matches || {}).map(([mid, row]) => ({ id: mid, ...row })),
        roster: Object.entries(db.roster || {}).map(([rid2, row]) => ({ id: rid2, ...row })),
      }, true);
    }
    this._chargeSignupRate(db, rosterId);
    this._save(db);
    const id = await this.addPlayer(match, {
      name: person?.name || '',
      rosterId,
      phone: person?.phone || '',
      shortName: person?.shortName || '',
      ...(org ? { signedUpWith: org.uid, signedUpWithName: org.name } : {}),
    }, org?.name || person?.name || '', {
      selfPending: waiting !== true,
      waiting: waiting === true,
      selfSignup: true,
      ...(org ? { addedByUid: org.uid, addedBy: org.name } : {}),
    });
    const saved = this._load();
    const player = { id, ...(saved.players[id] || {}) };
    const savedMatch = { id: player.matchId || match.id, ...(saved.matches[player.matchId] || match) };
    this._pushLogs(saved, [selfMoveEntry(savedMatch, this._venuesOf(saved), player, {
      type: 'se anotó',
      detail: waiting ? 'En la lista de espera' : 'Pendiente de confirmación',
      actorName: org?.name || person?.name || player.name,
      actorUid: org?.uid || '',
      rosterId,
      guest: true,
      shareToken: org?.token || '',
    })]);
    this._queueSignupPing(saved, waiting ? 'espera' : 'alta', player, savedMatch);
    this._save(saved);
    return id;
  }
  _queueSignupPing(db, kind, player, match) {
    db.signupPings ||= {};
    const id = rid();
    db.signupPings[id] = {
      kind,
      name: String(player?.name || '').slice(0, 60),
      playerId: String(player?.id || ''),
      rosterId: String(player?.rosterId || ''),
      matchId: String(match?.id || player?.matchId || ''),
      date: String(match?.date || ''),
      time: String(match?.time || ''),
      venueName: String(match?.venueName || 'Polideportivo Colegiales').slice(0, 80),
      createdAt: Date.now(),
    };
    return id;
  }
  async savePushToken(token) {
    const uid = this.actor?.uid || '';
    const id = tokenDocId(uid, token);
    if (!id) return '';
    const db = this._load();
    db.organizerTokens ||= {};
    db.organizerTokens[id] = { uid, token: String(token), updatedAt: Date.now() };
    this._save(db);
    return id;
  }
  async savePlayerPushToken(rosterId, token, state = { on: true, orgs: [], links: {} }) {
    const owner = String(rosterId || '').trim();
    const id = tokenDocId(owner, token);
    if (!id) return '';
    const db = this._load();
    db.playerTokens ||= {};
    db.playerTokens[id] = playerTokenRecord(owner, token, state);
    this._save(db);
    return id;
  }
  async markConfirmSeen(playerId, rosterId) {
    const id = String(playerId || '').trim();
    const owner = String(rosterId || '').trim();
    if (!id || !owner) return;
    const db = this._load();
    db.confirmSeen ||= {};
    db.confirmSeen[id] = { rosterId: owner, seen: true };
    this._save(db);
  }
  watchConfirmSeen() {}
  // v237 (demo): la clave vive en el mismo localStorage.
  rosterLinkKey(rosterId) {
    return String(this._load().rosterLocks?.[String(rosterId || '')]?.key || '');
  }
  async resetPlayerLink(rosterId) {
    const id = String(rosterId || '').trim();
    const db = this._load();
    if (!id || !db.roster?.[id]) throw Object.assign(new Error('Este jugador no está en Jugadores.'), { code: 'no-roster' });
    const key = newLinkKey();
    db.rosterLocks ||= {};
    db.rosterLocks[id] = { key, at: Date.now(), by: this.actor?.uid || '', byName: this.actor?.name || '' };
    const rows = Object.entries(db.players || {}).map(([pid, row]) => ({ id: pid, ...row }));
    const targets = linkKeyTargets(rows, id, key, todayISO());
    for (const pid of targets) db.players[pid].linkKey = key;
    this._save(db);
    return { key, updated: targets.length, missed: 0 };
  }
  setGuestLink(rosterId, linkKey) {
    this._guestLink = { id: String(rosterId || ''), key: String(linkKey || '') };
  }
  listenAsGuest(rosterId, shareToken = '', linkKey = '') {
    this.setGuestLink(rosterId, linkKey);
    this._emit();
  }
  /** v245: organizadores que suspendieron a la ficha del link (demo: se leen directo). */
  guestBlockedUids() {
    const id = this._guestLink?.id || '';
    if (!id || this.actor?.uid) return [];
    return activeSuspenderUids(Object.values(this._load().rosterSuspensions || {}), id);
  }
  /** Sin sesión: el link de una ficha reseteada sin la clave vigente. */
  get linkInvalid() {
    const link = this._guestLink;
    if (!link?.id || this.actor?.uid) return false;
    const lock = this._load().rosterLocks?.[link.id];
    return !!lock && lock.key !== link.key;
  }
  shareOrganizer(token) {
    const id = String(token || '').trim();
    const row = this._load().shareTokens?.[id];
    return row?.uid ? { uid: row.uid, name: row.name || '', token: id } : null;
  }
  async ensureShareToken(uid, name) {
    const owner = String(uid || '').trim();
    const label = String(name || '').trim().replace(/\s+/g, ' ').slice(0, 40);
    if (!owner || !label) return '';
    const db = this._load();
    db.shareTokens ||= {};
    const found = Object.entries(db.shareTokens).find(([, row]) => row.uid === owner);
    if (found) return found[0];
    const token = newShareToken();
    db.shareTokens[token] = { uid: owner, name: label, createdAt: Date.now() };
    this._save(db);
    return token;
  }
  async selfCancel(playerId, now = Date.now()) {
    const db = this._load();
    const player = db.players[playerId];
    if (!player) return;
    const match = db.matches[player.matchId] || {};
    if (!canSelfCancel(player, match, now)) {
      throw Object.assign(new Error('Avisale al organizador para bajarte.'), { code: 'too-late' });
    }
    this._chargeSignupRate(db, player.rosterId || playerId, now);
    this._queueSignupPing(db, 'baja', { id: playerId, ...player }, match);
    this._queueDropNotice(db, [{ id: playerId, ...player }], player, { id: player.matchId, ...match }, player.rosterId);
    this._pushLogs(db, [selfMoveEntry({ id: player.matchId, ...match }, this._venuesOf(db), { id: playerId, ...player }, {
      type: 'se bajó',
      detail: 'Anuló su lugar',
      actorName: player.name,
      rosterId: player.rosterId || '',
      guest: true,
      shareToken: '',
    })]);
    // v248: igual que en Firebase: sin sesión, el confirmado que anula el día del partido resta 0,5.
    const drop = this.actor?.uid ? null : selfDropEntry({ playerId, player, match: { id: player.matchId, ...match }, decision: selfDropPenalty({ player, match, now }), now });
    if (drop) {
      db.behavior ||= {};
      if (!db.behavior[drop.docId]) db.behavior[drop.docId] = drop.entry;
    }
    this._save(db);
    await this.deletePlayer(playerId, { skipLog: true });
  }
  async confirmSelf(playerId) {
    const player = this._load().players[playerId];
    if (!player?.tentative) return null;
    const pending = isSelfPending(player);
    await this.clearTentative(playerId, { accepted: true, ficha: this._load().roster?.[player.rosterId] || null });
    if (!pending) return null;
    const db = this._load();
    const match = { id: player.matchId, ...(db.matches[player.matchId] || {}) };
    this._queueSignupPing(db, 'confirmado', { id: playerId, ...player }, match);
    this._save(db);
    return { player: { id: playerId, ...player }, match };
  }
  /** v314: pasa a «a confirmar» a un jugador ya agregado (titular o en espera). El pago no se toca. */
  async markHold(playerId) {
    const db = this._load();
    const player = db.players[playerId];
    if (!player || !canMarkHold(player)) return false;
    const now = Date.now();
    player.tentative = true;
    player.tentativeAt = now;
    player.updatedAt = now;
    const match = db.matches[player.matchId];
    this._pushLogs(db, [partidoEntry(this._actor(), match ? { id: player.matchId, ...match } : { id: player.matchId }, this._venuesOf(db), {
      type: 'a confirmar',
      ...playerLogFields({ id: playerId, ...player }, this._matesOf(db, player.matchId), this._logRoster(db)),
      detail: player.waiting === true ? 'Marcado como a confirmar (en lista de espera)' : 'Marcado como a confirmar',
    })]);
    this._save(db);
    return true;
  }
  async rejectSelf(playerId, opts = {}) {
    const db = this._load();
    const player = db.players[playerId];
    if (!isHoldPending(player)) return;
    const match = db.matches[player.matchId] || {};
    this._pushLogs(db, [selfMoveEntry({ id: player.matchId, ...match }, this._venuesOf(db), { id: playerId, ...player }, {
      type: 'rechazó',
      detail: 'Rechazó la anotación',
      actorName: this._actor().name,
      actorUid: this._actor().uid,
    }, { mates: this._matesOf(db, player.matchId), roster: this._logRoster(db) })]);
    this._save(db);
    // v314: con logOnly solo queda el registro; la baja (con saldo a favor) la hace suspendRemoveWithCredit.
    if (opts?.logOnly === true) return;
    await this.deletePlayer(playerId, { skipLog: true });
  }
  _dropFromTeams(db, matchId, playerId) {
    const match = db.matches[matchId];
    if (!match?.teams || !playerId) return;
    const next = dropPlayer(match.teams, playerId);
    if (next.changed) match.teams = next.teams;
  }
  async setTeams(id, teams, who) {
    const rec = teamsRecord(teams);
    if (!rec.ok) throw Object.assign(new Error(rec.error), { code: 'invalid-teams' });
    const db = this._load();
    const match = db.matches[id];
    if (!match) return;
    match.teams = rec.teams;
    match.updatedBy = who || match.updatedBy;
    match.updatedAt = Date.now();
    this._save(db);
  }
  async adjustScore(id, side, delta, who) {
    const db = this._load();
    const match = db.matches[id];
    if (!match) return;
    match.score = scoreRecord(bumpScore(match.score, side, delta)).score;
    match.updatedBy = who || match.updatedBy;
    match.updatedAt = Date.now();
    this._save(db);
  }
  async adjustGoals(playerId, delta) {
    const db = this._load();
    const player = db.players[playerId];
    if (!player) return;
    player.goals = bumpGoals(player.goals, delta);
    player.updatedAt = Date.now();
    this._save(db);
  }
  async setAttendance(id, answer) {
    const db = this._load();
    const player = db.players[id];
    if (!player || player.waiting === true || player.noPlay === true) return;
    const now = Date.now();
    const yes = answer === 'si';
    if (yes) {
      player.confirmed = 'si';
      player.confirmedAt = now;
    } else {
      delete player.confirmed;
      delete player.confirmedAt;
    }
    player.updatedAt = now;
    if (player.confirmToken) {
      db.confirmations ||= {};
      const card = db.confirmations[player.confirmToken] || { playerId: id, matchId: player.matchId, name: player.name };
      if (yes) {
        card.confirmed = 'si';
        card.confirmedAt = now;
      } else {
        delete card.confirmed;
        delete card.confirmedAt;
      }
      db.confirmations[player.confirmToken] = card;
    }
    this._save(db);
  }
  async setInGoal(playerId, on) {
    const db = this._load();
    const player = db.players[playerId];
    if (!player) return;
    const now = Date.now();
    if (on === true) {
      const keep = player.inGoal === true && Number.isFinite(Number(player.inGoalAt));
      if (!keep) {
        const mates = Object.values(db.players).filter((row) => row !== player && row.matchId === player.matchId);
        player.inGoalAt = nextInGoalAt(mates, now);
      }
      player.inGoal = true;
    } else {
      player.inGoal = false;
      delete player.inGoalAt;
    }
    player.updatedAt = now;
    this._save(db);
  }
  async updatePlayer(id, data) {
    const db = this._load(); if (!db.players[id]) return;
    const player = db.players[id];
    const players = dbPlayers(db);
    const self = players.find((row) => row.id === id);
    const mates = players.filter((row) => row.matchId === player.matchId);
    refuseGuestHost(mates, data, player);
    if (playerPatchEditsIdentity(data, player) && !canEditPlayer(player, this.actor)) throw editLockedError();
    if (playerPatchEditsIdentity(data, player)) {
      refuseDuplicate(mates, identityAfterEdit(player, data), id);
    }
    const sync = sameDayPromoGuestEditPatches({ player: self, patch: data || {}, players, matches: dbMatches(db) });
    assertPromoGuestEdits(players, sync, this.actor);
    const oldKey = sync.length ? personKey(self, players) : '';
    const { phone, ...rest } = data || {};
    applySignupPatch(rest);
    if (typeof rest.name === 'string') rest.name = cleanPersonName(rest.name);
    const now = Date.now();
    Object.assign(player, rest, { updatedAt: now });
    delete player.phone;
    if ('phone' in (data || {})) {
      const visible = typeof data.phoneShared === 'boolean' ? data.phoneShared : undefined;
      writeContact(db, 'players', id, phone, player, player.addedByUid || this.actor?.uid || '', visible);
    }
    if (data?.waiting === true || data?.noPlay === true) this._dropFromTeams(db, player.matchId, id);
    for (const item of sync) {
      const row = db.players[item.id];
      if (!row) continue;
      Object.assign(row, item.patch, { updatedAt: now });
    }
    this._save(db);
    if (!oldKey) return;
    const preview = dbPlayers(db);
    const fresh = preview.find((row) => row.id === id);
    const newKey = personKey(fresh, preview);
    if (newKey && newKey !== oldKey) await this.moveCredit(oldKey, newKey, fresh?.name || '');
  }
  async setPayment(id, input, who, options) {
    const rec = paymentRecord(input, who);
    if (!rec.ok) throw Object.assign(new Error(rec.error), { code: 'invalid-payment' });
    const before = this._load().players[id];
    await this.updatePlayer(id, rec.patch);
    if (input?.freePlay === true && before?.specialPrice != null) await this.setSpecialPrice(id, null, who);
    else if ('specialPrice' in input && input.specialPrice !== before?.specialPrice) await this.setSpecialPrice(id, input.specialPrice, who);
    else if ('freePlay' in rec.patch) await this.refreshDue(id);
    if (options?.log === false) return;
    const db = this._load();
    this._logPayment(db, before ? { id, ...before } : null, db.players[id] ? { id, ...db.players[id] } : null);
    if (paymentLines(before, db.players[id]).length) this._save(db);
  }
  async setSpecialPrice(id, amount, who) {
    const next = amount === null || amount === undefined || amount === '' ? null : Math.round(Number(amount));
    if (next !== null && (!Number.isInteger(next) || next < 0 || next > 1_000_000_000)) {
      throw Object.assign(new Error('Valor de promo especial inválido.'), { code: 'invalid-payment' });
    }
    const patch = { specialPrice: next, ...(next !== null ? { freePlay: false } : {}), paidUpdatedBy: String(who || ''), paidUpdatedAt: Date.now() };
    await this.updatePlayer(id, patch);
    await this.refreshDue(id);
  }
  async savePayBatch(batch) {
    const uid = String(this.actor?.uid || '').trim();
    if (!uid) return '';
    const payload = JSON.stringify({ payments: batch?.payments || [], credits: batch?.credits || [] });
    if (payload.length > 100000) return '';
    const db = this._load();
    db.payBatches ||= {};
    let at = Date.now();
    while (db.payBatches[`${uid}_${at}`]) at += 1;
    const id = `${uid}_${at}`;
    db.payBatches[id] = { ownerUid: uid, at, payload };
    this._save(db);
    return id;
  }
  async deletePayBatch(id) {
    const db = this._load();
    if (!db.payBatches?.[id]) return;
    delete db.payBatches[id];
    this._save(db);
  }
  /** v349: saldo a favor de una persona con un organizador, leído directo (también el de otro organizador). */
  async readCreditAmount(personKey, organizerUid) {
    const id = creditDocId(personKey, organizerUid);
    if (!id) return 0;
    return Number(this._load().credits?.[id]?.amount) || 0;
  }
  /**
   * v349: anular un pago en un solo paso (modo demo): saldos (+ creditHistory), pagos, registro
   * «Anulado» y el borrado del recuerdo payBatches se aplican sobre una copia y se guardan juntos.
   */
  async commitAnnul({ moves = [], writes = [], logs = [], batchId = '', who = '' } = {}) {
    const db = structuredClone(this._load());
    db.credits ||= {};
    db.creditHistory ||= {};
    const annulWrite = (writes || []).map((w) => (w?.id && db.players[w.id] ? { id: w.id, ...db.players[w.id] } : null)).find(Boolean) || null;
    const annulMatch = annulWrite && db.matches[annulWrite.matchId] ? { id: annulWrite.matchId, ...db.matches[annulWrite.matchId] } : null;
    const full = (moves || []).filter((move) => move && roundARS(move.delta)).map((move) => ({
      ...move,
      reason: 'Anulación de pago',
      match: annulMatch,
      rosterId: move.rosterId || annulWrite?.rosterId || '',
    }));
    for (const group of groupCreditMoves(full, who)) {
      const prev = Number(db.credits[group.id]?.amount) || 0;
      const next = nextCredit(prev, group.delta);
      if (!next.ok) throw Object.assign(new Error(next.error), { code: 'invalid-credit' });
      if (next.amount <= 0) delete db.credits[group.id];
      else db.credits[group.id] = { personKey: group.personKey, organizerUid: group.organizerUid, organizerName: group.organizerName, name: group.name, amount: next.amount, updatedAt: Date.now(), updatedBy: String(who || '').slice(0, 40) };
      for (const move of group.moves) {
        const entry = creditHistoryEntry({ ...move, personKey: group.personKey, organizerUid: group.organizerUid, organizerName: group.organizerName, name: String(move.name || '').trim().slice(0, 60) }, this._actor());
        if (entry) db.creditHistory[rid()] = entry;
      }
    }
    const due = [];
    for (const write of writes || []) {
      if (!write?.id) continue;
      const rec = paymentRecord(write.input, who);
      if (!rec.ok) throw Object.assign(new Error(rec.error), { code: 'invalid-payment' });
      if (!db.players[write.id]) continue;
      db.players[write.id] = { ...db.players[write.id], ...rec.patch, updatedAt: Date.now() };
      due.push(write);
    }
    for (const line of logs || []) {
      const player = line?.playerId && db.players[line.playerId] ? { id: line.playerId, ...db.players[line.playerId] } : null;
      if (!player || !line.entry?.type) continue;
      const match = db.matches[player.matchId] ? { id: player.matchId, ...db.matches[player.matchId] } : { id: player.matchId };
      this._pushLogs(db, [pagoEntry(this._actor(), match, this._venuesOf(db), player, this._matesOf(db, player.matchId), line.entry, undefined, this._logRoster(db))]);
    }
    if (batchId && db.payBatches?.[batchId]) delete db.payBatches[batchId];
    this._save(db);
    for (const write of due) {
      const input = write.input;
      const row = this._load().players[write.id];
      if (input?.freePlay === true && row?.specialPrice != null) await this.setSpecialPrice(write.id, null, who);
      else if (input && 'specialPrice' in input && input.specialPrice !== row?.specialPrice) await this.setSpecialPrice(write.id, input.specialPrice, who);
      else if (row && 'freePlay' in (paymentRecord(input, who).patch || {})) await this.refreshDue(write.id);
    }
  }
  async logPlayerPago(playerId, line) {
    const db = this._load();
    const player = db.players[playerId];
    if (!player || !line?.type) return;
    const match = db.matches[player.matchId] ? { id: player.matchId, ...db.matches[player.matchId] } : { id: player.matchId };
    this._pushLogs(db, [pagoEntry(this._actor(), match, this._venuesOf(db), { id: playerId, ...player }, this._matesOf(db, player.matchId), line, undefined, this._logRoster(db))]);
    this._save(db);
  }
  async adjustCredit(input, who) {
    const id = creditDocId(input?.personKey, input?.organizerUid);
    if (!id) throw Object.assign(new Error('Falta el jugador o el organizador.'), { code: 'invalid-credit' });
    const db = this._load();
    db.credits ||= {};
    const prev = Number(db.credits[id]?.amount) || 0;
    const next = nextCredit(prev, input?.delta);
    if (!next.ok) throw Object.assign(new Error(next.error), { code: 'invalid-credit' });
    if (next.amount <= 0) delete db.credits[id];
    else {
      db.credits[id] = {
        personKey: String(input.personKey).trim(),
        organizerUid: String(input.organizerUid).trim(),
        organizerName: String(input.organizerName || who || '').trim().replace(/\s+/g, ' ').slice(0, 40),
        name: String(input.name || '').trim().slice(0, 60),
        amount: next.amount,
        updatedAt: Date.now(),
        updatedBy: String(who || '').slice(0, 40),
      };
    }
    if (input?.skipHistory !== true) {
      db.creditHistory ||= {};
      const entry = creditHistoryEntry({
        ...input,
        organizerName: String(input.organizerName || who || '').trim().replace(/\s+/g, ' ').slice(0, 40),
      }, this._actor());
      if (entry) db.creditHistory[rid()] = entry;
    }
    this._save(db);
    return next.amount;
  }
  /**
   * v314: Guardar pago atómico (modo demo): saldos, pagos, pendientes y el recuerdo payBatches
   * se aplican sobre una copia y se guardan juntos; si algo falla no queda nada a medias.
   */
  async commitPaySave({ moves = [], writes = [], batch = null, who = '' } = {}) {
    const db = structuredClone(this._load());
    db.credits ||= {};
    db.creditHistory ||= {};
    for (const group of groupCreditMoves(moves, who)) {
      const prev = Number(db.credits[group.id]?.amount) || 0;
      const next = nextCredit(prev, group.delta);
      if (!next.ok) throw Object.assign(new Error(next.error), { code: 'invalid-credit' });
      if (next.amount <= 0) delete db.credits[group.id];
      else db.credits[group.id] = { personKey: group.personKey, organizerUid: group.organizerUid, organizerName: group.organizerName, name: group.name, amount: next.amount, updatedAt: Date.now(), updatedBy: String(who || '').slice(0, 40) };
      for (const move of group.moves) {
        if (move?.skipHistory === true) continue;
        const entry = creditHistoryEntry({ ...move, personKey: group.personKey, organizerUid: group.organizerUid, organizerName: group.organizerName, name: String(move.name || '').trim().slice(0, 60) }, this._actor());
        if (entry) db.creditHistory[rid()] = entry;
      }
    }
    const logs = [];
    for (const write of writes || []) {
      if (!write?.id || !db.players[write.id]) continue;
      if (write.kind === 'awaiting') {
        db.players[write.id] = { ...db.players[write.id], awaiting: write.awaiting, updatedAt: Date.now() };
        continue;
      }
      const rec = paymentRecord(write.input, who);
      if (!rec.ok) throw Object.assign(new Error(rec.error), { code: 'invalid-payment' });
      const before = { id: write.id, ...db.players[write.id] };
      db.players[write.id] = { ...db.players[write.id], ...rec.patch, updatedAt: Date.now() };
      logs.push([before, { id: write.id, ...db.players[write.id] }]);
    }
    let batchId = '';
    const uid = String(this.actor?.uid || '').trim();
    if (batch && uid) {
      const payload = JSON.stringify({ payments: batch.payments || [], credits: batch.credits || [] });
      if (payload.length <= 100000) {
        db.payBatches ||= {};
        let at = Date.now();
        while (db.payBatches[`${uid}_${at}`]) at += 1;
        batchId = `${uid}_${at}`;
        db.payBatches[batchId] = { ownerUid: uid, at, payload };
      }
    }
    for (const [before, after] of logs) this._logPayment(db, before, after);
    this._save(db);
    return { batchId };
  }
  async listCreditHistory({ organizerUid, personKeys = [], limit = CREDIT_HISTORY_PAGE, cursor = null } = {}) {
    const uid = String(organizerUid || '').trim();
    const keys = new Set((Array.isArray(personKeys) ? personKeys : [personKeys]).map((k) => String(k || '').trim()).filter(Boolean));
    if (!uid || !keys.size) return { items: [], hasMore: false, cursor: null };
    const db = this._load();
    const all = Object.entries(db.creditHistory || {})
      .map(([id, row]) => ({ id, ...row }))
      .filter((row) => row.organizerUid === uid && keys.has(String(row.personKey || '').trim()))
      .sort((a, b) => (b.at || 0) - (a.at || 0) || String(b.id).localeCompare(String(a.id)));
    const start = typeof cursor === 'number' && cursor > 0 ? cursor : 0;
    const pageSize = Math.max(1, Math.min(Number(limit) || CREDIT_HISTORY_PAGE, 50));
    const slice = all.slice(start, start + pageSize);
    const nextStart = start + slice.length;
    return {
      items: slice,
      hasMore: nextStart < all.length,
      cursor: nextStart < all.length ? nextStart : null,
    };
  }
  async moveCredit(oldKey, newKey, name) {
    const from = String(oldKey || '').trim();
    const to = String(newKey || '').trim();
    if (!from || !to || from === to) return;
    const db = this._load();
    db.credits ||= {};
    const moving = Object.entries(db.credits).filter(([, row]) => row?.personKey === from);
    for (const [id, row] of moving) {
      const nextId = creditDocId(to, row.organizerUid);
      if (!nextId) continue;
      const prev = nextId === id ? 0 : (Number(db.credits[nextId]?.amount) || 0);
      const next = nextCredit(prev, row.amount);
      if (!next.ok) throw Object.assign(new Error(next.error), { code: 'invalid-credit' });
      if (next.amount <= 0) delete db.credits[nextId];
      else {
        db.credits[nextId] = {
          personKey: to,
          organizerUid: row.organizerUid,
          organizerName: row.organizerName || '',
          name: String(name || row.name || '').trim().slice(0, 60),
          amount: next.amount,
          updatedAt: Date.now(),
          updatedBy: row.updatedBy || '',
        };
      }
      if (nextId !== id) delete db.credits[id];
    }
    this._save(db);
  }
  async markTransferReceived(id, who) {
    const player = this._load().players[id];
    if (!player) throw new Error('Jugador inexistente');
    const rec = receivePendingTransfer(player, who);
    if (!rec.ok) throw Object.assign(new Error(rec.error), { code: 'invalid-payment' });
    const before = { id, ...player };
    await this.updatePlayer(id, rec.patch);
    const db = this._load();
    this._logPayment(db, before, db.players[id] ? { id, ...db.players[id] } : null);
    if (paymentLines(before, db.players[id]).length) this._save(db);
  }
  async recordCreditLoad({ match, player, amount, solo }) {
    const money = Math.round(Number(amount) * 100) / 100;
    if (!(money > 0)) return;
    const db = this._load();
    const saved = !solo && match?.id ? (db.matches[match.id] || match) : null;
    const mates = saved ? this._matesOf(db, saved.id) : [];
    this._pushLogs(db, [pagoEntry(this._actor(), saved ? { id: saved.id || match.id, ...saved } : null, this._venuesOf(db), player, mates, {
      type: 'crédito cargado', method: 'credito', amount: money, solo: solo === true,
    }, undefined, this._logRoster(db))]);
    this._save(db);
  }
  async recordCreditReturn({ player, amount }) {
    const money = Math.round(Number(amount) * 100) / 100;
    if (!(money > 0)) return;
    const db = this._load();
    this._pushLogs(db, [pagoEntry(this._actor(), null, this._venuesOf(db), player, [], {
      type: 'devolución de crédito', method: 'credito', amount: money, solo: true,
    }, undefined, this._logRoster(db))]);
    this._save(db);
  }
  async setWaitOrders(updates) {
    const db = this._load(); const now = Date.now();
    for (const u of updates || []) {
      if (!db.players[u.id]) continue;
      db.players[u.id].waitOrder = u.waitOrder;
      db.players[u.id].updatedAt = now;
    }
    this._save(db);
  }
  async setAutoDropTargets(id, ids) {
    const clean = Array.isArray(ids) ? [...new Set(ids.map((x) => String(x || '').trim()).filter(Boolean))] : [];
    await this.updatePlayer(id, { autoDropPlayerIds: clean.length ? clean : null });
  }
  async promoteFromWaiting(id) {
    const db = this._load();
    const before = db.players[id];
    const wasWaiting = before?.waiting === true;
    const list = (name, srcDb = db) => Object.entries(srcDb[name] || {}).map(([key, row]) => ({ id: key, ...row }));
    const targets = wasWaiting && before ? resolveAutoDropTargets({ id, ...before }, list('players'), list('matches')) : [];
    if (wasWaiting) {
      refuseOverlap({
        person: { id, ...before },
        match: { id: before.matchId, ...(db.matches[before.matchId] || {}) },
        players: list('players'),
        matches: list('matches'),
        roster: list('roster'),
        ignorePlayerIds: before.autoDropPlayerIds || [],
      }, false);
    }
    await this.updatePlayer(id, { waiting: false, waitOrder: null, rosterAt: Date.now(), autoDropPlayerIds: null, ...promotedByPatch(before, this._actor()) });
    if (!wasWaiting) return { dropped: [], transferred: 0, credited: 0 };
    const snap = this._load();
    const row = snap.players[id];
    if (!row) return { dropped: [], transferred: 0, credited: 0 };
    const match = snap.matches[row.matchId] ? { id: row.matchId, ...snap.matches[row.matchId] } : { id: row.matchId };
    const venues = this._venuesOf(snap);
    this._pushLogs(snap, [partidoEntry(this._actor(), match, venues, {
      type: 'pasó de lista de espera al partido',
      ...playerLogFields({ id, ...row }, this._matesOf(snap, row.matchId), this._logRoster(snap)),
      detail: '',
    })]);
    this._save(snap);
    const promotedLabel = autoDropMatchLabel(match, venues);
    const dropped = [];
    for (const target of targets) {
      if (!this._load().players[target.player.id]) continue;
      await this.deletePlayer(target.player.id, { logDetail: `Baja automática al subir a ${promotedLabel}` });
      dropped.push(target);
    }
    let transferred = 0;
    let credited = 0;
    if (dropped.length) {
      const afterDb = this._load();
      const promotedNow = afterDb.players[id] ? { id, ...afterDb.players[id] } : { id, ...row };
      const remainingPlayers = list('players', afterDb);
      const allMatches = list('matches', afterDb);
      const rosterList = list('roster', afterDb);
      const prices = afterDb.settings?.prices || null;
      const plan = planAutoDropPayment({
        promotedPlayer: promotedNow,
        promotedMatch: match,
        droppedTargets: dropped,
        remainingPlayers,
        matches: allMatches,
        prices,
        roster: rosterList,
        actor: this._actor(),
        venues: this._venuesOf(afterDb),
      });
      if (plan.paymentInput) {
        await this.setPayment(id, plan.paymentInput, this._actor().name);
        transferred = plan.toApply;
      }
      if (plan.creditPlan && plan.creditPlan.organizerUid) {
        const key = personKey(promotedNow, remainingPlayers);
        if (key) {
          await this.adjustCredit({
            personKey: key,
            organizerUid: plan.creditPlan.organizerUid,
            organizerName: plan.creditPlan.organizerName,
            name: promotedNow.name,
            rosterId: promotedNow.rosterId || '',
            delta: plan.creditPlan.amount,
            reason: plan.creditPlan.reason,
            match,
          }, this._actor().name);
          credited = plan.creditPlan.amount;
        }
      }
    }
    await this.refreshDue(id);
    return { dropped: dropped.map((t) => t.player.id), transferred, credited, freed: freedSpotsAfterAutoDrop(dropped) };
  }
  async moveToWaiting(id, order) {
    const before = this._load().players[id];
    const wasMain = !!before && before.waiting !== true;
    await this.updatePlayer(id, { waiting: true, waitOrder: order, rosterAt: null });
    if (!wasMain) return;
    const db = this._load();
    const row = db.players[id];
    if (!row) return;
    const match = db.matches[row.matchId];
    this._pushLogs(db, [partidoEntry(this._actor(), match ? { id: row.matchId, ...match } : { id: row.matchId }, this._venuesOf(db), {
      type: 'pasó a lista de espera',
      ...playerLogFields({ id, ...row }, this._matesOf(db, row.matchId), this._logRoster(db)),
      detail: '',
    })]);
    this._save(db);
    await this.refreshDue(id, { id, ...row });
  }
  async setNoPlay(id, on) {
    const next = on === true;
    const cur = this._load().players[id];
    if (!cur || (cur.noPlay === true) === next) return;
    await this.updatePlayer(id, { noPlay: next });
    const db = this._load();
    const row = db.players[id];
    if (!row) return;
    const match = db.matches[row.matchId];
    this._pushLogs(db, [partidoEntry(this._actor(), match ? { id: row.matchId, ...match } : { id: row.matchId }, this._venuesOf(db), {
      type: next ? 'no jugó pero pagó' : 'volvió al partido',
      ...playerLogFields({ id, ...row }, this._matesOf(db, row.matchId), this._logRoster(db)),
      detail: '',
    })]);
    this._save(db);
  }
  async clearTentative(id, opts = {}) {
    const player = this._load().players[id];
    await this.updatePlayer(id, { tentative: null, tentativeAt: null, ...acceptedByPatch(player, this._actor(), opts), ...(opts?.accepted === true && isSelfPending(player) ? fichaPhonePatch(player, opts.ficha) : {}) });
    if (!isSelfPending(player)) return;
    const db = this._load();
    const match = db.matches[player.matchId] || {};
    this._pushLogs(db, [selfMoveEntry({ id: player.matchId, ...match }, this._venuesOf(db), { id, ...player }, {
      type: 'aceptó',
      detail: 'Aceptó la anotación',
      actorName: this._actor().name,
      actorUid: this._actor().uid,
    }, { mates: this._matesOf(db, player.matchId), roster: this._logRoster(db) })]);
    this._save(db);
    await this.refreshDue(id);
  }
  async ensureConfirmToken(id) {
    const p = this._load().players[id];
    if (!p) throw new Error('Jugador inexistente');
    if (p.confirmToken) return p.confirmToken;
    const token = newConfirmToken();
    await this.updatePlayer(id, { confirmToken: token });
    return token;
  }
  /** v249: igual que en Firebase: quien manda el link queda en la tarjeta (sentByUid). */
  async markConfirmSender(playerId, knownToken = '') {
    const uid = this.actor?.uid || '';
    if (!uid) return;
    const db = this._load();
    const token = db.players?.[playerId]?.confirmToken || knownToken;
    if (!token) return;
    db.confirmations ||= {};
    if (db.confirmations[token]?.sentByUid === uid) return;
    db.confirmations[token] = { ...(db.confirmations[token] || {}), sentByUid: uid };
    this._save(db);
  }
  async markReminderSent(id) {
    await this.updatePlayer(id, { reminderSentAt: Date.now() });
  }
  /** v258: la fila del mismo jugador en otro partido del día. */
  async markReminderSentAlso(id) {
    await this.markReminderSent(id);
  }
  /** v310: baja por suspensión con pago a crédito en una sola operación idempotente (demo). */
  async suspendRemoveWithCredit(id, { match = null, creditInput = null, who = '' } = {}) {
    const db = this._load();
    const player = db.players?.[id];
    if (!player) return { removed: false, credited: 0 };
    const histId = `susp_${String(id).slice(0, 74)}`;
    let credited = 0;
    if (creditInput && Number(creditInput.delta) > 0 && !db.creditHistory?.[histId]) {
      const serverPaid = paidAmountToCredit(player);
      const amount = serverPaid > 0 ? Math.min(Number(creditInput.delta), serverPaid) : Number(creditInput.delta);
      const creditId = creditDocId(creditInput.personKey, creditInput.organizerUid);
      if (amount > 0 && creditId) {
        db.credits ||= {};
        const prev = Number(db.credits[creditId]?.amount) || 0;
        const next = nextCredit(prev, amount);
        if (!next.ok) throw Object.assign(new Error(next.error), { code: 'invalid-credit' });
        db.credits[creditId] = {
          personKey: String(creditInput.personKey).trim(),
          organizerUid: String(creditInput.organizerUid).trim(),
          organizerName: String(creditInput.organizerName || who || '').trim().slice(0, 40),
          name: String(creditInput.name || player.name || '').trim().slice(0, 60),
          amount: next.amount,
          updatedAt: Date.now(),
          updatedBy: String(who || '').slice(0, 40),
        };
        const entry = creditHistoryEntry({
          ...creditInput,
          delta: amount,
          match: match || (db.matches?.[player.matchId] ? { id: player.matchId, ...db.matches[player.matchId] } : null),
        }, this._actor());
        if (entry) {
          db.creditHistory ||= {};
          db.creditHistory[histId] = entry;
        }
        credited = amount;
      }
    }
    this._save(db);
    await this.deletePlayer(id);
    return { removed: true, credited };
  }
  async deletePlayer(id, opts = {}) {
    const db = this._load();
    const player = db.players[id];
    if (player) {
      if (opts.skipLog !== true) {
        const mates = this._matesOf(db, player.matchId);
        const match = db.matches[player.matchId];
        this._pushLogs(db, [partidoEntry(this._actor(), match ? { id: player.matchId, ...match } : { id: player.matchId }, this._venuesOf(db), {
          type: 'baja',
          ...playerLogFields({ id, ...player }, mates, this._logRoster(db)),
          detail: opts.logDetail != null ? String(opts.logDetail) : (player.noPlay === true ? 'Sin devolver el crédito' : (player.waiting === true ? 'En la lista de espera' : '')),
        })]);
      }
      this._dropFromTeams(db, player.matchId, id);
    }
    delete db.players[id];
    ensureContacts(db);
    delete db.contacts.players[id];
    this._save(db);
    if (player && player.waiting !== true) await this.refreshDueAfterExit({ id, ...player });
  }
  _rosterPhone(db, id) {
    return db.contacts?.roster?.[id]?.phone || db.roster?.[id]?.phone || '';
  }
  _joinRoster(db, id, data) {
    const cur = db.roster[id];
    if (!cur) return '';
    const uid = this.actor?.uid || '';
    const now = Date.now();
    // v249: lo que escribió queda como su nombre y apodo. La agenda del otro no cambia.
    // Si ya era suya (se juntan dos fichas del mismo organizador), se edita como siempre.
    const already = !!uid && rosterHolderIds(cur).includes(uid);
    let name = '';
    if (already || !uid) {
      const change = {};
      if (cleanPersonName(data?.name)) change.name = cleanPersonName(data.name);
      if (data && 'shortName' in data) change.shortName = data.shortName;
      const plan = rosterNamePlan(cur, uid, change, this.actor);
      applyNamePlan(cur, plan, data && 'shortName' in data);
      name = cleanPersonName(change.name || '');
    } else {
      const entry = rosterLinkEntry(cur, uid, data);
      name = cleanPersonName(entry.name);
      if (name) cur.names = { ...(cur.names || {}), [uid]: { name, shortName: entry.shortName || '' } };
    }
    cur.holders = withHolder(cur, uid);
    cur.updatedAt = now;
    const contact = ensureContacts(db).roster[id];
    if (contact && uid) {
      const readers = new Set([...(contact.readers || []), contact.ownerUid, uid].filter(Boolean));
      contact.readers = [...readers];
    }
    const patches = mergePlayerPatches(
      name ? rosterNamePatches(rosterPlayers(db), id, name, this.actor) : [],
      data && 'shortName' in data ? planShortPatches(rosterPlayers(db), id, data.shortName, this.actor, { mode: 'own' }) : [],
    );
    applyRosterNamePatches(db, patches, now);
    return id;
  }
  _absorbRoster(db, fromId, intoId, data) {
    if (!db.roster[fromId] || !db.roster[intoId] || fromId === intoId) return intoId;
    // v306: un nombre automático de invitado no pisa el nombre agendado.
    data = keptMergeData(db.roster[intoId], data, this.actor).data;
    const name = cleanPersonName(data?.name ?? rosterNameFor(db.roster[intoId], this.actor?.uid).name);
    this._joinRoster(db, intoId, data);
    const now = Date.now();
    for (const player of Object.values(db.players || {})) {
      if (player?.rosterId !== fromId) continue;
      player.rosterId = intoId;
      if (name) Object.assign(player, { name }, guestAutoOffPatch(player, name));
      player.updatedAt = now;
    }
    const into = db.roster[intoId];
    const phone = this._rosterPhone(db, intoId);
    const key = personKey({ id: intoId, rosterId: intoId, phone, phoneKey: into?.phoneKey || '' }, []);
    const fromKey = `r:${fromId}`;
    if (key && key !== fromKey) {
      db.credits ||= {};
      const moving = Object.entries(db.credits).filter(([, row]) => row?.personKey === fromKey);
      for (const [cid, row] of moving) {
        const nextId = creditDocId(key, row.organizerUid);
        if (!nextId) continue;
        const prev = nextId === cid ? 0 : (Number(db.credits[nextId]?.amount) || 0);
        const next = nextCredit(prev, row.amount);
        if (next.amount <= 0) delete db.credits[nextId];
        else db.credits[nextId] = { ...row, personKey: key, amount: next.amount, name: name || row.name || '', updatedAt: now };
        if (nextId !== cid) delete db.credits[cid];
      }
    }
    delete db.roster[fromId];
    ensureContacts(db);
    delete db.contacts.roster[fromId];
    db.rosterNotes ||= {};
    for (const [key, row] of Object.entries(db.rosterNotes)) {
      if (row?.rosterId !== fromId) continue;
      const nextKey = rosterNoteDocId(intoId, row.ownerUid);
      const existing = db.rosterNotes[nextKey];
      const prev = existing?.notes || [];
      const seen = new Set(prev.map((note) => note.id));
      const notes = [...prev];
      for (const note of row.notes || []) {
        if (seen.has(note.id)) continue;
        notes.push(note);
      }
      db.rosterNotes[nextKey] = rosterNoteDoc(row.ownerUid, intoId, notes, keptPlayerNote(existing?.playerNote, row.playerNote));
      if (nextKey !== key) delete db.rosterNotes[key];
    }
    return intoId;
  }

  async mergeRoster(keepId, dropId, { name, phone, paymentChoices } = {}) {
    const db = this._load();
    const keep = db.roster[keepId] ? { ...db.roster[keepId], id: keepId, phone: this._rosterPhone(db, keepId) } : null;
    const drop = db.roster[dropId] ? { ...db.roster[dropId], id: dropId, phone: this._rosterPhone(db, dropId) } : null;
    const players = dbPlayers(db);
    const matches = dbMatches(db);
    const credits = Object.entries(db.credits || {}).map(([id, row]) => ({ id, ...row }));
    const keepLocked = !!db.rosterLocks?.[keepId];
    const dropLocked = !!db.rosterLocks?.[dropId];
    const overlaps = overlapMatches(keepId, dropId, players, matches);
    const keepContact0 = (ensureContacts(db).roster || {})[keepId];
    const dropContact0 = (ensureContacts(db).roster || {})[dropId];
    const plan = mergeRosterPlan({
      keep, drop, name, phone, actor: this.actor, players, matches, credits, overlaps, keepLocked, dropLocked, paymentChoices,
      keepContact: keepContact0, dropContact: dropContact0,
    });
    if (!plan.ok) throw Object.assign(new Error(plan.message), { code: plan.code, matches: plan.matches });
    const now = Date.now();
    const uid = this.actor?.uid || '';
    const cur = db.roster[keepId];
    const change = {};
    if (plan.name) change.name = plan.name;
    if (plan.holders?.length) cur.holders = plan.holders.slice();
    if (plan.names) cur.names = { ...plan.names };
    if (plan.mergeFrom) cur.mergeFrom = plan.mergeFrom;
    const namePlan = rosterNamePlan(cur, uid, change, this.actor);
    if (plan.name) applyNamePlan(cur, namePlan, false);
    cur.updatedAt = now;
    const phones = plan.phonePlan || {};
    const dropContact = (db.contacts.roster || {})[dropId];
    if (phones.writeKeepChosen) {
      if (plan.phone && dropContact?.phone === plan.phone && !this._rosterPhone(db, keepId) && dropContact.ownerUid) {
        cur.phoneOwnerUid = dropContact.ownerUid;
      }
      writeContact(db, 'roster', keepId, plan.phone || '', cur, uid);
      const keepContact = (db.contacts.roster || {})[keepId];
      if (keepContact) {
        const readers = new Set([...(keepContact.readers || []), uid].filter(Boolean));
        keepContact.readers = [...readers];
      }
    } else if (phones.writeDropChosen && plan.phone) {
      writeContact(db, 'roster', dropId, plan.phone, { phoneOwnerUid: uid }, uid);
    }
    if (phones.leaveDropContact && dropContact) {
      const others = (plan.holders || []).filter((id) => id && id !== uid);
      const readers = new Set([...(dropContact.readers || []), dropContact.ownerUid, ...others].filter(Boolean));
      // Quienes veían el número del duplicado siguen como lectores de ese contacto.
      if (phones.dropReserved) {
        const reserved = rosterHolderIds(drop).filter((id) => id && id !== uid);
        dropContact.readers = [...new Set([...(dropContact.readers || []), dropContact.ownerUid, ...reserved].filter(Boolean))];
      } else {
        dropContact.readers = [...readers];
      }
    }
    if (!phones.leaveDropContact) {
      delete (db.contacts.roster || {})[dropId];
    }
    const namePatches = plan.name ? rosterNamePatches(rosterPlayers(db), keepId, plan.name, this.actor) : [];
    applyRosterNamePatches(db, namePatches, now);
    for (const { id, patch } of plan.playerPatches) {
      if (!db.players[id]) continue;
      Object.assign(db.players[id], patch, { updatedAt: now });
    }
    for (const { id, invitedBy, invitedByName } of plan.invitedByMoves) {
      if (!db.players[id]) continue;
      db.players[id].invitedBy = invitedBy;
      if (invitedByName) db.players[id].invitedByName = invitedByName;
      db.players[id].updatedAt = now;
    }
    for (const row of plan.playerDeletes) {
      this._dropFromTeams(db, row.matchId, row.id);
      if (row.confirmToken) {
        db.confirmations ||= {};
        delete db.confirmations[row.confirmToken];
      }
      delete db.players[row.id];
      ensureContacts(db);
      delete db.contacts.players[row.id];
    }
    db.credits ||= {};
    const grouped = new Map();
    for (const move of plan.creditMoves) {
      const prev = grouped.get(move.toId) || { ...move, amount: 0 };
      prev.amount += Number(move.amount) || 0;
      grouped.set(move.toId, prev);
      if (move.fromId && move.fromId !== move.toId) delete db.credits[move.fromId];
    }
    for (const [id, move] of grouped) {
      const prev = Number(db.credits[id]?.amount) || 0;
      const next = nextCredit(prev, move.amount);
      if (!next.ok) throw Object.assign(new Error(next.error), { code: 'invalid-credit' });
      if (next.amount <= 0) delete db.credits[id];
      else {
        db.credits[id] = {
          personKey: move.toKey,
          organizerUid: move.organizerUid,
          organizerName: move.organizerName || '',
          name: String(move.name || '').trim().slice(0, 60),
          amount: next.amount,
          updatedAt: now,
          updatedBy: move.updatedBy || '',
        };
      }
    }
    // v310: registrar en creditHistory el saldo transferido desde la ficha unida (drop).
    for (const move of plan.creditMoves) {
      if (move.fromDrop !== true || !(Number(move.amount) > 0)) continue;
      const entry = creditHistoryEntry({
        personKey: move.toKey,
        rosterId: keepId,
        organizerUid: move.organizerUid,
        organizerName: move.organizerName || '',
        name: plan.name || move.name || keep?.name || '',
        delta: Number(move.amount),
        reason: drop?.name ? `Saldo transferido por unión de ficha (${drop.name})` : 'Saldo transferido por unión de ficha',
      }, this._actor());
      if (entry) {
        db.creditHistory ||= {};
        db.creditHistory[rid()] = entry;
      }
    }
    db.rosterFriends ||= {};
    for (const [owner, docRow] of Object.entries(db.rosterFriends)) {
      if (!docRow?.lists) continue;
      db.rosterFriends[owner] = { ownerUid: owner, lists: mergeFriendLists(docRow.lists, keepId, dropId), updatedAt: now };
    }
    db.rosterNotes ||= {};
    for (const [key, row] of Object.entries(db.rosterNotes)) {
      if (row?.rosterId !== dropId) continue;
      const nextKey = rosterNoteDocId(keepId, row.ownerUid);
      const existing = db.rosterNotes[nextKey];
      const prev = existing?.notes || [];
      const seen = new Set(prev.map((note) => note.id));
      const notes = [...prev];
      for (const note of row.notes || []) {
        if (seen.has(note.id)) continue;
        notes.push(note);
      }
      db.rosterNotes[nextKey] = rosterNoteDoc(row.ownerUid, keepId, notes, keptPlayerNote(existing?.playerNote, row.playerNote));
      if (nextKey !== key) delete db.rosterNotes[key];
    }
    db.behavior ||= {};
    for (const [id, row] of Object.entries(db.behavior)) {
      if (row?.rosterId !== dropId) continue;
      const at = row.createdAt;
      const who = row.createdByUid || uid;
      const nextId = `${keepId}_${who}_${at}`;
      if (!db.behavior[nextId]) db.behavior[nextId] = { ...row, rosterId: keepId };
      if (nextId !== id) delete db.behavior[id];
    }
    db.rosterSuspensions ||= {};
    for (const [id, row] of Object.entries(db.rosterSuspensions)) {
      if (row?.rosterId !== dropId) continue;
      const who = row.ownerUid || uid;
      const nextId = suspensionDocId(keepId, who);
      if (!nextId) continue;
      if (!db.rosterSuspensions[nextId]) db.rosterSuspensions[nextId] = { ...row, rosterId: keepId, ownerUid: who };
      delete db.rosterSuspensions[id];
    }
    db.suspensionHistory ||= {};
    for (const [id, row] of Object.entries(db.suspensionHistory)) {
      if (row?.rosterId !== dropId) continue;
      const who = row.ownerUid || uid;
      const at = row.at;
      const nextId = `${keepId}_${who}_${at}`;
      db.suspensionHistory[nextId] = { ...row, rosterId: keepId };
      if (nextId !== id) delete db.suspensionHistory[id];
    }
    db.rosterRedirects ||= {};
    db.rosterRedirects[dropId] = { intoId: keepId };
    if (plan.moveLock && db.rosterLocks?.[dropId]) {
      db.rosterLocks ||= {};
      db.rosterLocks[keepId] = db.rosterLocks[dropId];
      delete db.rosterLocks[dropId];
    }
    delete db.roster[dropId];
    ensureContacts(db);
    if (!phones.leaveDropContact) delete db.contacts.roster[dropId];
    this._save(db);
    return keepId;
  }
  async addRoster(data, who) {
    const db = this._load();
    const phone = data.phone || '';
    const existing = phoneDup(db, 'roster', '', phone);
    const existingContact = existing ? ensureContacts(db).roster[existing.id] : null;
    const action = existing ? rosterPhoneAction(existing, this.actor, existingContact) : 'create';
    if (action === 'duplicate') throw duplicatePhoneError(existing);
    if (action === 'link') {
      const id = this._joinRoster(db, existing.id, data);
      this._save(db);
      return id;
    }
    const id = rid(); const now = Date.now();
    const ownerUid = this.actor?.uid || '';
    const person = { name: cleanPersonName(data.name), createdBy: who || '', createdByUid: ownerUid, createdAt: now, updatedAt: now, hasPhone: false, phoneKey: '', phoneOwnerUid: ownerUid, phoneShared: false };
    if (ownerUid) person.holders = [ownerUid];
    applyShortName(person, data.shortName, 'shortName' in (data || {}));
    db.roster[id] = person;
    if (phone) writeContact(db, 'roster', id, phone, person, this.actor?.uid || '', data.phoneShared === true);
    this._save(db); return id;
  }
  async updateRoster(id, data) {
    const db = this._load(); const cur = db.roster[id]; if (!cur) return;
    if (!canEditRoster(cur, this.actor)) throw editLockedError();
    const phone = 'phone' in (data || {}) ? (data.phone || '') : this._rosterPhone(db, id);
    if (phone) {
      const dup = phoneDup(db, 'roster', id, phone);
      if (dup) {
        const kept = this._absorbRoster(db, id, dup.id, data);
        this._save(db);
        return kept;
      }
    }
    const uid = this.actor?.uid || '';
    const seen = rosterNameFor(cur, uid);
    const nextName = cleanPersonName(data?.name ?? seen.name);
    if (!nextName) throw Object.assign(new Error('Poné el nombre.'), { code: 'invalid-name' });
    const touchShort = 'shortName' in (data || {});
    const plan = rosterNamePlan(cur, uid, touchShort ? { name: nextName, shortName: data.shortName } : { name: nextName }, this.actor);
    const patches = mergePlayerPatches(
      nextName !== cleanPersonName(seen.name) ? rosterNamePatches(rosterPlayers(db), id, nextName, this.actor) : [],
      touchShort ? planShortPatches(rosterPlayers(db), id, data.shortName, this.actor, plan) : [],
    );
    const now = Date.now();
    applyNamePlan(cur, plan, touchShort);
    cur.updatedAt = now;
    delete cur.phone;
    if ('phone' in (data || {})) writeContact(db, 'roster', id, phone, cur, cur.createdByUid || this.actor?.uid || '');
    applyRosterNamePatches(db, patches, now);
    this._save(db);
  }
  /** Solo el apodo de la ficha (el propio, names.{uid} si es ajena) y su copia en los partidos que puede editar. */
  async setRosterNick(id, value) {
    const db = this._load(); const cur = db.roster[id]; if (!cur) return;
    if (!canEditRosterNick(cur, this.actor)) throw editLockedError();
    const short = cleanShortName(value);
    const plan = rosterNamePlan(cur, this.actor?.uid || '', { shortName: short }, this.actor);
    for (const { id: pid, patch } of planShortPatches(rosterPlayers(db), id, short, this.actor, plan)) {
      Object.assign(db.players[pid], patch, { updatedAt: Date.now() });
    }
    applyNamePlan(cur, plan, true);
    cur.updatedAt = Date.now();
    this._save(db);
  }
  /** v298: nivel de juego propio en la ficha de otro organizador (names.{uid}.level). null lo borra. */
  async setRosterLevel(id, value) {
    const db = this._load(); const cur = db.roster[id]; if (!cur) return;
    if (!canEditRosterNick(cur, this.actor)) throw editLockedError();
    const level = rosterLevelValue(value);
    const plan = rosterLevelPlan(cur, this.actor?.uid || '', level);
    const names = { ...(cur.names && typeof cur.names === 'object' ? cur.names : {}) };
    if (plan.drop) delete names[plan.uid];
    else names[plan.uid] = namesEntryRecord(plan.entry);
    if (Object.keys(names).length) cur.names = names; else delete cur.names;
    cur.updatedAt = Date.now();
    this._save(db);
  }
  /** El apodo de este jugador en este partido. Vacío: vuelve al de su ficha. El de un invitado de la promo se copia a sus otros partidos del día. */
  async setPlayerShortName(id, value) {
    const db = this._load(); const player = db.players[id]; if (!player) return;
    if (!canWritePlayer(player, this.actor)) throw editLockedError();
    const players = dbPlayers(db);
    const self = players.find((row) => row.id === id);
    const short = cleanShortName(value);
    const now = Date.now();
    if (short) player.shortName = short; else delete player.shortName;
    player.updatedAt = now;
    for (const item of sameDayPromoGuestNickPatches({ player: self, shortName: short, players, matches: dbMatches(db) })) {
      const row = db.players[item.id];
      if (!row || !canWritePlayer(row, this.actor)) continue;
      if (item.shortName) row.shortName = item.shortName; else delete row.shortName;
      row.updatedAt = now;
    }
    this._save(db);
  }
  _writeOwnNotes(db, rosterId, notes, playerNote) {
    const uid = this.actor?.uid || '';
    if (!uid) throw Object.assign(new Error('No hay sesión'), { code: 'permission-denied' });
    db.rosterNotes ||= {};
    const key = rosterNoteDocId(rosterId, uid);
    const prev = db.rosterNotes[key] || {};
    const nextNotes = arguments.length >= 3 && notes !== undefined ? notes : prev.notes;
    const nextPlayer = arguments.length >= 4 ? playerNote : prev.playerNote;
    db.rosterNotes[key] = rosterNoteDoc(uid, rosterId, nextNotes, nextPlayer);
    if (db.roster[rosterId]?.notes) delete db.roster[rosterId].notes;
  }
  async setPlayerNote(id, text) {
    const uid = this.actor?.uid || '';
    if (!uid) throw Object.assign(new Error('No hay sesión'), { code: 'permission-denied' });
    const db = this._load();
    if (!db.roster[id]) throw new Error('Jugador inexistente');
    this._writeOwnNotes(db, id, undefined, text);
    this._save(db);
  }
  async patchRoster(id, patch) {
    const db = this._load(); const cur = db.roster[id]; if (!cur) return;
    if (!canEditRoster(cur, this.actor)) throw editLockedError();
    if ('notes' in (patch || {}) && Object.keys(patch).every((key) => key === 'notes')) {
      this._writeOwnNotes(db, id, patch.notes);
      this._save(db);
      return;
    }
    const next = {};
    let namePatches = [];
    const uid = this.actor?.uid || '';
    const seen = rosterNameFor(cur, uid);
    const nameChange = {};
    if ('name' in patch && cleanPersonName(patch.name)) nameChange.name = cleanPersonName(patch.name);
    if ('shortName' in patch) nameChange.shortName = patch.shortName;
    const plan = rosterNamePlan(cur, uid, nameChange, this.actor);
    if (nameChange.name && nameChange.name !== cleanPersonName(seen.name)) namePatches = rosterNamePatches(rosterPlayers(db), id, nameChange.name, this.actor);
    let clearLevel = false;
    if ('level' in patch) {
      // v319: null o vacío borra el nivel de la ficha (vuelve a «sin especificar»).
      if (patch.level == null || patch.level === '') clearLevel = true;
      else {
        const level = storedLevel(patch.level);
        if (level == null) throw Object.assign(new Error('El nivel va de 1 a 10, con un solo decimal.'), { code: 'invalid-level' });
        next.level = level;
      }
    }
    if ('positions' in patch) next.positions = patch.positions || [];
    if ('notes' in patch) this._writeOwnNotes(db, id, patch.notes);
    if ('shortName' in patch) {
      namePatches = mergePlayerPatches(namePatches, planShortPatches(rosterPlayers(db), id, patch.shortName, this.actor, plan));
    }
    const phone = 'phone' in patch ? (patch.phone || '') : this._rosterPhone(db, id);
    if ('phone' in patch && phone) {
      const dup = phoneDup(db, 'roster', id, phone);
      if (dup) {
        const kept = this._absorbRoster(db, id, dup.id, { ...patch, phone });
        this._save(db);
        return kept;
      }
    }
    const now = Date.now();
    Object.assign(cur, next, { updatedAt: now });
    if (clearLevel) delete cur.level;
    if ('name' in nameChange || 'shortName' in nameChange) applyNamePlan(cur, plan, 'shortName' in patch);
    delete cur.phone;
    if ('phone' in patch) writeContact(db, 'roster', id, phone, cur, cur.createdByUid || this.actor?.uid || '');
    applyRosterNamePatches(db, namePatches, now);
    this._save(db);
  }
  _ownSuspension(db, rosterId) {
    const cur = db.roster[rosterId];
    if (!cur) throw new Error('Jugador inexistente');
    if (!rosterHeldBy({ ...cur, id: rosterId }, this.actor)) throw editLockedError();
    const uid = String(this.actor?.uid || '').trim();
    const docId = suspensionDocId(rosterId, uid);
    if (!docId) throw editLockedError();
    db.rosterSuspensions ||= {};
    return { uid, docId, row: db.rosterSuspensions[docId] || null };
  }
  async setSuspended(id, value, liftNote) {
    const db = this._load();
    const { uid, docId, row } = this._ownSuspension(db, id);
    if (value === true) return;
    if (!row || row.suspended !== true) return;
    const event = liftedSuspensionEvent(row, todayISO(), liftNote);
    if (!event?.liftNote) throw Object.assign(new Error('Poné el motivo.'), { code: 'invalid-note' });
    row.suspended = false;
    db.rosterSuspensions[docId] = row;
    db.suspensionHistory ||= {};
    let at = Date.now();
    while (db.suspensionHistory[`${id}_${uid}_${at}`]) at += 1;
    db.suspensionHistory[`${id}_${uid}_${at}`] = {
      ownerUid: uid, rosterId: id, date: event.date, note: event.note, lifted: event.lifted, liftNote: event.liftNote, at,
    };
    this._save(db);
  }
  async setSuspension(id, { note, date } = {}) {
    const db = this._load();
    const { uid, docId, row } = this._ownSuspension(db, id);
    const text = cleanSuspensionNote(note);
    const day = String(date || '').trim();
    if (!text) throw Object.assign(new Error('Poné el motivo.'), { code: 'invalid-note' });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw Object.assign(new Error('Poné la fecha.'), { code: 'invalid-date' });
    db.rosterSuspensions[docId] = {
      ownerUid: uid,
      rosterId: id,
      suspended: true,
      suspensionNote: text,
      suspensionDate: day,
      history: cleanSuspensionHistory(row?.history).slice(0, 10),
    };
    this._save(db);
  }
  async addBehavior(id, input) {
    return withBehaviorFlight(this, behaviorFlightKey(id, input), () => this._addBehavior(id, input));
  }
  async _addBehavior(id, input) {
    const db = this._load();
    const cur = db.roster[id];
    if (!cur) throw new Error('Jugador inexistente');
    if (!rosterHeldBy({ ...cur, id }, this.actor)) throw editLockedError();
    const parsed = cleanBehaviorEntry(input, this._actor());
    if (!parsed.ok) throw Object.assign(new Error(parsed.error), { code: parsed.code || 'invalid-behavior' });
    db.behavior ||= {};
    let at = parsed.entry.createdAt;
    const uid = this.actor?.uid || '';
    let docId = `${id}_${uid}_${at}`;
    while (db.behavior[docId]) {
      at += 1;
      docId = `${id}_${uid}_${at}`;
    }
    const entry = { ...parsed.entry, rosterId: id, createdAt: at };
    db.behavior[docId] = entry;
    this._pushLogs(db, [behaviorLog(this._actor(), this._logRoster(db).find((row) => row.id === id) || { id, name: cur.name || '' }, { ...entry, matchLabel: input?.matchLabel })]);
    this._save(db);
    return docId;
  }

  // ── v317 (demo): avisos de sanción al titular de la ficha ──
  async addSanctionPings(list) {
    const db = this._load();
    db.sanctionPings ||= {};
    const uid = this.actor?.uid || '';
    for (const item of list || []) {
      const id = String(item?.id || '');
      const data = item?.data;
      if (!id || !data || data.byUid !== uid) continue;
      db.sanctionPings[id] = { ...data };
    }
    this._save(db);
  }
  _queueDropNotice(db, rows, host, match, rosterId) {
    const first = rows[0] || {};
    const body = dropNoticeFor({ rows, host, match, rosterId, organizerUid: first.addedByUid || host?.addedByUid || match?.createdByUid || '' });
    if (!body) return;
    db.dropNotices ||= {};
    db.dropNotices[rid()] = body;
  }
  async dismissDropNotice(id) {
    const db = this._load();
    if (db.dropNotices?.[id]) delete db.dropNotices[id];
    this._save(db);
  }
  async deleteSanctionPing(id) {
    const db = this._load();
    const row = db.sanctionPings?.[id];
    if (!row) return;
    if (this.actor?.role !== 'admin' && row.targetUid !== (this.actor?.uid || '')) {
      throw Object.assign(new Error('No podés cerrar este aviso.'), { code: 'permission-denied' });
    }
    delete db.sanctionPings[id];
    this._save(db);
  }
  async deleteBehavior(docId) {
    const db = this._load();
    db.behavior ||= {};
    const row = db.behavior[docId];
    if (!row) return;
    const uid = this.actor?.uid || '';
    if (this.actor?.role !== 'admin' && row.createdByUid !== uid) {
      throw Object.assign(new Error('No podés borrar esta entrada.'), { code: 'permission-denied' });
    }
    delete db.behavior[docId];
    const person = this._logRoster(db).find((item) => item.id === row.rosterId);
    this._pushLogs(db, [behaviorDeleteLog(this._actor(), person || { name: '' }, row)]);
    this._save(db);
  }
  async deleteRoster(id) {
    const db = this._load();
    const cur = db.roster[id];
    const uid = this.actor?.uid || '';
    const holders = cur ? rosterHolderIds(cur) : [];
    if (cur) {
      const person = { ...cur, id, phone: this._rosterPhone(db, id) };
      assertRosterDeletable(this, person, dbPlayers(db), dbMatches(db), Object.values(db.credits || {}), db.settings?.prices || null, Object.entries(db.compensations || {}).map(([id, row]) => ({ id, ...row })));
    }
    if (cur && uid && holders.length > 1 && holders.includes(uid)) {
      cur.holders = holders.filter((item) => item !== uid);
      if (cur.names && cur.names[uid]) {
        const names = { ...cur.names };
        delete names[uid];
        if (Object.keys(names).length) cur.names = names;
        else delete cur.names;
      }
      cur.updatedAt = Date.now();
      const contact = ensureContacts(db).roster[id];
      if (contact?.readers) contact.readers = contact.readers.filter((item) => item !== uid);
      if (db.rosterFriends?.[uid]?.lists) db.rosterFriends[uid] = { ownerUid: uid, lists: removeRosterFromFriends(db.rosterFriends[uid].lists, id), updatedAt: Date.now() };
      this._save(db);
      return;
    }
    delete db.roster[id];
    ensureContacts(db);
    delete db.contacts.roster[id];
    if (db.rosterFriends) {
      for (const [owner, docRow] of Object.entries(db.rosterFriends)) {
        if (docRow?.lists) db.rosterFriends[owner] = { ownerUid: owner, lists: removeRosterFromFriends(docRow.lists, id), updatedAt: Date.now() };
      }
    }
    this._save(db);
  }
  async addFriends(rosterId, friendIds) {
    const uid = this.actor?.uid || '';
    if (!uid) throw Object.assign(new Error('No hay sesión'), { code: 'permission-denied' });
    const db = this._load();
    db.rosterFriends ||= {};
    const lists = addFriendsMap(db.rosterFriends[uid]?.lists || {}, rosterId, friendIds);
    db.rosterFriends[uid] = { ownerUid: uid, lists, updatedAt: Date.now() };
    this._save(db);
    this._emit?.();
    return lists;
  }
  async removeFriend(rosterId, friendId) {
    const uid = this.actor?.uid || '';
    if (!uid) throw Object.assign(new Error('No hay sesión'), { code: 'permission-denied' });
    const db = this._load();
    db.rosterFriends ||= {};
    const lists = removeFriendMap(db.rosterFriends[uid]?.lists || {}, rosterId, friendId);
    db.rosterFriends[uid] = { ownerUid: uid, lists, updatedAt: Date.now() };
    this._save(db);
    this._emit?.();
    return lists;
  }
  async setPhoneShared(target, visible) {
    const db = this._load();
    const uid = this.actor?.uid || '';
    if (!uid) throw Object.assign(new Error('No hay sesión'), { code: 'permission-denied' });
    ensureContacts(db);
    const want = visible === true;
    const rosterId = target?.rosterId || '';
    const playerId = target?.playerId || '';
    const contact = rosterId ? db.contacts.roster[rosterId] : db.contacts.players[playerId];
    if (!contact || contact.ownerUid !== uid) throw Object.assign(new Error('El WhatsApp de este jugador es privado'), { code: 'permission-denied' });
    const key = contact.phoneKey;
    for (const [id, item] of Object.entries(db.contacts.roster)) {
      if (item.ownerUid === uid && item.phoneKey === key) {
        item.visibleToAll = want;
        if (db.roster[id]) db.roster[id].phoneShared = want;
      }
    }
    for (const [id, item] of Object.entries(db.contacts.players)) {
      if (item.ownerUid === uid && item.phoneKey === key) {
        item.visibleToAll = want;
        if (db.players[id]) db.players[id].phoneShared = want;
      }
    }
    this._save(db);
  }
  async setPrices(input) {
    const rec = priceRecord(input);
    if (!rec.ok) throw Object.assign(new Error(rec.error), { code: 'invalid-price' });
    const db = this._load();
    db.settings.prices = rec.patch;
    this._save(db);
  }
  async addOrganizer(name) {
    const clean = cleanOrganizerName(name);
    if (!clean.ok) throw Object.assign(new Error(clean.error), { code: 'invalid-organizer' });
    const db = this._load();
    if (Object.values(db.organizers).some((item) => sameOrganizer(item.name, clean.name))) {
      throw Object.assign(new Error(`${clean.name} ya está en la lista`), { code: 'organizer-duplicate' });
    }
    let id = organizerSlug(clean.name);
    let n = 2;
    while (db.organizers[id] && !sameOrganizer(db.organizers[id].name, clean.name)) id = `${organizerSlug(clean.name)}-${n++}`;
    db.organizers[id] = { name: clean.name, createdAt: Date.now() };
    this._save(db);
    return id;
  }
  async addVenue(name) {
    const clean = cleanVenueName(name);
    if (!clean.ok) throw Object.assign(new Error(clean.error), { code: 'invalid-venue' });
    const db = this._load();
    db.venues ||= {};
    if (Object.values(db.venues).some((item) => sameVenueName(item.name, clean.name))) {
      throw Object.assign(new Error(`${clean.name} ya está en las sedes`), { code: 'venue-duplicate' });
    }
    let id = venueSlug(clean.name);
    let n = 2;
    while (db.venues[id]) id = `${venueSlug(clean.name)}-${n++}`;
    const order = Object.values(db.venues).reduce((max, item) => Math.max(max, Number(item.order) || 0), 0) + 1;
    db.venues[id] = { name: clean.name, active: true, order, createdAt: Date.now() };
    this._save(db);
    return id;
  }
  async updateVenue(id, patch) {
    const db = this._load();
    const cur = db.venues?.[id];
    if (!cur) throw Object.assign(new Error('No está esa sede'), { code: 'venue-missing' });
    if ('name' in (patch || {})) {
      const clean = cleanVenueName(patch.name);
      if (!clean.ok) throw Object.assign(new Error(clean.error), { code: 'invalid-venue' });
      if (Object.entries(db.venues).some(([oid, item]) => oid !== id && sameVenueName(item.name, clean.name))) {
        throw Object.assign(new Error(`${clean.name} ya está en las sedes`), { code: 'venue-duplicate' });
      }
      cur.name = clean.name;
    }
    if ('active' in (patch || {})) cur.active = patch.active !== false;
    this._save(db);
  }

  async addExpense(input) {
    const uid = this.actor?.uid || '';
    const rec = expenseRecord(input, { uid, now: Date.now() });
    if (!rec.ok) throw Object.assign(new Error(rec.error), { code: 'invalid-expense' });
    const db = this._load();
    db.expenses ||= {};
    const id = rid();
    db.expenses[id] = rec.expense;
    this._save(db);
    return id;
  }
  async updateExpense(id, input) {
    const uid = this.actor?.uid || '';
    const db = this._load();
    const cur = db.expenses?.[id];
    if (!cur || (uid && cur.uid !== uid)) throw Object.assign(new Error('No está ese gasto'), { code: 'expense-missing' });
    const rec = expenseRecord({ date: input?.date ?? cur.date, amount: input?.amount ?? cur.amount, description: input?.description ?? cur.description }, { uid: cur.uid, now: Date.now(), existing: cur });
    if (!rec.ok) throw Object.assign(new Error(rec.error), { code: 'invalid-expense' });
    db.expenses[id] = rec.expense;
    this._save(db);
  }
  async deleteExpense(id) {
    const uid = this.actor?.uid || '';
    const db = this._load();
    const cur = db.expenses?.[id];
    if (!cur || (uid && cur.uid !== uid)) throw Object.assign(new Error('No está ese gasto'), { code: 'expense-missing' });
    delete db.expenses[id];
    this._save(db);
  }
  async exportDatabase(opts = {}) {
    requireAdmin(this.actor);
    return buildBackup(localCollections(this._load()), opts.when);
  }
  async importDatabase(payload, onProgress) {
    requireAdmin(this.actor);
    const parsed = parseBackup(payload);
    if (!parsed.ok) throw Object.assign(new Error(parsed.error), { code: 'invalid-backup' });
    if (Object.keys(parsed.backup.subcollections).length) {
      throw Object.assign(new Error('Este backup tiene subcolecciones y la demo no las puede guardar.'), { code: 'invalid-backup' });
    }
    const backup = isTrialPage() ? remapTrialBackup(parsed.backup, this.actor?.uid || '') : parsed.backup;
    const total = backupDocCount(backup);
    reportBackupProgress(onProgress, 0, total);
    const db = this._load();
    const docs = backup.collections;
    db.matches = structuredClone(docs.matches);
    db.players = structuredClone(docs.players);
    db.roster = structuredClone(docs.roster);
    db.venues = structuredClone(docs.venues);
    db.organizers = structuredClone(docs.organizers);
    db.settings = structuredClone(docs.settings);
    db.confirmations = structuredClone(docs.confirmations);
    db.links = structuredClone(docs.links);
    db.credits = structuredClone(docs.credits || {});
    db.expenses = structuredClone(docs.expenses || {});
    db.log = structuredClone(docs.log || {});
    db.compensations = structuredClone(docs.compensations || {});
    db.rosterNotes = structuredClone(docs.rosterNotes || {});
    db.rosterClaims = structuredClone(docs.rosterClaims || {});
    db.rosterRedirects = structuredClone(docs.rosterRedirects || {});
    db.rosterSuspensions = structuredClone(docs.rosterSuspensions || {});
    db.suspensionHistory = structuredClone(docs.suspensionHistory || {});
    db.payBatches = structuredClone(docs.payBatches || {});
    db.behavior = structuredClone(docs.behavior || {});
    ensureContacts(db);
    db.contacts.players = structuredClone(docs.playerContacts);
    db.contacts.roster = structuredClone(docs.rosterContacts);
    this._save(db);
    reportBackupProgress(onProgress, total, total);
    return parsed.summary;
  }
  async resetDatabase(onProgress) {
    requireAdmin(this.actor);
    reportBackupProgress(onProgress, 0, 1);
    const db = {
      matches: {}, players: {}, roster: {}, organizers: {}, venues: {},
      confirmations: {}, settings: {}, links: {}, credits: {}, expenses: {}, log: {},
      compensations: {},
      rosterNotes: {}, rosterPlayerNotes: {}, rosterClaims: {}, rosterRedirects: {}, rosterSuspensions: {}, suspensionHistory: {}, payBatches: {}, behavior: {},
      contacts: { players: {}, roster: {} },
    };
    localStorage.setItem(this.key, JSON.stringify(db));
    this._emit();
    reportBackupProgress(onProgress, 1, 1);
  }
  /**
   * v331: mueve jugadores (titulares o de la lista de espera) a otro partido de otra fecha/hora.
   * Cambia solo el partido del jugador; el de la espera pasa a titular. Pago, confirmación,
   * invitado/anfitrión, «Se anotó con», etc. quedan igual. Saca a los que se van de los equipos del origen.
   */
  async movePlayersToOtherMatch(fromId, toId, ids, who = '') {
    const db = this._load();
    const players = dbPlayers(db);
    const matches = dbMatches(db);
    const rosterKey = (rid) => String((db.roster || {})[String(rid || '')]?.phoneKey || '');
    const plan = planMoveToOtherMatch({ fromId, toId, ids, players, matches, rosterKey });
    const now = Date.now();
    for (const mv of plan.moving) {
      Object.assign(db.players[mv.id], movedPlayerPatch(mv, who, now));
      const contact = db.contacts?.players?.[mv.id];
      if (contact) contact.viewers = [...playerAccess(mv.to).viewers];
    }
    for (const matchId of [fromId, toId]) {
      const match = db.matches[matchId];
      if (!match || matchId !== fromId) continue;
      let teams = match.teams;
      let changed = false;
      for (const mv of plan.moving) {
        if (!teams) continue;
        const next = dropPlayer(teams, mv.id);
        if (next.changed) { teams = next.teams; changed = true; }
      }
      if (changed) match.teams = teams;
    }
    this._pushLogs(db, plan.moving.flatMap((mv) => moveLogEntries(this._moveLogActor(who), mv, { roster: this._logRoster(db), now, staff: this._logStaff || undefined })));
    this._save(db);
    return { moved: plan.moving.map((mv) => ({ id: mv.id, name: mv.player.name || '', wasWaiting: mv.wasWaiting })), skipped: plan.skipped.map((s) => ({ id: s.id, name: s.name })) };
  }

  async clearAll() {
    localStorage.removeItem(this.key);
    const db = this._load();
    this._seedOrganizers(db);
    this._seedVenues(db);
    localStorage.setItem(this.key, JSON.stringify(db));
    this._emit();
  }

  /**
   * v320: pasa o intercambia jugadores entre dos partidos simultáneos (misma fecha, hora y sede).
   * moves: [{ id, to }]. Cambia solo matchId del jugador (y su guardia de teléfono y la tarjeta de
   * confirmación, que llevan el partido); pago, estado, invitado/anfitrión, etc. quedan igual.
   */
  async movePlayersBetweenMatches(moves, who = '') {
    const db = this._load();
    const players = dbPlayers(db);
    const matches = dbMatches(db);
    const rosterKey = (rid) => String((db.roster || {})[String(rid || '')]?.phoneKey || '');
    const plan = planPlayerMoves({ moves, players, matches, rosterKey });
    const now = Date.now();
    for (const mv of plan.moved) {
      Object.assign(db.players[mv.id], movedPlayerPatch(mv, who, now));
      const contact = db.contacts?.players?.[mv.id];
      if (contact) contact.viewers = [...playerAccess(mv.to).viewers];
    }
    for (const matchId of plan.matchIds) {
      const match = db.matches[matchId];
      if (!match) continue;
      let teams = match.teams;
      let changed = false;
      for (const mv of plan.moved) {
        if (mv.from.id !== matchId || !teams) continue;
        const next = dropPlayer(teams, mv.id);
        if (next.changed) { teams = next.teams; changed = true; }
      }
      if (changed) match.teams = teams;
    }
    this._pushLogs(db, plan.moved.flatMap((mv) => moveLogEntries(this._moveLogActor(who), mv, { roster: this._logRoster(db), now, staff: this._logStaff || undefined })));
    this._save(db);
    return plan.moved.length;
  }
  _moveLogActor(who) {
    const actor = this._actor();
    if (!actor.uid && !actor.name && who) return { uid: '', name: String(who) };
    return actor;
  }
  // ---------- v334: invitados desde el Autoservicio (demo) ----------
  _sgAll(db) {
    return Object.entries(db.players || {}).map(([id, row]) => ({ id, ...row }));
  }
  async loadSelfGuests(rosterId, organizerUid = '') {
    const db = this._load();
    const rid = String(rosterId || this._guestLink || '').trim();
    const all = this._sgAll(db);
    const groups = {};
    for (const [id, g] of Object.entries(db.selfGuestGroups || {})) groups[g.matchId + '|' + g.rosterId] = { id, ...g };
    const hostIds = new Set(all.filter((p) => p.rosterId && !p.invitedBy && (!rid || p.rosterId === rid)).map((p) => p.id));
    const guests = all.filter((p) => p.invitedBy && hostIds.has(p.invitedBy));
    const org = String(organizerUid || '').trim();
    // v335: también los invitados que cargó ese organizador para esta ficha.
    let book = org && rid ? addBookNames(db.selfGuestBooks?.[`${rid}__${org}`]?.names || [], organizerGuestNames(all, org, isAutoGuestName).get(rid) || []) : [];
    // v342: en el demo el origen y el apodo salen directo de las filas.
    let meta = { org: {}, typed: [] };
    if (org && rid) {
      const roster = Object.entries(db.roster || {}).map(([id, r]) => rosterSeenBy({ ...r, id }, { uid: org, name: '' }));
      const built = organizerBook(db.selfGuestBooks?.[`${rid}__${org}`], organizerGuestNames(all, org, isAutoGuestName).get(rid) || [], guestSources(all, org, isAutoGuestName).get(rid), roster);
      book = built.names;
      const matches = Object.entries(db.matches || {}).map(([id, m]) => ({ id, ...m }));
      const suspensions = Object.entries(db.rosterSuspensions || {}).map(([id, s]) => ({ id, ...s }));
      const pub = buildPublishedFriends(rid, friendsOf(db.rosterFriends?.[org]?.lists, rid), { roster, players: all, matches, suspensions, organizerUid: org, today: todayISO() });
      meta = { org: built.org, typed: built.typed, friends: pub.friends, taken: pub.taken };
    }
    return { groups, guests, book, meta };
  }
  async selfGuestJoin(match, person, names, { organizer = null, typed = [], links = [] } = {}) {
    const rosterId = String(person?.id || '').trim();
    if (!rosterId) throw Object.assign(new Error('No tiene ficha.'), { code: 'no-roster' });
    const clean = (names || []).map((n) => String(n || '').trim().replace(/\s+/g, ' ').slice(0, 60));
    if (!clean.length) throw Object.assign(new Error('Agregá al menos un invitado.'), { code: 'no-guests' });
    if (clean.some((n) => !n)) throw Object.assign(new Error('Escribí el nombre del invitado'), { code: 'guest-name' });
    const db = this._load();
    const all = this._sgAll(db);
    const mates = all.filter((row) => row.matchId === match.id);
    const host = mates.find((row) => row.rosterId === rosterId && !row.invitedBy) || null;
    const hostIsNew = !host;
    if (hostIsNew) refuseSelfDuplicate(mates, { ...person, id: rosterId });
    const org = linkStamp(organizer, person) || { uid: '', name: String(person?.name || ''), token: '' };
    if (hostIsNew) {
      const denied = selfJoinDenial({ match, person, organizerUid: org?.uid });
      if (denied) throw denied;
    }
    const limit = effectiveGuestLimit(match, guestLimitFrom(db.settings?.signup));
    const already = host ? guestsOfHost(mates, host).length : 0;
    if (already + clean.length > limit) throw Object.assign(new Error(GUEST_LIMIT_TEXT), { code: 'guest-limit' });
    const hostId = host ? host.id : (selfSignupPlayerId(match.id, rosterId) || rid());
    db.selfGuestGroups ||= {};
    const group = db.selfGuestGroups[guestGroupId(match.id, rosterId)] || null;
    if (group?.brake === true) throw Object.assign(new Error(GUEST_BRAKE_TEXT), { code: 'guest-brake' });
    const placement = guestPlacement({ host, hostIsNew, match: { id: match.id, ...(db.matches[match.id] || {}) }, players: mates });
    if (placement === 'blocked') throw Object.assign(new Error('Esperá la respuesta del organizador antes de sumar invitados.'), { code: 'host-pending' });
    this._chargeSignupRate(db, rosterId);
    const now = Date.now();
    const onWait = placement === 'waiting';
    const access = playerAccess({ id: match.id, ...(db.matches[match.id] || {}) });
    let hostRow = host;
    if (hostIsNew) {
      hostRow = {
        matchId: match.id, matchDate: match.date, name: String(person?.name || ''), rosterId,
        selfSignup: true, waiting: onWait,
        waitOrder: onWait ? nextWaitOrder(mates.filter((row) => row.waiting === true)) : null,
        tentative: !onWait, tentativeAt: onWait ? null : now, rosterAt: onWait ? null : now,
        addedByUid: org.uid || '', addedBy: org.name || '', signedUpWith: org.uid || '', signedUpWithName: org.name || '', shareToken: org.token || '',
        createdAt: now, updatedAt: now, viewers: access.viewers, adders: access.adders,
      };
      db.players[hostId] = hostRow;
    }
    const slots = freeGuestSlots(mates, guestGroupId(match.id, rosterId));
    let order = nextWaitOrder(mates.filter((row) => row.waiting === true)) + (hostIsNew && onWait ? 1 : 0);
    const guestLogs = [];
    clean.forEach((name, i) => {
      guestLogs.push(selfGuestLogEntry(match, this._venuesOf(db), { guest: { id: `${guestGroupId(match.id, rosterId)}__g${slots[i]}`, name, matchId: match.id }, hostName: String(person?.name || ''), rosterId, type: 'se anotó', detail: onWait ? 'En la lista de espera' : 'Pendiente de confirmación', org: org.uid ? org : null, at: now + i + 1 }));
      const slot = slots[i];
      const friendId = String(links?.[i] || '').trim();
      db.players[`${guestGroupId(match.id, rosterId)}__g${slot}`] = {
        matchId: match.id, matchDate: match.date, name, selfSignup: true, selfGuest: true, guestSlot: slot,
        ...(friendId && friendId !== rosterId ? { rosterId: friendId } : {}),
        hostRosterId: rosterId, invitedBy: hostId, invitedByName: String(hostRow?.name || person?.name || '').slice(0, 60),
        waiting: onWait, waitOrder: onWait ? order : null, tentative: !onWait, tentativeAt: onWait ? null : now, rosterAt: onWait ? null : now,
        addedByUid: org.uid || '', addedBy: org.name || '', signedUpWith: org.uid || '', signedUpWithName: org.name || '', shareToken: org.token || '',
        createdAt: now, updatedAt: now, viewers: access.viewers, adders: access.adders,
      };
      if (onWait) order += 1;
    });
    const liveBefore = mates.filter((p) => p.selfGuest === true && p.invitedBy === hostId).length;
    db.selfGuestGroups[guestGroupId(match.id, rosterId)] = {
      matchId: match.id, rosterId, hostId, organizerUid: org.uid || '', shareToken: org.token || '',
      brake: false, answered: group?.answered === true, live: liveBefore + clean.length, updatedAt: now,
    };
    if (org.uid) {
      db.selfGuestBooks ||= {};
      const bid = `${rosterId}__${org.uid}`;
      const prevBook = db.selfGuestBooks[bid];
      const bookNames = playerBookNames(prevBook, clean);
      db.selfGuestBooks[bid] = { rosterId, organizerUid: org.uid, names: bookNames, updatedAt: now, ...playerBookMeta(prevBook, bookNames, typed) };
    }
    this._queueSignupPing?.(db, onWait ? 'espera' : 'alta', { id: hostId, ...hostRow }, match);
    this._pushLogs?.(db, [...(hostIsNew ? [selfMoveEntry(match, this._venuesOf(db), { id: hostId, ...hostRow }, {
      type: 'se anotó', detail: onWait ? 'En la lista de espera' : 'Pendiente de confirmación',
      actorName: org?.name || person?.name || '', actorUid: org?.uid || '', rosterId, guest: true, shareToken: org?.token || '',
    })] : []), ...guestLogs]);
    this._save(db);
    this._emit?.();
    return { placement };
  }
  async selfGuestDrop(playerId, { now = Date.now() } = {}) {
    const db = this._load();
    const player = db.players[playerId] ? { id: playerId, ...db.players[playerId] } : null;
    if (!player) return;
    const match = db.matches[player.matchId] || {};
    const isGuest = !!player.invitedBy;
    const hostId = isGuest ? player.invitedBy : player.id;
    const rosterId = isGuest ? (player.hostRosterId || db.players[hostId]?.rosterId) : player.rosterId;
    const lockRef = isGuest ? { ...player, rosterId, selfSignup: true } : player;
    if (!canSelfCancel(lockRef, match, now)) throw Object.assign(new Error('Avisale al organizador para bajarte.'), { code: 'too-late' });
    const all = this._sgAll(db);
    const guests = all.filter((p) => p.invitedBy === hostId && p.matchId === player.matchId);
    const remove = isGuest ? [player] : [player, ...guests];
    this._chargeSignupRate(db, rosterId, now);
    if (!isGuest) {
      const drop = this.actor?.uid ? null : selfDropEntry({ playerId, player, match: { id: player.matchId, ...match }, decision: selfDropPenalty({ player, match, now }), now });
      if (drop) { db.behavior ||= {}; if (!db.behavior[drop.docId]) db.behavior[drop.docId] = drop.entry; }
    }
    const hostRow = db.players[hostId] ? { id: hostId, ...db.players[hostId] } : { name: player.invitedByName || '' };
    const logMatch = { id: player.matchId, ...match };
    this._pushLogs?.(db, remove.map((row, i) => (row.invitedBy
      ? selfGuestLogEntry(logMatch, this._venuesOf(db), { guest: row, hostName: hostRow.name, rosterId, type: 'se bajó', detail: '', at: now + i + 1 })
      : selfMoveEntry(logMatch, this._venuesOf(db), row, { type: 'se bajó', detail: 'Anuló su lugar', actorName: row.name, rosterId, guest: true, shareToken: '' }))));
    this._queueDropNotice(db, remove, hostRow, logMatch, rosterId);
    for (const row of remove) delete db.players[row.id];
    db.selfGuestGroups ||= {};
    const group = db.selfGuestGroups[guestGroupId(player.matchId, rosterId)] || null;
    if (group || guests.length) {
      const liveBefore = guests.length;
      const liveAfter = isGuest ? Math.max(0, liveBefore - 1) : 0;
      const answered = group?.answered === true;
      db.selfGuestGroups[guestGroupId(player.matchId, rosterId)] = {
        matchId: player.matchId, rosterId, hostId, organizerUid: group?.organizerUid || '', shareToken: group?.shareToken || '',
        brake: group?.brake === true || (answered && liveBefore > 0 && liveAfter === 0), answered, live: liveAfter, updatedAt: now,
      };
    }
    this._save(db);
    this._emit?.();
  }
  async answerGuestGroup(kind, ids, host, credits = null) {
    const db = this._load();
    const credited = [];
    const all = this._sgAll(db);
    const rows = ids.map((id) => all.find((p) => p.id === id)).filter(Boolean);
    if (!rows.length || rows.some((p) => !isSelfPending(p))) throw Object.assign(new Error('Este pedido ya cambió.'), { code: 'group-changed' });
    const match = { id: rows[0].matchId, ...(db.matches[rows[0].matchId] || {}) };
    if (kind === 'accept') {
      const free = freeSpotsForGroup(match, all, rows);
      if (free < rows.length) throw Object.assign(new Error('No entran todos.'), { code: 'group-full', free });
    }
    let order = nextWaitOrder(all.filter((p) => p.matchId === match.id && p.waiting === true));
    for (const p of rows) {
      if (kind === 'accept') await this.confirmSelf(p.id);
      else if (kind === 'wait') await this.updatePlayer(p.id, { waiting: true, tentative: null, tentativeAt: null, waitOrder: order++, rosterAt: null });
      else {
        if (p.id === host?.id) await this.rejectSelf(p.id, { logOnly: true });
        const moves = rejectGroupCredits(p, credits?.[p.id]).map((m) => ({ ...m, match }));
        for (const m of moves) {
          await this.adjustCredit({ ...m, historyId: 'sg_' + rid() }, this._actor().name);
          if (m.kind === 'paid') credited.push({ id: p.id, amount: m.delta });
        }
        await this.deletePlayer(p.id, { skipLog: p.id === host?.id });
      }
    }
    const rosterId = String(host?.rosterId || rows.find((p) => p.hostRosterId)?.hostRosterId || '');
    if (!rosterId) return { rows, credited };
    const next = this._load();
    next.selfGuestGroups ||= {};
    const gid = guestGroupId(match.id, rosterId);
    const prev = next.selfGuestGroups[gid] || null;
    next.selfGuestGroups[gid] = {
      matchId: match.id, rosterId, hostId: host?.id || prev?.hostId || '', organizerUid: prev?.organizerUid || '', shareToken: prev?.shareToken || '',
      brake: prev?.brake === true, answered: kind !== 'reject' || prev?.answered === true, updatedAt: Date.now(),
    };
    this._save(next);
    return { rows, credited };
  }
  async setGuestLimit(value) {
    const n = Number(String(value ?? '').trim());
    if (!Number.isInteger(n) || n < 0 || n > 20) throw Object.assign(new Error('El límite de invitados tiene que ser entre 0 y 20.'), { code: 'invalid-guest-limit' });
    const db = this._load();
    db.settings ||= {};
    const base = signupLimitFrom(db.settings.signup);
    db.settings.signup = { ...(db.settings.signup || {}), maxMoves: base.maxMoves, windowMinutes: base.windowMinutes, guestLimit: n };
    this._save(db);
    return n;
  }
}

/** v301: el aviso al organizador (signupPings) es de mejor esfuerzo, pero un fallo queda en la consola. */
function warnPingFailed(kind, error) {
  console.warn(`No se pudo guardar el aviso (signupPings, ${kind}):`, error?.code || error?.message || error);
}

function compensationDatesOf(rows) {
  const dates = new Set();
  for (const row of rows || []) {
    const date = String(row?.date || row?.id || '');
    if (/^\d{4}-\d{2}-\d{2}$/.test(date)) dates.add(date);
  }
  return dates;
}

function assertRosterDeletable(store, person, players, matches, credits, prices, compensations = null) {
  const reasons = rosterDeleteReasons({
    person,
    players,
    matches,
    credits,
    prices,
    organizer: { uid: store.actor?.uid || '', name: store.actor?.name || '' },
    // v329: días con compensación hecha, para saber de quién es la deuda de «Transfiere después».
    compensatedDates: compensationDatesOf(compensations),
  });
  if (!reasons.length) return;
  throw Object.assign(new Error(reasons.join('\n')), { code: 'roster-delete-blocked', reasons });
}

function isOwnUserDoc(segments, uid) {
  return !!uid && Array.isArray(segments) && segments.length === 2 && segments[0] === 'users' && segments[1] === uid;
}

/**
 * v320: valida y arma el plan para pasar o intercambiar jugadores entre dos partidos simultáneos.
 * moves: [{ id, to }] (to = id del partido destino). Devuelve los jugadores movidos con su partido
 * de origen y destino. Tira error con mensaje claro si algo no se puede.
 */
function planPlayerMoves({ moves, players, matches, rosterKey = () => '' }) {
  const fail = (message, code = 'swap-invalid') => Object.assign(new Error(message), { code });
  const list = (moves || []).filter((mv) => mv && mv.id && mv.to);
  if (!list.length) throw fail('No hay jugadores para mover.');
  const byId = new Map((players || []).map((p) => [p.id, p]));
  const matchById = new Map((matches || []).map((m) => [m.id, m]));
  const moved = [];
  const seen = new Set();
  for (const mv of list) {
    if (seen.has(mv.id)) continue;
    seen.add(mv.id);
    const player = byId.get(mv.id);
    if (!player) throw fail('Uno de los jugadores ya no está.');
    const from = matchById.get(player.matchId);
    const to = matchById.get(mv.to);
    if (!from || !to) throw fail('Uno de los partidos ya no está.');
    if (from.id === to.id) continue;
    if (player.waiting === true || player.noPlay === true) throw fail('Solo se pueden mover jugadores de la lista del partido.');
    moved.push({ id: player.id, player, from, to });
  }
  if (!moved.length) throw fail('No hay jugadores para mover.');
  const matchIds = [...new Set(moved.flatMap((mv) => [mv.from.id, mv.to.id]))];
  if (matchIds.length !== 2) throw fail('Solo se pueden mover jugadores entre dos partidos.');
  const [a, b] = matchIds.map((id) => matchById.get(id));
  const venue = (m) => String(m?.venueId || 'colegiales');
  const clock = (t) => { const s = String(t || '').trim(); return s.length === 4 ? '0' + s : s; };
  if (a.date !== b.date || clock(a.time) !== clock(b.time) || venue(a) !== venue(b)) {
    throw fail('Los partidos tienen que ser el mismo día, a la misma hora y en la misma sede.');
  }
  if (a.cancelled === true || b.cancelled === true) throw fail('Uno de los partidos está cancelado.');
  // Después del movimiento, nadie puede quedar dos veces en el mismo partido.
  const finalMatch = new Map((players || []).map((p) => [p.id, p.matchId]));
  for (const mv of moved) finalMatch.set(mv.id, mv.to.id);
  const keysOf = (p) => {
    const keys = [];
    if (p?.rosterId) keys.push('r:' + p.rosterId);
    const k = guardKeyFor(p, rosterKey(p?.rosterId));
    if (k) keys.push('k:' + k);
    return keys;
  };
  for (const mv of moved) {
    const mine = keysOf(mv.player);
    if (!mine.length) continue;
    for (const other of players || []) {
      if (other.id === mv.id || finalMatch.get(other.id) !== mv.to.id) continue;
      const theirs = keysOf(other);
      if (mine.some((k) => theirs.includes(k))) {
        throw fail(`${mv.player.name || 'Ese jugador'} ya está en el otro partido.`, 'already-in-match');
      }
    }
  }
  return { moved, matchIds };
}

/**
 * v331: partidos destino para «Mover jugadores a otro partido»: los mismos que muestra Próximos
 * (hoy hasta hoy + 7), sin cancelados, sin el partido de origen y donde el usuario puede anotar
 * (participa como organizador, aunque el partido sea compartido con otros).
 */
export function moveDestinationMatches({ originId, matches, uid, now = Date.now(), canOrganize = canAdd } = {}) {
  const { next } = splitNear(matches || [], now);
  return next
    .filter((m) => m && m.id && m.id !== originId && m.cancelled !== true && canOrganize(m, uid))
    .sort((a, b) => startsAtSort(a) - startsAtSort(b) || String(a.id).localeCompare(String(b.id)));
}
function startsAtSort(m) {
  const t = Number(m?.startsAt);
  if (Number.isFinite(t) && t > 0) return t;
  return toEpoch(m?.date, m?.time) || 0;
}

/** v331: lugares libres de titulares en un partido. */
export function freeSpotsOf(match, players) {
  const cap = matchCapacity(match);
  const taken = (players || []).filter((p) => p && p.matchId === match?.id && occupiesSpot(p)).length;
  return Math.max(0, cap - taken);
}

export const MOVE_NO_SPOTS_TEXT = 'No hay lugares suficientes en el partido destino. Seleccioná menos jugadores y probá de nuevo.';

/**
 * v331: arma el plan para mover jugadores (titulares o de la lista de espera) de un partido a otro
 * de otra fecha/hora. Los de la lista de espera entran como titulares. Quien ya está en el destino
 * (titular, espera o «no jugó») se saltea y se informa. Si no alcanzan los lugares libres, no se mueve nada.
 */
export function planMoveToOtherMatch({ fromId, toId, ids, players, matches, rosterKey = () => '' } = {}) {
  const fail = (message, code = 'move-invalid') => Object.assign(new Error(message), { code });
  const matchById = new Map((matches || []).map((m) => [m.id, m]));
  const from = matchById.get(fromId);
  const to = matchById.get(toId);
  if (!from || !to) throw fail('Uno de los partidos ya no está.');
  if (from.id === to.id) throw fail('Elegí otro partido como destino.');
  if (from.cancelled === true || to.cancelled === true) throw fail('Uno de los partidos está cancelado.');
  const byId = new Map((players || []).map((p) => [p.id, p]));
  const keysOf = (p) => {
    const keys = [];
    if (p?.rosterId) keys.push('r:' + p.rosterId);
    const k = guardKeyFor(p, rosterKey(p?.rosterId));
    if (k) keys.push('k:' + k);
    return keys;
  };
  const destRows = (players || []).filter((p) => p && p.matchId === to.id);
  const moving = [];
  const skipped = [];
  const seen = new Set();
  const movingKeys = new Set();
  for (const id of ids || []) {
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const player = byId.get(id);
    if (!player || player.matchId !== from.id) throw fail('Uno de los jugadores ya no está en este partido.');
    if (player.noPlay === true) throw fail('Los jugadores de «No jugó pero pagó» no se pueden mover.');
    const mine = keysOf(player);
    // Misma persona por ficha o teléfono, y también por nombre como al anotar (alreadyInMatch).
    const dup = !!alreadyInMatch(destRows.filter((other) => other.id !== player.id), player, { roster: true })
      || (mine.length > 0 && destRows.some((other) => other.id !== player.id && keysOf(other).some((k) => mine.includes(k))));
    const dupSelected = mine.some((k) => movingKeys.has(k));
    if (dup || dupSelected) { skipped.push({ id: player.id, player, name: player.name || '' }); continue; }
    for (const k of mine) movingKeys.add(k);
    moving.push({ id: player.id, player, from, to, wasWaiting: player.waiting === true });
  }
  if (!moving.length && !skipped.length) throw fail('No hay jugadores para mover.');
  const free = freeSpotsOf(to, players);
  if (moving.length > free) throw Object.assign(fail(MOVE_NO_SPOTS_TEXT, 'no-spots'), { free, needed: moving.length });
  return { moving, skipped, free, from, to };
}

/** v332: el jugador cambia de partido y toma la visibilidad y el enlace del destino, como un alta normal ahí. Si venía de la lista de espera, pasa a titular. Pago, atribución, confirmaciones y recordatorios quedan igual. */
function movedPlayerPatch(mv, who, now) {
  const access = playerAccess(mv.to);
  const patch = {
    matchId: mv.to.id,
    matchDate: mv.to.date || mv.player.matchDate || '',
    updatedAt: now,
    viewers: [...access.viewers],
    adders: [...access.adders],
  };
  const token = mv.to.playerVisible === false
    ? ''
    : (playerLinkKey(mv.to, mv.to.playerKey) || playerLinkKey(mv.to, mv.fallbackToken || ''));
  const hasRoster = !!String(mv.player.rosterId || '').trim();
  if (hasRoster && token) patch.shareToken = token;
  else if ('shareToken' in mv.player || mv.player.shareToken) patch.shareToken = '';
  if (who) patch.updatedBy = who;
  if (mv.wasWaiting) {
    patch.waiting = false;
    patch.waitOrder = null;
    patch.rosterAt = now;
  }
  return patch;
}

/** v331: la tarjeta de confirmación lleva fecha, hora y sede: se actualizan al partido destino. */
function movedConfirmationPatch(mv) {
  const time = clockTime(mv.to.time) || String(mv.to.time || '');
  const patch = {
    matchId: mv.to.id,
    date: mv.to.date || '',
    note: String(mv.to.note || '').slice(0, 300),
    notes: String(mv.to.notes || '').slice(0, 2000),
    venue: String(mv.to.venueName || '').trim().slice(0, 80) || 'Polideportivo Colegiales',
    cancelled: mv.to.cancelled === true,
    also: [],
    viewers: [...playerAccess(mv.to).viewers],
  };
  if (/^\d{2}:\d{2}$/.test(time)) patch.time = time;
  return patch;
}

function sameAccessList(a, b) {
  return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v, i) => v === b[i]);
}

/** v337: referencia de la tarjeta de confirmación si existe, o null. */
async function readCardIn(tx, doc, db, token) {
  const t = String(token || '');
  if (t.length < 16 || t.length > 80 || t.includes('/')) return null;
  const ref = doc(db, 'confirmations', t);
  const snap = await tx.get(ref);
  return snap?.exists() ? ref : null;
}

function movedAfter(mv) {
  return mv.wasWaiting ? { ...mv.player, waiting: false, waitOrder: null } : mv.player;
}
function moveCountDeltas(moving, matchId) {
  const out = moving.filter((mv) => mv.from.id === matchId && occupiesSpot(mv.player)).length;
  const inn = moving.filter((mv) => mv.to.id === matchId && occupiesSpot(movedAfter(mv))).length;
  return inn - out;
}
function moveChanges(moving, matchId) {
  return [
    ...moving.filter((mv) => mv.from.id === matchId).map((mv) => [mv.player, null]),
    ...moving.filter((mv) => mv.to.id === matchId).map((mv) => [null, movedAfter(mv)]),
  ];
}

/* ───────────── Firebase / Firestore ───────────── */
export class FirebaseStore {
  constructor() {
    this.mode = 'firebase';
    this.listeners = new Set();
    this.actor = null;
    this._buckets = { matches: {}, players: {}, confirmations: {} };
    this._contactBuckets = { playerOwner: [], playerShared: [], rosterOwner: [], rosterShared: [], rosterReaders: [] };
    this._backfilled = loadBackfillIds();
    this._migrated = new Set();
    this._migrating = false;
    this._contactsLive = false;
    this._linksLive = false;
    this._historyFilter = null;
    this._queryDay = '';
    this._datedCutoff = '';
    this._datedUnindexed = false;
    this._compUnscoped = false;
    this._named = {};
    this._unsubs = [];
    this.state = { matches: [], players: [], roster: [], rosterNotes: {}, rosterPlayerNotes: {}, rosterFriends: {}, rosterFriendsReady: false, suspensions: [], suspensionHistory: [], payBatches: [], behavior: [], rosterError: null, organizers: [], organizersError: null, venues: [], venuesError: null, confirmations: [], prices: null, pricesError: null, credits: [], creditsError: null, creditsReady: false, playersReady: false, expenses: [], expensesError: null, compensations: [], playerContacts: {}, rosterContacts: {}, rosterRedirects: {}, historyError: '', historyHasMore: false, historyLoading: false, log: [], logError: '', confirmSeen: [], guestMatchError: '', guestShareError: '', rosterWatch: [], rosterCovered: [], rosterDates: [], statsMatches: [], statsPlayers: [], statsLoading: false, statsError: '', rosterReady: false, matchesReady: false, historyReady: false, logReady: false };
    this._noteMoves = new Set();
    this._rosterReady = false;
    this._rosterMap = null;
    this._rosterListenGen = 0;
    this._rosterFullSyncAt = 0;
    this._rosterLastSyncMs = 0;
    this._rosterCacheSaveTimer = 0;
    this._rosterCacheIdb = undefined;
    // v312: Jugadores diferido hasta después del primer dibujo de Próximos.
    this._rosterStarted = false;
    this._historyStarted = false;
    this._rosterWanted = false;
    this._rosterStartTimer = 0;
    this._rosterFallbackTimer = 0;
    this._rosterMaintTimer = 0;
    this._logRange = { from: '', to: '' };
  }
  setHistoryFilter(filter) {
    this._historyFilter = filter && (filter.day || filter.from || filter.to) ? filter : null;
    this._lazyWanted ||= new Set();
    this._lazyWanted.add('history');
    if (this.fs) {
      const floor = this._historyFilter?.day || this._historyFilter?.from || recentCutoff(this._queryDay || todayISO());
      this._widenDated(floor);
      this._listenHistory();
    } else this._emit();
  }
  async loadMoreHistory() {
    const bounds = this._historyBounds || historyBounds(this._historyFilter);
    if (!this.fs || bounds.mode !== 'recent' || !this.state.historyHasMore || this._historyBusy) return;
    const before = this._historyCursor;
    if (!before || !this.fs.getDocs) return;
    const gen = this._historyGen;
    this._historyBusy = true;
    this.state.historyLoading = true;
    this._emit();
    try {
      const plan = matchQueryPlan('history', { mode: 'recent', before, limit: HISTORY_PAGE }, before);
      const snap = await this.fs.getDocs(this._applyMatchPlan(plan));
      if (gen !== this._historyGen) return;
      const page = await this._finishHistoryPage(this._takeMatchSnap(snap), gen);
      if (!page || gen !== this._historyGen) return;
      const seen = new Set([...(this._historyFirst || []), ...(this._historyOlder || [])].map((match) => match.id));
      for (const match of page.matches) if (match?.id && !seen.has(match.id)) this._historyOlder.push(match);
      this._historyCursor = page.before || before;
      this.state.historyHasMore = page.hasMore === true;
      this._publishHistory();
    } catch (error) {
      if (gen === this._historyGen) this.state.historyError = 'No se pudieron cargar más partidos.';
    } finally {
      this._historyBusy = false;
      if (gen === this._historyGen) {
        this.state.historyLoading = false;
        this._emit();
      }
    }
  }
  /**
   * v240: Estadísticas. El historial trae los últimos 30 partidos pasados; los
   * días del rango que todavía no trajo se piden una sola vez (getDocs, sin
   * escucha), con sus jugadores, y quedan en memoria en la sesión. Si el
   * historial ya trajo todo lo pasado, no lee nada. Devuelve true si leyó.
   */
  _statsLoaded() {
    const bounds = this._historyBounds || historyBounds(this._historyFilter);
    return bounds.mode === 'recent'
      ? {
        ready: this._historySeen === true && this.state.historyLoading !== true && !this._historyBusy,
        hasMore: this.state.historyHasMore === true,
        oldest: this._historyCursor || '',
      }
      : null;
  }
  /** v245 (pedido 19): ya está todo lo de ese rango (lo trajo el historial o Estadísticas). */
  statsRangeReady(from, to) {
    if (!this.fs?.getDocs || this._guest || !this.actor?.uid || !this.db) return true;
    const loaded = this._statsLoaded();
    if (loaded && !loaded.ready) return false;
    return statsFetchRange({ from, to, loaded, covered: this._statsCovered || [] }) === null;
  }
  async loadStatsRange(from, to) {
    if (!this.fs?.getDocs || this._guest || !this.actor?.uid || !this.db) return false;
    if (this._statsBusy || Date.now() < (this._statsRetryAt || 0)) return false;
    const loaded = this._statsLoaded();
    this._statsCovered ||= [];
    const want = statsFetchRange({ from, to, loaded, covered: this._statsCovered });
    if (!want) return false;
    this._statsBusy = true;
    this.state.statsLoading = true;
    this._emit();
    try {
      const { collection, query, where, getDocs } = this.fs;
      const plan = matchQueryPlan('history', { mode: 'range', from: want.from, to: want.to }, want.to);
      const matches = this._takeMatchSnap(await getDocs(this._applyMatchPlan(plan)));
      // Los cancelados no suman: no hace falta leer sus jugadores.
      const ids = matches.filter((match) => match?.id && match.cancelled !== true).map((match) => match.id);
      const uid = this.actor.uid;
      const base = collection(this.db, 'players');
      const players = [];
      for (const chunk of chunkList(ids, 30)) {
        const [star, mine] = await Promise.all([
          getDocs(query(base, where('matchId', 'in', chunk), where('viewers', 'array-contains', EVERYONE))),
          getDocs(query(base, where('matchId', 'in', chunk), where('viewers', 'array-contains', uid))),
        ]);
        players.push(...this._docRows(star), ...this._docRows(mine));
      }
      const byMatch = new Map((this.state.statsMatches || []).map((row) => [row.id, row]));
      for (const row of matches) if (row?.id) byMatch.set(row.id, row);
      const byPlayer = new Map((this.state.statsPlayers || []).map((row) => [row.id, row]));
      for (const row of players) if (row?.id) byPlayer.set(row.id, row);
      this.state.statsMatches = [...byMatch.values()];
      this.state.statsPlayers = [...byPlayer.values()];
      this._statsCovered.push(want);
      this.state.statsError = '';
      return true;
    } catch (error) {
      console.error(error?.code || 'sin-codigo', error);
      this._statsRetryAt = Date.now() + 30000;
      this.state.statsError = 'No se pudieron cargar los partidos anteriores.';
      return false;
    } finally {
      this._statsBusy = false;
      this.state.statsLoading = false;
      this._emit();
    }
  }
  syncDay(now = Date.now()) {
    const today = todayISO(new Date(now));
    if (today === this._queryDay) return;
    this._queryDay = today;
    if (!this.fs) return;
    if (this._guest) {
      this._listenGuest(this._guestRosterId);
      return;
    }
    this._listenUpcoming();
    if (this._historyStarted || this._lazyWanted?.has('history')) this._listenHistory();
  }
  async ensureMatch(id) {
    if (!id || !this.fs) return 'missing';
    if (this.state.matches.some((match) => match.id === id)) return 'ok';
    const { doc, getDoc } = this.fs;
    try {
      const snap = await getDoc(doc(this.db, 'matches', id));
      if (!snap.exists()) return 'missing';
      const match = { id: snap.id, ...snap.data() };
      if (this.actor?.uid && !canView(match, this.actor.uid)) return 'hidden';
      const opened = (this._buckets.matches.opened || []).filter((row) => row.id !== match.id);
      opened.push(match);
      this._buckets.matches.opened = opened;
      this._armRoster();
      this._rebuild('matches');
      this._widenDated(match.date);
      return 'ok';
    } catch (e) {
      if (e?.code === 'permission-denied' || e?.code === 'permission_denied') return 'denied';
      console.error(e);
      return 'missing';
    }
  }

  setLogStaff(users) {
    const list = Array.isArray(users)
      ? users
      : Object.entries(users || {}).map(([uid, row]) => ({ uid: row?.uid || uid, ...row }));
    this._logStaff = list;
    setDefaultLogStaff(list);
  }
  setActor(user) {
    const next = actorRecord(user);
    if (this.actor?.uid === next.uid && this.actor?.name === next.name && this.actor?.role === next.role) return;
    this.actor = next;
    // La ficha sin sesión ya escuchó su jugador. Volver a escuchar todo
    // pide las colecciones del organizador y Firebase las niega.
    if (!this.fs || this._guest) return;
    this._listen();
  }
  async exportDatabase(opts = {}) {
    requireAdmin(this.actor);
    const collections = {};
    for (const name of BACKUP_COLLECTIONS) collections[name] = await this._readCollection(name);
    return buildBackup(collections, opts.when);
  }
  async importDatabase(payload, onProgress, options = {}) {
    requireAdmin(this.actor);
    const parsed = parseBackup(payload);
    if (!parsed.ok) throw Object.assign(new Error(parsed.error), { code: 'invalid-backup' });
    const keepUser = this.actor?.uid || '';
    if (!keepUser) throw Object.assign(new Error('No hay sesión de administrador.'), { code: 'admin-only' });
    const trial = isTrialPage();
    const backup = trial ? remapTrialBackup(parsed.backup, keepUser) : parsed.backup;
    reportBackupProgress(onProgress, 0, 0);
    const Timestamp = this.fs.Timestamp;
    const ops = [];
    const skipped = [];
    let trialPlayers = null;
    for (const name of BACKUP_COLLECTIONS) {
      const current = await this._readCollection(name);
      const next = backup.collections[name] || {};
      const ids = trial ? new Set([...Object.keys(current), ...Object.keys(next)]) : new Set(Object.keys(current));
      for (const id of ids) {
        if (isOwnUserDoc([name, id], keepUser)) continue;
        if (trial) {
          // Solo se borra lo que la lectura encontró. Borrar un id que no está
          // gasta la cuota de Spark y no cambia nada. Si el set choca con un
          // documento oculto (uid de producción), se borra y se reintenta esa vez.
          if (!Object.prototype.hasOwnProperty.call(current, id)) continue;
          if (name === 'users' && current[id]?.role !== 'organizer') continue;
          if (name === 'settings' && id !== 'prices') continue;
          ops.push({ kind: 'delete', phase: 0, segments: [name, id] });
          continue;
        }
        if (!Object.prototype.hasOwnProperty.call(current, id)) continue;
        if (name === 'log' || !Object.prototype.hasOwnProperty.call(next, id)) ops.push({ kind: 'delete', segments: [name, id] });
      }
      if (trial && name === 'players') {
        trialPlayers = trialPlayerPlan(next, backup.collections.matches || {});
        skipped.push(...trialPlayers.skipped);
        for (const row of trialPlayers.creates) ops.push({ kind: 'set', phase: 2, segments: ['players', row.id], data: reviveValue(row.data, Timestamp) });
        for (const row of trialPlayers.invitePatches) ops.push({ kind: 'set', merge: true, phase: 3, segments: ['players', row.id], data: reviveValue(row.data, Timestamp) });
        for (const row of trialPlayers.moneyPatches) ops.push({ kind: 'set', merge: true, phase: 4, segments: ['players', row.id], data: reviveValue(row.data, Timestamp) });
        for (const row of trialPlayers.goalPatches) ops.push({ kind: 'set', merge: true, phase: 5, segments: ['players', row.id], data: reviveValue(row.data, Timestamp) });
        continue;
      }
      if (trial && name === 'playerContacts' && trialPlayers) {
        const saved = new Map(trialPlayers.creates.map((row) => [row.id, row.data]));
        for (const [id, data] of Object.entries(next)) {
          if (!saved.has(id)) {
            skipped.push({ path: `playerContacts/${id}`, reason: 'el jugador no se guardó' });
            continue;
          }
          const copy = { ...data };
          const player = saved.get(id);
          if (Array.isArray(player.viewers)) copy.viewers = player.viewers.slice();
          ops.push({ kind: 'set', phase: 3, segments: [name, id], data: reviveValue(copy, Timestamp) });
        }
        continue;
      }
      for (const [id, data] of Object.entries(next)) {
        if (isOwnUserDoc([name, id], keepUser)) continue;
        const revived = reviveValue(data, Timestamp);
        if (trial && name === 'links') {
          const stages = trialLinkStages(revived);
          stages.forEach((stage, index) => ops.push({ kind: 'set', phase: index === 0 ? 1 : 3, segments: [name, id], data: stage }));
          continue;
        }
        ops.push({ kind: 'set', phase: trial ? 1 : 0, segments: [name, id], data: revived });
      }
    }
    for (const [path, data] of Object.entries(backup.subcollections || {})) {
      const segments = path.split('/');
      if (isOwnUserDoc(segments, keepUser)) continue;
      ops.push({ kind: 'set', phase: trial ? 1 : 0, segments, data: reviveValue(data, Timestamp) });
    }
    const failures = await this._commitOps(trial ? hostsBeforeGuests(ops) : ops, onProgress, trial ? {
      parallel: TRIAL_WRITE_PARALLEL,
      skip: options.skipKeys,
      onDone: options.onDone,
    } : null);
    await clearRosterCache(this._rosterCacheProjectId(), { idb: this._rosterCacheIdb }).catch(() => {});
    const writes = ops.filter((op) => op.kind === 'set').length;
    const deletes = ops.filter((op) => op.kind === 'delete').length;
    return { ...parsed.summary, failures: skipped.concat(failures), ops: trial ? { writes, deletes } : undefined };
  }
  _resetIoMs() {
    const custom = Number(this.resetTimeoutMs);
    return custom > 0 ? custom : 20000;
  }
  async resetDatabase(onProgress) {
    requireAdmin(this.actor);
    // Primero lo que las reglas miran en otro documento (teléfono → jugador →
    // partido). El partido al final: borrarlo con jugadores hacía fallar el permiso.
    // users no entra: las cuentas para entrar quedan.
    const order = [
      'links', 'log', 'compensations', 'credits', 'expenses', 'confirmations',
      'rosterNotes', 'rosterClaims', 'rosterRedirects', 'rosterDeletes', 'rosterSuspensions', 'suspensionHistory', 'payBatches', 'behavior',
      'playerContacts', 'rosterContacts', 'phoneGuards', 'players', 'roster', 'organizers',
      'settings', 'venues', 'matches',
    ];
    reportBackupProgress(onProgress, 0, 0);
    const ops = [];
    for (const name of order) {
      const ids = await this._listCollectionIds(name);
      for (const id of ids) ops.push({ kind: 'delete', segments: [name, id] });
    }
    // En /prueba/ el canal del SDK (persistencia y listeners) puede no resolver
    // nunca getDocs ni writeBatch.commit. La carga ya usa REST con tope de 20 s.
    const trial = isTrialPage();
    const failures = await this._commitOps(ops, onProgress, trial
      ? { parallel: TRIAL_WRITE_PARALLEL }
      : { timeoutMs: this._resetIoMs() });
    if (failures.length) {
      const first = failures[0];
      throw Object.assign(new Error(`No se pudo borrar ${first.path}. ${first.reason} No se terminó de borrar.`), {
        code: 'backup-write',
        path: first.path,
      });
    }
    for (const name of order) {
      const left = await this._listCollectionIds(name);
      if (!left.length) continue;
      const label = COLLECTION_LABELS[name] || name;
      throw Object.assign(new Error(`Quedaron datos en ${label} (${name}). ${RESET_STALLED}`), {
        code: 'backup-write',
        path: name,
      });
    }
    await clearRosterCache(this._rosterCacheProjectId(), { idb: this._rosterCacheIdb }).catch(() => {});
  }
  async _listCollectionIds(name) {
    if (!isTrialPage()) {
      const docs = await this._readCollection(name, this._resetIoMs());
      return Object.keys(docs);
    }
    const label = COLLECTION_LABELS[name] || name;
    const stalled = Object.assign(new Error(`No se pudo leer ${label} (${name}). ${RESET_STALLED}`), {
      code: 'deadline-exceeded',
      path: name,
    });
    const wire = this._firestoreWire();
    const token = await withDeadline(this._trialToken(wire), this._resetIoMs(), stalled.message);
    const ids = [];
    let pageToken = '';
    const seen = new Set();
    do {
      if (pageToken) {
        if (seen.has(pageToken)) throw stalled;
        seen.add(pageToken);
      }
      const root = `${wire.ssl ? 'https' : 'http'}://${wire.host}/v1/${['projects', wire.projectId, 'databases', wire.database].map(encodeURIComponent).join('/')}/documents/${encodeURIComponent(name)}`;
      const url = new URL(root);
      url.searchParams.set('pageSize', '300');
      if (pageToken) url.searchParams.set('pageToken', pageToken);
      if (wire.apiKey) url.searchParams.set('key', wire.apiKey);
      let response;
      try {
        response = await fetch(url, {
          headers: {
            Authorization: `Bearer ${token}`,
            'google-cloud-resource-prefix': `projects/${wire.projectId}/databases/${wire.database}`,
          },
          signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(this._resetIoMs()) : undefined,
        });
      } catch {
        throw stalled;
      }
      if (!response.ok) {
        let body = null;
        try { body = await response.json(); } catch { body = null; }
        if (Array.isArray(body)) body = body[0];
        const message = body?.error?.message || response.statusText || 'Firebase rechazó el permiso';
        const code = response.status === 403 ? 'permission-denied'
          : response.status === 401 ? 'unauthenticated'
          : 'backup-read';
        throw backupReadError(name, Object.assign(new Error(message), { code, status: response.status }));
      }
      let body;
      try { body = await response.json(); } catch { throw stalled; }
      for (const doc of body.documents || []) {
        const id = String(doc.name || '').split('/').filter(Boolean).pop();
        if (id) ids.push(id);
      }
      pageToken = body.nextPageToken || '';
    } while (pageToken);
    return ids;
  }
  _firestoreWire() {
    const delegate = this.db?._delegate || this.db;
    const settings = delegate?._settings || {};
    const databaseId = delegate?._databaseId || {};
    const projectId = databaseId.projectId || this.app?.options?.projectId || '';
    const database = databaseId.database || '(default)';
    const host = settings.host || 'firestore.googleapis.com';
    if (!projectId || !host) throw new Error('No se pudo conectar con Firebase para la carga.');
    return {
      projectId,
      database,
      host,
      ssl: settings.ssl !== false,
      mock: delegate?._emulatorOptions?.mockUserToken || settings.emulatorOptions?.mockUserToken || null,
      apiKey: this.app?.options?.apiKey || '',
    };
  }
  async _trialToken(wire) {
    if (typeof wire.mock === 'string' && wire.mock) return wire.mock;
    if (wire.mock && typeof wire.mock === 'object') return trialMockToken(wire.mock, wire.projectId);
    const { getAuth } = await import(`${FB}/firebase-auth.js`);
    const user = getAuth(this.app).currentUser;
    if (!user) throw new Error('No hay sesión de administrador.');
    return user.getIdToken();
  }
  async _commitRest(op, wire, token) {
    const plain = `projects/${wire.projectId}/databases/${wire.database}/documents/${op.segments.join('/')}`;
    let write;
    if (op.kind === 'delete') write = { delete: plain };
    else {
      const fields = firestoreRestFields(op.data);
      write = { update: { name: plain, fields } };
      if (op.merge) write.updateMask = { fieldPaths: Object.keys(fields) };
    }
    const root = `${wire.ssl ? 'https' : 'http'}://${wire.host}/v1/${['projects', wire.projectId, 'databases', wire.database].map(encodeURIComponent).join('/')}/documents:commit`;
    const url = wire.apiKey ? `${root}?key=${encodeURIComponent(wire.apiKey)}` : root;
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain',
        Authorization: `Bearer ${token}`,
        'google-cloud-resource-prefix': `projects/${wire.projectId}/databases/${wire.database}`,
        'x-goog-request-params': `project_id=${encodeURIComponent(wire.projectId)}&database_id=${encodeURIComponent(wire.database)}`,
      },
      body: JSON.stringify({ writes: [write] }),
      signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(20000) : undefined,
    });
    if (response.ok) return;
    let body = null;
    try { body = await response.json(); } catch { body = null; }
    if (Array.isArray(body)) body = body[0];
    const message = body?.error?.message || response.statusText || 'Firebase rechazó el permiso';
    const code = response.status === 403 ? 'permission-denied'
      : response.status === 401 ? 'unauthenticated'
      : response.status === 429 ? 'resource-exhausted'
      : 'unknown';
    throw Object.assign(new Error(message), { code, status: response.status, path: op.segments.join('/') });
  }
  async _commitOne(op) {
    const { writeBatch, doc } = this.fs;
    const batch = writeBatch(this.db);
    const ref = doc(this.db, ...op.segments);
    if (op.kind === 'delete') batch.delete(ref);
    else if (op.merge) batch.set(ref, op.data, { merge: true });
    else batch.set(ref, op.data);
    await batch.commit();
  }
  async _commitOps(ops, onProgress, trialOpts = null) {
    const { writeBatch, doc } = this.fs;
    const uid = this.actor?.uid || '';
    // parallel activa REST. timeoutMs solo corta el commit del SDK: no es la carga de prueba.
    const keepGoing = !!(trialOpts && trialOpts.parallel);
    const timeoutMs = Math.max(0, Number(trialOpts?.timeoutMs) || 0);
    let work = ops.filter((op) => !isOwnUserDoc(op.segments, uid));
    if (trialOpts?.skip?.size) work = work.filter((op) => !trialOpts.skip.has(trialOpKey(op)));
    const total = work.length;
    const failures = [];
    let done = trialOpts?.skip?.size || 0;
    const reportTotal = total + (trialOpts?.skip?.size || 0);
    reportBackupProgress(onProgress, done, reportTotal);
    const note = (op, saved) => {
      done += 1;
      if (saved && trialOpts?.onDone) trialOpts.onDone(trialOpKey(op));
      reportBackupProgress(onProgress, done, reportTotal);
    };
    const fail = (op, error) => {
      const text = String(error?.message || '');
      const stalled = error?.code === 'deadline-exceeded'
        || /no respondió|no se terminó de borrar|timed out|timeout|aborted/i.test(text);
      failures.push({
        path: Array.isArray(op?.segments) ? op.segments.join('/') : 'documento',
        reason: /1000 expressions/i.test(text)
          ? 'la regla de Firebase es demasiado larga'
          : stalled
            ? 'La base no respondió.'
            : 'Firebase rechazó el permiso',
      });
    };
    const wire = keepGoing ? this._firestoreWire() : null;
    const token = keepGoing ? await this._trialToken(wire) : '';
    const send = (op) => (keepGoing ? this._commitRest(op, wire, token) : this._commitOne(op));
    const runOne = async (op) => {
      try {
        await send(op);
        note(op, true);
        return;
      } catch (error) {
        // Una sola vez, y solo si el documento ya estaba. Sin espera: si la
        // regla no se puede evaluar, reintentar tarda y vuelve a fallar.
        if (keepGoing && trialShouldReplace(error) && op.kind === 'set' && !op.merge) {
          try {
            await send({ kind: 'delete', segments: op.segments });
            await send(op);
            note(op, true);
            return;
          } catch (again) {
            fail(op, again);
            note(op, false);
            return;
          }
        }
        if (!keepGoing) throw error?.path ? error : backupWriteError(op, error);
        fail(op, error);
        note(op, false);
      }
    };
    if (!keepGoing) {
      const size = BACKUP_WRITE_BATCH;
      for (let i = 0; i < work.length; i += size) {
        const slice = work.slice(i, i + size);
        if (!slice.length) continue;
        try {
          const batch = writeBatch(this.db);
          for (const op of slice) {
            const ref = doc(this.db, ...op.segments);
            if (op.kind === 'delete') batch.delete(ref);
            else if (op.merge) batch.set(ref, op.data, { merge: true });
            else batch.set(ref, op.data);
          }
          await withDeadline(batch.commit(), timeoutMs, RESET_STALLED);
        } catch (error) {
          if (error?.code === 'deadline-exceeded') {
            const path = slice[0].segments.join('/');
            const action = slice[0].kind === 'delete' ? 'borrar' : 'guardar';
            throw Object.assign(new Error(`No se pudo ${action} ${path}. ${RESET_STALLED}`), {
              code: 'deadline-exceeded',
              path,
            });
          }
          throw error?.path ? error : backupWriteError(slice[0], error);
        }
        done += slice.length;
        reportBackupProgress(onProgress, done, reportTotal);
      }
      return failures;
    }
    const phases = [...new Set(work.map((op) => op.phase || 0))].sort((a, b) => a - b);
    const limit = Math.max(1, TRIAL_WRITE_PARALLEL);
    for (const phase of phases) {
      const group = work.filter((op) => (op.phase || 0) === phase);
      let cursor = 0;
      const workers = Array.from({ length: Math.min(limit, group.length) }, async () => {
        while (cursor < group.length) {
          const op = group[cursor++];
          await runOne(op);
        }
      });
      await Promise.all(workers);
    }
    return failures;
  }
  async _readCollection(name, timeoutMs = 0) {
    const { collection, getDocs } = this.fs;
    const label = COLLECTION_LABELS[name] || name;
    try {
      const snap = await withDeadline(
        getDocs(collection(this.db, name)),
        timeoutMs,
        `No se pudo leer ${label} (${name}). ${RESET_STALLED}`,
      );
      const out = {};
      snap.forEach((item) => { out[item.id] = plainValue(item.data()); });
      return out;
    } catch (error) {
      if (error?.code === 'deadline-exceeded') throw error;
      throw backupReadError(name, error);
    }
  }
  async init(onError, opts = {}) {
    const ready = await initFirebase();
    this.usageMeter = new UsageMeter();
    this.fs = meterFirestore(ready.fs, this.usageMeter, () => this._armUsageFlush());
    this.db = ready.db;
    this.app = ready.app;
    this._bindUsageFlush();
    this._onError = onError;
    this.serverOk = false;
    this._deniedRetries = 0;
    // El token tiene que estar listo antes del primer snapshot. Si no, la
    // suscripción a confirmations muere con permission-denied y la lista
    // nunca se entera del «Sí, juego».
    await this._refreshIdToken();
    this._guestRosterId = String(opts.guestRosterId || '').trim();
    this._shareToken = String(opts.shareToken || '').trim();
    this._linkKey = String(opts.linkKey || '').trim();
    if (this._guestRosterId) {
      this._guest = true;
      // Un fallo al armar las escuchas no puede tirar Firebase abajo: si no,
      // la ficha cae al demo y el id del enlace no existe.
      try { this._listenGuest(this._guestRosterId); }
      catch (error) { console.error(error); }
      return;
    }
    this._listen();
    this._seedVenues();
    // Si Firestore no existe o la API está deshabilitada, el SDK reintenta en silencio:
    // avisamos si en 15 s no llegó ninguna respuesta del servidor.
    setTimeout(() => {
      if (this.serverOk || navigator.onLine === false) return;
      if (this._sawDenied) this._fail({ code: 'permission-denied', message: 'reglas' });
      else this._fail({ code: 'no-server', message: 'sin respuesta del servidor' });
    }, 15000);
  }
  async _refreshIdToken(force = false) {
    try {
      const { getAuth } = await import(`${FB}/firebase-auth.js`);
      const auth = getAuth(this.app);
      await auth.authStateReady();
      if (auth.currentUser) await auth.currentUser.getIdToken(force);
      return !!auth.currentUser;
    } catch (e) {
      console.error(e);
      return false;
    }
  }
  _fail(e) {
    console.error(e);
    if (this._onError) this._onError(e);
  }
  _listenSuspensionHistory() {
    if (!this.fs) return;
    const { collection, query, where, onSnapshot } = this.fs;
    const watch = (name, ref, opts, onNext, onErr) => {
      const un = onSnapshot(ref, (snap) => { this._lazySeen ||= new Set(); this._lazySeen.add(name); onNext(snap); }, (e) => this._onListenError(e, onErr));
      this._swap(name, un);
    };
    watch('suspension-history', collection(this.db, 'suspensionHistory'), null, (snap) => {
    this.state.suspensionHistory = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    this._emit();
  }, () => {
    this.state.suspensionHistory = [];
    this._emit();
  });
  }
  _listenBehavior() {
    if (!this.fs) return;
    const { collection, query, where, onSnapshot } = this.fs;
    const watch = (name, ref, opts, onNext, onErr) => {
      const un = onSnapshot(ref, (snap) => { this._lazySeen ||= new Set(); this._lazySeen.add(name); onNext(snap); }, (e) => this._onListenError(e, onErr));
      this._swap(name, un);
    };
    watch('behavior', collection(this.db, 'behavior'), null, (snap) => {
    this.state.behavior = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    this._emit();
  }, () => {
    this.state.behavior = [];
    this._emit();
  });
  }
  _listenRosterNotes() {
    if (!this.fs || !(this.actor && this.actor.uid)) return;
    const uid = this.actor.uid;
    const { collection, query, where, onSnapshot } = this.fs;
    const watch = (name, ref, opts, onNext, onErr) => {
      const un = onSnapshot(ref, (snap) => { this._lazySeen ||= new Set(); this._lazySeen.add(name); onNext(snap); }, (e) => this._onListenError(e, onErr));
      this._swap(name, un);
    };
    watch('roster-notes', query(collection(this.db, 'rosterNotes'), where('ownerUid', '==', uid)), null, (snap) => {
      const map = {};
      const playerNotes = {};
      snap.docs.forEach((item) => {
        const data = item.data() || {};
        if (!data.rosterId) return;
        map[data.rosterId] = data.notes || [];
        const text = cleanPlayerNote(data.playerNote);
        if (text) playerNotes[data.rosterId] = text;
      });
      this.state.rosterNotes = map;
      this.state.rosterPlayerNotes = playerNotes;
      this._emit();
      this._rehomeOwnAfterMerge();
    }, () => {
      this.state.rosterNotes = {};
      this.state.rosterPlayerNotes = {};
      this._emit();
    });
  }
  _listenExpenses() {
    if (!this.fs || !(this.actor && this.actor.uid)) return;
    const uid = this.actor.uid;
    const { collection, query, where, onSnapshot } = this.fs;
    const watch = (name, ref, opts, onNext, onErr) => {
      const un = onSnapshot(ref, (snap) => { this._lazySeen ||= new Set(); this._lazySeen.add(name); onNext(snap); }, (e) => this._onListenError(e, onErr));
      this._swap(name, un);
    };
    watch('expenses', query(collection(this.db, 'expenses'), where('uid', '==', uid)), null, (snap) => {
      this.state.expenses = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      this.state.expensesError = null;
      this._emit();
    }, (e) => {
      this.state.expenses = [];
      this.state.expensesError = e?.code === 'permission-denied'
        ? 'No se pueden leer los gastos. Hay que publicar las reglas de Firestore para expenses.'
        : ('No se pudieron leer los gastos: ' + (e?.message || e?.code || e));
      this._emit();
    });
  }
  /**
   * v304: datos que no se ven en Próximos. Se piden al entrar a su pantalla (o antes de usarlos)
   * y quedan escuchando igual que antes. Si nadie los pide, arrancan solos poco después del
   * primer dibujo, así el mantenimiento en segundo plano (notas, reacomodo tras unir fichas) sigue igual.
   */
  ensureData(kind) {
    this._lazyWanted ||= new Set();
    this._lazyWanted.add(kind);
    // v312: si todavía no se está escuchando, queda anotado y _listen() lo arranca sin diferir.
    if (kind === 'roster') this._rosterWanted = true;
    if (!this.fs || !this._listening) return;
    const named = this._named || {};
    if (kind === 'history') {
      this._widenDated(recentCutoff(this._queryDay || todayISO()));
      if (!this._historyStarted) this._listenHistory();
      return;
    }
    if (kind === 'log' && !named.log) this._listenLog();
    if (kind === 'compensations' && !named.compensations) this._listenCompensations();
    if (kind === 'expenses' && !named.expenses) this._listenExpenses();
    // v312: Jugadores (roster) diferido en Próximos; la pantalla que lo necesita lo arranca ya.
    if (kind === 'roster') {
      this._rosterWanted = true;
      this._startRosterListen();
      return;
    }
    if (kind === 'profile') {
      if (!named['suspension-history']) this._listenSuspensionHistory();
      if (!named.behavior) this._listenBehavior();
      if (!named['roster-notes']) this._listenRosterNotes();
    }
  }
  /** Espera la primera respuesta de esos datos (para unir fichas, que mueve comportamiento, suspensiones y notas). */
  async ensureDataReady(kinds, timeoutMs = 8000) {
    for (const kind of kinds) this.ensureData(kind);
    if (!this.fs) return true;
    const names = { profile: ['suspension-history', 'behavior', 'roster-notes'], expenses: ['expenses'], log: ['log'], compensations: ['compensations'] };
    const need = kinds.flatMap((k) => names[k] || []).filter((n) => n !== 'roster-notes' || (this.actor && this.actor.uid));
    const t0 = Date.now();
    while (Date.now() - t0 < timeoutMs) {
      if (need.every((n) => this._lazySeen && this._lazySeen.has(n))) return true;
      await new Promise((r) => setTimeout(r, 30));
    }
    return false;
  }
  _armLazyFallback() {
    if (this._lazyTimer) clearTimeout(this._lazyTimer);
    this._lazyTimer = setTimeout(() => {
      this._lazyTimer = 0;
      // v311: solo Registro se precarga en segundo plano (campanita de novedades); compensaciones, perfil y gastos quedan bajo demanda.
      this.ensureData('log');
    }, 2500);
  }

  _stop() {
    this._listening = false;
    this._rosterListenGen = (this._rosterListenGen || 0) + 1;
    // v312: se cancelan los arranques diferidos de Jugadores y el mantenimiento pendiente.
    this._clearRosterStartTimers();
    if (this._rosterMaintTimer) { clearTimeout(this._rosterMaintTimer); this._rosterMaintTimer = 0; }
    this._rosterStarted = false;
    if (this._rosterCacheSaveTimer) { clearTimeout(this._rosterCacheSaveTimer); this._rosterCacheSaveTimer = 0; }
    if (this._lazyTimer) { clearTimeout(this._lazyTimer); this._lazyTimer = 0; }
    this._lazySeen = new Set();
    if (this._deferTimer) {
      clearTimeout(this._deferTimer);
      this._deferTimer = 0;
    }
    for (const un of this._unsubs || []) {
      try { un(); } catch { /* ya cerrado */ }
    }
    this._unsubs = [];
    this._named = {};
    this._dropRoster();
    this._rosterKey = '';
    if (this._pcTimer) clearTimeout(this._pcTimer);
    if (this._pcPublish) clearTimeout(this._pcPublish);
    if (this._pcWait) clearTimeout(this._pcWait);
    this._pcWait = 0;
    this._pcTimer = 0;
    this._pcPublish = 0;
    this._pcIds = null;
    this._pcChunks = [];
  }
  _swap(name, un) {
    const prev = this._named?.[name];
    if (prev) {
      try { prev(); } catch { /* ya cerrado */ }
      this._unsubs = (this._unsubs || []).filter((fn) => fn !== prev);
    }
    this._named = this._named || {};
    this._named[name] = un || null;
    if (!Array.isArray(this._unsubs)) this._unsubs = [];
    if (un) this._unsubs.push(un);
  }
  _accessIds() {
    const ids = [EVERYONE];
    if (this.actor?.uid) ids.unshift(this.actor.uid);
    return ids;
  }
  _applyMatchPlan(plan) {
    const { collection, query, where, orderBy, limit } = this.fs;
    if (!plan || plan.empty) return null;
    const accessIds = this._accessIds();
    const parts = [];
    for (const filter of plan.filters) {
      if (filter.op === 'array-contains-any') parts.push(where(filter.field, filter.op, accessIds));
      else parts.push(where(filter.field, filter.op, filter.value));
    }
    if (plan.orderBy?.length) parts.push(orderBy(plan.orderBy[0], plan.orderBy[1]));
    if (plan.limit) parts.push(limit(plan.limit));
    return query(collection(this.db, 'matches'), ...parts);
  }
  _takeMatchSnap(snap) {
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  }
  listenAsGuest(rosterId, shareToken = '', linkKey = '') {
    const id = String(rosterId || '').trim();
    const token = String(shareToken || '').trim();
    const key = String(linkKey || '').trim();
    if (!id || !this.fs) return;
    if (this._guest && (this._guestRequestedId === id || this._guestRosterId === id)
      && String(this._shareToken || '') === token
      && String(this._linkKey || '') === key && this._unsubs?.length) return;
    this._guest = true;
    this._shareToken = token;
    this._linkKey = key;
    this._guestRequestedId = id;
    void this._listenGuestFollowing(id);
  }
  /** v286: si la ficha se unió a otra, el link viejo sigue a rosterRedirects. */
  async _listenGuestFollowing(id) {
    let target = id;
    try {
      const getDoc = this.fs?.getDoc;
      const doc = this.fs?.doc;
      if (typeof getDoc === 'function' && typeof doc === 'function') {
        const seen = new Set();
        while (target && !seen.has(target)) {
          seen.add(target);
          const snap = await getDoc(doc(this.db, 'rosterRedirects', target));
          const next = snap.exists() ? String(snap.data()?.intoId || '') : '';
          if (!next) break;
          target = next;
        }
      }
    } catch { /* sin redirección, se abre la ficha pedida */ }
    if (this._guestRequestedId !== id) return;
    this._listenGuest(target || id);
  }
  /** v237: la clave del link, solo sin sesión. Con ella, cada escritura lleva la prueba. */
  _guestLinkKey() {
    if (!this._guest || this.actor?.uid) return '';
    return isLinkKey(this._linkKey) ? this._linkKey : '';
  }
  /** Prueba de la clave vigente en el mismo lote o transacción (las reglas la exigen con la ficha reseteada). */
  _addLinkProof(writer, rosterId) {
    const key = this._guestLinkKey();
    const id = String(rosterId || this._guestRosterId || '');
    if (!key || !id) return false;
    const { doc, serverTimestamp } = this.fs;
    writer.set(doc(this.db, 'linkProofs', id, 'k', key), { at: serverTimestamp() });
    return true;
  }
  /** Una escritura sin sesión: con clave va en lote con la prueba; sin clave, como siempre. */
  async _guestSet(ref, data, rosterId) {
    if (!this._guestLinkKey()) {
      const { setDoc } = this.fs;
      return setDoc(ref, data);
    }
    const { writeBatch } = this.fs;
    const batch = writeBatch(this.db);
    batch.set(ref, data);
    this._addLinkProof(batch, rosterId);
    return batch.commit();
  }
  /** Staff: clave vigente de la ficha (vacío si nunca se reseteó). */
  rosterLinkKey(rosterId) {
    return String(this.state.rosterLocks?.[String(rosterId || '')] || '');
  }
  async resetPlayerLink(rosterId) {
    const id = String(rosterId || '').trim();
    const person = (this.state.roster || []).find((row) => row.id === id);
    if (!id || !person) throw Object.assign(new Error('Este jugador no está en Jugadores.'), { code: 'no-roster' });
    const { doc, writeBatch, updateDoc, deleteDoc } = this.fs;
    const key = newLinkKey();
    const before = this.rosterLinkKey(id);
    const now = Date.now();
    const me = this._actor();
    const batch = writeBatch(this.db);
    batch.set(doc(this.db, 'rosterLocks', id), { key, at: now, by: me.uid, byName: String(me.name || '').slice(0, 60) });
    batch.set(doc(this.db, 'rosterLinks', id), { locked: true, at: now });
    batch.set(doc(this.db, 'rosterLinks', id, 'k', key), rosterMirror(person));
    await batch.commit();
    this.state.rosterLocks = { ...(this.state.rosterLocks || {}), [id]: key };
    this._mirrorSeen = { ...(this._mirrorSeen || {}), [id]: { key, person: rosterMirror(person) } };
    if (before && before !== key) {
      try { await deleteDoc(doc(this.db, 'rosterLinks', id, 'k', before)); } catch { /* la regla ya la niega por clave */ }
    }
    // Las anotaciones desde hoy pasan a la clave nueva: así las ve el link nuevo.
    let updated = 0;
    let missed = 0;
    for (const pid of linkKeyTargets(this.state.players, id, key, todayISO())) {
      try {
        await updateDoc(doc(this.db, 'players', pid), { linkKey: key });
        updated += 1;
      } catch (error) {
        if (!permissionDenied(error)) throw error;
        missed += 1;
      }
    }
    await this._sgRekeyLink(id, key);
    this._emit();
    return { key, updated, missed };
  }
  /** v334: grupos, invitados y nombres anteriores pasan al link nuevo. */
  async _sgRekeyLink(rosterId, key) {
    const { doc, updateDoc, getDocs, collection, query, where } = this.fs;
    if (!doc || !this.db) return;
    const touch = async (col, did) => {
      try { await updateDoc(doc(this.db, col, did), { linkKey: key }); } catch { /* no existe o no es visible */ }
    };
    let groups = [];
    try { groups = (await getDocs(query(collection(this.db, 'selfGuestGroups'), where('rosterId', '==', rosterId)))).docs.map((d) => ({ id: d.id, ...d.data() })); } catch { /* sigue con lo cargado */ }
    const guests = new Set();
    const orgs = new Set();
    for (const g of groups) {
      await touch('selfGuestGroups', g.id);
      this._sgSeen?.set(g.id, { ...g, linkKey: key });
      for (const pid of g.ids || []) guests.add(pid);
      if (g.organizerUid) orgs.add(g.organizerUid);
    }
    for (const p of this.state.players || []) {
      if (p.selfGuest === true && p.hostRosterId === rosterId) guests.add(p.id);
      if (p.rosterId === rosterId && p.addedByUid) orgs.add(p.addedByUid);
    }
    const person = (this.state.roster || []).find((r) => r.id === rosterId);
    for (const h of person?.holders || []) orgs.add(h);
    orgs.add(this.actor?.uid || '');
    await Promise.all([...guests].map(async (pid) => {
      try { await updateDoc(doc(this.db, 'players', pid), { hostRosterId: rosterId, selfKey: key }); } catch { /* no está */ }
    }));
    await Promise.all([...orgs].filter(Boolean).map((o) => touch('selfGuestBooks', rosterId + '__' + o)));
  }
  /** Staff: si cambió el nombre o la guardia de una ficha reseteada, se actualiza lo que ve el link. */
  async _syncLinkMirrors() {
    if (this._guest || !this.fs || !this.actor?.uid) return;
    const locks = this.state.rosterLocks || {};
    const seen = this._mirrorSeen || (this._mirrorSeen = {});
    const { doc, setDoc } = this.fs;
    // v303: la copia ya escrita (misma clave y mismos datos) se recuerda en el teléfono: al volver a abrir la
    // app no se reescriben todas. Y la ficha se busca en un índice, no recorriendo Jugadores por cada link.
    const stored = mirrorStore(this.actor.uid);
    const byId = new Map((this.state.roster || []).map((row) => [row.id, row]));
    let dirty = false;
    for (const [id, key] of Object.entries(locks)) {
      const person = byId.get(id);
      if (!person || !canResetLink(person, this.actor)) continue;
      const last = seen[id];
      if (last && last.key === key && sameMirror(last.person, person)) continue;
      const mirror = rosterMirror(person);
      const stamp = key + '|' + JSON.stringify(mirror);
      seen[id] = { key, person: mirror };
      if (stored.map[id] === stamp) continue;
      // v304: se anota antes de mandarla (la confirmación espera al servidor; si la app se cierra antes o la
      // escritura queda pendiente, antes se reescribía en cada apertura).
      stored.map[id] = stamp;
      stored.save();
      try {
        await setDoc(doc(this.db, 'rosterLinks', id, 'k', key), mirror);
      } catch (error) {
        console.error(error?.code || 'sin-codigo', error);
        if (error?.code !== 'permission-denied') {
          delete seen[id];
          if (stored.map[id] === stamp) { delete stored.map[id]; stored.save(); }
        }
      }
    }
    if (dirty) stored.save();
  }
  shareOrganizer(token) {
    const id = String(token || '').trim();
    const current = this.state.shareOrganizer;
    if (!id || !current || current.token !== id) return null;
    return current;
  }
  async ensureShareToken(uid, name) {
    const owner = String(uid || '').trim();
    const label = String(name || '').trim().replace(/\s+/g, ' ').slice(0, 40);
    if (!owner || !label) return '';
    const { collection, query, where, getDocs, doc, setDoc } = this.fs;
    const found = await getDocs(query(collection(this.db, 'shareTokens'), where('uid', '==', owner)));
    if (!found.empty) return found.docs[0].id;
    const token = newShareToken();
    await setDoc(doc(this.db, 'shareTokens', token), { uid: owner, name: label, createdAt: Date.now() });
    return token;
  }
  _queryFromPlan(plan) {
    const { collection, query, where, orderBy, limit } = this.fs;
    const parts = [];
    for (const filter of plan.filters || []) parts.push(where(filter.field, filter.op, filter.value));
    if (plan.orderBy?.length) parts.push(orderBy(plan.orderBy[0], plan.orderBy[1] || 'asc'));
    if (plan.limit) parts.push(limit(plan.limit));
    return query(collection(this.db, plan.collection), ...parts);
  }
  async _getShareTokenFromServer(token) {
    const tok = String(token || '').trim();
    if (!tok || !this.fs || !this.db) return { status: 'error' };
    const { doc, getDoc } = this.fs;
    const snap = await withLookupTimeout(getDoc(doc(this.db, 'shareTokens', tok), { source: 'server' }), SHARE_TOKEN_LOOKUP_MS);
    return shareTokenFromServerSnap(snap);
  }
  async _getShareTokenFromRest(token) {
    const tok = String(token || '').trim();
    if (!tok) return { status: 'error' };
    let wire;
    try { wire = this._firestoreWire(); }
    catch {
      wire = {
        projectId: firebaseConfig.projectId,
        host: 'firestore.googleapis.com',
        ssl: true,
        apiKey: firebaseConfig.apiKey,
        database: '(default)',
      };
    }
    const ac = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ac ? setTimeout(() => ac.abort(), SHARE_TOKEN_LOOKUP_MS) : 0;
    try {
      return await fetchShareTokenRest({
        host: wire.host,
        ssl: wire.ssl,
        projectId: wire.projectId,
        database: wire.database,
        apiKey: wire.apiKey,
        token: tok,
        signal: ac?.signal,
      });
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
  _guestRestWire() {
    const testRun = (typeof process !== 'undefined' && process.env && process.env.NODE_TEST_CONTEXT)
      || (typeof globalThis !== 'undefined' && globalThis.__F7C_TEST);
    const emulatorHost = (typeof globalThis !== 'undefined' && globalThis.__F7C_EMULATOR_HOST)
      || (typeof process !== 'undefined' && process.env && process.env.FIRESTORE_EMULATOR_HOST)
      || '';
    try {
      const wire = this._firestoreWire();
      if (testRun && !emulatorHost) throw new Error('Las pruebas no leen Firebase real. Usá el emulador.');
      return wire;
    } catch (error) {
      if (testRun && !emulatorHost) throw error;
      return {
        projectId: firebaseConfig.projectId,
        host: 'firestore.googleapis.com',
        ssl: true,
        apiKey: firebaseConfig.apiKey,
        database: '(default)',
      };
    }
  }
  async _guestRestCall(run) {
    const wire = this._guestRestWire();
    const ac = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ac ? setTimeout(() => ac.abort(), SHARE_TOKEN_LOOKUP_MS) : 0;
    try {
      return await run(wire, ac?.signal);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
  async _getGuestRestDocument(segments) {
    return this._guestRestCall((wire, signal) => fetchFirestoreRestDocument({
      host: wire.host, ssl: wire.ssl, projectId: wire.projectId, database: wire.database,
      apiKey: wire.apiKey, segments, signal,
    }));
  }
  async _getGuestRestQuery(plan) {
    return this._guestRestCall((wire, signal) => fetchFirestoreRestQuery({
      host: wire.host, ssl: wire.ssl, projectId: wire.projectId, database: wire.database,
      apiKey: wire.apiKey, plan, signal,
    }));
  }
  _listenGuest(rosterId) {
    const id = String(rosterId || '').trim();
    if (!id || !this.fs) return;
    this._guest = true;
    this._guestRosterId = id;
    this._queryDay = this._queryDay || todayISO();
    this.loadSignupLimit();
    const today = this._queryDay;
    const { doc, onSnapshot } = this.fs;
    const seen = { roster: false, matches: false, players: false, share: !this._shareToken };
    if (this._guestBlocksFor !== id) { this._guestBlocks = new Map(); this._guestBlockWaits = new Map(); this._guestBlocksFor = id; }
    // v247: hasta saber si algún organizador lo suspendió, la página no muestra partidos.
    this.state.guestReady = false;
    this.state.guestAccessError = false;
    this.state.guestHiddenError = false;
    let matchesPending = false;
    const rows = (snap) => snap.docs.map((item) => ({ id: item.id, ...item.data() }));
    const publish = () => {
      if (!seen.roster || !seen.matches || !seen.players || !seen.share || matchesPending) return;
      this.state.guestReady = true;
      this.serverOk = true;
      this.state.playersReady = true;
      this._emit();
    };
    // v237: con el link reseteado, la clave del link filtra cada consulta de la ficha.
    const linkKey = this._guestLinkKey();
    this.linkInvalid = false;
    const plan = guestListenPlan({ rosterId: id, today, linkKey });
    this.state.guestMatchError = '';
    this.state.guestShareError = '';
    this.state.shareOrganizer = null;
    if (this._shareWaitTimer) { clearTimeout(this._shareWaitTimer); this._shareWaitTimer = 0; }
    if (this._shareHoldTimer) { clearTimeout(this._shareHoldTimer); this._shareHoldTimer = 0; }
    this._emit();
    this._guestBuckets = { open: [], link: [], openPlayers: [], linkPlayers: [] };
    let armedFor = null;
    const showMatches = () => {
      const byId = new Map();
      for (const row of this._guestBuckets.open) byId.set(row.id, row);
      for (const row of this._guestBuckets.link) byId.set(row.id, row);
      const all = [...byId.values()].filter((match) => match.playerVisible !== false && match.cancelled !== true);
      // v247: un partido se muestra solo si ya se sabe que ninguno de sus organizadores
      // lo suspendió. Mientras se pregunta, no está; si la consulta falla, tampoco.
      const uids = [...new Set(all.flatMap((match) => matchOrganizerUids(match)))];
      const stateOf = (uid) => this._guestBlockOf(uid);
      this.state.matches = all.filter((match) => matchOrganizerUids(match).every((uid) => stateOf(uid) === 'clear'));
      this.state.guestHiddenError = all.some((match) => matchOrganizerUids(match).some((uid) => stateOf(uid) === 'error'));
      const unknown = uids.filter((uid) => !stateOf(uid) || stateOf(uid) === 'pending');
      matchesPending = unknown.length > 0;
      if (matchesPending) {
        void this._checkGuestBlocks(unknown).then(() => {
          if (this._guestRosterId !== id) return;
          showMatches();
          publish();
          if (this.state.guestReady) this._emit();
        });
      }
    };
    const showPlayers = () => {
      const byId = new Map();
      for (const row of this._guestBuckets.openPlayers) if (row.rosterId === id) byId.set(row.id, row);
      for (const row of this._guestBuckets.linkPlayers) if (row.rosterId === id) byId.set(row.id, row);
      this.state.players = [...byId.values()];
    };
    const armMatches = (organizerUid) => {
      const token = String(this._shareToken || '');
      const key = `${organizerUid}|${token}`;
      if (armedFor === key && this._named?.['guest-matches']) return;
      armedFor = key;
      const plan = guestListenPlan({ rosterId: id, today, organizerUid, shareToken: token, linkKey });
      const visible = (snap) => rows(snap);
      const onMatches = (snap) => {
        this._guestBuckets.open = visible(snap);
        showMatches();
        this.state.guestMatchError = '';
        seen.matches = true;
        publish();
      };
      const onMatchesError = (error) => {
        if (error?.code === 'failed-precondition' && organizerUid) {
          // v309: sin consulta por createdByUid (las reglas ya no la dejan sin sesión).
          const fallback = guestListenPlan({ rosterId: id, today, organizerUid: '', shareToken: '', linkKey });
          this._swap('guest-matches', onSnapshot(this._queryFromPlan(fallback.matches), onMatches, () => {
            this._guestBuckets.open = [];
            showMatches();
            this.state.guestMatchError = 'No se pudieron cargar los partidos.';
            seen.matches = true;
            publish();
          }));
          return;
        }
        console.error(error?.code || 'sin-codigo', error);
        this._guestBuckets.open = [];
        showMatches();
        if (!this._guestBuckets.link.length) this.state.guestMatchError = 'No se pudieron cargar los partidos.';
        seen.matches = true;
        publish();
      };
      this._swap('guest-matches', onSnapshot(this._queryFromPlan(plan.matches), onMatches, onMatchesError));
      void this._primeGuestQuery(id, plan.matches, onMatches);
      if (plan.linkMatches) {
        const onLinkMatches = (snap) => {
          this._guestBuckets.link = visible(snap);
          showMatches();
          this.state.guestMatchError = '';
          publish();
        };
        this._swap('guest-link-matches', onSnapshot(this._queryFromPlan(plan.linkMatches), onLinkMatches, (error) => {
          console.error(error?.code || 'sin-codigo', error);
          this._guestBuckets.link = [];
          showMatches();
        }));
        void this._primeGuestQuery(id, plan.linkMatches, onLinkMatches);
      } else this._swap('guest-link-matches', null);
      if (plan.linkPlayers) {
        const onLinkPlayers = (snap) => {
          this._guestBuckets.linkPlayers = rows(snap);
          showPlayers();
          if (seen.players) this._emit();
        };
        this._swap('guest-link-players', onSnapshot(this._queryFromPlan(plan.linkPlayers), onLinkPlayers, (error) => {
          console.error(error?.code || 'sin-codigo', error);
          this._guestBuckets.linkPlayers = [];
          showPlayers();
        }));
        void this._primeGuestQuery(id, plan.linkPlayers, onLinkPlayers);
      } else this._swap('guest-link-players', null);
    };
    if (this._shareToken) {
      // v261: un exists:false de la caché no es definitivo; se espera el del servidor.
      const holdShare = () => typeof globalThis !== 'undefined' && globalThis.__F7C_HOLD_SHARE === true;
      const shareWaitMs = typeof globalThis !== 'undefined' && Number(globalThis.__F7C_SHARE_WAIT_MS) > 0
        ? Number(globalThis.__F7C_SHARE_WAIT_MS)
        : SHARE_TOKEN_WAIT_MS;
      const markShareSettled = () => {
        if (this._shareWaitTimer) { clearTimeout(this._shareWaitTimer); this._shareWaitTimer = 0; }
        seen.share = true;
      };
      const failShare = () => {
        this.state.shareOrganizer = null;
        this.state.guestShareError = SHARE_TOKEN_LOAD_ERROR;
        markShareSettled();
        // v261: los partidos no se piden si el token falló, así que publish() no
        // llega a guestReady. Hay que emitir igual para que se vea el error.
        this._emit();
      };
      const applyShareReady = (info) => {
        const uid = String(info?.uid || '').trim();
        if (!uid) return false;
        this.state.guestShareError = '';
        this.state.shareOrganizer = { uid, name: String(info.name || ''), token: this._shareToken };
        armMatches(uid);
        const done = () => {
          // v247: si no se pudo saber, ni la lista ni «NO TENÉS ACCESO»: un aviso para reintentar.
          this.state.guestAccessError = this._guestBlockOf(uid) === 'error';
          markShareSettled();
          publish();
          if (this.state.guestReady) this._emit();
        };
        void this._checkGuestBlocks([uid]).then(done, done);
        return true;
      };
      const applyShareSnap = (snap) => {
        const data = snap.exists() ? snap.data() : null;
        const uid = data?.uid ? String(data.uid) : '';
        const fromCache = snap.metadata?.fromCache === true;
        const state = shareTokenSnapshotState({ exists: snap.exists(), fromCache, uid });
        if (state === 'pending') return;
        if (state !== 'ready') { failShare(); return; }
        applyShareReady({ uid, name: data.name || '' });
      };
      const lookupShareAfterWait = async () => {
        if (this._guestRosterId !== id || seen.share) return;
        const token = String(this._shareToken || '');
        const result = await resolveShareTokenAfterWait({
          getFromServer: () => this._getShareTokenFromServer(token),
          getFromRest: () => this._getShareTokenFromRest(token),
        });
        if (this._guestRosterId !== id || seen.share) return;
        if (result.status === 'ready' && applyShareReady(result.data)) return;
        failShare();
      };
      const queueShareSnap = (snap) => {
        this._pendingShareSnap = snap;
        const flush = () => {
          if (this._guestRosterId !== id) return;
          if (holdShare()) {
            this._shareHoldTimer = setTimeout(flush, 50);
            return;
          }
          this._shareHoldTimer = 0;
          const next = this._pendingShareSnap;
          this._pendingShareSnap = null;
          if (next) applyShareSnap(next);
        };
        if (holdShare()) {
          if (!this._shareHoldTimer) this._shareHoldTimer = setTimeout(flush, 50);
          return;
        }
        if (this._shareHoldTimer) { clearTimeout(this._shareHoldTimer); this._shareHoldTimer = 0; }
        this._pendingShareSnap = null;
        applyShareSnap(snap);
      };
      this._shareWaitTimer = setTimeout(() => {
        if (this._guestRosterId !== id || seen.share) return;
        void lookupShareAfterWait();
      }, shareWaitMs);
      let shareTries = 0;
      const listenShare = () => {
        this._swap('guest-share', onSnapshot(doc(this.db, 'shareTokens', this._shareToken), { includeMetadataChanges: true }, queueShareSnap, (error) => {
          console.error(error?.code || 'sin-codigo', error);
          shareTries += 1;
          if (shareTries < 2) { listenShare(); return; }
          void lookupShareAfterWait();
        }));
      };
      if (typeof globalThis !== 'undefined' && globalThis.__F7C_SHARE_TEST_CACHE_MISS === true) {
        queueShareSnap({ exists: () => false, data: () => null, metadata: { fromCache: true } });
      }
      listenShare();
    } else {
      this.state.shareOrganizer = null;
      armMatches('');
    }
    const noRoster = () => {
      this.state.roster = [];
      this.state.rosterError = null;
      seen.roster = true;
      publish();
    };
    const applyRosterData = (data) => {
      if (!data && linkKey) return false;
      this.linkInvalid = false;
      this.state.roster = data ? [{ id, ...data }] : [];
      this.state.rosterError = null;
      seen.roster = true;
      publish();
      return true;
    };
    const loadRosterFromServer = async () => {
      try {
        const { getDoc } = this.fs;
        const snap = await withLookupTimeout(getDoc(rosterRef, { source: 'server' }), SHARE_TOKEN_LOOKUP_MS);
        const data = snap.exists() ? snap.data() : null;
        if (applyRosterData(data)) return true;
      } catch { /* se prueba REST */ }
      try {
        const segments = linkKey ? ['rosterLinks', id, 'k', linkKey] : ['roster', id];
        const result = await this._getGuestRestDocument(segments);
        if (result.status === 'ready' && applyRosterData(result.data)) return true;
      } catch { /* sigue el camino de link inválido */ }
      return false;
    };
    // Sin la ficha: si la ficha se reseteó, el link es viejo (o la clave no es la vigente).
    const rosterDenied = async () => {
      if (await loadRosterFromServer()) return;
      try {
        const { getDoc } = this.fs;
        const flag = await getDoc(doc(this.db, 'rosterLinks', id));
        if (flag.exists() && flag.data()?.locked === true) this.linkInvalid = true;
      } catch { /* sin el aviso: «NO TENÉS ACCESO» */ }
      noRoster();
    };
    const rosterRef = linkKey ? doc(this.db, 'rosterLinks', id, 'k', linkKey) : doc(this.db, 'roster', id);
    this._swap('guest-roster', onSnapshot(rosterRef, (snap) => {
      const data = snap.exists() ? snap.data() : null;
      const fromCache = snap.metadata?.fromCache === true;
      // v263: un miss solo de la caché no es «sin ficha»; se pregunta al servidor/REST.
      if (!data && (linkKey || fromCache)) { void rosterDenied(); return; }
      applyRosterData(data);
    }, () => { void rosterDenied(); }));
    void loadRosterFromServer();
    this._seenRoster = id;
    const onSeen = (snap) => {
      this.state.confirmSeen = snap.docs.filter((item) => item.data()?.seen === true).map((item) => item.id);
      if (seen.players) this._emit();
    };
    this._swap('guest-seen', onSnapshot(this._queryFromPlan(plan.seen), onSeen, () => {
      this.state.confirmSeen = [];
      if (seen.players) this._emit();
    }));
    if (plan.seen) void this._primeGuestQuery(id, plan.seen, onSeen);
    const onOpenPlayers = (snap) => {
      this._guestBuckets.openPlayers = rows(snap);
      showPlayers();
      seen.players = true;
      publish();
    };
    this._swap('guest-players', onSnapshot(this._queryFromPlan(plan.players), onOpenPlayers, () => {
      this._guestBuckets.openPlayers = [];
      showPlayers();
      seen.players = true;
      publish();
    }));
    if (plan.players) void this._primeGuestQuery(id, plan.players, onOpenPlayers);
  }

  async _primeGuestQuery(rosterId, plan, onSnap) {
    if (!plan || typeof onSnap !== 'function') return;
    const stillHere = () => this._guestRosterId === rosterId;
    const rest = this._getGuestRestQuery(plan).then((result) => {
      if (!stillHere() || result.status !== 'ready') return;
      const docs = (result.data || []).map((row) => {
        const { id, ...data } = row;
        return { id, data: () => data };
      });
      onSnap({ docs });
    }).catch(() => {});
    try {
      const { getDocs } = this.fs;
      if (getDocs) {
        const snap = await withLookupTimeout(getDocs(this._queryFromPlan(plan), { source: 'server' }), SHARE_TOKEN_LOOKUP_MS);
        if (stillHere() && snap) onSnap(snap);
      }
    } catch { /* el REST sigue en paralelo */ }
    await rest;
  }
  _listenUpcoming() {
    const today = this._queryDay || todayISO();
    const q = this._applyMatchPlan(matchQueryPlan('upcoming', null, today));
    const { onSnapshot } = this.fs;
    // v253: con metadatos. Si lo de la caché ya era igual a lo del servidor, sin
    // esto no llegaba nunca un snapshot «del servidor» y a los 15 s salía el
    // cartel de que no hay conexión, aunque la hubiera.
    let had = false;
    const un = onSnapshot(q, { includeMetadataChanges: true }, (snap) => {
      const wasCache = this.state.fromCache;
      this._noteSnap(snap);
      if (had && !snap.docChanges().length) {
        // Solo cambió de dónde vino (caché → servidor) o si hay escrituras pendientes.
        if (wasCache !== this.state.fromCache) this._emit();
        return;
      }
      had = true;
      this._buckets.matches.upcoming = this._takeMatchSnap(snap);
      // v253: los partidos de Próximos ya llegaron (de la caché o del servidor).
      this.state.matchesReady = true;
      this._rebuild('matches');
      // v312: Próximos ya tiene sus partidos; Jugadores arranca un instante después.
      this._scheduleRosterAfterMatches();
      this._backfillMatches(snap.docs);
    }, (e) => {
      this._onListenError(e);
      if (!this._retrying && !this.state.matchesReady) { this.state.matchesReady = true; this._emit(); }
      this._scheduleRosterAfterMatches();
    });
    this._swap('upcoming', un);
  }
  _listenHistory() {
    this._historyStarted = true;
    const bounds = historyBounds(this._historyFilter);
    this._historyBounds = bounds;
    this._historyGen = (this._historyGen || 0) + 1;
    this._historyToken = 0;
    this._historyFirst = [];
    this._historyOlder = [];
    this._historyCursor = '';
    this._historyBusy = false;
    this._historySeen = false;
    this.state.historyHasMore = false;
    this.state.historyLoading = false;
    // v253: hasta el primer snapshot del historial, Pasados dice «Cargando…».
    this.state.historyReady = false;
    if (bounds.empty) {
      this._buckets.matches.history = [];
      this.state.historyError = '';
      this.state.historyReady = true;
      this._swap('history', null);
      this._armRoster();
      this._rebuild('matches');
      return;
    }
    const q = this._applyMatchPlan(matchQueryPlan('history', bounds, bounds.before));
    const { onSnapshot } = this.fs;
    const gen = this._historyGen;
    const un = onSnapshot(q, (snap) => {
      this._noteSnap(snap);
      this.state.historyError = '';
      this._historySeen = true;
      this.state.historyReady = true;
      const rows = this._takeMatchSnap(snap);
      if (bounds.mode !== 'recent') {
        this._historyFirst = rows;
        this.state.historyHasMore = false;
        this._publishHistory();
        return;
      }
      this._applyHistoryPage(rows, gen);
    }, (e) => {
      if (e?.code === 'failed-precondition') {
        this.state.historyError = e.message || 'Falta un índice de Firestore para el historial.';
        this.state.historyReady = true;
        this._buckets.matches.history = [];
        this._armRoster();
        this._rebuild('matches');
        return;
      }
      this._onListenError(e);
      if (!this._retrying && !this.state.historyReady) { this.state.historyReady = true; this._emit(); }
    });
    this._swap('history', un);
  }
  async _matchesOnDay(date) {
    const { collection, query, where, getDocs } = this.fs;
    const uid = this.actor?.uid;
    if (!uid || !date || !getDocs) return [];
    const base = collection(this.db, 'matches');
    const [star, mine] = await Promise.all([
      getDocs(query(base, where('viewers', 'array-contains', EVERYONE), where('date', '==', date))),
      getDocs(query(base, where('viewers', 'array-contains', uid), where('date', '==', date))),
    ]);
    const byId = new Map();
    for (const row of [...this._docRows(star), ...this._docRows(mine)]) if (row?.id) byId.set(row.id, row);
    return [...byId.values()];
  }
  async _finishHistoryPage(limited, gen) {
    const rows = limited || [];
    let oldest = '';
    for (const match of rows) if (match?.date && (!oldest || match.date < oldest)) oldest = match.date;
    if (rows.length < HISTORY_PAGE || !oldest) return historyPageMerge(rows, [], HISTORY_PAGE);
    const boundary = await this._matchesOnDay(oldest);
    if (gen !== this._historyGen) return null;
    return historyPageMerge(rows, boundary, HISTORY_PAGE);
  }
  async _applyHistoryPage(limited, gen) {
    const token = (this._historyToken = (this._historyToken || 0) + 1);
    let oldest = '';
    for (const match of limited || []) if (match?.date && (!oldest || match.date < oldest)) oldest = match.date;
    const hit = (limited || []).length >= HISTORY_PAGE && !!oldest;
    this._historyFirst = hit ? limited.filter((match) => match.date > oldest) : (limited || []).slice();
    this.state.historyHasMore = false;
    this.state.historyLoading = hit;
    this._publishHistory();
    if (!hit) {
      this._historyCursor = oldest;
      return;
    }
    try {
      const page = await this._finishHistoryPage(limited, gen);
      if (!page || gen !== this._historyGen || token !== this._historyToken) return;
      this._historyFirst = page.matches;
      this._historyCursor = page.before;
      this.state.historyHasMore = page.hasMore === true;
    } catch (error) {
      if (gen === this._historyGen && token === this._historyToken) this.state.historyError = 'No se pudo cargar el día completo.';
    } finally {
      if (gen === this._historyGen && token === this._historyToken) {
        this.state.historyLoading = false;
        this._publishHistory();
      }
    }
  }
  _publishHistory() {
    const byId = new Map();
    for (const match of [...(this._historyFirst || []), ...(this._historyOlder || [])]) {
      if (match?.id) byId.set(match.id, match);
    }
    this._buckets.matches.history = [...byId.values()];
    this._armRoster();
    this._rebuild('matches');
    this._widenFromMatches(this._buckets.matches.history);
  }
  _listenLog() {
    if (!this.fs) return;
    const uid = this.actor?.uid || '';
    if (!uid) {
      this.state.log = [];
      this.state.logError = '';
      this.state.logReady = true;
      this._swap('log', null);
      this._emit();
      return;
    }
    // v253: hasta el primer snapshot de estas fechas, Registro dice «Cargando…».
    this.state.logReady = false;
    const { start, end } = rangeMillis(this._logRange || {});
    const { collection, query, where, orderBy, limit, onSnapshot } = this.fs;
    const q = query(
      collection(this.db, 'log'),
      where('editors', 'array-contains-any', [uid, '*']),
      where('at', '>=', start),
      where('at', '<=', end),
      orderBy('at', 'desc'),
      limit(this._logLimit || LOG_LIMIT),
    );
    const un = onSnapshot(q, (snap) => {
      this._lazySeen ||= new Set(); this._lazySeen.add('log');
      const rows = snap.docs.map((item) => ({ id: item.id, ...item.data() }));
      // v319: cursor para las páginas siguientes: el último documento de la tanda inicial.
      this._logBase = { count: snap.docs.length, last: snap.docs.length ? snap.docs[snap.docs.length - 1] : null };
      this.state.log = mergeOlderLog(rows.filter((row) => canSeeLog(row, uid, this.state.matches)), this._logOlder);
      this.state.logError = '';
      this.state.logReady = true;
      this._emit();
    }, (e) => {
      this.state.log = [];
      this.state.logError = e?.code === 'failed-precondition'
        ? 'Falta el índice de Firestore del registro (editors + at).'
        : (e?.code === 'permission-denied'
          ? 'No se puede leer el registro. Hay que publicar las reglas de Firestore.'
          : ('No se pudo leer el registro: ' + (e?.message || e?.code || e)));
      this.state.logReady = true;
      this._emit();
    });
    this._swap('log', un);
  }
  /** v254: la agenda cargada (ya con el nombre y apodo de este organizador). No lee nada. */
  _logRoster() {
    return Array.isArray(this.state.roster) ? this.state.roster : [];
  }
  _noteSnap(snap) {
    const meta = snap?.metadata;
    if (!meta) return;
    // v253: cualquier respuesta del servidor cuenta como conexión.
    if (meta.fromCache !== true) this.serverOk = true;
    this.state.fromCache = meta.fromCache === true;
    this.state.pending = meta.hasPendingWrites === true;
  }
  _rebuild(kind) {
    const priority = kind === 'matches' ? ['opened', 'history', 'upcoming', 'roster'] : ['broad', 'narrow', 'roster'];
    this.state[kind] = mergeDocsById(this._buckets[kind] || {}, priority);
    this._emit();
    if (kind === 'players') {
      this._migrateContacts();
      this._syncPlayerContacts();
    }
  }
  _dropRosterDocs() {
    for (const un of this._rosterDocUnsubs || []) {
      try { un(); } catch { /* ya cerrado */ }
    }
    this._rosterDocUnsubs = [];
    this._rosterIdsKey = '';
  }
  _dropRoster() {
    this._rosterGen = (this._rosterGen || 0) + 1;
    for (const un of this._rosterUnsubs || []) {
      try { un(); } catch { /* ya cerrado */ }
    }
    this._rosterUnsubs = [];
    this._dropRosterDocs();
    this._rosterParts = { players: {}, confirmations: {} };
    this._rosterExtraKeys = new Set();
    if (this._buckets?.players) this._buckets.players.roster = [];
    if (this._buckets?.confirmations) this._buckets.confirmations.roster = [];
    if (this._buckets?.matches) this._buckets.matches.roster = [];
    this._compRoster = [];
  }
  _rosterListen(ref, onNext, onErr, kind = 'dates') {
    const { onSnapshot } = this.fs;
    const un = onSnapshot(ref, onNext, onErr || (() => {}));
    const list = kind === 'docs' ? '_rosterDocUnsubs' : '_rosterUnsubs';
    this[list] = this[list] || [];
    this[list].push(un);
    return un;
  }
  _rosterFail(error) {
    if (error?.code === 'failed-precondition') {
      this.state.rosterError = 'Falta el índice de Firestore para los jugadores del historial (matchId + viewers).';
    } else if (error?.code === 'permission-denied') {
      this.state.rosterError = 'No se pudieron leer los jugadores del historial.';
    } else {
      this.state.rosterError = 'No se pudieron cargar los jugadores del historial.';
    }
    this._emit();
  }
  _docRows(snap) {
    return (snap?.docs || []).map((item) => ({ id: item.id, ...item.data() }));
  }
  _armRoster() {
    if (!this.fs || this._guest || !this.actor?.uid || !this._buckets?.matches) return;
    const today = this._queryDay || todayISO();
    const opened = (this._buckets.matches.opened || []).filter((match) => match?.date && match.date < today);
    const dates = rosterDatesOf([...(this._buckets.matches.history || []), ...opened]);
    const key = dates.join('|');
    if (key === this._rosterKey) return;
    const prev = String(this._rosterKey || '').split('|').filter(Boolean);
    const added = dates.filter((date) => !prev.includes(date));
    const removed = prev.filter((date) => !dates.includes(date));
    if (this._rosterKey && !removed.length && added.length) {
      this._rosterKey = key;
      this.state.rosterWatch = dates;
      this._listenRosterDates(added, true);
      return;
    }
    this._rosterKey = key;
    this._dropRoster();
    this.state.rosterWatch = dates;
    this.state.rosterCovered = [];
    this.state.rosterDates = [];
    this.state.rosterError = '';
    if (!dates.length) return;
    this._listenRosterDates(dates, false);
  }
  _listenRosterDates(dates, append = false) {
    const gen = this._rosterGen;
    const uid = this.actor.uid;
    const { collection, query, where } = this.fs;
    const chunks = chunkList(dates, 30);
    const got = {};
    const take = (part, index, snap) => {
      if (gen !== this._rosterGen) return;
      got[`${part}:${index}`] = this._docRows(snap);
      if (!chunks.every((_, i) => got[`star:${i}`] && got[`mine:${i}`])) return;
      const byId = new Map();
      for (const rows of Object.values(got)) {
        for (const match of rows) if (match?.id) byId.set(match.id, match);
      }
      const today = this._queryDay || todayISO();
      const ids = new Set();
      if (append) {
        const prevMatches = new Map((this._buckets.matches.roster || []).map((match) => [match.id, match]));
        for (const match of byId.values()) prevMatches.set(match.id, match);
        this._buckets.matches.roster = [...prevMatches.values()];
        const settled = new Set(this.state.rosterDates || []);
        for (const date of dates) settled.add(date);
        this.state.rosterDates = [...settled].sort();
        for (const match of this._buckets.matches.history || []) {
          if (match?.id && dates.includes(match.date)) ids.add(match.id);
        }
        for (const match of byId.values()) if (match?.id) ids.add(match.id);
      } else {
        this._buckets.matches.roster = [...byId.values()];
        this.state.rosterDates = dates.slice();
        ids.clear();
        for (const id of byId.keys()) ids.add(id);
        for (const match of this._buckets.matches.history || []) if (match?.id) ids.add(match.id);
        for (const match of this._buckets.matches.opened || []) {
          if (match?.id && match.date && match.date < today) ids.add(match.id);
        }
      }
      const idKey = [...ids].sort().join('|');
      this._rebuild('matches');
      if (append) {
        this._rosterExtraKeys = this._rosterExtraKeys || new Set();
        if (this._rosterExtraKeys.has(idKey)) return;
        this._rosterExtraKeys.add(idKey);
      } else if (idKey === this._rosterIdsKey) return;
      if (!append) {
        this.state.rosterCovered = [];
        this._dropRosterDocs();
      }
      this._rosterIdsKey = append ? `${this._rosterIdsKey || ''}|${idKey}` : idKey;
      const prefix = append ? `more:${dates.join(',')}` : 'page';
      this._listenRosterDocs('players', [...ids], gen, prefix);
      this._listenRosterDocs('confirmations', [...ids], gen, `c:${prefix}`);
      this._listenRosterCompensations(dates, gen, append);
    };
    const base = collection(this.db, 'matches');
    chunks.forEach((chunk, index) => {
      this._rosterListen(
        query(base, where('viewers', 'array-contains', '*'), where('date', 'in', chunk)),
        (snap) => take('star', index, snap),
        (error) => this._rosterFail(error),
      );
      this._rosterListen(
        query(base, where('viewers', 'array-contains', uid), where('date', 'in', chunk)),
        (snap) => take('mine', index, snap),
        (error) => this._rosterFail(error),
      );
    });
  }
  _listenRosterDocs(kind, ids, gen, prefix = 'page') {
    const chunks = chunkList(ids, 30);
    if (!chunks.length) {
      if (kind === 'players' && prefix === 'page') this.state.rosterCovered = [];
      if (prefix === 'page') this._buckets[kind].roster = [];
      if (prefix === 'page') this._rebuild(kind);
      return;
    }
    const uid = this.actor.uid;
    const { collection, query, where } = this.fs;
    const note = (key, part, docs, chunk) => {
      if (gen !== this._rosterGen) return;
      this._rosterParts = this._rosterParts || { players: {}, confirmations: {} };
      const bucket = this._rosterParts[kind] || (this._rosterParts[kind] = {});
      const entry = bucket[key] || (bucket[key] = { ids: chunk });
      entry.ids = chunk;
      entry[part] = docs;
      const covered = [];
      const all = [];
      for (const item of Object.values(bucket)) {
        if (!item.star || !item.mine) continue;
        covered.push(...(item.ids || []));
        all.push(...item.star, ...item.mine);
      }
      const byId = new Map();
      for (const row of all) if (row?.id) byId.set(row.id, row);
      this._buckets[kind].roster = [...byId.values()];
      if (kind === 'players') {
        this.state.rosterCovered = [...new Set(covered)];
        const wanted = new Set();
        for (const item of Object.values(bucket)) for (const id of item.ids || []) wanted.add(id);
        if ([...wanted].every((id) => this.state.rosterCovered.includes(id))) this.state.rosterError = '';
      }
      this._rebuild(kind);
    };
    const base = collection(this.db, kind);
    chunks.forEach((chunk, index) => {
      const key = `${prefix}:${index}`;
      this._rosterListen(
        query(base, where('matchId', 'in', chunk), where('viewers', 'array-contains', '*')),
        (snap) => note(key, 'star', this._docRows(snap), chunk),
        (error) => {
          if (kind === 'players') this._rosterFail(error);
          else note(key, 'star', [], chunk);
        },
        'docs',
      );
      this._rosterListen(
        query(base, where('matchId', 'in', chunk), where('viewers', 'array-contains', uid)),
        (snap) => note(key, 'mine', this._docRows(snap), chunk),
        (error) => {
          if (kind === 'players') this._rosterFail(error);
          else note(key, 'mine', [], chunk);
        },
        'docs',
      );
    });
  }
  _listenRosterCompensations(dates, gen, append = false) {
    const { collection, query, where } = this.fs;
    const chunks = chunkList(dates, 30);
    const parts = {};
    const note = (index, docs) => {
      if (gen !== this._rosterGen) return;
      parts[index] = docs;
      if (Object.keys(parts).length < chunks.length) return;
      const rows = Object.values(parts).flat();
      if (append) {
        const byId = new Map((this._compRoster || []).map((row) => [row.id, row]));
        for (const row of rows) if (row?.id) byId.set(row.id, row);
        this._compRoster = [...byId.values()];
      } else this._compRoster = rows;
      this._publishCompensations();
    };
    const base = collection(this.db, 'compensations');
    chunks.forEach((chunk, index) => {
      this._rosterListen(
        query(base, where('date', 'in', chunk)),
        (snap) => note(index, this._docRows(snap)),
        () => note(index, []),
        'docs',
      );
    });
  }
  _publishCompensations() {
    const byId = new Map();
    for (const row of this._compNarrow || []) if (row?.id) byId.set(row.id, row);
    for (const row of this._compRoster || []) if (row?.id) byId.set(row.id, row);
    this.state.compensations = [...byId.values()];
    this._emit();
  }
  _widenFromMatches(matches) {
    let min = '';
    for (const match of matches || []) {
      if (match?.date && (!min || match.date < min)) min = match.date;
    }
    if (min) this._widenDated(min);
  }
  _widenDated(date) {
    if (!this.fs || !/^\d{4}-\d{2}-\d{2}$/.test(date || '')) return;
    if (this._datedCutoff && date >= this._datedCutoff) return;
    this._datedCutoff = date;
    this._listenDated('players', 'matchDate');
    this._listenDated('confirmations', 'date');
    this._listenCompensations();
  }
  _listenDated(kind, field) {
    const { collection, query, where, orderBy, limit, onSnapshot } = this.fs;
    const accessIds = [EVERYONE];
    if (this.actor?.uid) accessIds.unshift(this.actor.uid);
    const cutoff = this._datedCutoff;
    const cap = kind === 'players' ? PLAYER_LISTEN : CONFIRM_LISTEN;
    const constraints = [where('viewers', 'array-contains-any', accessIds)];
    if (cutoff) constraints.push(where(field, '>=', cutoff));
    constraints.push(orderBy(field, 'desc'), limit(cap));
    const q = query(collection(this.db, kind), ...constraints);
    // v305: players escucha cambios de metadatos, igual que Próximos. Con caché persistente
    // caliente, si nada cambió en el servidor no llegaba segundo snapshot y playersReady quedaba
    // false para siempre (frenando _syncPlayerContacts y los teléfonos del Historial).
    let had = false;
    const onNext = (snap) => {
      const wasReady = this.state.playersReady;
      this._noteSnap(snap);
      if (kind === 'players') {
        const meta = snap.metadata;
        if (meta?.fromCache !== true && meta?.hasPendingWrites !== true) this.state.playersReady = true;
        if (had && !snap.docChanges().length) {
          if (!wasReady && this.state.playersReady) {
            this._emit();
            this._syncPlayerContacts();
          }
          return;
        }
        had = true;
      }
      if (!this._buckets[kind]) this._buckets[kind] = {};
      this._buckets[kind].narrow = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      this._buckets[kind].broad = [];
      this._rebuild(kind);
    };
    const onErr = (e) => {
      // Sin índice no se suelta el filtro de fecha: eso leía la colección entera.
      if (e?.code === 'failed-precondition') {
        if (kind === 'players') this.state.playersReady = true;
        this._emit();
        return;
      }
      this._onListenError(e);
    };
    const un = kind === 'players'
      ? onSnapshot(q, { includeMetadataChanges: true }, onNext, onErr)
      : onSnapshot(q, onNext, onErr);
    this._swap(kind, un);
  }
  _listenUsage() {
    if (!this.fs || this.actor?.role !== 'admin') {
      this.state.usage = null;
      this._swap('usage', null);
      return;
    }
    const { doc, onSnapshot } = this.fs;
    const day = quotaDay();
    const un = onSnapshot(doc(this.db, 'usage', day), (snap) => {
      const data = snap.exists() ? snap.data() : {};
      this.state.usage = { day, reads: data.reads || 0, writes: data.writes || 0, deletes: data.deletes || 0 };
      this._emit();
    }, () => {
      this.state.usage = { day, reads: 0, writes: 0, deletes: 0 };
      this._emit();
    });
    this._swap('usage', un);
  }
  _bindUsageFlush() {
    if (this._usageBound || typeof document === 'undefined') return;
    this._usageBound = true;
    this._usageLastFlushAt = 0;
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') this._flushUsage('hide');
    });
    window.addEventListener('pagehide', () => { this._flushUsage('hide'); });
  }
  _usageHidden() {
    return typeof document !== 'undefined' && document.visibilityState === 'hidden';
  }
  _usageHasDelta() {
    const pending = this.usageMeter?.pending;
    return !!(pending && (pending.reads || pending.writes || pending.deletes));
  }
  _armUsageFlush() {
    if (this._usageHidden()) return;
    if (this._usageTimer || typeof window === 'undefined') return;
    this._usageTimer = setTimeout(() => {
      this._usageTimer = 0;
      this._flushUsage('timer');
    }, USAGE_FLUSH_MS);
  }
  async _flushUsage(reason = 'timer') {
    const hiding = reason === 'hide';
    const decision = usageFlushDecision({
      reason: hiding ? 'hide' : 'timer',
      hidden: hiding ? true : this._usageHidden(),
      hasDelta: this._usageHasDelta(),
      lastFlushAt: this._usageLastFlushAt || 0,
      now: Date.now(),
    });
    if (decision === 'wait') {
      this._armUsageFlush();
      return;
    }
    if (decision !== 'flush') return;
    if (this._usageTimer) {
      clearTimeout(this._usageTimer);
      this._usageTimer = 0;
    }
    if (!this.fs || !this.db || !this.usageMeter || this._usageFlushing) return;
    this._usageFlushing = true;
    const batch = this.usageMeter.takePending();
    if (!batch) {
      this._usageFlushing = false;
      return;
    }
    try {
      const { doc, setDoc, increment } = this.fs;
      await setDoc(doc(this.db, 'usage', quotaDay()), {
        reads: increment(batch.reads || 0),
        writes: increment(batch.writes || 0),
        deletes: increment(batch.deletes || 0),
        updatedAt: Date.now(),
      }, { merge: true });
      this._usageLastFlushAt = Date.now();
    } catch (error) {
      this.usageMeter.restore(batch);
      console.error(error);
    } finally {
      this._usageFlushing = false;
    }
  }
  _listenCompensations() {
    const cutoff = this._compUnscoped ? '' : this._datedCutoff;
    const { collection, query, where, orderBy, limit, onSnapshot } = this.fs;
    const ref = cutoff
      ? query(collection(this.db, 'compensations'), where('date', '>=', cutoff), orderBy('date', 'desc'), limit(COMP_LISTEN))
      : query(collection(this.db, 'compensations'), orderBy('date', 'desc'), limit(COMP_LISTEN));
    const un = onSnapshot(ref, (snap) => {
      this._lazySeen ||= new Set(); this._lazySeen.add('compensations');
      this._compNarrow = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      this._publishCompensations();
    }, () => {
      this._compNarrow = [];
      this._publishCompensations();
    });
    this._swap('compensations', un);
  }
  _backfillMatches(docs) {
    // Una vez por partido y por pestaña. No pide otra lectura: usa el snapshot
    // de próximos. El historial no entra. El Registro no anota nada.
    // playerKey es el token del enlace, para que «solo yo» igual se vea en la ficha.
    if (this._guest || !this.actor?.uid || !this.fs?.writeBatch || !this.db) return;
    const apply = (token) => {
      const today = this._queryDay || todayISO();
      const rows = [];
      for (const item of docs || []) {
        const match = typeof item?.data === 'function' ? { id: item.id, ...(item.data() || {}) } : item;
        const row = playerVisibleBackfill(match, { uid: this.actor.uid, name: this.actor.name || '', today, shareToken: token });
        if (!row) continue;
        const linkOnly = Object.keys(row.patch).every((key) => key === 'playerKey');
        // v309: si falta marcar playerVisible true, no se saltea aunque ya se haya revisado.
        const needsVisible = row.patch.playerVisible === true;
        this._visibleFixed ||= new Set();
        if (needsVisible && this._visibleFixed.has(row.id)) continue;
        if (!needsVisible && this._backfilled.has(row.id) && (linkOnly || !('playerKey' in row.patch) || this._linked?.has(row.id))) continue;
        if (needsVisible) this._visibleFixed.add(row.id);
        if (!this._backfilled.has(row.id)) this._backfilled.add(row.id);
        if ('playerKey' in row.patch) {
          this._linked = this._linked || new Set();
          this._linked.add(row.id);
        }
        if (this._backfilled.has(row.id) && linkOnly && this._linked?.has(row.id) && rows.some((item) => item.id === row.id)) continue;
        rows.push(row);
      }
      saveBackfillIds(this._backfilled);
      if (!rows.length) return;
      const { doc, writeBatch, runTransaction } = this.fs;
      if (typeof runTransaction !== 'function') {
        const batch = writeBatch(this.db);
        for (const row of rows) batch.update(doc(this.db, 'matches', row.id), row.patch);
        Promise.resolve(batch.commit()).catch((error) => console.error(error?.code || 'sin-codigo', error));
        return;
      }
      // El snapshot puede ser anterior a un Guardar que puso false. No pisarlo.
      Promise.resolve((async () => {
        for (const row of rows) {
          const ref = doc(this.db, 'matches', row.id);
          await runTransaction(this.db, async (tx) => {
            const snap = await tx.get(ref);
            const data = snap.exists() ? (snap.data() || {}) : {};
            const patch = { ...row.patch };
            if ('playerVisible' in patch && (data.playerVisible === true || data.playerVisible === false)) delete patch.playerVisible;
            if (!Object.keys(patch).length) return;
            tx.update(ref, patch);
          });
        }
      })()).catch((error) => console.error(error?.code || 'sin-codigo', error));
    };
    if (!this._ownShareToken && this.fs.getDocs) {
      Promise.resolve(this.ensureShareToken(this.actor.uid, this.actor.name || '')).then((token) => {
        this._ownShareToken = token || '';
        apply(this._ownShareToken);
      }).catch((error) => console.error(error?.code || 'sin-codigo', error));
      return;
    }
    apply(this._ownShareToken || '');
  }
  /**
   * Token del enlace para un jugador que anota el organizador. Con eso la ficha
   * lo ve anotado aunque el partido sea «solo yo»: la consulta del enlace pide
   * shareToken == token y su rosterId. Primero el playerKey del partido (el
   * enlace de quien lo creó), si no el del organizador que anota.
   * Vacío si el partido no es para jugadores.
   */
  async _playerLinkToken(match) {
    if (this._guest || !this.actor?.uid || match?.playerVisible === false) return '';
    const key = playerLinkKey(match, match?.playerKey);
    if (key) return key;
    if (!this._ownShareToken && this.fs?.getDocs) {
      try { this._ownShareToken = await this.ensureShareToken(this.actor.uid, this.actor.name || ''); }
      catch { this._ownShareToken = ''; }
    }
    return playerLinkKey(match, this._ownShareToken);
  }
  async _playerKeyPatch(body) {
    if (!body || this._guest || !this.actor?.uid || !this.fs?.getDocs) return body;
    if (body.playerVisible === false) {
      body.playerKey = '';
      return body;
    }
    if (!this._ownShareToken) {
      try { this._ownShareToken = await this.ensureShareToken(this.actor.uid, this.actor.name || ''); }
      catch { this._ownShareToken = ''; }
    }
    if (this._ownShareToken) body.playerKey = this._ownShareToken;
    return body;
  }
  _listen() {
    this._stop();
    this._listening = true;
    this._lazyWanted ||= new Set();
    this._buckets = { matches: {}, players: {}, confirmations: {} };
    this._contactBuckets = { playerOwner: [], playerShared: [], rosterOwner: [], rosterShared: [], rosterReaders: [] };
    // Próximos: date >= hoy, todos. Historial: date < hoy con límite 30, o el
    // rango del filtro. Las dos consultas filtran viewers. Un partido viejo no
    // se borra: si no está en la página, se lee por id al abrirlo.
    this._queryDay = todayISO();
    const { collection, doc, query, where, onSnapshot } = this.fs;
    const uid = this.actor?.uid || '';
    const watch = (name, ref, opts, onNext, onErr) => {
      const next = (snap) => { onNext(snap); };
      const un = opts
        ? onSnapshot(ref, opts, next, (e) => this._onListenError(e, onErr))
        : onSnapshot(ref, next, (e) => this._onListenError(e, onErr));
      this._swap(name, un);
    };
    const accessIds = [EVERYONE];
    if (uid) accessIds.unshift(uid);
    this._listenUpcoming();
    // Jugadores y confirmaciones primero: la lista de hoy. Historial, registro,
    // compensaciones y el medidor no bloquean el primer dibujo.
    // v313: al abrir Próximos solo se escuchan anotados y confirmaciones desde hoy.
    // Historial (y la ventana de 120 días) arrancan bajo demanda con ensureData('history').
    if (!this._datedCutoff) {
      this._datedCutoff = this._lazyWanted.has('history')
        ? recentCutoff(this._queryDay || todayISO())
        : (this._queryDay || todayISO());
    }
    this._listenDated('players', 'matchDate');
    this._listenDated('confirmations', 'date');
    this._listenSanctionPings();
    this._listenDropNotices();
    const deferListen = () => {
      if (this._lazyWanted.has('history')) this._listenHistory();
      // v304: Registro y compensaciones se escuchan al entrar a su pantalla (ensureData) o poco después del arranque.
      if (this._lazyWanted.has('log')) this._listenLog();
      if (this._lazyWanted.has('compensations')) this._listenCompensations();
      this._armLazyFallback();
      this._listenUsage();
    };
    if (typeof setTimeout === 'function') this._deferTimer = setTimeout(deferListen, 0);
    else deferListen();
    watch('suspensions', collection(this.db, 'rosterSuspensions'), null, (snap) => {
      this.state.suspensions = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      this._emit();
      void this.syncSuspendFlags();
    }, () => {
      this.state.suspensions = [];
      this._emit();
    });
    // v304: historial de suspensiones y comportamiento: solo la ficha los muestra.
    if (this._lazyWanted.has('profile')) { this._listenSuspensionHistory(); this._listenBehavior(); }
    // v303: los Guardar (payBatches) ya no se escuchan enteros al abrir: solo se usan al anular o
    // recibir un «Transfiere después», y ahí se leen los de ese jugador (loadPayBatchesFor).
    this.state.payBatches = [];
    // v311: Jugadores (roster) con caché local en IndexedDB + listener delta (updatedAt >= lastSyncMs - 60s).
    // v312: no se abre en el mismo instante que la IndexedDB de Firestore: arranca al entrar a una pantalla
    // que usa Jugadores (ensureData('roster')), poco después de matchesReady, o por el respaldo de 1200 ms.
    if (this._rosterWanted) this._startRosterListen();
    else this._armRosterFallback();
    watch('roster-redirects', collection(this.db, 'rosterRedirects'), null, (snap) => {
      const map = {};
      snap.docs.forEach((item) => {
        const intoId = item.data()?.intoId;
        if (intoId) map[item.id] = { intoId: String(intoId) };
      });
      this.state.rosterRedirects = map;
      if (this._rosterMap && this._rosterMap.size) {
        let removed = false;
        for (const fromId of Object.keys(map)) {
          if (this._rosterMap.delete(fromId)) removed = true;
        }
        if (removed) {
          this._publishRoster();
          this._scheduleRosterCacheSave(this._rosterCacheProjectId());
          return;
        }
      }
      this._emit();
    }, () => {
      this.state.rosterRedirects = {};
    });
    // v237: claves de los links reseteados (solo organizadores).
    watch('roster-locks', collection(this.db, 'rosterLocks'), null, (snap) => {
      const map = {};
      snap.docs.forEach((item) => {
        const key = item.data()?.key;
        if (isLinkKey(key)) map[item.id] = key;
      });
      this.state.rosterLocks = map;
      this._emit();
      void this._syncLinkMirrors();
    }, () => {
      this.state.rosterLocks = {};
    });
    // v304: las notas siguen escuchándose desde el arranque (112 docs; las usa el reacomodo tras unir fichas).
    if (uid) this._listenRosterNotes();
    // v344: lista privada de amigos del organizador (1 documento por organizador).
    if (uid) this._listenRosterFriends();

    // v304: gastos: solo Estadísticas los muestra; se escuchan al entrar ahí (ensureData).
    if (uid && this._lazyWanted.has('expenses')) this._listenExpenses();

    watch('organizers', collection(this.db, 'organizers'), null, (snap) => {
      this.state.organizers = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      this.state.organizersError = null;
      this._emit();
    }, (e) => {
      this.state.organizersError = isOrganizerDenied(e) ? ORGANIZERS_DENIED_READ : ('No se pudo leer organizadores: ' + (e?.message || e?.code || e));
      this._emit();
    });
    watch('venues', collection(this.db, 'venues'), null, (snap) => {
      this.state.venues = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      this.state.venuesError = null;
      this._emit();
    }, (e) => {
      this.state.venues = [];
      this.state.venuesError = isVenueDenied(e) ? VENUES_DENIED_READ : ('No se pudieron leer las sedes: ' + (e?.message || e?.code || e));
      this._emit();
    });
    // v309: solo los créditos de este organizador (las reglas ya no dejan listar los ajenos).
    watch('credits', uid ? query(collection(this.db, 'credits'), where('organizerUid', '==', uid)) : collection(this.db, 'credits'), null, (snap) => {
      this.state.credits = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      this.state.creditsError = null;
      const meta = snap.metadata;
      this.state.creditsReady = meta?.fromCache !== true && meta?.hasPendingWrites !== true;
      this._emit();
    }, (e) => {
      this.state.credits = [];
      this.state.creditsReady = false;
      this.state.creditsError = e?.code === 'permission-denied'
        ? 'No se puede leer el saldo a favor. Hay que publicar las reglas de Firestore para credits.'
        : ('No se pudo leer el saldo a favor: ' + (e?.message || e?.code || e));
      this._emit();
    });
    watch('prices', doc(this.db, 'settings', 'prices'), null, (snap) => {
      this.state.prices = snap.exists() ? snap.data() : null;
      this.state.pricesError = null;
      this._emit();
    }, (e) => {
      this.state.prices = null;
      this.state.pricesError = e?.code === 'permission-denied' ? PRICES_DENIED_READ : ('No se pudieron leer los precios: ' + (e?.message || e?.code || e));
      this._emit();
    });
    const takeMap = (snap) => snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    const mergeContacts = () => {
      const players = {};
      for (const item of this._contactBuckets.playerOwner) players[item.id] = item;
      for (const item of this._contactBuckets.playerShared) if (!players[item.id]) players[item.id] = item;
      const roster = {};
      for (const item of this._contactBuckets.rosterOwner) roster[item.id] = item;
      for (const item of this._contactBuckets.rosterShared) if (!roster[item.id]) roster[item.id] = item;
      for (const item of this._contactBuckets.rosterReaders || []) if (!roster[item.id]) roster[item.id] = item;
      this.state.playerContacts = players;
      this.state.rosterContacts = roster;
      this._contactsLive = true;
      this._emit();
    };
    const contactErr = (e) => {
      if (e?.code === 'permission-denied') { this._contactsLive = false; return; }
      console.error(e);
    };
    // v303: los teléfonos de Jugadores (rosterContacts) en una sola consulta: los míos, los visibles y los
    // que puedo leer. Antes eran tres y un mismo contacto se leía dos veces.
    const { or, and, documentId } = this.fs;
    const canOr = typeof or === 'function' && typeof and === 'function' && typeof documentId === 'function';
    const legacyRoster = () => {
      if (uid) {
        this._swap('contacts-owner-roster', onSnapshot(query(collection(this.db, 'rosterContacts'), where('ownerUid', '==', uid)), (snap) => {
          this._contactBuckets.rosterOwner = takeMap(snap);
          mergeContacts();
        }, contactErr));
        this._swap('contacts-readers', onSnapshot(query(collection(this.db, 'rosterContacts'), where('readers', 'array-contains', uid)), (snap) => {
          this._contactBuckets.rosterReaders = takeMap(snap);
          mergeContacts();
        }, contactErr));
      }
      this._swap('contacts-shared-roster', onSnapshot(query(collection(this.db, 'rosterContacts'), where('visibleToAll', '==', true)), (snap) => {
        this._contactBuckets.rosterShared = takeMap(snap);
        mergeContacts();
      }, contactErr));
    };
    const legacyPlayers = () => {
      // Sin or()/documentId() (SDK viejo) o si la consulta nueva falla: como antes, todos los playerContacts que puedo leer.
      if (uid) {
        this._swap('contacts-owner-players', onSnapshot(query(collection(this.db, 'playerContacts'), where('ownerUid', '==', uid)), (snap) => {
          this._contactBuckets.playerOwner = takeMap(snap);
          mergeContacts();
        }, contactErr));
      }
      this._swap('contacts-shared-players', onSnapshot(
        query(collection(this.db, 'playerContacts'), where('visibleToAll', '==', true), where('viewers', 'array-contains-any', accessIds)),
        (snap) => { this._contactBuckets.playerShared = takeMap(snap); mergeContacts(); },
        contactErr,
      ));
    };
    // Si Firestore rechaza una consulta nueva (falta un índice, reglas, etc.), se vuelve a las de antes;
    // si esas también se rechazan, queda el manejo de siempre (contactErr).
    const fallsBack = (e) => !!e;
    // v305: rosterContacts usa las tres consultas directas (ownerUid, readers, visibleToAll),
    // cada una respaldada por su regla allow list. Con or() + array-contains sobre tres reglas
    // separadas se perdían teléfonos compartidos por readers en producción.
    legacyRoster();
    if (!canOr) {
      legacyPlayers();
      return;
    }
    // v303: los teléfonos de los anotados (playerContacts) ya no se leen enteros: solo los de los jugadores
    // cargados, de a 30 por consulta (ver _syncPlayerContacts).
    this._pcMerge = (rows) => { this._contactBuckets.playerOwner = rows; mergeContacts(); };
    this._pcErr = (e) => {
      if (!fallsBack(e) || !this._pcIds) { contactErr(e); return; }
      console.warn('playerContacts: vuelvo a las consultas de antes', e?.code || e);
      for (let i = 0; i < this._pcChunks.length; i += 1) this._swap('contacts-players-' + i, null);
      this._pcIds = null;
      this._pcChunks = [];
      this._pcMerge = null;
      this._contactBuckets.playerOwner = [];
      legacyPlayers();
    };
    this._pcIds = new Set();
    this._pcChunks = [];
    this._syncPlayerContacts();
  }
  _rosterCacheProjectId() {
    return String(this.db?.app?.options?.projectId || this.app?.options?.projectId || firebaseConfig?.projectId || '').trim();
  }
  _publishRoster() {
    const rows = [];
    if (this._rosterMap) {
      for (const [id, raw] of this._rosterMap.entries()) {
        rows.push(rosterSeenBy({ ...raw, id }, this.actor));
      }
    }
    this.state.roster = rows;
    this.state.rosterError = null;
    this._rosterReady = true;
    // v252: hasta acá Jugadores no llegó; un link #/jugador/... espera en vez de «NO TENÉS ACCESO».
    this.state.rosterReady = true;
    this._emit();
    // v312: el mantenimiento corre en segundo plano, no en el camino del primer dibujo.
    this._scheduleRosterMaintenance();
  }
  /** v312: arranca la escucha de Jugadores una sola vez por sesión de escucha. */
  _startRosterListen() {
    if (!this.fs || !this._listening || this._rosterStarted) return;
    this._rosterStarted = true;
    this._clearRosterStartTimers();
    void this._listenRoster();
  }
  _clearRosterStartTimers() {
    if (this._rosterStartTimer) { clearTimeout(this._rosterStartTimer); this._rosterStartTimer = 0; }
    if (this._rosterFallbackTimer) { clearTimeout(this._rosterFallbackTimer); this._rosterFallbackTimer = 0; }
  }
  _armRosterFallback() {
    if (this._rosterStarted || this._rosterFallbackTimer) return;
    this._rosterFallbackTimer = setTimeout(() => {
      this._rosterFallbackTimer = 0;
      this._startRosterListen();
    }, ROSTER_START_FALLBACK_MS);
  }
  _scheduleRosterAfterMatches() {
    if (!this._listening || this._rosterStarted || this._rosterStartTimer) return;
    this._rosterStartTimer = setTimeout(() => {
      this._rosterStartTimer = 0;
      this._startRosterListen();
    }, ROSTER_START_AFTER_MATCHES_MS);
  }
  /** v312: notas viejas, reacomodo tras unir fichas y copias de links, 1,5 s después del último cambio de Jugadores. */
  _scheduleRosterMaintenance() {
    if (this._rosterMaintTimer) clearTimeout(this._rosterMaintTimer);
    this._rosterMaintTimer = setTimeout(() => {
      this._rosterMaintTimer = 0;
      if (!this._listening) return;
      this._migrateContacts();
      this._claimLegacyNotes();
      this._rehomeOwnAfterMerge();
      void this._syncLinkMirrors();
    }, ROSTER_MAINTENANCE_DELAY_MS);
  }
  _scheduleRosterCacheSave(projectId) {
    if (!projectId || !this._rosterMap) return;
    if (this._rosterCacheSaveTimer) clearTimeout(this._rosterCacheSaveTimer);
    const idb = this._rosterCacheIdb !== undefined ? this._rosterCacheIdb : globalThis.indexedDB;
    this._rosterCacheSaveTimer = setTimeout(() => {
      this._rosterCacheSaveTimer = 0;
      if (!this._rosterMap) return;
      void saveRosterCache(projectId, {
        fullSyncAt: this._rosterFullSyncAt || Date.now(),
        lastSyncMs: this._rosterLastSyncMs || Date.now(),
        docs: this._rosterMap,
      }, { idb });
    }, ROSTER_CACHE_SAVE_DEBOUNCE_MS);
  }
  _evictCachedRosterId(id) {
    const clean = String(id || '').trim();
    if (!clean || !this._rosterMap || !this._rosterMap.delete(clean)) return;
    this._publishRoster();
    this._scheduleRosterCacheSave(this._rosterCacheProjectId());
  }
  _failRoster(err) {
    this.state.rosterError = isRosterDenied(err) ? ROSTER_DENIED_READ : ('No se pudo leer Jugadores: ' + (err?.message || err?.code || err));
    this.state.rosterReady = true;
    this._emit();
  }
  _listenRosterFull() {
    if (!this.fs || !this._listening) return;
    const { collection, onSnapshot } = this.fs;
    this._swap('roster-deletes', null);
    this._swap('roster', onSnapshot(collection(this.db, 'roster'), (snap) => {
      const map = new Map();
      for (const d of snap.docs) map.set(d.id, { id: d.id, ...d.data() });
      this._rosterMap = map;
      this._publishRoster();
    }, (e) => this._onListenError(e, (err) => this._failRoster(err))));
  }
  _listenRosterDelta(projectId, sinceMs, gen) {
    if (!this.fs || !this._listening || gen !== this._rosterListenGen) return;
    const { collection, query, where, onSnapshot } = this.fs;
    const floor = rosterDeltaSince(sinceMs);
    this._swap('roster', onSnapshot(
      query(collection(this.db, 'roster'), where('updatedAt', '>=', floor)),
      (snap) => {
        if (gen !== this._rosterListenGen || !this._listening) return;
        if (!this._rosterMap) this._rosterMap = new Map();
        const redirects = new Set(Object.keys(this.state.rosterRedirects || {}));
        const changedDocs = snap.docs.map((d) => ({ id: d.id, data: d.data() }));
        const { changed, maxUpdatedAt } = applyRosterDelta(this._rosterMap, changedDocs, [], redirects);
        if (maxUpdatedAt > this._rosterLastSyncMs) this._rosterLastSyncMs = maxUpdatedAt;
        else if (changed) this._rosterLastSyncMs = Math.max(this._rosterLastSyncMs, Date.now());
        if (changed) {
          this._publishRoster();
          this._scheduleRosterCacheSave(projectId);
        }
      },
      (e) => this._onListenError(e, (err) => {
        if (gen !== this._rosterListenGen || !this._listening) return;
        if (isRosterDenied(err)) { this._failRoster(err); return; }
        console.warn('roster delta: vuelvo a la escucha completa', err?.code || err);
        this._listenRosterFull();
      }),
    ));
    this._swap('roster-deletes', onSnapshot(
      query(collection(this.db, 'rosterDeletes'), where('deletedAt', '>=', floor)),
      (snap) => {
        if (gen !== this._rosterListenGen || !this._listening || !this._rosterMap) return;
        const deletedIds = snap.docs.map((d) => d.id);
        const { changed } = applyRosterDelta(this._rosterMap, [], deletedIds);
        if (changed) {
          this._publishRoster();
          this._scheduleRosterCacheSave(projectId);
        }
      },
      () => { /* tombstone opcional: si todavía no hay reglas o falla, nunca corta Jugadores */ },
    ));
  }
  async _listenRoster() {
    if (!this.fs || !this._listening) return;
    const gen = ++this._rosterListenGen;
    const projectId = this._rosterCacheProjectId();
    const idb = this._rosterCacheIdb !== undefined ? this._rosterCacheIdb : globalThis.indexedDB;
    if (!projectId || typeof this.fs.getDocs !== 'function' || !isIndexedDbAvailable(idb)) {
      this._listenRosterFull();
      return;
    }
    const cached = await loadRosterCache(projectId, { idb });
    if (gen !== this._rosterListenGen || !this._listening) return;
    const now = Date.now();
    if (isRosterCacheFresh(cached, now)) {
      const map = new Map();
      const redirects = new Set(Object.keys(this.state.rosterRedirects || {}));
      for (const [id, raw] of Object.entries(cached.docs || {})) {
        if (!id || redirects.has(id) || !raw || typeof raw !== 'object') continue;
        map.set(id, { ...raw, id });
      }
      this._rosterMap = map;
      this._rosterFullSyncAt = Number(cached.fullSyncAt) || now;
      this._rosterLastSyncMs = Number(cached.lastSyncMs) || this._rosterFullSyncAt;
      this._publishRoster();
      this._listenRosterDelta(projectId, this._rosterLastSyncMs, gen);
      return;
    }
    try {
      const { collection, getDocs } = this.fs;
      const snap = await getDocs(collection(this.db, 'roster'));
      if (gen !== this._rosterListenGen || !this._listening) return;
      const map = new Map();
      const redirects = new Set(Object.keys(this.state.rosterRedirects || {}));
      let maxUpdatedAt = 0;
      for (const d of snap.docs) {
        if (redirects.has(d.id)) continue;
        const data = d.data() || {};
        map.set(d.id, { ...data, id: d.id });
        const stamp = Number(data.updatedAt);
        if (Number.isFinite(stamp) && stamp > maxUpdatedAt) maxUpdatedAt = stamp;
      }
      const syncedAt = Date.now();
      this._rosterMap = map;
      this._rosterFullSyncAt = syncedAt;
      this._rosterLastSyncMs = Math.max(syncedAt, maxUpdatedAt);
      this._publishRoster();
      void saveRosterCache(projectId, {
        fullSyncAt: this._rosterFullSyncAt,
        lastSyncMs: this._rosterLastSyncMs,
        docs: map,
      }, { idb });
      this._listenRosterDelta(projectId, this._rosterLastSyncMs, gen);
    } catch (e) {
      if (gen !== this._rosterListenGen || !this._listening) return;
      if (isRosterDenied(e)) { this._failRoster(e); return; }
      console.warn('roster caché inicial: vuelvo a la escucha completa', e?.code || e);
      this._listenRosterFull();
    }
  }
  async resyncRosterCache() {
    const projectId = this._rosterCacheProjectId();
    const idb = this._rosterCacheIdb !== undefined ? this._rosterCacheIdb : globalThis.indexedDB;
    await clearRosterCache(projectId, { idb }).catch(() => {});
    if (this.fs && this._listening) {
      // v312: si Jugadores todavía no había arrancado (diferido), arranca acá y no vuelve a arrancar después.
      this._rosterStarted = true;
      this._clearRosterStartTimers();
      await this._listenRoster();
    }
  }
  /** v303: escucha los playerContacts de los jugadores cargados que todavía no se pidieron. */
  _syncPlayerContacts() {
    if (!this.fs || this._guest || !this._pcIds || !this._pcMerge) return;
    if (this._pcTimer) return;
    const run = () => {
      this._pcTimer = 0;
      if (!this._pcIds) return;
      // Primero la lista (partidos, anotados y Jugadores); los teléfonos después, sin demorar el primer dibujo.
      if (!this.state.matchesReady || !this.state.rosterReady || (!this.state.playersReady && !(this.state.players || []).length)) {
        if (!this._pcWait) this._pcWait = setTimeout(() => { this._pcWait = 0; this._syncPlayerContacts(); }, 400);
        return;
      }
      const uid = this.actor?.uid || '';
      // Mío: todos los ids. Ajeno y visible: solo los que el jugador dice que son de otro (phoneOwnerUid),
      // así un mismo contacto no se lee dos veces. Con viewers '*' o con mi uid, según el partido.
      const own = [];
      const star = [];
      const mine = [];
      for (const player of this.state.players || []) {
        const id = String(player?.id || '');
        if (!id || this._pcIds.has(id) || player.hasPhone === false) continue;
        this._pcIds.add(id);
        if (uid) own.push(id);
        const owner = String(player.phoneOwnerUid || '').trim();
        if (uid && owner === uid) continue;
        const viewers = Array.isArray(player.viewers) ? player.viewers : null;
        if (!viewers || viewers.includes(EVERYONE)) star.push(id);
        else if (uid && viewers.includes(uid)) mine.push(id);
        else star.push(id);
      }
      if (!own.length && !star.length && !mine.length) return;
      const { collection, query, where, onSnapshot, documentId } = this.fs;
      // Varias consultas llegan juntas: un solo aviso por tanda.
      const publish = () => {
        if (this._pcPublish) return;
        this._pcPublish = setTimeout(() => {
          this._pcPublish = 0;
          if (this._pcMerge && this._pcIds) this._pcMerge(this._pcChunks.flat());
        }, 0);
      };
      const listen = (ids, ...filters) => {
        for (const chunk of chunkList(ids, PLAYER_CONTACT_CHUNK)) {
          const index = this._pcChunks.length;
          this._pcChunks.push([]);
          const q = query(collection(this.db, 'playerContacts'), ...filters, where(documentId(), 'in', chunk));
          const un = onSnapshot(q, (snap) => {
            this._pcChunks[index] = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
            publish();
          }, (e) => { if (this._pcErr) this._pcErr(e); });
          this._swap('contacts-players-' + index, un);
        }
      };
      if (own.length) listen(own, where('ownerUid', '==', uid));
      if (star.length) listen(star, where('visibleToAll', '==', true), where('viewers', 'array-contains', EVERYONE));
      if (mine.length) listen(mine, where('visibleToAll', '==', true), where('viewers', 'array-contains', uid));
    };
    if (typeof setTimeout === 'function') this._pcTimer = setTimeout(run, 0);
    else run();
  }
  _onListenError(e, extra) {
    const plan = listenDeniedPlan({
      code: e?.code,
      hasHandler: typeof extra === 'function',
      retrying: !!this._retrying,
      deniedRetries: this._deniedRetries || 0,
    });
    if (plan === 'handler') {
      this._sawDenied = true;
      extra(e);
      return;
    }
    if (plan === 'retry') {
      this._sawDenied = true;
      this._deniedRetries += 1;
      this._retrying = true;
      this._stop();
      this._retryListen();
      return;
    }
    console.error(e);
    if (extra) extra(e);
    else this._fail(e);
  }
  async _retryListen() {
    try { await this._refreshIdToken(true); }
    finally {
      this._retrying = false;
      this._listen();
    }
  }
  async _seedVenues() {
    const { doc, getDoc, setDoc } = this.fs;
    try {
      const ref = doc(this.db, 'venues', DEFAULT_VENUE_ID);
      const cur = await getDoc(ref);
      if (!cur.exists()) {
        await setDoc(ref, { name: DEFAULT_VENUE_NAME, active: true, order: 0, createdAt: Date.now() });
      }
    } catch (e) {
      if (isVenueDenied(e)) {
        this.state.venuesError = VENUES_DENIED_READ;
        this._emit();
        return;
      }
      console.error(e);
    }
  }
  async _seedOrganizers() {
    const { doc, getDoc, setDoc } = this.fs;
    const now = Date.now();
    for (const raw of ORGANIZERS) {
      const clean = cleanOrganizerName(raw);
      if (!clean.ok) continue;
      const ref = doc(this.db, 'organizers', organizerSlug(clean.name));
      const cur = await getDoc(ref);
      if (!cur.exists()) await setDoc(ref, { name: clean.name, createdAt: now });
    }
  }
  _view() {
    const uid = this.actor?.uid || '';
    const uidView = uid;
    // v310: memoización de matches, confirmations, players e history por referencia de entrada
    // para que la detección liviana de cambios en app.js sea O(1) sin JSON.stringify masivo.
    const mMemo = this._matchesViewMemo;
    let matches;
    if (mMemo && mMemo.raw === this.state.matches && mMemo.uid === uidView) {
      matches = mMemo.out;
    } else {
      matches = uid ? this.state.matches.filter((match) => canView(match, uid)) : this.state.matches;
      this._matchesViewMemo = { raw: this.state.matches, uid: uidView, out: matches };
    }

    const pMemo = this._playersViewMemo;
    let confirmations;
    let players;
    if (pMemo && pMemo.rawPlayers === this.state.players && pMemo.rawMatches === this.state.matches
      && pMemo.rawConf === this.state.confirmations && pMemo.contacts === this.state.playerContacts && pMemo.uid === uidView) {
      confirmations = pMemo.confirmations;
      players = pMemo.players;
    } else {
      let filteredPlayers = this.state.players;
      confirmations = this.state.confirmations;
      if (uid) {
        const ids = new Set(matches.map((match) => match.id));
        const known = new Set(this.state.matches.map((match) => match.id));
        filteredPlayers = filteredPlayers.filter((player) => ids.has(player.matchId) || (!known.has(player.matchId) && canView({ viewers: player.viewers }, uid)));
        confirmations = confirmations.filter((card) => ids.has(card.matchId) || (!known.has(card.matchId) && canView({ viewers: card.viewers }, uid)));
      }
      const shownMemo = this._shownMemo || (this._shownMemo = new WeakMap());
      const shown = filteredPlayers.map((player) => {
        const contact = this.state.playerContacts?.[player.id];
        const hit = shownMemo.get(player);
        if (hit && hit.contact === contact && hit.uid === uidView) return hit.out;
        const out = attachPhone(player, contact, uidView);
        shownMemo.set(player, { contact, uid: uidView, out });
        return out;
      });
      players = overlayConfirmations(shown, confirmations);
      this._playersViewMemo = {
        rawPlayers: this.state.players, rawMatches: this.state.matches, rawConf: this.state.confirmations,
        contacts: this.state.playerContacts, uid: uidView, confirmations, players,
      };
    }

    const rosterMemo = this._rosterViewMemo;
    let roster;
    if (rosterMemo && rosterMemo.roster === this.state.roster && rosterMemo.contacts === this.state.rosterContacts
      && rosterMemo.redirects === this.state.rosterRedirects && rosterMemo.uid === uidView) {
      roster = rosterMemo.out;
    } else {
      roster = (this.state.roster || []).map((person) => {
        const { notes: _notes, ...rest } = person;
        const contact = contactForRoster(person.id, this.state.rosterContacts, this.state.rosterRedirects, uidView);
        return attachPhone(rest, contact, uidView);
      });
      this._rosterViewMemo = { roster: this.state.roster, contacts: this.state.rosterContacts, redirects: this.state.rosterRedirects, uid: uidView, out: roster };
    }

    const { playerContacts: _playerContacts, rosterContacts: _rosterContacts, ...rest } = this.state;
    const rawHistory = this._buckets.matches?.history || [];
    const bounds = this._historyBounds || historyBounds(this._historyFilter);
    const hMemo = this._historyViewMemo;
    let history;
    let historyMeta;
    if (hMemo && hMemo.raw === rawHistory && hMemo.uid === uidView
      && hMemo.boundsFrom === bounds?.from && hMemo.boundsTo === bounds?.to && hMemo.boundsDay === bounds?.day && hMemo.boundsLimit === bounds?.limit) {
      history = hMemo.history;
      historyMeta = hMemo.meta;
    } else {
      history = rawHistory
        .filter((match) => !uid || canView(match, uid))
        .sort((a, b) => (b.startsAt ?? toEpoch(b.date, b.time)) - (a.startsAt ?? toEpoch(a.date, a.time)) || String(b.id).localeCompare(String(a.id)));
      historyMeta = { ...bounds, caption: historyCaption(bounds, history.length) };
      this._historyViewMemo = {
        raw: rawHistory, uid: uidView,
        boundsFrom: bounds?.from, boundsTo: bounds?.to, boundsDay: bounds?.day, boundsLimit: bounds?.limit,
        history, meta: historyMeta,
      };
    }

    return {
      ...rest,
      matches,
      history,
      historyMeta,
      confirmations,
      roster,
      rosterNotes: this.state.rosterNotes || {},
      rosterPlayerNotes: this.state.rosterPlayerNotes || {},
      rosterFriends: this.state.rosterFriends || {},
      players,
    };
  }
  _emit() {
    const view = this._view();
    this.listeners.forEach((fn) => fn(view));
  }
  async _writeConfirmation(token, playerId, player, match) {
    if (!token) return;
    await this._syncConfirmGroup(playerId, { ...player, id: playerId, confirmToken: token }, match);
  }
  async _putConfirmation(token, playerId, player, match, slots, senderUid = '') {
    if (!token) return;
    const { doc, setDoc } = this.fs;
    // v249: quien mandó el link (sentByUid) manda en el saludo, la reescriba quien la reescriba.
    const sender = senderUid || String((this.state.confirmations || []).find((card) => card?.id === token)?.sentByUid || '');
    const body = confirmationIdentity({ playerId, player, match, roster: this.state.roster, senderUid: sender });
    const listed = slots.some((slot) => slot.token === token);
    body.also = listed && slots.length >= 2 ? slots : [];
    await setDoc(doc(this.db, 'confirmations', token), body, { merge: true });
  }
  /**
   * v249: este organizador mandó el link de confirmar de ese jugador (recordatorio,
   * aviso de que subió, WhatsApp desde la lista o el menú). La tarjeta guarda
   * sentByUid y saluda con el nombre de su agenda.
   */
  async markConfirmSender(playerId, knownToken = '') {
    const uid = this.actor?.uid || '';
    if (!uid || !this.fs) return;
    const row = (this.state.players || []).find((item) => item.id === playerId);
    const token = String(knownToken || row?.confirmToken || '');
    if (!row || !token) return;
    const player = { ...row, confirmToken: token };
    const card = (this.state.confirmations || []).find((row) => row?.id === token);
    if (card?.sentByUid === uid) return;
    const match = (this.state.matches || []).find((row) => row.id === player.matchId) || null;
    const slots = upcomingConfirmSlots({ players: this.state.players || [], matches: this.state.matches || [], player, roster: this.state.roster || [] });
    await this._putConfirmation(token, playerId, player, match, slots, uid);
  }
  async _syncConfirmGroup(focusId, player, matchHint, { skipId = '' } = {}) {
    if (!player || this._syncingConfirm) return;
    this._syncingConfirm = true;
    try {
      const current = { ...player, id: focusId || player.id, confirmToken: player.confirmToken || '' };
      const players = (this.state.players || []).filter((row) => row.id !== skipId).map((row) => ({ ...row }));
      if (!skipId) {
        const idx = players.findIndex((row) => row.id === current.id);
        if (idx >= 0) players[idx] = { ...players[idx], ...current };
        else players.push(current);
      }
      let matches = (this.state.matches || []).map((row) => ({ ...row }));
      if (matchHint?.id) {
        const idx = matches.findIndex((row) => row.id === matchHint.id);
        if (idx >= 0) matches[idx] = { ...matches[idx], ...matchHint };
        else matches.push(matchHint);
      }
      const pool = players.some((row) => row.id === current.id) ? players : [...players, current];
      const key = personKey(current, pool);
      if (!key) return;
      const slots = upcomingConfirmSlots({ players: pool, matches, player: current, roster: this.state.roster || [] });
      const mineKeys = personKeys(current, pool, this.state.roster || []);
      const related = players.filter((row) => row.confirmToken && (personKey(row, pool) === key || sharePersonKey(personKeys(row, pool, this.state.roster || []), mineKeys)));
      // v257: solo las filas cuyo partido está cargado (y la propia). Un partido viejo
      // que no está cargado no se toca: su tarjeta saldría sin hora y las reglas la niegan.
      for (const row of confirmSyncRows(related, matches, current.id)) {
        const match = matches.find((item) => item.id === row.matchId) || null;
        // v256: si falla la tarjeta de OTRA fila de la misma persona, el aviso dice cuál.
        await saveStep('', `confirmations (de players/${row.id}, partido ${row.matchId || '?'}${match ? '' : ', que no está cargado'})`, () => this._putConfirmation(row.confirmToken, row.id, row, match, slots));
      }
    } finally {
      this._syncingConfirm = false;
    }
  }
  subscribe(fn) { this.listeners.add(fn); fn(this._view()); return () => this.listeners.delete(fn); }
  _ids() { return new Set(this.state.matches.map((m) => m.id)); }
  _actor() { return { uid: this.actor?.uid || '', name: this.actor?.name || '' }; }
  setLogRange(range) {
    const next = { from: String(range?.from || '').trim(), to: String(range?.to || '').trim() };
    if (this._logRange && this._logRange.from === next.from && this._logRange.to === next.to) return;
    this._logRange = next;
    // v319: otras fechas: se descartan las páginas anteriores cargadas con cursor.
    this._logOlder = [];
    this._logOlderSnap = null;
    this._logOlderDone = false;
    this._logBase = null;
    this._lazyWanted ||= new Set();
    this._lazyWanted.add('log');
    if (this.fs) this._listenLog();
  }
  /**
   * v319: al llegar al final, pide con getDocs solo los siguientes LOG_PAGE registros
   * anteriores al último cargado (startAfter con ese documento), sin releer los anteriores.
   * Misma consulta que la tanda inicial (editors + at desc), así que no hace falta otro índice.
   * Devuelve { added, done }.
   */
  async loadOlderLog() {
    const uid = this.actor?.uid || '';
    if (!this.fs || !uid) return { added: 0, done: true };
    const { collection, query, where, orderBy, limit, getDocs, startAfter } = this.fs;
    if (!getDocs) return { added: 0, done: true };
    if (this.state.logReady === false || !this._logBase) return { added: 0, done: false };
    if (this._logOlderDone) return { added: 0, done: true };
    const { start, end } = rangeMillis(this._logRange || {});
    const parts = [
      collection(this.db, 'log'),
      where('editors', 'array-contains-any', [uid, '*']),
      where('at', '<=', end),
      orderBy('at', 'desc'),
    ];
    const cursor = this._logOlderSnap || this._logBase.last;
    if (cursor && typeof startAfter === 'function') parts.push(startAfter(cursor));
    else if (!cursor) parts.push(where('at', '<', start));
    else return { added: 0, done: true };
    parts.push(limit(LOG_PAGE));
    const snap = await getDocs(query(...parts));
    const rows = snap.docs.map((item) => ({ id: item.id, ...item.data() }));
    if (snap.docs.length) this._logOlderSnap = snap.docs[snap.docs.length - 1];
    const visible = rows.filter((row) => canSeeLog(row, uid, this.state.matches));
    this._logOlder = [...(this._logOlder || []), ...visible];
    const done = snap.docs.length < LOG_PAGE;
    this._logOlderDone = done;
    if (visible.length) {
      this.state.log = mergeOlderLog(this.state.log || [], visible);
      this._emit();
    }
    return { added: visible.length, done };
  }
  async _appendLogs(entries) {
    if (!this.fs || !entries?.length) return;
    const { doc } = this.fs;
    for (const entry of entries) {
      if (!entry?.type || (!entry.actorUid && !entry.actorName)) continue;
      await this._guestSet(doc(this.db, 'log', rid()), entry, entry.rosterId);
    }
  }
  async _probeMatchIdTaken(id) {
    const { doc, getDoc, getDocFromServer } = this.fs || {};
    const readDoc = typeof getDocFromServer === 'function' ? getDocFromServer : getDoc;
    if (!readDoc || !this.db) return false;
    try {
      const snap = await readDoc(doc(this.db, 'matches', id));
      return !!snap?.exists?.();
    } catch (error) {
      if (error?.code === 'permission-denied') return true;
      if (error?.code === 'unavailable' || error?.code === 'failed-precondition') return false;
      throw error;
    }
  }
  async addMatch(data, who) {
    const { doc, setDoc } = this.fs;
    const id = await resolveFreeMatchId(data.date, data.time, this._ids(), (cand) => this._probeMatchIdTaken(cand));
    const body = await this._playerKeyPatch(matchDoc(data, who));
    await setDoc(doc(this.db, 'matches', id), body);
    await this._appendLogs([partidoEntry(this._actor(), { id, ...body }, this.state.venues, { type: 'nuevo partido' })]);
    await this._pingNewMatches([{ id, ...body }]);
    return id;
  }
  /**
   * v296 (CDA-43): avisa a los jugadores que activaron las notificaciones (la función manda el push).
   * Un solo ping para varios partidos creados juntos. Solo partidos visibles, no cancelados y por venir.
   */
  async _pingNewMatches(rows) {
    try {
      const ids = newMatchPingIds(rows, todayISO());
      if (!ids.length || !this.actor?.uid || this._guest) return;
      const { doc, setDoc } = this.fs;
      await setDoc(doc(this.db, 'matchPings', rid()), { matchIds: ids, byUid: this.actor.uid, createdAt: Date.now() });
    } catch { /* sin el ping no suena el celular; el partido queda creado */ }
  }
  async saveCompensation(date, body) {
    const { doc, setDoc } = this.fs;
    await setDoc(doc(this.db, 'compensations', date), { ...body, date });
  }
  async logCompensation(match, line) {
    const saved = this.state.matches.find((item) => item.id === match?.id) || match || null;
    await this._appendLogs([pagoEntry(this._actor(), saved, this.state.venues, { name: 'Compensación', matchId: match?.id || '' }, [], line)]);
  }
  async addMatches(list, who) {
    const { doc, writeBatch } = this.fs;
    const batch = writeBatch(this.db); const ids = this._ids(); const out = []; const rows = [];
    for (const data of list) {
      const id = await resolveFreeMatchId(data.date, data.time, ids, (cand) => this._probeMatchIdTaken(cand)); ids.add(id); out.push(id);
      const body = await this._playerKeyPatch(matchDoc(data, who));
      rows.push({ id, ...body });
      batch.set(doc(this.db, 'matches', id), body);
    }
    await batch.commit();
    await this._appendLogs(rows.map((match) => partidoEntry(this._actor(), match, this.state.venues, { type: 'nuevo partido' })));
    await this._pingNewMatches(rows);
    return out;
  }
  async updateMatch(id, data, who) {
    const { doc, writeBatch } = this.fs;
    const cur = this.state.matches.find((m) => m.id === id) || {};
    refusePlayedCancel(cur, data);
    refuseAccessLock(cur, data, this.state.players);
    const { rest, access } = cleanMatchPatch(data);
    const patch = { ...rest, ...(access || {}), startsAt: toEpoch(data.date ?? cur.date, data.time ?? cur.time), updatedBy: who, updatedAt: Date.now() };
    const stamped = await this._playerKeyPatch({ ...cur, ...patch });
    if (stamped && stamped.playerKey !== cur.playerKey && (stamped.playerKey || cur.playerKey)) patch.playerKey = stamped.playerKey || '';
    const batch = writeBatch(this.db);
    batch.update(doc(this.db, 'matches', id), patch);
    const next = { ...cur, ...patch, id };
    const copied = playerAccess(next);
    const playerPatches = [];
    this.state.players.filter((p) => p.matchId === id).forEach((p) => {
      const playerPatch = {};
      if (data.date && data.date !== cur.date) playerPatch.matchDate = data.date;
      if (access) Object.assign(playerPatch, copied);
      if (Object.keys(playerPatch).length) playerPatches.push([p.id, playerPatch]);
    });
    // El partido primero: la regla del jugador compara con el partido ya guardado.
    await batch.commit();
    if (playerPatches.length) {
      const playersBatch = writeBatch(this.db);
      for (const [playerId, playerPatch] of playerPatches) playersBatch.update(doc(this.db, 'players', playerId), playerPatch);
      await playersBatch.commit();
    }
    // v316: un partido que pasa a visible les sella el token del enlace a los jugadores que ya estaban anotados
    // (se anotaron con el partido oculto y quedaron sin shareToken: el Autoservicio no los veía).
    const stamps = next.playerVisible !== false ? shareTokenStamps(next, this.state.players) : [];
    if (stamps.length) {
      try {
        const stampBatch = writeBatch(this.db);
        for (const [playerId, stamp] of stamps) stampBatch.update(doc(this.db, 'players', playerId), stamp);
        await stampBatch.commit();
      } catch (e) { console.error(e?.code || 'sin-codigo', e); }
    }
    const tokenOf = new Map(stamps);
    for (const player of this.state.players.filter((p) => p.matchId === id && p.confirmToken)) {
      await this._writeConfirmation(player.confirmToken, player.id, { ...player, ...copied, ...(tokenOf.get(player.id) || {}) }, next);
    }
    if (access && this._contactsLive) {
      const { doc: docRef, updateDoc } = this.fs;
      for (const player of this.state.players.filter((p) => p.matchId === id)) {
        try { await updateDoc(docRef(this.db, 'playerContacts', player.id), { viewers: copied.viewers }); }
        catch (e) { if (e?.code !== 'not-found' && e?.code !== 'permission-denied') console.error(e); }
      }
    }
    const logged = [];
    if (data.cancelled === true && cur.cancelled !== true) logged.push(partidoEntry(this._actor(), next, this.state.venues, { type: 'partido cancelado' }));
    if (data.cancelled === false && cur.cancelled === true) logged.push(partidoEntry(this._actor(), next, this.state.venues, { type: 'partido reflotado' }));
    const detail = matchEditDetail(cur, next);
    if (detail) logged.push(partidoEntry(this._actor(), next, this.state.venues, { type: 'partido editado', detail }));
    await this._appendLogs(logged);
    // v296: un partido oculto que se hace visible avisa como uno nuevo.
    if (cur.playerVisible === false && next.playerVisible !== false) await this._pingNewMatches([next]);
  }
  async deleteMatch(id) {
    const local = this.state.players.filter((p) => p.matchId === id).length;
    const stored = this.state.matches.find((m) => m.id === id);
    const count = stored?.playerCount;
    if (local > 0 || (typeof count === 'number' && count > 0)) {
      throw Object.assign(new Error('Este partido tiene jugadores. Cancelalo en lugar de borrarlo.'), { code: 'has-players' });
    }
    const { doc, deleteDoc } = this.fs;
    if (stored) await this._appendLogs([partidoEntry(this._actor(), stored, this.state.venues, { type: 'partido borrado' })]);
    await deleteDoc(doc(this.db, 'matches', id));
  }
  _viewersOf(entity) {
    return Array.isArray(entity?.viewers) && entity.viewers.length ? entity.viewers : ['*'];
  }
  _ownerUidFor(entity, kind) {
    const uid = this.actor?.uid || '';
    if (kind === 'players') {
      if (entity?.addedByUid) return entity.addedByUid;
      if (entity?.phoneOwnerUid) return entity.phoneOwnerUid;
      if (sameOrganizer(entity?.addedBy, this.actor?.name)) return uid;
      return '';
    }
    if (entity?.createdByUid) return entity.createdByUid;
    if (entity?.phoneOwnerUid) return entity.phoneOwnerUid;
    if (sameOrganizer(entity?.createdBy, this.actor?.name)) return uid;
    return '';
  }
  async _writeNoteDoc(rosterId, { notes, playerNote } = {}) {
    const uid = this.actor?.uid || '';
    if (!uid) throw Object.assign(new Error('No hay sesión'), { code: 'permission-denied' });
    const { doc, setDoc } = this.fs;
    const prevNotes = this.state.rosterNotes?.[rosterId] || [];
    const prevPlayer = this.state.rosterPlayerNotes?.[rosterId] || '';
    const nextNotes = notes !== undefined ? notes : prevNotes;
    const nextPlayer = playerNote !== undefined ? playerNote : prevPlayer;
    const body = rosterNoteDoc(uid, rosterId, nextNotes, nextPlayer);
    await setDoc(doc(this.db, 'rosterNotes', rosterNoteDocId(rosterId, uid)), body);
    this.state.rosterNotes = { ...(this.state.rosterNotes || {}), [rosterId]: body.notes };
    const nextMap = { ...(this.state.rosterPlayerNotes || {}) };
    if (body.playerNote) nextMap[rosterId] = body.playerNote;
    else delete nextMap[rosterId];
    this.state.rosterPlayerNotes = nextMap;
  }
  async _writeRosterNotes(rosterId, notes) {
    await this._writeNoteDoc(rosterId, { notes });
  }
  async setPlayerNote(id, text) {
    const uid = this.actor?.uid || '';
    if (!uid) throw Object.assign(new Error('No hay sesión'), { code: 'permission-denied' });
    await this._writeNoteDoc(id, { playerNote: text });
    this._emit();
  }
  async _claimLegacyNotes() {
    const uid = this.actor?.uid || '';
    if (!uid || !this.fs) return;
    const { doc, setDoc, updateDoc, deleteField } = this.fs;
    for (const person of this.state.roster || []) {
      if (!Array.isArray(person.notes) || !person.notes.length) continue;
      if (legacyNoteOwnerUid(person) !== uid) continue;
      const key = rosterNoteDocId(person.id, uid);
      if (this._noteMoves.has(key)) continue;
      this._noteMoves.add(key);
      try {
        const prev = this.state.rosterNotes?.[person.id] || [];
        const seen = new Set(prev.map((note) => note.id));
        const notes = [...prev];
        for (const note of cleanRosterNotes(person.notes, uid)) {
          if (seen.has(note.id)) continue;
          notes.push(note);
        }
        await setDoc(doc(this.db, 'rosterNotes', key), rosterNoteDoc(uid, person.id, notes, this.state.rosterPlayerNotes?.[person.id]));
        await updateDoc(doc(this.db, 'roster', person.id), { notes: deleteField(), updatedAt: Date.now() });
      } catch (e) {
        if (e?.code !== 'permission-denied') console.error(e);
      }
    }
  }
  async _writeContactDoc(kind, id, phone, entity, opts = {}) {
    const { doc, setDoc, deleteDoc } = this.fs;
    const col = kind === 'players' ? 'playerContacts' : 'rosterContacts';
    const ref = doc(this.db, col, id);
    const canon = canonicalWa(phone);
    if (!canon) {
      await deleteDoc(ref);
      return { cleared: true };
    }
    const uid = this.actor?.uid || '';
    const existing = (kind === 'players' ? this.state.playerContacts : this.state.rosterContacts)?.[id];
    const ownerUid = opts.ownerUid || existing?.ownerUid || entity?.phoneOwnerUid || (kind === 'players' ? entity?.addedByUid : entity?.createdByUid) || uid;
    if (!opts.migrating && ownerUid !== uid) return { cleared: false, denied: true };
    if (!ownerUid) return { cleared: false };
    const body = {
      phone: canon,
      ownerUid,
      visibleToAll: opts.migrating ? false : (typeof opts.visibleToAll === 'boolean' ? opts.visibleToAll : existing?.visibleToAll === true),
      phoneKey: phoneKey(canon),
    };
    if (kind === 'players') body.viewers = this._viewersOf(entity);
    if (kind === 'roster') body.readers = [...new Set([...(existing?.readers || []), ownerUid].filter(Boolean))];
    await setDoc(ref, body);
    return { cleared: true, phoneKey: body.phoneKey, ownerUid, visibleToAll: body.visibleToAll };
  }
  async _migrateContacts() {
    // La mudanza del teléfono se hacía sola al escuchar jugadores. Cada ficha
    // eran dos escrituras, y un fallo la repetía en el snapshot siguiente.
    return;
  }
  async addPlayer(match, data, who, opts = {}) {
    const { collection, addDoc, doc, setDoc, updateDoc, deleteField } = this.fs; const now = Date.now();
    const mates = this.state.players.filter((p) => p.matchId === match.id);
    refuseDuplicate(mates, data);
    refuseGuestHost(mates, data);
    // v245: «No jugó pero pagó» no ocupa lugar ni juega: un suspendido que paga igual se puede cargar.
    if (opts.noPlay !== true) refuseSuspended(
      this.state.suspensions || [],
      this.state.roster || [],
      this.state.matches.find((item) => item.id === match.id) || match,
      data,
    );
    const cap = match.capacity || 14;
    const mainCount = mates.filter((p) => occupiesSpot(p)).length;
    const selfHold = opts.selfPending === true;
    if (selfHold && mainCount >= cap) throw Object.assign(new Error('El partido se completó.'), { code: 'match-full' });
    const waiting = selfHold || opts.forceMain === true || opts.noPlay === true ? false : (opts.waiting === true || mainCount >= cap);
    if (!waiting && opts.noPlay !== true) {
      refuseOverlap({
        person: data,
        match: this.state.matches.find((item) => item.id === match.id) || match,
        players: this.state.players,
        matches: this.state.matches,
        roster: this.state.roster || [],
      }, selfHold || opts.selfSignup === true);
    }
    const token = newConfirmToken();
    const rosterId = String(data.rosterId || '').trim();
    const hold = (opts.tentative === true || selfHold) && !waiting && opts.noPlay !== true;
    const canon = canonicalWa(data.phone || '');
    const uid = this.actor?.uid || '';
    const selfRow = selfHold || opts.selfSignup === true;
    const linkToken = !selfRow && rosterId ? await this._playerLinkToken(this.state.matches.find((item) => item.id === match.id) || match) : '';
    const player = {
      matchId: match.id, matchDate: match.date, name: cleanPersonName(data.name), phone: '',
      addedBy: opts.addedBy || who, addedByUid: opts.addedByUid !== undefined ? opts.addedByUid : uid, createdAt: now, updatedAt: now,
      waiting, waitOrder: waiting ? nextWaitOrder(mates.filter((p) => p.waiting === true)) : null,
      rosterAt: waiting ? null : now,
      confirmToken: token,
      hasPhone: !canon && data.hasPhone === true && /^[0-9a-f]{64}$/.test(String(data.phoneKey || '')),
      phoneKey: canon ? phoneKey(canon) : (/^[0-9a-f]{64}$/.test(String(data.phoneKey || '')) ? data.phoneKey : ''),
      phoneOwnerUid: canon ? uid : '', phoneShared: false,
      ...playerAccess(match),
      ...(rosterId ? { rosterId } : {}),
      ...guestFields(data),
      ...(hold ? { tentative: true, tentativeAt: now } : {}),
      ...signupWith(data, this.actor),
      ...(cleanShortName(data.shortName) ? { shortName: cleanShortName(data.shortName) } : {}),
      ...(selfHold || opts.selfSignup === true ? { selfSignup: true } : {}),
      ...(opts.noPlay === true ? { noPlay: true } : {}),
      ...(linkToken ? { shareToken: linkToken } : {}),
      ...(rosterId && this.rosterLinkKey(rosterId) ? { linkKey: this.rosterLinkKey(rosterId) } : {}),
    };
    // v233: con teléfono, el jugador y su guardia van en el mismo lote.
    const guardKey = guardKeyFor(player, this._rosterPhoneKey(rosterId));
    let ref;
    const stored = this.state.matches.find((item) => item.id === match.id) || match;
    // v310: alta con verificación atómica de cupo (Autoservicio con sesión) en una sola transacción.
    if (opts.checkCapacity === true && waiting !== true && typeof this.fs?.runTransaction === 'function') {
      const newId = opts.id || newPlayerDocId();
      ref = { id: newId };
      const matchRef = doc(this.db, 'matches', match.id);
      const playerRef = doc(this.db, 'players', newId);
      const gid = guardKey ? phoneGuardId(match.id, guardKey) : '';
      const guardRef = gid ? doc(this.db, GUARD_COLLECTION, gid) : null;
      const guardBody = gid ? phoneGuardDoc(newId, player, guardKey) : null;
      await saveStep('al guardar el jugador', `players/${newId} + matches/${match.id}`, async () => {
        try {
          await this.fs.runTransaction(this.db, async (tx) => {
            const mSnap = await tx.get(matchRef);
            if (!mSnap.exists() || mSnap.data()?.cancelled === true) {
              throw Object.assign(new Error('Este partido ya no está disponible.'), { code: 'match-not-open' });
            }
            const prev = Number(mSnap.data()?.playerCount) || 0;
            const cap = Number(mSnap.data()?.capacity) > 0 ? Number(mSnap.data().capacity) : 14;
            if (prev >= cap || Number(mSnap.data()?.waitCount) > 0) throw Object.assign(new Error(SELF_MATCH_FULL_TEXT), { code: 'match-full' });
            tx.set(playerRef, player);
            if (guardRef && guardBody) tx.set(guardRef, guardBody);
            tx.update(matchRef, { playerCount: prev + 1, updatedAt: now });
          });
        } catch (error) {
          if (guardKey && permissionDenied(error)) {
            const taken = await this._explainGuardDenied(match.id, guardKey, newId, { self: selfRow, rosterId });
            if (taken) throw taken;
          }
          throw error;
        }
      });
    } else if (typeof this.fs?.writeBatch === 'function' && typeof this.fs?.increment === 'function') {
      // v314: el jugador (y su guardia de teléfono) y el +1 de playerCount van en el MISMO lote:
      // si algo falla no queda el jugador sin sumar ni el contador sumado sin jugador.
      const newId = opts.id || newPlayerDocId();
      ref = { id: newId };
      const { writeBatch, increment } = this.fs;
      const playerRef = doc(this.db, 'players', newId);
      if (guardKey && this.actor?.role === 'admin') {
        const hit = await this._guardConflict(match.id, guardKey, newId);
        if (hit) throw Object.assign(new Error(selfRow ? ALREADY_SIGNED_UP : phoneTakenText(hit.name, hit.addedBy)), { code: 'already-in-match' });
      }
      await saveStep('al guardar el jugador', `players/${newId} + matches/${match.id}`, async () => {
        const batch = writeBatch(this.db);
        batch.set(playerRef, player);
        if (guardKey) batch.set(doc(this.db, GUARD_COLLECTION, phoneGuardId(match.id, guardKey)), phoneGuardDoc(newId, player, guardKey));
        // v336: solo suma al cupo quien ocupa lugar; la espera suma a waitCount.
        if (occupiesSpot(player)) batch.update(doc(this.db, 'matches', match.id), { playerCount: increment(1), updatedAt: now });
        else if (isWaitingRow(player)) {
          const w = Number.isInteger(stored?.waitCount) ? increment(1) : realWaitCount(mates, match.id) + 1;
          batch.update(doc(this.db, 'matches', match.id), { waitCount: w, waitTail: Math.min(1000000, Math.max(Number(stored?.waitTail) || 0, waitTailOf(mates, match.id), Math.trunc(Number(player.waitOrder) || 0))), updatedAt: now });
        }
        try {
          await batch.commit();
        } catch (error) {
          if (guardKey && permissionDenied(error)) {
            throw (await this._explainGuardDenied(match.id, guardKey, newId, { self: selfRow, rosterId })) || error;
          }
          throw error;
        }
      });
    } else {
      // v256: cada paso deja su nombre y su documento en el error (diagnóstico para el admin).
      if (guardKey) {
        const newId = opts.id || newPlayerDocId();
        ref = { id: newId };
        await saveStep('al guardar el jugador', `players/${newId} + phoneGuards`, () => this._createPlayerWithGuard(doc(this.db, 'players', newId), newId, player, guardKey, { self: selfRow, rosterId }));
      } else {
        ref = await saveStep('al guardar el jugador', opts.id ? `players/${opts.id}` : 'players (nuevo)', async () => {
          const made = opts.id
            ? doc(this.db, 'players', opts.id)
            : await addDoc(collection(this.db, 'players'), player);
          if (opts.id) await setDoc(made, player);
          return made;
        });
      }
      if (occupiesSpot(player)) await saveStep('al actualizar el partido', `matches/${match.id}`, () => updateDoc(doc(this.db, 'matches', match.id), { ...countPatch(this.fs, stored, 1, mates.length), updatedAt: now }));
    }
    if (canon) await saveStep('con el teléfono', `playerContacts/${ref.id}`, async () => {
      try {
        await this._writeContactDoc('players', ref.id, canon, player, { visibleToAll: data.phoneShared === true });
        await updateDoc(doc(this.db, 'players', ref.id), { hasPhone: true, phone: deleteField(), phoneShared: data.phoneShared === true });
        this._contactsLive = true;
      } catch (e) {
        if (e?.code !== 'permission-denied') throw e;
        this._contactsLive = false;
        await updateDoc(doc(this.db, 'players', ref.id), { phone: canon, hasPhone: true });
      }
    });
    await saveStep('en la confirmación', `confirmations (de players/${ref.id})`, () => this._writeConfirmation(token, ref.id, player, match));
    if (!(selfHold || opts.selfSignup === true)) await saveStep('en el Registro', 'log', () => this._appendLogs([partidoEntry(this._actor(), stored, this.state.venues, {
      type: 'alta',
      ...playerLogFields({ id: ref.id, ...player }, [...mates, { id: ref.id, ...player }], this._logRoster()),
      detail: opts.noPlay === true ? 'No jugó pero pagó' : selfSignupDetail(player, waiting),
    })]));
    if (!waiting && opts.noPlay !== true && !selfHold) await this.refreshDue(ref.id, { id: ref.id, ...player });
    return ref.id;
  }
  /**
   * v296 (CDA-42): guarda en la fila confirmada lo que debe (dueAmount, duePromo) y recalcula sus
   * otras filas del día (la promo reparte). Una fila que este organizador no puede tocar queda como estaba.
   */
  async refreshDue(id, fallback = null, excludeIds = []) {
    try {
      const known = this.state.players.some((row) => row.id === id);
      const players = fallback
        ? (known ? this.state.players.map((row) => (row.id === id ? fallback : row)) : [...this.state.players, fallback])
        : this.state.players;
      const player = players.find((row) => row.id === id) || fallback;
      if (!player) return;
      const patches = duePatches({ player, players, matches: this.state.matches, roster: this.state.roster || [], prices: this.state.prices, excludeIds });
      const { doc, updateDoc } = this.fs;
      for (const { id: rowId, patch } of patches) {
        try { await updateDoc(doc(this.db, 'players', rowId), { ...patch, updatedAt: Date.now() }); }
        catch { /* fila de otro organizador sin permiso: queda como estaba */ }
      }
    } catch { /* el monto es una ayuda para el Autoservicio: no frena el alta */ }
  }
  /** v296: al bajarse, se recalcula lo que debe en sus otros partidos del día (la promo). */
  async refreshDueAfterExit(player) {
    if (!player) return;
    const id = String(player.id || '');
    await this.refreshDue(id, player, id ? [id] : []);
  }
  /** Huella de la ficha (la ve el organizador y, en su enlace, el jugador). */
  _rosterPhoneKey(rosterId) {
    const id = String(rosterId || '').trim();
    if (!id) return '';
    const row = (this.state.roster || []).find((item) => item?.id === id);
    return String(row?.phoneKey || '');
  }
  /**
   * La guardia de ese número en ese partido es de otro jugador que sigue anotado.
   * Solo organizadores (la guardia no se lee sin cuenta). Devuelve { name, addedBy } o null.
   */
  async _guardConflict(matchId, key, selfId) {
    const gid = phoneGuardId(matchId, key);
    if (!gid) return null;
    const { doc, getDoc } = this.fs;
    let guard = null;
    try {
      const snap = await getDoc(doc(this.db, GUARD_COLLECTION, gid));
      guard = snap.exists() ? snap.data() : null;
    } catch (error) {
      if (permissionDenied(error)) return null;
      throw error;
    }
    const other = String(guard?.playerId || '');
    if (!other || other === selfId) return null;
    const live = (row) => row && row.matchId === matchId && guardKeyFor(row, this._rosterPhoneKey(row.rosterId)) === key;
    const known = (this.state.players || []).find((row) => row.id === other);
    if (known) return live(known) ? { name: known.name || guard.name || '', addedBy: known.signedUpWithName || known.addedBy || guard.addedBy || '' } : null;
    try {
      const snap = await getDoc(doc(this.db, 'players', other));
      if (!snap.exists()) return null;
      const row = { id: other, ...snap.data() };
      return live(row) ? { name: row.name || guard.name || '', addedBy: row.signedUpWithName || row.addedBy || guard.addedBy || '' } : null;
    } catch (error) {
      if (!permissionDenied(error)) throw error;
      // No lo vemos (un «solo yo» ajeno): la guardia manda.
      return { name: guard.name || '', addedBy: guard.addedBy || '' };
    }
  }
  /** Sin cuenta: ¿el número de esta ficha ya está en el partido? Las reglas contestan sin mostrar la guardia. */
  async _selfPhoneTaken(matchId, rosterId) {
    const { doc, getDoc } = this.fs;
    try {
      const key = this._guestLinkKey();
      await getDoc(key
        ? doc(this.db, 'phoneChecks', matchId, 'rosters', rosterId, 'k', key)
        : doc(this.db, 'phoneChecks', matchId, 'rosters', rosterId));
      return false;
    } catch (error) {
      if (permissionDenied(error)) return true;
      return false;
    }
  }
  async _explainGuardDenied(matchId, key, playerId, { self = false, rosterId = '' } = {}) {
    if (self) {
      if (rosterId && await this._selfPhoneTaken(matchId, rosterId)) {
        return Object.assign(new Error(ALREADY_SIGNED_UP), { code: 'already-in-match' });
      }
      return null;
    }
    const hit = await this._guardConflict(matchId, key, playerId);
    return hit ? Object.assign(new Error(phoneTakenText(hit.name, hit.addedBy)), { code: 'already-in-match' }) : null;
  }
  /**
   * Alta con guardia: un lote con el jugador y phoneGuards/{partido}__{huella}.
   * El admin escribe sin reglas (la regla general del admin): mira la guardia antes.
   */
  async _createPlayerWithGuard(ref, playerId, player, key, { self = false, rosterId = '' } = {}) {
    const { doc, writeBatch } = this.fs;
    const gid = phoneGuardId(player.matchId, key);
    if (this.actor?.role === 'admin') {
      const hit = await this._guardConflict(player.matchId, key, playerId);
      if (hit) {
        throw Object.assign(new Error(self ? ALREADY_SIGNED_UP : phoneTakenText(hit.name, hit.addedBy)), { code: 'already-in-match' });
      }
    }
    const batch = writeBatch(this.db);
    batch.set(ref, player);
    batch.set(doc(this.db, GUARD_COLLECTION, gid), phoneGuardDoc(playerId, player, key));
    try {
      await batch.commit();
    } catch (error) {
      if (!permissionDenied(error)) throw error;
      throw (await this._explainGuardDenied(player.matchId, key, playerId, { self, rosterId })) || error;
    }
  }
  /** Borra al jugador; la guardia sale en el mismo lote. Si la guardia es de otro (alta vieja), se reintenta sin ella. */
  async _deleteWithGuard(build, player) {
    const gid = player ? phoneGuardId(player.matchId, guardKeyFor(player, this._rosterPhoneKey(player.rosterId))) : '';
    try {
      await build(gid);
    } catch (error) {
      if (!gid || !permissionDenied(error)) throw error;
      await build('');
    }
  }
  async loadSignupLimit() {
    if (this._signupLimit) return this._signupLimit;
    if (!this._signupLimitPromise) {
      this._signupLimitPromise = (async () => {
        try {
          const { doc, getDoc } = this.fs;
          const snap = await getDoc(doc(this.db, 'settings', 'signup'));
          const raw = snap.exists() ? snap.data() : null;
          return { ...signupLimitFrom(raw), guestLimit: guestLimitFrom(raw) };
        } catch {
          return signupLimitFrom(null);
        }
      })();
    }
    this._signupLimit = await this._signupLimitPromise;
    return this._signupLimit;
  }
  // v296: colores de los organizadores (settings/colors). Lo leen los organizadores; lo cambia el admin.
  async loadOrgColors({ fresh = false } = {}) {
    if (fresh) this._orgColorsPromise = null;
    if (!this._orgColorsPromise) {
      this._orgColorsPromise = (async () => {
        try {
          const { doc, getDoc } = this.fs;
          const snap = await getDoc(doc(this.db, 'settings', 'colors'));
          return snap.exists() ? { byUid: { ...(snap.data()?.byUid || {}) } } : { byUid: {} };
        } catch {
          // v297: failed: la app del admin no guarda colores encima de lo que no pudo leer.
          this._orgColorsPromise = null;
          return { byUid: {}, failed: true };
        }
      })();
    }
    return this._orgColorsPromise;
  }
  // v298: qué estados de pago ve el jugador en el Autoservicio. La ficha lo lee sin sesión, como settings/signup.
  async loadSelfPayShow({ fresh = false } = {}) {
    if (fresh) this._selfPayPromise = null;
    if (!this._selfPayPromise) {
      this._selfPayPromise = (async () => {
        try {
          const { doc, getDoc } = this.fs;
          const snap = await getDoc(doc(this.db, 'settings', 'selfpay'));
          return selfPayShowFrom(snap.exists() ? snap.data() : null);
        } catch {
          this._selfPayPromise = null;
          return selfPayShowFrom(null);
        }
      })();
    }
    return this._selfPayPromise;
  }
  async setSelfPayShow(input) {
    const { doc, setDoc, serverTimestamp } = this.fs;
    const rec = selfPayShowRecord(input);
    await setDoc(doc(this.db, 'settings', 'selfpay'), { ...rec, updatedAt: serverTimestamp(), updatedBy: this.actor?.uid || '' });
    const show = selfPayShowFrom(rec);
    this._selfPayPromise = Promise.resolve(show);
    return show;
  }
  async setOrgColors(record) {
    const { doc, setDoc, serverTimestamp } = this.fs;
    const byUid = { ...(record?.byUid || {}) };
    await setDoc(doc(this.db, 'settings', 'colors'), { byUid, updatedAt: serverTimestamp(), updatedBy: this.actor?.uid || '' });
    this._orgColorsPromise = Promise.resolve({ byUid });
    return { byUid };
  }
  async setSignupLimit(input) {
    const rec = signupLimitRecord(input);
    if (!rec.ok) throw Object.assign(new Error(rec.error), { code: 'invalid-signup-limit' });
    const { doc, setDoc, getDoc } = this.fs;
    // v334: no pisar el «Límite de invitados» al guardar los movimientos.
    let keep = {};
    try {
      const prev = await getDoc(doc(this.db, 'settings', 'signup'));
      if (prev.exists() && Number.isInteger(prev.data()?.guestLimit)) keep = { guestLimit: prev.data().guestLimit };
    } catch { keep = {}; }
    await setDoc(doc(this.db, 'settings', 'signup'), { ...rec.patch, ...keep });
    this._signupLimit = { ...rec.patch, ...keep };
    this._signupLimitPromise = Promise.resolve(this._signupLimit);
    return rec.patch;
  }
  async _chargeSignupRate(rosterId, playerId) {
    const { doc, runTransaction, serverTimestamp } = this.fs;
    const limit = await this.loadSignupLimit();
    const windowMs = limit.windowMinutes * 60 * 1000;
    const ref = doc(this.db, 'signupRates', rosterId);
    await runTransaction(this.db, async (tx) => {
      const snap = await tx.get(ref);
      const prev = snap.exists() ? snap.data() : null;
      const startMs = prev?.windowStart?.toMillis?.() || Number(prev?.windowStart) || 0;
      const next = signupRateDecision(prev ? { windowStart: startMs, count: prev.count } : null, Date.now(), limit.maxMoves, windowMs);
      if (!next.ok) throw Object.assign(new Error(next.error), { code: 'rate-limit' });
      const fresh = !prev || Date.now() - startMs >= windowMs;
      tx.set(ref, {
        windowStart: fresh ? serverTimestamp() : prev.windowStart,
        count: next.count,
        lastId: playerId,
      });
      this._addLinkProof(tx, rosterId);
    });
  }
  async selfJoin(match, person, { waiting = false, organizer = null } = {}) {
    if (!this.actor?.uid) return this._guestSelfJoin(match, person, { waiting, organizer });
    // v336: con alguien en espera, al final de la espera.
    if (waiting !== true && hasWaiting((this.state.matches || []).find((m) => m.id === match.id) || match, this.state.players)) waiting = true;
    const rosterId = String(person?.id || '').trim();
    if (!rosterId) throw Object.assign(new Error('No tiene ficha.'), { code: 'no-roster' });
    refuseSelfDuplicate(this.state.players.filter((row) => row.matchId === match.id), { ...person, id: rosterId });
    const org = linkStamp(organizer, person);
    const id = selfSignupPlayerId(match.id, rosterId) || rid();
    if (waiting !== true) refuseOverlap({ person: { ...person, rosterId, id: undefined }, match, players: this.state.players, matches: this.state.matches, roster: this.state.roster || [] }, true);
    await this._chargeSignupRate(rosterId, id);
    const playerId = await this.addPlayer(match, {
      name: person?.name || '',
      rosterId,
      phone: person?.phone || '',
      shortName: person?.shortName || '',
      ...(org ? { signedUpWith: org.uid, signedUpWithName: org.name } : {}),
    }, org?.name || person?.name || '', {
      id,
      selfPending: waiting !== true,
      waiting: waiting === true,
      selfSignup: true,
      checkCapacity: waiting !== true,
      ...(org ? { addedByUid: org.uid, addedBy: org.name } : {}),
    });
    const player = this.state.players.find((row) => row.id === playerId) || { id: playerId, name: person?.name || '', rosterId };
    try {
      await this._appendLogs([selfMoveEntry(match, this.state.venues, player, {
        type: 'se anotó',
        detail: waiting ? 'En la lista de espera' : 'Pendiente de confirmación',
        actorName: org?.name || person?.name || player.name,
        actorUid: this._actor().uid,
        rosterId,
      })]);
    } catch (error) { console.warn('registro autoservicio', error?.code || 'sin-codigo'); }
    try { await this._writeSignupPing(waiting ? 'espera' : 'alta', player, match, org); }
    catch (error) { warnPingFailed(waiting ? 'espera' : 'alta', error); }
    return playerId;
  }
  async _writeSignupPing(kind, player, match, organizer) {
    const { collection, addDoc, doc } = this.fs;
    const write = this._guestLinkKey()
      ? (data) => this._guestSet(doc(collection(this.db, 'signupPings')), data, data.rosterId)
      : (data) => addDoc(collection(this.db, 'signupPings'), data);
    await write({
      kind,
      name: String(player?.name || '').slice(0, 60),
      playerId: String(player?.id || ''),
      rosterId: String(player?.rosterId || ''),
      matchId: String(match?.id || player?.matchId || ''),
      date: String(match?.date || ''),
      time: String(match?.time || ''),
      venueName: String(match?.venueName || 'Polideportivo Colegiales').slice(0, 80),
      createdAt: Date.now(),
      // v297: el «confirmado» lo escribe el organizador y la regla pide organizerUid y shareToken vacíos. Antes iban
      // el addedByUid y el shareToken de la fila del Autoservicio: la regla lo negaba y el jugador no recibía el aviso.
      organizerUid: kind === 'confirmado' ? '' : String(organizer?.uid || player?.addedByUid || ''),
      shareToken: kind === 'confirmado' ? '' : String(organizer?.token || player?.shareToken || ''),
    });
  }
  /** v336: aviso de baja en Próximos para el organizador del enlace. Nunca frena la baja. */
  async _writeDropNotice({ rows, host, match, rosterId, organizerUid = '' }) {
    try {
      const first = rows?.[0] || {};
      const only = String(organizerUid || first.addedByUid || '').trim();
      const person = (this.state.roster || []).find((r) => r.id === rosterId);
      // Mismos destinatarios que el push de baja.
      let uids = only ? [only] : [match?.createdByUid, ...(match?.adders || [])].filter((u) => u && u !== '*');
      if (!uids.length) uids = person?.holders || [person?.createdByUid].filter(Boolean);
      const viewers = Array.isArray(match?.viewers) ? match.viewers : ['*'];
      const { collection, doc } = this.fs;
      for (const uid of new Set(uids)) {
        if (!viewers.includes('*') && !viewers.includes(uid)) continue;
        const body = dropNoticeFor({ rows, host, match, organizerUid: uid, rosterId });
        if (!body) return;
        if (person?.name) body.name = String(person.name);
        await this._guestSet(doc(collection(this.db, 'dropNotices')), body, rosterId);
      }
    } catch (error) { console.warn('dropNotices', error?.code || 'sin-codigo'); }
  }
  _listenDropNotices() {
    const uid = this.actor?.uid || '';
    if (!this.fs || !uid) return;
    const { collection, query, where, onSnapshot } = this.fs;
    const un = onSnapshot(query(collection(this.db, 'dropNotices'), where('organizerUid', '==', uid)), (snap) => {
      this.state.dropNotices = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      this._emit();
    }, () => { this.state.dropNotices = []; this._emit(); });
    this._swap('drop-notices', un);
  }
  async dismissDropNotice(id) {
    if (!this.fs || !id) return;
    const { doc, deleteDoc } = this.fs;
    this.state.dropNotices = (this.state.dropNotices || []).filter((n) => n.id !== id);
    this._emit();
    await deleteDoc(doc(this.db, 'dropNotices', id));
  }
  async savePushToken(token) {
    const uid = this.actor?.uid || '';
    const id = tokenDocId(uid, token);
    if (!id) return '';
    const { doc, setDoc } = this.fs;
    await setDoc(doc(this.db, 'organizerTokens', id), { uid, token: String(token), updatedAt: Date.now() });
    return id;
  }
  // v296: con enabled (Activar notificaciones), los organizadores suscriptos y el link de cada uno.
  async savePlayerPushToken(rosterId, token, state = { on: true, orgs: [], links: {} }) {
    const owner = String(rosterId || '').trim();
    const id = tokenDocId(owner, token);
    if (!id) return '';
    const { doc } = this.fs;
    await this._guestSet(doc(this.db, 'playerTokens', id), playerTokenRecord(owner, token, state), owner);
    return id;
  }
  async markConfirmSeen(playerId, rosterId) {
    const id = String(playerId || '').trim();
    const owner = String(rosterId || '').trim();
    if (!id || !owner) return;
    const { doc } = this.fs;
    const key = this._guestLinkKey();
    await this._guestSet(doc(this.db, 'confirmSeen', id), { rosterId: owner, seen: true, ...(key ? { linkKey: key } : {}) }, owner);
    this.state.confirmSeen = [...new Set([...(this.state.confirmSeen || []), id])];
    this._emit();
  }
  watchConfirmSeen(rosterId) {
    const id = String(rosterId || '').trim();
    // La ficha ya escucha confirmSeen con tope. Otra suscripción lo leería de nuevo.
    if (!id || !this.fs || this._guest || this._seenRoster === id) return;
    this._seenRoster = id;
    const { collection, query, where, limit, onSnapshot } = this.fs;
    this._swap('confirm-seen', onSnapshot(
      query(collection(this.db, 'confirmSeen'), where('rosterId', '==', id), limit(24)),
      (snap) => {
        this.state.confirmSeen = snap.docs.filter((item) => item.data()?.seen === true).map((item) => item.id);
        this._emit();
      },
      () => {},
    ));
  }
  /**
   * Organizador del enlace, leído de shareTokens/{token} si todavía no llegó.
   * Sin organizador no se anota: el alta quedaría sin dueño y no entra en
   * Faltan pagar ni en la compensación.
   */
  async _linkOrganizer(organizer) {
    const given = linkStamp(organizer);
    if (given?.token) return given;
    const token = String(organizer?.token || this._shareToken || '').trim();
    const fail = () => Object.assign(
      new Error('No pudimos saber quién es el organizador de este enlace. Pedile que te lo mande de nuevo.'),
      { code: 'no-organizer' },
    );
    if (!token) throw fail();
    const current = this.shareOrganizer(token);
    if (current?.uid && current?.name) return linkStamp(current);
    let data = null;
    try {
      const { doc, getDoc } = this.fs;
      const snap = await getDoc(doc(this.db, 'shareTokens', token));
      data = snap.exists() ? snap.data() : null;
    } catch (error) {
      console.error(error?.code || 'sin-codigo', error);
      data = null;
    }
    const found = linkStamp({ uid: data?.uid, name: data?.name, token });
    if (!found) throw fail();
    if (token === this._shareToken) this.state.shareOrganizer = { uid: found.uid, name: String(data.name || ''), token };
    return found;
  }
  async _guestSelfJoin(match, person, { waiting = false, organizer = null } = {}) {
    const rosterId = String(person?.id || '').trim();
    if (!rosterId) throw Object.assign(new Error('No tiene ficha.'), { code: 'no-roster' });
    const mates = this.state.players.filter((row) => row.matchId === match.id);
    refuseSelfDuplicate(mates, { ...person, id: rosterId });
    const id = selfSignupPlayerId(match.id, rosterId);
    if (!id) throw Object.assign(new Error('No tiene ficha.'), { code: 'no-roster' });
    const org = await this._linkOrganizer(organizer);
    // v293: si las reglas van a negar el alta (el organizador del enlace no anota en ese
    // partido, o la ficha no es suya), se avisa antes y no se gasta un movimiento.
    const denied = selfJoinDenial({ match, person, organizerUid: org.uid });
    if (denied) throw denied;
    // v296: titular en otro partido a esa hora: se avisa antes y no se gasta un movimiento.
    if (waiting !== true) refuseOverlap({ person: { ...person, rosterId, id: undefined }, match, players: this.state.players, matches: this.state.matches, roster: this.state.roster || [] }, true);
    await this._chargeSignupRate(rosterId, id);
    const now = Date.now();
    const access = playerAccess(match);
    const liveMatch = (this.state.matches || []).find((row) => row.id === match.id) || match;
    let onWait = waiting === true || hasWaiting(liveMatch, this.state.players);
    const player = {
      matchId: match.id,
      matchDate: match.date,
      name: String(person?.name || ''),
      rosterId,
      selfSignup: true,
      waiting: onWait,
      waitOrder: onWait ? nextSelfWaitOrder(liveMatch, mates) : null,
      tentative: !onWait,
      tentativeAt: onWait ? null : now,
      rosterAt: onWait ? null : now,
      addedByUid: org.uid,
      addedBy: org.name,
      signedUpWith: org.uid,
      signedUpWithName: org.name,
      shareToken: org.token,
      createdAt: now,
      updatedAt: now,
      phone: '',
      hasPhone: false,
      phoneKey: '',
      phoneOwnerUid: '',
      phoneShared: false,
      confirmToken: newConfirmToken(),
      viewers: access.viewers,
      adders: access.adders,
    };
    // v237: con el link reseteado, la fila lleva la clave: las reglas la comparan con la
    // vigente (el alta no lleva la prueba aparte) y la lista del link nuevo la ve.
    const linkKey = this._guestLinkKey();
    if (linkKey) player.linkKey = linkKey;
    const { doc, setDoc, writeBatch, runTransaction, increment } = this.fs;
    // v233: el número de la ficha no puede estar dos veces en el partido.
    const guardKey = guardKeyFor(player, String(person?.phoneKey || '') || this._rosterPhoneKey(rosterId));
    const gid = guardKey ? phoneGuardId(match.id, guardKey) : '';
    const guardRef = gid ? doc(this.db, GUARD_COLLECTION, gid) : null;
    const guardBody = gid ? phoneGuardDoc(id, player, guardKey) : null;
    const playerRef = doc(this.db, 'players', id);
    const matchRef = doc(this.db, 'matches', match.id);
    const isOpen = Array.isArray(match?.viewers) ? match.viewers.includes('*') : true;

    // v310: cupo simultáneo atómico + playerCount atómico en el servidor.
    // Partidos abiertos: runTransaction lee el partido y verifica prev < cap antes de escribir.
    // Partidos «Solo yo» (sin get anónimo por v309): writeBatch con increment(1) validado por reglas del servidor.
    try {
      if (isOpen && typeof runTransaction === 'function' && typeof increment === 'function') {
        await runTransaction(this.db, async (tx) => {
          const mSnap = await tx.get(matchRef);
          if (!mSnap.exists() || mSnap.data()?.cancelled === true || mSnap.data()?.playerVisible === false) {
            throw Object.assign(new Error('Este partido ya no está disponible.'), { code: 'match-not-open' });
          }
          const md = mSnap.data() || {};
          const prev = Number(md.playerCount) || 0;
          const cap = Number(md.capacity) > 0 ? Number(md.capacity) : 14;
          const waits = Number(md.waitCount) || 0;
          // v336: si alguien entró a la espera mientras tanto, va al final de la espera.
          onWait = waiting === true || waits > 0;
          if (!onWait && prev >= cap) {
            throw Object.assign(new Error(SELF_MATCH_FULL_TEXT), { code: 'match-full' });
          }
          Object.assign(player, { waiting: onWait, waitOrder: onWait ? nextSelfWaitOrder({ ...md, id: match.id }, mates) : null, tentative: !onWait, tentativeAt: onWait ? null : now, rosterAt: onWait ? null : now });
          tx.set(playerRef, player);
          if (guardRef && guardBody) tx.set(guardRef, guardBody);
          tx.update(matchRef, onWait
            ? { waitCount: waits + 1, waitTail: player.waitOrder, updatedAt: now, lastSelfAction: 'n6:' + id }
            : { playerCount: prev + 1, updatedAt: now, lastSelfAction: 'n6:' + id });
        });
      } else if (typeof writeBatch === 'function' && typeof increment === 'function') {
        const send = async (m) => {
          const batch = writeBatch(this.db);
          if (onWait) player.waitOrder = nextSelfWaitOrder(m, mates);
          batch.set(playerRef, player);
          if (guardRef && guardBody) batch.set(guardRef, guardBody);
          batch.update(matchRef, onWait
            ? { waitCount: increment(1), waitTail: player.waitOrder, updatedAt: now, lastSelfAction: 'n6:' + id }
            : { playerCount: increment(1), updatedAt: now, lastSelfAction: 'n6:' + id });
          await batch.commit();
        };
        try { await send(liveMatch); } catch (error) {
          if (!permissionDenied(error)) throw error;
          await this.refreshGuestMatches?.();
          const again = (this.state.matches || []).find((row) => row.id === match.id);
          if (!again || (!onWait && !(Number(again.waitCount) > 0)) || (onWait && (Number(again.waitTail) || 0) < player.waitOrder)) throw error;
          onWait = true;
          Object.assign(player, { waiting: true, tentative: false, tentativeAt: null, rosterAt: null });
          await send(again);
        }
      } else if (guardKey) {
        await this._createPlayerWithGuard(playerRef, id, player, guardKey, { self: true, rosterId });
      } else {
        await setDoc(playerRef, player);
      }
    } catch (error) {
      if (error?.code === 'match-full') {
        await this.refreshGuestMatches?.();
        throw error;
      }
      if (permissionDenied(error)) {
        if (guardKey) {
          const taken = await this._explainGuardDenied(match.id, guardKey, id, { self: true, rosterId });
          if (taken) throw taken;
        }
        if (!onWait) {
          await this.refreshGuestMatches?.();
          const refreshed = (this.state.matches || []).find((row) => row.id === match.id);
          const cap = Number(refreshed?.capacity || match?.capacity) > 0 ? Number(refreshed?.capacity || match?.capacity) : 14;
          const storedCount = Number(refreshed?.playerCount);
          if (Number.isFinite(storedCount) && storedCount >= cap) {
            throw Object.assign(new Error(SELF_MATCH_FULL_TEXT), { code: 'match-full' });
          }
        }
      }
      throw error;
    }
    this.state.players = [...this.state.players.filter((row) => row.id !== id), { id, ...player }];
    this.state.matches = (this.state.matches || []).map((row) => (row.id === match.id ? { ...row, ...spotPatch(row, [[null, player]]) } : row));
    this._emit();
    try {
      await this._appendLogs([selfMoveEntry(match, this.state.venues, { id, ...player }, {
        type: 'se anotó',
        detail: onWait ? 'En la lista de espera' : 'Pendiente de confirmación',
        actorName: org?.name || player.name,
        actorUid: org?.uid || '',
        rosterId,
        guest: true,
        shareToken: org?.token || '',
      })]);
    } catch { /* sin la regla nueva la anotación igual queda */ }
    try { await this._writeSignupPing(onWait ? 'espera' : 'alta', { id, ...player }, match, org); }
    catch (error) { warnPingFailed(onWait ? 'espera' : 'alta', error); } // v301: la anotación queda, pero el error ya no se pierde
    return id;
  }
  async _guestSelfCancel(playerId, now = Date.now(), pruned = false) {
    const player = this.state.players.find((row) => row.id === playerId);
    if (!player) return;
    // v334: si el grupo de invitados tiene ids (vivos o vencidos), la baja va por ahí.
    if (!pruned && player.rosterId && player.matchId && !player.invitedBy) {
      const gid = guestGroupId(player.matchId, player.rosterId);
      const g = await this._sgRead('selfGuestGroups', gid);
      if (g?.ids?.length) {
        const fresh = await this._sgFreshGroup(gid, g);
        if (fresh?.ids?.length) throw Object.assign(new Error('Revisá tus invitados antes de bajarte.'), { code: 'guest-gone' });
      }
    }
    const match = this.state.matches.find((row) => row.id === player.matchId) || {};
    if (!canSelfCancel(player, match, now)) {
      throw Object.assign(new Error('Avisale al organizador para bajarte.'), { code: 'too-late' });
    }
    await this._chargeSignupRate(player.rosterId || playerId, playerId);
    const { doc, deleteDoc, writeBatch, increment } = this.fs;
    const proved = !!this._guestLinkKey();
    // v336: solo resta del cupo quien lo ocupaba; la espera resta de waitCount.
    const countFix = occupiesSpot(player)
      ? ((Number(match?.playerCount) || 0) > 0 ? { playerCount: -1 } : null)
      : (isWaitingRow(player) && (Number(match?.waitCount) || 0) > 0 ? { waitCount: -1 } : null);
    const canDec = typeof increment === 'function' && !!player.matchId && !!countFix;
    // v248: confirmado que anula el día del partido: −0,5 en el mismo lote que la baja.
    // v310: además resta 1 en matches.playerCount en el mismo lote atómico (con fallback si el partido viejo tenía 0).
    const drop = selfDropEntry({ playerId, player, match, decision: selfDropPenalty({ player, match, now }), now });
    const remove = (withDrop, withCount) => this._deleteWithGuard(async (gid) => {
      if (!gid && !proved && !withDrop && !withCount) return deleteDoc(doc(this.db, 'players', playerId));
      const batch = writeBatch(this.db);
      batch.delete(doc(this.db, 'players', playerId));
      if (gid) batch.delete(doc(this.db, GUARD_COLLECTION, gid));
      if (withDrop) batch.set(doc(this.db, 'behavior', drop.docId), drop.entry);
      if (withCount) batch.update(doc(this.db, 'matches', player.matchId), { [Object.keys(countFix)[0]]: increment(-1), updatedAt: Date.now(), lastSelfAction: 'n6:' + playerId });
      this._addLinkProof(batch, player.rosterId);
      return batch.commit();
    }, player);
    let decremented = canDec;
    try {
      await remove(!!drop, canDec);
    } catch (error) {
      if (!permissionDenied(error)) throw error;
      decremented = false;
      if (canDec) {
        try {
          await remove(!!drop, false);
        } catch (err2) {
          if (!drop || !permissionDenied(err2)) throw err2;
          await remove(false, false);
        }
      } else if (drop) {
        await remove(false, false);
      } else {
        throw error;
      }
    }
    this.state.players = this.state.players.filter((row) => row.id !== playerId);
    if (decremented && player.matchId) {
      this.state.matches = (this.state.matches || []).map((row) => (row.id === player.matchId ? { ...row, ...spotPatch(row, [[player, null]]) } : row));
    }
    this._emit();
    try {
      await this._appendLogs([selfMoveEntry(match, this.state.venues, player, {
        type: 'se bajó',
        detail: 'Anuló su lugar',
        actorName: player.name,
        rosterId: player.rosterId || '',
        guest: true,
        shareToken: '',
      })]);
    } catch { /* la baja ya quedó */ }
    await this._writeDropNotice({ rows: [player], host: player, match, rosterId: player.rosterId });
    try { await this._writeSignupPing('baja', player, match, null); }
    catch { /* el aviso no es parte de la baja */ }
  }
  /** v310: re-lee los partidos del Autoservicio para reflejar cambios concurrentes (ej. cupo recién completo). */
  async refreshGuestMatches() {
    if (!this.fs?.getDocs || !this.db || !this._guest) return;
    const plan = guestListenPlan({
      rosterId: this._guest,
      today: todayISO(),
      organizerUid: this._shareOrgUid || this.state.shareOrganizer?.uid || '',
      shareToken: this._shareToken || '',
    });
    const { collection, query, where, orderBy, getDocs } = this.fs;
    const build = (spec) => {
      const parts = (spec.filters || []).map((f) => where(f.field, f.op, f.value));
      if (spec.order) parts.push(orderBy(spec.order.field, spec.order.dir || 'asc'));
      return query(collection(this.db, spec.collection), ...parts);
    };
    try {
      const snaps = await Promise.all([
        plan.matches ? getDocs(build(plan.matches)) : null,
        plan.linkMatches ? getDocs(build(plan.linkMatches)) : null,
      ]);
      const byId = new Map();
      for (const snap of snaps) {
        if (!snap) continue;
        for (const d of snap.docs || []) byId.set(d.id, { id: d.id, ...d.data() });
      }
      if (byId.size) {
        this.state.matches = [...byId.values()].sort((a, b) => toEpoch(a.date, a.time) - toEpoch(b.date, b.time));
        this._emit();
      }
    } catch { /* la escucha en vivo actualiza igualmente */ }
  }
  async selfCancel(playerId, now = Date.now()) {
    if (!this.actor?.uid) return this._guestSelfCancel(playerId, now);
    const player = this.state.players.find((row) => row.id === playerId);
    if (!player) return;
    const match = this.state.matches.find((row) => row.id === player.matchId) || {};
    if (!canSelfCancel(player, match, now)) {
      throw Object.assign(new Error('Avisale al organizador para bajarte.'), { code: 'too-late' });
    }
    await this._chargeSignupRate(player.rosterId || playerId, playerId);
    await this._writeSignupPing('baja', player, match);
    try {
      await this._appendLogs([selfMoveEntry(match, this.state.venues, player, {
        type: 'se bajó',
        detail: 'Anuló su lugar',
        actorName: player.name,
        actorUid: this._actor().uid,
        rosterId: player.rosterId || '',
      })]);
    } catch { /* la baja ya quedó */ }
    await this._writeDropNotice({ rows: [player], host: player, match, rosterId: player.rosterId });
    await this.deletePlayer(playerId, { skipLog: true });
  }
  async confirmSelf(playerId) {
    const player = this.state.players.find((row) => row.id === playerId);
    if (!player?.tentative) return null;
    const pending = isSelfPending(player);
    const match = this.state.matches.find((row) => row.id === player.matchId) || { id: player.matchId };
    // v295: la fila del Autoservicio nace sin teléfono. Al confirmar se le copia la identidad de
    // la ficha. Las reglas dejan tocarla solo a quien anotó la fila (quien confirma es el
    // organizador del enlace); si es otro, se confirma igual y la fila queda como estaba.
    const mine = !!this.actor?.uid && this.actor.uid === player.addedByUid;
    const ficha = mine ? (this.state.roster || []).find((row) => row?.id === player.rosterId) || null : null;
    await this.clearTentative(playerId, { accepted: true, ficha });
    if (!pending) return null;
    // v297: la confirmación queda igual, pero si el aviso no se pudo guardar se dice (pingFailed) y queda en la consola.
    let pingFailed = false;
    try { await this._writeSignupPing('confirmado', { ...player, id: playerId }, match, null); }
    catch (error) {
      pingFailed = true;
      console.error('aviso confirmado', error?.code || 'sin-codigo', error);
    }
    return { player: { ...player, id: playerId }, match, ...(pingFailed ? { pingFailed: true } : {}) };
  }
  /** v314: pasa a «a confirmar» a un jugador ya agregado (titular o en espera). El pago no se toca. */
  async markHold(playerId) {
    const player = this.state.players.find((row) => row.id === playerId);
    if (!player || !canMarkHold(player)) return false;
    await this.updatePlayer(playerId, { tentative: true, tentativeAt: Date.now() });
    const match = this.state.matches.find((row) => row.id === player.matchId) || { id: player.matchId };
    await this._appendLogs([partidoEntry(this._actor(), match, this.state.venues, {
      type: 'a confirmar',
      ...playerLogFields({ ...player, tentative: true }, this.state.players.filter((row) => row.matchId === player.matchId), this._logRoster()),
      detail: player.waiting === true ? 'Marcado como a confirmar (en lista de espera)' : 'Marcado como a confirmar',
    })]);
    return true;
  }
  async rejectSelf(playerId, opts = {}) {
    const player = this.state.players.find((row) => row.id === playerId);
    if (!isHoldPending(player)) return;
    const match = this.state.matches.find((row) => row.id === player.matchId) || { id: player.matchId };
    await this._appendLogs([selfMoveEntry(match, this.state.venues, player, {
      type: 'rechazó',
      detail: 'Rechazó la anotación',
      actorName: this._actor().name,
      actorUid: this._actor().uid,
    }, { mates: this.state.players.filter((row) => row.matchId === player.matchId), roster: this._logRoster() })]);
    if (opts?.logOnly === true) return;
    await this.deletePlayer(playerId, { skipLog: true });
  }
  async setTeams(id, teams, who) {
    const rec = teamsRecord(teams);
    if (!rec.ok) throw Object.assign(new Error(rec.error), { code: 'invalid-teams' });
    const { doc, updateDoc } = this.fs;
    await updateDoc(doc(this.db, 'matches', id), { teams: rec.teams, updatedBy: who || '', updatedAt: Date.now() });
  }
  async _bumpField(ref, read, write) {
    const { runTransaction, getDoc, updateDoc } = this.fs;
    if (typeof runTransaction === 'function') {
      await runTransaction(this.db, async (tx) => {
        const snap = await tx.get(ref);
        tx.update(ref, write(snap.data() || {}));
      });
      return;
    }
    const snap = await getDoc(ref);
    await updateDoc(ref, write(snap.data() || {}));
  }
  async adjustScore(id, side, delta, who) {
    const { doc } = this.fs;
    const ref = doc(this.db, 'matches', id);
    const now = Date.now();
    await this._bumpField(ref, null, (data) => ({
      score: scoreRecord(bumpScore(data.score, side, delta)).score,
      updatedBy: who || '',
      updatedAt: now,
    }));
  }
  async adjustGoals(playerId, delta) {
    const step = Number(delta);
    if (!Number.isInteger(step) || !step) return;
    const { doc } = this.fs;
    const ref = doc(this.db, 'players', playerId);
    const now = Date.now();
    await this._bumpField(ref, null, (data) => ({
      goals: bumpGoals(data.goals, step),
      updatedAt: now,
    }));
  }
  async setAttendance(id, answer) {
    const player = this.state.players.find((row) => row.id === id);
    if (!player || player.waiting === true || player.noPlay === true) return;
    const yes = answer === 'si';
    const { doc, updateDoc, deleteField, setDoc } = this.fs;
    const now = Date.now();
    const patch = yes
      ? { confirmed: 'si', confirmedAt: now, updatedAt: now }
      : { confirmed: deleteField(), confirmedAt: deleteField(), updatedAt: now };
    await updateDoc(doc(this.db, 'players', id), patch);
    let token = player.confirmToken;
    if (yes && !token) token = await this.ensureConfirmToken(id);
    if (!token) return;
    const cref = doc(this.db, 'confirmations', token);
    if (yes) {
      const match = this.state.matches.find((item) => item.id === player.matchId);
      const body = confirmationIdentity({ playerId: id, player: { ...player, confirmToken: token }, match, roster: this.state.roster });
      await setDoc(cref, { ...body, confirmed: 'si', confirmedAt: now }, { merge: true });
    } else {
      try { await updateDoc(cref, { confirmed: deleteField(), confirmedAt: deleteField() }); }
      catch (e) { if (e?.code !== 'not-found' && e?.code !== 'permission-denied') throw e; }
    }
  }
  async setInGoal(playerId, on) {
    const { doc, getDoc, updateDoc, deleteField } = this.fs;
    const ref = doc(this.db, 'players', playerId);
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    const cur = snap.data() || {};
    const now = Date.now();
    if (on === true) {
      const keep = cur.inGoal === true && Number.isFinite(Number(cur.inGoalAt));
      let at = Number(cur.inGoalAt);
      if (!keep) {
        const mates = this.state.players.filter((row) => row.matchId === cur.matchId && row.id !== playerId);
        at = nextInGoalAt(mates, now);
      }
      await updateDoc(ref, { inGoal: true, inGoalAt: at, updatedAt: now });
    } else {
      await updateDoc(ref, { inGoal: false, inGoalAt: deleteField(), updatedAt: now });
    }
  }
  async updatePlayer(id, data) {
    const { doc, updateDoc, writeBatch, deleteField } = this.fs;
    const cur = this.state.players.find((player) => player.id === id) || {};
    if (cur.id) {
      const mates = this.state.players.filter((row) => row.matchId === cur.matchId);
      refuseGuestHost(mates, data, cur);
    }
    if (cur.id && playerPatchEditsIdentity(data, cur) && !canEditPlayer(cur, this.actor)) throw editLockedError();
    if (cur.id && playerPatchEditsIdentity(data, cur)) {
      const mates = this.state.players.filter((row) => row.matchId === cur.matchId);
      refuseDuplicate(mates, identityAfterEdit(cur, data), id);
    }
    const sync = cur.id
      ? sameDayPromoGuestEditPatches({ player: cur, patch: data || {}, players: this.state.players, matches: this.state.matches })
      : [];
    assertPromoGuestEdits(this.state.players, sync, this.actor);
    const oldKey = sync.length ? personKey(cur, this.state.players) : '';
    const { phone, ...rest } = data || {};
    applySignupPatch(rest);
    if (typeof rest.name === 'string') rest.name = cleanPersonName(rest.name);
    const patch = { ...rest, updatedAt: Date.now() };
    const rosterKey = this._rosterPhoneKey(cur.rosterId);
    if (cur.id && 'phone' in (data || {})) {
      // v233: antes de escribir el contacto, que el número nuevo no sea de otro anotado.
      const nextKey = phoneKey(canonicalWa(phone || ''));
      if (nextKey && nextKey !== guardKeyFor(cur, rosterKey)) {
        const hit = await this._guardConflict(cur.matchId, nextKey, id);
        if (hit) throw Object.assign(new Error(phoneTakenText(hit.name, hit.addedBy)), { code: 'already-in-match' });
      }
    }
    if ('phone' in (data || {})) {
      try {
        const contactOpts = typeof data.phoneShared === 'boolean' ? { visibleToAll: data.phoneShared } : {};
        const wrote = await this._writeContactDoc('players', id, phone, { ...cur, ...rest }, contactOpts);
        if (wrote.cleared) {
          patch.phone = deleteField();
          patch.hasPhone = !!wrote.phoneKey;
          patch.phoneKey = wrote.phoneKey || '';
          patch.phoneOwnerUid = wrote.ownerUid || cur.phoneOwnerUid || this.actor?.uid || '';
          patch.phoneShared = wrote.visibleToAll === true;
          this._contactsLive = true;
        } else if (wrote.denied && canonicalWa(phone)) patch.phone = canonicalWa(phone);
      } catch (e) {
        if (e?.code !== 'permission-denied') throw e;
        this._contactsLive = false;
        if (canonicalWa(phone)) patch.phone = canonicalWa(phone);
      }
    } else if (String(cur.phone || '').trim()) {
      try {
        const owner = this._ownerUidFor(cur, 'players');
        const wrote = await this._writeContactDoc('players', id, cur.phone, cur, { migrating: true, ownerUid: owner });
        if (wrote.cleared) {
          patch.phone = deleteField();
          patch.hasPhone = true;
          patch.phoneKey = wrote.phoneKey;
          patch.phoneOwnerUid = wrote.ownerUid;
          patch.phoneShared = false;
          this._contactsLive = true;
        }
      } catch (e) {
        if (e?.code !== 'permission-denied') throw e;
        this._contactsLive = false;
      }
    } else if (this._contactsLive) {
      patch.phone = deleteField();
    }
    const match = this.state.matches.find((item) => item.id === cur?.matchId);
    const nextTeams = (data?.waiting === true || data?.noPlay === true) && cur?.id ? dropPlayer(match?.teams, cur.id) : { changed: false };
    // v233: si cambia la huella, la guardia se muda en el mismo lote.
    const moves = cur.id && typeof patch.phoneKey === 'string' && patch.phoneKey !== String(cur.phoneKey || '')
      ? guardMoves(id, cur, { ...cur, ...rest, phoneKey: patch.phoneKey }, rosterKey)
      : { set: null, drop: '' };
    // v336: cambiar espera / no jugó mueve los contadores del partido en la misma transacción.
    const spotChange = !!cur.matchId && ('waiting' in patch || 'noPlay' in patch) && typeof this.fs?.runTransaction === 'function';
    if (spotChange) {
      const writeSpot = async (dropOld) => this.fs.runTransaction(this.db, async (tx) => {
        const pRef = doc(this.db, 'players', id);
        const mRef = doc(this.db, 'matches', cur.matchId);
        const pSnap = await tx.get(pRef);
        const mSnap = await tx.get(mRef);
        const before = pSnap.exists() ? pSnap.data() : cur;
        const after = { ...before, ...rest };
        tx.update(pRef, patch);
        if (mSnap.exists()) {
          const md = mSnap.data() || {};
          const mp = spotPatch(md, [[before, after]], realWaitCount(this.state.players, cur.matchId));
          if (isWaitingRow(after)) {
            const tail = Math.max(Number(mp.waitTail) || 0, waitTailOf(this.state.players, cur.matchId));
            if (tail > (Number(md.waitTail) || 0)) mp.waitTail = tail;
          }
          if (nextTeams.changed) mp.teams = nextTeams.teams;
          if (Object.keys(mp).length) tx.update(mRef, { ...mp, updatedAt: patch.updatedAt });
        }
        if (moves.set) tx.set(doc(this.db, GUARD_COLLECTION, moves.set.id), moves.set.data);
        if (dropOld && moves.drop) tx.delete(doc(this.db, GUARD_COLLECTION, moves.drop));
      });
      try {
        await writeSpot(true);
      } catch (error) {
        if (!permissionDenied(error)) throw error;
        if (moves.drop) {
          try { await writeSpot(false); return await this._afterPlayerUpdate(id, data, cur, rest, sync, oldKey, patch, match); }
          catch (again) { if (!permissionDenied(again) || !moves.set) throw again; }
        }
        if (moves.set) {
          const explained = await this._explainGuardDenied(cur.matchId, moves.set.data.phoneKey, id);
          if (explained) throw explained;
        }
        throw error;
      }
    } else if (nextTeams.changed || moves.set || moves.drop) {
      const write = async (dropOld) => {
        const batch = writeBatch(this.db);
        batch.update(doc(this.db, 'players', id), patch);
        if (nextTeams.changed) batch.update(doc(this.db, 'matches', cur.matchId), { teams: nextTeams.teams, updatedAt: patch.updatedAt });
        if (moves.set) batch.set(doc(this.db, GUARD_COLLECTION, moves.set.id), moves.set.data);
        if (dropOld && moves.drop) batch.delete(doc(this.db, GUARD_COLLECTION, moves.drop));
        await batch.commit();
      };
      try {
        await write(true);
      } catch (error) {
        if (!permissionDenied(error)) throw error;
        if (moves.drop) {
          // La guardia vieja era de otro jugador (alta de antes de v233): se deja.
          try { await write(false); return await this._afterPlayerUpdate(id, data, cur, rest, sync, oldKey, patch, match); }
          catch (again) { if (!permissionDenied(again) || !moves.set) throw again; }
        }
        if (moves.set) {
          const explained = await this._explainGuardDenied(cur.matchId, moves.set.data.phoneKey, id);
          if (explained) throw explained;
        }
        throw error;
      }
    } else {
      await updateDoc(doc(this.db, 'players', id), patch);
    }
    return this._afterPlayerUpdate(id, data, cur, rest, sync, oldKey, patch, match);
  }
  async _afterPlayerUpdate(id, data, cur, rest, sync, oldKey, patch, match) {
    const { doc, updateDoc } = this.fs;
    for (const item of sync) {
      await updateDoc(doc(this.db, 'players', item.id), { ...item.patch, updatedAt: patch.updatedAt });
    }
    if (oldKey) {
      const preview = this.state.players.map((row) => {
        if (row.id === id) return { ...row, ...rest };
        const extra = sync.find((item) => item.id === row.id);
        return extra ? { ...row, ...extra.patch } : row;
      });
      const fresh = preview.find((row) => row.id === id);
      const newKey = personKey(fresh, preview);
      if (newKey && newKey !== oldKey) await this.moveCredit(oldKey, newKey, fresh?.name || '');
    }
    const token = data.confirmToken || cur?.confirmToken;
    if (!token) return;
    await this._writeConfirmation(token, id, { ...cur, ...data }, match);
  }
  async setPayment(id, input, who, options) {
    const rec = paymentRecord(input, who);
    if (!rec.ok) throw Object.assign(new Error(rec.error), { code: 'invalid-payment' });
    const before = this.state.players.find((item) => item.id === id);
    await this._writePayment(id, rec.patch);
    const after = before ? { ...before, ...rec.patch } : null;
    if (input?.freePlay === true && before?.specialPrice != null) await this.setSpecialPrice(id, null, who);
    else if (input && 'specialPrice' in input && input.specialPrice !== before?.specialPrice) await this.setSpecialPrice(id, input.specialPrice, who);
    else if (after && 'freePlay' in rec.patch) await this.refreshDue(id, after);
    if (options?.log === false || !before) return;
    const lines = paymentLines(before, after);
    if (!lines.length) return;
    const match = this.state.matches.find((item) => item.id === before.matchId) || null;
    const mates = this.state.players.filter((item) => item.matchId === before.matchId);
    await this._appendLogs(lines.map((line) => pagoEntry(this._actor(), match, this.state.venues, after, mates, line, undefined, this._logRoster())));
  }
  async setSpecialPrice(id, amount, who) {
    const next = amount === null || amount === undefined || amount === '' ? null : Math.round(Number(amount));
    if (next !== null && (!Number.isInteger(next) || next < 0 || next > 1_000_000_000)) {
      throw Object.assign(new Error('Valor de promo especial inválido.'), { code: 'invalid-payment' });
    }
    const before = this.state.players.find((item) => item.id === id) || null;
    const patch = { specialPrice: next, ...(next !== null ? { freePlay: false } : {}), paidUpdatedBy: String(who || ''), paidUpdatedAt: Date.now() };
    await this._writePayment(id, patch);
    const after = before ? { ...before, ...patch } : null;
    if (after) await this.refreshDue(id, after);
  }
  async savePayBatch(batch) {
    const uid = String(this.actor?.uid || '').trim();
    if (!uid) return '';
    const payload = JSON.stringify({ payments: batch?.payments || [], credits: batch?.credits || [] });
    if (payload.length > 100000) return '';
    const { doc, setDoc } = this.fs;
    let at = Date.now();
    const idOf = (stamp) => `${uid}_${stamp}`;
    while ((this.state.payBatches || []).some((row) => row.id === idOf(at))) at += 1;
    const id = idOf(at);
    await setDoc(doc(this.db, 'payBatches', id), { ownerUid: uid, at, payload });
    this._putPayBatches([presentPayBatch(id, { ownerUid: uid, at, payload })]);
    return id;
  }
  async deletePayBatch(id) {
    if (!id) return;
    const { doc, deleteDoc } = this.fs;
    await deleteDoc(doc(this.db, 'payBatches', id));
    this.state.payBatches = (this.state.payBatches || []).filter((row) => row.id !== id);
    this._emit();
  }
  _putPayBatches(rows) {
    const byId = new Map((this.state.payBatches || []).map((row) => [row.id, row]));
    for (const row of rows || []) if (row?.id) byId.set(row.id, row);
    this.state.payBatches = [...byId.values()];
    this._emit();
  }
  /** v349: saldo a favor de una persona con un organizador, leído por id (las reglas dejan leer el de otro organizador). */
  async readCreditAmount(personKey, organizerUid) {
    const id = creditDocId(personKey, organizerUid);
    if (!id) return 0;
    if (!this.fs) return Number(this.state.credits?.find?.((row) => row.id === id)?.amount) || 0;
    const { doc, getDoc } = this.fs;
    const snap = await getDoc(doc(this.db, 'credits', id));
    return snap.exists() ? Number(snap.data()?.amount) || 0 : 0;
  }
  /**
   * v349: anular un pago en UNA transacción: saldos (+ creditHistory), pagos, registro «Anulado»
   * y el borrado del recuerdo payBatches. Si algo falla (por ejemplo, un permiso), no queda nada a medias.
   * Los saldos se leen dentro de la transacción, también los de otro organizador.
   */
  async commitAnnul({ moves = [], writes = [], logs = [], batchId = '', who = '' } = {}) {
    const { doc, runTransaction } = this.fs;
    const annulWrite = (writes || []).map((w) => (w?.id ? this.state.players.find((item) => item.id === w.id) : null)).find(Boolean) || null;
    const annulMatch = annulWrite?.matchId ? this.state.matches.find((item) => item.id === annulWrite.matchId) || null : null;
    const full = (moves || []).filter((move) => move && roundARS(move.delta)).map((move) => ({
      ...move,
      reason: 'Anulación de pago',
      match: annulMatch,
      rosterId: move.rosterId || annulWrite?.rosterId || '',
    }));
    const groups = groupCreditMoves(full, who);
    const prepared = [];
    for (const write of writes || []) {
      if (!write?.id) continue;
      const rec = paymentRecord(write.input, who);
      if (!rec.ok) throw Object.assign(new Error(rec.error), { code: 'invalid-payment' });
      prepared.push({ id: write.id, input: write.input, patch: rec.patch });
    }
    const logEntries = [];
    for (const line of logs || []) {
      const player = line?.playerId ? this.state.players.find((item) => item.id === line.playerId) : null;
      if (!player || !line.entry?.type) continue;
      const match = this.state.matches.find((item) => item.id === player.matchId) || { id: player.matchId };
      const mates = this.state.players.filter((item) => item.matchId === player.matchId);
      logEntries.push(pagoEntry(this._actor(), match, this.state.venues, player, mates, line.entry, undefined, this._logRoster()));
    }
    await runTransaction(this.db, async (tx) => {
      const creditReads = [];
      for (const group of groups) {
        const ref = doc(this.db, 'credits', group.id);
        const snap = await tx.get(ref);
        creditReads.push({ group, ref, exists: snap.exists(), prev: snap.exists() ? Number(snap.data()?.amount) || 0 : 0 });
      }
      const batchRef = batchId ? doc(this.db, 'payBatches', batchId) : null;
      const batchSnap = batchRef ? await tx.get(batchRef) : null;
      const now = Date.now();
      for (const item of creditReads) {
        const g = item.group;
        const next = nextCredit(item.prev, g.delta);
        if (!next.ok) throw Object.assign(new Error(next.error), { code: 'invalid-credit' });
        if (next.amount <= 0) {
          if (item.exists) tx.delete(item.ref);
        } else {
          tx.set(item.ref, { personKey: g.personKey, organizerUid: g.organizerUid, organizerName: g.organizerName, name: g.name, amount: next.amount, updatedAt: now, updatedBy: String(who || '').slice(0, 40) });
        }
        for (const move of g.moves) {
          const entry = creditHistoryEntry({ ...move, personKey: g.personKey, organizerUid: g.organizerUid, organizerName: g.organizerName, name: String(move.name || '').trim().slice(0, 60) }, this._actor());
          if (entry) tx.set(doc(this.db, 'creditHistory', rid()), entry);
        }
      }
      for (const item of prepared) tx.update(doc(this.db, 'players', item.id), { ...item.patch, updatedAt: now });
      for (const entry of logEntries) {
        if (!entry?.type || (!entry.actorUid && !entry.actorName)) continue;
        tx.set(doc(this.db, 'log', rid()), entry);
      }
      if (batchRef && batchSnap?.exists()) tx.delete(batchRef);
    });
    if (batchId) {
      this.state.payBatches = (this.state.payBatches || []).filter((row) => row.id !== batchId);
      this._emit();
    }
    for (const item of prepared) {
      const before = this.state.players.find((row) => row.id === item.id) || null;
      const after = before ? { ...before, ...item.patch } : null;
      if (item.input?.freePlay === true && before?.specialPrice != null) await this.setSpecialPrice(item.id, null, who);
      else if (item.input && 'specialPrice' in item.input && item.input.specialPrice !== before?.specialPrice) await this.setSpecialPrice(item.id, item.input.specialPrice, who);
      else if (after && 'freePlay' in item.patch) await this.refreshDue(item.id, after);
    }
  }
  /**
   * v303: los Guardar que pueden incluir a este jugador. Un Guardar es siempre posterior al alta del jugador,
   * así que alcanza con leer los de esa fecha en adelante (un día de margen por relojes distintos).
   */
  async loadPayBatchesFor(player) {
    if (!this.fs || this._guest || !this.actor?.uid) return this.state.payBatches || [];
    const { collection, query, where, getDocs } = this.fs;
    const floor = payBatchFloor(player);
    try {
      const snap = await getDocs(query(collection(this.db, 'payBatches'), where('at', '>=', floor)));
      // Los que se borraron (anulados) desde la última lectura salen de la lista.
      const fresh = snap.docs.map((d) => presentPayBatch(d.id, d.data()));
      const ids = new Set(fresh.map((row) => row.id));
      this.state.payBatches = (this.state.payBatches || []).filter((row) => !(row.at >= floor) || ids.has(row.id));
      this._putPayBatches(fresh);
    } catch (error) {
      console.error(error?.code || 'sin-codigo', error);
    }
    return this.state.payBatches || [];
  }
  async logPlayerPago(playerId, line) {
    const player = this.state.players.find((item) => item.id === playerId);
    if (!player || !line?.type) return;
    const match = this.state.matches.find((item) => item.id === player.matchId) || { id: player.matchId };
    const mates = this.state.players.filter((item) => item.matchId === player.matchId);
    await this._appendLogs([pagoEntry(this._actor(), match, this.state.venues, player, mates, line, undefined, this._logRoster())]);
  }
  async adjustCredit(input, who) {
    const id = creditDocId(input?.personKey, input?.organizerUid);
    if (!id) throw Object.assign(new Error('Falta el jugador o el organizador.'), { code: 'invalid-credit' });
    const { doc, runTransaction } = this.fs;
    const ref = doc(this.db, 'credits', id);
    const personKeyValue = String(input.personKey).trim();
    const organizerUid = String(input.organizerUid).trim();
    const organizerName = String(input.organizerName || who || '').trim().replace(/\s+/g, ' ').slice(0, 40);
    const name = String(input.name || '').trim().slice(0, 60);
    const entry = input?.skipHistory !== true
      ? creditHistoryEntry({ ...input, personKey: personKeyValue, organizerUid, organizerName, name }, this._actor())
      : null;
    const histId = String(input?.historyId || '').trim().slice(0, 80) || rid();
    let saved = 0;
    await runTransaction(this.db, async (tx) => {
      const snap = await tx.get(ref);
      const prev = snap.exists() ? Number(snap.data()?.amount) || 0 : 0;
      const next = nextCredit(prev, input?.delta);
      if (!next.ok) throw Object.assign(new Error(next.error), { code: 'invalid-credit' });
      saved = next.amount;
      if (next.amount <= 0) {
        if (snap.exists()) tx.delete(ref);
      } else {
        tx.set(ref, {
          personKey: personKeyValue,
          organizerUid,
          organizerName,
          name,
          amount: next.amount,
          updatedAt: Date.now(),
          updatedBy: String(who || '').slice(0, 40),
        });
      }
      // v310: el renglón de creditHistory se escribe dentro de la misma transacción atómica que el saldo.
      if (entry) tx.set(doc(this.db, 'creditHistory', histId), entry);
    });
    return saved;
  }
  /**
   * v314: Guardar pago atómico. Saldos (+ creditHistory), pagos, pendientes y el recuerdo payBatches
   * van en UN writeBatch: o se escribe todo o no se escribe nada. Los saldos se leen antes del lote
   * (como antes, en su propia transacción) y el registro de pagos se anota después.
   */
  async commitPaySave({ moves = [], writes = [], batch = null, who = '' } = {}) {
    const { doc, writeBatch, getDoc } = this.fs;
    const groups = groupCreditMoves(moves, who);
    const prepared = [];
    for (const write of writes || []) {
      if (!write?.id) continue;
      const before = this.state.players.find((item) => item.id === write.id) || null;
      if (write.kind === 'awaiting') {
        prepared.push({ id: write.id, before, patch: { awaiting: write.awaiting }, log: false });
        continue;
      }
      const rec = paymentRecord(write.input, who);
      if (!rec.ok) throw Object.assign(new Error(rec.error), { code: 'invalid-payment' });
      prepared.push({ id: write.id, before, patch: rec.patch, log: true });
    }
    const creditWrites = [];
    for (const group of groups) {
      const ref = doc(this.db, 'credits', group.id);
      const snap = await getDoc(ref);
      const prev = snap.exists() ? Number(snap.data()?.amount) || 0 : 0;
      const next = nextCredit(prev, group.delta);
      if (!next.ok) throw Object.assign(new Error(next.error), { code: 'invalid-credit' });
      creditWrites.push({ group, ref, exists: snap.exists(), amount: next.amount });
    }
    const lot = writeBatch(this.db);
    const now = Date.now();
    for (const item of creditWrites) {
      const g = item.group;
      if (item.amount <= 0) {
        if (item.exists) lot.delete(item.ref);
      } else {
        lot.set(item.ref, { personKey: g.personKey, organizerUid: g.organizerUid, organizerName: g.organizerName, name: g.name, amount: item.amount, updatedAt: now, updatedBy: String(who || '').slice(0, 40) });
      }
      for (const move of g.moves) {
        if (move?.skipHistory === true) continue;
        const entry = creditHistoryEntry({ ...move, personKey: g.personKey, organizerUid: g.organizerUid, organizerName: g.organizerName, name: String(move.name || '').trim().slice(0, 60) }, this._actor());
        if (entry) lot.set(doc(this.db, 'creditHistory', String(move?.historyId || '').trim().slice(0, 80) || rid()), entry);
      }
    }
    for (const item of prepared) lot.update(doc(this.db, 'players', item.id), { ...item.patch, updatedAt: now });
    let batchId = '';
    const uid = String(this.actor?.uid || '').trim();
    if (batch && uid) {
      const payload = JSON.stringify({ payments: batch.payments || [], credits: batch.credits || [] });
      if (payload.length <= 100000) {
        let at = Date.now();
        const idOf = (stamp) => `${uid}_${stamp}`;
        while ((this.state.payBatches || []).some((row) => row.id === idOf(at))) at += 1;
        batchId = idOf(at);
        lot.set(doc(this.db, 'payBatches', batchId), { ownerUid: uid, at, payload });
      }
    }
    await lot.commit();
    if (batchId) {
      const at = Number(batchId.slice(uid.length + 1)) || Date.now();
      this._putPayBatches([presentPayBatch(batchId, { ownerUid: uid, at, payload: JSON.stringify({ payments: batch.payments || [], credits: batch.credits || [] }) })]);
    }
    for (const item of prepared) {
      if (!item.log || !item.before) continue;
      const after = { ...item.before, ...item.patch };
      const lines = paymentLines(item.before, after);
      if (!lines.length) continue;
      const match = this.state.matches.find((m) => m.id === item.before.matchId) || null;
      const mates = this.state.players.filter((m) => m.matchId === item.before.matchId);
      try {
        await this._appendLogs(lines.map((line) => pagoEntry(this._actor(), match, this.state.venues, after, mates, line, undefined, this._logRoster())));
      } catch (error) { console.error('registro de pago', error?.code || 'sin-codigo', error); }
    }
    return { batchId };
  }
  async listCreditHistory({ organizerUid, personKeys = [], limit = CREDIT_HISTORY_PAGE, cursor = null } = {}) {
    const uid = String(organizerUid || '').trim();
    const keys = [...new Set((Array.isArray(personKeys) ? personKeys : [personKeys]).map((k) => String(k || '').trim()).filter(Boolean))].slice(0, 30);
    if (!uid || !keys.length || !this.fs?.getDocs) return { items: [], hasMore: false, cursor: null };
    const { collection, query, where, orderBy, limit: fsLimit, startAfter, getDocs } = this.fs;
    const pageSize = Math.max(1, Math.min(Number(limit) || CREDIT_HISTORY_PAGE, 50));
    const constraints = [
      where('organizerUid', '==', uid),
      keys.length === 1 ? where('personKey', '==', keys[0]) : where('personKey', 'in', keys),
      orderBy('at', 'desc'),
    ];
    if (cursor) constraints.push(startAfter(cursor));
    constraints.push(fsLimit(pageSize + 1));
    const snap = await getDocs(query(collection(this.db, 'creditHistory'), ...constraints));
    const docs = snap.docs || [];
    const hasMore = docs.length > pageSize;
    const page = hasMore ? docs.slice(0, pageSize) : docs;
    return {
      items: page.map((d) => ({ id: d.id, ...d.data() })),
      hasMore,
      cursor: hasMore ? page[page.length - 1] : null,
    };
  }

  /**
   * v309: créditos de una persona con TODOS los organizadores, sin listar créditos ajenos.
   * Los propios salen de la consulta organizerUid == yo + personKey; los de otros, leyendo
   * por id (uid__personKey) cada organizador de users. Devuelve filas { id, ...data }.
   */
  async _creditsForPersonKeys(keys) {
    const { collection, query, where, getDocs, getDoc, doc } = this.fs;
    const uid = this.actor?.uid || '';
    const wanted = [...new Set((keys || []).map((k) => String(k || '').trim()).filter(Boolean))];
    const found = new Map();
    if (!wanted.length || !this.fs) return found;
    if (getDocs) {
      for (const key of wanted) {
        const filters = uid
          ? [where('organizerUid', '==', uid), where('personKey', '==', key)]
          : [where('personKey', '==', key)];
        const snap = await getDocs(query(collection(this.db, 'credits'), ...filters));
        for (const item of snap.docs) found.set(item.id, { id: item.id, ...item.data() });
      }
    }
    if (!uid || !getDoc || !getDocs) return found;
    let others = [];
    try {
      const users = await getDocs(collection(this.db, 'users'));
      others = users.docs.map((d) => d.id).filter((id) => id && id !== uid);
    } catch (error) {
      console.error(error?.code || 'sin-codigo', error);
    }
    await Promise.all(others.flatMap((org) => wanted.map(async (key) => {
      const id = creditDocId(key, org);
      if (!id || found.has(id)) return;
      try {
        const snap = await getDoc(doc(this.db, 'credits', id));
        if (snap.exists()) found.set(id, { id, ...snap.data() });
      } catch (error) {
        if (error?.code !== 'permission-denied') console.error(error?.code || 'sin-codigo', error);
      }
    })));
    return found;
  }
  async moveCredit(oldKey, newKey, name) {
    const from = String(oldKey || '').trim();
    const to = String(newKey || '').trim();
    if (!from || !to || from === to) return;
    const { doc, runTransaction } = this.fs;
    const snap = { docs: [...(await this._creditsForPersonKeys([from])).values()].map((row) => ({ id: row.id, data: () => row })) };
    for (const item of snap.docs) {
      const data = item.data() || {};
      const toId = creditDocId(to, data.organizerUid);
      if (!toId) continue;
      const fromRef = doc(this.db, 'credits', item.id);
      const toRef = doc(this.db, 'credits', toId);
      await runTransaction(this.db, async (tx) => {
        const current = await tx.get(fromRef);
        if (!current.exists()) return;
        const amount = Number(current.data()?.amount) || 0;
        const sameDoc = fromRef.path === toRef.path;
        const dest = sameDoc ? null : await tx.get(toRef);
        const prev = dest?.exists() ? Number(dest.data()?.amount) || 0 : 0;
        const next = nextCredit(sameDoc ? 0 : prev, amount);
        if (!next.ok) throw Object.assign(new Error(next.error), { code: 'invalid-credit' });
        if (next.amount <= 0) {
          tx.delete(fromRef);
          return;
        }
        tx.set(toRef, {
          personKey: to,
          organizerUid: String(data.organizerUid || ''),
          organizerName: String(data.organizerName || '').slice(0, 40),
          name: String(name || data.name || '').trim().slice(0, 60),
          amount: next.amount,
          updatedAt: Date.now(),
          updatedBy: String(data.updatedBy || '').slice(0, 40),
        });
        if (!sameDoc) tx.delete(fromRef);
      });
    }
  }
  async markTransferReceived(id, who) {
    const player = this.state.players.find((item) => item.id === id);
    if (!player) throw new Error('Jugador inexistente');
    const rec = receivePendingTransfer(player, who);
    if (!rec.ok) throw Object.assign(new Error(rec.error), { code: 'invalid-payment' });
    await this._writePayment(id, rec.patch);
    const after = { ...player, ...rec.patch };
    const lines = paymentLines(player, after);
    if (!lines.length) return;
    const match = this.state.matches.find((item) => item.id === player.matchId) || null;
    const mates = this.state.players.filter((item) => item.matchId === player.matchId);
    await this._appendLogs(lines.map((line) => pagoEntry(this._actor(), match, this.state.venues, after, mates, line, undefined, this._logRoster())));
  }
  async recordCreditLoad({ match, player, amount, solo }) {
    const money = Math.round(Number(amount) * 100) / 100;
    if (!(money > 0)) return;
    const saved = !solo && match?.id ? (this.state.matches.find((item) => item.id === match.id) || match) : null;
    const mates = saved ? this.state.players.filter((item) => item.matchId === saved.id) : [];
    await this._appendLogs([pagoEntry(this._actor(), saved, this.state.venues, player, mates, {
      type: 'crédito cargado', method: 'credito', amount: money, solo: solo === true,
    }, undefined, this._logRoster())]);
  }
  async recordCreditReturn({ player, amount }) {
    const money = Math.round(Number(amount) * 100) / 100;
    if (!(money > 0)) return;
    await this._appendLogs([pagoEntry(this._actor(), null, this.state.venues, player, [], {
      type: 'devolución de crédito', method: 'credito', amount: money, solo: true,
    }, undefined, this._logRoster())]);
  }
  // Solo los campos del pago (y updatedAt): así entra por la regla corta de
  // pagos en firestore.rules. La regla general de players, con un invitado,
  // pasaba el tope de 1000 expresiones por request y Firestore lo negaba,
  // también al admin. Cada jugador se escribe solo.
  async _writePayment(id, patch) {
    const { doc, updateDoc } = this.fs;
    await updateDoc(doc(this.db, 'players', id), { ...patch, updatedAt: Date.now() });
  }
  async setWaitOrders(updates) {
    const { doc, writeBatch } = this.fs;
    const batch = writeBatch(this.db); const now = Date.now();
    for (const u of updates || []) batch.update(doc(this.db, 'players', u.id), { waitOrder: u.waitOrder, updatedAt: now });
    await batch.commit();
  }
  async setAutoDropTargets(id, ids) {
    const clean = Array.isArray(ids) ? [...new Set(ids.map((x) => String(x || '').trim()).filter(Boolean))] : [];
    await this.updatePlayer(id, { autoDropPlayerIds: clean.length ? clean : null });
  }
  async promoteFromWaiting(id) {
    const cur = this.state.players.find((player) => player.id === id);
    const wasWaiting = cur?.waiting === true;
    const targets = wasWaiting && cur ? resolveAutoDropTargets(cur, this.state.players, this.state.matches) : [];
    if (wasWaiting && cur) {
      refuseOverlap({
        person: cur,
        match: this.state.matches.find((item) => item.id === cur.matchId) || { id: cur.matchId },
        players: this.state.players,
        matches: this.state.matches,
        roster: this.state.roster || [],
        ignorePlayerIds: cur.autoDropPlayerIds || [],
      }, false);
    }
    await this.updatePlayer(id, { waiting: false, waitOrder: null, rosterAt: Date.now(), autoDropPlayerIds: null, ...promotedByPatch(cur, this._actor()) });
    if (!wasWaiting || !cur) return { dropped: [], transferred: 0, credited: 0 };
    const match = this.state.matches.find((item) => item.id === cur.matchId);
    const mates = this.state.players.filter((item) => item.matchId === cur.matchId);
    await this._appendLogs([partidoEntry(this._actor(), match, this.state.venues, {
      type: 'pasó de lista de espera al partido',
      ...playerLogFields({ ...cur, waiting: false }, mates, this._logRoster()),
      detail: '',
    })]);
    const promotedLabel = autoDropMatchLabel(match, this.state.venues);
    const dropped = [];
    for (const target of targets) {
      if (!this.state.players.some((item) => item.id === target.player.id)) continue;
      await this.deletePlayer(target.player.id, { logDetail: `Baja automática al subir a ${promotedLabel}` });
      dropped.push(target);
    }
    let transferred = 0;
    let credited = 0;
    const droppedIds = new Set(dropped.map((t) => t.player.id));
    if (dropped.length) {
      const promotedNow = { ...cur, waiting: false, waitOrder: null, autoDropPlayerIds: null };
      const remainingPlayers = this.state.players
        .filter((item) => !droppedIds.has(item.id))
        .map((item) => (item.id === id ? promotedNow : item));
      const plan = planAutoDropPayment({
        promotedPlayer: promotedNow,
        promotedMatch: match || { id: cur.matchId },
        droppedTargets: dropped,
        remainingPlayers,
        matches: this.state.matches,
        prices: this.state.prices,
        roster: this.state.roster || [],
        actor: this._actor(),
        venues: this.state.venues,
      });
      if (plan.paymentInput) {
        await this.setPayment(id, plan.paymentInput, this._actor().name);
        transferred = plan.toApply;
      }
      if (plan.creditPlan && plan.creditPlan.organizerUid) {
        const key = personKey(promotedNow, remainingPlayers);
        if (key) {
          await this.adjustCredit({
            personKey: key,
            organizerUid: plan.creditPlan.organizerUid,
            organizerName: plan.creditPlan.organizerName,
            name: promotedNow.name,
            rosterId: promotedNow.rosterId || '',
            delta: plan.creditPlan.amount,
            reason: plan.creditPlan.reason,
            match: match || { id: cur.matchId },
          }, this._actor().name);
          credited = plan.creditPlan.amount;
        }
      }
    }
    await this.refreshDue(id, { ...cur, waiting: false, waitOrder: null });
    return { dropped: dropped.map((t) => t.player.id), transferred, credited, freed: freedSpotsAfterAutoDrop(dropped) };
  }
  async moveToWaiting(id, order) {
    const cur = this.state.players.find((player) => player.id === id);
    const wasMain = !!cur && cur.waiting !== true;
    await this.updatePlayer(id, { waiting: true, waitOrder: order, rosterAt: null });
    if (!wasMain || !cur) return;
    const match = this.state.matches.find((item) => item.id === cur.matchId);
    const mates = this.state.players.filter((item) => item.matchId === cur.matchId);
    await this._appendLogs([partidoEntry(this._actor(), match, this.state.venues, {
      type: 'pasó a lista de espera',
      ...playerLogFields({ ...cur, waiting: true }, mates, this._logRoster()),
      detail: '',
    })]);
    await this.refreshDue(id, { ...cur, waiting: true });
  }
  async setNoPlay(id, on) {
    const next = on === true;
    const cur = this.state.players.find((player) => player.id === id);
    if (!cur || (cur.noPlay === true) === next) return;
    await this.updatePlayer(id, { noPlay: next });
    const match = this.state.matches.find((item) => item.id === cur.matchId);
    const mates = this.state.players.filter((item) => item.matchId === cur.matchId);
    await this._appendLogs([partidoEntry(this._actor(), match, this.state.venues, {
      type: next ? 'no jugó pero pagó' : 'volvió al partido',
      ...playerLogFields({ ...cur, noPlay: next }, mates, this._logRoster()),
      detail: '',
    })]);
  }
  async clearTentative(id, opts = {}) {
    const player = this.state.players.find((row) => row.id === id);
    await this.updatePlayer(id, { tentative: null, tentativeAt: null, ...acceptedByPatch(player, this._actor(), opts), ...(opts?.accepted === true && isSelfPending(player) ? fichaPhonePatch(player, opts.ficha) : {}) });
    if (!isSelfPending(player)) return;
    const match = this.state.matches.find((row) => row.id === player.matchId) || { id: player.matchId };
    await this._appendLogs([selfMoveEntry(match, this.state.venues, player, {
      type: 'aceptó',
      detail: 'Aceptó la anotación',
      actorName: this._actor().name,
      actorUid: this._actor().uid,
    }, { mates: this.state.players.filter((row) => row.matchId === player.matchId), roster: this._logRoster() })]);
    await this.refreshDue(id, { ...player, id, tentative: null, tentativeAt: null, selfPending: null });
  }
  async ensureConfirmToken(id) {
    const p = this.state.players.find((x) => x.id === id);
    if (!p) throw new Error('Jugador inexistente');
    // Si el token ya está, no se reescribe la ficha. Reescribirla en cada
    // apertura era una escritura por jugador, aunque el documento no cambiara.
    if (p.confirmToken) return p.confirmToken;
    const token = newConfirmToken();
    await this.updatePlayer(id, { confirmToken: token });
    const fresh = this.state.players.find((x) => x.id === id) || p;
    const match = this.state.matches.find((item) => item.id === fresh.matchId);
    await this._writeConfirmation(token, id, { ...fresh, confirmToken: token }, match);
    return token;
  }
  async markReminderSent(id) {
    await this.updatePlayer(id, { reminderSentAt: Date.now() });
  }
  /**
   * v258: «Enviado» en la fila del mismo jugador en otro partido del día. Solo esa marca:
   * es lo único que deja la regla para un partido de otro organizador.
   */
  async markReminderSentAlso(id) {
    const { doc, updateDoc } = this.fs;
    const now = Date.now();
    await updateDoc(doc(this.db, 'players', id), { reminderSentAt: now, updatedAt: now });
  }
  async deletePlayer(id, opts = {}) {
    const { doc, writeBatch } = this.fs;
    const player = this.state.players.find((item) => item.id === id);
    const match = this.state.matches.find((item) => item.id === player?.matchId);
    if (player && opts.skipLog !== true) {
      const mates = this.state.players.filter((item) => item.matchId === player.matchId);
      await this._appendLogs([partidoEntry(this._actor(), match, this.state.venues, {
        type: 'baja',
        ...playerLogFields(player, mates, this._logRoster()),
        detail: opts.logDetail != null ? String(opts.logDetail) : (player.noPlay === true ? 'Sin devolver el crédito' : (player.waiting === true ? 'En la lista de espera' : '')),
      })]);
    }
    const nextTeams = dropPlayer(match?.teams, id);
    const localCount = this.state.players.filter((item) => item.matchId === player?.matchId).length;
    const dropLink = isShortCode(player?.shortCode);
    // v314: la baja y el -1 de playerCount (leído del servidor, nunca bajo 0) van en una sola transacción.
    let countedInDelete = false;
    if (player?.matchId && typeof this.fs?.runTransaction === 'function') {
      const matchRef = doc(this.db, 'matches', player.matchId);
      const removeTx = async (withLink, gid) => {
        let counted = false;
        await this.fs.runTransaction(this.db, async (tx) => {
          counted = false;
          const mSnap = await tx.get(matchRef);
          const pSnap = await tx.get(doc(this.db, 'players', id));
          const live = pSnap.exists() ? pSnap.data() : null;
          // v337: borrar una tarjeta que no existe se niega a quien no es admin (el Autoservicio no la crea).
          const card = await readCardIn(tx, doc, this.db, live?.confirmToken || player.confirmToken);
          tx.delete(doc(this.db, 'players', id));
          if (card) tx.delete(card);
          if (withLink) tx.delete(doc(this.db, 'links', player.shortCode));
          if (this._contactsLive) tx.delete(doc(this.db, 'playerContacts', id));
          if (gid) tx.delete(doc(this.db, GUARD_COLLECTION, gid));
          if (mSnap.exists()) {
            const patch = { ...(live ? spotPatch(mSnap.data(), [[live, null]], realWaitCount(this.state.players, player.matchId)) : {}), updatedAt: Date.now() };
            const dropped = dropPlayer(mSnap.data()?.teams, id);
            if (dropped.changed) patch.teams = dropped.teams;
            tx.update(matchRef, patch);
            counted = true;
          }
        });
        return counted;
      };
      const gid = phoneGuardId(player.matchId, guardKeyFor(player, this._rosterPhoneKey(player.rosterId)));
      const attempt = async (withLink) => {
        try {
          return await removeTx(withLink, gid);
        } catch (error) {
          if (!gid || !permissionDenied(error)) throw error;
          return removeTx(withLink, '');
        }
      };
      try {
        countedInDelete = (await attempt(dropLink)) === true;
        if (dropLink) this._linksLive = true;
      } catch (e) {
        if (!dropLink || e?.code !== 'permission-denied') throw e;
        this._linksLive = false;
        countedInDelete = (await attempt(false)) === true;
      }
      if (player) await this._syncConfirmGroup(id, { ...player, confirmToken: '' }, match, { skipId: id });
      if (!countedInDelete && match) await this._adjustMatchCount(match.id, -1, { dropPlayerId: id, localCount, fallbackTeams: nextTeams });
      if (player && player.waiting !== true) await this.refreshDueAfterExit(player);
      return;
    }
    const commit = async (withLink) => this._deleteWithGuard(async (gid) => {
      const batch = writeBatch(this.db);
      batch.delete(doc(this.db, 'players', id));
      if (player?.confirmToken) batch.delete(doc(this.db, 'confirmations', player.confirmToken));
      if (withLink) batch.delete(doc(this.db, 'links', player.shortCode));
      if (this._contactsLive) batch.delete(doc(this.db, 'playerContacts', id));
      if (gid) batch.delete(doc(this.db, GUARD_COLLECTION, gid));
      await batch.commit();
    }, player);
    try {
      await commit(dropLink);
      if (dropLink) this._linksLive = true;
    } catch (e) {
      if (!dropLink || e?.code !== 'permission-denied') throw e;
      this._linksLive = false;
      await commit(false);
    }
    if (player) await this._syncConfirmGroup(id, { ...player, confirmToken: '' }, match, { skipId: id });
    if (!match) return;
    await this._adjustMatchCount(match.id, occupiesSpot(player) ? -1 : 0, { dropPlayerId: id, localCount, fallbackTeams: nextTeams });
    if (player && player.waiting !== true) await this.refreshDueAfterExit(player);
  }
  /**
   * v315: corrige matches.playerCount si no coincide con los titulares reales.
   * Cuenta en el servidor (dos consultas por matchId: viewers * y viewers propios) y escribe en una
   * transacción que relee el partido, así no pisa un alta o baja que llegó mientras tanto.
   */
  async repairPlayerCount(matchId) {
    if (!matchId || !this.fs || !this.actor?.uid) return { repaired: false, count: null };
    const { doc, getDoc, getDocFromServer, getDocs, getDocsFromServer, collection, query, where, runTransaction, updateDoc } = this.fs;
    const readDoc = typeof getDocFromServer === 'function' ? getDocFromServer : getDoc;
    const readDocs = typeof getDocsFromServer === 'function' ? getDocsFromServer : getDocs;
    const matchRef = doc(this.db, 'matches', matchId);
    const base = collection(this.db, 'players');
    const uid = this.actor.uid;
    // Primero los jugadores y después el partido: si hubo un alta o baja en el medio, el partido ya trae
    // el playerCount nuevo y la transacción lo detecta (no se pisa con un conteo viejo).
    const [star, mine] = await Promise.all([
      readDocs(query(base, where('matchId', '==', matchId), where('viewers', 'array-contains', EVERYONE))),
      readDocs(query(base, where('matchId', '==', matchId), where('viewers', 'array-contains', uid))),
    ]);
    const matchSnap = await readDoc(matchRef);
    if (!matchSnap.exists()) return { repaired: false, count: null };
    const byId = new Map();
    for (const d of [...star.docs, ...mine.docs]) byId.set(d.id, { id: d.id, ...d.data() });
    const players = [...byId.values()];
    const match = { id: matchId, ...matchSnap.data() };
    if (!countRepairPatch(match, players)) return { repaired: false, count: match.playerCount };
    if (typeof runTransaction === 'function') {
      let result = { repaired: false, count: null };
      await runTransaction(this.db, async (tx) => {
        const fresh = await tx.get(matchRef);
        if (!fresh.exists()) return;
        // Si playerCount cambió desde que se contaron los jugadores, hubo un alta o baja: no se pisa.
        if (fresh.data()?.playerCount !== matchSnap.data()?.playerCount || fresh.data()?.waitCount !== matchSnap.data()?.waitCount || fresh.data()?.updatedAt !== matchSnap.data()?.updatedAt) { result = { repaired: false, count: fresh.data()?.playerCount ?? null }; return; }
        const fix = countRepairPatch({ id: matchId, ...fresh.data() }, players);
        if (!fix) { result = { repaired: false, count: fresh.data()?.playerCount ?? null }; return; }
        tx.update(matchRef, { ...fix, updatedAt: Date.now() });
        result = { repaired: true, count: fix.playerCount ?? fresh.data()?.playerCount ?? null };
      });
      return result;
    }
    const fix = countRepairPatch(match, players);
    await updateDoc(matchRef, { ...fix, updatedAt: Date.now() });
    return { repaired: true, count: fix.playerCount ?? match.playerCount };
  }

  /** v310: actualiza playerCount (y opcionalmente teams) de forma atómica con runTransaction. */
  async _adjustMatchCount(matchId, delta, { dropPlayerId = '', localCount = 0, fallbackTeams = null } = {}) {
    if (!matchId || !this.fs) return;
    const { doc, runTransaction, updateDoc } = this.fs;
    const matchRef = doc(this.db, 'matches', matchId);
    if (typeof runTransaction === 'function') {
      await runTransaction(this.db, async (tx) => {
        const snap = await tx.get(matchRef);
        if (!snap.exists()) return;
        const prev = Number(snap.data()?.playerCount) || 0;
        const next = Math.max(0, Math.trunc(prev + Number(delta || 0)));
        const patch = { playerCount: next, updatedAt: Date.now() };
        if (dropPlayerId) {
          const dropped = dropPlayer(snap.data()?.teams, dropPlayerId);
          if (dropped.changed) patch.teams = dropped.teams;
        }
        tx.update(matchRef, patch);
      });
      return;
    }
    const patch = { ...countPatch(this.fs, null, delta, localCount), updatedAt: Date.now() };
    if (fallbackTeams?.changed) patch.teams = fallbackTeams.teams;
    await updateDoc(matchRef, patch);
  }
  /**
   * v310: baja por suspensión con pago a crédito en una sola transacción atómica e idempotente.
   * Si el jugador ya fue borrado o creditHistory/susp_{playerId} ya existe, nunca acredita dos veces.
   */
  async suspendRemoveWithCredit(id, { match = null, creditInput = null, who = '' } = {}) {
    const { doc, runTransaction } = this.fs;
    const cachedPlayer = (this.state.players || []).find((item) => item.id === id) || null;
    const matchId = String(match?.id || cachedPlayer?.matchId || '');
    const matchObj = match || (this.state.matches || []).find((item) => item.id === matchId) || null;
    const playerRef = doc(this.db, 'players', id);
    const matchRef = matchId ? doc(this.db, 'matches', matchId) : null;
    const creditId = creditInput ? creditDocId(creditInput.personKey, creditInput.organizerUid) : '';
    const creditRef = creditId ? doc(this.db, 'credits', creditId) : null;
    const histId = `susp_${String(id).slice(0, 74)}`;
    const histRef = creditRef ? doc(this.db, 'creditHistory', histId) : null;

    let removed = false;
    let credited = 0;
    let livePlayer = cachedPlayer;

    await runTransaction(this.db, async (tx) => {
      const pSnap = await tx.get(playerRef);
      if (!pSnap.exists()) return;
      livePlayer = { id, ...pSnap.data() };
      const mSnap = matchRef ? await tx.get(matchRef) : null;
      const cSnap = creditRef ? await tx.get(creditRef) : null;
      const hSnap = histRef ? await tx.get(histRef) : null;
      const card = await readCardIn(tx, doc, this.db, livePlayer.confirmToken);
      const now = Date.now();

      if (creditRef && histRef && creditInput && !hSnap?.exists()) {
        const serverPaid = paidAmountToCredit(livePlayer);
        const wanted = Number(creditInput.delta) || 0;
        const amount = serverPaid > 0 ? Math.min(wanted, serverPaid) : wanted;
        if (amount > 0) {
          const prev = cSnap?.exists() ? Number(cSnap.data()?.amount) || 0 : 0;
          const next = nextCredit(prev, amount);
          if (!next.ok) throw Object.assign(new Error(next.error), { code: 'invalid-credit' });
          const personKeyValue = String(creditInput.personKey).trim();
          const organizerUid = String(creditInput.organizerUid).trim();
          const organizerName = String(creditInput.organizerName || who || '').trim().replace(/\s+/g, ' ').slice(0, 40);
          const name = String(creditInput.name || livePlayer.name || '').trim().slice(0, 60);
          tx.set(creditRef, {
            personKey: personKeyValue,
            organizerUid,
            organizerName,
            name,
            amount: next.amount,
            updatedAt: now,
            updatedBy: String(who || '').slice(0, 40),
          });
          const entry = creditHistoryEntry({
            ...creditInput,
            personKey: personKeyValue,
            organizerUid,
            organizerName,
            name,
            delta: amount,
            match: matchObj || (mSnap?.exists() ? { id: matchId, ...mSnap.data() } : null),
          }, this._actor());
          if (entry) tx.set(histRef, entry);
          credited = amount;
        }
      }

      tx.delete(playerRef);
      if (card) tx.delete(card);
      if (isShortCode(livePlayer.shortCode) && this._linksLive !== false) tx.delete(doc(this.db, 'links', livePlayer.shortCode));
      if (this._contactsLive) tx.delete(doc(this.db, 'playerContacts', id));
      const gKey = guardKeyFor(livePlayer, this._rosterPhoneKey(livePlayer.rosterId));
      const gid = gKey && livePlayer.matchId ? phoneGuardId(livePlayer.matchId, gKey) : '';
      if (gid) tx.delete(doc(this.db, GUARD_COLLECTION, gid));

      if (mSnap?.exists()) {
        const patch = { ...spotPatch(mSnap.data(), [[livePlayer, null]], realWaitCount(this.state.players, matchId)), updatedAt: now };
        const dropped = dropPlayer(mSnap.data()?.teams, id);
        if (dropped.changed) patch.teams = dropped.teams;
        tx.update(matchRef, patch);
      }
      removed = true;
    });

    if (removed && livePlayer) {
      try {
        const mates = (this.state.players || []).filter((item) => item.matchId === livePlayer.matchId);
        await this._appendLogs([partidoEntry(this._actor(), matchObj, this.state.venues, {
          type: 'baja',
          ...playerLogFields(livePlayer, mates, this._logRoster()),
          detail: livePlayer.waiting === true ? 'En la lista de espera' : '',
        })]);
      } catch { /* la baja atómica ya quedó */ }
      try { await this._syncConfirmGroup(id, { ...livePlayer, confirmToken: '' }, matchObj, { skipId: id }); } catch { /* noop */ }
      if (livePlayer.waiting !== true) {
        try { await this.refreshDueAfterExit(livePlayer); } catch { /* noop */ }
      }
    }
    return { removed, credited };
  }
  _rosterDup(phone, id) {
    const key = phoneKey(canonicalWa(phone));
    if (!key) return null;
    return (this.state.roster || []).find((row) => row.id !== id && phoneIdentity(row) === key) || null;
  }
  async _claimRoster(existing, data) {
    const uid = this.actor?.uid || '';
    const phone = canonicalWa(data?.phone || existing?.phone || this.state.rosterContacts?.[existing.id]?.phone || '');
    if (!uid || !phone) throw duplicatePhoneError(existing);
    const { doc, setDoc, updateDoc, deleteDoc } = this.fs;
    const claimId = `${existing.id}_${uid}`;
    await setDoc(doc(this.db, 'rosterClaims', claimId), { phone, rosterId: existing.id });
    const alreadyHeld = rosterHeldBy(existing, this.actor);
    const next = { updatedAt: Date.now() };
    if (!alreadyHeld) next.holders = withHolder(existing, uid);
    // v249: el nombre y el apodo que escribió quedan como suyos (names.{uid}).
    // name y shortName de la ficha no se tocan: la agenda del otro no cambia.
    // v306: «Invitado 1 (…)» no queda como nombre propio: se toma el nombre real de la ficha.
    const entry = rosterLinkEntry(existing, uid, keptMergeData(existing, data, this.actor).data);
    const name = cleanPersonName(entry.name);
    if (name) next[`names.${uid}`] = { name, shortName: entry.shortName || '' };
    await updateDoc(doc(this.db, 'roster', existing.id), next);
    try {
      const { getDoc } = this.fs;
      const ref = doc(this.db, 'rosterContacts', existing.id);
      const snap = await getDoc(ref);
      const prev = snap.exists() ? (snap.data()?.readers || []) : (this.state.rosterContacts?.[existing.id]?.readers || []);
      if (snap.exists() && !prev.includes(uid)) {
        await updateDoc(ref, { readers: [...prev, uid] });
      }
    } catch (e) {
      if (e?.code !== 'permission-denied') throw e;
    }
    try { await deleteDoc(doc(this.db, 'rosterClaims', claimId)); } catch { /* el reclamo queda solo para quien lo escribió */ }
    return existing.id;
  }
  async _retargetRoster(fromId, intoId, name) {
    if (!fromId || !intoId || fromId === intoId) return;
    const { doc, updateDoc, writeBatch } = this.fs;
    const now = Date.now();
    let clean = cleanPersonName(name || '');
    // v306: si lo que se mandó es un nombre automático de invitado, los anotados pasan al nombre agendado.
    const merge = keptMergeData((this.state.roster || []).find((row) => row.id === intoId), { name: clean }, this.actor);
    if (merge.kept) clean = merge.name;
    for (const player of this.state.players || []) {
      if (player.rosterId !== fromId) continue;
      const patch = { rosterId: intoId, updatedAt: now };
      if (clean) Object.assign(patch, { name: clean }, guestAutoOffPatch(player, clean));
      try { await updateDoc(doc(this.db, 'players', player.id), patch); }
      catch (e) { if (e?.code !== 'permission-denied') throw e; }
    }
    const into = (this.state.roster || []).find((row) => row.id === intoId);
    const key = personKey({ rosterId: intoId, phoneKey: into?.phoneKey || phoneIdentity(into || {}) }, []);
    if (key && key !== `r:${fromId}`) {
      try { await this.moveCredit(`r:${fromId}`, key, clean || into?.name || ''); }
      catch (e) { if (e?.code !== 'permission-denied') throw e; }
    }
    await this._moveOwnNotes(fromId, intoId);
    try {
      const { setDoc } = this.fs;
      await setDoc(doc(this.db, 'rosterRedirects', fromId), { intoId });
    } catch (e) {
      if (e?.code !== 'permission-denied') throw e;
    }
    try {
      const batch = writeBatch(this.db);
      batch.delete(doc(this.db, 'roster', fromId));
      if (this._contactsLive) batch.delete(doc(this.db, 'rosterContacts', fromId));
      await batch.commit();
      this._evictCachedRosterId(fromId);
    } catch (e) {
      if (e?.code !== 'permission-denied') throw e;
    }
  }
  async _moveOwnNotes(fromId, intoId) {
    const mine = this.state.rosterNotes?.[fromId] || [];
    const minePlayer = this.state.rosterPlayerNotes?.[fromId] || '';
    if ((!Array.isArray(mine) || !mine.length) && !minePlayer) return;
    if (!intoId || fromId === intoId) return;
    const kept = this.state.rosterNotes?.[intoId] || [];
    const seen = new Set(kept.map((note) => note.id));
    const notes = [...kept];
    for (const note of mine) {
      if (seen.has(note.id)) continue;
      notes.push(note);
    }
    await this._writeNoteDoc(intoId, {
      notes: notes.slice(0, 20),
      playerNote: keptPlayerNote(this.state.rosterPlayerNotes?.[intoId], minePlayer),
    });
    const uid = this.actor?.uid || '';
    const { doc, deleteDoc } = this.fs;
    try { await deleteDoc(doc(this.db, 'rosterNotes', rosterNoteDocId(fromId, uid))); }
    catch (e) { if (e?.code !== 'permission-denied') throw e; }
    const next = { ...(this.state.rosterNotes || {}) };
    delete next[fromId];
    this.state.rosterNotes = next;
    const nextPlayer = { ...(this.state.rosterPlayerNotes || {}) };
    delete nextPlayer[fromId];
    this.state.rosterPlayerNotes = nextPlayer;
  }
  async _followRosterRedirect(fromId) {
    const rosterIds = new Set((this.state.roster || []).map((person) => person.id));
    if (!fromId || rosterIds.has(fromId) || !this.fs?.getDoc) return '';
    const { doc, getDoc } = this.fs;
    let intoId = fromId;
    const seen = new Set();
    while (intoId && !rosterIds.has(intoId) && !seen.has(intoId)) {
      seen.add(intoId);
      const redirect = await getDoc(doc(this.db, 'rosterRedirects', intoId));
      intoId = redirect.exists() ? String(redirect.data()?.intoId || '') : '';
    }
    return intoId && rosterIds.has(intoId) ? intoId : '';
  }
  async _rehomeNotes() {
    if (!this._rosterReady || !this.actor?.uid || !this.fs) return;
    const rosterIds = new Set((this.state.roster || []).map((person) => person.id));
    for (const fromId of Object.keys(this.state.rosterNotes || {})) {
      if (!fromId || rosterIds.has(fromId)) continue;
      const mark = `rehome:${fromId}`;
      if (this._noteMoves.has(mark)) continue;
      this._noteMoves.add(mark);
      try {
        const intoId = await this._followRosterRedirect(fromId);
        if (!intoId) continue;
        await this._moveOwnNotes(fromId, intoId);
      } catch (e) {
        if (e?.code !== 'permission-denied') console.error(e);
      }
    }
  }
  /** v286: conducta y suspensiones propias de una ficha unida siguen a rosterRedirects. */
  async _rehomeOwnAfterMerge() {
    await this._rehomeNotes();
    if (!this._rosterReady || !this.actor?.uid || !this.fs) return;
    const uid = this.actor.uid;
    const { doc, setDoc, deleteDoc } = this.fs;
    const move = async (rows, col, build) => {
      const rosterIds = new Set((this.state.roster || []).map((person) => person.id));
      for (const row of rows || []) {
        const fromId = row?.rosterId || '';
        if (!fromId || rosterIds.has(fromId) || row.ownerUid !== uid) continue;
        const mark = `rehome-${col}:${fromId}:${row.id || ''}`;
        if (this._noteMoves.has(mark)) continue;
        this._noteMoves.add(mark);
        try {
          const intoId = await this._followRosterRedirect(fromId);
          if (!intoId) continue;
          const next = build(row, intoId);
          if (!next) continue;
          if (next.data) await setDoc(doc(this.db, col, next.id), next.data);
          if (next.deleteId && next.deleteId !== next.id) {
            try { await deleteDoc(doc(this.db, col, next.deleteId)); }
            catch (e) { if (e?.code !== 'permission-denied') throw e; }
          }
        } catch (e) {
          if (e?.code !== 'permission-denied') console.error(e);
        }
      }
    };
    await move(this.state.behavior, 'behavior', (row, intoId) => {
      const who = row.createdByUid || uid;
      if (who !== uid) return null;
      const at = row.createdAt;
      const nextId = `${intoId}_${who}_${at}`;
      const { id: _id, ...rest } = row;
      return { id: nextId, deleteId: row.id, data: { ...rest, rosterId: intoId, createdByUid: who, createdAt: at } };
    });
    await move(this.state.suspensions, 'rosterSuspensions', (row, intoId) => {
      if (row.ownerUid !== uid) return null;
      const exists = (this.state.suspensions || []).some((item) => item.rosterId === intoId && item.ownerUid === uid);
      if (exists) return { id: row.id, deleteId: row.id, data: null };
      const { id: _id, ...rest } = row;
      return { id: `${intoId}_${uid}`, deleteId: row.id, data: { ...rest, rosterId: intoId, ownerUid: uid } };
    });
    await move(this.state.suspensionHistory, 'suspensionHistory', (row, intoId) => {
      if (row.ownerUid !== uid) return null;
      const nextId = `${intoId}_${uid}_${row.at || Date.now()}`;
      if ((this.state.suspensionHistory || []).some((item) => item.id === nextId)) return null;
      const { id: _id, ...rest } = row;
      return { id: nextId, deleteId: '', data: { ...rest, rosterId: intoId, ownerUid: uid } };
    });
  }
  async addRoster(data, who) {
    const phone = canonicalWa(data.phone || '');
    const existing = this._rosterDup(phone, '');
    const existingContact = existing ? this.state.rosterContacts?.[existing.id] : null;
    const action = existing ? rosterPhoneAction(existing, this.actor, existingContact) : 'create';
    if (action === 'duplicate') throw duplicatePhoneError(existing);
    if (action === 'link') return this._claimRoster(existing, { ...data, phone });
    const { collection, addDoc, doc, updateDoc, deleteField } = this.fs; const now = Date.now();
    const uid = this.actor?.uid || '';
    const person = {
      name: cleanPersonName(data.name), phone: '', createdBy: who || '', createdByUid: uid, createdAt: now, updatedAt: now,
      hasPhone: false, phoneKey: phone ? phoneKey(phone) : '', phoneOwnerUid: uid, phoneShared: false,
      ...(uid ? { holders: [uid] } : {}),
      ...(cleanShortName(data.shortName) ? { shortName: cleanShortName(data.shortName) } : {}),
    };
    const ref = await addDoc(collection(this.db, 'roster'), person);
    if (phone) {
      try {
        await this._writeContactDoc('roster', ref.id, phone, person, { visibleToAll: data.phoneShared === true });
        await updateDoc(doc(this.db, 'roster', ref.id), { hasPhone: true, phone: deleteField(), phoneShared: data.phoneShared === true, updatedAt: Date.now() });
        this._contactsLive = true;
      } catch (e) {
        if (e?.code !== 'permission-denied') throw e;
        this._contactsLive = false;
        await updateDoc(doc(this.db, 'roster', ref.id), { phone, hasPhone: true, updatedAt: Date.now() });
      }
    }
    return ref.id;
  }
  async updateRoster(id, data) {
    const cur = this.state.roster.find((r) => r.id === id) || {};
    if (cur.id && !canEditRoster(cur, this.actor)) throw editLockedError();
    const phone = 'phone' in (data || {}) ? (data.phone || '') : (cur.phone || this.state.rosterContacts?.[id]?.phone || '');
    if ('phone' in (data || {}) && canonicalWa(phone)) {
      const dup = this._rosterDup(phone, id);
      if (dup) {
        const dupAction = rosterPhoneAction(dup, this.actor, this.state.rosterContacts?.[dup.id]);
        const kept = dupAction === 'link'
          ? await this._claimRoster(dup, { ...data, phone: canonicalWa(phone) })
          : dup.id;
        // v306: un nombre automático de invitado no cambia el nombre/apodo de la ficha que queda.
        const mergeData = keptMergeData(dup, data, this.actor).data;
        if (kept === dup.id && dupAction !== 'link') {
          const { doc, updateDoc, deleteField } = this.fs;
          const next = { updatedAt: Date.now() };
          const change = {};
          const name = cleanPersonName(mergeData?.name ?? '');
          if (name) change.name = name;
          if ('shortName' in (mergeData || {})) change.shortName = mergeData.shortName;
          if (name || 'shortName' in change) firestoreNameFields(rosterNamePlan(dup, this.actor?.uid || '', change, this.actor), next, deleteField, 'shortName' in change);
          await updateDoc(doc(this.db, 'roster', dup.id), next);
        }
        await this._retargetRoster(id, kept, data?.name);
        return kept;
      }
    }
    const { doc, updateDoc, deleteField, writeBatch } = this.fs;
    const nextName = cleanPersonName(data?.name ?? cur.name);
    if (!nextName) throw Object.assign(new Error('Poné el nombre.'), { code: 'invalid-name' });
    // v249: cur ya viene con el nombre y apodo de este organizador (rosterSeenBy).
    const touchShort = 'shortName' in (data || {});
    const plan = rosterNamePlan(cur, this.actor?.uid || '', touchShort ? { name: nextName, shortName: data.shortName } : { name: nextName }, this.actor);
    const namePatches = mergePlayerPatches(
      nextName !== cleanPersonName(cur.name) ? rosterNamePatches(this.state.players || [], id, nextName, this.actor) : [],
      touchShort ? planShortPatches(this.state.players || [], id, data.shortName, this.actor, plan) : [],
    );
    const next = firestoreNameFields(plan, { updatedAt: Date.now() }, deleteField, touchShort);
    if ('phone' in (data || {})) {
      try {
        const wrote = await this._writeContactDoc('roster', id, phone, cur);
        if (wrote.cleared) {
          next.phone = deleteField();
          next.hasPhone = !!wrote.phoneKey;
          next.phoneKey = wrote.phoneKey || '';
          next.phoneOwnerUid = wrote.ownerUid || cur.phoneOwnerUid || this.actor?.uid || '';
          next.phoneShared = wrote.visibleToAll === true;
          this._contactsLive = true;
        } else if (canonicalWa(phone)) next.phone = canonicalWa(phone);
      } catch (e) {
        if (e?.code !== 'permission-denied') throw e;
        this._contactsLive = false;
        if (canonicalWa(phone)) next.phone = canonicalWa(phone);
      }
    } else if (this._contactsLive) next.phone = deleteField();
    await this._commitRosterName(id, next, namePatches, { doc, updateDoc, writeBatch });
  }
  async _commitRosterName(id, next, namePatches, fs) {
    if (!namePatches?.length) {
      await fs.updateDoc(fs.doc(this.db, 'roster', id), next);
      return;
    }
    const batch = fs.writeBatch(this.db);
    const now = next.updatedAt || Date.now();
    batch.update(fs.doc(this.db, 'roster', id), next);
    for (const item of namePatches) batch.update(fs.doc(this.db, 'players', item.id), { ...item.patch, updatedAt: now });
    await batch.commit();
  }
  // El apodo va solo: la ficha primero y después cada partido por separado,
  // así un jugador sin permiso no frena al resto ni se junta todo en un request.
  async setRosterNick(id, value) {
    const cur = this.state.roster.find((r) => r.id === id);
    if (!cur) throw new Error('Jugador inexistente');
    if (!canEditRosterNick(cur, this.actor)) throw editLockedError();
    const { doc, updateDoc, deleteField } = this.fs;
    const short = cleanShortName(value);
    const now = Date.now();
    const plan = rosterNamePlan(cur, this.actor?.uid || '', { shortName: short }, this.actor);
    await updateDoc(doc(this.db, 'roster', id), firestoreNameFields(plan, { updatedAt: now }, deleteField, true));
    for (const item of planShortPatches(this.state.players || [], id, short, this.actor, plan)) {
      try {
        await updateDoc(doc(this.db, 'players', item.id), { shortName: short || deleteField(), updatedAt: now });
      } catch (e) {
        if (e?.code !== 'permission-denied') throw e;
      }
    }
  }
  /** v298: nivel de juego propio en la ficha de otro organizador (names.{uid}.level). null lo borra. */
  async setRosterLevel(id, value) {
    const cur = this.state.roster.find((r) => r.id === id);
    if (!cur) throw new Error('Jugador inexistente');
    if (!canEditRosterNick(cur, this.actor)) throw editLockedError();
    const { doc, updateDoc, deleteField } = this.fs;
    const level = rosterLevelValue(value);
    const plan = rosterLevelPlan(cur, this.actor?.uid || '', level);
    if (plan.drop && !plan.had) return;
    await updateDoc(doc(this.db, 'roster', id), {
      updatedAt: Date.now(),
      [`names.${plan.uid}`]: plan.drop ? deleteField() : namesEntryRecord(plan.entry),
    });
  }
  async setPlayerShortName(id, value) {
    const cur = this.state.players.find((p) => p.id === id);
    if (cur && !canWritePlayer(cur, this.actor)) throw editLockedError();
    const { doc, updateDoc, deleteField } = this.fs;
    const short = cleanShortName(value);
    const now = Date.now();
    await updateDoc(doc(this.db, 'players', id), { shortName: short || deleteField(), updatedAt: now });
    if (!cur) return;
    for (const item of sameDayPromoGuestNickPatches({ player: cur, shortName: short, players: this.state.players, matches: this.state.matches })) {
      const other = this.state.players.find((row) => row.id === item.id);
      if (other && !canWritePlayer(other, this.actor)) continue;
      try {
        await updateDoc(doc(this.db, 'players', item.id), { shortName: item.shortName || deleteField(), updatedAt: now });
      } catch (e) {
        if (e?.code !== 'permission-denied') throw e;
      }
    }
  }
  async patchRoster(id, patch) {
    const cur = this.state.roster.find((r) => r.id === id);
    if (!cur) throw new Error('Jugador inexistente');
    if (!canEditRoster(cur, this.actor)) throw editLockedError();
    const next = { updatedAt: Date.now() };
    let namePatches = [];
    const nameChange = {};
    if ('name' in patch && cleanPersonName(patch.name)) nameChange.name = cleanPersonName(patch.name);
    if ('shortName' in patch) nameChange.shortName = patch.shortName;
    const plan = rosterNamePlan(cur, this.actor?.uid || '', nameChange, this.actor);
    if (nameChange.name && nameChange.name !== cleanPersonName(cur.name)) namePatches = rosterNamePatches(this.state.players || [], id, nameChange.name, this.actor);
    let clearLevel = false;
    if ('level' in patch) {
      // v319: null o vacío borra el nivel de la ficha (vuelve a «sin especificar»).
      if (patch.level == null || patch.level === '') clearLevel = true;
      else {
        const level = storedLevel(patch.level);
        if (level == null) throw Object.assign(new Error('El nivel va de 1 a 10, con un solo decimal.'), { code: 'invalid-level' });
        next.level = level;
      }
    }
    if ('positions' in patch) next.positions = patch.positions || [];
    if ('notes' in patch) await this._writeRosterNotes(id, patch.notes);
    if ('shortName' in patch) namePatches = mergePlayerPatches(namePatches, planShortPatches(this.state.players || [], id, patch.shortName, this.actor, plan));
    if ('phone' in patch && canonicalWa(patch.phone)) {
      const dup = this._rosterDup(patch.phone, id);
      if (dup) {
        const kept = rosterPhoneAction(dup, this.actor, this.state.rosterContacts?.[dup.id]) === 'link'
          ? await this._claimRoster(dup, { ...patch, phone: canonicalWa(patch.phone) })
          : dup.id;
        await this._retargetRoster(id, kept, patch.name);
        return kept;
      }
    }
    const { doc, updateDoc, deleteField, writeBatch } = this.fs;
    if (clearLevel) next.level = deleteField();
    if ('name' in nameChange || 'shortName' in nameChange) firestoreNameFields(plan, next, deleteField, 'shortName' in patch);
    if ('phone' in patch) {
      try {
        const wrote = await this._writeContactDoc('roster', id, patch.phone, cur);
        if (wrote.cleared) {
          next.phone = deleteField();
          next.hasPhone = !!wrote.phoneKey;
          next.phoneKey = wrote.phoneKey || '';
          next.phoneOwnerUid = wrote.ownerUid || cur.phoneOwnerUid || this.actor?.uid || '';
          next.phoneShared = wrote.visibleToAll === true;
          this._contactsLive = true;
        } else if (canonicalWa(patch.phone)) next.phone = canonicalWa(patch.phone);
      } catch (e) {
        if (e?.code !== 'permission-denied') throw e;
        this._contactsLive = false;
        if (canonicalWa(patch.phone)) next.phone = canonicalWa(patch.phone);
      }
    } else if (String(cur.phone || '').trim()) {
      try {
        const owner = this._ownerUidFor(cur, 'roster');
        const wrote = await this._writeContactDoc('roster', id, cur.phone, cur, { migrating: true, ownerUid: owner });
        if (wrote.cleared) {
          next.phone = deleteField();
          next.hasPhone = true;
          next.phoneKey = wrote.phoneKey;
          next.phoneOwnerUid = wrote.ownerUid;
          next.phoneShared = false;
          this._contactsLive = true;
        }
      } catch (e) {
        if (e?.code !== 'permission-denied') throw e;
        this._contactsLive = false;
      }
    } else if (this._contactsLive) next.phone = deleteField();
    await this._commitRosterName(id, next, namePatches, { doc, updateDoc, writeBatch });
  }
  _ownSuspensionRef(id) {
    const cur = (this.state.roster || []).find((row) => row.id === id);
    if (!cur) throw new Error('Jugador inexistente');
    if (!rosterHeldBy(cur, this.actor)) throw editLockedError();
    const uid = String(this.actor?.uid || '').trim();
    const docId = suspensionDocId(id, uid);
    if (!docId) throw editLockedError();
    return { uid, docId };
  }
  async setSuspended(id, value, liftNote) {
    if (value === true) return;
    const { uid, docId } = this._ownSuspensionRef(id);
    const current = (this.state.suspensions || []).find((row) => row.id === docId);
    if (!current || current.suspended !== true) return;
    const event = liftedSuspensionEvent(current, todayISO(), liftNote);
    if (!event?.liftNote) throw Object.assign(new Error('Poné el motivo.'), { code: 'invalid-note' });
    const { doc, writeBatch } = this.fs;
    const batch = writeBatch(this.db);
    batch.update(doc(this.db, 'rosterSuspensions', docId), { suspended: false });
    let at = Date.now();
    while ((this.state.suspensionHistory || []).some((row) => row.id === `${id}_${uid}_${at}`)) at += 1;
    batch.set(doc(this.db, 'suspensionHistory', `${id}_${uid}_${at}`), {
      ownerUid: uid, rosterId: id, date: event.date, note: event.note, lifted: event.lifted, liftNote: event.liftNote, at,
    });
    await batch.commit();
    // v245: sin la marca, la página del jugador vuelve a mostrarle tus partidos.
    // Aparte del lote: si la regla todavía no está publicada, levantar igual funciona.
    await this._setSuspendFlag(id, uid, false);
  }
  async setSuspension(id, { note, date } = {}) {
    const { uid, docId } = this._ownSuspensionRef(id);
    const text = cleanSuspensionNote(note);
    const day = String(date || '').trim();
    if (!text) throw Object.assign(new Error('Poné el motivo.'), { code: 'invalid-note' });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw Object.assign(new Error('Poné la fecha.'), { code: 'invalid-date' });
    const current = (this.state.suspensions || []).find((row) => row.id === docId);
    const { doc, setDoc } = this.fs;
    await setDoc(doc(this.db, 'rosterSuspensions', docId), {
      ownerUid: uid,
      rosterId: id,
      suspended: true,
      suspensionNote: text,
      suspensionDate: day,
      history: cleanSuspensionHistory(current?.history).slice(0, 10),
    });
    // v245: la marca que mira la página del jugador (sin motivo ni fecha).
    if (await this._setSuspendFlag(id, uid, true)) this._flagsSynced?.add(suspendFlagId(id, uid));
  }
  /** v245: escribe o borra la marca. No corta la suspensión si falla (regla sin publicar). */
  async _setSuspendFlag(rosterId, uid, on) {
    const flagId = suspendFlagId(rosterId, uid);
    if (!flagId) return false;
    const { doc, setDoc, deleteDoc } = this.fs;
    try {
      if (on) await setDoc(doc(this.db, 'suspendFlags', flagId), { ownerUid: uid, rosterId, at: Date.now() });
      else await deleteDoc(doc(this.db, 'suspendFlags', flagId));
      return true;
    } catch (error) {
      console.error(error?.code || 'sin-codigo', error);
      return false;
    }
  }
  /**
   * v245: las suspensiones de antes no tienen marca. Una vez por sesión, las
   * activas propias la escriben (una escritura por suspensión, sin lecturas).
   */
  async syncSuspendFlags() {
    const uid = String(this.actor?.uid || '').trim();
    if (!uid || this._guest || !this.fs?.setDoc) return 0;
    const key = `f7c-suspend-flags:${uid}`;
    if (!this._flagsSynced) {
      let saved = [];
      try { saved = JSON.parse(globalThis.localStorage?.getItem(key) || '[]'); } catch { saved = []; }
      this._flagsSynced = new Set(Array.isArray(saved) ? saved : []);
    }
    const { doc, setDoc } = this.fs;
    let wrote = 0;
    for (const row of this.state.suspensions || []) {
      if (row?.ownerUid !== uid || row.suspended !== true || !row.rosterId) continue;
      const flagId = suspendFlagId(row.rosterId, uid);
      if (!flagId || this._flagsSynced.has(flagId)) continue;
      this._flagsSynced.add(flagId);
      // v304: se anota ANTES de mandarla. Firestore confirma recién cuando el servidor responde; si la app se
      // cierra antes (o la escritura queda pendiente/rechazada), antes se volvía a escribir en cada apertura.
      wrote += 1;
      try {
        globalThis.localStorage?.setItem(key, JSON.stringify([...this._flagsSynced]));
      } catch { /* sin guardar */ }
      try {
        await setDoc(doc(this.db, 'suspendFlags', flagId), { ownerUid: uid, rosterId: row.rosterId, at: Date.now() });
      } catch (error) {
        // Solo un fallo pasajero (sin conexión, etc.) se vuelve a intentar; un rechazo de la regla no.
        if (error?.code !== 'permission-denied') {
          this._flagsSynced.delete(flagId);
          try { globalThis.localStorage?.setItem(key, JSON.stringify([...this._flagsSynced])); } catch { /* sin guardar */ }
        }
        console.error(error?.code || 'sin-codigo', error);
      }
    }
    if (wrote) {
      // v304: se guardan todas (antes solo las últimas 200: con más, las primeras se reescribían en cada apertura).
      try { globalThis.localStorage?.setItem(key, JSON.stringify([...this._flagsSynced])); } catch { /* sin guardar: la próxima sesión vuelve a escribir */ }
    }
    return wrote;
  }
  /** v245: organizadores que suspendieron a la ficha del link (los que ya se consultaron). */
  guestBlockedUids() {
    if (!this._guest || this.actor?.uid) return [];
    return [...(this._guestBlocks || new Map()).entries()].filter(([, on]) => on === 'blocked').map(([uid]) => uid);
  }
  /** v247: estado de la marca de un organizador: pending | clear | blocked | error (o '' si no se pidió). */
  _guestBlockOf(uid) {
    return (this._guestBlocks || new Map()).get(String(uid || '').trim()) || '';
  }
  /**
   * v245/v247: pregunta una vez por organizador si hay marca de suspensión.
   * Si ya hay una consulta en curso para ese organizador, la espera.
   * Un error se reintenta una vez; si sigue fallando queda «error», no «sin marca».
   * Devuelve true si algún organizador quedó suspendido o con error.
   */
  async _checkGuestBlocks(uids) {
    const id = String(this._guestRosterId || '').trim();
    this._guestBlocks ||= new Map();
    this._guestBlockWaits ||= new Map();
    if (!id || !this.fs?.getDoc) {
      // Sin forma de preguntar: «error» (no se muestra), así nadie vuelve a pedirlo en bucle.
      for (const uid of uids || []) if (String(uid || '').trim()) this._guestBlocks.set(String(uid).trim(), 'error');
      return true;
    }
    const { doc, getDoc } = this.fs;
    const wanted = [...new Set((uids || []).map((uid) => String(uid || '').trim()).filter(Boolean))];
    const ask = async (uid) => {
      const delay = (globalThis.__F7C_TEST && Number(globalThis.__F7C_FLAG_DELAY_MS)) || 0;
      const flagId = suspendFlagId(id, uid);
      for (let attempt = 0; attempt < 2; attempt += 1) {
        try {
          if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
          if (globalThis.__F7C_TEST && globalThis.__F7C_FLAG_FAIL) throw Object.assign(new Error('prueba'), { code: 'unavailable' });
          const snap = await getDoc(doc(this.db, 'suspendFlags', flagId));
          if (snap.exists()) return 'blocked';
          // Sin conexión, «no hay marca» puede ser viejo: no alcanza para mostrar la lista.
          if (snap.metadata?.fromCache !== true) return 'clear';
        } catch (error) {
          console.error(error?.code || 'sin-codigo', error);
          if (attempt === 0) await new Promise((resolve) => setTimeout(resolve, 600));
        }
      }
      // v263: si el Listen/getDoc no llega, la lectura REST decide si hay marca.
      try {
        const result = await this._getGuestRestDocument(['suspendFlags', flagId]);
        if (result.status === 'ready') return 'blocked';
        if (result.status === 'missing') return 'clear';
      } catch { /* queda error */ }
      return 'error';
    };
    const waits = wanted.map((uid) => {
      const known = this._guestBlocks.get(uid);
      if (known && known !== 'pending') return Promise.resolve(known);
      if (this._guestBlockWaits.has(uid)) return this._guestBlockWaits.get(uid);
      this._guestBlocks.set(uid, 'pending');
      const job = ask(uid).then((state) => {
        if (this._guestRosterId === id) this._guestBlocks.set(uid, state);
        this._guestBlockWaits.delete(uid);
        return state;
      });
      this._guestBlockWaits.set(uid, job);
      return job;
    });
    const states = await Promise.all(waits);
    return states.some((state) => state === 'blocked' || state === 'error');
  }
  async addBehavior(id, input) {
    return withBehaviorFlight(this, behaviorFlightKey(id, input), () => this._addBehavior(id, input));
  }
  async _addBehavior(id, input) {
    const cur = (this.state.roster || []).find((row) => row.id === id);
    if (!cur) throw new Error('Jugador inexistente');
    if (!rosterHeldBy(cur, this.actor)) throw editLockedError();
    const parsed = cleanBehaviorEntry(input, this._actor());
    if (!parsed.ok) throw Object.assign(new Error(parsed.error), { code: parsed.code || 'invalid-behavior' });
    let at = parsed.entry.createdAt;
    const uid = this.actor?.uid || '';
    let docId = `${id}_${uid}_${at}`;
    while ((this.state.behavior || []).some((row) => row.id === docId)) {
      at += 1;
      docId = `${id}_${uid}_${at}`;
    }
    const entry = { ...parsed.entry, rosterId: id, createdAt: at };
    const { doc, setDoc } = this.fs;
    await setDoc(doc(this.db, 'behavior', docId), entry);
    await this._appendLogs([behaviorLog(this._actor(), cur, { ...entry, matchLabel: input?.matchLabel })]);
    return docId;
  }

  // ── v317: avisos de sanción al titular de la ficha ──
  _listenSanctionPings() {
    if (!this.fs) return;
    const uid = this.actor?.uid || '';
    if (!uid) return;
    const { collection, query, where, onSnapshot } = this.fs;
    const un = onSnapshot(query(collection(this.db, 'sanctionPings'), where('targetUid', '==', uid)), (snap) => {
      this.state.sanctionPings = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      this._emit();
    }, () => {
      // Sin reglas publicadas todavía: no se muestran avisos y la app sigue igual.
      this.state.sanctionPings = [];
      this._emit();
    });
    this._swap('sanction-pings', un);
  }
  async addSanctionPings(list) {
    if (!this.fs || !(list || []).length) return;
    const { doc, setDoc } = this.fs;
    for (const item of list) {
      if (!item?.id || !item?.data) continue;
      await setDoc(doc(this.db, 'sanctionPings', item.id), item.data);
    }
  }
  async deleteSanctionPing(id) {
    if (!this.fs || !id) return;
    const { doc, deleteDoc } = this.fs;
    await deleteDoc(doc(this.db, 'sanctionPings', id));
  }
  async deleteBehavior(docId) {
    const row = (this.state.behavior || []).find((item) => item.id === docId);
    if (!row) return;
    const uid = this.actor?.uid || '';
    if (this.actor?.role !== 'admin' && row.createdByUid !== uid) {
      throw Object.assign(new Error('No podés borrar esta entrada.'), { code: 'permission-denied' });
    }
    const person = (this.state.roster || []).find((item) => item.id === row.rosterId);
    const { doc, deleteDoc } = this.fs;
    await deleteDoc(doc(this.db, 'behavior', docId));
    await this._appendLogs([behaviorDeleteLog(this._actor(), person || { name: '' }, row)]);
  }
  _listenRosterFriends() {
    const uid = this.actor?.uid || '';
    if (!this.fs || !uid || this._guest) return;
    const { doc, onSnapshot } = this.fs;
    const un = onSnapshot(doc(this.db, 'rosterFriends', uid), (snap) => {
      this.state.rosterFriends = snap.exists() ? normalizeFriendLists(snap.data()?.lists || {}) : {};
      this.state.rosterFriendsReady = true;
      this._emit();
    }, () => {
      this.state.rosterFriends = {};
      this.state.rosterFriendsReady = true;
      this._emit();
    });
    this._swap('roster-friends', un);
  }
  async _saveRosterFriends(next) {
    const uid = this.actor?.uid || '';
    if (!uid) throw Object.assign(new Error('No hay sesión'), { code: 'permission-denied' });
    const { doc, setDoc } = this.fs;
    const lists = normalizeFriendLists(next);
    await setDoc(doc(this.db, 'rosterFriends', uid), { ownerUid: uid, lists, updatedAt: Date.now() });
    this.state.rosterFriends = lists;
    this.state.rosterFriendsReady = true;
    this._emit();
    void this.syncGuestBooks();
    return lists;
  }
  async addFriends(rosterId, friendIds) {
    return this._saveRosterFriends(addFriendsMap(this.state.rosterFriends || {}, rosterId, friendIds));
  }
  async removeFriend(rosterId, friendId) {
    return this._saveRosterFriends(removeFriendMap(this.state.rosterFriends || {}, rosterId, friendId));
  }
  async deleteRoster(id) {
    const cur = (this.state.roster || []).find((row) => row.id === id);
    const uid = this.actor?.uid || '';
    const holders = cur ? rosterHolderIds(cur) : [];
    if (cur) {
      const phone = cur.phone || this.state.rosterContacts?.[id]?.phone || '';
      assertRosterDeletable(this, { ...cur, phone }, this.state.players || [], this.state.matches || [], this.state.credits || [], this.state.prices || null, this.state.compensations || []);
    }
    if (cur && uid && holders.length > 1 && holders.includes(uid)) {
      const { doc, updateDoc, deleteField } = this.fs;
      const leave = { holders: holders.filter((item) => item !== uid), updatedAt: Date.now() };
      // v249: su nombre propio se va con él.
      if (cur.names && typeof cur.names === 'object' && cur.names[uid]) leave[`names.${uid}`] = deleteField();
      await updateDoc(doc(this.db, 'roster', id), leave);
      const contact = this.state.rosterContacts?.[id];
      if (contact?.readers?.includes(uid)) {
        try { await updateDoc(doc(this.db, 'rosterContacts', id), { readers: contact.readers.filter((item) => item !== uid) }); }
        catch (e) { if (e?.code !== 'permission-denied') throw e; }
      }
      const nextFriends = removeRosterFromFriends(this.state.rosterFriends || {}, id);
      if (JSON.stringify(nextFriends) !== JSON.stringify(this.state.rosterFriends || {})) {
        await this._saveRosterFriends(nextFriends).catch(() => {});
      }
      return;
    }
    const { doc, writeBatch } = this.fs;
    const batch = writeBatch(this.db);
    batch.delete(doc(this.db, 'roster', id));
    batch.set(doc(this.db, 'rosterDeletes', id), { deletedAt: Date.now() });
    if (this._contactsLive) batch.delete(doc(this.db, 'rosterContacts', id));
    const prevFriends = this.state.rosterFriends || {};
    const nextFriends = removeRosterFromFriends(prevFriends, id);
    if (uid && JSON.stringify(nextFriends) !== JSON.stringify(prevFriends)) {
      batch.set(doc(this.db, 'rosterFriends', uid), { ownerUid: uid, lists: nextFriends, updatedAt: Date.now() });
    }
    await batch.commit();
    if (uid && JSON.stringify(nextFriends) !== JSON.stringify(prevFriends)) {
      this.state.rosterFriends = nextFriends;
      void this.syncGuestBooks();
    }
    this._evictCachedRosterId(id);
  }

  async _playersByRosterIds(ids) {
    const wanted = new Set((ids || []).map((id) => String(id || '').trim()).filter(Boolean));
    const found = new Map();
    const add = (row) => {
      if (row?.id && wanted.has(String(row.rosterId || ''))) found.set(row.id, row);
    };
    for (const row of this.state.players || []) add(row);
    for (const row of this.state.statsPlayers || []) add(row);
    if (!this.fs?.getDocs || !wanted.size) return [...found.values()];
    const { collection, query, where, getDocs } = this.fs;
    const uid = this.actor?.uid || '';
    const base = collection(this.db, 'players');
    for (const rid of wanted) {
      const snaps = [];
      snaps.push(getDocs(query(base, where('rosterId', '==', rid), where('viewers', 'array-contains', EVERYONE))));
      if (uid) snaps.push(getDocs(query(base, where('rosterId', '==', rid), where('viewers', 'array-contains', uid))));
      for (const snap of await Promise.all(snaps)) {
        for (const row of this._docRows(snap)) if (row?.id) found.set(row.id, row);
      }
    }
    return [...found.values()];
  }
  async mergeRoster(keepId, dropId, { name, phone, paymentChoices } = {}) {
    const keepRow = (this.state.roster || []).find((row) => row.id === keepId);
    const dropRow = (this.state.roster || []).find((row) => row.id === dropId);
    const keepPhone = keepRow?.phone || this.state.rosterContacts?.[keepId]?.phone || '';
    const dropPhone = dropRow?.phone || this.state.rosterContacts?.[dropId]?.phone || '';
    const keep = keepRow ? { ...keepRow, phone: keepPhone } : null;
    const drop = dropRow ? { ...dropRow, phone: dropPhone } : null;
    const players = await this._playersByRosterIds([keepId, dropId]);
    // Invitados del duplicado en esos partidos (para retarget invitedBy).
    const matchIds = new Set(players.map((row) => row.matchId).filter(Boolean));
    const mates = (this.state.players || []).filter((row) => matchIds.has(row.matchId));
    const allPlayers = [...new Map([...mates, ...players].map((row) => [row.id, row])).values()];
    const matches = this.state.matches || [];
    const credits = this.state.credits || [];
    const keepLocked = !!this.state.rosterLocks?.[keepId];
    const dropLocked = !!this.state.rosterLocks?.[dropId];
    const overlaps = overlapMatches(keepId, dropId, allPlayers, matches);
    const plan = mergeRosterPlan({
      keep, drop, name, phone, actor: this.actor, players: allPlayers, matches, credits, overlaps, keepLocked, dropLocked, paymentChoices,
      keepContact: this.state.rosterContacts?.[keepId], dropContact: this.state.rosterContacts?.[dropId],
    });
    if (!plan.ok) throw Object.assign(new Error(plan.message), { code: plan.code, matches: plan.matches });
    const { doc, writeBatch, deleteField, getDocs, collection, query, where } = this.fs;
    const now = Date.now();
    const uid = this.actor?.uid || '';
    // Créditos que no estén en memoria: se piden antes del lote.
    const keys = new Set();
    for (const row of credits) keys.add(String(row?.personKey || ''));
    if (drop) keys.add(`r:${dropId}`);
    if (keep) keys.add(`r:${keepId}`);
    if (this.fs.getDocs) {
      // v309: sin listar créditos ajenos (propios por consulta, otros por id).
      const found = new Map((credits || []).map((row) => [row.id, row]));
      for (const [id, row] of await this._creditsForPersonKeys([...keys])) found.set(id, row);
      const again = mergeRosterPlan({
        keep, drop, name, phone, actor: this.actor, players: allPlayers, matches, credits: [...found.values()], overlaps, keepLocked, dropLocked, paymentChoices,
        keepContact: this.state.rosterContacts?.[keepId], dropContact: this.state.rosterContacts?.[dropId],
      });
      if (!again.ok) throw Object.assign(new Error(again.message), { code: again.code, matches: again.matches });
      plan.creditMoves = again.creditMoves;
      plan.destKey = again.destKey;
    }
    const batch = writeBatch(this.db);
    const next = { updatedAt: now };
    const change = {};
    if (plan.name) change.name = plan.name;
    if (plan.holders?.length) next.holders = plan.holders;
    if (plan.names) next.names = { ...plan.names };
    if (plan.mergeFrom) next.mergeFrom = plan.mergeFrom;
    const keepForName = { ...keep, holders: plan.holders || keep.holders, names: next.names || keep.names };
    if (plan.name) firestoreNameFields(rosterNamePlan(keepForName, uid, change, this.actor), next, deleteField, false);
    const canon = plan.phone || '';
    const phones = plan.phonePlan || {};
    if (!phones.leaveKeepContact) {
      if (canon) {
        next.hasPhone = true;
        next.phoneKey = phoneKey(canon);
        next.phone = deleteField();
      } else {
        next.hasPhone = false;
        next.phoneKey = '';
      }
    }
    batch.update(doc(this.db, 'roster', keepId), next);
    const existingContact = this.state.rosterContacts?.[keepId];
    const dropContact = this.state.rosterContacts?.[dropId];
    const contactAfter = { canon, existingContact, dropContact, phones };
    for (const { id, patch } of plan.playerPatches) {
      const body = { ...patch, updatedAt: now };
      if (body.name && !body.rosterId) body.rosterId = keepId;
      batch.update(doc(this.db, 'players', id), body);
    }
    for (const { id, invitedBy, invitedByName } of plan.invitedByMoves) {
      batch.update(doc(this.db, 'players', id), { invitedBy, invitedByName, updatedAt: now });
    }
    for (const row of plan.playerDeletes) {
      batch.delete(doc(this.db, 'players', row.id));
      if (row.confirmToken && (this.actor?.role === 'admin' || typeof this.fs.getDoc !== 'function' || String(row.confirmToken).length < 16 || await this._sgRead('confirmations', row.confirmToken))) batch.delete(doc(this.db, 'confirmations', row.confirmToken));
      if (row.shortCode) batch.delete(doc(this.db, 'links', row.shortCode));
      if (this._contactsLive) batch.delete(doc(this.db, 'playerContacts', row.id));
      const player = allPlayers.find((item) => item.id === row.id);
      const gKey = player ? guardKeyFor(player, this._rosterPhoneKey(dropId)) : '';
      const gid = player ? phoneGuardId(player.matchId, gKey) : '';
      if (gid) batch.delete(doc(this.db, GUARD_COLLECTION, gid));
    }
    const grouped = new Map();
    for (const move of plan.creditMoves) {
      const prev = grouped.get(move.toId) || { ...move, amount: 0 };
      prev.amount += Number(move.amount) || 0;
      grouped.set(move.toId, prev);
      if (move.fromId && move.fromId !== move.toId) batch.delete(doc(this.db, 'credits', move.fromId));
    }
    for (const [id, move] of grouped) {
      const already = (this.state.credits || []).find((row) => row.id === id);
      const prev = already && !plan.creditMoves.some((m) => m.fromId === id) ? Number(already.amount) || 0 : 0;
      const nextCreditRow = nextCredit(prev, move.amount);
      if (!nextCreditRow.ok) throw Object.assign(new Error(nextCreditRow.error), { code: 'invalid-credit' });
      if (nextCreditRow.amount <= 0) batch.delete(doc(this.db, 'credits', id));
      else {
        batch.set(doc(this.db, 'credits', id), {
          personKey: move.toKey,
          organizerUid: move.organizerUid,
          organizerName: String(move.organizerName || '').slice(0, 40),
          name: String(move.name || '').trim().slice(0, 60),
          amount: nextCreditRow.amount,
          updatedAt: now,
          updatedBy: String(move.updatedBy || '').slice(0, 40),
        });
      }
    }
    // v310: registrar en creditHistory el saldo transferido desde la ficha unida dentro del mismo lote atómico.
    for (const move of plan.creditMoves) {
      if (move.fromDrop !== true || !(Number(move.amount) > 0)) continue;
      const entry = creditHistoryEntry({
        personKey: move.toKey,
        rosterId: keepId,
        organizerUid: move.organizerUid,
        organizerName: move.organizerName || '',
        name: plan.name || move.name || keep?.name || '',
        delta: Number(move.amount),
        reason: drop?.name ? `Saldo transferido por unión de ficha (${drop.name})` : 'Saldo transferido por unión de ficha',
      }, this._actor());
      if (entry) batch.set(doc(this.db, 'creditHistory', rid()), entry);
    }
    const mine = this.state.rosterNotes?.[dropId] || [];
    const minePlayer = this.state.rosterPlayerNotes?.[dropId] || '';
    if ((Array.isArray(mine) && mine.length) || minePlayer) {
      const kept = this.state.rosterNotes?.[keepId] || [];
      const seen = new Set(kept.map((note) => note.id));
      const notes = [...kept];
      for (const note of mine) {
        if (seen.has(note.id)) continue;
        notes.push(note);
      }
      batch.set(doc(this.db, 'rosterNotes', rosterNoteDocId(keepId, uid)), rosterNoteDoc(uid, keepId, notes, keptPlayerNote(this.state.rosterPlayerNotes?.[keepId], minePlayer)));
      batch.delete(doc(this.db, 'rosterNotes', rosterNoteDocId(dropId, uid)));
    }
    for (const row of this.state.behavior || []) {
      if (row?.rosterId !== dropId) continue;
      const at = row.createdAt;
      const who = row.createdByUid || uid;
      if (who !== uid) continue;
      const nextId = `${keepId}_${who}_${at}`;
      const { id: _id, ...rest } = row;
      batch.set(doc(this.db, 'behavior', nextId), { ...rest, rosterId: keepId, createdByUid: who, createdAt: at });
      if (row.id) batch.delete(doc(this.db, 'behavior', row.id));
    }
    for (const row of this.state.suspensions || []) {
      if (row?.rosterId !== dropId) continue;
      const who = row.ownerUid || uid;
      if (who !== uid) continue;
      const nextId = suspensionDocId(keepId, who);
      if (!nextId) continue;
      const exists = (this.state.suspensions || []).some((item) => item.rosterId === keepId && item.ownerUid === who);
      if (!exists) {
        const { id: _sid, ...rest } = row;
        batch.set(doc(this.db, 'rosterSuspensions', nextId), { ...rest, rosterId: keepId, ownerUid: who });
      }
      if (row.id) batch.delete(doc(this.db, 'rosterSuspensions', row.id));
    }
    for (const row of this.state.suspensionHistory || []) {
      if (row?.rosterId !== dropId) continue;
      const who = row.ownerUid || uid;
      if (who !== uid) continue;
      const at = row.at;
      const nextId = `${keepId}_${who}_${at}`;
      const { id: _hid, ...rest } = row;
      batch.set(doc(this.db, 'suspensionHistory', nextId), { ...rest, rosterId: keepId, ownerUid: who, at });
    }
    const dropFlag = (this.state.suspendFlags || []).find?.((row) => row.rosterId === dropId && row.ownerUid === uid);
    // suspendFlags may only exist remotely; try deterministic id.
    batch.delete(doc(this.db, 'suspendFlags', `${dropId}_${uid}`));
    const keepSuspended = (this.state.suspensions || []).some((row) => row.rosterId === keepId && row.ownerUid === uid && row.suspended === true)
      || (this.state.suspensions || []).some((row) => row.rosterId === dropId && row.ownerUid === uid && row.suspended === true);
    if (keepSuspended) {
      batch.set(doc(this.db, 'suspendFlags', `${keepId}_${uid}`), { ownerUid: uid, rosterId: keepId, at: now });
    }
    batch.set(doc(this.db, 'rosterRedirects', dropId), { intoId: keepId });
    if (plan.moveLock) {
      const key = this.state.rosterLocks?.[dropId];
      const lock = typeof key === 'string' ? { key, at: now, by: uid, byName: String(this.actor?.name || '').slice(0, 60) } : (key && key.key ? { ...key } : null);
      if (lock?.key) {
        batch.set(doc(this.db, 'rosterLocks', keepId), lock);
        batch.set(doc(this.db, 'rosterLinks', keepId), { locked: true, at: now });
        const person = { ...keep, name: plan.name || keep.name, id: keepId };
        batch.set(doc(this.db, 'rosterLinks', keepId, 'k', lock.key), rosterMirror(person));
        batch.delete(doc(this.db, 'rosterLocks', dropId));
      }
    }
    batch.delete(doc(this.db, 'roster', dropId));
    // v314: el -1 de playerCount de cada fila repetida que se borra va en el mismo lote de la unión.
    // Solo si el contador guardado alcanza (si no, queda como antes y se ajusta después sin bajar de 0).
    const countedInMerge = new Set();
    const mergeIncrement = this.fs?.increment;
    const mergeRow = (pid) => allPlayers.find((item) => item.id === pid) || null;
    const mergeChanges = (mid) => plan.teamReplaces.filter((t) => t.matchId === mid).flatMap((t) => {
      const gone = mergeRow(t.fromPlayerId);
      const kept = mergeRow(t.toPlayerId);
      const kp = plan.playerPatches.find((x) => x.id === t.toPlayerId)?.patch || {};
      return [...(gone ? [[gone, null]] : []), ...(kept ? [[kept, { ...kept, ...kp }]] : [])];
    });
    if (typeof mergeIncrement === 'function') {
      const perMatch = new Map();
      for (const { matchId } of plan.teamReplaces) perMatch.set(matchId, (perMatch.get(matchId) || 0) + 1);
      for (const [matchId] of perMatch) {
        const stored = (this.state.matches || []).find((item) => item.id === matchId);
        const count = stored?.playerCount;
        if (!stored || !Number.isInteger(count)) continue;
        const ch = mergeChanges(matchId);
        const n = -ch.reduce((s, [a, b]) => s + (occupiesSpot(b) ? 1 : 0) - (occupiesSpot(a) ? 1 : 0), 0);
        const w = ch.reduce((s, [a, b]) => s + (isWaitingRow(b) ? 1 : 0) - (isWaitingRow(a) ? 1 : 0), 0);
        if (count < n) continue;
        const patch = { updatedAt: now };
        if (n) patch.playerCount = mergeIncrement(-n);
        if (w && Number.isInteger(stored.waitCount) && stored.waitCount + w >= 0) patch.waitCount = mergeIncrement(w);
        for (const { matchId: mid, fromPlayerId } of plan.teamReplaces) {
          if (mid !== matchId) continue;
          const dropped = dropPlayer(patch.teams || stored.teams, fromPlayerId);
          if (dropped.changed) patch.teams = dropped.teams;
        }
        batch.update(doc(this.db, 'matches', matchId), patch);
        countedInMerge.add(matchId);
      }
    }
    const prevFriends = this.state.rosterFriends || {};
    const nextFriends = mergeFriendLists(prevFriends, keepId, dropId);
    if (uid && JSON.stringify(nextFriends) !== JSON.stringify(prevFriends)) {
      batch.set(doc(this.db, 'rosterFriends', uid), { ownerUid: uid, lists: nextFriends, updatedAt: now });
    }
    await batch.commit();
    if (uid && JSON.stringify(nextFriends) !== JSON.stringify(prevFriends)) {
      this.state.rosterFriends = nextFriends;
      void this.syncGuestBooks();
    }
    this._evictCachedRosterId(dropId);
    for (const { matchId, fromPlayerId } of plan.teamReplaces) {
      if (countedInMerge.has(matchId)) continue;
      const localCount = (this.state.players || []).filter((item) => item.matchId === matchId).length;
      const gone = mergeRow(fromPlayerId);
      await this._adjustMatchCount(matchId, !gone || occupiesSpot(gone) ? -1 : 0, { dropPlayerId: fromPlayerId, localCount });
    }
    // El teléfono se escribe después: el lote de la ficha ya va al tope de
    // expresiones de las reglas. Si el otro organizador ya veía un número
    // distinto, se deja su contacto (a veces en el id del duplicado).
    if (this._contactsLive || contactAfter.canon) {
      const { setDoc, deleteDoc } = this.fs;
      const keepRef = doc(this.db, 'rosterContacts', keepId);
      const dropRef = doc(this.db, 'rosterContacts', dropId);
      const { canon, existingContact: existing, dropContact, phones } = contactAfter;
      try {
        if (phones.writeKeepChosen && canon) {
          if (!existing || !existing.ownerUid || existing.ownerUid === uid) {
            await setDoc(keepRef, {
              phone: canon,
              ownerUid: existing?.ownerUid || uid,
              visibleToAll: existing?.visibleToAll === true,
              phoneKey: phoneKey(canon),
              readers: [...new Set([...(existing?.readers || []), uid].filter(Boolean))],
            });
          }
        } else if (phones.writeDropChosen && canon) {
          await setDoc(dropRef, {
            phone: canon,
            ownerUid: uid,
            visibleToAll: false,
            phoneKey: phoneKey(canon),
            readers: [uid],
          });
        } else if (!canon && !phones.leaveKeepContact && existing && (!existing.ownerUid || existing.ownerUid === uid)) {
          await deleteDoc(keepRef);
        }
        if (phones.leaveDropContact && phones.dropReserved && dropContact && (!dropContact.ownerUid || dropContact.ownerUid === uid)) {
          const reserved = rosterHolderIds(drop).filter((id) => id && id !== uid);
          const readers = [...new Set([...(dropContact.readers || []), dropContact.ownerUid, ...reserved].filter(Boolean))];
          const { setDoc } = this.fs;
          await setDoc(dropRef, { ...dropContact, readers, phone: dropContact.phone, ownerUid: dropContact.ownerUid || uid, visibleToAll: dropContact.visibleToAll === true, phoneKey: dropContact.phoneKey || phoneKey(dropContact.phone) });
        }
        if (this._contactsLive && !phones.leaveDropContact) {
          try { await deleteDoc(dropRef); }
          catch (e) { if (e?.code !== 'permission-denied') throw e; }
        }
      } catch (e) {
        if (e?.code !== 'permission-denied') throw e;
        console.error(e);
      }
    }
    return keepId;
  }
  async setPhoneShared(target, visible) {
    const uid = this.actor?.uid || '';
    if (!uid) throw Object.assign(new Error('No hay sesión'), { code: 'permission-denied' });
    const want = visible === true;
    const rosterId = target?.rosterId || '';
    const playerId = target?.playerId || '';
    const contact = rosterId ? this.state.rosterContacts?.[rosterId] : this.state.playerContacts?.[playerId];
    if (!contact || contact.ownerUid !== uid) throw Object.assign(new Error(PRIVATE_WA_TEXT), { code: 'permission-denied' });
    const key = contact.phoneKey;
    const { doc, writeBatch } = this.fs;
    const batch = writeBatch(this.db);
    const now = Date.now();
    let n = 0;
    for (const [id, item] of Object.entries(this.state.rosterContacts || {})) {
      if (item.ownerUid === uid && item.phoneKey === key) {
        batch.update(doc(this.db, 'rosterContacts', id), { visibleToAll: want });
        batch.update(doc(this.db, 'roster', id), { phoneShared: want, updatedAt: now });
        n += 1;
      }
    }
    // v303: los playerContacts cargados son solo los de los jugadores en pantalla. Los míos con ese número
    // se leen acá (todos, como antes).
    const own = { ...(this.state.playerContacts || {}) };
    if (key && this.fs.getDocs) {
      const { collection, query, where, getDocs } = this.fs;
      const snap = await getDocs(query(collection(this.db, 'playerContacts'), where('ownerUid', '==', uid), where('phoneKey', '==', key)));
      for (const item of snap.docs) own[item.id] = { id: item.id, ...item.data() };
    }
    for (const [id, item] of Object.entries(own)) {
      if (item.ownerUid === uid && item.phoneKey === key) {
        batch.update(doc(this.db, 'playerContacts', id), { visibleToAll: want });
        batch.update(doc(this.db, 'players', id), { phoneShared: want, updatedAt: now });
        n += 1;
      }
    }
    if (!n) throw Object.assign(new Error('No se pudo cambiar la privacidad'), { code: 'permission-denied' });
    await batch.commit();
  }
  async setPrices(input) {
    const rec = priceRecord(input);
    if (!rec.ok) throw Object.assign(new Error(rec.error), { code: 'invalid-price' });
    const { doc, setDoc } = this.fs;
    await setDoc(doc(this.db, 'settings', 'prices'), rec.patch);
  }
  async addOrganizer(name) {
    const clean = cleanOrganizerName(name);
    if (!clean.ok) throw Object.assign(new Error(clean.error), { code: 'invalid-organizer' });
    if ((this.state.organizers || []).some((item) => sameOrganizer(item.name, clean.name))) {
      throw Object.assign(new Error(`${clean.name} ya está en la lista`), { code: 'organizer-duplicate' });
    }
    const id = organizerSlug(clean.name);
    const { doc, setDoc } = this.fs;
    await setDoc(doc(this.db, 'organizers', id), { name: clean.name, createdAt: Date.now() });
    return id;
  }
  async addVenue(name) {
    const clean = cleanVenueName(name);
    if (!clean.ok) throw Object.assign(new Error(clean.error), { code: 'invalid-venue' });
    if ((this.state.venues || []).some((item) => sameVenueName(item.name, clean.name))) {
      throw Object.assign(new Error(`${clean.name} ya está en las sedes`), { code: 'venue-duplicate' });
    }
    let id = venueSlug(clean.name);
    let n = 2;
    while ((this.state.venues || []).some((item) => item.id === id)) id = `${venueSlug(clean.name)}-${n++}`;
    const order = (this.state.venues || []).reduce((max, item) => Math.max(max, Number(item.order) || 0), 0) + 1;
    const { doc, setDoc } = this.fs;
    await setDoc(doc(this.db, 'venues', id), { name: clean.name, active: true, order, createdAt: Date.now() });
    return id;
  }
  async updateVenue(id, patch) {
    const cur = (this.state.venues || []).find((item) => item.id === id);
    if (!cur) throw Object.assign(new Error('No está esa sede'), { code: 'venue-missing' });
    const next = {};
    if ('name' in (patch || {})) {
      const clean = cleanVenueName(patch.name);
      if (!clean.ok) throw Object.assign(new Error(clean.error), { code: 'invalid-venue' });
      if ((this.state.venues || []).some((item) => item.id !== id && sameVenueName(item.name, clean.name))) {
        throw Object.assign(new Error(`${clean.name} ya está en las sedes`), { code: 'venue-duplicate' });
      }
      next.name = clean.name;
    }
    if ('active' in (patch || {})) next.active = patch.active !== false;
    const { doc, updateDoc } = this.fs;
    await updateDoc(doc(this.db, 'venues', id), next);
  }
  async addExpense(input) {
    const uid = this.actor?.uid || '';
    const rec = expenseRecord(input, { uid, now: Date.now() });
    if (!rec.ok) throw Object.assign(new Error(rec.error), { code: 'invalid-expense' });
    const { addDoc, collection } = this.fs;
    const ref = await addDoc(collection(this.db, 'expenses'), rec.expense);
    return ref.id;
  }
  async updateExpense(id, input) {
    const uid = this.actor?.uid || '';
    const cur = (this.state.expenses || []).find((row) => row.id === id);
    if (!cur || (uid && cur.uid !== uid)) throw Object.assign(new Error('No está ese gasto'), { code: 'expense-missing' });
    const rec = expenseRecord({ date: input?.date ?? cur.date, amount: input?.amount ?? cur.amount, description: input?.description ?? cur.description }, { uid: cur.uid, now: Date.now(), existing: cur });
    if (!rec.ok) throw Object.assign(new Error(rec.error), { code: 'invalid-expense' });
    const { doc, updateDoc } = this.fs;
    await updateDoc(doc(this.db, 'expenses', id), rec.expense);
  }
  async deleteExpense(id) {
    const uid = this.actor?.uid || '';
    const cur = (this.state.expenses || []).find((row) => row.id === id);
    if (!cur || (uid && cur.uid !== uid)) throw Object.assign(new Error('No está ese gasto'), { code: 'expense-missing' });
    const { doc, deleteDoc } = this.fs;
    await deleteDoc(doc(this.db, 'expenses', id));
  }
  /**
   * v320: pasa o intercambia jugadores entre dos partidos simultáneos, todo en una transacción.
   * Cambia solo el partido del jugador (matchId): pago, estado, invitado/anfitrión, etc. quedan igual.
   * Acompaña la guardia de teléfono y la tarjeta de confirmación (llevan el partido), saca al jugador
   * de los equipos del partido de origen y ajusta playerCount de los dos partidos.
   */
  async movePlayersBetweenMatches(moves, who = '') {
    const { doc, runTransaction } = this.fs;
    const ids = [...new Set((moves || []).map((mv) => mv?.id).filter(Boolean))];
    if (!ids.length) throw Object.assign(new Error('No hay jugadores para mover.'), { code: 'swap-invalid' });
    let applied = null;
    let writtenContacts = [];
    // v333: igual que Mover, cada jugador toma la visibilidad y el enlace del partido al que entra.
    const fallbackTokens = new Map();
    const knownMatches = new Map((this.state.matches || []).map((m) => [m?.id, m]));
    for (const to of new Set((moves || []).map((mv) => mv?.to).filter(Boolean))) {
      const knownDest = knownMatches.get(to);
      if (!knownDest || (knownDest.playerVisible !== false && !playerLinkKey(knownDest, knownDest.playerKey))) {
        try { fallbackTokens.set(to, await this._playerLinkToken(knownDest || {})); } catch { fallbackTokens.set(to, ''); }
      }
    }
    const hasContact = (p) => !!p && (p.hasPhone === true || !!this.state.playerContacts?.[p.id]);
    const attempt = async (withContacts) => {
    await runTransaction(this.db, async (tx) => {
      applied = null;
      const playerSnaps = new Map();
      for (const id of ids) playerSnaps.set(id, await tx.get(doc(this.db, 'players', id)));
      const players = [];
      for (const [id, snap] of playerSnaps) if (snap.exists()) players.push({ id, ...snap.data() });
      const matchIds = new Set();
      for (const p of players) matchIds.add(p.matchId);
      for (const mv of moves || []) if (mv?.to) matchIds.add(mv.to);
      const matchSnaps = new Map();
      for (const id of matchIds) matchSnaps.set(id, await tx.get(doc(this.db, 'matches', id)));
      const matches = [...matchSnaps].filter(([, snap]) => snap.exists()).map(([id, snap]) => ({ id, ...snap.data() }));
      // Para saber si la misma persona ya está en el destino alcanza con lo cargado en la app
      // (los dos partidos son del mismo día) más los jugadores que se mueven, leídos del servidor.
      const known = new Map((this.state.players || []).map((p) => [p.id, p]));
      for (const p of players) known.set(p.id, p);
      const rosterKey = (rid) => this._rosterPhoneKey(rid);
      const plan = planPlayerMoves({ moves, players: [...known.values()], matches, rosterKey });
      const guardReads = [];
      for (const mv of plan.moved) {
        const key = guardKeyFor(mv.player, rosterKey(mv.player.rosterId));
        if (!key) continue;
        const oldId = phoneGuardId(mv.from.id, key);
        const newId = phoneGuardId(mv.to.id, key);
        const oldSnap = await tx.get(doc(this.db, GUARD_COLLECTION, oldId));
        const newSnap = await tx.get(doc(this.db, GUARD_COLLECTION, newId));
        guardReads.push({ mv, key, oldId, newId, oldSnap, newSnap });
      }
      const confirmReads = [];
      for (const mv of plan.moved) {
        const token = String(mv.player.confirmToken || '');
        if (!token) continue;
        const snap = await tx.get(doc(this.db, 'confirmations', token));
        confirmReads.push({ mv, token, snap });
      }
      const now = Date.now();
      // Guardias: primero se sacan las viejas y después se escriben las nuevas (en un intercambio,
      // la guardia nueva de uno puede ser la vieja del otro solo si comparten número, que ya se rechazó).
      const guardSets = [];
      for (const g of guardReads) {
        if (g.oldSnap.exists() && g.oldSnap.data()?.playerId === g.mv.id) tx.delete(doc(this.db, GUARD_COLLECTION, g.oldId));
      }
      for (const g of guardReads) {
        if (g.newSnap.exists()) {
          const owner = g.newSnap.data()?.playerId;
          const ownerAfter = owner && owner !== g.mv.id ? plan.moved.find((mv) => mv.id === owner) : null;
          const ownerLeaves = ownerAfter && ownerAfter.from.id === g.mv.to.id;
          if (owner && owner !== g.mv.id && !ownerLeaves) {
            const live = (this.state.players || []).find((p) => p.id === owner);
            if (!live || live.matchId === g.mv.to.id) {
              throw Object.assign(new Error(`${g.mv.player.name || 'Ese jugador'} ya está en el otro partido.`), { code: 'already-in-match' });
            }
          }
        }
        guardSets.push(g);
      }
      for (const g of guardSets) {
        tx.set(doc(this.db, GUARD_COLLECTION, g.newId), phoneGuardDoc(g.mv.id, { ...g.mv.player, matchId: g.mv.to.id }, g.key, now));
      }
      const contactIds = [];
      for (const mv of plan.moved) {
        mv.fallbackToken = fallbackTokens.get(mv.to.id) || '';
        tx.update(doc(this.db, 'players', mv.id), movedPlayerPatch(mv, who, now));
        if (withContacts && hasContact(mv.player)) {
          tx.update(doc(this.db, 'playerContacts', mv.id), { viewers: [...playerAccess(mv.to).viewers] });
          contactIds.push(mv.id);
        }
      }
      for (const c of confirmReads) {
        if (c.snap.exists()) tx.update(doc(this.db, 'confirmations', c.token), { matchId: c.mv.to.id, viewers: [...playerAccess(c.mv.to).viewers] });
      }
      for (const matchId of plan.matchIds) {
        const snap = matchSnaps.get(matchId);
        if (!snap?.exists()) continue;
        const data = snap.data() || {};
        const out = plan.moved.filter((mv) => mv.from.id === matchId && occupiesSpot(mv.player)).length;
        const inn = plan.moved.filter((mv) => mv.to.id === matchId && occupiesSpot(mv.player)).length;
        const patch = {};
        if (Number.isInteger(data.playerCount)) patch.playerCount = Math.max(0, Math.min(500, data.playerCount - out + inn));
        const { playerCount: _pc, ...waitFix } = spotPatch(data, moveChanges(plan.moved, matchId), realWaitCount(this.state.players, matchId));
        Object.assign(patch, waitFix);
        let teams = data.teams;
        let changed = false;
        for (const mv of plan.moved) {
          if (mv.from.id !== matchId || !teams) continue;
          const next = dropPlayer(teams, mv.id);
          if (next.changed) { teams = next.teams; changed = true; }
        }
        if (changed) patch.teams = teams;
        if (Object.keys(patch).length) tx.update(doc(this.db, 'matches', matchId), { ...patch, updatedAt: now });
      }
      applied = { moved: plan.moved, matchIds: plan.matchIds, now };
      writtenContacts = contactIds;
    });
    };
    let contactsAfter = false;
    try {
      await attempt(true);
    } catch (error) {
      const code = String(error?.code || '').replace(/^firestore\//, '');
      const candidates = ids.some((id) => hasContact((this.state.players || []).find((p) => p.id === id)));
      if (!candidates || !['permission-denied', 'not-found'].includes(code)) throw error;
      contactsAfter = true;
      await attempt(false);
    }
    if (applied) await this._fixMoveContacts(applied.moved, writtenContacts, contactsAfter);
    // v321: la transacción ya quedó guardada; se refleja al instante en lo cargado en la app, sin esperar
    // al listener (y aunque otra copia en memoria, como la de Jugadores/Historial, pise la lista general).
    if (applied) this._applyMovedPlayersLocally(applied);
    if (applied) await this._sgAfterMove(applied.moved);
    if (applied) await this._writeMoveLogs(applied.moved, applied.now);
    return ids.length;
  }

  /** v333: cada jugador movido o intercambiado deja su línea en Registro › Partidos, solo después de que el pase se guardó.
   * Va aparte para no sumar escrituras a la transacción del pase, que ya está cerca del límite de las reglas. */
  async _writeMoveLogs(moving, now) {
    const actor = this.actor;
    if (!actor?.uid || !moving?.length) return;
    try {
      const roster = this._logRoster();
      const entries = moving.flatMap((mv) => moveLogEntries({ uid: actor.uid, name: actor.name || '' }, mv, { roster, now, staff: this._logStaff || undefined }));
      const { doc, setDoc, writeBatch } = this.fs;
      if (typeof writeBatch === 'function') {
        for (let i = 0; i < entries.length; i += 300) {
          const batch = writeBatch(this.db);
          for (const entry of entries.slice(i, i + 300)) batch.set(doc(this.db, 'log', rid()), entry);
          await batch.commit();
        }
      } else {
        await Promise.all(entries.map((entry) => setDoc(doc(this.db, 'log', rid()), entry)));
      }
    } catch (error) {
      // El pase ya se guardó: no se informa como si hubiera fallado.
      console.error('No se pudo guardar el pase en el Registro:', error?.code || error?.message || error);
    }
  }
  async _fixMoveContacts(moving, contactIds, contactsAfter) {
    const missing = moving.filter((mv) => contactsAfter || (!contactIds.includes(mv.id) && mv.player.hasPhone !== false));
    for (const mv of missing) {
      try {
        await this.fs.updateDoc(this.fs.doc(this.db, 'playerContacts', mv.id), { viewers: [...playerAccess(mv.to).viewers] });
      } catch (e) {
        if (!['not-found', 'permission-denied'].includes(String(e?.code || '').replace(/^firestore\//, ''))) console.error(e);
      }
    }
  }

  /** v321: pasa en memoria los jugadores movidos al otro partido (todas las copias) y ajusta equipos y playerCount. */
  _applyMovedPlayersLocally({ moved, now }) {
    this._applyMovedToOtherLocally({ moving: moved, now });
  }

  /**
   * v331: mueve jugadores (titulares o de la lista de espera) a otro partido de otra fecha/hora,
   * todo en una transacción. Cambia solo el partido del jugador (matchId y matchDate); si venía de
   * la lista de espera, pasa a titular. Pago, deuda, confirmación, recordatorio, invitado/anfitrión
   * y «Se anotó con» quedan igual. Acompaña la guardia de teléfono y la tarjeta de confirmación
   * (fecha, hora y sede nuevas), saca a los que se van de los equipos del origen y ajusta playerCount.
   */
  async movePlayersToOtherMatch(fromId, toId, ids, who = '') {
    const { doc, runTransaction } = this.fs;
    const wanted = [...new Set((ids || []).filter(Boolean))];
    if (!wanted.length) throw Object.assign(new Error('No hay jugadores para mover.'), { code: 'move-invalid' });
    let applied = null;
    // v332: igual que un alta normal, si el destino no tiene playerKey se usa el enlace de quien anota.
    let fallbackToken = '';
    const knownDest = (this.state.matches || []).find((m) => m?.id === toId);
    if (!knownDest || (knownDest.playerVisible !== false && !playerLinkKey(knownDest, knownDest.playerKey))) {
      try { fallbackToken = await this._playerLinkToken(knownDest || {}); } catch { fallbackToken = ''; }
    }
    // El teléfono guardado en playerContacts va en la misma transacción. Si algún jugador dice tener
    // teléfono pero no tiene esa ficha (o no se puede escribir), se reintenta sin teléfonos y se corrigen después.
    const hasContact = (p) => !!p && (p.hasPhone === true || !!this.state.playerContacts?.[p.id]);
    const attempt = async (withContacts) => {
    await runTransaction(this.db, async (tx) => {
      applied = null;
      const playerSnaps = new Map();
      for (const id of wanted) playerSnaps.set(id, await tx.get(doc(this.db, 'players', id)));
      const players = [];
      for (const [id, snap] of playerSnaps) if (snap.exists()) players.push({ id, ...snap.data() });
      const matchSnaps = new Map();
      for (const id of [fromId, toId]) matchSnaps.set(id, await tx.get(doc(this.db, 'matches', id)));
      const matches = [...matchSnaps].filter(([, snap]) => snap.exists()).map(([id, snap]) => ({ id, ...snap.data() }));
      // Igual que v320: para saber quién ya está en el destino alcanza con lo cargado en la app
      // más los jugadores que se mueven, leídos del servidor.
      const known = new Map((this.state.players || []).map((p) => [p.id, p]));
      for (const p of players) known.set(p.id, p);
      for (const m of this.state.matches || []) if (m?.id && !matches.some((x) => x.id === m.id) && (m.id === fromId || m.id === toId)) matches.push(m);
      const rosterKey = (rid) => this._rosterPhoneKey(rid);
      const plan = planMoveToOtherMatch({ fromId, toId, ids: wanted, players: [...known.values()], matches, rosterKey });
      const guardReads = [];
      for (const mv of plan.moving) {
        const key = guardKeyFor(mv.player, rosterKey(mv.player.rosterId));
        if (!key) continue;
        const oldId = phoneGuardId(mv.from.id, key);
        const newId = phoneGuardId(mv.to.id, key);
        const oldSnap = await tx.get(doc(this.db, GUARD_COLLECTION, oldId));
        const newSnap = await tx.get(doc(this.db, GUARD_COLLECTION, newId));
        guardReads.push({ mv, key, oldId, newId, oldSnap, newSnap });
      }
      const confirmReads = [];
      for (const mv of plan.moving) {
        const token = String(mv.player.confirmToken || '');
        if (!token) continue;
        const snap = await tx.get(doc(this.db, 'confirmations', token));
        confirmReads.push({ mv, token, snap });
      }
      const now = Date.now();
      const skipped = [...plan.skipped];
      const blocked = new Set();
      for (const g of guardReads) {
        if (g.newSnap.exists()) {
          const owner = g.newSnap.data()?.playerId;
          if (owner && owner !== g.mv.id) {
            const live = known.get(owner);
            if (!live || live.matchId === g.mv.to.id) {
              // Ese número ya está en el destino: se saltea, como pide la tanda.
              blocked.add(g.mv.id);
            }
          }
        }
      }
      const moving = plan.moving.filter((mv) => !blocked.has(mv.id));
      for (const mv of plan.moving) if (blocked.has(mv.id)) skipped.push({ id: mv.id, player: mv.player, name: mv.player.name || '' });
      for (const g of guardReads) {
        if (blocked.has(g.mv.id)) continue;
        if (g.oldSnap.exists() && g.oldSnap.data()?.playerId === g.mv.id) tx.delete(doc(this.db, GUARD_COLLECTION, g.oldId));
      }
      for (const g of guardReads) {
        if (blocked.has(g.mv.id)) continue;
        tx.set(doc(this.db, GUARD_COLLECTION, g.newId), phoneGuardDoc(g.mv.id, { ...g.mv.player, matchId: g.mv.to.id }, g.key, now));
      }
      const contactIds = [];
      for (const mv of moving) {
        mv.fallbackToken = fallbackToken;
        tx.update(doc(this.db, 'players', mv.id), movedPlayerPatch(mv, who, now));
        if (withContacts && hasContact(mv.player)) {
          tx.update(doc(this.db, 'playerContacts', mv.id), { viewers: [...playerAccess(mv.to).viewers] });
          contactIds.push(mv.id);
        }
      }
      for (const c of confirmReads) {
        if (blocked.has(c.mv.id)) continue;
        if (c.snap.exists()) tx.update(doc(this.db, 'confirmations', c.token), movedConfirmationPatch(c.mv));
      }
      for (const matchId of [fromId, toId]) {
        const snap = matchSnaps.get(matchId);
        if (!snap?.exists() || !moving.length) continue;
        const data = snap.data() || {};
        const patch = {};
        const delta = moveCountDeltas(moving, matchId);
        if (Number.isInteger(data.playerCount) && delta) patch.playerCount = Math.max(0, Math.min(500, data.playerCount + delta));
        const { playerCount: _pc, ...waitFix } = spotPatch(data, moveChanges(moving, matchId), realWaitCount(this.state.players, matchId));
        Object.assign(patch, waitFix);
        if (matchId === fromId && data.teams) {
          let teams = data.teams;
          let changed = false;
          for (const mv of moving) {
            const next = dropPlayer(teams, mv.id);
            if (next.changed) { teams = next.teams; changed = true; }
          }
          if (changed) patch.teams = teams;
        }
        if (Object.keys(patch).length) tx.update(doc(this.db, 'matches', matchId), { ...patch, updatedAt: now });
      }
      applied = { moving, now, skipped, contactIds };
    });
    };
    let contactsAfter = false;
    try {
      await attempt(true);
    } catch (error) {
      const code = String(error?.code || '').replace(/^firestore\//, '');
      const candidates = wanted.some((id) => hasContact((this.state.players || []).find((p) => p.id === id)));
      if (!candidates || !['permission-denied', 'not-found'].includes(code)) throw error;
      contactsAfter = true;
      await attempt(false);
    }
    if (applied?.moving?.length) {
      const missing = applied.moving.filter((mv) => contactsAfter || (!applied.contactIds.includes(mv.id) && mv.player.hasPhone !== false));
      for (const mv of missing) {
        try {
          await this.fs.updateDoc(doc(this.db, 'playerContacts', mv.id), { viewers: [...playerAccess(mv.to).viewers] });
        } catch (e) {
          if (!['not-found', 'permission-denied'].includes(String(e?.code || '').replace(/^firestore\//, ''))) console.error(e);
        }
      }
    }
    if (applied?.moving?.length) this._applyMovedToOtherLocally(applied);
    if (applied?.moving?.length) await this._sgAfterMove(applied.moving);
    if (applied?.moving?.length) await this._writeMoveLogs(applied.moving, applied.now);
    const skipped = applied?.skipped || [];
    return {
      moved: (applied?.moving || []).map((mv) => ({ id: mv.id, name: mv.player.name || '', wasWaiting: mv.wasWaiting })),
      skipped: skipped.map((s) => ({ id: s.id, name: s.name })),
    };
  }

  /** v331: refleja al instante en memoria los jugadores movidos a otro partido. */
  _applyMovedToOtherLocally({ moving, now }) {
    const dest = new Map(moving.map((mv) => [mv.id, mv]));
    const ids = new Set(moving.flatMap((mv) => [mv.from.id, mv.to.id]));
    const uid = this.actor?.uid || '';
    const patchPlayer = (row) => {
      const mv = row?.id ? dest.get(row.id) : null;
      if (!mv) return row;
      return { ...row, ...movedPlayerPatch(mv, '', now), ...(row.updatedBy !== undefined ? { updatedBy: row.updatedBy } : {}) };
    };
    const patchMatch = (row) => {
      if (!row?.id || !ids.has(row.id)) return row;
      const next = { ...row };
      const delta = moveCountDeltas(moving, row.id);
      if (Number.isInteger(row.playerCount) && delta) next.playerCount = Math.max(0, Math.min(500, row.playerCount + delta));
      if (moving.some((mv) => mv.from.id === row.id) && row.teams) {
        let teams = row.teams;
        let changed = false;
        for (const mv of moving) {
          if (mv.from.id !== row.id) continue;
          const dropped = dropPlayer(teams, mv.id);
          if (dropped.changed) { teams = dropped.teams; changed = true; }
        }
        if (changed) next.teams = teams;
      }
      return next;
    };
    const once = (rows, patch) => {
      const seen = new Set();
      const out = [];
      for (const row of rows) {
        if (row?.id && dest.has(row.id)) {
          if (seen.has(row.id)) continue;
          seen.add(row.id);
        }
        out.push(patch(row));
      }
      return out;
    };
    const patchCard = (card) => {
      if (!card) return card;
      const mv = moving.find((item) => item.player.confirmToken && (item.player.confirmToken === card.id));
      return mv ? { ...card, ...movedConfirmationPatch(mv) } : card;
    };
    // v332: en Jugadores/Historial cada jugador está en la parte pública (star) o en la restringida (mine)
    // del grupo que escucha su partido. Se lo pasa a la parte y al grupo del destino, una sola vez.
    const relocate = (kind, patch) => {
      const parts = this._rosterParts?.[kind];
      if (!parts) return;
      for (const mv of moving) {
        let found = null;
        for (const item of Object.values(parts)) {
          for (const part of ['star', 'mine']) {
            if (!Array.isArray(item?.[part])) continue;
            const hit = item[part].find((row) => (kind === 'players' ? row?.id === mv.id : row?.id === mv.player.confirmToken));
            if (hit) found = hit;
          }
        }
        if (!found) continue;
        for (const item of Object.values(parts)) {
          for (const part of ['star', 'mine']) {
            if (Array.isArray(item?.[part])) {
              item[part] = item[part].filter((row) => !(kind === 'players' ? row?.id === mv.id : row?.id === mv.player.confirmToken));
            }
          }
        }
        const patched = patch(found);
        const target = Object.values(parts).find((item) => (item?.ids || []).includes(mv.to.id));
        if (target) {
          const part = patched.viewers?.includes(EVERYONE) ? 'star' : 'mine';
          if (Array.isArray(target[part])) target[part] = [...target[part], patched];
          else target[part] = [patched];
        } else if (kind === 'players') {
          // El destino no está en la escucha de Historial: queda solo lo que traiga la escucha general.
        }
      }
    };

    // Si el jugador solo estaba en un grupo de Historial y el destino no se escucha ahí, guardarlo en el general.
    const pb = this._buckets?.players;
    const mb = this._buckets?.matches;
    const cb = this._buckets?.confirmations;
    if (pb) {
      for (const key of Object.keys(pb)) if (Array.isArray(pb[key])) pb[key] = once(pb[key], patchPlayer);
    }
    if (mb) for (const key of Object.keys(mb)) if (Array.isArray(mb[key])) mb[key] = mb[key].map(patchMatch);
    if (cb) for (const key of Object.keys(cb)) if (Array.isArray(cb[key])) cb[key] = cb[key].map(patchCard);

    for (const [kind, patch, buckets] of [['players', patchPlayer, pb], ['confirmations', patchCard, cb]]) {
      const parts = this._rosterParts?.[kind];
      if (!parts) continue;
      relocate(kind, patch);
      if (buckets && Array.isArray(buckets.roster)) {
        const byId = new Map();
        const complete = Object.values(parts).every((item) => Array.isArray(item?.star) && Array.isArray(item?.mine));
        if (complete) {
          for (const item of Object.values(parts)) for (const row of [...item.star, ...item.mine]) if (row?.id) byId.set(row.id, row);
          // Conserva filas del grupo que no estaban en las partes (cargas parciales).
          for (const row of buckets.roster) {
            const moved = kind === 'players' ? dest.has(row?.id) : moving.some((mv) => mv.player.confirmToken && mv.player.confirmToken === row?.id);
            if (row?.id && !moved && !byId.has(row.id)) byId.set(row.id, row);
          }
          buckets.roster = [...byId.values()];
        }
      }
    }
    // Ningún jugador movido tiene que desaparecer de la memoria al instante.
    if (pb) {
      const present = new Set(Object.values(pb).flatMap((rows) => (Array.isArray(rows) ? rows.map((row) => row?.id) : [])));
      for (const mv of moving) {
        if (present.has(mv.id)) continue;
        const key = Array.isArray(pb.narrow) ? 'narrow' : Object.keys(pb).find((k) => Array.isArray(pb[k]));
        if (key) pb[key] = [...pb[key], patchPlayer({ ...mv.player })];
      }
    }
    if (Array.isArray(this.state.statsPlayers)) this.state.statsPlayers = this.state.statsPlayers.map(patchPlayer);
    if (!cb && Array.isArray(this.state.confirmations)) this.state.confirmations = this.state.confirmations.map(patchCard);

    // Teléfonos: actualizar las copias de dueño y compartidas.
    const contactPatch = (id, contact) => {
      const mv = dest.get(id);
      if (!mv || !contact) return contact;
      return { ...contact, viewers: [...playerAccess(mv.to).viewers] };
    };
    const contactVisible = (contact) => {
      if (!contact) return false;
      if (uid && contact.ownerUid === uid) return true;
      if (contact.visibleToAll !== true) return false;
      const viewers = Array.isArray(contact.viewers) ? contact.viewers : ['*'];
      return viewers.includes(EVERYONE) || (!!uid && viewers.includes(uid));
    };
    if (this.state.playerContacts) {
      const next = { ...this.state.playerContacts };
      for (const mv of moving) {
        if (!next[mv.id]) continue;
        const patched = contactPatch(mv.id, next[mv.id]);
        if (contactVisible(patched)) next[mv.id] = patched;
        else delete next[mv.id];
      }
      this.state.playerContacts = next;
    }
    const keepContact = (contact) => {
      const patched = contactPatch(contact?.id, contact);
      if (!contact || !dest.has(contact.id)) return contact;
      return contactVisible(patched) ? patched : null;
    };
    const fixContacts = (rows) => rows.map(keepContact).filter((row, i) => row !== null);
    if (this._contactBuckets) {
      for (const key of ['playerOwner', 'playerShared']) {
        if (Array.isArray(this._contactBuckets[key])) this._contactBuckets[key] = fixContacts(this._contactBuckets[key]);
      }
    }
    if (Array.isArray(this._pcChunks)) {
      this._pcChunks = this._pcChunks.map((rows) => (Array.isArray(rows) ? fixContacts(rows) : rows));
    }
    // Volver a escuchar los teléfonos cuyo acceso cambió, con la consulta del destino.
    if (this._pcIds) {
      for (const mv of moving) {
        if (!sameAccessList(mv.player.viewers, playerAccess(mv.to).viewers)) this._pcIds.delete(String(mv.id));
      }
    }

    if (pb || mb) {
      if (pb) this._rebuild('players');
      if (mb) this._rebuild('matches');
      if (cb) this.state.confirmations = mergeDocsById(cb, ['broad', 'narrow', 'roster']);
      if (pb && mb) return;
    }
    if (!pb && Array.isArray(this.state.players)) this.state.players = once(this.state.players, patchPlayer);
    if (!mb && Array.isArray(this.state.matches)) this.state.matches = this.state.matches.map(patchMatch);
    this._emit();
  }
  // ---------- v334: invitados desde el Autoservicio ----------
  _sgKeyed(col, rosterId, key, matchId = '') {
    const { collection, query, where } = this.fs;
    const base = collection(this.db, col);
    if (col === 'players') return query(base, where('hostRosterId', '==', rosterId), where('matchId', '==', matchId), where('selfKey', '==', key));
    if (col === 'selfGuestGroups') return query(base, where('rosterId', '==', rosterId), where('matchId', '==', matchId), where('linkKey', '==', key));
    return query(base, where('rosterId', '==', rosterId), where('linkKey', '==', key));
  }
  async _sgRead(col, id, matchId = '') {
    const { doc, getDoc } = this.fs;
    const key = this._guestLinkKey();
    if (key && (col === 'selfGuestGroups' || col === 'selfGuestBooks' || (col === 'players' && matchId))) {
      try {
        const rid0 = String(this._guestRosterId || '');
        const snap = await (this.fs.getDocsFromServer || this.fs.getDocs)(this._sgKeyed(col, rid0, key, col === 'selfGuestGroups' ? id.slice(0, -(rid0.length + 2)) : matchId));
        const d = snap.docs.find((x) => x.id === id);
        return d ? d.data() : null;
      } catch { return null; }
    }
    try { const s = await getDoc(doc(this.db, col, id)); return s.exists() ? s.data() : null; } catch { return null; }
  }
  /** Lee grupos, invitados (los ids que guarda el grupo) y nombres anteriores de esta ficha. */
  async loadSelfGuests(rosterId, organizerUid = '') {
    const rid = String(rosterId || this._guest || '').trim();
    if (!rid || !this.fs?.getDoc) return { groups: {}, guests: [], book: [] };
    const hosts = (this.state.players || []).filter((p) => p && p.rosterId === rid && !p.invitedBy);
    const hostBy = new Map(hosts.map((h) => [h.matchId, h]));
    const matchIds = new Set([...hostBy.keys(), ...(this.state.matches || []).filter((m) => m && m.id && m.cancelled !== true).map((m) => m.id)]);
    const groups = {};
    const guests = [];
    await Promise.all([...matchIds].map(async (matchId) => {
      const g = await this._sgRead('selfGuestGroups', guestGroupId(matchId, rid));
      if (!g || g.rosterId !== rid) return;
      groups[matchId] = g;
      const host = hostBy.get(matchId);
      if (!host || !Array.isArray(g.ids)) return;
      const rows = await this._sgGuestRows(matchId, rid, g.ids);
      for (const { id, row } of rows) if (row && row.matchId === matchId && row.invitedBy === host.id) guests.push({ id, ...row });
    }));
    let book = [];
    let meta = { org: {}, typed: [], friends: {}, taken: {} };
    const org = String(organizerUid || this._shareOrgUid || this.state.shareOrganizer?.uid || '').trim();
    if (org) {
      const b = await this._sgRead('selfGuestBooks', rid + '__' + org);
      book = Array.isArray(b?.names) ? b.names.filter((n) => typeof n === 'string') : [];
      const rawFriends = b?.friends && typeof b.friends === 'object' ? { ...b.friends } : {};
      const fids = Object.keys(rawFriends);
      if (fids.length && this.fs?.getDoc) {
        const { doc, getDoc } = this.fs;
        await Promise.all(fids.map(async (fid) => {
          try {
            const snap = await getDoc(doc(this.db, 'suspendFlags', suspendFlagId(fid, org)));
            if (snap.exists()) delete rawFriends[fid];
          } catch { /* sin señal: se mantiene lo publicado por el organizador */ }
        }));
      }
      const rawTaken = b?.taken && typeof b.taken === 'object' ? b.taken : {};
      meta = { org: b?.org && typeof b.org === 'object' ? b.org : {}, typed: Array.isArray(b?.typed) ? b.typed : [], friends: rawFriends, taken: rawTaken };
    }
    if (org) {
      // v343: una fila con otro nombre de alguien que ya está en el libro no lo mueve.
      const view = guestBookView(book, meta);
      const extra = guests.filter((g) => guestOrganizerOf(g) === org && g.guestAuto !== true && !isAutoGuestName(g.name)).map((g) => g.name)
        .filter((n) => !view.people.has(view.keyOf(n)));
      book = addBookNames(book, extra);
    }
    this.state.selfGuestGroups = groups;
    this.state.selfGuests = guests;
    this.state.selfGuestBook = book;
    return { groups, guests, book, meta };
  }
  async _sgGuestRows(matchId, rosterId, ids, strict = false) {
    const key = this._guestLinkKey();
    if (key) {
      const read = this.fs.getDocsFromServer || this.fs.getDocs;
      let found = new Map();
      try { found = new Map((await read(this._sgKeyed('players', rosterId, key, matchId))).docs.map((d) => [d.id, d.data()])); }
      catch (e) { if (strict) throw e; }
      const out = [];
      for (const id of ids) out.push({ id, row: found.get(id) || (strict ? undefined : null) });
      return out;
    }
    return Promise.all(ids.map(async (id) => {
      if (!strict) return { id, row: await this._sgRead('players', id) };
      const { doc, getDoc, getDocFromServer } = this.fs;
      try { const s = await (getDocFromServer || getDoc)(doc(this.db, 'players', id)); return { id, row: s.exists() ? s.data() : null }; }
      catch (e) { if (!permissionDenied(e)) throw e; return { id, row: null }; }
    }));
  }
  /** v334: cambios en vivo de los invitados cargados (subida de espera, pagos, bajas). */
  watchSelfGuests(guests, onChange) {
    for (const un of this._sgWatch || []) un();
    this._sgWatch = [];
    const { doc, onSnapshot } = this.fs || {};
    if (!onSnapshot || !doc || !this.db || this.actor?.uid) return;
    const key = this._guestLinkKey();
    if (key) {
      for (const mid of new Set((guests || []).map((g) => g.matchId))) {
        this._sgWatch.push(onSnapshot(this._sgKeyed('players', String(this._guestRosterId || ''), key, mid), (s) => {
          const cur = (this.state.selfGuests || []).filter((x) => x.matchId === mid);
          const now = new Map(s.docs.map((d) => [d.id, d.data()]));
          if (cur.some((x) => { const d = now.get(x.id); return !d || d.updatedAt !== x.updatedAt || d.waiting !== x.waiting || d.tentative !== x.tentative; })) onChange();
        }, () => {}));
      }
      return;
    }
    for (const g of guests || []) {
      this._sgWatch.push(onSnapshot(doc(this.db, 'players', g.id), (s) => {
        const d = s.exists() ? s.data() : null;
        const cur = (this.state.selfGuests || []).find((x) => x.id === g.id);
        if (!cur) return;
        if (d && d.updatedAt === cur.updatedAt && d.matchId === cur.matchId && d.waiting === cur.waiting && d.tentative === cur.tentative) return;
        onChange();
      }, () => { if ((this.state.selfGuests || []).some((x) => x.id === g.id)) onChange(); }));
    }
  }
  _sgGuestRow({ match, hostId, rosterId, friendRosterId = '', slot, index, name, hostRow, org, placement, waitOrder, linkKey, now, at }) {
    const access = playerAccess(match);
    const onWait = placement === 'waiting';
    const row = {
      matchId: match.id,
      matchDate: match.date,
      name,
      selfSignup: true,
      selfGuest: true,
      guestSlot: slot,
      hostRosterId: rosterId,
      invitedBy: hostId,
      invitedByName: String(hostRow?.name || ''),
      waiting: onWait,
      waitOrder: onWait ? waitOrder : null,
      tentative: !onWait,
      tentativeAt: onWait ? null : now,
      rosterAt: onWait ? null : now,
      addedByUid: org.uid,
      addedBy: org.name,
      signedUpWith: org.uid,
      signedUpWithName: org.name,
      shareToken: org.token,
      createdAt: now,
      updatedAt: now,
      phone: '',
      hasPhone: false,
      phoneKey: '',
      phoneOwnerUid: '',
      phoneShared: false,
      confirmToken: newConfirmToken(),
      viewers: hostRow?.viewers || access.viewers,
      adders: hostRow?.adders || access.adders,
      sgAt: at,
      sgI: index,
    };
    const fid = String(friendRosterId || '').trim();
    if (fid && fid !== rosterId) row.rosterId = fid;
    if (linkKey) { row.linkKey = linkKey; row.selfKey = linkKey; }
    return row;
  }
  /** v334: saca del grupo los ids vencidos (borrados o movidos a otro partido). Devuelve el grupo al día. */
  async _sgFreshGroup(gid, group) {
    if (!group || !Array.isArray(group.ids) || !group.ids.length) return group;
    const { doc, writeBatch, serverTimestamp } = this.fs;
    const rows = {};
    const seen = await this._sgGuestRows(group.matchId, group.rosterId, group.ids, true);
    const unknown = [];
    for (const { id, row } of seen) {
      if (row === undefined) unknown.push(id);
      else rows[id] = row;
    }
    let stale = staleGuestIds(group.ids.filter((id) => !unknown.includes(id)), rows, group.matchId, group.hostId);
    // Con link reseteado solo se ven las filas vivas del partido: las otras se prueban de a una con las reglas.
    if (unknown.length) {
      let cur0 = group;
      for (const id of unknown) {
        const at0 = serverTimestamp();
        const nx = { ...cur0, ids: cur0.ids.filter((x) => x !== id), op: 'prune', chg: [id], delta: 0, wait: false, at: at0, linkKey: this._guestLinkKey() };
        const b0 = writeBatch(this.db);
        b0.set(doc(this.db, 'selfGuestGroups', gid), nx);
        b0.set(doc(this.db, 'selfGuestPrunes', gid), { at: at0 });
        this._addLinkProof(b0, cur0.rosterId);
        try { await b0.commit(); cur0 = nx; } catch (e) { if (!permissionDenied(e)) throw e; }
      }
      group = cur0;
    }
    let cur = group;
    while (stale.length) {
      const chg = stale.slice(0, 8);
      stale = stale.slice(8);
      const at = serverTimestamp();
      const key = this._guestLinkKey();
      const next = { ...cur, ids: cur.ids.filter((id) => !chg.includes(id)), op: 'prune', chg, delta: 0, wait: false, at, ...(key ? { linkKey: key } : {}) };
      const b = writeBatch(this.db);
      b.set(doc(this.db, 'selfGuestGroups', gid), next);
      b.set(doc(this.db, 'selfGuestPrunes', gid), { at });
      this._addLinkProof(b, cur.rosterId);
      await b.commit();
      cur = next;
    }
    return cur;
  }
  async _sgRate(rosterId) {
    return (await this._sgRead('signupRates', rosterId)) || {};
  }
  /**
   * v334: anota invitados desde el link. Si el anfitrión todavía no está en el partido,
   * se anota junto con ellos en el mismo lote.
   */
  async selfGuestJoin(match, person, names, { organizer = null, typed = [], links = [] } = {}) {
    if (this.actor?.uid) throw Object.assign(new Error('Abrí tu link de Autoservicio para anotar invitados.'), { code: 'no-link' });
    const rosterId = String(person?.id || '').trim();
    if (!rosterId) throw Object.assign(new Error('No tiene ficha.'), { code: 'no-roster' });
    const clean = (names || []).map((n) => String(n || '').trim().replace(/\s+/g, ' ').slice(0, 60));
    if (!clean.length) throw Object.assign(new Error('Agregá al menos un invitado.'), { code: 'no-guests' });
    if (clean.some((n) => !n)) throw Object.assign(new Error('Escribí el nombre del invitado'), { code: 'guest-name' });
    const gid = guestGroupId(match.id, rosterId);
    const mates = this.state.players.filter((row) => row.matchId === match.id);
    const host = mates.find((row) => row.rosterId === rosterId && !row.invitedBy) || null;
    const hostIsNew = !host;
    if (hostIsNew) refuseSelfDuplicate(mates, { ...person, id: rosterId });
    const org = await this._linkOrganizer(organizer);
    if (hostIsNew) {
      const denied = selfJoinDenial({ match, person, organizerUid: org.uid });
      if (denied) throw denied;
    }
    const limit = effectiveGuestLimit(match, guestLimitFrom(await this.loadSignupLimit().catch(() => null)));
    const group = await this._sgFreshGroup(gid, await this._sgRead('selfGuestGroups', gid));
    if (group?.brake === true) throw Object.assign(new Error(GUEST_BRAKE_TEXT), { code: 'guest-brake' });
    const before = Array.isArray(group?.ids) ? group.ids : [];
    if (before.length + clean.length > limit) throw Object.assign(new Error(GUEST_LIMIT_TEXT), { code: 'guest-limit' });
    const hostId = host ? host.id : gid;
    const isOpen = Array.isArray(match?.viewers) ? match.viewers.includes('*') : true;
    let fresh = match;
    if (isOpen) {
      const m = await this._sgRead('matches', match.id);
      if (m) fresh = { ...match, ...m, id: match.id };
    }
    // Las reglas miran waitCount del partido: sin ese dato no se fuerza la espera.
    const placeFor = (m) => guestPlacement({ host, hostIsNew, match: m });
    let placement = placeFor(fresh);
    if (placement === 'blocked') throw Object.assign(new Error('Esperá la respuesta del organizador antes de sumar invitados.'), { code: 'host-pending' });
    if (hostIsNew && placement !== 'waiting') refuseOverlap({ person: { ...person, rosterId, id: undefined }, match, players: this.state.players, matches: this.state.matches, roster: this.state.roster || [] }, true);
    // Un lugar cuyo id quedó usado por un invitado que pasó a otro partido no se reutiliza.
    const used = new Set(before);
    const probes = freeGuestSlots(before.map((id) => ({ id })), gid).slice(0, clean.length + 6).map((s) => gid + '__g' + s);
    await Promise.all(probes.map(async (id) => { if (await this._sgRead('players', id)) used.add(id); }));
    let slots = freeGuestSlots([...used].map((id) => ({ id })), gid);
    if (probes.some((id) => used.has(id))) {
      const rest = freeGuestSlots([...used].map((id) => ({ id })), gid).slice(0, clean.length).map((s) => gid + '__g' + s);
      await Promise.all(rest.map(async (id) => { if (await this._sgRead('players', id)) used.add(id); }));
      slots = freeGuestSlots([...used].map((id) => ({ id })), gid);
    }
    if (slots.length < clean.length) throw Object.assign(new Error(GUEST_LIMIT_TEXT), { code: 'guest-limit' });
    await this._chargeSignupRate(rosterId, hostId);
    const rate = await this._sgRate(rosterId);
    const { doc, writeBatch, increment, serverTimestamp } = this.fs;
    const linkKey = this._guestLinkKey();
    let hostRow = host;
    let sentAt = Date.now();
    const send = async (where, withLogs = true, withLinks = true) => {
      const now = Date.now();
      sentAt = now;
      const at = serverTimestamp();
      const batch = writeBatch(this.db);
      const onWait = where === 'waiting';
      let order = nextSelfWaitOrder(fresh, [...mates, ...(this.state.selfGuests || []).filter((g) => g.matchId === match.id)]);
      if (hostIsNew) {
        const access = playerAccess(match);
        hostRow = {
          matchId: match.id, matchDate: match.date, name: String(person?.name || ''), rosterId,
          selfSignup: true, waiting: onWait,
          waitOrder: onWait ? order++ : null,
          tentative: !onWait, tentativeAt: onWait ? null : now, rosterAt: onWait ? null : now,
          addedByUid: org.uid, addedBy: org.name, signedUpWith: org.uid, signedUpWithName: org.name, shareToken: org.token,
          createdAt: now, updatedAt: now, phone: '', hasPhone: false, phoneKey: '', phoneOwnerUid: '', phoneShared: false,
          confirmToken: newConfirmToken(), viewers: access.viewers, adders: access.adders,
        };
        if (linkKey) hostRow.linkKey = linkKey;
        batch.set(doc(this.db, 'players', hostId), hostRow);
        const guardKey = guardKeyFor(hostRow, String(person?.phoneKey || '') || this._rosterPhoneKey(rosterId));
        if (guardKey) batch.set(doc(this.db, GUARD_COLLECTION, phoneGuardId(match.id, guardKey)), phoneGuardDoc(hostId, hostRow, guardKey));
      }
      const chg = clean.map((name, i) => {
        const slot = slots[i];
        const id = gid + '__g' + slot;
        const row = this._sgGuestRow({ match, hostId, rosterId, friendRosterId: withLinks ? (links?.[i] || '') : '', slot, index: i, name, hostRow, org, placement: where, waitOrder: order + i, linkKey, now, at });
        batch.set(doc(this.db, 'players', id), row);
        if (withLogs) batch.set(doc(this.db, 'log', rid()), selfGuestLogEntry(match, this.state.venues, {
          guest: { id, ...row }, hostName: String(person?.name || hostRow?.name || ''), rosterId, type: 'se anotó',
          detail: onWait ? 'En la lista de espera' : 'Pendiente de confirmación', org, at: now + i + 1,
        }));
        return id;
      });
      const people = chg.length + (hostIsNew ? 1 : 0);
      const delta = onWait ? 0 : people;
      batch.set(doc(this.db, 'selfGuestGroups', gid), {
        matchId: match.id, rosterId, hostId, ids: [...before, ...chg], op: 'add', chg, delta, wait: onWait,
        brake: false, answered: group?.answered === true, at, rateAt: rate.windowStart, rateN: rate.count,
        shareToken: org.token, organizerUid: org.uid, ...(linkKey ? { linkKey } : {}),
      });
      batch.set(doc(this.db, 'selfGuestLeads', gid), { at, pid: chg[0] });
      batch.update(doc(this.db, 'matches', match.id), onWait
        ? { waitCount: increment(people), waitTail: order + chg.length - 1, updatedAt: now, lastSelfAction: 's6:' + gid }
        : { playerCount: increment(delta), updatedAt: now, lastSelfAction: 's6:' + gid });
      this._addLinkProof(batch, rosterId);
      await batch.commit();
    };
    const sendSafe = async (where) => {
      try { await send(where, true, true); } catch (error) {
        if (!permissionDenied(error)) throw error;
        try { await send(where, false, true); } catch (err2) {
          if (!permissionDenied(err2) || !(links || []).some(Boolean)) throw err2;
          await send(where, false, false);
        }
      }
    };
    try {
      await sendSafe(placement);
    } catch (error) {
      if (!permissionDenied(error)) throw error;
      if (placement === 'waiting') {
        await this.refreshGuestMatches?.();
        const again = (this.state.matches || []).find((row) => row.id === match.id);
        if (!again || (Number(again.waitTail) || 0) <= (Number(fresh.waitTail) || 0)) throw error;
        fresh = again;
        await sendSafe(placement);
      } else {
      if (hostIsNew) {
        const guardKey = guardKeyFor({ matchId: match.id, rosterId, phoneKey: '' }, String(person?.phoneKey || '') || this._rosterPhoneKey(rosterId));
        if (guardKey) {
          const taken = await this._explainGuardDenied(match.id, guardKey, hostId, { self: true, rosterId });
          if (taken) throw taken;
        }
      }
      // Se ocupó el último lugar mientras tanto: todos a la espera.
      await this.refreshGuestMatches?.();
      const again = (this.state.matches || []).find((row) => row.id === match.id);
      if (!again || placeFor(again) !== 'waiting') throw error;
      placement = 'waiting';
      fresh = again;
      await sendSafe(placement);
      }
    }
    if (hostIsNew) this.state.players = [...this.state.players.filter((r) => r.id !== hostId), { id: hostId, ...hostRow }];
    try {
      const bid = rosterId + '__' + org.uid;
      const b = await this._sgRead('selfGuestBooks', bid);
      const prev = Array.isArray(b?.names) ? b.names : [];
      const body = { rosterId, organizerUid: org.uid, shareToken: org.token, names: mergeBookNames(prev, clean), updatedAt: Date.now(), ...(linkKey ? { linkKey } : {}) };
      const save = async (data) => {
        const b2 = writeBatch(this.db);
        b2.set(doc(this.db, 'selfGuestBooks', bid), data);
        this._addLinkProof(b2, rosterId);
        await b2.commit();
      };
      const names2 = this._gbMetaOff ? body.names : playerBookNames(b, clean);
      const extra = this._gbMetaOff ? {} : playerBookMeta(b, names2, typed);
      try { await save({ ...body, names: names2, ...extra }); }
      catch (e) {
        // v342: con las reglas anteriores se guarda como antes.
        if (!permissionDenied(e) || !Object.keys(extra).length) throw e;
        await save(body);
        this._gbMetaOff = true;
      }
    } catch { /* las sugerencias no frenan la anotación */ }
    if (hostIsNew) try {
      await this._appendLogs([{ ...selfMoveEntry(match, this.state.venues, { id: hostId, ...(hostRow || {}) }, {
        type: 'se anotó',
        detail: placement === 'waiting' ? 'En la lista de espera' : 'Pendiente de confirmación',
        actorName: org?.name || person?.name || '', actorUid: org?.uid || '', rosterId, guest: true, shareToken: org?.token || '',
      }), at: sentAt }]);
    } catch { /* la anotación ya quedó */ }
    try { await this._writeSignupPing(placement === 'waiting' ? 'espera' : 'alta', { id: hostId, ...(hostRow || {}) }, match, org); }
    catch (error) { console.warn('No se pudo guardar el aviso (signupPings)', error?.code || 'sin-codigo', error); }
    return { placement };
  }
  /** v334: baja de un invitado, o del anfitrión junto con todos sus invitados. */
  async selfGuestDrop(playerId, { now = Date.now() } = {}) {
    if (this.actor?.uid) throw Object.assign(new Error('Abrí tu link de Autoservicio.'), { code: 'no-link' });
    const known = [...(this.state.selfGuests || []), ...this.state.players];
    const player = known.find((row) => row.id === playerId);
    if (!player) return;
    const match = this.state.matches.find((row) => row.id === player.matchId) || {};
    const isGuest = !!player.invitedBy;
    const hostId = isGuest ? player.invitedBy : player.id;
    const host = this.state.players.find((row) => row.id === hostId) || null;
    const rosterId = String((isGuest ? (host?.rosterId || player.hostRosterId) : player.rosterId) || '');
    const lockRef = isGuest ? { ...player, rosterId, selfSignup: true } : player;
    if (!canSelfCancel(lockRef, match, now)) throw Object.assign(new Error('Avisale al organizador para bajarte.'), { code: 'too-late' });
    const gid = guestGroupId(player.matchId, rosterId);
    const group = await this._sgFreshGroup(gid, await this._sgRead('selfGuestGroups', gid));
    const ids = Array.isArray(group?.ids) ? group.ids : [];
    if (!isGuest && !ids.length) return this._guestSelfCancel(playerId, now, true);
    if (isGuest && !ids.includes(playerId)) throw Object.assign(new Error('Este invitado ya no está.'), { code: 'guest-gone' });
    await this._chargeSignupRate(rosterId, hostId);
    const rate = await this._sgRate(rosterId);
    const { doc, writeBatch, increment, serverTimestamp } = this.fs;
    const chg = isGuest ? [playerId] : [...ids];
    const left = isGuest ? ids.filter((id) => id !== playerId) : [];
    const gone = [];
    for (const id of chg) {
      const row = known.find((r) => r.id === id) || (await this._sgRead('players', id, player.matchId));
      gone.push({ id, ...(row || { matchId: player.matchId, invitedBy: hostId, name: '' }) });
    }
    const leaving = isGuest ? gone : [player, ...gone];
    const spots = leaving.filter(occupiesSpot).length;
    const waits = leaving.filter(isWaitingRow).length;
    const delta = spots ? -spots : 0;
    const fresh = (Array.isArray(match?.viewers) ? match.viewers.includes('*') : true) ? await this._sgRead('matches', player.matchId) : null;
    const count = Number((fresh || match)?.playerCount) || 0;
    const waitNow = Number((fresh || match)?.waitCount) || 0;
    const linkKey = this._guestLinkKey();
    const drop = isGuest ? null : selfDropEntry({ playerId, player, match, decision: selfDropPenalty({ player, match, now }), now });
    const hostName = String((this.state.roster || []).find((r) => r.id === rosterId)?.name || host?.name || player.invitedByName || '');
    const logMatch = { ...match, id: player.matchId };
    const commit = async (withDrop, guardId, withLogs = true) => {
      const at = serverTimestamp();
      const batch = writeBatch(this.db);
      if (withLogs) gone.forEach((g, i) => {
        if (g.name) batch.set(doc(this.db, 'log', rid()), selfGuestLogEntry(logMatch, this.state.venues, { guest: g, hostName, rosterId, type: 'se bajó', detail: '', at: now + i + 1 }));
      });
      for (const id of chg) batch.delete(doc(this.db, 'players', id));
      if (!isGuest) {
        batch.delete(doc(this.db, 'players', hostId));
        batch.set(doc(this.db, 'selfGuestExits', gid), { at });
        if (guardId) batch.delete(doc(this.db, GUARD_COLLECTION, guardId));
        if (withDrop && drop) batch.set(doc(this.db, 'behavior', drop.docId), drop.entry);
      }
      const answered = group?.answered === true;
      batch.set(doc(this.db, 'selfGuestGroups', gid), {
        matchId: player.matchId, rosterId, hostId, ids: left, op: isGuest ? 'drop' : 'leave', chg, delta, wait: false,
        brake: group?.brake === true || (answered && left.length === 0), answered, at, rateAt: rate.windowStart, rateN: rate.count,
        shareToken: String(group?.shareToken || ''), organizerUid: String(group?.organizerUid || ''), ...(linkKey ? { linkKey } : {}),
      });
      if (count >= -delta) {
        const mp = { updatedAt: Date.now(), lastSelfAction: 's6:' + gid };
        if (delta) mp.playerCount = increment(delta);
        const w = Math.min(waits, waitNow);
        if (w > 0) mp.waitCount = increment(-w);
        batch.update(doc(this.db, 'matches', player.matchId), mp);
      }
      this._addLinkProof(batch, rosterId);
      await batch.commit();
    };
    const commitSafe = async (withDrop, guardId) => {
      try { await commit(withDrop, guardId, true); } catch (error) {
        if (!permissionDenied(error)) throw error;
        await commit(withDrop, guardId, false);
      }
    };
    if (isGuest) await commitSafe(false, '');
    else {
      try { await this._deleteWithGuard((guardId) => commitSafe(true, guardId), player); }
      catch (error) {
        if (!drop || !permissionDenied(error)) throw error;
        await this._deleteWithGuard((guardId) => commitSafe(false, guardId), player);
      }
      this.state.players = this.state.players.filter((r) => r.id !== hostId);
    }
    this.state.selfGuests = (this.state.selfGuests || []).filter((g) => !chg.includes(g.id));
    const logRow = isGuest ? { ...player, rosterId } : player;
    if (!isGuest) try {
      await this._appendLogs([{ ...selfMoveEntry(match, this.state.venues, player, {
        type: 'se bajó', detail: 'Anuló su lugar', actorName: player.name, rosterId, guest: true, shareToken: '',
      }), at: now }]);
    } catch { /* la baja ya quedó */ }
    await this._writeDropNotice({ rows: leaving, host: isGuest ? (host || { name: hostName }) : player, match: logMatch, rosterId, organizerUid: logRow.addedByUid || '' });
    try { await this._writeSignupPing('baja', logRow, match, null); } catch { /* el aviso no es parte de la baja */ }
  }
  /** En un partido «Solo yo» el grupo tiene que llevar el enlace de ese partido. */
  _sgToken(matchId, prev, shareToken) {
    const m = (this.state.matches || []).find((x) => x?.id === matchId);
    if (m && Array.isArray(m.viewers) && !m.viewers.includes('*') && m.playerKey) return String(m.playerKey);
    return String(prev?.shareToken || shareToken || '');
  }
  /** v334: después de mover o intercambiar, deja al día los grupos de los dos partidos. */
  async _sgAfterMove(moved) {
    try {
      const byId = new Map((this.state.players || []).map((p) => [p.id, p]));
      for (const mv of moved || []) byId.set(mv.id, { ...mv.player, ...(byId.get(mv.id) || {}), ...movedPlayerPatch(mv, '', Date.now()), id: mv.id });
      const carried = new Map();
      for (const mv of moved || []) {
        const p = mv.player || {};
        const rid0 = p.invitedBy ? (byId.get(p.invitedBy)?.rosterId || p.hostRosterId) : p.rosterId;
        if (!rid0) continue;
        const fromG = await this._sgRead('selfGuestGroups', guestGroupId(mv.from.id, rid0));
        if (fromG) { this._sgSeen ||= new Map(); this._sgSeen.set(guestGroupId(mv.from.id, rid0), fromG); }
        if (!p.invitedBy && fromG?.answered === true) carried.set(guestGroupId(mv.to.id, rid0), true);
      }
      if ((moved || []).some((mv) => mv.player?.selfGuest === true || mv.player?.selfSignup === true || mv.player?.hostRosterId)) {
        for (const mid of new Set(moved.flatMap((mv) => [mv.from.id, mv.to.id]))) { try { await this.repairPlayerCount(mid); } catch { /* se corrige al abrir el partido */ } }
      }
      while (this._sgSyncing) await new Promise((r) => setTimeout(r, 100));
      await this.syncGuestGroups([...new Set((moved || []).flatMap((mv) => [mv.from.id, mv.to.id]))], carried, [...byId.values()]);
    } catch (error) { console.warn('selfGuestGroups', error?.code || 'sin-codigo'); }
  }
  _sgStaffBody(prev, { matchId, rosterId, hostId, ids, answered, organizerUid = '', shareToken = '' }) {
    const key = this.rosterLinkKey?.(rosterId) || prev?.linkKey || '';
    return {
      matchId, rosterId, hostId: String(hostId || prev?.hostId || ''), ids: ids.slice(0, 40), op: 'sync', chg: [], delta: 0, wait: false,
      brake: prev?.brake === true, answered: answered === true || prev?.answered === true, at: Date.now(),
      rateAt: prev?.rateAt ?? null, rateN: prev?.rateN ?? 0,
      shareToken: this._sgToken(matchId, prev, shareToken), organizerUid: String(prev?.organizerUid || organizerUid || ''),
      ...(key ? { linkKey: key } : {}),
    };
  }
  /** v334: el organizador mantiene en el grupo a todos los invitados del anfitrión, también los que carga él. */
  async syncGuestGroups(matchIds, carried = null, overlay = null) {
    if (!this.actor?.uid || !this.fs?.runTransaction || this._sgSyncing || this._sgSyncOff) return;
    const { doc, getDocs, collection, query, where } = this.fs;
    const players = overlay || this.state.players || [];
    const wanted = new Set(matchIds || []);
    if (!wanted.size) return;
    this._sgSeen ||= new Map();
    const byHost = new Map();
    const byId = new Map(players.map((p) => [p.id, p]));
    for (const p of players) {
      if (!p?.invitedBy || !wanted.has(p.matchId)) continue;
      const host = byId.get(p.invitedBy);
      if (!host?.rosterId || host.invitedBy || host.matchId !== p.matchId) continue;
      const gid = guestGroupId(host.matchId, host.rosterId);
      if (!byHost.has(gid)) byHost.set(gid, { host, guests: [] });
      byHost.get(gid).guests.push(p);
    }
    this._sgSyncing = true;
    try {
      // Una vez por sesión: grupos guardados de estos partidos, para limpiar los que quedaron sin invitados.
      this._sgScanned ||= new Set();
      const scan = [...wanted].filter((id) => !this._sgScanned.has(id));
      for (let i = 0; i < scan.length; i += 10) {
        const chunk = scan.slice(i, i + 10);
        chunk.forEach((id) => this._sgScanned.add(id));
        const snap = await getDocs(query(collection(this.db, 'selfGuestGroups'), where('matchId', 'in', chunk)));
        for (const d of snap.docs || []) this._sgSeen.set(d.id, d.data());
      }
      const jobs = new Set([...byHost.keys()]);
      for (const [gid, g] of this._sgSeen) if (wanted.has(g.matchId) && Array.isArray(g.ids) && (g.ids.length || (g.linkKey || '') !== (this.rosterLinkKey?.(g.rosterId) || g.linkKey || '')) && !byHost.has(gid)) jobs.add(gid);
      for (const gid of jobs) {
        const job = byHost.get(gid);
        const seen = this._sgSeen.get(gid);
        const ids = job ? job.guests.map((g) => g.id) : [];
        const tag = job ? job.guests.filter((g) => g.hostRosterId !== job.host.rosterId) : [];
        const same = seen && (seen.hostId === (job?.host.id || seen.hostId)) && JSON.stringify([...(seen.ids || [])].sort()) === JSON.stringify([...ids].sort());
        const lk = this.rosterLinkKey?.(job?.host.rosterId || seen?.rosterId) || '';
        const lockNow = this.rosterLinkKey?.(job?.host.rosterId || seen?.rosterId) || '';
        const keyOk = !lockNow || seen?.linkKey === lockNow;
        const keep = carried?.get(gid) === true;
        if (same && !tag.length && keyOk && !keep && !(lk && job?.guests.some((g) => g.selfKey !== lk))) continue;
        if (!job && !(seen?.ids || []).length && keyOk) continue;
        const matchId = job?.host.matchId || seen.matchId;
        const rosterId = job?.host.rosterId || seen.rosterId;
        // Releer lo que se va a cambiar: lo local puede venir atrasado.
        const ref = doc(this.db, 'selfGuestGroups', gid);
        const body = await this.fs.runTransaction(this.db, async (tx) => {
          const s = await tx.get(ref);
          const prev = s.exists() ? s.data() : null;
          const hostId = job?.host.id || prev?.hostId || '';
          if (!hostId) return null;
          const all = [...new Set([...ids, ...(prev?.ids || [])])];
          const snaps = await Promise.all(all.map((id) => tx.get(doc(this.db, 'players', id))));
          const live = [];
          const hs = job ? null : await tx.get(doc(this.db, 'players', hostId));
          const hostGone = !!hs && (!hs.exists() || hs.data().matchId !== matchId);
          snaps.forEach((ps, k) => {
            if (hostGone) return;
            const row = ps.exists() ? ps.data() : null;
            if (row && row.matchId === matchId && row.invitedBy === hostId) live.push({ id: all[k], row });
          });
          const next = this._sgStaffBody(prev, { matchId, rosterId, hostId, ids: live.map((x) => x.id), answered: keep, organizerUid: job?.host.addedByUid || '', shareToken: job?.host.shareToken || '' });
          for (const x of live) {
            if (lk && x.row.selfKey !== lk) tx.update(doc(this.db, 'players', x.id), { hostRosterId: rosterId, selfKey: lk });
            else if (x.row.hostRosterId !== rosterId) tx.update(doc(this.db, 'players', x.id), { hostRosterId: rosterId });
          }
          if (prev && prev.hostId === next.hostId && prev.linkKey === next.linkKey && prev.answered === next.answered && prev.shareToken === next.shareToken && JSON.stringify([...(prev.ids || [])].sort()) === JSON.stringify([...next.ids].sort())) return prev;
          tx.set(ref, next);
          return next;
        }).catch((error) => { console.warn('selfGuestGroups', error?.code || 'sin-codigo'); return null; });
        if (body) this._sgSeen.set(gid, body);
      }
    } catch (error) {
      if (permissionDenied(error)) this._sgSyncOff = true;
      console.warn('selfGuestGroups', error?.code || 'sin-codigo', error);
    } finally {
      this._sgSyncing = false;
    }
  }
  /**
   * v335: el organizador copia al libro de cada ficha solo los nombres de los invitados
   * que cargó para ella. Una vez por teléfono recorre también los partidos viejos.
   */
  async syncGuestBooks() {
    const uid = this.actor?.uid;
    if (!uid || this._guest || !this.fs?.runTransaction || this._gbBusy || this._gbOff) return;
    if (!this.state.playersReady || !this.state.rosterReady || !this.state.rosterLocks) return;
    this._gbBusy = true;
    try {
      // v342: primero los partidos viejos, para saber quién cargó cada nombre antes.
      const wait = Number(this._gbStore('f7c-gb2-wait-' + uid)) || 0;
      if (wait && Date.now() - wait < 3600e3) this._gbMetaOff = true;
      if (this._gbMetaOff) { await this._gbLegacyWrite(uid); return; }
      const done = await this._gbBackfill(uid);
      if (!done) await this._gbWrite(this.state.players || [], uid);
    } catch (error) {
      if (permissionDenied(error)) this._gbOff = true;
      console.warn('selfGuestBooks', error?.code || 'sin-codigo');
    } finally {
      this._gbBusy = false;
    }
  }
  _gbStore(key, value) {
    try {
      if (value === undefined) return JSON.parse(globalThis.localStorage?.getItem(key) || 'null');
      globalThis.localStorage?.setItem(key, JSON.stringify(value));
    } catch { /* sin almacenamiento */ }
    return null;
  }
  async _gbWrite(rows, uid) {
    const { doc, runTransaction } = this.fs;
    const storeKey = 'f7c-gb3-seen-' + uid;
    const frKey = 'f7c-gb4-fr-' + uid;
    const seen = this._gbStore(storeKey) || {};
    const seenFr = this._gbStore(frKey) || {};
    const rosterList = this.state.roster || [];
    const roster = new Map(rosterList.map((r) => [r.id, r]));
    const admin = this.actor?.role === 'admin' || this.actor?.isAdmin === true;
    const map = organizerGuestNames(rows, uid, isAutoGuestName, GUEST_BOOK_MAX * 2);
    const prior = new Map();
    for (const [rid, entries] of Object.entries(seen)) {
      const mine = new Map();
      for (const e of entries || []) {
        const row = e.t ? null : { name: e.n, shortName: e.s || '', rosterId: e.r || '', phoneKey: e.p || '', createdAt: e.c || 0 };
        mine.set(foldGuestName(e.n), { name: e.n, typed: !!e.t, row, at: e.a || 0, self: e.f || 0, nick: e.k || '', cards: e.i || (e.r ? [e.r] : []), cardName: e.m || '' });
      }
      prior.set(rid, mine);
    }
    const sources = guestSources(rows, uid, isAutoGuestName, prior);
    const friendLists = this.state.rosterFriends || {};
    const allRids = new Set([...sources.keys(), ...Object.keys(friendLists), ...Object.keys(seenFr)]);
    const today = todayISO();
    for (const rid of allRids) {
      const mine = sources.get(rid) || new Map();
      if (this.actor?.uid !== uid) return;
      const person = roster.get(rid);
      if (!person || !/^[A-Za-z0-9]{16,80}$/.test(rid)) continue;
      const holders = Array.isArray(person.holders) && person.holders.length ? person.holders : [person.createdByUid];
      if (!admin && !holders.includes(uid)) continue;
      const names = map.get(rid) || [];
      const before0 = prior.get(rid) || new Map();
      const wanted = new Set([...names.map(foldGuestName), ...before0.keys()]);
      let dirty = false;
      const entries = [];
      for (const [k, v] of mine) {
        if (!wanted.has(k)) continue;
        const cards = v.cards?.length ? v.cards : (v.row?.rosterId ? [String(v.row.rosterId)] : []);
        const cid = String(v.row?.rosterId || '') || cards[cards.length - 1] || '';
        const nick = v.typed ? '' : guestNickFor(cid ? { ...v.row, rosterId: cid } : v.row, rosterList);
        const cardName = cid ? String(roster.get(cid)?.name || '') : '';
        const was = before0.get(k);
        // Un alta nueva por Autoservicio de un nombre del organizador se revisa por si una app vieja borró el origen.
        if (!was || was.typed !== v.typed || was.nick !== nick || was.cardName !== cardName || was.cards.length !== cards.length || (!v.typed && (v.self || 0) > (was.self || 0))) dirty = true;
        const e = { n: v.name, a: v.at };
        if (v.typed) e.t = 1;
        else {
          e.k = nick;
          e.c = Number(v.row?.createdAt) || 0;
          if (v.row?.shortName) e.s = String(v.row.shortName);
          if (v.row?.rosterId) e.r = String(v.row.rosterId);
          if (cards.length) e.i = cards;
          if (cardName) e.m = cardName;
          const pk = phoneIdentity(v.row);
          if (pk) e.p = pk;
          if (v.self) e.f = v.self;
        }
        entries.push(e);
      }
      const pub = buildPublishedFriends(rid, friendsOf(friendLists, rid), {
        roster: rosterList, players: this.state.players || [], matches: this.state.matches || [],
        suspensions: this.state.suspensions || [], organizerUid: uid, today,
      });
      const hasPub = Object.keys(pub.friends).length > 0;
      const fSig = hasPub ? JSON.stringify([pub.friends, pub.taken]) : '';
      if (fSig !== (seenFr[rid] || '')) dirty = true;
      if (!dirty) continue;
      const ref = doc(this.db, 'selfGuestBooks', bookId(rid, uid));
      const lk = this.rosterLinkKey(rid);
      const write = (withMeta) => runTransaction(this.db, async (tx) => {
        const s = await tx.get(ref);
        const prev = s.exists() ? s.data() : null;
        const before = Array.isArray(prev?.names) ? prev.names : [];
        const meta = withMeta ? organizerBook(prev, names, mine, rosterList) : null;
        const next = meta ? meta.names : addBookNames(before, names);
        const key = lk || prev?.linkKey || '';
        const sameMeta = !meta || (JSON.stringify(Object.entries(meta.org).sort()) === JSON.stringify(Object.entries(prev?.org || {}).sort())
          && JSON.stringify(meta.typed) === JSON.stringify(prev?.typed || [])
          && JSON.stringify(pub.friends) === JSON.stringify(prev?.friends || {})
          && JSON.stringify(pub.taken) === JSON.stringify(prev?.taken || {}));
        if (prev && sameMeta && JSON.stringify(next) === JSON.stringify(before) && (!key || prev.linkKey === key)) return;
        const extra = {};
        if (meta && Object.keys(meta.org).length) extra.org = meta.org;
        if (meta?.typed.length) extra.typed = meta.typed;
        if (withMeta && hasPub) extra.friends = pub.friends;
        if (withMeta && Object.keys(pub.taken).length) extra.taken = pub.taken;
        tx.set(ref, { rosterId: rid, organizerUid: uid, shareToken: String(prev?.shareToken || ''), names: next, updatedAt: Date.now(), ...(key ? { linkKey: key } : {}), ...extra });
      });
      try {
        if (this._gbMetaOff) await write(false);
        else {
          try { await write(true); }
          catch (error) {
            if (!permissionDenied(error)) throw error;
            await write(false);
            this._gbMetaOff = true;
            this._gbStore('f7c-gb2-wait-' + uid, Date.now());
          }
        }
      } catch (error) {
        if (!permissionDenied(error)) throw error;
        // Sin reglas v335 no insiste en esta sesión.
        this._gbDenied = (this._gbDenied || 0) + 1;
        if (this._gbDenied >= 3) throw error;
        continue;
      }
      // Reglas anteriores: no se marca como migrado y sigue como v341.
      if (this._gbMetaOff) { await this._gbLegacyWrite(uid); return; }
      const now = new Set(names.map(foldGuestName));
      if (entries.length) seen[rid] = entries.sort((x, y) => (now.has(foldGuestName(y.n)) - now.has(foldGuestName(x.n))) || (y.a || 0) - (x.a || 0)).slice(0, GUEST_BOOK_MAX * 2);
      this._gbStore(storeKey, seen);
      if (fSig) seenFr[rid] = fSig; else delete seenFr[rid];
      this._gbStore(frKey, seenFr);
    }
  }
  /** v342: mientras sigan las reglas de v341, el libro se lleva como en v341. */
  async _gbLegacyWrite(uid) {
    const { doc, runTransaction } = this.fs;
    const storeKey = 'f7c-gb-seen-' + uid;
    const seen = this._gbStore(storeKey) || {};
    const roster = new Map((this.state.roster || []).map((r) => [r.id, r]));
    const admin = this.actor?.role === 'admin' || this.actor?.isAdmin === true;
    for (const [rid, names] of organizerGuestNames(this.state.players || [], uid, isAutoGuestName)) {
      if (this.actor?.uid !== uid) return;
      const person = roster.get(rid);
      if (!person || !/^[A-Za-z0-9]{16,80}$/.test(rid)) continue;
      const holders = Array.isArray(person.holders) && person.holders.length ? person.holders : [person.createdByUid];
      if (!admin && !holders.includes(uid)) continue;
      const done = new Set(seen[rid] || []);
      if (names.every((n) => done.has(foldGuestName(n)))) continue;
      const ref = doc(this.db, 'selfGuestBooks', bookId(rid, uid));
      const lk = this.rosterLinkKey(rid);
      try {
        await runTransaction(this.db, async (tx) => {
          const s = await tx.get(ref);
          const prev = s.exists() ? s.data() : null;
          const before = Array.isArray(prev?.names) ? prev.names : [];
          const next = addBookNames(before, names);
          const key = lk || prev?.linkKey || '';
          if (prev && JSON.stringify(next) === JSON.stringify(before) && (!key || prev.linkKey === key)) return;
          tx.set(ref, { rosterId: rid, organizerUid: uid, shareToken: String(prev?.shareToken || ''), names: next, updatedAt: Date.now(), ...(key ? { linkKey: key } : {}) });
        });
      } catch (error) {
        if (!permissionDenied(error)) throw error;
        this._gbDenied = (this._gbDenied || 0) + 1;
        if (this._gbDenied >= 3) throw error;
        continue;
      }
      seen[rid] = [...new Set([...done, ...names.map(foldGuestName)])].slice(-80);
      this._gbStore(storeKey, seen);
    }
  }
  async _gbBackfill(uid) {
    const key = 'f7c-gb3-old-' + uid;
    if (this._gbStore(key) === true || this._gbMetaOff) return false;
    const { collection, query, where, orderBy, limit, startAfter, getDocs } = this.fs;
    if (!getDocs || !startAfter) return false;
    const accessIds = [uid, EVERYONE];
    const rows = new Map();
    let cursor = null;
    for (;;) {
      const parts = [where('viewers', 'array-contains-any', accessIds), orderBy('matchDate', 'desc')];
      if (cursor) parts.push(startAfter(cursor));
      parts.push(limit(300));
      const snap = await getDocs(query(collection(this.db, 'players'), ...parts));
      const docs = snap.docs || [];
      for (const d of docs) {
        const p = d.data();
        if (p.invitedBy || p.rosterId) rows.set(d.id, { id: d.id, matchId: p.matchId, matchDate: p.matchDate, createdAt: p.createdAt, name: p.name, rosterId: p.rosterId, invitedBy: p.invitedBy, hostRosterId: p.hostRosterId, guestAuto: p.guestAuto, signedUpWith: p.signedUpWith, addedByUid: p.addedByUid, selfGuest: p.selfGuest, shortName: p.shortName, phoneKey: p.invitedBy ? phoneIdentity(p) : '' });
      }
      if (docs.length < 300) break;
      cursor = docs[docs.length - 1];
      if (this.actor?.uid !== uid) return true;
    }
    for (const p of this.state.players || []) if (p) rows.set(p.id, p);
    await this._gbWrite([...rows.values()], uid);
    if (this.actor?.uid === uid && !this._gbMetaOff) this._gbStore(key, true);
    return true;
  }
  /** v334: aceptar, pasar a la espera o rechazar todo el pedido en una sola transacción. */
  async guestGroupStillPending(ids) {
    const rows = await Promise.all(ids.map((id) => this._sgRead('players', id)));
    return rows.every((r) => r && isSelfPending(r));
  }
  async answerGuestGroup(kind, ids, host, credits = null) {
    const { doc, getDocsFromServer, getDocs, collection, query, where } = this.fs;
    const local = this.state.players || [];
    const first = local.find((p) => ids.includes(p.id));
    if (!first) throw Object.assign(new Error('Este pedido ya cambió.'), { code: 'group-changed' });
    const matchId = first.matchId;
    const rosterId = String(host?.rosterId || local.find((p) => ids.includes(p.id) && p.hostRosterId)?.hostRosterId || '');
    const hostId = host?.id || first.invitedBy || '';
    const changeErr = () => Object.assign(new Error('Este pedido ya cambió.'), { code: 'group-changed' });
    let known = local.filter((p) => p.matchId === matchId).map((p) => p.id);
    try {
      const read = getDocsFromServer || getDocs;
      const base = collection(this.db, 'players');
      const uid = this.actor.uid;
      const snaps = await Promise.all([
        read(query(base, where('matchId', '==', matchId), where('viewers', 'array-contains', '*'))),
        read(query(base, where('matchId', '==', matchId), where('viewers', 'array-contains', uid))),
      ]);
      known = [...new Set([...known, ...snaps.flatMap((s) => s.docs.map((d) => d.id))])];
    } catch { /* queda la lista local */ }
    known = [...new Set([...known, ...ids])];
    const gid = rosterId ? guestGroupId(matchId, rosterId) : '';
    const actor = this._actor();
    let rows = [];
    let prevGroup = null;
    let matchNow = null;
    let credited = [];
    const histTag = String(Date.now()) + '_' + Math.random().toString(36).slice(2, 8);
    const run = (withGuards) => this.fs.runTransaction(this.db, async (tx) => {
      credited = [];
      const mRef = doc(this.db, 'matches', matchId);
      const mSnap = await tx.get(mRef);
      if (!mSnap.exists()) throw changeErr();
      matchNow = { id: matchId, ...mSnap.data() };
      const gRef = gid ? doc(this.db, 'selfGuestGroups', gid) : null;
      const gSnap = gRef ? await tx.get(gRef) : null;
      prevGroup = gSnap?.exists() ? gSnap.data() : null;
      const readIds = [...new Set([...known, ...(prevGroup?.ids || [])])];
      const snaps = await Promise.all(readIds.map((id) => tx.get(doc(this.db, 'players', id))));
      const all = [];
      snaps.forEach((s, k) => { if (s.exists() && s.data().matchId === matchId) all.push({ id: readIds[k], ...s.data() }); });
      const byId = new Map(all.map((p) => [p.id, p]));
      rows = ids.map((id) => byId.get(id));
      if (rows.some((p) => !p || !isSelfPending(p))) throw changeErr();
      // Un invitado nuevo que entró después: no dejar medio pedido.
      if (hostId && all.some((p) => p.selfGuest === true && p.invitedBy === hostId && isSelfPending(p) && !ids.includes(p.id))) throw changeErr();
      const now = Date.now();
      const mPatch = { updatedAt: now };
      const cards = new Set();
      if (kind === 'reject') {
        const toks = rows.map((p) => p.confirmToken).filter(Boolean);
        const cs = await Promise.all(toks.map((t) => tx.get(doc(this.db, 'confirmations', t))));
        cs.forEach((c, k) => { if (c.exists()) cards.add(toks[k]); });
      }
      // Devolución de crédito y de lo pagado en la misma transacción que la baja.
      const money = [];
      if (kind === 'reject' && credits) {
        const moves = rows.flatMap((p) => rejectGroupCredits(p, credits[p.id]).map((m) => ({ ...m, rowId: p.id, match: matchNow })));
        for (const g of groupCreditMoves(moves, actor.name)) {
          const ref = doc(this.db, 'credits', g.id);
          const snap = await tx.get(ref);
          const next = nextCredit(snap.exists() ? Number(snap.data()?.amount) || 0 : 0, g.delta);
          if (!next.ok) throw Object.assign(new Error(next.error), { code: 'invalid-credit' });
          money.push({ g, ref, amount: next.amount });
        }
        money.forEach(({ g, ref, amount }, gi) => {
          tx.set(ref, { personKey: g.personKey, organizerUid: g.organizerUid, organizerName: g.organizerName, name: g.name, amount, updatedAt: now, updatedBy: String(actor.name || '').slice(0, 40) });
          g.moves.forEach((m, mi) => {
            const entry = creditHistoryEntry({ ...m, organizerName: g.organizerName, name: m.name || g.name }, actor);
            if (entry) tx.set(doc(this.db, 'creditHistory', 'sg_' + histTag + '_' + gi + '_' + mi), entry);
            if (m.kind === 'paid') credited.push({ id: m.rowId, amount: m.delta });
          });
        });
      }
      if (kind === 'accept') {
        const free = freeSpotsForGroup(matchNow, all, rows);
        if (free < rows.length || matchNow.cancelled === true) throw Object.assign(new Error('No entran todos.'), { code: 'group-full', free });
        for (const p of rows) tx.update(doc(this.db, 'players', p.id), { tentative: null, tentativeAt: null, ...acceptedByPatch(p, actor, { accepted: true }), updatedAt: now });
      } else if (kind === 'wait') {
        let order = Math.max(nextWaitOrder(all.filter((p) => p.waiting === true)), (Number(matchNow.waitTail) || 0) + 1);
        Object.assign(mPatch, spotPatch(matchNow, rows.map((p, k) => [p, { ...p, waiting: true, waitOrder: order + k }]), realWaitCount(all, matchId)));
        let teams = matchNow.teams;
        for (const p of rows) {
          tx.update(doc(this.db, 'players', p.id), { waiting: true, tentative: null, tentativeAt: null, waitOrder: order++, rosterAt: null, updatedAt: now });
          const d = dropPlayer(teams, p.id);
          if (d.changed) { teams = d.teams; mPatch.teams = teams; }
        }
      } else {
        let teams = matchNow.teams;
        for (const p of rows) {
          tx.delete(doc(this.db, 'players', p.id));
          if (cards.has(p.confirmToken)) tx.delete(doc(this.db, 'confirmations', p.confirmToken));
          if (this._contactsLive && (p.hasPhone || p.phone)) tx.delete(doc(this.db, 'playerContacts', p.id));
          if (withGuards) {
            const gk = guardKeyFor(p, this._rosterPhoneKey(p.rosterId));
            if (gk) tx.delete(doc(this.db, GUARD_COLLECTION, phoneGuardId(matchId, gk)));
          }
          const d = dropPlayer(teams, p.id);
          if (d.changed) { teams = d.teams; mPatch.teams = teams; }
        }
        Object.assign(mPatch, spotPatch(matchNow, rows.map((p) => [p, null]), realWaitCount(all, matchId)));
      }
      // Se escribe el partido siempre: cualquier alta o baja simultánea hace reintentar la transacción.
      tx.update(mRef, mPatch);
      if (gRef && hostId) {
        const gone = kind === 'reject' ? new Set(ids) : new Set();
        const hostHere = byId.has(hostId) && !gone.has(hostId);
        const left = hostHere ? all.filter((p) => p.invitedBy === hostId && !gone.has(p.id)).map((p) => p.id) : [];
        const body = this._sgStaffBody(prevGroup, { matchId, rosterId, hostId, ids: left, answered: kind !== 'reject', organizerUid: rows[0].addedByUid || '', shareToken: rows[0].shareToken || '' });
        tx.set(gRef, body);
        this._sgSeen?.set(gid, body);
      }
    });
    try { await run(true); } catch (error) {
      if (kind !== 'reject' || !permissionDenied(error)) throw error;
      await run(false);
    }
    const gone = new Set(ids);
    if (kind === 'accept') {
      this.state.players = (this.state.players || []).map((p) => (gone.has(p.id) ? { ...p, tentative: null, tentativeAt: null, ...acceptedByPatch(p, actor, { accepted: true }) } : p));
      const hostRow = rows.find((p) => p.id === hostId);
      if (hostRow && hostRow.addedByUid === this.actor?.uid) {
        const ficha = (this.state.roster || []).find((row) => row?.id === hostRow.rosterId) || null;
        const phone = fichaPhonePatch(hostRow, ficha);
        if (phone.phoneKey) { try { await this.updatePlayer(hostRow.id, phone); } catch { /* queda confirmado igual */ } }
      }
    } else if (kind === 'reject') {
      this.state.players = (this.state.players || []).filter((p) => !gone.has(p.id));
    } else if (kind === 'wait') {
      this.state.players = (this.state.players || []).map((p) => (gone.has(p.id) ? { ...p, waiting: true, tentative: null, tentativeAt: null, rosterAt: null } : p));
      for (const p of rows) { try { await this.refreshDue(p.id, { ...p, waiting: true, tentative: null, tentativeAt: null }); } catch { /* se recalcula después */ } }
    }
    try {
      const mates = local.filter((p) => p.matchId === matchId);
      const type = kind === 'accept' ? 'aceptó' : (kind === 'reject' ? 'rechazó' : '');
      if (type) {
        await this._appendLogs(rows.map((p) => selfMoveEntry(matchNow, this.state.venues, p, {
          type, detail: kind === 'accept' ? 'Aceptó la anotación' : 'Rechazó la anotación', actorName: actor.name, actorUid: actor.uid,
        }, { mates, roster: this._logRoster() })));
      } else if (kind === 'wait') {
        await this._appendLogs(rows.map((p) => partidoEntry(actor, matchNow, this.state.venues, { type: 'pasó a lista de espera', ...playerLogFields({ ...p, waiting: true }, mates, this._logRoster()), detail: '' })));
      }
    } catch (error) { console.warn('registro invitados', error?.code || 'sin-codigo', error); }
    let pingFailed = false;
    if (kind === 'accept') {
      const told = rows.find((p) => p.id === hostId) || host;
      if (told && rows.some((p) => p.id === hostId)) {
        try { await this._writeSignupPing('confirmado', told, matchNow, null); }
        catch (error) { pingFailed = true; console.error('aviso confirmado', error?.code || 'sin-codigo', error); }
      }
      for (const p of rows) { try { await this.refreshDue(p.id, { ...p, tentative: null, tentativeAt: null }); } catch { /* se recalcula después */ } }
    }
    if (kind === 'reject') {
      for (const p of rows) { try { await this._syncConfirmGroup(p.id, { ...p, confirmToken: '' }, matchNow, { skipId: p.id }); } catch { /* sigue */ } }
      if (rows[0]) { try { await this.refreshDueAfterExit(rows[0]); } catch { /* sigue */ } }
    }
    this._emit?.();
    return { rows, credited, match: matchNow, cap: matchCapacityOf(matchNow), ...(pingFailed ? { pingFailed } : {}) };
  }
  /** v334: «Límite de invitados» (solo admin). Conserva los movimientos. */
  async setGuestLimit(value) {
    const n = Number(String(value ?? '').trim());
    if (!Number.isInteger(n) || n < 0 || n > 20) throw Object.assign(new Error('El límite de invitados tiene que ser entre 0 y 20.'), { code: 'invalid-guest-limit' });
    const { doc, setDoc, getDoc } = this.fs;
    const ref = doc(this.db, 'settings', 'signup');
    let prev = {};
    try { const snap = await getDoc(ref); prev = snap.exists() ? snap.data() : {}; } catch { prev = {}; }
    const base = signupLimitFrom(prev);
    await setDoc(ref, { maxMoves: base.maxMoves, windowMinutes: base.windowMinutes, guestLimit: n });
    this._signupLimit = null;
    this._signupLimitPromise = null;
    return n;
  }
}

/** Une listas del mismo id. Las últimas claves de priority pisan a las anteriores. */
export function mergeDocsById(buckets, priority = []) {
  const rank = new Map(priority.map((key, index) => [key, index]));
  const keys = Object.keys(buckets || {}).sort((a, b) => {
    const ar = rank.has(a) ? rank.get(a) : -1;
    const br = rank.has(b) ? rank.get(b) : -1;
    return ar - br || a.localeCompare(b);
  });
  const byId = new Map();
  for (const key of keys) {
    for (const item of buckets[key] || []) {
      if (item?.id) byId.set(item.id, item);
    }
  }
  return [...byId.values()];

}

/** Store de localStorage, sin Firebase. Lo usa el modo demo y las pruebas. */
export function createDemoStore() {
  return new LocalStore();
}

export async function createStore(onError, opts) {
  if (isFirebaseConfigured()) {
    const s = new FirebaseStore();
    try { await s.init(onError, opts); return s; }
    catch (e) { console.error('No se pudo iniciar Firebase, usando modo demo', e); onError && onError(e); }
  }
  const s = new LocalStore(); await s.init();
  if (opts?.guestRosterId) s.setGuestLink(opts.guestRosterId, opts.linkKey);
  return s;
}
